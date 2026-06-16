package db

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"

	_ "github.com/mattn/go-sqlite3"

	"batch-order-system/internal/model"
)

func InitDB(dbPath string) (*sql.DB, error) {
	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return nil, fmt.Errorf("create db directory: %w", err)
	}

	db, err := sql.Open("sqlite3", dbPath+"?_foreign_keys=1")
	if err != nil {
		return nil, fmt.Errorf("open database: %w", err)
	}

	if err := createTables(db); err != nil {
		return nil, fmt.Errorf("create tables: %w", err)
	}

	return db, nil
}

func createTables(db *sql.DB) error {
	stmts := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			username TEXT NOT NULL UNIQUE,
			password TEXT NOT NULL,
			role TEXT NOT NULL CHECK(role IN ('production_planner', 'qc_supervisor', 'production_manager')),
			display_name TEXT NOT NULL,
			created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
		)`,
		`CREATE TABLE IF NOT EXISTS batch_orders (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_no TEXT NOT NULL UNIQUE,
			batch_no TEXT NOT NULL,
			material_name TEXT NOT NULL,
			material_spec TEXT NOT NULL DEFAULT '',
			quantity TEXT NOT NULL,
			unit TEXT NOT NULL DEFAULT '',
			status TEXT NOT NULL CHECK(status IN ('draft', 'pending_review', 'archived')) DEFAULT 'draft',
			responsible_person TEXT NOT NULL DEFAULT '',
			deadline TEXT NOT NULL DEFAULT '',
			processing_opinion TEXT NOT NULL DEFAULT '',
			audit_remark TEXT NOT NULL DEFAULT '',
			is_overdue INTEGER NOT NULL DEFAULT 0,
			created_by INTEGER NOT NULL,
			created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
			updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
			FOREIGN KEY (created_by) REFERENCES users(id)
		)`,
		`CREATE TABLE IF NOT EXISTS processing_records (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_id INTEGER NOT NULL,
			action TEXT NOT NULL,
			operator_id INTEGER NOT NULL,
			operator_name TEXT NOT NULL,
			opinion TEXT NOT NULL DEFAULT '',
			remark TEXT NOT NULL DEFAULT '',
			created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
			FOREIGN KEY (order_id) REFERENCES batch_orders(id)
		)`,
		`CREATE TABLE IF NOT EXISTS sample_archives (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_id INTEGER NOT NULL,
			sample_no TEXT NOT NULL,
			sample_name TEXT NOT NULL,
			archive_location TEXT NOT NULL DEFAULT '',
			archived_by INTEGER NOT NULL,
			archived_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
			remark TEXT NOT NULL DEFAULT '',
			FOREIGN KEY (order_id) REFERENCES batch_orders(id),
			FOREIGN KEY (archived_by) REFERENCES users(id)
		)`,
		`CREATE TABLE IF NOT EXISTS audit_trail (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_id INTEGER NOT NULL,
			action TEXT NOT NULL,
			from_status TEXT NOT NULL DEFAULT '',
			to_status TEXT NOT NULL DEFAULT '',
			operator_id INTEGER NOT NULL,
			operator_name TEXT NOT NULL,
			operator_role TEXT NOT NULL,
			detail TEXT NOT NULL DEFAULT '',
			exception_reason TEXT NOT NULL DEFAULT '',
			created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
			FOREIGN KEY (order_id) REFERENCES batch_orders(id),
			FOREIGN KEY (operator_id) REFERENCES users(id)
		)`,
		`CREATE TABLE IF NOT EXISTS notifications (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			user_id INTEGER NOT NULL,
			title TEXT NOT NULL,
			content TEXT NOT NULL DEFAULT '',
			type TEXT NOT NULL DEFAULT 'info',
			related_order_id INTEGER NOT NULL DEFAULT 0,
			is_read INTEGER NOT NULL DEFAULT 0,
			created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
			FOREIGN KEY (user_id) REFERENCES users(id)
		)`,
		`CREATE INDEX IF NOT EXISTS idx_batch_orders_status ON batch_orders(status)`,
		`CREATE INDEX IF NOT EXISTS idx_batch_orders_created_by ON batch_orders(created_by)`,
		`CREATE INDEX IF NOT EXISTS idx_processing_records_order_id ON processing_records(order_id)`,
		`CREATE INDEX IF NOT EXISTS idx_sample_archives_order_id ON sample_archives(order_id)`,
		`CREATE INDEX IF NOT EXISTS idx_audit_trail_order_id ON audit_trail(order_id)`,
		`CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id)`,
	}

	for _, stmt := range stmts {
		if _, err := db.Exec(stmt); err != nil {
			return fmt.Errorf("exec %q: %w", stmt[:50], err)
		}
	}
	return nil
}

func SeedDemoData(db *sql.DB) error {
	var count int
	err := db.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	users := []struct {
		username, password, role, displayName string
	}{
		{"planner", "planner123", "production_planner", "排产文员"},
		{"qc", "qc123", "qc_supervisor", "品控主管"},
		{"manager", "manager123", "production_manager", "生产经理"},
	}

	for _, u := range users {
		_, err := db.Exec(
			"INSERT INTO users (username, password, role, display_name) VALUES (?, ?, ?, ?)",
			u.username, u.password, u.role, u.displayName,
		)
		if err != nil {
			return fmt.Errorf("insert user %s: %w", u.username, err)
		}
	}

	now := model.NowStr()

	orders := []struct {
		orderNo, batchNo, materialName, materialSpec, quantity, unit, status, responsiblePerson, deadline string
		isOverdue                                                                                         int
		createdBy                                                                                         int
	}{
		{"BO-2026-001", "B-2026-06-01", "鸡腿肉", "去骨去皮 500g/袋", "200", "kg", "draft", "张三", "2026-06-25", 0, 1},
		{"BO-2026-002", "B-2026-06-02", "猪五花肉", "带皮 300g/盒", "150", "kg", "draft", "李四", "2026-06-20", 0, 1},
		{"BO-2026-003", "B-2026-06-03", "鸡蛋液", "杀菌 1L/瓶", "100", "L", "pending_review", "王五", "2026-06-15", 0, 1},
		{"BO-2026-004", "B-2026-06-04", "土豆泥", "速冻 2kg/袋", "300", "kg", "pending_review", "赵六", "2026-06-10", 1, 1},
		{"BO-2026-005", "B-2026-05-01", "胡萝卜丁", "速冻 1kg/袋", "180", "kg", "archived", "孙七", "2026-05-20", 0, 1},
		{"BO-2026-006", "B-2026-05-02", "洋葱丝", "鲜切 500g/袋", "120", "kg", "archived", "周八", "2026-05-15", 0, 1},
		{"BO-2026-007", "B-2026-06-05", "牛肉粒", "腌制 250g/袋", "80", "kg", "draft", "吴九", "2026-06-28", 0, 1},
		{"BO-2026-008", "B-2026-06-06", "鱼柳", "去刺 400g/片", "60", "kg", "pending_review", "郑十", "2026-06-08", 1, 1},
	}

	for _, o := range orders {
		_, err := db.Exec(
			`INSERT INTO batch_orders (order_no, batch_no, material_name, material_spec, quantity, unit, status, responsible_person, deadline, is_overdue, created_by, created_at, updated_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			o.orderNo, o.batchNo, o.materialName, o.materialSpec, o.quantity, o.unit, o.status, o.responsiblePerson, o.deadline, o.isOverdue, o.createdBy, now, now,
		)
		if err != nil {
			return fmt.Errorf("insert order %s: %w", o.orderNo, err)
		}
	}

	notifications := []struct {
		userID                int
		title, content, nType string
		relatedOrderID        int
	}{
		{1, "新批次加工单待补齐", "BO-2026-001 鸡腿肉需要补齐材料信息", "info", 1},
		{2, "待审核加工单", "BO-2026-003 鸡蛋液已提交审核", "warning", 3},
		{3, "逾期订单提醒", "BO-2026-004 土豆泥已逾期，请尽快处理", "error", 4},
		{1, "归档完成通知", "BO-2026-005 胡萝卜丁已归档", "success", 5},
	}

	for _, n := range notifications {
		_, err := db.Exec(
			"INSERT INTO notifications (user_id, title, content, type, related_order_id) VALUES (?, ?, ?, ?, ?)",
			n.userID, n.title, n.content, n.nType, n.relatedOrderID,
		)
		if err != nil {
			return fmt.Errorf("insert notification: %w", err)
		}
	}

	overdueExceptionMsg := "逾期单据不能整批放行：BO-2026-004、BO-2026-008"
	managerID := int64(3)
	managerName := "生产经理"
	managerRole := "production_manager"
	auditRemark := "月底集中复核-逾期拦截"

	batchExceptionOrders := []struct {
		orderID       int64
		currentStatus string
		isSelfOverdue bool
	}{
		{4, "pending_review", true},
		{8, "pending_review", true},
	}

	for _, bo := range batchExceptionOrders {
		selfFlag := ""
		if bo.isSelfOverdue {
			selfFlag = "（本单逾期）"
		}
		detailText := overdueExceptionMsg + selfFlag
		_, err := db.Exec(
			`INSERT INTO audit_trail (order_id, action, from_status, to_status, operator_id, operator_name, operator_role, detail, exception_reason, created_at)
			 VALUES (?, 'batch_exception_approve', ?, ?, ?, ?, ?, ?, ?, ?)`,
			bo.orderID, bo.currentStatus, bo.currentStatus, managerID, managerName, managerRole,
			detailText, overdueExceptionMsg, now,
		)
		if err != nil {
			return fmt.Errorf("insert audit_trail exception: %w", err)
		}

		_, err = db.Exec(
			`INSERT INTO processing_records (order_id, action, operator_id, operator_name, opinion, remark, created_at)
			 VALUES (?, '批量处理异常-逾期拦截', ?, ?, ?, ?, ?)`,
			bo.orderID, managerID, managerName, detailText, auditRemark, now,
		)
		if err != nil {
			return fmt.Errorf("insert processing_records exception: %w", err)
		}
	}

	return nil
}
