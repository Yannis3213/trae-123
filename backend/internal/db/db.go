package db

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"strings"
	"time"

	"github.com/google/uuid"
	_ "github.com/mattn/go-sqlite3"

	"library-trace/internal/model"
)

var DB *sql.DB

const REQUIRED_FIELDS_COUNT = 6

func InitDB(dbPath string) error {
	var err error
	DB, err = sql.Open("sqlite3", dbPath+"?_journal=WAL&_foreign_keys=on")
	if err != nil {
		return err
	}

	if err = createTables(); err != nil {
		return err
	}
	if err = migrateColumns(); err != nil {
		log.Printf("migration (non-fatal): %v", err)
	}

	if err = seedUsers(); err != nil {
		return err
	}
	if err = seedBorrowRecords(); err != nil {
		return err
	}

	log.Println("SQLite initialized at", dbPath)
	return nil
}

func createTables() error {
	stmts := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id TEXT PRIMARY KEY,
			username TEXT UNIQUE NOT NULL,
			password TEXT NOT NULL,
			role TEXT NOT NULL,
			name TEXT NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS borrow_records (
			id TEXT PRIMARY KEY,
			reader_card_no TEXT NOT NULL DEFAULT '',
			reader_name TEXT NOT NULL DEFAULT '',
			book_isbn TEXT NOT NULL DEFAULT '',
			book_title TEXT NOT NULL DEFAULT '',
			borrow_date TEXT NOT NULL DEFAULT '',
			due_date TEXT NOT NULL DEFAULT '',
			return_date TEXT,
			overdue_days INTEGER,
			overdue_fee REAL,
			overdue_fee_paid_proof TEXT DEFAULT '',
			status TEXT NOT NULL DEFAULT 'pending_registration',
			registrar_id TEXT,
			registrar_name TEXT,
			reviewer_id TEXT,
			reviewer_name TEXT,
			archivist_id TEXT,
			archivist_name TEXT,
			remark TEXT DEFAULT '',
			info_incomplete INTEGER DEFAULT 0,
			info_missing_fields TEXT DEFAULT '[]',
			latest_evidence TEXT DEFAULT '',
			latest_exception_reason TEXT DEFAULT '',
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL,
			historical_record_id TEXT,
			is_duplicate_blocked INTEGER DEFAULT 0,
			block_reason TEXT DEFAULT ''
		)`,
		`CREATE TABLE IF NOT EXISTS borrow_audit_trails (
			id TEXT PRIMARY KEY,
			borrow_record_id TEXT NOT NULL,
			action_type TEXT NOT NULL,
			operator_id TEXT NOT NULL,
			operator_name TEXT NOT NULL,
			operator_role TEXT NOT NULL,
			from_status TEXT NOT NULL,
			to_status TEXT NOT NULL,
			evidence TEXT DEFAULT '',
			exception_reason TEXT DEFAULT '',
			remark TEXT DEFAULT '',
			timestamp DATETIME NOT NULL,
			FOREIGN KEY(borrow_record_id) REFERENCES borrow_records(id)
		)`,
		`CREATE TABLE IF NOT EXISTS borrow_evidences (
			id TEXT PRIMARY KEY,
			borrow_record_id TEXT NOT NULL,
			audit_trail_id TEXT NOT NULL,
			file_name TEXT NOT NULL,
			file_type TEXT NOT NULL,
			file_data TEXT NOT NULL,
			uploaded_at DATETIME NOT NULL,
			FOREIGN KEY(borrow_record_id) REFERENCES borrow_records(id),
			FOREIGN KEY(audit_trail_id) REFERENCES borrow_audit_trails(id)
		)`,
		`CREATE INDEX IF NOT EXISTS idx_borrow_status ON borrow_records(status)`,
		`CREATE INDEX IF NOT EXISTS idx_borrow_info_inc ON borrow_records(info_incomplete)`,
		`CREATE INDEX IF NOT EXISTS idx_audit_record ON borrow_audit_trails(borrow_record_id)`,
		`CREATE INDEX IF NOT EXISTS idx_borrow_dup ON borrow_records(reader_card_no, book_isbn, borrow_date)`,
	}
	for _, s := range stmts {
		if _, err := DB.Exec(s); err != nil {
			return err
		}
	}
	return nil
}

func migrateColumns() error {
	addCols := []struct {
		table, col, def string
	}{
		{"borrow_records", "overdue_fee_paid_proof", "TEXT DEFAULT ''"},
		{"borrow_records", "latest_evidence", "TEXT DEFAULT ''"},
		{"borrow_records", "latest_exception_reason", "TEXT DEFAULT ''"},
		{"borrow_audit_trails", "missing_fields_snapshot", "TEXT DEFAULT ''"},
	}
	for _, c := range addCols {
		DB.Exec("ALTER TABLE " + c.table + " ADD COLUMN " + c.col + " " + c.def)
	}
	return nil
}

func seedUsers() error {
	users := []model.User{
		{ID: "u1", Username: "registrar01", Password: "registrar123", Role: model.RoleRegistrar, Name: "王登记"},
		{ID: "u2", Username: "reviewer01", Password: "reviewer123", Role: model.RoleReviewer, Name: "李审核"},
		{ID: "u3", Username: "archivist01", Password: "archivist123", Role: model.RoleArchivist, Name: "张复核"},
	}
	for _, u := range users {
		_, err := DB.Exec(`INSERT OR IGNORE INTO users (id, username, password, role, name) VALUES (?, ?, ?, ?, ?)`,
			u.ID, u.Username, u.Password, u.Role, u.Name)
		if err != nil {
			return err
		}
	}
	return nil
}

func DetectMissingFields(r *model.BorrowRecord) []string {
	missing := []string{}
	if r.ReaderCardNo == "" {
		missing = append(missing, "reader_card_no")
	}
	if r.ReaderName == "" {
		missing = append(missing, "reader_name")
	}
	if r.BookISBN == "" {
		missing = append(missing, "book_isbn")
	}
	if r.BookTitle == "" {
		missing = append(missing, "book_title")
	}
	if r.BorrowDate == "" {
		missing = append(missing, "borrow_date")
	}
	if r.DueDate == "" {
		missing = append(missing, "due_date")
	}
	if r.ReturnDate == nil || *r.ReturnDate == "" {
		missing = append(missing, "return_date")
	}
	hasOverdue := r.OverdueDays != nil && *r.OverdueDays > 0
	if hasOverdue {
		if r.OverdueFee == nil {
			missing = append(missing, "overdue_fee")
		}
		if r.OverdueFeePaidProof == "" {
			missing = append(missing, "overdue_fee_paid_proof")
		}
	}
	r.InfoMissingFields = missing
	r.InfoIncomplete = len(missing) > 0
	return missing
}

func RecalcAndWriteback(r *model.BorrowRecord) []string {
	missing := DetectMissingFields(r)
	missingJSON, _ := json.Marshal(missing)
	DB.Exec(`UPDATE borrow_records SET info_incomplete = ?, info_missing_fields = ?, updated_at = ? WHERE id = ?`,
		boolToInt(len(missing) > 0), string(missingJSON), time.Now(), r.ID)
	return missing
}

func WriteIncompleteBlockTrace(r *model.BorrowRecord, missingFields []string,
	operatorID, operatorName string, operatorRole model.Role, actionType model.ActionType,
	evidence, exceptionReason, blockRemark string) (string, string, string) {
	if evidence == "" {
		evidence = "信息不齐拦截确认单_" + r.ID + ".txt"
	}
	exReason := exceptionReason
	if exReason == "" {
		exReason = "借阅登记、逾期处理信息不齐：" + strings.Join(missingFields, "、")
	}
	if blockRemark == "" {
		blockRemark = fmt.Sprintf(
			"[拦截留痕] %s 尝试 %s，因借阅登记/逾期处理信息不齐被拒绝，借阅记录停在原队列 %s，缺失字段：%s",
			operatorName, actionType, r.Status, strings.Join(missingFields, "、"))
	}
	tx, err := DB.Begin()
	if err != nil {
		return evidence, exReason, blockRemark
	}
	_, err = tx.Exec(`UPDATE borrow_records SET
		latest_evidence = ?, latest_exception_reason = ?, remark = ?, updated_at = ? WHERE id = ?`,
		evidence, exReason, blockRemark, time.Now(), r.ID)
	if err != nil {
		tx.Rollback()
		return evidence, exReason, blockRemark
	}
	atID := "at_" + uuid.New().String()
	fromTo := r.Status
	missJSON, _ := json.Marshal(missingFields)
	_, err = tx.Exec(`INSERT INTO borrow_audit_trails
		(id, borrow_record_id, action_type, operator_id, operator_name, operator_role,
		 from_status, to_status, evidence, exception_reason, remark, timestamp, missing_fields_snapshot)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		atID, r.ID, string(actionType), operatorID, operatorName, string(operatorRole),
		fromTo, fromTo, evidence, exReason, blockRemark, time.Now(), string(missJSON))
	if err != nil {
		tx.Rollback()
		return evidence, exReason, blockRemark
	}
	tx.Commit()
	r.LatestEvidence = evidence
	r.LatestExceptionReason = exReason
	r.Remark = blockRemark
	return evidence, exReason, blockRemark
}

