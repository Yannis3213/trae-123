package database

import (
	"database/sql"
	"log"
	"os"
	"path/filepath"
	"time"

	_ "github.com/mattn/go-sqlite3"
)

var db *sql.DB

func InitDB(dbPath string) error {
	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return err
	}

	var err error
	db, err = sql.Open("sqlite3", dbPath+"?_fk=1&_journal_mode=WAL")
	if err != nil {
		return err
	}

	db.SetMaxOpenConns(1)
	db.SetMaxIdleConns(1)

	if err := createTables(); err != nil {
		return err
	}

	if err := seedInitialData(); err != nil {
		log.Printf("Warning: failed to seed initial data: %v", err)
	}

	log.Println("Database initialized successfully")
	return nil
}

func GetDB() *sql.DB {
	return db
}

func CloseDB() {
	if db != nil {
		db.Close()
	}
}

func createTables() error {
	statements := []string{
		`CREATE TABLE IF NOT EXISTS transfers (
			id TEXT PRIMARY KEY,
			batch_id TEXT,
			employee_id TEXT NOT NULL,
			employee_name TEXT NOT NULL,
			department TEXT NOT NULL,
			transfer_type TEXT NOT NULL,
			old_position TEXT,
			new_position TEXT,
			old_salary REAL,
			new_salary REAL,
			effective_date TEXT NOT NULL,
			deadline TEXT,
			status TEXT NOT NULL DEFAULT 'pending',
			priority TEXT DEFAULT 'normal',
			responsible_person TEXT,
			current_handler TEXT,
			return_reason TEXT,
			correction_reason TEXT,
			previous_handler_result TEXT,
			budget_check_result TEXT,
			salary_adjustment_remark TEXT,
			confirmation_remark TEXT,
			version INTEGER DEFAULT 1,
			created_at TEXT NOT NULL,
			updated_at TEXT NOT NULL,
			source TEXT,
			source_batch_no TEXT,
			ledger_batch_no TEXT,
			is_overdue INTEGER DEFAULT 0,
			is_missing_materials INTEGER DEFAULT 0,
			exception_tags TEXT
		)`,

		`CREATE TABLE IF NOT EXISTS attachments (
			id TEXT PRIMARY KEY,
			transfer_id TEXT NOT NULL,
			file_name TEXT NOT NULL,
			file_type TEXT,
			file_size INTEGER,
			file_path TEXT,
			uploaded_by TEXT,
			uploaded_at TEXT NOT NULL,
			evidence_type TEXT,
			FOREIGN KEY (transfer_id) REFERENCES transfers(id) ON DELETE CASCADE
		)`,

		`CREATE TABLE IF NOT EXISTS processing_records (
			id TEXT PRIMARY KEY,
			transfer_id TEXT NOT NULL,
			action TEXT NOT NULL,
			from_status TEXT,
			to_status TEXT,
			handler_id TEXT NOT NULL,
			handler_name TEXT NOT NULL,
			handler_role TEXT NOT NULL,
			result TEXT,
			remark TEXT,
			created_at TEXT NOT NULL,
			version INTEGER,
			FOREIGN KEY (transfer_id) REFERENCES transfers(id) ON DELETE CASCADE
		)`,

		`CREATE TABLE IF NOT EXISTS audit_notes (
			id TEXT PRIMARY KEY,
			transfer_id TEXT NOT NULL,
			note_type TEXT,
			content TEXT NOT NULL,
			created_by TEXT,
			created_at TEXT NOT NULL,
			FOREIGN KEY (transfer_id) REFERENCES transfers(id) ON DELETE CASCADE
		)`,

		`CREATE TABLE IF NOT EXISTS exception_reasons (
			id TEXT PRIMARY KEY,
			transfer_id TEXT NOT NULL,
			exception_type TEXT NOT NULL,
			reason TEXT NOT NULL,
			detected_by TEXT,
			detected_at TEXT NOT NULL,
			resolved INTEGER DEFAULT 0,
			resolved_at TEXT,
			FOREIGN KEY (transfer_id) REFERENCES transfers(id) ON DELETE CASCADE
		)`,

		`CREATE TABLE IF NOT EXISTS batch_imports (
			id TEXT PRIMARY KEY,
			batch_no TEXT NOT NULL UNIQUE,
			source TEXT NOT NULL,
			source_file_name TEXT,
			total_count INTEGER DEFAULT 0,
			success_count INTEGER DEFAULT 0,
			fail_count INTEGER DEFAULT 0,
			imported_by TEXT,
			imported_at TEXT NOT NULL,
			ledger_diff TEXT,
			status TEXT DEFAULT 'processing'
		)`,

		`CREATE TABLE IF NOT EXISTS batch_items (
			id TEXT PRIMARY KEY,
			batch_id TEXT NOT NULL,
			transfer_id TEXT,
			row_index INTEGER,
			row_data TEXT,
			status TEXT DEFAULT 'pending',
			error_reason TEXT,
			success_reason TEXT,
			retry_count INTEGER DEFAULT 0,
			FOREIGN KEY (batch_id) REFERENCES batch_imports(id) ON DELETE CASCADE
		)`,

		`CREATE INDEX IF NOT EXISTS idx_transfers_status ON transfers(status)`,
		`CREATE INDEX IF NOT EXISTS idx_transfers_batch ON transfers(batch_id)`,
		`CREATE INDEX IF NOT EXISTS idx_transfers_handler ON transfers(current_handler)`,
		`CREATE INDEX IF NOT EXISTS idx_transfers_deadline ON transfers(deadline)`,
		`CREATE INDEX IF NOT EXISTS idx_records_transfer ON processing_records(transfer_id)`,
		`CREATE INDEX IF NOT EXISTS idx_attachments_transfer ON attachments(transfer_id)`,
	}

	for _, stmt := range statements {
		if _, err := db.Exec(stmt); err != nil {
			return err
		}
	}

	return nil
}

