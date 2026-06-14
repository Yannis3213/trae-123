package database

import (
	"database/sql"
	"fmt"
	"io/ioutil"
	"log"
	"os"
	"path/filepath"

	_ "github.com/mattn/go-sqlite3"
)

var DB *sql.DB

func InitDB(dbPath string) error {
	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return fmt.Errorf("create db directory failed: %w", err)
	}

	var err error
	DB, err = sql.Open("sqlite3", dbPath+"?_fk=1&_journal_mode=WAL")
	if err != nil {
		return fmt.Errorf("open database failed: %w", err)
	}

	if err = DB.Ping(); err != nil {
		return fmt.Errorf("ping database failed: %w", err)
	}

	schemaPath := filepath.Join(filepath.Dir(dbPath), "schema.sql")
	if err := executeSQLFile(schemaPath); err != nil {
		return fmt.Errorf("execute schema failed: %w", err)
	}

	if !hasData() {
		seedPath := filepath.Join(filepath.Dir(dbPath), "seed.sql")
		if err := executeSQLFile(seedPath); err != nil {
			return fmt.Errorf("execute seed failed: %w", err)
		}
		log.Println("Seed data inserted successfully")
	}

	log.Println("Database initialized successfully")
	return nil
}

func executeSQLFile(filePath string) error {
	content, err := ioutil.ReadFile(filePath)
	if err != nil {
		return fmt.Errorf("read sql file failed: %w", err)
	}

	_, err = DB.Exec(string(content))
	if err != nil {
		return fmt.Errorf("exec sql failed: %w", err)
	}

	return nil
}

func hasData() bool {
	var count int
	err := DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if err != nil {
		return false
	}
	return count > 0
}

func CloseDB() {
	if DB != nil {
		DB.Close()
	}
}
