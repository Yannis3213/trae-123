package database

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"time"

	_ "github.com/mattn/go-sqlite3"
	"invoice-system/models"
)

var DB *sql.DB

func InitDB(dataSource string) error {
	var err error
	DB, err = sql.Open("sqlite3", dataSource)
	if err != nil {
		return fmt.Errorf("failed to open database: %w", err)
	}

	DB.SetMaxOpenConns(1)
	DB.SetMaxIdleConns(1)

	if err = createTables(); err != nil {
		return fmt.Errorf("failed to create tables: %w", err)
	}

	if err = seedData(); err != nil {
		return fmt.Errorf("failed to seed data: %w", err)
	}

	return nil
}

func createTables() error {
	statements := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			username TEXT UNIQUE NOT NULL,
			name TEXT NOT NULL,
			role TEXT NOT NULL,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS invoices (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			invoice_no TEXT UNIQUE NOT NULL,
			supplier_name TEXT NOT NULL,
			amount REAL NOT NULL DEFAULT 0,
			invoice_date TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'pending_review',
			priority TEXT NOT NULL DEFAULT 'medium',
			current_handler TEXT NOT NULL,
			responsible_person TEXT NOT NULL,
			due_date TEXT NOT NULL,
			exception_tags TEXT DEFAULT '[]',
			tax_amount REAL NOT NULL DEFAULT 0,
			total_amount REAL NOT NULL DEFAULT 0,
			verification_result TEXT DEFAULT '',
			entry_confirmation TEXT DEFAULT '',
			version INTEGER NOT NULL DEFAULT 1,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS attachments (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			invoice_id INTEGER NOT NULL,
			file_name TEXT NOT NULL,
			file_type TEXT NOT NULL,
			file_size INTEGER NOT NULL DEFAULT 0,
			uploaded_by TEXT NOT NULL,
			uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (invoice_id) REFERENCES invoices(id)
		)`,
		`CREATE TABLE IF NOT EXISTS processing_records (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			invoice_id INTEGER NOT NULL,
			action TEXT NOT NULL,
			operator TEXT NOT NULL,
			operator_role TEXT NOT NULL,
			from_status TEXT NOT NULL,
			to_status TEXT NOT NULL,
			result TEXT DEFAULT '',
			return_reason TEXT DEFAULT '',
			audit_remark TEXT DEFAULT '',
			version INTEGER NOT NULL,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (invoice_id) REFERENCES invoices(id)
		)`,
		`CREATE TABLE IF NOT EXISTS audit_remarks (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			invoice_id INTEGER NOT NULL,
			remark TEXT NOT NULL,
			operator TEXT NOT NULL,
			operator_role TEXT NOT NULL,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (invoice_id) REFERENCES invoices(id)
		)`,
		`CREATE TABLE IF NOT EXISTS exception_logs (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			invoice_id INTEGER NOT NULL,
			exception_type TEXT NOT NULL,
			description TEXT NOT NULL,
			evidence TEXT DEFAULT '',
			reported_by TEXT NOT NULL,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			resolved INTEGER NOT NULL DEFAULT 0,
			resolved_at DATETIME,
			FOREIGN KEY (invoice_id) REFERENCES invoices(id)
		)`,
		`CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status)`,
		`CREATE INDEX IF NOT EXISTS idx_invoices_current_handler ON invoices(current_handler)`,
		`CREATE INDEX IF NOT EXISTS idx_invoices_due_date ON invoices(due_date)`,
		`CREATE INDEX IF NOT EXISTS idx_processing_records_invoice_id ON processing_records(invoice_id)`,
	}

	for _, stmt := range statements {
		if _, err := DB.Exec(stmt); err != nil {
			return fmt.Errorf("failed to execute statement: %w", err)
		}
	}

	return nil
}

func seedData() error {
	var count int
	err := DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	users := []models.User{
		{Username: "baoxiao_zhangsan", Name: "张三", Role: models.RoleReimbursementSpecialist},
		{Username: "feiwu_lisi", Name: "李四", Role: models.RoleExpenseAccountant},
		{Username: "caiwu_wangwu", Name: "王五", Role: models.RoleFinanceManager},
	}

	for _, u := range users {
		_, err = DB.Exec(
			"INSERT INTO users (username, name, role) VALUES (?, ?, ?)",
			u.Username, u.Name, string(u.Role),
		)
		if err != nil {
			return err
		}
	}

	today := time.Now()
	demoInvoices := []struct {
		invoice           models.Invoice
		exceptionTagsJSON string
	}{
		{
			invoice: models.Invoice{
				InvoiceNo:        "INV-2026-0001",
				SupplierName:     "北京科技有限公司",
				Amount:           5000,
				TaxAmount:        650,
				TotalAmount:      5650,
				InvoiceDate:      today.AddDate(0, 0, -5).Format("2006-01-02"),
				Status:           models.StatusPendingReview,
				Priority:         models.PriorityHigh,
				CurrentHandler:   "feiwu_lisi",
				ResponsiblePerson: "baoxiao_zhangsan",
				DueDate:          today.AddDate(0, 0, 7).Format("2006-01-02"),
			},
			exceptionTagsJSON: "[]",
		},
		{
			invoice: models.Invoice{
				InvoiceNo:        "INV-2026-0002",
				SupplierName:     "上海贸易有限公司",
				Amount:           3200,
				TaxAmount:        416,
				TotalAmount:      3616,
				InvoiceDate:      today.AddDate(0, 0, -10).Format("2006-01-02"),
				Status:           models.StatusMaterialsMissing,
				Priority:         models.PriorityMedium,
				CurrentHandler:   "baoxiao_zhangsan",
				ResponsiblePerson: "baoxiao_zhangsan",
				DueDate:          today.AddDate(0, 0, 3).Format("2006-01-02"),
			},
			exceptionTagsJSON: `["缺材料","待补录"]`,
		},
		{
			invoice: models.Invoice{
				InvoiceNo:        "INV-2026-0003",
				SupplierName:     "深圳电子有限公司",
				Amount:           8900,
				TaxAmount:        1157,
				TotalAmount:      10057,
				InvoiceDate:      today.AddDate(0, 0, -20).Format("2006-01-02"),
				Status:           models.StatusReviewPassed,
				Priority:         models.PriorityHigh,
				CurrentHandler:   "caiwu_wangwu",
				ResponsiblePerson: "feiwu_lisi",
				DueDate:          today.AddDate(0, 0, -2).Format("2006-01-02"),
			},
			exceptionTagsJSON: `["逾期"]`,
		},
		{
			invoice: models.Invoice{
				InvoiceNo:        "INV-2026-0004",
				SupplierName:     "广州服务有限公司",
				Amount:           1500,
				TaxAmount:        195,
				TotalAmount:      1695,
				InvoiceDate:      today.AddDate(0, 0, -8).Format("2006-01-02"),
				Status:           models.StatusReturned,
				Priority:         models.PriorityLow,
				CurrentHandler:   "baoxiao_zhangsan",
				ResponsiblePerson: "baoxiao_zhangsan",
				DueDate:          today.AddDate(0, 0, 5).Format("2006-01-02"),
			},
			exceptionTagsJSON: `["退回补正","状态冲突"]`,
		},
	}

	for _, di := range demoInvoices {
		inv := di.invoice
		result, err := DB.Exec(`
			INSERT INTO invoices 
			(invoice_no, supplier_name, amount, invoice_date, status, priority, 
			 current_handler, responsible_person, due_date, exception_tags, 
			 tax_amount, total_amount, verification_result, entry_confirmation, version)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`,
			inv.InvoiceNo, inv.SupplierName, inv.Amount, inv.InvoiceDate,
			string(inv.Status), string(inv.Priority), inv.CurrentHandler,
			inv.ResponsiblePerson, inv.DueDate, di.exceptionTagsJSON,
			inv.TaxAmount, inv.TotalAmount, inv.VerificationResult,
			inv.EntryConfirmation, 1,
		)
		if err != nil {
			return fmt.Errorf("failed to insert invoice %s: %w", inv.InvoiceNo, err)
		}

		invoiceID, _ := result.LastInsertId()

		attachmentNames := []string{"发票原件.pdf", "采购订单.docx", "验收单.pdf"}
		for i, name := range attachmentNames {
			_, err = DB.Exec(`
				INSERT INTO attachments (invoice_id, file_name, file_type, file_size, uploaded_by)
				VALUES (?, ?, ?, ?, ?)
			`, int(invoiceID), name, "application/pdf", int64(102400+i*5000), "baoxiao_zhangsan")
			if err != nil {
				return fmt.Errorf("failed to insert attachment: %w", err)
			}
		}

		_, err = DB.Exec(`
			INSERT INTO processing_records 
			(invoice_id, action, operator, operator_role, from_status, to_status, result, version)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		`, int(invoiceID), "创建", "baoxiao_zhangsan", "reimbursement_specialist", "", string(inv.Status), "创建发票处理单", 1)
		if err != nil {
			return fmt.Errorf("failed to insert processing record: %w", err)
		}
	}

	inv2ID := getInvoiceIDByNo("INV-2026-0002")
	if inv2ID > 0 {
		_, _ = DB.Exec(`
			INSERT INTO processing_records 
			(invoice_id, action, operator, operator_role, from_status, to_status, result, return_reason, version)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, inv2ID, "退回", "feiwu_lisi", "expense_accountant", "pending_review", "materials_missing", "缺少发票附件", "请补充发票扫描件", 2)
	}

	inv4ID := getInvoiceIDByNo("INV-2026-0004")
	if inv4ID > 0 {
		_, _ = DB.Exec(`
			INSERT INTO processing_records 
			(invoice_id, action, operator, operator_role, from_status, to_status, result, return_reason, version)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, inv4ID, "退回补正", "caiwu_wangwu", "finance_manager", "review_passed", "returned", "信息不一致", "发票金额与采购单不符，请核实", 2)

		_, _ = DB.Exec(`
			INSERT INTO exception_logs
			(invoice_id, exception_type, description, evidence, reported_by)
			VALUES (?, ?, ?, ?, ?)
		`, inv4ID, "状态冲突", "发票状态与处理记录不一致，审核通过后又被退回", "异常日志系统检测到状态回退", "system")
	}

	inv3ID := getInvoiceIDByNo("INV-2026-0003")
	if inv3ID > 0 {
		_, _ = DB.Exec(`
			INSERT INTO processing_records 
			(invoice_id, action, operator, operator_role, from_status, to_status, result, audit_remark, version)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, inv3ID, "审核通过", "feiwu_lisi", "expense_accountant", "pending_review", "review_passed", "验真通过，信息一致", "已核对发票真伪", 2)

		_, _ = DB.Exec(`
			INSERT INTO exception_logs
			(invoice_id, exception_type, description, evidence, reported_by)
			VALUES (?, ?, ?, ?, ?)
		`, inv3ID, "超时", "发票处理已超过截止日期2天", "截止日期监控系统", "system")

		_, _ = DB.Exec(`
			INSERT INTO exception_logs
			(invoice_id, exception_type, description, evidence, reported_by)
			VALUES (?, ?, ?, ?, ?)
		`, inv3ID, "逾期拦截", "批量推进时拦截：已逾期（截止日期：2026-06-13），请先补正后再推进", "批量操作者：王五（财务经理），提交版本 v1，服务器版本 v1", "caiwu_wangwu")
	}

	inv1ID := getInvoiceIDByNo("INV-2026-0001")
	if inv1ID > 0 {
		_, _ = DB.Exec(`
			INSERT INTO exception_logs
			(invoice_id, exception_type, description, evidence, reported_by)
			VALUES (?, ?, ?, ?, ?)
		`, inv1ID, "缺证据拦截", "批量推进时拦截：缺少必要证据（验真匹配/入账确认未填写），请先到详情页补录", "批量操作者：李四（费用会计），提交版本 v1，服务器版本 v1，验真匹配：\"\"，入账确认：\"\"", "feiwu_lisi")

		_, _ = DB.Exec(`
			INSERT INTO exception_logs
			(invoice_id, exception_type, description, evidence, reported_by)
			VALUES (?, ?, ?, ?, ?)
		`, inv1ID, "版本冲突", "批量推进时拦截：版本冲突，当前版本为 v1，您提交的是 v5，请刷新后重试", "批量操作者：李四（费用会计），提交版本 v5，服务器版本 v1", "feiwu_lisi")
	}

	return nil
}

