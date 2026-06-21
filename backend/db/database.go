package db

import (
	"database/sql"
	"log"

	_ "github.com/mattn/go-sqlite3"
)

var DB *sql.DB

func InitDB() {
	var err error
	DB, err = sql.Open("sqlite3", "./property.db?_journal_mode=WAL&_foreign_keys=on")
	if err != nil {
		log.Fatal(err)
	}

	createTables()
	seedData()
}

func createTables() {
	schema := `
	CREATE TABLE IF NOT EXISTS users (
		id TEXT PRIMARY KEY,
		username TEXT UNIQUE NOT NULL,
		password TEXT NOT NULL,
		name TEXT NOT NULL,
		role TEXT NOT NULL
	);

	CREATE TABLE IF NOT EXISTS work_orders (
		id TEXT PRIMARY KEY,
		order_no TEXT UNIQUE NOT NULL,
		title TEXT NOT NULL,
		description TEXT,
		owner_name TEXT NOT NULL,
		owner_phone TEXT,
		address TEXT,
		repair_type TEXT,
		status TEXT NOT NULL,
		display_status TEXT NOT NULL,
		created_by TEXT NOT NULL,
		created_by_name TEXT NOT NULL,
		created_at DATETIME NOT NULL,
		updated_at DATETIME NOT NULL,
		version INTEGER NOT NULL DEFAULT 1,
		stage TEXT NOT NULL,
		assigned_to TEXT,
		assigned_to_name TEXT,
		exception_reason TEXT,
		FOREIGN KEY (created_by) REFERENCES users(id)
	);

	CREATE TABLE IF NOT EXISTS attachments (
		id TEXT PRIMARY KEY,
		work_order_id TEXT NOT NULL,
		file_name TEXT NOT NULL,
		file_url TEXT,
		file_type TEXT,
		source TEXT NOT NULL,
		uploaded_by TEXT NOT NULL,
		uploaded_at DATETIME NOT NULL,
		FOREIGN KEY (work_order_id) REFERENCES work_orders(id)
	);

	CREATE TABLE IF NOT EXISTS processing_records (
		id TEXT PRIMARY KEY,
		work_order_id TEXT NOT NULL,
		source TEXT NOT NULL,
		stage TEXT NOT NULL,
		content TEXT,
		submitted_by TEXT NOT NULL,
		submitted_by_id TEXT NOT NULL,
		submitted_at DATETIME NOT NULL,
		field_name TEXT,
		old_value TEXT,
		new_value TEXT,
		FOREIGN KEY (work_order_id) REFERENCES work_orders(id)
	);

	CREATE TABLE IF NOT EXISTS audit_logs (
		id TEXT PRIMARY KEY,
		work_order_id TEXT NOT NULL,
		action TEXT NOT NULL,
		previous_status TEXT,
		new_status TEXT,
		operator_id TEXT NOT NULL,
		operator_name TEXT NOT NULL,
		operator_role TEXT NOT NULL,
		remark TEXT,
		failure_reason TEXT,
		exception_reason TEXT,
		created_at DATETIME NOT NULL,
		FOREIGN KEY (work_order_id) REFERENCES work_orders(id)
	);

	CREATE INDEX IF NOT EXISTS idx_wo_status ON work_orders(status);
	CREATE INDEX IF NOT EXISTS idx_wo_display ON work_orders(display_status);
	CREATE INDEX IF NOT EXISTS idx_audit_wo ON audit_logs(work_order_id);
	CREATE INDEX IF NOT EXISTS idx_records_wo ON processing_records(work_order_id);
	`
	_, err := DB.Exec(schema)
	if err != nil {
		log.Fatal("Failed to create tables:", err)
	}
}
