package database

import (
	"database/sql"
	"log"
	"os"

	_ "github.com/mattn/go-sqlite3"
)

var DB *sql.DB

func InitDB() {
	dbPath := "./data/k12_service_order.db"
	os.MkdirAll("./data", 0755)

	var err error
	DB, err = sql.Open("sqlite3", dbPath+"?_foreign_keys=on")
	if err != nil {
		log.Fatal(err)
	}

	err = DB.Ping()
	if err != nil {
		log.Fatal(err)
	}

	createTables()
	log.Println("Database initialized successfully")
}

func createTables() {
	statements := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			username TEXT UNIQUE NOT NULL,
			password TEXT NOT NULL,
			role TEXT NOT NULL,
			name TEXT NOT NULL,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS students (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			name TEXT NOT NULL,
			student_no TEXT UNIQUE NOT NULL,
			grade TEXT,
			phone TEXT,
			parent_name TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS course_schedules (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			course_name TEXT NOT NULL,
			student_id INTEGER NOT NULL,
			teacher TEXT,
			class_time TEXT,
			classroom TEXT,
			status TEXT DEFAULT '正常',
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (student_id) REFERENCES students(id)
		)`,
		`CREATE TABLE IF NOT EXISTS after_class_feedbacks (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			schedule_id INTEGER NOT NULL,
			student_id INTEGER NOT NULL,
			content TEXT,
			verify_status TEXT DEFAULT '待核验',
			verified_by INTEGER,
			verified_at DATETIME,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (schedule_id) REFERENCES course_schedules(id),
			FOREIGN KEY (student_id) REFERENCES students(id)
		)`,
		`CREATE TABLE IF NOT EXISTS service_orders (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_no TEXT UNIQUE NOT NULL,
			student_id INTEGER NOT NULL,
			type TEXT NOT NULL,
			description TEXT,
			status TEXT NOT NULL DEFAULT '待确认',
			current_stage TEXT NOT NULL DEFAULT '登记',
			created_by INTEGER NOT NULL,
			assigned_to INTEGER,
			principal_reviewed INTEGER DEFAULT 0,
			evidence TEXT,
			exception_reason TEXT,
			is_overdue INTEGER DEFAULT 0,
			is_missing_materials INTEGER DEFAULT 0,
			is_returned INTEGER DEFAULT 0,
			return_reason TEXT,
			version INTEGER DEFAULT 1,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (student_id) REFERENCES students(id),
			FOREIGN KEY (created_by) REFERENCES users(id)
		)`,
		`CREATE TABLE IF NOT EXISTS service_order_histories (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_id INTEGER NOT NULL,
			action TEXT NOT NULL,
			operator_id INTEGER NOT NULL,
			operator_role TEXT NOT NULL,
			status_before TEXT,
			status_after TEXT,
			stage_before TEXT,
			stage_after TEXT,
			evidence TEXT,
			remark TEXT,
			exception_reason TEXT,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (order_id) REFERENCES service_orders(id)
		)`,
		`CREATE INDEX IF NOT EXISTS idx_service_orders_student_id ON service_orders(student_id)`,
		`CREATE INDEX IF NOT EXISTS idx_service_orders_status ON service_orders(status)`,
		`CREATE INDEX IF NOT EXISTS idx_service_order_histories_order_id ON service_order_histories(order_id)`,
		`CREATE INDEX IF NOT EXISTS idx_after_class_feedbacks_student_id ON after_class_feedbacks(student_id)`,
	}

	for _, stmt := range statements {
		_, err := DB.Exec(stmt)
		if err != nil {
			log.Printf("Error creating table: %v", err)
		}
	}
}
