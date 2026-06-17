package db

import (
	"database/sql"
	_ "github.com/mattn/go-sqlite3"
)

func InitDB(dbPath string) (*sql.DB, error) {
	db, err := sql.Open("sqlite3", dbPath+"?_journal_mode=WAL&_busy_timeout=5000")
	if err != nil {
		return nil, err
	}

	if err := createTables(db); err != nil {
		db.Close()
		return nil, err
	}

	return db, nil
}

func createTables(db *sql.DB) error {
	tables := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			username TEXT NOT NULL UNIQUE,
			password TEXT NOT NULL,
			role TEXT NOT NULL CHECK(role IN ('agent','supervisor','manager')),
			display_name TEXT NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS repair_orders (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_no TEXT NOT NULL UNIQUE,
			reporter_name TEXT NOT NULL,
			reporter_phone TEXT NOT NULL,
			reporter_address TEXT NOT NULL,
			report_time DATETIME NOT NULL,
			urgency TEXT NOT NULL DEFAULT 'normal' CHECK(urgency IN ('normal','urgent','emergency')),
			description TEXT DEFAULT '',
			source TEXT NOT NULL CHECK(source IN ('online','import')),
			import_batch_id TEXT DEFAULT '',
			status TEXT NOT NULL DEFAULT '待审核' CHECK(status IN ('待审核','审核通过','已同步')),
			assigned_agent_id INTEGER DEFAULT 0,
			assigned_supervisor_id INTEGER DEFAULT 0,
			confirmed_manager_id INTEGER DEFAULT 0,
			dispatch_time DATETIME DEFAULT '',
			process_time DATETIME DEFAULT '',
			callback_time DATETIME DEFAULT '',
			correction_reason TEXT DEFAULT '',
			exception_reason TEXT DEFAULT '',
			is_overdue INTEGER DEFAULT 0,
			evidence_missing INTEGER DEFAULT 0,
			version INTEGER DEFAULT 1,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS repair_order_history (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_id INTEGER NOT NULL,
			from_status TEXT DEFAULT '',
			to_status TEXT NOT NULL,
			operator_id INTEGER NOT NULL,
			operator_role TEXT NOT NULL,
			action TEXT NOT NULL,
			reason TEXT DEFAULT '',
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (order_id) REFERENCES repair_orders(id)
		)`,
		`CREATE TABLE IF NOT EXISTS import_diffs (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_id INTEGER NOT NULL,
			field_name TEXT NOT NULL,
			online_value TEXT DEFAULT '',
			import_value TEXT DEFAULT '',
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (order_id) REFERENCES repair_orders(id)
		)`,
		`CREATE TABLE IF NOT EXISTS notifications (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			user_id INTEGER NOT NULL,
			order_id INTEGER DEFAULT 0,
			type TEXT NOT NULL,
			message TEXT NOT NULL,
			is_read INTEGER DEFAULT 0,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (user_id) REFERENCES users(id)
		)`,
	}

	for _, table := range tables {
		if _, err := db.Exec(table); err != nil {
			return err
		}
	}

	return nil
}
