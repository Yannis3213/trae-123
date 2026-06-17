package database

import (
	"database/sql"
	"os"
	"path/filepath"

	_ "github.com/mattn/go-sqlite3"
)

var DB *sql.DB

func InitDB() error {
	dbPath := "./data/coldchain.db"
	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return err
	}

	var err error
	DB, err = sql.Open("sqlite3", dbPath)
	if err != nil {
		return err
	}

	if err := DB.Ping(); err != nil {
		return err
	}

	if err := createTables(); err != nil {
		return err
	}

	return nil
}

func createTables() error {
	schema := `
	CREATE TABLE IF NOT EXISTS users (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		username TEXT UNIQUE NOT NULL,
		display_name TEXT NOT NULL,
		password TEXT NOT NULL,
		role TEXT NOT NULL
	);

	CREATE TABLE IF NOT EXISTS cold_chain_orders (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		order_no TEXT UNIQUE NOT NULL,
		delivery_date TEXT NOT NULL,
		route_name TEXT,
		driver_name TEXT,
		vehicle_no TEXT,
		departure_temp REAL,
		arrival_temp REAL,
		temperature_ok INTEGER DEFAULT 1,
		station_name TEXT,
		station_leader TEXT,
		sign_status TEXT DEFAULT '正常签收',
		exception_type TEXT DEFAULT '无',
		exception_remark TEXT,
		status TEXT DEFAULT '草稿',
		current_handler TEXT,
		current_role TEXT,
		version INTEGER DEFAULT 1,
		audit_remark TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS batch_imports (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		batch_no TEXT UNIQUE NOT NULL,
		total_count INTEGER DEFAULT 0,
		success_count INTEGER DEFAULT 0,
		fail_count INTEGER DEFAULT 0,
		new_count INTEGER DEFAULT 0,
		override_count INTEGER DEFAULT 0,
		conflict_count INTEGER DEFAULT 0,
		status TEXT DEFAULT '处理中',
		operator TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS import_details (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		batch_id INTEGER REFERENCES batch_imports(id),
		order_no TEXT NOT NULL,
		import_type TEXT,
		status TEXT,
		error_message TEXT,
		retry_count INTEGER DEFAULT 0,
		original_data TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS retry_records (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		import_detail_id INTEGER REFERENCES import_details(id),
		batch_id INTEGER REFERENCES batch_imports(id),
		order_no TEXT,
		result TEXT,
		error_message TEXT,
		import_type TEXT,
		from_status TEXT,
		to_status TEXT,
		operator TEXT,
		operator_role TEXT,
		original_data TEXT,
		audit_log_id INTEGER,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS audit_logs (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		order_no TEXT,
		action TEXT,
		from_status TEXT,
		to_status TEXT,
		operator TEXT,
		operator_role TEXT,
		reason TEXT,
		fail_reason TEXT,
		detail TEXT,
		retry_record_id INTEGER,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);`

	_, err := DB.Exec(schema)
	if err != nil {
		return err
	}

	if err := migrateSchema(); err != nil {
		return err
	}

	return nil
}

func migrateSchema() error {
	type col struct {
		table string
		name  string
		sql   string
	}
	cols := []col{
		{"retry_records", "audit_log_id", "ALTER TABLE retry_records ADD COLUMN audit_log_id INTEGER"},
		{"audit_logs", "retry_record_id", "ALTER TABLE audit_logs ADD COLUMN retry_record_id INTEGER"},
	}
	for _, c := range cols {
		row := DB.QueryRow("PRAGMA table_info(" + c.table + ") WHERE name = ?", c.name)
		var dummy interface{}
		if row.Scan(&dummy, &dummy, &dummy, &dummy, &dummy, &dummy) != nil {
			_, _ = DB.Exec(c.sql)
		}
	}
	return nil
}
