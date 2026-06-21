package db

import (
	"database/sql"
	"encoding/json"
	"log"
	"time"

	_ "github.com/mattn/go-sqlite3"

	"library-trace/internal/model"
)

var DB *sql.DB

func InitDB(dbPath string) error {
	var err error
	DB, err = sql.Open("sqlite3", dbPath+"?_journal=WAL&_foreign_keys=on")
	if err != nil {
		return err
	}

	if err = createTables(); err != nil {
		return err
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
			reader_card_no TEXT NOT NULL,
			reader_name TEXT NOT NULL,
			book_isbn TEXT NOT NULL,
			book_title TEXT NOT NULL,
			borrow_date TEXT NOT NULL,
			due_date TEXT NOT NULL,
			return_date TEXT,
			overdue_days INTEGER,
			overdue_fee REAL,
			status TEXT NOT NULL,
			registrar_id TEXT,
			registrar_name TEXT,
			reviewer_id TEXT,
			reviewer_name TEXT,
			archivist_id TEXT,
			archivist_name TEXT,
			remark TEXT DEFAULT '',
			info_incomplete INTEGER DEFAULT 0,
			info_missing_fields TEXT DEFAULT '[]',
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
		`CREATE INDEX IF NOT EXISTS idx_audit_record ON borrow_audit_trails(borrow_record_id)`,
	}
	for _, s := range stmts {
		if _, err := DB.Exec(s); err != nil {
			return err
		}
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

func seedBorrowRecords() error {
	var count int
	DB.QueryRow("SELECT COUNT(*) FROM borrow_records").Scan(&count)
	if count > 0 {
		return nil
	}
	now := time.Now()
	records := []struct {
		r  model.BorrowRecord
		at model.BorrowAuditTrail
	}{
		{
			r: model.BorrowRecord{
				ID: "br001", ReaderCardNo: "C2024001", ReaderName: "刘小明", BookISBN: "978711100001",
				BookTitle: "Go语言编程", BorrowDate: "2026-05-01", DueDate: "2026-05-31",
				Status: model.StatusRegistered, RegistrarID: ptr("u1"), RegistrarName: ptr("王登记"),
				InfoIncomplete: false, InfoMissingFields: []string{},
				CreatedAt: now.AddDate(0, 0, -10), UpdatedAt: now.AddDate(0, 0, -10),
			},
			at: model.BorrowAuditTrail{
				ID: "at001", BorrowRecordID: "br001", ActionType: model.ActionRegister,
				OperatorID: "u1", OperatorName: "王登记", OperatorRole: model.RoleRegistrar,
				FromStatus: model.StatusPendingRegistration, ToStatus: model.StatusRegistered,
				Evidence: "借阅单扫描件_br001.jpg", ExceptionReason: "", Remark: "历史补录，资料齐全",
				Timestamp: now.AddDate(0, 0, -10),
			},
		},
		{
			r: model.BorrowRecord{
				ID: "br002", ReaderCardNo: "C2024002", ReaderName: "赵小红", BookISBN: "978711100002",
				BookTitle: "分布式系统原理", BorrowDate: "2026-04-15", DueDate: "2026-05-15",
				OverdueDays: ptr(30), OverdueFee: ptr(15.0),
				Status: model.StatusPendingCorrection, RegistrarID: ptr("u1"), RegistrarName: ptr("王登记"),
				InfoIncomplete: true, InfoMissingFields: []string{"return_date", "overdue_fee_paid_proof"},
				Remark: "逾期处理信息不齐，停在原队列等待补正",
				CreatedAt: now.AddDate(0, 0, -8), UpdatedAt: now.AddDate(0, 0, -5),
			},
			at: model.BorrowAuditTrail{
				ID: "at002", BorrowRecordID: "br002", ActionType: model.ActionRequestCorrect,
				OperatorID: "u1", OperatorName: "王登记", OperatorRole: model.RoleRegistrar,
				FromStatus: model.StatusRegistered, ToStatus: model.StatusPendingCorrection,
				Evidence: "逾期清单_2026Q2.xlsx", ExceptionReason: "借阅登记、逾期处理信息不齐",
				Remark: "缺少归还日期、逾期费用缴纳凭证，按规则停在原队列不流转",
				Timestamp: now.AddDate(0, 0, -5),
			},
		},
		{
			r: model.BorrowRecord{
				ID: "br003", ReaderCardNo: "C2024003", ReaderName: "孙小强", BookISBN: "978711100003",
				BookTitle: "数据库系统概念", BorrowDate: "2026-03-10", DueDate: "2026-04-10",
				ReturnDate: ptr("2026-04-18"), OverdueDays: ptr(8), OverdueFee: ptr(4.0),
				Status: model.StatusUnderReview, RegistrarID: ptr("u1"), RegistrarName: ptr("王登记"),
				ReviewerID: ptr("u2"), ReviewerName: ptr("李审核"),
				InfoIncomplete: false, InfoMissingFields: []string{},
				CreatedAt: now.AddDate(0, 0, -15), UpdatedAt: now.AddDate(0, 0, -3),
			},
			at: model.BorrowAuditTrail{
				ID: "at003", BorrowRecordID: "br003", ActionType: model.ActionProcess,
				OperatorID: "u2", OperatorName: "李审核", OperatorRole: model.RoleReviewer,
				FromStatus: model.StatusRegistered, ToStatus: model.StatusUnderReview,
				Evidence: "逾期缴费凭证_br003.png", ExceptionReason: "",
				Remark: "借阅审核主管开始办理核验", Timestamp: now.AddDate(0, 0, -3),
			},
		},
		{
			r: model.BorrowRecord{
				ID: "br004", ReaderCardNo: "C2024004", ReaderName: "周小美", BookISBN: "978711100004",
				BookTitle: "微服务架构设计", BorrowDate: "2026-02-20", DueDate: "2026-03-20",
				ReturnDate: ptr("2026-03-20"), OverdueDays: ptr(0), OverdueFee: ptr(0),
				Status: model.StatusReviewed, RegistrarID: ptr("u1"), RegistrarName: ptr("王登记"),
				ReviewerID: ptr("u2"), ReviewerName: ptr("李审核"),
				InfoIncomplete: false, InfoMissingFields: []string{},
				CreatedAt: now.AddDate(0, 0, -20), UpdatedAt: now.AddDate(0, 0, -2),
			},
			at: model.BorrowAuditTrail{
				ID: "at004", BorrowRecordID: "br004", ActionType: model.ActionProcess,
				OperatorID: "u2", OperatorName: "李审核", OperatorRole: model.RoleReviewer,
				FromStatus: model.StatusUnderReview, ToStatus: model.StatusReviewed,
				Evidence: "归还确认单_br004.jpg", ExceptionReason: "",
				Remark: "核验通过，已办理完毕", Timestamp: now.AddDate(0, 0, -2),
			},
		},
		{
			r: model.BorrowRecord{
				ID: "br005", ReaderCardNo: "C2024005", ReaderName: "吴小伟", BookISBN: "978711100005",
				BookTitle: "算法导论", BorrowDate: "2026-01-10", DueDate: "2026-02-10",
				ReturnDate: ptr("2026-02-09"), OverdueDays: ptr(0), OverdueFee: ptr(0),
				Status: model.StatusArchived, RegistrarID: ptr("u1"), RegistrarName: ptr("王登记"),
				ReviewerID: ptr("u2"), ReviewerName: ptr("李审核"),
				ArchivistID: ptr("u3"), ArchivistName: ptr("张复核"),
				InfoIncomplete: false, InfoMissingFields: []string{},
				CreatedAt: now.AddDate(0, 0, -30), UpdatedAt: now.AddDate(0, 0, -1),
			},
			at: model.BorrowAuditTrail{
				ID: "at005", BorrowRecordID: "br005", ActionType: model.ActionArchive,
				OperatorID: "u3", OperatorName: "张复核", OperatorRole: model.RoleArchivist,
				FromStatus: model.StatusReviewed, ToStatus: model.StatusArchived,
				Evidence: "归档清单_202606_第5册.pdf", ExceptionReason: "",
				Remark: "图书馆复核负责人完成归档", Timestamp: now.AddDate(0, 0, -1),
			},
		},
		{
			r: model.BorrowRecord{
				ID: "br006", ReaderCardNo: "C2024001", ReaderName: "刘小明", BookISBN: "978711100001",
				BookTitle: "Go语言编程", BorrowDate: "2026-05-01", DueDate: "2026-05-31",
				Status: model.StatusPendingRegistration,
				InfoIncomplete: false, InfoMissingFields: []string{},
				HistoricalRecordID: ptr("br001"), IsDuplicateBlocked: true,
				BlockReason: "检测到重复补录：读者证号C2024001 + ISBN978711100001 + 借阅日期2026-05-01 已存在（ID: br001），按历史追溯规则拦截，防止覆盖写入",
				CreatedAt: now.AddDate(0, 0, -4), UpdatedAt: now.AddDate(0, 0, -4),
			},
			at: model.BorrowAuditTrail{
				ID: "at006", BorrowRecordID: "br006", ActionType: model.ActionReject,
				OperatorID: "u1", OperatorName: "王登记", OperatorRole: model.RoleRegistrar,
				FromStatus: model.StatusPendingRegistration, ToStatus: model.StatusPendingRegistration,
				Evidence: "查重报告_br006.txt", ExceptionReason: "重复补录拦截",
				Remark: "与历史记录 br001 的借阅三要素完全一致，追溯入口返回拦截原因",
				Timestamp: now.AddDate(0, 0, -4),
			},
		},
	}
	for _, item := range records {
		missingFields, _ := json.Marshal(item.r.InfoMissingFields)
		_, err := DB.Exec(`INSERT INTO borrow_records (
			id, reader_card_no, reader_name, book_isbn, book_title, borrow_date, due_date, return_date,
			overdue_days, overdue_fee, status, registrar_id, registrar_name, reviewer_id, reviewer_name,
			archivist_id, archivist_name, remark, info_incomplete, info_missing_fields, created_at, updated_at,
			historical_record_id, is_duplicate_blocked, block_reason
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			item.r.ID, item.r.ReaderCardNo, item.r.ReaderName, item.r.BookISBN, item.r.BookTitle,
			item.r.BorrowDate, item.r.DueDate, item.r.ReturnDate, item.r.OverdueDays, item.r.OverdueFee,
			item.r.Status, item.r.RegistrarID, item.r.RegistrarName, item.r.ReviewerID, item.r.ReviewerName,
			item.r.ArchivistID, item.r.ArchivistName, item.r.Remark,
			boolToInt(item.r.InfoIncomplete), string(missingFields),
			item.r.CreatedAt, item.r.UpdatedAt, item.r.HistoricalRecordID,
			boolToInt(item.r.IsDuplicateBlocked), item.r.BlockReason)
		if err != nil {
			log.Printf("seed br err: %v", err)
			return err
		}
		_, err = DB.Exec(`INSERT INTO borrow_audit_trails (
			id, borrow_record_id, action_type, operator_id, operator_name, operator_role,
			from_status, to_status, evidence, exception_reason, remark, timestamp
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			item.at.ID, item.at.BorrowRecordID, item.at.ActionType, item.at.OperatorID,
			item.at.OperatorName, item.at.OperatorRole, item.at.FromStatus, item.at.ToStatus,
			item.at.Evidence, item.at.ExceptionReason, item.at.Remark, item.at.Timestamp)
		if err != nil {
			return err
		}
	}
	return nil
}

func ptr[T any](v T) *T { return &v }
func boolToInt(b bool) int {
	if b {
		return 1
	}
	return 0
}
func intToBool(i int) bool { return i != 0 }

func ScanBorrowRecord(rows *sql.Rows) (model.BorrowRecord, error) {
	var r model.BorrowRecord
	var returnDate, registrarID, registrarName, reviewerID, reviewerName sql.NullString
	var archivistID, archivistName, historicalRecordID sql.NullString
	var overdueDays sql.NullInt64
	var overdueFee sql.NullFloat64
	var missingFieldsJSON string
	var infoIncomplete, isDupBlocked int
	err := rows.Scan(
		&r.ID, &r.ReaderCardNo, &r.ReaderName, &r.BookISBN, &r.BookTitle,
		&r.BorrowDate, &r.DueDate, &returnDate, &overdueDays, &overdueFee,
		&r.Status, &registrarID, &registrarName, &reviewerID, &reviewerName,
		&archivistID, &archivistName, &r.Remark, &infoIncomplete, &missingFieldsJSON,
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
