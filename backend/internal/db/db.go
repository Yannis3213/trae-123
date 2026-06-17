package db

import (
	"database/sql"
	"log"
	"time"

	"library-il-system/internal/models"

	_ "github.com/mattn/go-sqlite3"
	"golang.org/x/crypto/bcrypt"
)

var database *sql.DB

func InitDB(path string) error {
	var err error
	database, err = sql.Open("sqlite3", path+"?_journal_mode=WAL&_foreign_keys=on")
	if err != nil {
		return err
	}

	if err = createTables(); err != nil {
		return err
	}

	return nil
}

func Close() {
	if database != nil {
		database.Close()
	}
}

func GetDB() *sql.DB {
	return database
}

func createTables() error {
	statements := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			username TEXT UNIQUE NOT NULL,
			password_hash TEXT NOT NULL,
			name TEXT NOT NULL,
			role TEXT NOT NULL,
			dept TEXT NOT NULL,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS applications (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			application_no TEXT UNIQUE NOT NULL,
			title TEXT NOT NULL,
			borrower_library TEXT NOT NULL,
			lender_library TEXT NOT NULL,
			book_title TEXT NOT NULL,
			book_author TEXT NOT NULL,
			isbn TEXT,
			status TEXT NOT NULL DEFAULT 'pending_receive',
			flow_phase TEXT NOT NULL DEFAULT 'draft',
			is_archived INTEGER DEFAULT 0,
			exception_reason TEXT,
			correction_note TEXT,
			review_note TEXT,
			created_by INTEGER NOT NULL,
			supervisor_id INTEGER,
			reviewer_id INTEGER,
			expected_return_date TEXT,
			actual_return_date TEXT,
			is_overdue INTEGER DEFAULT 0,
			is_monthly_batch INTEGER DEFAULT 0,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			submitted_at DATETIME,
			approved_at DATETIME,
			received_at DATETIME,
			reviewed_at DATETIME,
			archived_at DATETIME,
			FOREIGN KEY (created_by) REFERENCES users(id),
			FOREIGN KEY (supervisor_id) REFERENCES users(id),
			FOREIGN KEY (reviewer_id) REFERENCES users(id)
		)`,
		`CREATE TABLE IF NOT EXISTS process_records (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			application_id INTEGER NOT NULL,
			operator_id INTEGER NOT NULL,
			action TEXT NOT NULL,
			from_status TEXT NOT NULL DEFAULT '',
			to_status TEXT NOT NULL DEFAULT '',
			from_phase TEXT NOT NULL DEFAULT '',
			to_phase TEXT NOT NULL DEFAULT '',
			remark TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
			FOREIGN KEY (operator_id) REFERENCES users(id)
		)`,
		`CREATE TABLE IF NOT EXISTS attachments (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			application_id INTEGER NOT NULL,
			file_name TEXT NOT NULL,
			file_type TEXT,
			file_size INTEGER DEFAULT 0,
			uploaded_by INTEGER NOT NULL,
			evidence_type TEXT DEFAULT 'document',
			description TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
			FOREIGN KEY (uploaded_by) REFERENCES users(id)
		)`,
		`CREATE TABLE IF NOT EXISTS audit_notes (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			application_id INTEGER NOT NULL,
			operator_id INTEGER NOT NULL,
			note_type TEXT NOT NULL,
			content TEXT NOT NULL,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
			FOREIGN KEY (operator_id) REFERENCES users(id)
		)`,
		`CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status)`,
		`CREATE INDEX IF NOT EXISTS idx_applications_phase ON applications(flow_phase)`,
		`CREATE INDEX IF NOT EXISTS idx_applications_created_by ON applications(created_by)`,
		`CREATE INDEX IF NOT EXISTS idx_records_application ON process_records(application_id)`,
		`CREATE INDEX IF NOT EXISTS idx_attachments_application ON attachments(application_id)`,
		`CREATE INDEX IF NOT EXISTS idx_audit_application ON audit_notes(application_id)`,
	}

	for _, stmt := range statements {
		if _, err := database.Exec(stmt); err != nil {
			return err
		}
	}

	return nil
}

func SeedDemoData() error {
	var count int
	err := database.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	log.Println("Seeding demo data...")

	users := []struct {
		username string
		password string
		name     string
		role     models.UserRole
		dept     string
	}{
		{"registrar1", "123456", "张流通", models.RoleRegistrar, "流通部"},
		{"registrar2", "123456", "李采编", models.RoleRegistrar, "采编部"},
		{"supervisor1", "123456", "王审核", models.RoleSupervisor, "馆际互借部"},
		{"reviewer1", "123456", "赵馆长", models.RoleReviewer, "馆领导"},
	}

	userIDs := make(map[string]int64)
	for _, u := range users {
		hash, err := bcrypt.GenerateFromPassword([]byte(u.password), bcrypt.DefaultCost)
		if err != nil {
			return err
		}
		result, err := database.Exec(
			"INSERT INTO users (username, password_hash, name, role, dept) VALUES (?, ?, ?, ?, ?)",
			u.username, string(hash), u.name, u.role, u.dept,
		)
		if err != nil {
			return err
		}
		id, _ := result.LastInsertId()
		userIDs[u.username] = id
	}

	applications := []struct {
		no              string
		title           string
		borrowerLib     string
		lenderLib       string
		bookTitle       string
		bookAuthor      string
		isbn            string
		status          models.ApplicationStatus
		flowPhase       models.FlowPhase
		isArchived      bool
		createdBy       string
		exceptionReason string
		correctionNote  string
		reviewNote      string
		expectedReturn  string
		isOverdue       bool
		isMonthly       bool
	}{
		{
			"IL-2026-0001", "北京大学图书馆-数据结构申请",
			"北京大学图书馆", "清华大学图书馆",
			"数据结构与算法分析", "Mark Allen Weiss",
			"978-7-111-37775-9",
			models.StatusPendingReceive, models.PhaseSubmitted, false,
			"registrar1",
			"", "", "",
			"2026-07-15", false, true,
		},
		{
			"IL-2026-0002", "国家图书馆-人工智能资料申请",
			"国家图书馆", "中科院文献情报中心",
			"人工智能：一种现代方法", "Stuart Russell",
			"978-7-115-46688-0",
			models.StatusException, models.PhaseSubmitted, false,
			"registrar1",
			"对方馆反馈缺借阅单位介绍信，需补充材料",
			"", "",
			"2026-06-30", true, true,
		},
		{
			"IL-2026-0003", "复旦大学图书馆-古籍申请",
			"复旦大学图书馆", "上海图书馆",
			"四库全书总目提要", "纪昀",
			"978-7-101-05277-7",
			models.StatusReceived, models.PhaseSubmitted, false,
			"registrar2",
			"", "", "",
			"2026-07-20", false, true,
		},
		{
			"IL-2026-0004", "浙江大学图书馆-外文期刊申请",
			"浙江大学图书馆", "南京大学图书馆",
			"Nature 2026年5月刊", "Nature Publishing",
			"0028-0836",
			models.StatusPendingReceive, models.PhaseCorrection, false,
			"registrar2",
			"",
			"申请单缺少馆藏号，需补充具体卷期信息；借阅用途说明不完整",
			"",
			"2026-06-25", true, true,
		},
		{
			"IL-2026-0005", "武汉大学图书馆-学位论文申请",
			"武汉大学图书馆", "华中科技大学图书馆",
			"深度学习在图像识别中的应用研究", "陈博士",
			"",
			models.StatusReceived, models.PhaseReviewed, false,
			"registrar1",
			"", "", "资料完整，流程规范，同意归档",
			"2026-06-10", false, false,
		},
		{
			"IL-2026-0006", "中山大学图书馆-逾期未还图书",
			"中山大学图书馆", "华南理工大学图书馆",
			"计算机网络：自顶向下方法", "Kurose",
			"978-7-111-45320-5",
			models.StatusException, models.PhaseSubmitted, false,
			"registrar1",
			"借阅超期60天，对方馆多次催还未果，异常回传",
			"", "",
			"2026-04-15", true, true,
		},
		{
			"IL-2026-0007", "四川大学图书馆-草稿申请",
			"四川大学图书馆", "重庆大学图书馆",
			"操作系统概念", "Abraham Silberschatz",
			"978-7-040-31468-7",
			models.StatusPendingReceive, models.PhaseDraft, false,
			"registrar2",
			"", "", "",
			"2026-07-10", false, true,
		},
		{
			"IL-2026-0008", "中国人民大学-社会科学资料",
			"中国人民大学图书馆", "北京师范大学图书馆",
			"社会学研究方法", "风笑天",
			"978-7-300-10877-3",
			models.StatusReceived, models.PhaseArchived, true,
			"registrar1",
			"", "", "已复核，流程完整，资料齐全",
			"2026-05-30", false, false,
		},
		{
			"IL-2026-0009", "吉林大学-历史档案申请（状态冲突）",
			"吉林大学图书馆", "东北师范大学图书馆",
			"清代东北边疆档案汇编", "中国第一历史档案馆",
			"978-7-101-09876-5",
			models.StatusPendingReceive, models.PhaseReviewed, false,
			"registrar2",
			"", "", "系统异常：待签收但标记为已复核，为月底遗留冲突样例，状态不可回退",
			"2026-05-20", true, false,
		},
		{
			"IL-2026-0010", "西安交通大学-外文图书申请（状态冲突）",
			"西安交通大学图书馆", "西北工业大学图书馆",
			"Introduction to Linear Algebra", "Gilbert Strang",
			"978-0-9802327-7-6",
			models.StatusException, models.PhaseArchived, true,
			"registrar1",
			"对方馆反馈图书遗失，已完成赔偿处理",
			"", "系统冲突样例：异常状态但已归档，按赔偿流程办结，状态不可回退",
			"2026-04-10", true, false,
		},
	}

	now := time.Now()
	appIDs := make(map[string]int64)
	for i, app := range applications {
		createdAt := now.AddDate(0, 0, -(len(applications)-i)*2)
		var submittedAt, approvedAt, receivedAt, reviewedAt, archivedAt interface{}
		var supervisorID, reviewerID interface{}

		if app.flowPhase != models.PhaseDraft {
			submittedAt = createdAt.Add(time.Hour)
		}
		if app.status == models.StatusReceived || app.status == models.StatusException {
			supervisorID = userIDs["supervisor1"]
			approvedAt = createdAt.Add(time.Hour * 2)
		}
		if app.status == models.StatusReceived {
			receivedAt = createdAt.Add(time.Hour * 24)
		}
		if app.flowPhase == models.PhaseReviewed || app.flowPhase == models.PhaseArchived {
			reviewerID = userIDs["reviewer1"]
			reviewedAt = createdAt.Add(time.Hour * 48)
		}
		if app.isArchived {
			archivedAt = createdAt.Add(time.Hour * 72)
		}

		result, err := database.Exec(`
			INSERT INTO applications (
				application_no, title, borrower_library, lender_library,
				book_title, book_author, isbn, status, flow_phase, is_archived,
				exception_reason, correction_note, review_note,
				created_by, supervisor_id, reviewer_id,
				expected_return_date, is_overdue, is_monthly_batch,
				created_at, updated_at, submitted_at, approved_at, received_at, reviewed_at, archived_at
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`,
			app.no, app.title, app.borrowerLib, app.lenderLib,
			app.bookTitle, app.bookAuthor, app.isbn, app.status, app.flowPhase, app.isArchived,
			app.exceptionReason, app.correctionNote, app.reviewNote,
			userIDs[app.createdBy], supervisorID, reviewerID,
			app.expectedReturn, app.isOverdue, app.isMonthly,
			createdAt, createdAt,
			submittedAt, approvedAt, receivedAt, reviewedAt, archivedAt,
		)
		if err != nil {
			return err
		}
		id, _ := result.LastInsertId()
		appIDs[app.no] = id
	}

	seedProcessRecords(appIDs, userIDs)
	seedAttachments(appIDs, userIDs)
	seedAuditNotes(appIDs, userIDs)

	return nil
}

func seedProcessRecords(appIDs map[string]int64, userIDs map[string]int64) {
	type Rec struct {
		appNo    string
		operator string
		action   string
		fromS    string
		toS      string
		fromP    string
		toP      string
		remark   string
		offset   time.Duration
	}
	records := []Rec{
		{"IL-2026-0001", "registrar1", "create", "", "pending_receive", "", "draft", "创建互借申请", 0},
		{"IL-2026-0001", "registrar1", "submit", "pending_receive", "pending_receive", "draft", "submitted", "提交申请，等待对方馆发货", time.Hour},
		{"IL-2026-0001", "supervisor1", "approve", "pending_receive", "pending_receive", "submitted", "submitted", "审核通过，资料齐全", time.Hour * 2},

		{"IL-2026-0002", "registrar1", "create", "", "pending_receive", "", "draft", "创建人工智能资料申请", 0},
		{"IL-2026-0002", "registrar1", "submit", "pending_receive", "pending_receive", "draft", "submitted", "提交申请", time.Hour},
		{"IL-2026-0002", "supervisor1", "mark_exception", "pending_receive", "exception", "submitted", "submitted", "对方馆反馈缺借阅单位介绍信，需补充材料", time.Hour * 5},

		{"IL-2026-0003", "registrar2", "create", "", "pending_receive", "", "draft", "创建古籍申请", 0},
		{"IL-2026-0003", "registrar2", "submit", "pending_receive", "pending_receive", "draft", "submitted", "提交古籍借阅申请", time.Hour},
		{"IL-2026-0003", "supervisor1", "approve", "pending_receive", "pending_receive", "submitted", "submitted", "审核通过", time.Hour * 3},
		{"IL-2026-0003", "supervisor1", "receive", "pending_receive", "received", "submitted", "submitted", "古籍资料已签收，品相完好", time.Hour * 24},

		{"IL-2026-0004", "registrar2", "create", "", "pending_receive", "", "draft", "创建外文期刊申请", 0},
		{"IL-2026-0004", "registrar2", "submit", "pending_receive", "pending_receive", "draft", "submitted", "提交Nature期刊申请", time.Hour},
		{"IL-2026-0004", "supervisor1", "return_for_correction", "pending_receive", "pending_receive", "submitted", "correction", "申请单缺少馆藏号，需补充具体卷期信息；借阅用途说明不完整", time.Hour * 4},

		{"IL-2026-0005", "registrar1", "create", "", "pending_receive", "", "draft", "创建学位论文申请", 0},
		{"IL-2026-0005", "registrar1", "submit", "pending_receive", "pending_receive", "draft", "submitted", "提交学位论文申请", time.Hour},
		{"IL-2026-0005", "supervisor1", "approve", "pending_receive", "pending_receive", "submitted", "submitted", "审核通过", time.Hour * 2},
		{"IL-2026-0005", "supervisor1", "receive", "pending_receive", "received", "submitted", "submitted", "论文影印本已签收", time.Hour * 20},
		{"IL-2026-0005", "reviewer1", "review", "received", "received", "submitted", "reviewed", "资料完整，流程规范，同意归档", time.Hour * 48},

		{"IL-2026-0006", "registrar1", "create", "", "pending_receive", "", "draft", "创建计算机网络图书申请", 0},
		{"IL-2026-0006", "registrar1", "submit", "pending_receive", "pending_receive", "draft", "submitted", "提交申请", time.Hour},
		{"IL-2026-0006", "supervisor1", "approve", "pending_receive", "pending_receive", "submitted", "submitted", "审核通过", time.Hour * 2},
		{"IL-2026-0006", "supervisor1", "receive", "pending_receive", "received", "submitted", "submitted", "图书已签收", time.Hour * 24},
		{"IL-2026-0006", "supervisor1", "mark_exception", "received", "exception", "submitted", "submitted", "借阅超期60天，对方馆多次催还未果，异常回传", time.Hour * 240},

		{"IL-2026-0007", "registrar2", "create", "", "pending_receive", "", "draft", "创建操作系统概念申请", 0},

		{"IL-2026-0008", "registrar1", "create", "", "pending_receive", "", "draft", "创建社会学研究方法申请", 0},
		{"IL-2026-0008", "registrar1", "submit", "pending_receive", "pending_receive", "draft", "submitted", "提交社科资料申请", time.Hour},
		{"IL-2026-0008", "supervisor1", "approve", "pending_receive", "pending_receive", "submitted", "submitted", "审核通过", time.Hour * 2},
		{"IL-2026-0008", "supervisor1", "receive", "pending_receive", "received", "submitted", "submitted", "资料已签收", time.Hour * 18},
		{"IL-2026-0008", "reviewer1", "review", "received", "received", "submitted", "reviewed", "已复核，流程完整，资料齐全", time.Hour * 42},
		{"IL-2026-0008", "reviewer1", "archive", "received", "received", "reviewed", "archived", "正式归档", time.Hour * 72},

		{"IL-2026-0009", "registrar2", "create", "", "pending_receive", "", "draft", "创建历史档案申请", 0},
		{"IL-2026-0009", "registrar2", "submit", "pending_receive", "pending_receive", "draft", "submitted", "提交清代东北边疆档案申请", time.Hour},
		{"IL-2026-0009", "reviewer1", "review", "pending_receive", "pending_receive", "submitted", "reviewed", "（系统冲突样例：审核主管未签收直接复核，月底遗留", time.Hour * 48},

		{"IL-2026-0010", "registrar1", "create", "", "pending_receive", "", "draft", "创建外文图书申请", 0},
		{"IL-2026-0010", "registrar1", "submit", "pending_receive", "pending_receive", "draft", "submitted", "提交线性代数外文图书申请", time.Hour},
		{"IL-2026-0010", "supervisor1", "approve", "pending_receive", "pending_receive", "submitted", "submitted", "审核通过", time.Hour * 2},
		{"IL-2026-0010", "supervisor1", "receive", "pending_receive", "received", "submitted", "submitted", "图书已签收", time.Hour * 18},
		{"IL-2026-0010", "supervisor1", "mark_exception", "received", "exception", "submitted", "submitted", "对方馆反馈图书遗失，需赔偿处理", time.Hour * 120},
		{"IL-2026-0010", "reviewer1", "archive", "exception", "exception", "submitted", "archived", "（系统冲突样例：异常状态但已归档，赔偿流程办结状态：按原价3倍赔偿流程办结，状态不可回退", time.Hour * 240},
	}

	for _, r := range records {
		appID := appIDs[r.appNo]
		createdAt := time.Now().AddDate(0, 0, -14).Add(r.offset)
		database.Exec(`
			INSERT INTO process_records (
				application_id, operator_id, action,
				from_status, to_status, from_phase, to_phase,
				remark, created_at
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, appID, userIDs[r.operator], r.action,
			r.fromS, r.toS, r.fromP, r.toP,
			r.remark, createdAt)
	}
}

