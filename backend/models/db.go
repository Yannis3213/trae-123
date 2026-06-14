package models

import (
	"database/sql"
)

func InitDB(db *sql.DB) error {
	createTablesSQL := `
	CREATE TABLE IF NOT EXISTS users (
		id TEXT PRIMARY KEY,
		username TEXT UNIQUE NOT NULL,
		password TEXT NOT NULL,
		name TEXT NOT NULL,
		role TEXT NOT NULL,
		station TEXT,
		phone TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS billing_changes (
		id TEXT PRIMARY KEY,
		order_no TEXT UNIQUE NOT NULL,
		station_name TEXT NOT NULL,
		charger_no TEXT NOT NULL,
		change_type TEXT NOT NULL,
		old_rate REAL NOT NULL,
		new_rate REAL NOT NULL,
		effective_date TEXT NOT NULL,
		reason TEXT NOT NULL,
		status TEXT NOT NULL,
		current_handler TEXT NOT NULL,
		current_handler_role TEXT NOT NULL,
		created_by TEXT NOT NULL,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		verify_deadline DATETIME NOT NULL,
		review_deadline DATETIME NOT NULL,
		version INTEGER DEFAULT 1,
		is_expired INTEGER DEFAULT 0,
		is_overdue INTEGER DEFAULT 0,
		expiration_warning TEXT,
		exception_reason TEXT,
		exception_code TEXT,
		remarks TEXT
	);

	CREATE TABLE IF NOT EXISTS attachments (
		id TEXT PRIMARY KEY,
		billing_change_id TEXT NOT NULL,
		file_name TEXT NOT NULL,
		file_type TEXT NOT NULL,
		file_size INTEGER NOT NULL,
		evidence_type TEXT NOT NULL,
		uploaded_by TEXT NOT NULL,
		uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		description TEXT,
		FOREIGN KEY (billing_change_id) REFERENCES billing_changes(id) ON DELETE CASCADE
	);

	CREATE TABLE IF NOT EXISTS processing_records (
		id TEXT PRIMARY KEY,
		billing_change_id TEXT NOT NULL,
		action TEXT NOT NULL,
		from_status TEXT NOT NULL,
		to_status TEXT NOT NULL,
		operator TEXT NOT NULL,
		operator_role TEXT NOT NULL,
		processed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		comments TEXT,
		version INTEGER NOT NULL,
		processing_time_seconds INTEGER DEFAULT 0,
		FOREIGN KEY (billing_change_id) REFERENCES billing_changes(id) ON DELETE CASCADE
	);

	CREATE TABLE IF NOT EXISTS audit_trails (
		id TEXT PRIMARY KEY,
		billing_change_id TEXT NOT NULL,
		action TEXT NOT NULL,
		status TEXT NOT NULL,
		operator TEXT NOT NULL,
		operator_role TEXT NOT NULL,
		operated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		remarks TEXT,
		ip_address TEXT,
		FOREIGN KEY (billing_change_id) REFERENCES billing_changes(id) ON DELETE CASCADE
	);

	CREATE TABLE IF NOT EXISTS exception_reasons (
		id TEXT PRIMARY KEY,
		billing_change_id TEXT NOT NULL,
		exception_type TEXT NOT NULL,
		exception_code TEXT NOT NULL,
		description TEXT NOT NULL,
		status TEXT NOT NULL,
		reported_by TEXT NOT NULL,
		reported_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		resolution TEXT,
		resolved_at DATETIME,
		is_resolved INTEGER DEFAULT 0,
		FOREIGN KEY (billing_change_id) REFERENCES billing_changes(id) ON DELETE CASCADE
	);

	CREATE INDEX IF NOT EXISTS idx_billing_changes_status ON billing_changes(status);
	CREATE INDEX IF NOT EXISTS idx_billing_changes_handler ON billing_changes(current_handler);
	CREATE INDEX IF NOT EXISTS idx_billing_changes_handler_role ON billing_changes(current_handler_role);
	CREATE INDEX IF NOT EXISTS idx_billing_changes_created_at ON billing_changes(created_at);
	CREATE INDEX IF NOT EXISTS idx_audit_trails_billing_id ON audit_trails(billing_change_id);
	CREATE INDEX IF NOT EXISTS idx_exception_reasons_billing_id ON exception_reasons(billing_change_id);
	`

	_, err := db.Exec(createTablesSQL)
	if err != nil {
		return err
	}

	migrateSQL := `
		UPDATE billing_changes 
		SET status = 'to_review', 
		    current_handler_role = 'operation_manager',
		    version = version + 1,
		    updated_at = CURRENT_TIMESTAMP
		WHERE status = 'verified';
	`
	_, _ = db.Exec(migrateSQL)

	return nil
}
