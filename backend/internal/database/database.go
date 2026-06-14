package database

import (
	"instrument-maintenance/internal/models"
	"os"
	"path/filepath"

	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

var DB *gorm.DB

func InitDB(dbPath string) error {
	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return err
	}

	db, err := gorm.Open(sqlite.Open(dbPath), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Info),
	})
	if err != nil {
		return err
	}

	DB = db

	err = DB.AutoMigrate(
		&models.User{},
		&models.Instrument{},
		&models.MaintenanceOrder{},
		&models.Attachment{},
		&models.ProcessingRecord{},
		&models.AuditLog{},
		&models.BatchImport{},
		&models.ImportItem{},
	)
	if err != nil {
		return err
	}

	return nil
}

func GetDB() *gorm.DB {
	return DB
}
