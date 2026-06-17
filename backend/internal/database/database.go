package database

import (
	"database/sql"
	"log"

	_ "github.com/mattn/go-sqlite3"
)

var DB *sql.DB

func Init() {
	var err error
	DB, err = sql.Open("sqlite3", "./nursing_home.db")
	if err != nil {
		log.Fatal(err)
	}

	err = DB.Ping()
	if err != nil {
		log.Fatal(err)
	}

	log.Println("Database connection established")
}

func CreateTables() {
	createUsersTable := `
	CREATE TABLE IF NOT EXISTS users (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		username TEXT UNIQUE NOT NULL,
		password TEXT NOT NULL,
		name TEXT NOT NULL,
		role TEXT NOT NULL,
		department TEXT NOT NULL,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);`

	createApplicationsTable := `
	CREATE TABLE IF NOT EXISTS visit_applications (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		application_no TEXT UNIQUE NOT NULL,
		elder_name TEXT NOT NULL,
		elder_room_no TEXT NOT NULL,
		visitor_name TEXT NOT NULL,
		visitor_relation TEXT NOT NULL,
		visitor_phone TEXT NOT NULL,
		visit_date TEXT NOT NULL,
		visit_time_slot TEXT NOT NULL,
		status TEXT NOT NULL DEFAULT 'draft',
		application_type TEXT NOT NULL DEFAULT 'normal',
		business_line TEXT NOT NULL DEFAULT 'registration',
		evidence TEXT,
		exception_reason TEXT,
		correction_note TEXT,
		handled_completed INTEGER NOT NULL DEFAULT 0,
		handled_at TEXT,
		created_by INTEGER NOT NULL,
		created_by_name TEXT NOT NULL,
		handler_id INTEGER,
		handler_name TEXT,
		reviewer_id INTEGER,
		reviewer_name TEXT,
		due_date TEXT,
		warning_level TEXT DEFAULT 'low',
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (created_by) REFERENCES users(id)
	);`

	createOperationLogsTable := `
	CREATE TABLE IF NOT EXISTS operation_logs (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		application_id INTEGER NOT NULL,
		operator_id INTEGER NOT NULL,
		operator_name TEXT NOT NULL,
		operator_role TEXT NOT NULL,
		action TEXT NOT NULL,
		old_status TEXT NOT NULL,
		new_status TEXT NOT NULL,
		remark TEXT,
		business_line TEXT NOT NULL,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (application_id) REFERENCES visit_applications(id),
		FOREIGN KEY (operator_id) REFERENCES users(id)
	);`

	_, err := DB.Exec(createUsersTable)
	if err != nil {
		log.Fatal(err)
	}

	_, err = DB.Exec(createApplicationsTable)
	if err != nil {
		log.Fatal(err)
	}

	_, err = DB.Exec(createOperationLogsTable)
	if err != nil {
		log.Fatal(err)
	}

	log.Println("Tables created successfully")
}

func Close() {
	if DB != nil {
		DB.Close()
		log.Println("Database connection closed")
	}
}
