package database

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"

	_ "github.com/mattn/go-sqlite3"
)

var DB *sql.DB

func InitDB(dbPath string) error {
	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return fmt.Errorf("create db directory: %w", err)
	}

	var err error
	DB, err = sql.Open("sqlite3", dbPath+"?_journal_mode=WAL&_foreign_keys=1")
	if err != nil {
		return fmt.Errorf("open database: %w", err)
	}

	DB.SetMaxOpenConns(1)

	if err = migrate(); err != nil {
		return fmt.Errorf("run migrations: %w", err)
	}

	if err = seedDemoData(); err != nil {
		return fmt.Errorf("seed demo data: %w", err)
	}

	return nil
}

func migrate() error {
	schema := `
	CREATE TABLE IF NOT EXISTS users (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		username TEXT NOT NULL UNIQUE,
		password TEXT NOT NULL,
		role TEXT NOT NULL CHECK(role IN ('specialist','supervisor','director')),
		name TEXT NOT NULL,
		created_at DATETIME NOT NULL DEFAULT (datetime('now','localtime'))
	);

	CREATE TABLE IF NOT EXISTS enterprise_service_orders (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		order_no TEXT NOT NULL UNIQUE,
		enterprise_name TEXT NOT NULL,
		service_type TEXT NOT NULL,
		description TEXT NOT NULL DEFAULT '',
		status TEXT NOT NULL DEFAULT '待接单' CHECK(status IN ('待接单','已接单','验收通过','已退回')),
		priority TEXT NOT NULL DEFAULT '普通' CHECK(priority IN ('普通','紧急','特急')),
		assignee_id INTEGER,
		evidence_files TEXT NOT NULL DEFAULT '[]',
		exception_reason TEXT NOT NULL DEFAULT '',
		version INTEGER NOT NULL DEFAULT 1,
		created_by INTEGER NOT NULL,
		created_at DATETIME NOT NULL DEFAULT (datetime('now','localtime')),
		updated_at DATETIME NOT NULL DEFAULT (datetime('now','localtime')),
		FOREIGN KEY (assignee_id) REFERENCES users(id),
		FOREIGN KEY (created_by) REFERENCES users(id)
	);

	CREATE TABLE IF NOT EXISTS order_audit_trail (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		order_id INTEGER NOT NULL,
		action TEXT NOT NULL,
		from_status TEXT NOT NULL DEFAULT '',
		to_status TEXT NOT NULL DEFAULT '',
		operator_id INTEGER NOT NULL,
		operator_name TEXT NOT NULL,
		reason TEXT NOT NULL DEFAULT '',
		created_at DATETIME NOT NULL DEFAULT (datetime('now','localtime')),
		FOREIGN KEY (order_id) REFERENCES enterprise_service_orders(id),
		FOREIGN KEY (operator_id) REFERENCES users(id)
	);

	CREATE TABLE IF NOT EXISTS batch_imports (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		batch_no TEXT NOT NULL UNIQUE,
		source TEXT NOT NULL DEFAULT '',
		total_count INTEGER NOT NULL DEFAULT 0,
		success_count INTEGER NOT NULL DEFAULT 0,
		fail_count INTEGER NOT NULL DEFAULT 0,
		status TEXT NOT NULL DEFAULT '处理中' CHECK(status IN ('处理中','已完成','部分成功')),
		imported_by INTEGER NOT NULL,
		created_at DATETIME NOT NULL DEFAULT (datetime('now','localtime')),
		FOREIGN KEY (imported_by) REFERENCES users(id)
	);

	CREATE TABLE IF NOT EXISTS batch_import_details (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		batch_id INTEGER NOT NULL,
		row_index INTEGER NOT NULL,
		enterprise_name TEXT NOT NULL,
		service_type TEXT NOT NULL,
		result TEXT NOT NULL DEFAULT '' CHECK(result IN ('成功','失败')),
		fail_reason TEXT NOT NULL DEFAULT '',
		order_id INTEGER,
		source TEXT NOT NULL DEFAULT '',
		diff_description TEXT NOT NULL DEFAULT '',
		duplicate_order_id INTEGER,
		duplicate_order_no TEXT NOT NULL DEFAULT '',
		created_at DATETIME NOT NULL DEFAULT (datetime('now','localtime')),
		FOREIGN KEY (batch_id) REFERENCES batch_imports(id),
		FOREIGN KEY (order_id) REFERENCES enterprise_service_orders(id)
	);

	CREATE TABLE IF NOT EXISTS offline_ledger (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		order_id INTEGER NOT NULL,
		batch_no TEXT NOT NULL DEFAULT '',
		source TEXT NOT NULL DEFAULT '',
		original_content TEXT NOT NULL DEFAULT '',
		diff_description TEXT NOT NULL DEFAULT '',
		is_duplicate INTEGER NOT NULL DEFAULT 0,
		duplicate_order_id INTEGER,
		created_at DATETIME NOT NULL DEFAULT (datetime('now','localtime')),
		FOREIGN KEY (order_id) REFERENCES enterprise_service_orders(id)
	);

	CREATE INDEX IF NOT EXISTS idx_orders_status ON enterprise_service_orders(status);
	CREATE INDEX IF NOT EXISTS idx_orders_assignee ON enterprise_service_orders(assignee_id);
	CREATE INDEX IF NOT EXISTS idx_orders_created_by ON enterprise_service_orders(created_by);
	CREATE INDEX IF NOT EXISTS idx_audit_order_id ON order_audit_trail(order_id);
	CREATE INDEX IF NOT EXISTS idx_batch_import_batch_id ON batch_import_details(batch_id);
	CREATE INDEX IF NOT EXISTS idx_ledger_order_id ON offline_ledger(order_id);
	`
	_, err := DB.Exec(schema)
	if err != nil {
		return err
	}

	alterStatements := []string{
		"ALTER TABLE batch_import_details ADD COLUMN source TEXT NOT NULL DEFAULT ''",
		"ALTER TABLE batch_import_details ADD COLUMN diff_description TEXT NOT NULL DEFAULT ''",
		"ALTER TABLE batch_import_details ADD COLUMN duplicate_order_id INTEGER",
		"ALTER TABLE batch_import_details ADD COLUMN duplicate_order_no TEXT NOT NULL DEFAULT ''",
	}
	for _, stmt := range alterStatements {
		DB.Exec(stmt)
	}

	return nil
}

func seedDemoData() error {
	var count int
	err := DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	users := []struct {
		username, password, role, name string
	}{
		{"specialist1", "123456", "specialist", "张专员"},
		{"supervisor1", "123456", "supervisor", "李主管"},
		{"director1", "123456", "director", "王负责人"},
	}

	for _, u := range users {
		_, err := DB.Exec(
			"INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)",
			u.username, u.password, u.role, u.name,
		)
		if err != nil {
			return err
		}
	}

	return nil
}
