package database

import (
	"database/sql"
	"fmt"
	"log"
	"os"
	"path/filepath"

	_ "github.com/mattn/go-sqlite3"
)

var DB *sql.DB

func InitDB() error {
	dbPath := os.Getenv("DB_PATH")
	if dbPath == "" {
		dbPath = "./data/inspection.db"
	}

	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return fmt.Errorf("创建数据库目录失败: %w", err)
	}

	var err error
	DB, err = sql.Open("sqlite3", dbPath+"?_journal_mode=WAL&_busy_timeout=5000")
	if err != nil {
		return fmt.Errorf("打开数据库失败: %w", err)
	}

	if err = DB.Ping(); err != nil {
		return fmt.Errorf("连接数据库失败: %w", err)
	}

	if err = createTables(); err != nil {
		return fmt.Errorf("创建表失败: %w", err)
	}

	if err = migrateSchema(); err != nil {
		return fmt.Errorf("数据库迁移失败: %w", err)
	}

	log.Println("数据库初始化成功")
	return nil
}

func CloseDB() error {
	if DB != nil {
		return DB.Close()
	}
	return nil
}

func columnExists(tableName, columnName string) bool {
	var count int
	err := DB.QueryRow(
		"SELECT COUNT(*) FROM pragma_table_info(?) WHERE name = ?",
		tableName, columnName,
	).Scan(&count)
	return err == nil && count > 0
}

func migrateSchema() error {
	migrations := []struct {
		table  string
		column string
		def    string
	}{
		{"inspection_orders", "source", "TEXT"},
		{"processing_records", "action_key", "TEXT NOT NULL DEFAULT ''"},
		{"processing_records", "action_label", "TEXT NOT NULL DEFAULT ''"},
		{"processing_records", "batch_id", "TEXT DEFAULT ''"},
		{"processing_records", "is_batch", "INTEGER NOT NULL DEFAULT 0"},
	}

	for _, m := range migrations {
		if !columnExists(m.table, m.column) {
			_, err := DB.Exec(
				fmt.Sprintf("ALTER TABLE %s ADD COLUMN %s %s", m.table, m.column, m.def),
			)
			if err != nil {
				log.Printf("迁移警告: 为 %s 添加 %s 失败: %v (可能已存在)", m.table, m.column, err)
			} else {
				log.Printf("迁移完成: %s 表新增 %s 字段", m.table, m.column)
			}
		}
	}

	return nil
}

