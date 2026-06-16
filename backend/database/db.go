package database

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"

	_ "github.com/mattn/go-sqlite3"
	"golang.org/x/crypto/bcrypt"
)

var DB *sql.DB

func InitDB() error {
	dataDir := filepath.Join(".", "data")
	if err := os.MkdirAll(dataDir, 0755); err != nil {
		return fmt.Errorf("failed to create data directory: %w", err)
	}

	dbPath := filepath.Join(dataDir, "appointment.db")
	var err error
	DB, err = sql.Open("sqlite3", dbPath)
	if err != nil {
		return fmt.Errorf("failed to open database: %w", err)
	}

	if err = DB.Ping(); err != nil {
		return fmt.Errorf("failed to ping database: %w", err)
	}

	if err = createTables(); err != nil {
		return fmt.Errorf("failed to create tables: %w", err)
	}

	if err = seedUsers(); err != nil {
		return fmt.Errorf("failed to seed users: %w", err)
	}

	return nil
}

func createTables() error {
	_, err := DB.Exec(`
		CREATE TABLE IF NOT EXISTS users (
			id TEXT PRIMARY KEY,
			username TEXT UNIQUE NOT NULL,
			password TEXT NOT NULL,
			role TEXT NOT NULL,
			display_name TEXT NOT NULL
		);
	`)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		CREATE TABLE IF NOT EXISTS appointment_forms (
			id TEXT PRIMARY KEY,
			ticket_number TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'pending_sign',
			priority TEXT NOT NULL DEFAULT 'medium',
			responsible_person TEXT NOT NULL,
			current_handler TEXT NOT NULL,
			current_handler_role TEXT NOT NULL,
			window_number TEXT NOT NULL,
			deadline DATETIME NOT NULL,
			exception_tags TEXT DEFAULT '[]',
			attachments TEXT DEFAULT '[]',
			processing_result TEXT DEFAULT '',
			return_reason TEXT DEFAULT '',
			audit_remarks TEXT DEFAULT '',
			missing_evidence_reason TEXT DEFAULT '',
			version INTEGER NOT NULL DEFAULT 1,
			created_by TEXT NOT NULL,
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL
		);
	`)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		CREATE TABLE IF NOT EXISTS audit_trails (
			id TEXT PRIMARY KEY,
			form_id TEXT NOT NULL,
			action TEXT NOT NULL,
			from_status TEXT DEFAULT '',
			to_status TEXT DEFAULT '',
			operator TEXT NOT NULL,
			operator_role TEXT NOT NULL,
			remarks TEXT DEFAULT '',
			created_at DATETIME NOT NULL,
			FOREIGN KEY (form_id) REFERENCES appointment_forms(id)
		);
	`)
	return err
}

func seedUsers() error {
	var count int
	err := DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	users := []struct {
		id, username, password, role, displayName string
	}{
		{"user-clerk01", "clerk01", "clerk123", "window_clerk", "窗口受理员"},
		{"user-officer01", "officer01", "officer123", "approval_officer", "审批科员"},
		{"user-manager01", "manager01", "manager123", "hall_manager", "大厅负责人"},
	}

	for _, u := range users {
		hashedPassword, err := bcrypt.GenerateFromPassword([]byte(u.password), bcrypt.DefaultCost)
		if err != nil {
			return err
		}
		_, err = DB.Exec(
			"INSERT INTO users (id, username, password, role, display_name) VALUES (?, ?, ?, ?, ?)",
			u.id, u.username, string(hashedPassword), u.role, u.displayName,
		)
		if err != nil {
			return err
		}
	}

	return nil
}
