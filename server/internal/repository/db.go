package repository

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"

	_ "github.com/mattn/go-sqlite3"
	"golang.org/x/crypto/bcrypt"
)

func InitDB(dbPath string) (*sql.DB, error) {
	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return nil, fmt.Errorf("create db directory: %w", err)
	}

	db, err := sql.Open("sqlite3", dbPath+"?_journal_mode=WAL&_busy_timeout=5000")
	if err != nil {
		return nil, fmt.Errorf("open db: %w", err)
	}

	if err := db.Ping(); err != nil {
		return nil, fmt.Errorf("ping db: %w", err)
	}

	if err := createTables(db); err != nil {
		return nil, fmt.Errorf("create tables: %w", err)
	}

	if err := createIndexes(db); err != nil {
		return nil, fmt.Errorf("create indexes: %w", err)
	}

	if err := seedData(db); err != nil {
		return nil, fmt.Errorf("seed data: %w", err)
	}

	return db, nil
}

func createTables(db *sql.DB) error {
	stmts := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			username TEXT NOT NULL UNIQUE,
			password_hash TEXT NOT NULL,
			role TEXT NOT NULL,
			display_name TEXT NOT NULL,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS purchase_orders (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_no TEXT NOT NULL UNIQUE,
			supplier_name TEXT NOT NULL,
			amount REAL NOT NULL DEFAULT 0,
			status TEXT NOT NULL DEFAULT 'pending_verify',
			created_by INTEGER NOT NULL,
			is_demo INTEGER NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (created_by) REFERENCES users(id)
		)`,
		`CREATE TABLE IF NOT EXISTS order_items (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_id INTEGER NOT NULL,
			record_id INTEGER NOT NULL,
			product_name TEXT NOT NULL,
			quantity REAL NOT NULL,
			unit TEXT NOT NULL,
			unit_price REAL NOT NULL,
			FOREIGN KEY (order_id) REFERENCES purchase_orders(id),
			FOREIGN KEY (record_id) REFERENCES order_records(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS order_records (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_id INTEGER NOT NULL,
			record_type TEXT NOT NULL,
			source TEXT NOT NULL DEFAULT '',
			submitted_by INTEGER NOT NULL,
			submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			content TEXT NOT NULL DEFAULT '',
			FOREIGN KEY (order_id) REFERENCES purchase_orders(id),
			FOREIGN KEY (submitted_by) REFERENCES users(id)
		)`,
		`CREATE TABLE IF NOT EXISTS order_traces (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_id INTEGER NOT NULL,
			action TEXT NOT NULL,
			operator_id INTEGER NOT NULL,
			operator_name TEXT NOT NULL,
			operator_role TEXT NOT NULL,
			operated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			detail TEXT NOT NULL DEFAULT '',
			FOREIGN KEY (order_id) REFERENCES purchase_orders(id),
			FOREIGN KEY (operator_id) REFERENCES users(id)
		)`,
		`CREATE TABLE IF NOT EXISTS failure_records (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_id INTEGER NOT NULL,
			trace_id INTEGER NOT NULL DEFAULT 0,
			failure_type TEXT NOT NULL,
			description TEXT NOT NULL DEFAULT '',
			occurred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			resolved INTEGER NOT NULL DEFAULT 0,
			FOREIGN KEY (order_id) REFERENCES purchase_orders(id),
			FOREIGN KEY (trace_id) REFERENCES order_traces(id) ON DELETE SET NULL
		)`,
		`CREATE TABLE IF NOT EXISTS evidence_summaries (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_id INTEGER NOT NULL,
			evidence_type TEXT NOT NULL,
			summary TEXT NOT NULL DEFAULT '',
			created_by INTEGER NOT NULL,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (order_id) REFERENCES purchase_orders(id),
			FOREIGN KEY (created_by) REFERENCES users(id)
		)`,
		`CREATE TABLE IF NOT EXISTS attachments (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_id INTEGER NOT NULL,
			evidence_id INTEGER NOT NULL DEFAULT 0,
			file_name TEXT NOT NULL,
			file_path TEXT NOT NULL,
			file_type TEXT NOT NULL DEFAULT '',
			uploaded_by INTEGER NOT NULL,
			uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (order_id) REFERENCES purchase_orders(id),
			FOREIGN KEY (evidence_id) REFERENCES evidence_summaries(id) ON DELETE SET NULL,
			FOREIGN KEY (uploaded_by) REFERENCES users(id)
		)`,
	}

	for _, stmt := range stmts {
		if _, err := db.Exec(stmt); err != nil {
			return fmt.Errorf("exec %q: %w", stmt[:40], err)
		}
	}
	return nil
}

func createIndexes(db *sql.DB) error {
	indexes := []string{
		`CREATE INDEX IF NOT EXISTS idx_purchase_orders_status ON purchase_orders(status)`,
		`CREATE INDEX IF NOT EXISTS idx_purchase_orders_supplier ON purchase_orders(supplier_name)`,
		`CREATE INDEX IF NOT EXISTS idx_purchase_orders_created_by ON purchase_orders(created_by)`,
		`CREATE INDEX IF NOT EXISTS idx_purchase_orders_created_at ON purchase_orders(created_at)`,
		`CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id)`,
		`CREATE INDEX IF NOT EXISTS idx_order_items_record_id ON order_items(record_id)`,
		`CREATE INDEX IF NOT EXISTS idx_order_records_order_id ON order_records(order_id)`,
		`CREATE INDEX IF NOT EXISTS idx_order_traces_order_id ON order_traces(order_id)`,
		`CREATE INDEX IF NOT EXISTS idx_failure_records_order_id ON failure_records(order_id)`,
		`CREATE INDEX IF NOT EXISTS idx_failure_records_trace_id ON failure_records(trace_id)`,
		`CREATE INDEX IF NOT EXISTS idx_evidence_summaries_order_id ON evidence_summaries(order_id)`,
		`CREATE INDEX IF NOT EXISTS idx_attachments_order_id ON attachments(order_id)`,
		`CREATE INDEX IF NOT EXISTS idx_attachments_evidence_id ON attachments(evidence_id)`,
		`CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)`,
		`CREATE INDEX IF NOT EXISTS idx_users_role ON users(role)`,
	}

	for _, idx := range indexes {
		if _, err := db.Exec(idx); err != nil {
			return fmt.Errorf("exec index: %w", err)
		}
	}
	return nil
}

func seedData(db *sql.DB) error {
	var count int
	err := db.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	passwordHash, err := bcrypt.GenerateFromPassword([]byte("123456"), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	hashStr := string(passwordHash)

	users := []struct {
		username    string
		role        string
		displayName string
	}{
		{"registrar1", "registrar", "张登记"},
		{"audit1", "audit_supervisor", "李审核"},
		{"review1", "review_manager", "王复核"},
		{"purchaser1", "purchaser", "赵采购"},
		{"store_mgr1", "store_manager", "钱店长"},
		{"area_sup1", "area_supervisor", "孙督导"},
		{"system", "system", "系统"},
	}

	userIDs := make([]int64, len(users))
	for i, u := range users {
		res, err := tx.Exec(
			"INSERT INTO users (username, password_hash, role, display_name) VALUES (?, ?, ?, ?)",
			u.username, hashStr, u.role, u.displayName,
		)
		if err != nil {
			return fmt.Errorf("insert user %s: %w", u.username, err)
		}
		userIDs[i], _ = res.LastInsertId()
	}

	orders := []struct {
		orderNo      string
		supplier     string
		amount       float64
		status       string
		createdBy    int64
		isDemo       int
		createdAt    string
	}{
		{"XS202606010001", "北京绿源蔬菜配送有限公司", 12580.50, "pending_verify", userIDs[0], 0, "2026-06-01 08:30:00"},
		{"XS202606020001", "上海鲜达食品供应链", 8960.00, "verify_passed", userIDs[0], 0, "2026-06-02 09:15:00"},
		{"XS202606030001", "广州天河农产品批发市场", 15230.75, "reviewed", userIDs[0], 0, "2026-06-03 10:00:00"},
		{"XS202606050001", "深圳佳鲜商贸有限公司", 6740.30, "archived", userIDs[0], 0, "2026-06-05 08:45:00"},
		{"XS202606080001", "杭州钱塘生鲜配送中心", 21350.00, "verify_failed", userIDs[0], 1, "2026-06-08 09:30:00"},
		{"XS202606100001", "成都蜀香食品有限责任公司", 9870.60, "pending_verify", userIDs[0], 0, "2026-06-10 10:20:00"},
		{"XS202606120001", "武汉长江农产品有限公司", 17640.00, "verify_failed", userIDs[0], 1, "2026-06-12 11:00:00"},
		{"XS202606150001", "南京金陵蔬菜配送中心", 11200.80, "verify_passed", userIDs[0], 0, "2026-06-15 08:50:00"},
		{"XS202606170001", "重庆山城鲜货供应链", 14560.50, "pending_verify", userIDs[3], 0, "2026-06-17 09:10:00"},
		{"XS202606180001", "天津海河农产品批发", 7890.00, "verify_passed", userIDs[4], 0, "2026-06-18 10:30:00"},
		{"XS202606190001", "上海浦东农产品批发", 5600.00, "verify_failed", userIDs[0], 1, "2026-06-19 09:00:00"},
		{"XS202606200001", "北京新发地农产品中心", 9200.00, "verify_failed", userIDs[0], 1, "2026-06-20 10:00:00"},
	}

	orderIDs := make([]int64, len(orders))
	for i, o := range orders {
		res, err := tx.Exec(
			"INSERT INTO purchase_orders (order_no, supplier_name, amount, status, created_by, is_demo, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
			o.orderNo, o.supplier, o.amount, o.status, o.createdBy, o.isDemo, o.createdAt, o.createdAt,
		)
		if err != nil {
			return fmt.Errorf("insert order %s: %w", o.orderNo, err)
		}
		orderIDs[i], _ = res.LastInsertId()
	}

	records := []struct {
		orderID    int64
		recordType string
		source     string
		submittedBy int64
		submittedAt string
		content    string
	}{
		{orderIDs[0], "original", "registrar", userIDs[0], "2026-06-01 08:30:00", "提交生鲜采购单，包含有机白菜、新鲜土豆、红富士苹果、优质猪肉"},
		{orderIDs[1], "original", "registrar", userIDs[0], "2026-06-02 09:15:00", "提交生鲜采购单，包含有机花菜、鲜鸡蛋、三文鱼"},
		{orderIDs[1], "supplementary", "audit_supervisor", userIDs[1], "2026-06-02 14:00:00", "审核通过，供应商资质齐全，价格合理"},
		{orderIDs[2], "original", "registrar", userIDs[0], "2026-06-03 10:00:00", "提交生鲜采购单，包含有机菠菜、进口牛肉、鲜虾"},
		{orderIDs[2], "supplementary", "audit_supervisor", userIDs[1], "2026-06-03 15:30:00", "审核通过，食品检测报告齐全"},
		{orderIDs[2], "supplementary", "review_manager", userIDs[2], "2026-06-04 09:00:00", "复核查验通过，质量达标"},
		{orderIDs[3], "original", "registrar", userIDs[0], "2026-06-05 08:45:00", "提交生鲜采购单，包含有机胡萝卜、有机西红柿"},
		{orderIDs[3], "supplementary", "audit_supervisor", userIDs[1], "2026-06-05 13:00:00", "审核通过"},
		{orderIDs[3], "supplementary", "review_manager", userIDs[2], "2026-06-06 10:00:00", "复核通过"},
		{orderIDs[3], "supplementary", "review_manager", userIDs[2], "2026-06-07 09:00:00", "归档完成，采购流程结束"},
		{orderIDs[4], "original", "registrar", userIDs[0], "2026-06-08 09:30:00", "提交生鲜采购单，包含有机生菜、冰鲜带鱼、优质鸡肉"},
		{orderIDs[4], "supplementary", "audit_supervisor", userIDs[1], "2026-06-08 16:00:00", "审核不通过，冷链运输资质证明缺失"},
		{orderIDs[5], "original", "registrar", userIDs[0], "2026-06-10 10:20:00", "提交生鲜采购单，包含有机青椒、有机黄瓜、鲜牛奶"},
		{orderIDs[6], "original", "registrar", userIDs[0], "2026-06-12 11:00:00", "提交生鲜采购单，包含有机茄子、有机芹菜、鲜羊肉"},
		{orderIDs[6], "supplementary", "audit_supervisor", userIDs[1], "2026-06-12 15:30:00", "鲜羊肉价格异常高于市场均价30%，作退回处理"},
		{orderIDs[7], "original", "registrar", userIDs[0], "2026-06-15 08:50:00", "提交生鲜采购单，包含有机豆角、冰鲜鲈鱼"},
		{orderIDs[7], "supplementary", "audit_supervisor", userIDs[1], "2026-06-15 14:00:00", "审核通过"},
		{orderIDs[8], "original", "purchaser", userIDs[3], "2026-06-17 09:10:00", "提交生鲜采购单，包含有机西兰花、鲜豆腐"},
		{orderIDs[9], "original", "store_manager", userIDs[4], "2026-06-18 10:30:00", "提交生鲜采购单，包含有机洋葱、进口车厘子"},
		{orderIDs[9], "supplementary", "audit_supervisor", userIDs[1], "2026-06-18 16:00:00", "审核通过"},
		{orderIDs[10], "original", "registrar", userIDs[0], "2026-06-19 09:00:00", "提交生鲜采购单，包含有机娃娃菜、精品五花肉"},
		{orderIDs[10], "supplementary", "audit_supervisor", userIDs[1], "2026-06-19 15:00:00", "供应商到货逾期超过48小时，蔬菜部分已不新鲜"},
		{orderIDs[11], "original", "registrar", userIDs[0], "2026-06-20 10:00:00", "提交生鲜采购单，包含有机西红柿、优质牛腩"},
		{orderIDs[11], "supplementary", "system", userIDs[6], "2026-06-20 16:00:00", "并发更新冲突，订单已被其他操作员修改"},
	}

	recordIDs := make([]int64, len(records))
	originalRecordIDs := make(map[int64]int64)
	for i, r := range records {
		res, err := tx.Exec(
			"INSERT INTO order_records (order_id, record_type, source, submitted_by, submitted_at, content) VALUES (?, ?, ?, ?, ?, ?)",
			r.orderID, r.recordType, r.source, r.submittedBy, r.submittedAt, r.content,
		)
		if err != nil {
			return fmt.Errorf("insert record %d: %w", i, err)
		}
		recordIDs[i], _ = res.LastInsertId()
		if r.recordType == "original" {
			originalRecordIDs[r.orderID] = recordIDs[i]
		}
	}

	orderItemsData := []struct {
		orderID     int64
		recordID    int64
		productName string
		quantity    float64
		unit        string
		unitPrice   float64
	}{
		{orderIDs[0], originalRecordIDs[orderIDs[0]], "有机白菜", 500, "公斤", 2.80},
		{orderIDs[0], originalRecordIDs[orderIDs[0]], "新鲜土豆", 800, "公斤", 3.50},
		{orderIDs[0], originalRecordIDs[orderIDs[0]], "红富士苹果", 300, "公斤", 8.50},
		{orderIDs[0], originalRecordIDs[orderIDs[0]], "优质猪肉", 200, "公斤", 28.00},
		{orderIDs[1], originalRecordIDs[orderIDs[1]], "有机花菜", 400, "公斤", 4.20},
		{orderIDs[1], originalRecordIDs[orderIDs[1]], "鲜鸡蛋", 1000, "个", 1.50},
		{orderIDs[1], originalRecordIDs[orderIDs[1]], "三文鱼", 50, "公斤", 68.00},
		{orderIDs[2], originalRecordIDs[orderIDs[2]], "有机菠菜", 600, "公斤", 5.80},
		{orderIDs[2], originalRecordIDs[orderIDs[2]], "进口牛肉", 150, "公斤", 65.00},
		{orderIDs[2], originalRecordIDs[orderIDs[2]], "鲜虾", 100, "公斤", 55.00},
		{orderIDs[3], originalRecordIDs[orderIDs[3]], "有机胡萝卜", 700, "公斤", 3.20},
		{orderIDs[3], originalRecordIDs[orderIDs[3]], "有机西红柿", 500, "公斤", 4.50},
		{orderIDs[4], originalRecordIDs[orderIDs[4]], "有机生菜", 300, "公斤", 6.80},
		{orderIDs[4], originalRecordIDs[orderIDs[4]], "冰鲜带鱼", 200, "公斤", 32.50},
		{orderIDs[4], originalRecordIDs[orderIDs[4]], "优质鸡肉", 250, "公斤", 22.00},
		{orderIDs[5], originalRecordIDs[orderIDs[5]], "有机青椒", 400, "公斤", 5.60},
		{orderIDs[5], originalRecordIDs[orderIDs[5]], "有机黄瓜", 500, "公斤", 4.20},
		{orderIDs[5], originalRecordIDs[orderIDs[5]], "鲜牛奶", 200, "箱", 18.50},
		{orderIDs[6], originalRecordIDs[orderIDs[6]], "有机茄子", 350, "公斤", 5.00},
		{orderIDs[6], originalRecordIDs[orderIDs[6]], "有机芹菜", 450, "公斤", 4.80},
		{orderIDs[6], originalRecordIDs[orderIDs[6]], "鲜羊肉", 100, "公斤", 72.00},
		{orderIDs[7], originalRecordIDs[orderIDs[7]], "有机豆角", 300, "公斤", 7.50},
		{orderIDs[7], originalRecordIDs[orderIDs[7]], "冰鲜鲈鱼", 150, "公斤", 38.00},
		{orderIDs[8], originalRecordIDs[orderIDs[8]], "有机西兰花", 400, "公斤", 8.20},
		{orderIDs[8], originalRecordIDs[orderIDs[8]], "鲜豆腐", 500, "块", 3.50},
		{orderIDs[9], originalRecordIDs[orderIDs[9]], "有机洋葱", 600, "公斤", 3.00},
		{orderIDs[9], originalRecordIDs[orderIDs[9]], "进口车厘子", 100, "公斤", 58.00},
		{orderIDs[10], originalRecordIDs[orderIDs[10]], "有机娃娃菜", 400, "公斤", 6.00},
		{orderIDs[10], originalRecordIDs[orderIDs[10]], "精品五花肉", 100, "公斤", 32.00},
		{orderIDs[11], originalRecordIDs[orderIDs[11]], "有机西红柿", 500, "公斤", 5.20},
		{orderIDs[11], originalRecordIDs[orderIDs[11]], "优质牛腩", 150, "公斤", 44.00},
	}

	for i, item := range orderItemsData {
		_, err := tx.Exec(
			"INSERT INTO order_items (order_id, record_id, product_name, quantity, unit, unit_price) VALUES (?, ?, ?, ?, ?, ?)",
			item.orderID, item.recordID, item.productName, item.quantity, item.unit, item.unitPrice,
		)
		if err != nil {
			return fmt.Errorf("insert order item %d: %w", i, err)
		}
	}

	traces := []struct {
		orderID      int64
		action       string
		operatorID   int64
		operatorName string
		operatorRole string
		operatedAt   string
		detail       string
	}{
		{orderIDs[0], "create", userIDs[0], "张登记", "registrar", "2026-06-01 08:30:00", "创建采购单XS202606010001"},
		{orderIDs[1], "create", userIDs[0], "张登记", "registrar", "2026-06-02 09:15:00", "创建采购单XS202606020001"},
		{orderIDs[1], "verify_pass", userIDs[1], "李审核", "audit_supervisor", "2026-06-02 14:00:00", "审核通过"},
		{orderIDs[2], "create", userIDs[0], "张登记", "registrar", "2026-06-03 10:00:00", "创建采购单XS202606030001"},
		{orderIDs[2], "verify_pass", userIDs[1], "李审核", "audit_supervisor", "2026-06-03 15:30:00", "审核通过"},
		{orderIDs[2], "review", userIDs[2], "王复核", "review_manager", "2026-06-04 09:00:00", "复核查验通过"},
		{orderIDs[3], "create", userIDs[0], "张登记", "registrar", "2026-06-05 08:45:00", "创建采购单XS202606050001"},
		{orderIDs[3], "verify_pass", userIDs[1], "李审核", "audit_supervisor", "2026-06-05 13:00:00", "审核通过"},
		{orderIDs[3], "review", userIDs[2], "王复核", "review_manager", "2026-06-06 10:00:00", "复核通过"},
		{orderIDs[3], "archive", userIDs[2], "王复核", "review_manager", "2026-06-07 09:00:00", "归档"},
		{orderIDs[4], "create", userIDs[0], "张登记", "registrar", "2026-06-08 09:30:00", "创建采购单XS202606080001"},
		{orderIDs[4], "verify_fail", userIDs[1], "李审核", "audit_supervisor", "2026-06-08 16:00:00", "冷链资质证明缺失"},
		{orderIDs[5], "create", userIDs[0], "张登记", "registrar", "2026-06-10 10:20:00", "创建采购单XS202606100001"},
		{orderIDs[6], "create", userIDs[0], "张登记", "registrar", "2026-06-12 11:00:00", "创建采购单XS202606120001"},
		{orderIDs[6], "reject", userIDs[1], "李审核", "audit_supervisor", "2026-06-12 15:30:00", "鲜羊肉价格异常高于市场均价30%，作退回处理"},
		{orderIDs[7], "create", userIDs[0], "张登记", "registrar", "2026-06-15 08:50:00", "创建采购单XS202606150001"},
		{orderIDs[7], "verify_pass", userIDs[1], "李审核", "audit_supervisor", "2026-06-15 14:00:00", "审核通过"},
		{orderIDs[8], "create", userIDs[3], "赵采购", "purchaser", "2026-06-17 09:10:00", "创建采购单XS202606170001"},
		{orderIDs[9], "create", userIDs[4], "钱店长", "store_manager", "2026-06-18 10:30:00", "创建采购单XS202606180001"},
		{orderIDs[9], "verify_pass", userIDs[1], "李审核", "audit_supervisor", "2026-06-18 16:00:00", "审核通过"},
		{orderIDs[10], "create", userIDs[0], "张登记", "registrar", "2026-06-19 09:00:00", "创建采购单XS202606190001"},
		{orderIDs[10], "verify_fail", userIDs[1], "李审核", "audit_supervisor", "2026-06-19 15:00:00", "供应商到货逾期超过48小时"},
		{orderIDs[11], "create", userIDs[0], "张登记", "registrar", "2026-06-20 10:00:00", "创建采购单XS202606200001"},
		{orderIDs[11], "verify_fail", userIDs[6], "系统", "system", "2026-06-20 16:00:00", "系统自动记录并发冲突"},
	}

	traceIDs := make([]int64, len(traces))
	verifyFailTraceIDs := make(map[int64]int64)
	for i, t := range traces {
		res, err := tx.Exec(
			"INSERT INTO order_traces (order_id, action, operator_id, operator_name, operator_role, operated_at, detail) VALUES (?, ?, ?, ?, ?, ?, ?)",
			t.orderID, t.action, t.operatorID, t.operatorName, t.operatorRole, t.operatedAt, t.detail,
		)
		if err != nil {
			return fmt.Errorf("insert trace %d: %w", i, err)
		}
		traceIDs[i], _ = res.LastInsertId()
		if t.action == "verify_fail" || t.action == "reject" {
			verifyFailTraceIDs[t.orderID] = traceIDs[i]
		}
	}

	failures := []struct {
		orderID     int64
		traceID     int64
		failureType string
		description string
		occurredAt  string
		resolved    bool
	}{
		{orderIDs[4], verifyFailTraceIDs[orderIDs[4]], "missing_material", "冷链运输资质证明缺失", "2026-06-08 16:00:00", false},
		{orderIDs[6], verifyFailTraceIDs[orderIDs[6]], "returned", "鲜羊肉价格异常高于市场均价30%，作退回处理", "2026-06-12 15:30:00", false},
		{orderIDs[10], verifyFailTraceIDs[orderIDs[10]], "overdue", "供应商到货逾期超过48小时，蔬菜部分已不新鲜", "2026-06-19 15:00:00", false},
		{orderIDs[11], verifyFailTraceIDs[orderIDs[11]], "concurrent_conflict", "并发更新冲突，订单已被其他操作员修改", "2026-06-20 16:00:00", false},
	}

	for i, f := range failures {
		resolvedInt := 0
		if f.resolved {
			resolvedInt = 1
		}
		_, err := tx.Exec(
			"INSERT INTO failure_records (order_id, trace_id, failure_type, description, occurred_at, resolved) VALUES (?, ?, ?, ?, ?, ?)",
			f.orderID, f.traceID, f.failureType, f.description, f.occurredAt, resolvedInt,
		)
		if err != nil {
			return fmt.Errorf("insert failure %d: %w", i, err)
		}
	}

	evidences := []struct {
		orderID      int64
		evidenceType string
		summary      string
		createdBy    int64
		createdAt    string
	}{
		{orderIDs[1], "supplier_quote", "供应商资质审核通过，所有证照齐全有效", userIDs[1], "2026-06-02 14:00:00"},
		{orderIDs[2], "supplier_quote", "食品检测报告齐全，质量指标合格", userIDs[1], "2026-06-03 15:30:00"},
		{orderIDs[2], "arrival_inspection", "复核查验通过，生鲜品质达标", userIDs[2], "2026-06-04 09:00:00"},
		{orderIDs[3], "supplier_quote", "供应商证照齐全", userIDs[1], "2026-06-05 13:00:00"},
		{orderIDs[3], "arrival_inspection", "复核通过，质量达标", userIDs[2], "2026-06-06 10:00:00"},
		{orderIDs[3], "purchase_order", "采购流程完整，归档保存", userIDs[2], "2026-06-07 09:00:00"},
		{orderIDs[4], "supplier_quote", "冷链运输资质证明缺失", userIDs[1], "2026-06-08 16:00:00"},
		{orderIDs[6], "supplier_quote", "鲜羊肉价格异常高于市场均价30%，作退回处理", userIDs[1], "2026-06-12 15:30:00"},
		{orderIDs[7], "supplier_quote", "审核通过，资料齐全", userIDs[1], "2026-06-15 14:00:00"},
		{orderIDs[9], "supplier_quote", "审核通过", userIDs[1], "2026-06-18 16:00:00"},
		{orderIDs[10], "supplier_quote", "供应商到货逾期超过48小时，蔬菜部分已不新鲜", userIDs[1], "2026-06-19 15:00:00"},
		{orderIDs[11], "supplier_quote", "并发更新冲突，订单已被其他操作员修改", userIDs[1], "2026-06-20 16:00:00"},
	}

	evidenceIDs := make([]int64, len(evidences))
	for i, e := range evidences {
		res, err := tx.Exec(
			"INSERT INTO evidence_summaries (order_id, evidence_type, summary, created_by, created_at) VALUES (?, ?, ?, ?, ?)",
			e.orderID, e.evidenceType, e.summary, e.createdBy, e.createdAt,
		)
		if err != nil {
			return fmt.Errorf("insert evidence %d: %w", i, err)
		}
		evidenceIDs[i], _ = res.LastInsertId()
	}

	attachments := []struct {
		orderID    int64
		evidenceID int64
		fileName   string
		filePath   string
		fileType   string
		uploadedBy int64
		uploadedAt string
	}{
		{orderIDs[1], evidenceIDs[0], "供应商资质证书.pdf", "/uploads/1/supplier_qualification.pdf", "supplier_quote", userIDs[1], "2026-06-02 14:00:00"},
		{orderIDs[1], evidenceIDs[0], "营业执照.jpg", "/uploads/1/business_license.jpg", "supplier_quote", userIDs[1], "2026-06-02 14:00:00"},
		{orderIDs[2], evidenceIDs[1], "食品检测报告.pdf", "/uploads/2/food_test_report.pdf", "supplier_quote", userIDs[1], "2026-06-03 15:30:00"},
		{orderIDs[2], evidenceIDs[2], "到货检验单.pdf", "/uploads/2/arrival_inspection.pdf", "arrival_inspection", userIDs[2], "2026-06-04 09:00:00"},
		{orderIDs[4], evidenceIDs[6], "冷链资质证明.pdf", "/uploads/4/cold_chain_missing.pdf", "supplier_quote", userIDs[1], "2026-06-08 16:00:00"},
		{orderIDs[6], evidenceIDs[7], "价格对比分析报告.pdf", "/uploads/6/price_comparison.pdf", "supplier_quote", userIDs[1], "2026-06-12 15:30:00"},
		{orderIDs[10], evidenceIDs[10], "到货延误确认单.pdf", "/uploads/10/delivery_delay.pdf", "supplier_quote", userIDs[1], "2026-06-19 15:00:00"},
		{orderIDs[11], evidenceIDs[11], "并发操作日志.txt", "/uploads/11/concurrent_log.txt", "supplier_quote", userIDs[1], "2026-06-20 16:00:00"},
	}

	for i, a := range attachments {
		_, err := tx.Exec(
			"INSERT INTO attachments (order_id, evidence_id, file_name, file_path, file_type, uploaded_by, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
			a.orderID, a.evidenceID, a.fileName, a.filePath, a.fileType, a.uploadedBy, a.uploadedAt,
		)
		if err != nil {
			return fmt.Errorf("insert attachment %d: %w", i, err)
		}
	}

	return tx.Commit()
}
