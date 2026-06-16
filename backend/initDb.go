package main

import (
	"database/sql"
	_ "github.com/mattn/go-sqlite3"
	"log"
	"time"
)

var DB *sql.DB

func InitDB() {
	var err error
	DB, err = sql.Open("sqlite3", "./dental_clinic.db?_journal_mode=WAL&_busy_timeout=5000")
	if err != nil {
		log.Fatal(err)
	}

	DB.SetMaxOpenConns(25)
	DB.SetMaxIdleConns(5)
	DB.SetConnMaxLifetime(5 * time.Minute)

	createTables()
	seedData()
}

func createTables() {
	statements := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			username TEXT UNIQUE NOT NULL,
			password TEXT NOT NULL,
			real_name TEXT NOT NULL,
			role TEXT NOT NULL,
			clinic TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS members (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			member_no TEXT UNIQUE NOT NULL,
			name TEXT NOT NULL,
			phone TEXT,
			gender TEXT,
			age INTEGER,
			clinic TEXT,
			balance REAL DEFAULT 0,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS service_orders (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_no TEXT UNIQUE NOT NULL,
			member_id INTEGER NOT NULL,
			member_no TEXT NOT NULL,
			member_name TEXT NOT NULL,
			clinic TEXT NOT NULL,
			service_type TEXT NOT NULL,
			amount REAL NOT NULL,
			stored_amount REAL DEFAULT 0,
			consumed_amount REAL DEFAULT 0,
			status TEXT NOT NULL DEFAULT 'pending_import',
			previous_status TEXT DEFAULT '',
			status_changed_by TEXT DEFAULT '',
			status_changed_at DATETIME DEFAULT '',
			status_change_reason TEXT DEFAULT '',
			correct_role TEXT DEFAULT '',
			source TEXT,
			import_batch_no TEXT,
			responsible TEXT,
			deadline DATETIME,
			process_opinion TEXT,
			audit_remark TEXT,
			import_note TEXT,
			created_by TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (member_id) REFERENCES members(id)
		)`,
		`CREATE TABLE IF NOT EXISTS process_tracks (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			service_order_id INTEGER NOT NULL,
			action TEXT NOT NULL,
			from_status TEXT,
			to_status TEXT,
			operator TEXT NOT NULL,
			operator_role TEXT,
			remark TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (service_order_id) REFERENCES service_orders(id)
		)`,
		`CREATE TABLE IF NOT EXISTS attachments (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			service_order_id INTEGER NOT NULL,
			file_name TEXT NOT NULL,
			file_path TEXT NOT NULL,
			file_type TEXT,
			file_size INTEGER,
			uploaded_by TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (service_order_id) REFERENCES service_orders(id)
		)`,
		`CREATE TABLE IF NOT EXISTS import_batches (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			batch_no TEXT UNIQUE NOT NULL,
			total_count INTEGER DEFAULT 0,
			success_count INTEGER DEFAULT 0,
			fail_count INTEGER DEFAULT 0,
			imported_by TEXT NOT NULL,
			status TEXT DEFAULT 'processing',
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS import_failures (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			batch_no TEXT NOT NULL,
			row_index INTEGER,
			order_no TEXT,
			member_no TEXT,
			error_reason TEXT NOT NULL,
			raw_data TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS batch_advance_failures (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			service_order_id INTEGER NOT NULL,
			order_no TEXT NOT NULL,
			target_status TEXT NOT NULL,
			operator TEXT NOT NULL,
			operator_role TEXT NOT NULL,
			error_reason TEXT NOT NULL,
			missing_fields TEXT DEFAULT '',
			correct_role TEXT DEFAULT '',
			preserved INTEGER DEFAULT 0,
			previous_status TEXT DEFAULT '',
			audit_remark TEXT DEFAULT '',
			reason_type TEXT DEFAULT 'other',
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (service_order_id) REFERENCES service_orders(id)
		)`,
		`CREATE TABLE IF NOT EXISTS stored_value_records (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			service_order_id INTEGER,
			member_id INTEGER NOT NULL,
			member_no TEXT NOT NULL,
			amount REAL NOT NULL,
			pay_method TEXT,
			operator TEXT,
			evidence_url TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS consumption_records (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			service_order_id INTEGER,
			member_id INTEGER NOT NULL,
			member_no TEXT NOT NULL,
			amount REAL NOT NULL,
			service_content TEXT,
			doctor TEXT,
			operator TEXT,
			evidence_url TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS followup_records (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			service_order_id INTEGER,
			member_id INTEGER NOT NULL,
			member_no TEXT NOT NULL,
			followup_type TEXT,
			content TEXT,
			result TEXT,
			next_followup DATETIME,
			operator TEXT,
			evidence_url TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE INDEX IF NOT EXISTS idx_service_orders_status ON service_orders(status)`,
		`CREATE INDEX IF NOT EXISTS idx_service_orders_clinic ON service_orders(clinic)`,
		`CREATE INDEX IF NOT EXISTS idx_service_orders_member ON service_orders(member_no)`,
		`CREATE INDEX IF NOT EXISTS idx_service_orders_prev_status ON service_orders(previous_status)`,
		`CREATE INDEX IF NOT EXISTS idx_process_tracks_order ON process_tracks(service_order_id)`,
		`CREATE INDEX IF NOT EXISTS idx_import_failures_batch ON import_failures(batch_no)`,
		`CREATE INDEX IF NOT EXISTS idx_batch_advance_failures_order ON batch_advance_failures(service_order_id)`,
		`CREATE INDEX IF NOT EXISTS idx_batch_advance_failures_operator ON batch_advance_failures(operator_role)`,
	}

	for _, stmt := range statements {
		_, err := DB.Exec(stmt)
		if err != nil {
			log.Printf("Failed to execute SQL: %s, error: %v", stmt, err)
		}
	}

	migrateSchema()
}

func migrateSchema() {
	migrations := []string{
		`ALTER TABLE service_orders ADD COLUMN previous_status TEXT DEFAULT ''`,
		`ALTER TABLE service_orders ADD COLUMN status_changed_by TEXT DEFAULT ''`,
		`ALTER TABLE service_orders ADD COLUMN status_changed_at DATETIME DEFAULT ''`,
		`ALTER TABLE service_orders ADD COLUMN status_change_reason TEXT DEFAULT ''`,
		`ALTER TABLE service_orders ADD COLUMN correct_role TEXT DEFAULT ''`,
		`ALTER TABLE batch_advance_failures ADD COLUMN audit_remark TEXT DEFAULT ''`,
		`ALTER TABLE batch_advance_failures ADD COLUMN reason_type TEXT DEFAULT 'other'`,
	}
	for _, m := range migrations {
		_, _ = DB.Exec(m)
	}
}
