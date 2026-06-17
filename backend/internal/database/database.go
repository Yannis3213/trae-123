package database

import (
	"database/sql"
	"log"
	"os"
	"path/filepath"

	_ "github.com/mattn/go-sqlite3"
)

var DB *sql.DB

func InitDB(dbPath string) error {
	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return err
	}

	var err error
	DB, err = sql.Open("sqlite3", dbPath)
	if err != nil {
		return err
	}

	if err = DB.Ping(); err != nil {
		return err
	}

	if err = createTables(); err != nil {
		return err
	}

	log.Println("Database initialized successfully")
	return nil
}

func createTables() error {
	createUsersTable := `
	CREATE TABLE IF NOT EXISTS users (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		username TEXT NOT NULL UNIQUE,
		password TEXT NOT NULL,
		role TEXT NOT NULL,
		name TEXT NOT NULL,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);`

	createEnrollmentFormsTable := `
	CREATE TABLE IF NOT EXISTS enrollment_forms (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		form_no TEXT NOT NULL UNIQUE,
		student_name TEXT NOT NULL,
		student_phone TEXT NOT NULL,
		course_name TEXT NOT NULL,
		course_date TEXT NOT NULL,
		status TEXT NOT NULL DEFAULT 'draft',
		current_handler TEXT,
		version INTEGER NOT NULL DEFAULT 1,
		created_by TEXT NOT NULL,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		expire_date TEXT,
		is_overdue INTEGER NOT NULL DEFAULT 0,
		sign_in_status TEXT NOT NULL DEFAULT 'not_started',
		certificate_status TEXT NOT NULL DEFAULT 'not_issued',
		remark TEXT,
		evidence TEXT,
		abnormal_reason TEXT
	);`

	createAuditLogsTable := `
	CREATE TABLE IF NOT EXISTS audit_logs (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		form_id INTEGER NOT NULL,
		operator_id INTEGER NOT NULL,
		operator_name TEXT NOT NULL,
		action TEXT NOT NULL,
		old_status TEXT,
		new_status TEXT,
		remark TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (form_id) REFERENCES enrollment_forms(id)
	);`

	createFormVersionsTable := `
	CREATE TABLE IF NOT EXISTS form_versions (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		form_id INTEGER NOT NULL,
		version INTEGER NOT NULL,
		snapshot_json TEXT NOT NULL,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		created_by TEXT NOT NULL,
		FOREIGN KEY (form_id) REFERENCES enrollment_forms(id)
	);`

	statements := []string{
		createUsersTable,
		createEnrollmentFormsTable,
		createAuditLogsTable,
		createFormVersionsTable,
	}

	for _, stmt := range statements {
		_, err := DB.Exec(stmt)
		if err != nil {
			return err
		}
	}

	return nil
}

func CloseDB() {
	if DB != nil {
		DB.Close()
	}
}