func getInvoiceIDByNo(invoiceNo string) int {
	var id int
	err := DB.QueryRow("SELECT id FROM invoices WHERE invoice_no = ?", invoiceNo).Scan(&id)
	if err != nil {
		return 0
	}
	return id
}

func GetDB() *sql.DB {
	return DB
}

func ParseJSONArray(jsonStr string) []string {
	var arr []string
	if err := json.Unmarshal([]byte(jsonStr), &arr); err != nil {
		return []string{}
	}
	return arr
}

func ParseTime(value interface{}) time.Time {
	switch v := value.(type) {
	case time.Time:
		return v
	case string:
		formats := []string{
			"2006-01-02 15:04:05",
			"2006-01-02T15:04:05Z",
			"2006-01-02 15:04:05-07:00",
			"2006-01-02",
			time.RFC3339,
			time.RFC3339Nano,
		}
		for _, format := range formats {
			if t, err := time.ParseInLocation(format, v, time.Local); err == nil {
				return t
			}
			if t, err := time.Parse(format, v); err == nil {
				return t
			}
		}
	case []byte:
		return ParseTime(string(v))
	}
	return time.Time{}
}

func ToJSONArray(arr []string) string {
	if arr == nil {
		return "[]"
	}
	data, err := json.Marshal(arr)
	if err != nil {
		return "[]"
	}
	return string(data)
}

func EnsureDataDir() error {
	dataDir := filepath.Join(".", "data")
	if _, err := os.Stat(dataDir); os.IsNotExist(err) {
		return os.MkdirAll(dataDir, 0755)
	}
	return nil
}

func CloseDB() {
	if DB != nil {
		if err := DB.Close(); err != nil {
			log.Printf("Error closing database: %v", err)
		}
	}
}
