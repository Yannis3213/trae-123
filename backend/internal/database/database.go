package database

import (
	"database/sql"
	"log"

	_ "github.com/mattn/go-sqlite3"
)

var DB *sql.DB

func Init(dbPath string) {
	var err error
	DB, err = sql.Open("sqlite3", dbPath)
	if err != nil {
		log.Fatalf("Failed to open database: %v", err)
	}

	err = DB.Ping()
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}

	createTables()
}

func createTables() {
	sqlStmt := `
	CREATE TABLE IF NOT EXISTS users (
		id TEXT PRIMARY KEY,
		username TEXT UNIQUE NOT NULL,
		password TEXT NOT NULL,
		name TEXT NOT NULL,
		role TEXT NOT NULL
	);

	CREATE TABLE IF NOT EXISTS media_plans (
		id TEXT PRIMARY KEY,
		title TEXT NOT NULL,
		client_name TEXT NOT NULL,
		description TEXT,
		status TEXT NOT NULL,
		outcome TEXT,
		total_budget REAL,
		deadline DATETIME,
		created_by TEXT NOT NULL,
		assignee TEXT,
		reviewer TEXT,
		is_overdue INTEGER DEFAULT 0,
		need_correction INTEGER DEFAULT 0,
		last_correction TEXT,
		reject_source TEXT DEFAULT '',
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		closed_at DATETIME
	);

	CREATE TABLE IF NOT EXISTS media_schedules (
		id TEXT PRIMARY KEY,
		media_plan_id TEXT NOT NULL,
		platform TEXT NOT NULL,
		start_date DATETIME,
		end_date DATETIME,
		ad_slots INTEGER DEFAULT 0,
		summary TEXT
	);

	CREATE TABLE IF NOT EXISTS budget_checks (
		id TEXT PRIMARY KEY,
		media_plan_id TEXT NOT NULL,
		planned_budget REAL DEFAULT 0,
		actual_budget REAL DEFAULT 0,
		variance REAL DEFAULT 0,
		summary TEXT
	);

	CREATE TABLE IF NOT EXISTS effect_reviews (
		id TEXT PRIMARY KEY,
		media_plan_id TEXT NOT NULL,
		impressions INTEGER DEFAULT 0,
		click_rate REAL DEFAULT 0,
		conversion_rate REAL DEFAULT 0,
		summary TEXT
	);

	CREATE TABLE IF NOT EXISTS attachments (
		id TEXT PRIMARY KEY,
		media_plan_id TEXT NOT NULL,
		file_name TEXT NOT NULL,
		file_type TEXT,
		file_size INTEGER DEFAULT 0,
		uploaded_by TEXT NOT NULL,
		uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS processing_tracks (
		id TEXT PRIMARY KEY,
		media_plan_id TEXT NOT NULL,
		operator_id TEXT NOT NULL,
		operator_name TEXT NOT NULL,
		action TEXT NOT NULL,
		remark TEXT,
		from_status TEXT,
		to_status TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS correction_records (
		id TEXT PRIMARY KEY,
		media_plan_id TEXT NOT NULL,
		operator_id TEXT NOT NULL,
		operator_name TEXT NOT NULL,
		reason TEXT NOT NULL,
		content TEXT,
		reject_source TEXT DEFAULT '',
		is_final INTEGER DEFAULT 0,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE INDEX IF NOT EXISTS idx_media_plans_status ON media_plans(status);
	CREATE INDEX IF NOT EXISTS idx_media_plans_created_by ON media_plans(created_by);
	CREATE INDEX IF NOT EXISTS idx_media_plans_assignee ON media_plans(assignee);
	CREATE INDEX IF NOT EXISTS idx_media_plans_reviewer ON media_plans(reviewer);
	`

	_, err := DB.Exec(sqlStmt)
	if err != nil {
		log.Fatalf("Failed to create tables: %v", err)
	}
}
