package database

import (
	"log"
	"os"
	"path/filepath"
	"trae-123/server/config"
	"trae-123/server/pkg/models"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

var DB *gorm.DB

func Init() error {
	dataDir := filepath.Dir(config.DatabasePath)
	if err := os.MkdirAll(dataDir, 0755); err != nil {
		return err
	}

	db, err := gorm.Open(sqlite.Open(config.DatabasePath), &gorm.Config{})
	if err != nil {
		return err
	}

	DB = db

	err = DB.AutoMigrate(
		&models.User{},
		&models.DeviationOrder{},
		&models.DeviationAttachment{},
		&models.ProcessingTrajectory{},
		&models.BatchOperation{},
		&models.BatchResult{},
		&models.DeviationWarning{},
		&models.ElectricityReview{},
		&models.CompensationConfirmation{},
		&models.ExceptionLog{},
	)
	if err != nil {
		return err
	}

	if err := seedData(); err != nil {
		log.Printf("Warning: failed to seed data: %v", err)
	}

	log.Println("Database initialized successfully")
	return nil
}

func seedData() error {
	var count int64
	DB.Model(&models.User{}).Count(&count)
	if count > 0 {
		return nil
	}

	hashedPassword, _ := bcrypt.GenerateFromPassword([]byte("123456"), bcrypt.DefaultCost)

	users := []models.User{
		{Username: "trading", Name: "张交易", Role: config.RoleTradingSpecialist, Password: string(hashedPassword)},
		{Username: "risk", Name: "李风控", Role: config.RoleRiskManager, Password: string(hashedPassword)},
		{Username: "account", Name: "王客户", Role: config.RoleAccountManager, Password: string(hashedPassword)},
	}

	for _, user := range users {
		if err := DB.Create(&user).Error; err != nil {
			return err
		}
	}

	if err := seedDeviationOrders(); err != nil {
		return err
	}

	if err := seedBatchOperations(); err != nil {
		return err
	}

	return nil
}
