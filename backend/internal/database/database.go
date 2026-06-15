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
	DB, err = sql.Open("sqlite3", dbPath+"?_foreign_keys=on&_journal_mode=WAL")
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
	statements := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			username TEXT UNIQUE NOT NULL,
			password TEXT NOT NULL,
			name TEXT NOT NULL,
			role TEXT NOT NULL,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS official_documents (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			doc_no TEXT UNIQUE NOT NULL,
			title TEXT NOT NULL,
			doc_type TEXT NOT NULL,
			applicant TEXT NOT NULL,
			patent_no TEXT,
			status TEXT NOT NULL DEFAULT 'pending',
			priority TEXT DEFAULT 'normal',
			due_date DATETIME,
			import_batch_id INTEGER,
			import_source TEXT,
			registered_by INTEGER,
			registered_at DATETIME,
			accepted_by INTEGER,
			accepted_at DATETIME,
			verified_by INTEGER,
			verified_at DATETIME,
			exception_reason TEXT,
			is_overdue INTEGER DEFAULT 0,
			correction_count INTEGER DEFAULT 0,
			remark TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS doc_evidences (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			doc_id INTEGER NOT NULL,
			file_name TEXT NOT NULL,
			file_type TEXT,
			file_size INTEGER DEFAULT 0,
			uploaded_by INTEGER,
			uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (doc_id) REFERENCES official_documents(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS import_batches (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			batch_no TEXT UNIQUE NOT NULL,
			file_name TEXT NOT NULL,
			total_count INTEGER DEFAULT 0,
			success_count INTEGER DEFAULT 0,
			fail_count INTEGER DEFAULT 0,
			imported_by INTEGER,
			imported_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			status TEXT DEFAULT 'completed'
		)`,
		`CREATE TABLE IF NOT EXISTS import_records (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			batch_id INTEGER NOT NULL,
			row_number INTEGER,
			doc_no TEXT,
			title TEXT,
			status TEXT,
			fail_reason TEXT,
			is_duplicate INTEGER DEFAULT 0,
			doc_id INTEGER,
			FOREIGN KEY (batch_id) REFERENCES import_batches(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS audit_logs (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			doc_id INTEGER,
			action TEXT NOT NULL,
			old_status TEXT,
			new_status TEXT,
			user_id INTEGER,
			user_name TEXT,
			user_role TEXT,
			remark TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS field_diffs (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			doc_id INTEGER NOT NULL,
			field TEXT NOT NULL,
			field_cn TEXT NOT NULL,
			old_value TEXT,
			new_value TEXT,
			source TEXT DEFAULT 'import_vs_online',
			detected_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (doc_id) REFERENCES official_documents(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS action_receipts (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			receipt_no TEXT UNIQUE NOT NULL,
			doc_id INTEGER NOT NULL,
			action TEXT NOT NULL,
			old_status TEXT NOT NULL,
			new_status TEXT NOT NULL,
			handler_id INTEGER NOT NULL,
			handler_name TEXT NOT NULL,
			handler_role TEXT NOT NULL,
			summary TEXT NOT NULL,
			audit_log_id INTEGER,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (doc_id) REFERENCES official_documents(id) ON DELETE CASCADE,
			FOREIGN KEY (audit_log_id) REFERENCES audit_logs(id) ON DELETE SET NULL
		)`,
		`CREATE INDEX IF NOT EXISTS idx_docs_status ON official_documents(status)`,
		`CREATE INDEX IF NOT EXISTS idx_docs_due_date ON official_documents(due_date)`,
		`CREATE INDEX IF NOT EXISTS idx_audit_doc_id ON audit_logs(doc_id)`,
		`CREATE INDEX IF NOT EXISTS idx_evidence_doc_id ON doc_evidences(doc_id)`,
		`CREATE INDEX IF NOT EXISTS idx_field_diffs_doc_id ON field_diffs(doc_id)`,
		`CREATE INDEX IF NOT EXISTS idx_receipts_doc_id ON action_receipts(doc_id)`,
		`CREATE INDEX IF NOT EXISTS idx_receipts_receipt_no ON action_receipts(receipt_no)`,
	}

	for _, stmt := range statements {
		if _, err := DB.Exec(stmt); err != nil {
			log.Printf("Error executing statement: %v\n%s", err, stmt)
			return err
		}
	}

	return nil
}