func seedAttachments(appIDs map[string]int64, userIDs map[string]int64) {
	type Att struct {
		appNo    string
		fileName string
		fileType string
		uploader string
		evidence string
		desc     string
	}
	attachments := []Att{
		{"IL-2026-0001", "借阅申请表.pdf", "application/pdf", "registrar1", "document", "馆际互借申请表"},
		{"IL-2026-0001", "单位介绍信.pdf", "application/pdf", "registrar1", "document", "借阅单位介绍信"},
		{"IL-2026-0002", "借阅申请表.pdf", "application/pdf", "registrar1", "document", "馆际互借申请表"},
		{"IL-2026-0003", "古籍借阅申请单.pdf", "application/pdf", "registrar2", "document", "古籍特藏借阅申请"},
		{"IL-2026-0003", "文献传递确认单.jpg", "image/jpeg", "supervisor1", "evidence", "对方馆文献传递确认"},
		{"IL-2026-0004", "期刊申请单.pdf", "application/pdf", "registrar2", "document", "外文期刊申请单"},
		{"IL-2026-0005", "学位论文申请.pdf", "application/pdf", "registrar1", "document", "学位论文申请"},
		{"IL-2026-0005", "导师推荐信.pdf", "application/pdf", "registrar1", "evidence", "导师推荐证明"},
		{"IL-2026-0006", "借阅申请表.pdf", "application/pdf", "registrar1", "document", "图书借阅申请表"},
		{"IL-2026-0006", "催还记录.pdf", "application/pdf", "supervisor1", "exception", "三次催还记录证明"},
		{"IL-2026-0007", "借阅申请表.pdf", "application/pdf", "registrar2", "document", "图书借阅申请表"},
		{"IL-2026-0008", "社科资料申请.pdf", "application/pdf", "registrar1", "document", "社科资料申请"},
		{"IL-2026-0008", "归档确认单.pdf", "application/pdf", "reviewer1", "archive", "归档确认单"},
		{"IL-2026-0009", "历史档案申请.pdf", "application/pdf", "registrar2", "document", "清代东北边疆档案借阅申请"},
		{"IL-2026-0009", "冲突状态说明.pdf", "application/pdf", "reviewer1", "exception", "待签收但已复核的冲突状态说明"},
		{"IL-2026-0010", "外文图书申请.pdf", "application/pdf", "registrar1", "document", "线性代数外文图书申请"},
		{"IL-2026-0010", "赔偿协议.pdf", "application/pdf", "supervisor1", "archive", "图书遗失赔偿协议"},
	}

	for _, a := range attachments {
		appID := appIDs[a.appNo]
		database.Exec(`
			INSERT INTO attachments (
				application_id, file_name, file_type, file_size,
				uploaded_by, evidence_type, description, created_at
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		`, appID, a.fileName, a.fileType, 102400,
			userIDs[a.uploader], a.evidence, a.desc,
			time.Now().AddDate(0, 0, -10))
	}
}

