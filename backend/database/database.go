package database

import (
	"log"
	"os"
	"time"

	"sports-registration/models"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

var DB *gorm.DB

func Init(dbPath string) error {
	var err error
	DB, err = gorm.Open(sqlite.Open(dbPath), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Info),
	})
	if err != nil {
		return err
	}

	err = DB.AutoMigrate(
		&models.User{},
		&models.Registration{},
		&models.AuditLog{},
		&models.CorrectionRecord{},
	)
	if err != nil {
		return err
	}

	seedData()
	return nil
}

func seedData() {
	var userCount int64
	DB.Model(&models.User{}).Count(&userCount)
	if userCount > 0 {
		return
	}

	users := []models.User{
		{
			Username: "clerk",
			Password: hashPassword("123456"),
			Name:     "张登记",
			Role:     models.RoleRegistrationClerk,
		},
		{
			Username: "supervisor",
			Password: hashPassword("123456"),
			Name:     "李主管",
			Role:     models.RoleAuditSupervisor,
		},
		{
			Username: "reviewer",
			Password: hashPassword("123456"),
			Name:     "王复核",
			Role:     models.RoleVenueReviewer,
		},
	}

	for _, user := range users {
		DB.Create(&user)
	}

	var regCount int64 = 0
	DB.Model(&models.Registration{}).Count(&regCount)
	if regCount > 0 {
		return
	}

	demoRegistrations := []models.Registration{}

	now := time.Now()
	dueSoon := now.AddDate(0, 0, 2)
	dueLater := now.AddDate(0, 0, 7)
	overdue := now.AddDate(0, 0, -2)

	demoRegistrations = append(demoRegistrations, models.Registration{
		RegistrationNo:     "BM202406001",
		EventName:          "春季篮球联赛",
		TeamName:           "飞鹰队",
		ContactPerson:      "陈教练",
		ContactPhone:       "13800138001",
		Venue:              "主体育馆",
		Status:             models.StatusPendingDispatch,
		CurrentLine:        models.LineRegistration,
		TeamAuditPassed:    false,
		SchedulePublished:  false,
		HasCorrection:      false,
		DueDate:            &dueSoon,
		CreatedByName:      "张登记",
		CurrentHandlerName: "",
	})

	demoRegistrations = append(demoRegistrations, models.Registration{
		RegistrationNo:     "BM202406002",
		EventName:          "夏季游泳锦标赛",
		TeamName:           "鲨鱼队",
		ContactPerson:      "刘经理",
		ContactPhone:       "13800138002",
		Venue:              "游泳馆",
		Status:             models.StatusProcessing,
		CurrentLine:        models.LineVerification,
		TeamAuditPassed:    true,
		SchedulePublished:  false,
		HasCorrection:      true,
		CorrectionReason:   "队伍审核资料不齐，缺少队员身份证复印件",
		DueDate:            &dueLater,
		CreatedByName:      "张登记",
		CurrentHandlerName: "李主管",
	})

	demoRegistrations = append(demoRegistrations, models.Registration{
		RegistrationNo:     "BM202406003",
		EventName:          "秋季乒乓球赛",
		TeamName:           "闪电队",
		ContactPerson:      "赵老师",
		ContactPhone:       "13800138003",
		Venue:              "乒乓球馆",
		Status:             models.StatusClosed,
		CurrentLine:        models.LineArchiving,
		TeamAuditPassed:    true,
		SchedulePublished:  true,
		HasCorrection:      false,
		DueDate:            &overdue,
		CreatedByName:      "张登记",
		CurrentHandlerName: "王复核",
		ClosedAt:           &overdue,
	})

	for _, reg := range demoRegistrations {
		DB.Create(&reg)
	}

	log.Println("Seed data created successfully")
}

func hashPassword(password string) string {
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		log.Printf("Failed to hash password: %v", err)
		return password
	}
	return string(hash)
}

func GetDB() *gorm.DB {
	return DB
}

func InitTest() {
	os.Remove("test.db")
	Init("test.db")
}
