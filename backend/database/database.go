package database

import (
	"database/sql"
	"log"

	_ "modernc.org/sqlite"

	"first-inspection-system/config"
)

var DB *sql.DB

func InitDB() error {
	var err error
	DB, err = sql.Open("sqlite", config.DBPath+"?_foreign_keys=on")
	if err != nil {
		return err
	}
	DB.SetMaxOpenConns(1)
	if err = createTables(); err != nil {
		return err
	}
	log.Println("Database initialized successfully")
	return nil
}

func createTables() error {
	schema := `
	CREATE TABLE IF NOT EXISTS users (
		id TEXT PRIMARY KEY,
		username TEXT UNIQUE NOT NULL,
		password TEXT NOT NULL,
		real_name TEXT NOT NULL,
		role TEXT NOT NULL,
		create_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS first_inspections (
		id TEXT PRIMARY KEY,
		inspection_no TEXT UNIQUE NOT NULL,
		material_code TEXT NOT NULL,
		material_name TEXT NOT NULL,
		spec TEXT,
		batch_no TEXT NOT NULL,
		quantity INTEGER DEFAULT 0,
		production_line TEXT,
		work_order_no TEXT,
		status TEXT NOT NULL DEFAULT 'pending_verify',
		current_handler_id TEXT,
		current_handler TEXT,
		initiator_id TEXT NOT NULL,
		initiator_name TEXT NOT NULL,
		initiate_time DATETIME DEFAULT CURRENT_TIMESTAMP,
		deadline DATETIME NOT NULL,
		warning_level TEXT DEFAULT 'normal',
		version INTEGER DEFAULT 1,
		inspection_result TEXT,
		defect_description TEXT,
		is_archived INTEGER DEFAULT 0,
		archived_at DATETIME,
		create_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		update_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY(initiator_id) REFERENCES users(id)
	);

	CREATE TABLE IF NOT EXISTS attachments (
		id TEXT PRIMARY KEY,
		inspection_id TEXT NOT NULL,
		file_name TEXT NOT NULL,
		file_type TEXT,
		file_size INTEGER DEFAULT 0,
		file_url TEXT,
		uploaded_by TEXT NOT NULL,
		uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		evidence_type TEXT,
		FOREIGN KEY(inspection_id) REFERENCES first_inspections(id) ON DELETE CASCADE
	);

	CREATE TABLE IF NOT EXISTS exception_reasons (
		id TEXT PRIMARY KEY,
		inspection_id TEXT NOT NULL,
		reason_code TEXT NOT NULL,
		reason_desc TEXT NOT NULL,
		category TEXT,
		reported_by TEXT NOT NULL,
		reported_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		resolved INTEGER DEFAULT 0,
		resolved_by TEXT,
		resolved_at DATETIME,
		FOREIGN KEY(inspection_id) REFERENCES first_inspections(id) ON DELETE CASCADE
	);

	CREATE TABLE IF NOT EXISTS audit_remarks (
		id TEXT PRIMARY KEY,
		inspection_id TEXT NOT NULL,
		remark TEXT NOT NULL,
		operator_id TEXT NOT NULL,
		operator_name TEXT NOT NULL,
		create_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY(inspection_id) REFERENCES first_inspections(id) ON DELETE CASCADE
	);

	CREATE TABLE IF NOT EXISTS process_records (
		id TEXT PRIMARY KEY,
		inspection_id TEXT NOT NULL,
		action TEXT NOT NULL,
		from_status TEXT NOT NULL,
		to_status TEXT NOT NULL,
		operator_id TEXT NOT NULL,
		operator_name TEXT NOT NULL,
		operator_role TEXT NOT NULL,
		process_opinion TEXT,
		deadline DATETIME,
		handler_id TEXT,
		handler_name TEXT,
		create_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		exception_flag INTEGER DEFAULT 0,
		exception_desc TEXT,
		FOREIGN KEY(inspection_id) REFERENCES first_inspections(id) ON DELETE CASCADE
	);

	CREATE INDEX IF NOT EXISTS idx_inspections_status ON first_inspections(status);
	CREATE INDEX IF NOT EXISTS idx_inspections_handler ON first_inspections(current_handler_id);
	CREATE INDEX IF NOT EXISTS idx_inspections_initiator ON first_inspections(initiator_id);
	CREATE INDEX IF NOT EXISTS idx_inspections_deadline ON first_inspections(deadline);
	CREATE INDEX IF NOT EXISTS idx_records_inspection ON process_records(inspection_id);
	`
	_, err := DB.Exec(schema)
	return err
}