func ptr[T any](v T) *T { return &v }
func boolToInt(b bool) int {
	if b {
		return 1
	}
	return 0
}
func intToBool(i int) bool { return i != 0 }

func seedBorrowRecords() error {
	var count int
	DB.QueryRow("SELECT COUNT(*) FROM borrow_records").Scan(&count)
	if count > 0 {
		return nil
	}
	now := time.Now()

	type rec struct {
		r    model.BorrowRecord
		at   model.BorrowAuditTrail
		ats  []model.BorrowAuditTrail
	}
	od8 := 8
	of4 := 4.0
	od0 := 0
	of0 := 0.0
	od30 := 30
	of15 := 15.0
	od5 := 5
	of25 := 2.5
	od18 := 18
	of9 := 9.0
	od25 := 25
	of125 := 12.5
	od40 := 40
	of20 := 20.0

	makeRecord := func(id, card, name, isbn, title, bdate, ddate string,
		rdate *string, od *int, of *float64, paidProof string,
		status model.BorrowRecordStatus, regID, regName *string,
		revID, revName *string, arcID, arcName *string,
		remark string, incomplete bool, missing []string,
		histID *string, dupBlocked bool, blockReason string,
		latestEv, latestEx string, created, updated time.Time) model.BorrowRecord {
		return model.BorrowRecord{
			ID: id, ReaderCardNo: card, ReaderName: name, BookISBN: isbn, BookTitle: title,
			BorrowDate: bdate, DueDate: ddate, ReturnDate: rdate, OverdueDays: od, OverdueFee: of,
			OverdueFeePaidProof: paidProof, Status: status,
			RegistrarID: regID, RegistrarName: regName,
			ReviewerID: revID, ReviewerName: revName,
			ArchivistID: arcID, ArchivistName: arcName,
			Remark: remark, InfoIncomplete: incomplete, InfoMissingFields: missing,
			HistoricalRecordID: histID, IsDuplicateBlocked: dupBlocked, BlockReason: blockReason,
			LatestEvidence: latestEv, LatestExceptionReason: latestEx,
			CreatedAt: created, UpdatedAt: updated,
		}
	}

	records := []rec{
		{
			r: makeRecord("br001", "C2024001", "刘小明", "978711100001", "Go语言编程",
				"2026-05-01", "2026-05-31", ptr("2026-05-28"), &od0, &of0, "",
				model.StatusRegistered, ptr("u1"), ptr("王登记"), nil, nil, nil, nil,
				"借阅登记信息齐全：归还日期=2026-05-28，逾期天数=0，无需逾期费用与缴费凭证", false, []string{},
				nil, false, "", "借阅单扫描件_br001.jpg", "",
				now.AddDate(0, 0, -10), now.AddDate(0, 0, -10)),
			at: model.BorrowAuditTrail{
				ID: "at001", BorrowRecordID: "br001", ActionType: model.ActionRegister,
				OperatorID: "u1", OperatorName: "王登记", OperatorRole: model.RoleRegistrar,
				FromStatus: model.StatusPendingRegistration, ToStatus: model.StatusRegistered,
				Evidence: "借阅单扫描件_br001.jpg", ExceptionReason: "",
				Remark: "借阅记录登记完成：借阅登记7项必填字段齐全（含return_date=2026-05-28），逾期天数=0，无需逾期费用与缴费凭证，信息齐全可流转",
				Timestamp: now.AddDate(0, 0, -10),
			},
		},
		{
			r: makeRecord("br002", "C2024002", "赵小红", "978711100002", "分布式系统原理",
				"2026-04-15", "2026-05-15", nil, &od30, &of15, "",
				model.StatusPendingCorrection, ptr("u1"), ptr("王登记"), nil, nil, nil, nil,
				"借阅登记、逾期处理信息不齐（缺归还日期、逾期费用缴纳凭证），停在原队列 pending_correction",
				true, []string{"return_date", "overdue_fee_paid_proof"},
				nil, false, "",
				"逾期清单_2026Q2.xlsx", "借阅登记、逾期处理信息不齐：return_date, overdue_fee_paid_proof",
				now.AddDate(0, 0, -8), now.AddDate(0, 0, -5)),
			at: model.BorrowAuditTrail{
				ID: "at002", BorrowRecordID: "br002", ActionType: model.ActionRequestCorrect,
				OperatorID: "u1", OperatorName: "王登记", OperatorRole: model.RoleRegistrar,
				FromStatus: model.StatusRegistered, ToStatus: model.StatusPendingCorrection,
				Evidence: "逾期清单_2026Q2.xlsx",
				ExceptionReason: "借阅登记、逾期处理信息不齐：缺 return_date（归还日期）、overdue_fee_paid_proof（逾期费用缴纳凭证）",
				Remark: "逾期天数>0，但无归还日期、逾期费用缴纳凭证；按规则借阅记录停在原队列 pending_correction，不进入核验/归档流程",
				Timestamp: now.AddDate(0, 0, -5),
			},
		},
		{
			r: makeRecord("br003", "C2024003", "孙小强", "978711100003", "数据库系统概念",
				"2026-03-10", "2026-04-10", ptr("2026-04-18"), &od8, &of4, "缴费凭条_支付号P20260418009.jpg",
				model.StatusUnderReview, ptr("u1"), ptr("王登记"), ptr("u2"), ptr("李审核"), nil, nil,
				"借阅登记、逾期处理信息齐全，借阅审核主管办理核验中",
				false, []string{},
				nil, false, "",
				"逾期缴费凭证_br003.png", "",
				now.AddDate(0, 0, -15), now.AddDate(0, 0, -3)),
			at: model.BorrowAuditTrail{
				ID: "at003", BorrowRecordID: "br003", ActionType: model.ActionProcess,
				OperatorID: "u2", OperatorName: "李审核", OperatorRole: model.RoleReviewer,
				FromStatus: model.StatusRegistered, ToStatus: model.StatusUnderReview,
				Evidence: "逾期缴费凭证_br003.png", ExceptionReason: "",
				Remark: "借阅审核主管开始办理核验；借阅登记与逾期处理信息（归还日期、逾期天数、逾期费用、缴费凭证）齐全",
				Timestamp: now.AddDate(0, 0, -3),
			},
		},
		{
			r: makeRecord("br004", "C2024004", "周小美", "978711100004", "微服务架构设计",
				"2026-02-20", "2026-03-20", ptr("2026-03-20"), &od0, &of0, "",
				model.StatusReviewed, ptr("u1"), ptr("王登记"), ptr("u2"), ptr("李审核"), nil, nil,
				"借阅登记、逾期处理信息齐全，已核验完成，等待图书馆复核负责人归档",
				false, []string{},
				nil, false, "",
				"归还确认单_br004.jpg", "",
				now.AddDate(0, 0, -20), now.AddDate(0, 0, -2)),
			at: model.BorrowAuditTrail{
				ID: "at004", BorrowRecordID: "br004", ActionType: model.ActionProcess,
				OperatorID: "u2", OperatorName: "李审核", OperatorRole: model.RoleReviewer,
				FromStatus: model.StatusUnderReview, ToStatus: model.StatusReviewed,
				Evidence: "归还确认单_br004.jpg", ExceptionReason: "",
				Remark: "借阅审核主管办理核验通过；逾期天数=0，无需逾期费用凭证",
				Timestamp: now.AddDate(0, 0, -2),
			},
		},
		{
			r: makeRecord("br005", "C2024005", "吴小伟", "978711100005", "算法导论",
				"2026-01-10", "2026-02-10", ptr("2026-02-09"), &od0, &of0, "",
				model.StatusArchived, ptr("u1"), ptr("王登记"), ptr("u2"), ptr("李审核"), ptr("u3"), ptr("张复核"),
				"借阅登记、逾期处理信息齐全，图书馆复核负责人完成归档（全链路完成）",
				false, []string{},
				nil, false, "",
				"归档清单_202606_第5册.pdf", "",
				now.AddDate(0, 0, -30), now.AddDate(0, 0, -1)),
			at: model.BorrowAuditTrail{
				ID: "at005", BorrowRecordID: "br005", ActionType: model.ActionArchive,
				OperatorID: "u3", OperatorName: "张复核", OperatorRole: model.RoleArchivist,
				FromStatus: model.StatusReviewed, ToStatus: model.StatusArchived,
				Evidence: "归档清单_202606_第5册.pdf", ExceptionReason: "",
				Remark: "图书馆复核负责人归档：借阅登记信息齐全，归还日期=2026-02-09，逾期天数=0，无需逾期费用凭证",
				Timestamp: now.AddDate(0, 0, -1),
			},
		},
		{
			r: makeRecord("br006", "C2024001", "刘小明", "978711100001", "Go语言编程",
				"2026-05-01", "2026-05-31", ptr("2026-05-28"), &od0, &of0, "",
				model.StatusPendingRegistration, nil, nil, nil, nil, nil, nil,
				"",
				false, []string{},
				ptr("br001"), true,
				"检测到重复补录：读者证号C2024001 + ISBN978711100001 + 借阅日期2026-05-01 已存在（ID: br001），按历史追溯规则拦截，防止覆盖写入。借阅记录停在原队列 pending_registration，不进入任何后续流程。",
				"查重报告_br006.txt", "重复补录拦截",
				now.AddDate(0, 0, -4), now.AddDate(0, 0, -4)),
			at: model.BorrowAuditTrail{
				ID: "at006", BorrowRecordID: "br006", ActionType: model.ActionReject,
				OperatorID: "u1", OperatorName: "王登记", OperatorRole: model.RoleRegistrar,
				FromStatus: model.StatusPendingRegistration, ToStatus: model.StatusPendingRegistration,
				Evidence: "查重报告_br006.txt", ExceptionReason: "重复补录拦截：读者证号+ISBN+借阅日期三要素与 br001 完全一致",
				Remark: "历史追溯规则命中，借阅记录停在原队列 pending_registration，保留拦截原因供追溯，不覆盖 br001",
				Timestamp: now.AddDate(0, 0, -4),
			},
		},
		{
			r: makeRecord("br007", "C2024006", "郑小琳", "978711100006", "机器学习实战",
				"2026-03-01", "2026-03-31", ptr("2026-04-25"), &od5, &of25, "",
				model.StatusPendingCorrection, ptr("u1"), ptr("王登记"), nil, nil, nil, nil,
				"部分补正：归还日期已填写，逾期费用已填写，仍缺逾期费用缴纳凭证 → 停在原队列 pending_correction",
				true, []string{"overdue_fee_paid_proof"},
				nil, false, "",
				"部分补正说明_br007.txt", "仍缺 overdue_fee_paid_proof",
				now.AddDate(0, 0, -12), now.AddDate(0, 0, -6)),
			at: model.BorrowAuditTrail{
				ID: "at007", BorrowRecordID: "br007", ActionType: model.ActionCorrect,
				OperatorID: "u1", OperatorName: "王登记", OperatorRole: model.RoleRegistrar,
				FromStatus: model.StatusPendingCorrection, ToStatus: model.StatusPendingCorrection,
				Evidence: "部分补正说明_br007.txt",
				ExceptionReason: "仍缺：overdue_fee_paid_proof（逾期费用缴纳凭证）",
				Remark: "借阅登记员部分补正：已补归还日期、逾期天数、逾期费用；但逾期费用缴纳凭证未提供，信息仍不齐 → 借阅记录继续停在原队列 pending_correction",
				Timestamp: now.AddDate(0, 0, -6),
			},
		},
		{
			r: makeRecord("br008", "C2024007", "何晓娟", "978711100007", "操作系统原理",
				"2026-02-15", "2026-03-15", nil, &od18, &of9, "",
				model.StatusUnderReview, ptr("u1"), ptr("王登记"), ptr("u2"), ptr("李审核"), nil, nil,
				"",
				true, []string{"return_date", "overdue_fee_paid_proof"},
				nil, false, "",
				"信息不齐拦截确认单_br008.txt",
				"借阅登记、逾期处理信息不齐：return_date、overdue_fee_paid_proof",
				now.AddDate(0, 0, -14), now.AddDate(0, 0, -3)),
			at: model.BorrowAuditTrail{
				ID: "at008", BorrowRecordID: "br008", ActionType: model.ActionRegister,
				OperatorID: "u1", OperatorName: "王登记", OperatorRole: model.RoleRegistrar,
				FromStatus: model.StatusPendingRegistration, ToStatus: model.StatusUnderReview,
				Evidence: "借阅登记单_br008.jpg", ExceptionReason: "归还日期与逾期凭证未提供，登记员提交核验待确认",
				Remark: "借阅登记员登记后直接提交借阅审核主管核验（登记时漏填归还日期，未察觉）",
				Timestamp: now.AddDate(0, 0, -14),
			},
			ats: []model.BorrowAuditTrail{
				{
					ID: "at009", BorrowRecordID: "br008", ActionType: model.ActionProcess,
					OperatorID: "u2", OperatorName: "李审核", OperatorRole: model.RoleReviewer,
					FromStatus: model.StatusUnderReview, ToStatus: model.StatusUnderReview,
					Evidence: "信息不齐拦截确认单_br008.txt",
					ExceptionReason: "借阅登记、逾期处理信息不齐：return_date、overdue_fee_paid_proof",
					Remark: "[拦截留痕] 李审核 尝试 办理核验，因借阅登记/逾期处理信息不齐被拒绝，借阅记录停在原队列 under_review，缺失字段：return_date、overdue_fee_paid_proof",
					Timestamp: now.AddDate(0, 0, -3),
				},
			},
		},
		{
			r: makeRecord("br009", "C2024008", "周小斌", "978711100008", "数据库系统原理",
				"2026-01-10", "2026-02-10", nil, &od25, &of125, "",
				model.StatusReviewed, ptr("u1"), ptr("王登记"), ptr("u2"), ptr("李审核"), nil, nil,
				"",
				true, []string{"return_date", "overdue_fee_paid_proof"},
				nil, false, "",
				"信息不齐拦截确认单_br009.txt",
				"借阅登记、逾期处理信息不齐：return_date、overdue_fee_paid_proof",
				now.AddDate(0, 0, -20), now.AddDate(0, 0, -2)),
			at: model.BorrowAuditTrail{
				ID: "at010", BorrowRecordID: "br009", ActionType: model.ActionProcess,
				OperatorID: "u2", OperatorName: "李审核", OperatorRole: model.RoleReviewer,
				FromStatus: model.StatusUnderReview, ToStatus: model.StatusReviewed,
				Evidence: "核验单_br009.pdf", ExceptionReason: "",
				Remark: "借阅审核主管办理核验通过（登记员手工标注归还日期，核验后发现未填写）",
				Timestamp: now.AddDate(0, 0, -10),
			},
			ats: []model.BorrowAuditTrail{
				{
					ID: "at011", BorrowRecordID: "br009", ActionType: model.ActionRecheck,
					OperatorID: "u3", OperatorName: "张复核", OperatorRole: model.RoleArchivist,
					FromStatus: model.StatusReviewed, ToStatus: model.StatusReviewed,
					Evidence: "信息不齐拦截确认单_br009.txt",
					ExceptionReason: "借阅登记、逾期处理信息不齐：return_date、overdue_fee_paid_proof",
					Remark: "[拦截留痕] 张复核 尝试 复核，因借阅登记/逾期处理信息不齐被拒绝，借阅记录停在原队列 reviewed，缺失字段：return_date、overdue_fee_paid_proof",
					Timestamp: now.AddDate(0, 0, -2),
				},
			},
		},
		{
			r: makeRecord("br010", "C2024009", "吴小峰", "978711100009", "计算机网络",
				"2025-12-01", "2025-12-31", nil, &od40, &of20, "",
				model.StatusReviewed, ptr("u1"), ptr("王登记"), ptr("u2"), ptr("李审核"), nil, nil,
				"",
				true, []string{"return_date", "overdue_fee_paid_proof"},
				nil, false, "",
				"信息不齐拦截确认单_br010.txt",
				"借阅登记、逾期处理信息不齐：return_date、overdue_fee_paid_proof",
				now.AddDate(0, 0, -30), now.AddDate(0, 0, -1)),
			at: model.BorrowAuditTrail{
				ID: "at012", BorrowRecordID: "br010", ActionType: model.ActionRecheck,
				OperatorID: "u3", OperatorName: "张复核", OperatorRole: model.RoleArchivist,
				FromStatus: model.StatusPendingRecheck, ToStatus: model.StatusReviewed,
				Evidence: "复核意见书_br010.pdf", ExceptionReason: "",
				Remark: "图书馆复核负责人复核通过（归档前检查发现缺失字段）",
				Timestamp: now.AddDate(0, 0, -8),
			},
			ats: []model.BorrowAuditTrail{
				{
					ID: "at013", BorrowRecordID: "br010", ActionType: model.ActionArchive,
					OperatorID: "u3", OperatorName: "张复核", OperatorRole: model.RoleArchivist,
					FromStatus: model.StatusReviewed, ToStatus: model.StatusReviewed,
					Evidence: "信息不齐拦截确认单_br010.txt",
					ExceptionReason: "借阅登记、逾期处理信息不齐：return_date、overdue_fee_paid_proof",
					Remark: "[拦截留痕] 张复核 尝试 归档，因借阅登记/逾期处理信息不齐被拒绝，借阅记录停在原队列 reviewed，缺失字段：return_date、overdue_fee_paid_proof",
					Timestamp: now.AddDate(0, 0, -1),
				},
			},
		},
	}

	for _, item := range records {
		missingFields, _ := json.Marshal(item.r.InfoMissingFields)
		_, err := DB.Exec(`INSERT INTO borrow_records (
			id, reader_card_no, reader_name, book_isbn, book_title, borrow_date, due_date, return_date,
			overdue_days, overdue_fee, overdue_fee_paid_proof, status,
			registrar_id, registrar_name, reviewer_id, reviewer_name,
			archivist_id, archivist_name, remark, info_incomplete, info_missing_fields,
			latest_evidence, latest_exception_reason, created_at, updated_at,
			historical_record_id, is_duplicate_blocked, block_reason
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			item.r.ID, item.r.ReaderCardNo, item.r.ReaderName, item.r.BookISBN, item.r.BookTitle,
			item.r.BorrowDate, item.r.DueDate, item.r.ReturnDate,
			item.r.OverdueDays, item.r.OverdueFee, item.r.OverdueFeePaidProof, item.r.Status,
			item.r.RegistrarID, item.r.RegistrarName, item.r.ReviewerID, item.r.ReviewerName,
			item.r.ArchivistID, item.r.ArchivistName, item.r.Remark,
			boolToInt(item.r.InfoIncomplete), string(missingFields),
			item.r.LatestEvidence, item.r.LatestExceptionReason,
			item.r.CreatedAt, item.r.UpdatedAt,
			item.r.HistoricalRecordID, boolToInt(item.r.IsDuplicateBlocked), item.r.BlockReason)
		if err != nil {
			log.Printf("seed br %s err: %v", item.r.ID, err)
			return err
		}
		missSnapshot, _ := json.Marshal([]string{})
		_, err = DB.Exec(`INSERT INTO borrow_audit_trails (
			id, borrow_record_id, action_type, operator_id, operator_name, operator_role,
			from_status, to_status, evidence, exception_reason, remark, timestamp, missing_fields_snapshot
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			item.at.ID, item.at.BorrowRecordID, item.at.ActionType, item.at.OperatorID,
			item.at.OperatorName, item.at.OperatorRole, item.at.FromStatus, item.at.ToStatus,
			item.at.Evidence, item.at.ExceptionReason, item.at.Remark, item.at.Timestamp, string(missSnapshot))
		if err != nil {
			log.Printf("seed at %s err: %v", item.at.ID, err)
			return err
		}
		for _, at := range item.ats {
			missSnapshot, _ := json.Marshal(item.r.InfoMissingFields)
			_, err = DB.Exec(`INSERT INTO borrow_audit_trails (
				id, borrow_record_id, action_type, operator_id, operator_name, operator_role,
				from_status, to_status, evidence, exception_reason, remark, timestamp, missing_fields_snapshot
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				at.ID, at.BorrowRecordID, at.ActionType, at.OperatorID,
				at.OperatorName, at.OperatorRole, at.FromStatus, at.ToStatus,
				at.Evidence, at.ExceptionReason, at.Remark, at.Timestamp, string(missSnapshot))
			if err != nil {
				log.Printf("seed extra at %s err: %v", at.ID, err)
				return err
			}
		}
	}
	log.Printf("seeded %d borrow_records", len(records))
	return nil
}

func ScanBorrowRecord(rows *sql.Rows) (model.BorrowRecord, error) {
	var r model.BorrowRecord
	var returnDate, registrarID, registrarName, reviewerID, reviewerName sql.NullString
	var archivistID, archivistName, historicalRecordID sql.NullString
	var overdueDays sql.NullInt64
	var overdueFee sql.NullFloat64
	var missingFieldsJSON string
	var infoIncomplete, isDupBlocked int
	var overdueFeePaidProof, latestEvidence, latestExceptionReason sql.NullString
	err := rows.Scan(
		&r.ID, &r.ReaderCardNo, &r.ReaderName, &r.BookISBN, &r.BookTitle,
		&r.BorrowDate, &r.DueDate, &returnDate, &overdueDays, &overdueFee,
		&overdueFeePaidProof,
		&r.Status, &registrarID, &registrarName, &reviewerID, &reviewerName,
		&archivistID, &archivistName, &r.Remark, &infoIncomplete, &missingFieldsJSON,
		&latestEvidence, &latestExceptionReason,
		&r.CreatedAt, &r.UpdatedAt, &historicalRecordID, &isDupBlocked, &r.BlockReason,
	)
	if err != nil {
		return r, err
	}
	if returnDate.Valid {
		r.ReturnDate = &returnDate.String
	}
	if overdueDays.Valid {
		d := int(overdueDays.Int64)
		r.OverdueDays = &d
	}
	if overdueFee.Valid {
		r.OverdueFee = &overdueFee.Float64
	}
	if overdueFeePaidProof.Valid {
		r.OverdueFeePaidProof = overdueFeePaidProof.String
	}
	if latestEvidence.Valid {
		r.LatestEvidence = latestEvidence.String
	}
	if latestExceptionReason.Valid {
		r.LatestExceptionReason = latestExceptionReason.String
	}
	if registrarID.Valid {
		r.RegistrarID = &registrarID.String
		r.RegistrarName = &registrarName.String
	}
	if reviewerID.Valid {
		r.ReviewerID = &reviewerID.String
		r.ReviewerName = &reviewerName.String
	}
	if archivistID.Valid {
		r.ArchivistID = &archivistID.String
		r.ArchivistName = &archivistName.String
	}
	if historicalRecordID.Valid {
		r.HistoricalRecordID = &historicalRecordID.String
	}
	r.InfoIncomplete = intToBool(infoIncomplete)
	r.IsDuplicateBlocked = intToBool(isDupBlocked)
	json.Unmarshal([]byte(missingFieldsJSON), &r.InfoMissingFields)
	return r, nil
}
