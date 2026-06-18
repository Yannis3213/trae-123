package db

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
		return fmt.Errorf("failed to create db directory: %w", err)
	}

	var err error
	DB, err = sql.Open("sqlite3", dbPath+"?_journal_mode=WAL&_busy_timeout=5000")
	if err != nil {
		return fmt.Errorf("failed to open database: %w", err)
	}

	if err := DB.Ping(); err != nil {
		return fmt.Errorf("failed to ping database: %w", err)
	}

	if err := migrate(); err != nil {
		return fmt.Errorf("failed to migrate: %w", err)
	}

	return nil
}

func migrate() error {
	schema := `
	CREATE TABLE IF NOT EXISTS users (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		username TEXT NOT NULL UNIQUE,
		password_hash TEXT NOT NULL,
		display_name TEXT NOT NULL,
		role TEXT NOT NULL
	);

	CREATE TABLE IF NOT EXISTS guide_dispatches (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		group_no TEXT NOT NULL,
		guide_name TEXT NOT NULL,
		guide_phone TEXT DEFAULT '',
		route_name TEXT NOT NULL,
		departure_date TEXT NOT NULL,
		return_date TEXT DEFAULT '',
		tourist_count INTEGER DEFAULT 0,
		status TEXT NOT NULL DEFAULT 'pending_correction',
		expiry_status TEXT NOT NULL DEFAULT 'normal',
		due_date TEXT NOT NULL,
		current_stage TEXT NOT NULL DEFAULT 'dispatch',
		created_by INTEGER NOT NULL,
		created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (created_by) REFERENCES users(id)
	);

	CREATE TABLE IF NOT EXISTS dispatch_infos (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		dispatch_id INTEGER NOT NULL UNIQUE,
		guide_id_card TEXT DEFAULT '',
		guide_license_no TEXT DEFAULT '',
		dispatch_date TEXT DEFAULT '',
		dispatch_remark TEXT DEFAULT '',
		FOREIGN KEY (dispatch_id) REFERENCES guide_dispatches(id) ON DELETE CASCADE
	);

	CREATE TABLE IF NOT EXISTS itinerary_confirmations (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		dispatch_id INTEGER NOT NULL,
		confirmation_date TEXT DEFAULT '',
		confirmed_by TEXT DEFAULT '',
		confirmation_remark TEXT DEFAULT '',
		is_confirmed INTEGER DEFAULT 0,
		FOREIGN KEY (dispatch_id) REFERENCES guide_dispatches(id) ON DELETE CASCADE
	);

	CREATE TABLE IF NOT EXISTS post_evaluations (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		dispatch_id INTEGER NOT NULL,
		evaluation_score INTEGER DEFAULT 0,
		evaluation_content TEXT DEFAULT '',
		evaluator TEXT DEFAULT '',
		evaluation_date TEXT DEFAULT '',
		FOREIGN KEY (dispatch_id) REFERENCES guide_dispatches(id) ON DELETE CASCADE
	);

	CREATE TABLE IF NOT EXISTS attachments (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		dispatch_id INTEGER NOT NULL,
		file_name TEXT NOT NULL,
		file_path TEXT NOT NULL,
		file_size INTEGER DEFAULT 0,
		uploaded_by INTEGER NOT NULL,
		uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (dispatch_id) REFERENCES guide_dispatches(id) ON DELETE CASCADE,
		FOREIGN KEY (uploaded_by) REFERENCES users(id)
	);

	CREATE TABLE IF NOT EXISTS audit_trails (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		dispatch_id INTEGER NOT NULL,
		operator TEXT NOT NULL,
		operator_role TEXT NOT NULL,
		action TEXT NOT NULL,
		detail TEXT DEFAULT '',
		created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (dispatch_id) REFERENCES guide_dispatches(id) ON DELETE CASCADE
	);
	`
	_, err := DB.Exec(schema)
	return err
}