func seedInitialData() error {
	var count int
	err := db.QueryRow("SELECT COUNT(*) FROM transfers").Scan(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	log.Println("Seeding initial data for demonstration...")

	now := time.Now().Format(time.RFC3339)
	yesterday := time.Now().AddDate(0, 0, -1).Format(time.RFC3339)
	twoDaysAgo := time.Now().AddDate(0, 0, -2).Format(time.RFC3339)
	nextWeek := time.Now().AddDate(0, 0, 7).Format(time.RFC3339)
	nextMonth := time.Now().AddDate(0, 1, 0).Format(time.RFC3339)
	lastWeek := time.Now().AddDate(0, 0, -7).Format(time.RFC3339)

	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	transfers := []struct {
		id                 string
		employee_id        string
		employee_name      string
		department         string
		transfer_type      string
		old_position       string
		new_position       string
		old_salary         float64
		new_salary         float64
		effective_date     string
		deadline           string
		status             string
		priority           string
		responsible_person string
		current_handler    string
		is_overdue         int
		is_missing         int
		exception_tags     string
		return_reason      string
		created_at         string
	}{
		{
			id: "TRF-001", employee_id: "E1001", employee_name: "张伟", department: "技术部",
			transfer_type: "transfer", old_position: "高级工程师", new_position: "技术主管",
			old_salary: 25000, new_salary: 32000, effective_date: nextMonth, deadline: nextWeek,
			status: "pending", priority: "high", responsible_person: "李明", current_handler: "personnel",
			is_overdue: 0, is_missing: 0, exception_tags: "", created_at: yesterday,
		},
		{
			id: "TRF-002", employee_id: "E1002", employee_name: "李娜", department: "市场部",
			transfer_type: "salary", old_position: "", new_position: "",
			old_salary: 18000, new_salary: 22000, effective_date: nextMonth, deadline: lastWeek,
			status: "pending", priority: "normal", responsible_person: "王芳", current_handler: "personnel",
			is_overdue: 1, is_missing: 0, exception_tags: "已逾期", created_at: twoDaysAgo,
		},
		{
			id: "TRF-003", employee_id: "E1003", employee_name: "王强", department: "财务部",
			transfer_type: "promotion", old_position: "会计", new_position: "高级会计",
			old_salary: 15000, new_salary: 20000, effective_date: nextMonth, deadline: nextWeek,
			status: "pending", priority: "high", responsible_person: "赵静", current_handler: "personnel",
			is_overdue: 0, is_missing: 1, exception_tags: "缺材料", created_at: yesterday,
		},
		{
			id: "TRF-004", employee_id: "E1004", employee_name: "刘芳", department: "人力资源部",
			transfer_type: "transfer", old_position: "HR专员", new_position: "HRBP",
			old_salary: 12000, new_salary: 16000, effective_date: nextMonth, deadline: nextWeek,
			status: "returned", priority: "medium", responsible_person: "陈明", current_handler: "personnel",
			is_overdue: 0, is_missing: 0, exception_tags: "",
			return_reason: "缺少薪酬调整审批单，调岗依据不充分", created_at: twoDaysAgo,
		},
		{
			id: "TRF-005", employee_id: "E1005", employee_name: "孙磊", department: "销售部",
			transfer_type: "transfer", old_position: "销售代表", new_position: "销售主管",
			old_salary: 14000, new_salary: 18000, effective_date: nextMonth, deadline: nextWeek,
			status: "approved", priority: "high", responsible_person: "周涛", current_handler: "compensation",
			is_overdue: 0, is_missing: 0, exception_tags: "", created_at: twoDaysAgo,
		},
		{
			id: "TRF-006", employee_id: "E1006", employee_name: "赵敏", department: "运营部",
			transfer_type: "salary", old_position: "", new_position: "",
			old_salary: 16000, new_salary: 19000, effective_date: nextMonth, deadline: lastWeek,
			status: "approved", priority: "normal", responsible_person: "吴刚", current_handler: "hrbp",
			is_overdue: 1, is_missing: 0, exception_tags: "已逾期", created_at: twoDaysAgo,
		},
		{
			id: "TRF-007", employee_id: "E1007", employee_name: "郑浩", department: "技术部",
			transfer_type: "promotion", old_position: "中级工程师", new_position: "高级工程师",
			old_salary: 20000, new_salary: 26000, effective_date: yesterday, deadline: lastWeek,
			status: "synced", priority: "high", responsible_person: "李明", current_handler: "",
			is_overdue: 0, is_missing: 0, exception_tags: "", created_at: twoDaysAgo,
		},
		{
			id: "TRF-008", employee_id: "E1008", employee_name: "黄丽", department: "客服部",
			transfer_type: "transfer", old_position: "客服专员", new_position: "客服主管",
			old_salary: 10000, new_salary: 13000, effective_date: nextMonth, deadline: nextWeek,
			status: "pending", priority: "low", responsible_person: "孙磊", current_handler: "personnel",
			is_overdue: 0, is_missing: 0, exception_tags: "", created_at: yesterday,
		},
	}

	for _, t := range transfers {
		_, err := tx.Exec(`
			INSERT INTO transfers (id, employee_id, employee_name, department, transfer_type,
				old_position, new_position, old_salary, new_salary, effective_date, deadline,
				status, priority, responsible_person, current_handler, is_overdue, is_missing_materials,
				exception_tags, return_reason, version, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
		`, t.id, t.employee_id, t.employee_name, t.department, t.transfer_type,
			t.old_position, t.new_position, t.old_salary, t.new_salary, t.effective_date, t.deadline,
			t.status, t.priority, t.responsible_person, t.current_handler, t.is_overdue, t.is_missing,
			t.exception_tags, t.return_reason, t.created_at, now)
		if err != nil {
			log.Printf("Seed transfer %s error: %v", t.id, err)
			return err
		}
	}

	attachments := []struct {
		id            string
		transfer_id   string
		file_name     string
		evidence_type string
		uploaded_by   string
	}{
		{"ATT-001", "TRF-001", "调岗审批表.pdf", "调岗依据", "李明"},
		{"ATT-002", "TRF-001", "绩效考核记录.xlsx", "绩效证明", "李明"},
		{"ATT-003", "TRF-005", "调岗审批表.pdf", "调岗依据", "李明"},
		{"ATT-004", "TRF-005", "薪酬调整审批单.pdf", "薪酬依据", "刘华"},
		{"ATT-005", "TRF-005", "预算校验表.xlsx", "预算证明", "刘华"},
		{"ATT-006", "TRF-007", "调岗审批表.pdf", "调岗依据", "李明"},
		{"ATT-007", "TRF-007", "薪酬调整审批单.pdf", "薪酬依据", "刘华"},
		{"ATT-008", "TRF-007", "预算校验表.xlsx", "预算证明", "刘华"},
	}

	for _, a := range attachments {
		_, err := tx.Exec(`
			INSERT INTO attachments (id, transfer_id, file_name, evidence_type, uploaded_by, uploaded_at)
			VALUES (?, ?, ?, ?, ?, ?)
		`, a.id, a.transfer_id, a.file_name, a.evidence_type, a.uploaded_by, now)
		if err != nil {
			return err
		}
	}

	exceptions := []struct {
		id             string
		transfer_id    string
		exception_type string
		reason         string
		detected_by    string
	}{
		{"EXC-001", "TRF-002", "逾期", "申请已超过截止处理时间", "系统"},
		{"EXC-002", "TRF-003", "缺材料", "缺少薪酬调整审批单、预算校验表", "人事专员-李明"},
		{"EXC-003", "TRF-006", "逾期", "预算校验环节已超时", "系统"},
	}

	for _, e := range exceptions {
		_, err := tx.Exec(`
			INSERT INTO exception_reasons (id, transfer_id, exception_type, reason, detected_by, detected_at)
			VALUES (?, ?, ?, ?, ?, ?)
		`, e.id, e.transfer_id, e.exception_type, e.reason, e.detected_by, now)
		if err != nil {
			return err
		}
	}

	records := []struct {
		id          string
		transfer_id string
		action      string
		from_status string
		to_status   string
		handler_id  string
		handler_name string
		handler_role string
		result      string
	}{
		{"REC-001", "TRF-004", "初始创建", "", "pending", "user_001", "人事专员-李明", "personnel", "材料齐全，提交审核"},
		{"REC-002", "TRF-004", "退回补正", "pending", "returned", "user_002", "薪酬主管-刘华", "compensation", "材料不齐全"},
		{"REC-003", "TRF-005", "初始创建", "", "pending", "user_001", "人事专员-李明", "personnel", "材料齐全，提交审核"},
		{"REC-004", "TRF-005", "审核通过", "pending", "approved", "user_001", "人事专员-李明", "personnel", "信息无误，审核通过"},
		{"REC-005", "TRF-007", "初始创建", "", "pending", "user_001", "人事专员-李明", "personnel", "材料齐全，提交审核"},
		{"REC-006", "TRF-007", "审核通过", "pending", "approved", "user_001", "人事专员-李明", "personnel", "信息无误，审核通过"},
		{"REC-007", "TRF-007", "预算校验通过", "approved", "approved", "user_002", "薪酬主管-刘华", "compensation", "预算内，薪酬调整合理"},
		{"REC-008", "TRF-007", "最终确认同步", "approved", "synced", "user_003", "HRBP负责人-钱伟", "hrbp", "确认生效，已同步到HR系统"},
	}

	for _, r := range records {
		_, err := tx.Exec(`
			INSERT INTO processing_records (id, transfer_id, action, from_status, to_status,
				handler_id, handler_name, handler_role, result, created_at, version)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
		`, r.id, r.transfer_id, r.action, r.from_status, r.to_status,
			r.handler_id, r.handler_name, r.handler_role, r.result, now)
		if err != nil {
			return err
		}
	}

	notes := []struct {
		id          string
		transfer_id string
		note_type   string
		content     string
		created_by  string
	}{
		{"NOTE-001", "TRF-004", "退回备注", "请补充薪酬调整审批单和调岗的具体依据说明", "薪酬主管-刘华"},
		{"NOTE-002", "TRF-005", "审核备注", "该员工表现优秀，符合晋升条件", "人事专员-李明"},
		{"NOTE-003", "TRF-007", "审计备注", "晋升流程符合公司规定，薪酬调整在预算范围内", "HRBP负责人-钱伟"},
	}

	for _, n := range notes {
		_, err := tx.Exec(`
			INSERT INTO audit_notes (id, transfer_id, note_type, content, created_by, created_at)
			VALUES (?, ?, ?, ?, ?, ?)
		`, n.id, n.transfer_id, n.note_type, n.content, n.created_by, now)
		if err != nil {
			return err
		}
	}

	return tx.Commit()
}
