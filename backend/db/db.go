package db

import (
	"database/sql"
	"fmt"
	"log"

	_ "github.com/mattn/go-sqlite3"
)

var DB *sql.DB

func InitDB(dbPath string) error {
	var err error
	DB, err = sql.Open("sqlite3", dbPath)
	if err != nil {
		return fmt.Errorf("failed to open database: %w", err)
	}
	if err = DB.Ping(); err != nil {
		return fmt.Errorf("failed to ping database: %w", err)
	}
	DB.SetMaxOpenConns(1)
	if err = migrate(); err != nil {
		return fmt.Errorf("failed to run migrations: %w", err)
	}
	log.Println("Database initialized successfully")
	return nil
}

func migrate() error {
	migrations := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			username TEXT UNIQUE NOT NULL,
			password_hash TEXT NOT NULL,
			role TEXT NOT NULL,
			display_name TEXT NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS applications (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			applicant_name TEXT NOT NULL,
			applicant_phone TEXT NOT NULL,
			address TEXT NOT NULL,
			gas_type TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'pending_dispatch',
			current_handler_id INTEGER REFERENCES users(id),
			version INTEGER DEFAULT 1,
			deadline DATETIME,
			created_at DATETIME,
			updated_at DATETIME
		)`,
		`CREATE TABLE IF NOT EXISTS attachments (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			application_id INTEGER NOT NULL REFERENCES applications(id),
			evidence_type TEXT NOT NULL,
			file_name TEXT NOT NULL,
			description TEXT DEFAULT '',
			uploaded_at DATETIME
		)`,
		`CREATE TABLE IF NOT EXISTS processing_records (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			application_id INTEGER NOT NULL REFERENCES applications(id),
			handler_id INTEGER NOT NULL REFERENCES users(id),
			action TEXT NOT NULL,
			result TEXT NOT NULL,
			notes TEXT DEFAULT '',
			version INTEGER NOT NULL,
			created_at DATETIME
		)`,
		`CREATE TABLE IF NOT EXISTS audit_notes (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			application_id INTEGER NOT NULL REFERENCES applications(id),
			operator_id INTEGER NOT NULL REFERENCES users(id),
			content TEXT NOT NULL,
			created_at DATETIME
		)`,
		`CREATE TABLE IF NOT EXISTS exception_logs (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			application_id INTEGER NOT NULL REFERENCES applications(id),
			type TEXT NOT NULL,
			reason TEXT NOT NULL,
			operator_id INTEGER NOT NULL REFERENCES users(id),
			created_at DATETIME
		)`,
	}
	for _, m := range migrations {
		if _, err := DB.Exec(m); err != nil {
			return fmt.Errorf("migration failed: %w", err)
		}
	}
	return nil
}

func CloseDB() {
	if DB != nil {
		DB.Close()
	}
}