func createTables() error {
	schema := `
	CREATE TABLE IF NOT EXISTS users (
		id TEXT PRIMARY KEY,
		username TEXT UNIQUE NOT NULL,
		password TEXT NOT NULL,
		name TEXT NOT NULL,
		role TEXT NOT NULL,
		station TEXT NOT NULL
	);

	CREATE TABLE IF NOT EXISTS inspection_orders (
		id TEXT PRIMARY KEY,
		order_no TEXT UNIQUE NOT NULL,
		station TEXT NOT NULL,
		equipment_name TEXT NOT NULL,
		equipment_model TEXT,
		inspection_date TEXT,
		inspector TEXT,
		status TEXT NOT NULL DEFAULT 'pending',
		current_handler TEXT,
		last_handler TEXT,
		last_opinion TEXT,
		version INTEGER NOT NULL DEFAULT 1,
		created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
		due_date TEXT,
		is_overdue INTEGER NOT NULL DEFAULT 0,
		import_batch_no TEXT,
		import_source TEXT,
		source TEXT
	);

	CREATE TABLE IF NOT EXISTS inspection_records (
		id TEXT PRIMARY KEY,
		order_id TEXT NOT NULL,
		check_items TEXT,
		check_result TEXT,
		evidence TEXT,
		remark TEXT,
		completed INTEGER NOT NULL DEFAULT 0,
		created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (order_id) REFERENCES inspection_orders(id)
	);

	CREATE TABLE IF NOT EXISTS loss_records (
		id TEXT PRIMARY KEY,
		order_id TEXT NOT NULL,
		loss_items TEXT,
		loss_reason TEXT,
		evidence TEXT,
		remark TEXT,
		completed INTEGER NOT NULL DEFAULT 0,
		created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (order_id) REFERENCES inspection_orders(id)
	);

	CREATE TABLE IF NOT EXISTS supplement_confirms (
		id TEXT PRIMARY KEY,
		order_id TEXT NOT NULL,
		confirm_items TEXT,
		confirm_result TEXT,
		evidence TEXT,
		remark TEXT,
		completed INTEGER NOT NULL DEFAULT 0,
		created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (order_id) REFERENCES inspection_orders(id)
	);

	CREATE TABLE IF NOT EXISTS attachments (
		id TEXT PRIMARY KEY,
		order_id TEXT NOT NULL,
		file_name TEXT,
		file_type TEXT,
		file_url TEXT,
		upload_by TEXT,
		module TEXT,
		created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (order_id) REFERENCES inspection_orders(id)
	);

	CREATE TABLE IF NOT EXISTS processing_records (
		id TEXT PRIMARY KEY,
		order_id TEXT NOT NULL,
		handler TEXT NOT NULL,
		handler_role TEXT NOT NULL,
		action TEXT NOT NULL,
		action_key TEXT NOT NULL DEFAULT '',
		action_label TEXT NOT NULL DEFAULT '',
		from_status TEXT,
		to_status TEXT,
		opinion TEXT,
		evidence TEXT,
		batch_id TEXT DEFAULT '',
		is_batch INTEGER NOT NULL DEFAULT 0,
		created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (order_id) REFERENCES inspection_orders(id)
	);

	CREATE TABLE IF NOT EXISTS audit_notes (
		id TEXT PRIMARY KEY,
		order_id TEXT NOT NULL,
		content TEXT NOT NULL,
		created_by TEXT NOT NULL,
		created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (order_id) REFERENCES inspection_orders(id)
	);

	CREATE TABLE IF NOT EXISTS exception_reasons (
		id TEXT PRIMARY KEY,
		order_id TEXT NOT NULL,
		reason TEXT NOT NULL,
		module TEXT,
		created_by TEXT,
		created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (order_id) REFERENCES inspection_orders(id)
	);

	CREATE TABLE IF NOT EXISTS import_batches (
		batch_no TEXT PRIMARY KEY,
		source TEXT,
		total_count INTEGER NOT NULL DEFAULT 0,
		success_count INTEGER NOT NULL DEFAULT 0,
		fail_count INTEGER NOT NULL DEFAULT 0,
		created_by TEXT,
		created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS import_records (
		id TEXT PRIMARY KEY,
		batch_no TEXT NOT NULL,
		order_no TEXT NOT NULL,
		success INTEGER NOT NULL DEFAULT 0,
		message TEXT,
		is_duplicate INTEGER NOT NULL DEFAULT 0,
		has_conflict INTEGER NOT NULL DEFAULT 0,
		FOREIGN KEY (batch_no) REFERENCES import_batches(batch_no)
	);

	CREATE INDEX IF NOT EXISTS idx_orders_status ON inspection_orders(status);
	CREATE INDEX IF NOT EXISTS idx_orders_handler ON inspection_orders(current_handler);
	CREATE INDEX IF NOT EXISTS idx_orders_station ON inspection_orders(station);
	CREATE INDEX IF NOT EXISTS idx_records_order ON inspection_records(order_id);
	CREATE INDEX IF NOT EXISTS idx_loss_order ON loss_records(order_id);
	CREATE INDEX IF NOT EXISTS idx_supplement_order ON supplement_confirms(order_id);
	CREATE INDEX IF NOT EXISTS idx_processing_order ON processing_records(order_id);
	`

	_, err := DB.Exec(schema)
	return err
}
