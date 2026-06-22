package database

import (
	"fmt"
	"log"
	"os"
	"path/filepath"

	"freight-backend/config"
	"freight-backend/models"

	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

var DB *gorm.DB

func Init(cfg *config.Config) error {
	dbDir := filepath.Dir(cfg.DBPath)
	if err := os.MkdirAll(dbDir, 0755); err != nil {
		return fmt.Errorf("create db directory failed: %w", err)
	}

	db, err := gorm.Open(sqlite.Open(cfg.DBPath), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Info),
	})
	if err != nil {
		return fmt.Errorf("open database failed: %w", err)
	}

	DB = db

	if err := autoMigrate(); err != nil {
		return fmt.Errorf("auto migrate failed: %w", err)
	}

	if err := seedInitialData(); err != nil {
		return fmt.Errorf("seed data failed: %w", err)
	}

	log.Println("[Database] Initialized successfully at:", cfg.DBPath)
	return nil
}

func autoMigrate() error {
	return DB.AutoMigrate(
		&models.User{},
		&models.ShippingOrder{},
		&models.AuditLog{},
		&models.BatchResult{},
		&models.BatchDetail{},
	)
}