func seedAuditNotes(appIDs map[string]int64, userIDs map[string]int64) {
	type Note struct {
		appNo    string
		operator string
		noteType string
		content  string
	}
	notes := []Note{
		{"IL-2026-0002", "supervisor1", "exception", "对方馆2026-06-10反馈缺材料，已通知申请人补充"},
		{"IL-2026-0002", "registrar1", "note", "正在协调老师开具介绍信，预计本周五前补交"},
		{"IL-2026-0004", "supervisor1", "return_for_correction", "退回补正：缺馆藏号和用途说明"},
		{"IL-2026-0006", "supervisor1", "exception", "逾期60天，已发三次催还函，对方馆回应读者离校未归还"},
		{"IL-2026-0006", "reviewer1", "note", "建议启动赔偿流程，按图书原价3倍赔偿"},
		{"IL-2026-0008", "reviewer1", "archive", "流程完整，资料齐全，同意归档"},
		{"IL-2026-0008", "reviewer1", "manual", "月底对账完成，归档后状态不可回退，仅可追加本审计备注"},
		{"IL-2026-0005", "reviewer1", "review", "复核通过，待归档确认。已复核状态不可回退异常"},
		{"IL-2026-0009", "reviewer1", "exception", "月底对账发现状态冲突：待签收但已复核。为系统演示样例，实际已办结，状态不可回退"},
		{"IL-2026-0009", "reviewer1", "manual", "已与对方馆确认资料实际已签收并使用，仅为流程节点遗留问题，仅可追加本审计备注"},
		{"IL-2026-0010", "reviewer1", "archive", "系统冲突样例：异常状态但已归档。图书遗失赔偿流程已办结，按原价3倍赔偿确认"},
		{"IL-2026-0010", "reviewer1", "manual", "赔偿款已到账，对方馆销账完成。状态不可回退，仅可追加本审计备注"},
	}

	for _, n := range notes {
		appID := appIDs[n.appNo]
		database.Exec(`
			INSERT INTO audit_notes (application_id, operator_id, note_type, content, created_at)
			VALUES (?, ?, ?, ?, ?)
		`, appID, userIDs[n.operator], n.noteType, n.content, time.Now().AddDate(0, 0, -8))
	}
}
