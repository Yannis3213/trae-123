package database

import (
	"database/sql"
	"log"
	"os"
	"path/filepath"

	_ "github.com/mattn/go-sqlite3"
	"water-workorder/internal/config"
)

var DB *sql.DB

func Init() {
	dbDir := filepath.Dir(config.AppConfig.DBPath)
	if err := os.MkdirAll(dbDir, 0755); err != nil {
		log.Fatalf("Failed to create db directory: %v", err)
	}

	var err error
	DB, err = sql.Open("sqlite3", config.AppConfig.DBPath+"?_foreign_keys=1&_journal_mode=WAL")
	if err != nil {
		log.Fatalf("Failed to open database: %v", err)
	}

	if err = DB.Ping(); err != nil {
		log.Fatalf("Failed to ping database: %v", err)
	}

	createTables()
	seedData()
}

func createTables() {
	schema := `
	CREATE TABLE IF NOT EXISTS users (
		id TEXT PRIMARY KEY,
		username TEXT UNIQUE NOT NULL,
		password_hash TEXT NOT NULL,
		role TEXT NOT NULL CHECK(role IN ('window_staff', 'meter_supervisor', 'business_manager')),
		name TEXT NOT NULL,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS import_batches (
		id TEXT PRIMARY KEY,
		batch_no TEXT UNIQUE NOT NULL,
		source TEXT NOT NULL,
		total_count INTEGER NOT NULL DEFAULT 0,
		success_count INTEGER NOT NULL DEFAULT 0,
		fail_count INTEGER NOT NULL DEFAULT 0,
		imported_by TEXT NOT NULL,
		imported_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		remarks TEXT,
		FOREIGN KEY(imported_by) REFERENCES users(id)
	);

	CREATE TABLE IF NOT EXISTS offline_ledgers (
		id TEXT PRIMARY KEY,
		batch_id TEXT NOT NULL,
		ledger_no TEXT NOT NULL,
		source_system TEXT NOT NULL,
		original_data TEXT NOT NULL,
		import_diff TEXT,
		work_order_id TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY(batch_id) REFERENCES import_batches(id),
		FOREIGN KEY(work_order_id) REFERENCES work_orders(id)
	);

	CREATE TABLE IF NOT EXISTS work_orders (
		id TEXT PRIMARY KEY,
		order_no TEXT UNIQUE NOT NULL,
		status TEXT NOT NULL DEFAULT 'pending_review' CHECK(status IN ('pending_review', 'review_passed', 'synced', 'returned', 'rejected')),
		version INTEGER NOT NULL DEFAULT 1,
		is_overdue INTEGER NOT NULL DEFAULT 0,
		is_timeout INTEGER NOT NULL DEFAULT 0,
		due_date DATETIME,
		customer_name TEXT,
		customer_phone TEXT,
		customer_address TEXT,
		report_source TEXT,
		report_time DATETIME,
		report_content TEXT,
		report_evidence JSON,
		leak_type TEXT,
		leak_location TEXT,
		report_by TEXT,
		report_verified INTEGER DEFAULT 0,
		dispatch_time DATETIME,
		dispatch_person TEXT,
		repair_team TEXT,
		repair_content TEXT,
		material_used TEXT,
		repair_evidence JSON,
		cost_amount REAL DEFAULT 0,
		dispatch_verified INTEGER DEFAULT 0,
		visit_time DATETIME,
		visit_person TEXT,
		visit_result TEXT,
		customer_satisfaction INTEGER,
		visit_evidence JSON,
		visit_verified INTEGER DEFAULT 0,
		current_handler TEXT,
		batch_id TEXT,
		ledger_id TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY(report_by) REFERENCES users(id),
		FOREIGN KEY(dispatch_person) REFERENCES users(id),
		FOREIGN KEY(visit_person) REFERENCES users(id),
		FOREIGN KEY(current_handler) REFERENCES users(id),
		FOREIGN KEY(batch_id) REFERENCES import_batches(id),
		FOREIGN KEY(ledger_id) REFERENCES offline_ledgers(id)
	);

	CREATE TABLE IF NOT EXISTS attachments (
		id TEXT PRIMARY KEY,
		work_order_id TEXT NOT NULL,
		module TEXT NOT NULL CHECK(module IN ('report', 'dispatch', 'visit')),
		file_name TEXT NOT NULL,
		file_path TEXT NOT NULL,
		file_type TEXT,
		file_size INTEGER,
		uploaded_by TEXT NOT NULL,
		uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY(work_order_id) REFERENCES work_orders(id),
		FOREIGN KEY(uploaded_by) REFERENCES users(id)
	);

	CREATE TABLE IF NOT EXISTS processing_records (
		id TEXT PRIMARY KEY,
		work_order_id TEXT NOT NULL,
		action TEXT NOT NULL,
		module TEXT CHECK(module IN ('report', 'dispatch', 'visit')),
		from_status TEXT,
		to_status TEXT,
		operator TEXT NOT NULL,
		operator_role TEXT NOT NULL,
		evidence_check JSON,
		remarks TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY(work_order_id) REFERENCES work_orders(id),
		FOREIGN KEY(operator) REFERENCES users(id)
	);

	CREATE TABLE IF NOT EXISTS audit_notes (
		id TEXT PRIMARY KEY,
		work_order_id TEXT,
		batch_id TEXT,
		note TEXT NOT NULL,
		operator TEXT NOT NULL,
		operator_role TEXT NOT NULL,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY(work_order_id) REFERENCES work_orders(id),
		FOREIGN KEY(batch_id) REFERENCES import_batches(id),
		FOREIGN KEY(operator) REFERENCES users(id)
	);

	CREATE TABLE IF NOT EXISTS exception_reasons (
		id TEXT PRIMARY KEY,
		work_order_id TEXT,
		batch_id TEXT,
		exception_type TEXT NOT NULL,
		exception_code TEXT NOT NULL,
		reason TEXT NOT NULL,
		module TEXT CHECK(module IN ('report', 'dispatch', 'visit', 'import', 'batch', 'status')),
		handler TEXT,
		handler_role TEXT,
		is_resolved INTEGER DEFAULT 0,
		resolved_at DATETIME,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY(work_order_id) REFERENCES work_orders(id),
		FOREIGN KEY(batch_id) REFERENCES import_batches(id),
		FOREIGN KEY(handler) REFERENCES users(id)
	);

	CREATE TABLE IF NOT EXISTS import_failed_items (
		id TEXT PRIMARY KEY,
		batch_id TEXT NOT NULL,
		ledger_no TEXT NOT NULL,
		order_no TEXT,
		source_system TEXT,
		original_data TEXT,
		error_code TEXT NOT NULL,
		reason TEXT NOT NULL,
		retry_status TEXT NOT NULL DEFAULT 'pending' CHECK(retry_status IN ('pending', 'retrying', 'succeeded', 'failed')),
		retry_count INTEGER NOT NULL DEFAULT 0,
		last_retry_at DATETIME,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY(batch_id) REFERENCES import_batches(id)
	);

	CREATE INDEX IF NOT EXISTS idx_work_orders_status ON work_orders(status);
	CREATE INDEX IF NOT EXISTS idx_work_orders_current_handler ON work_orders(current_handler);
	CREATE INDEX IF NOT EXISTS idx_work_orders_batch ON work_orders(batch_id);
	CREATE INDEX IF NOT EXISTS idx_processing_records_order ON processing_records(work_order_id);
	CREATE INDEX IF NOT EXISTS idx_attachments_order ON attachments(work_order_id);
	CREATE INDEX IF NOT EXISTS idx_exception_reasons_order ON exception_reasons(work_order_id);
	CREATE INDEX IF NOT EXISTS idx_exception_reasons_batch ON exception_reasons(batch_id);
	CREATE INDEX IF NOT EXISTS idx_audit_notes_order ON audit_notes(work_order_id);
	CREATE INDEX IF NOT EXISTS idx_audit_notes_batch ON audit_notes(batch_id);
	CREATE INDEX IF NOT EXISTS idx_failed_items_batch ON import_failed_items(batch_id);
	CREATE INDEX IF NOT EXISTS idx_failed_items_retry ON import_failed_items(retry_status);
	CREATE INDEX IF NOT EXISTS idx_failed_items_error ON import_failed_items(error_code);
	`

	_, err := DB.Exec(schema)
	if err != nil {
		log.Fatalf("Failed to create schema: %v", err)
	}
}
