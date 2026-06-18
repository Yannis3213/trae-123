package database

import (
	"fmt"
	"log"
	"os"
	"time"

	"driver-review-system/models"

	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

var DB *gorm.DB

func Connect() {
	os.MkdirAll("./data", 0755)
	db, err := gorm.Open(sqlite.Open("./data/driver_review.db"), &gorm.Config{})
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}
	DB = db

	err = DB.AutoMigrate(
		&models.User{},
		&models.DriverReview{},
		&models.Correction{},
		&models.Evidence{},
		&models.StatusHistory{},
	)
	if err != nil {
		log.Fatalf("Failed to migrate database: %v", err)
	}

	Seed()
}

func Seed() {
	var userCount int64
	DB.Model(&models.User{}).Count(&userCount)
	if userCount > 0 {
		return
	}

	users := []models.User{
		{Username: "kefu", Password: "123456", Name: "客服专员-张三", Role: models.RoleCustomerService},
		{Username: "diaodu", Password: "123456", Name: "调度主管-李四", Role: models.RoleDispatcher},
		{Username: "yunying", Password: "123456", Name: "运营经理-王五", Role: models.RoleOperations},
	}
	for _, u := range users {
		DB.Create(&u)
	}

	now := time.Now()
	reviews := []models.DriverReview{
		{
			ReviewNo:       fmt.Sprintf("DR%s", now.Format("20060102")+"001"),
			DriverID:       "DRV001",
			DriverName:     "正常司机-刘建国",
			Phone:          "13800138001",
			IDCardNo:       "110101198001011234",
			VehiclePlate:   "京A12345",
			Status:         models.StatusSynced,
			Exception:      models.ExceptionNone,
			LicenseStatus:  "已通过",
			DispatchLimit:  "无限制",
			CurrentHandler: "运营经理-王五",
			SubmittedAt:    &now,
			VerifiedAt:     &now,
			ArchivedAt:     &now,
			DueDate:        now.AddDate(0, 0, 15),
			CreatedBy:      "客服专员-张三",
		},
		{
			ReviewNo:        fmt.Sprintf("DR%s", now.Format("20060102")+"002"),
			DriverID:        "DRV002",
			DriverName:      "缺材料司机-陈志强",
			Phone:           "13800138002",
			IDCardNo:        "110101198202022345",
			VehiclePlate:    "京B23456",
			Status:          models.StatusPending,
			Exception:       models.ExceptionMissingDocs,
			LicenseStatus:   "未核验",
			DispatchLimit:   "未核验",
			CurrentHandler:  "调度主管-李四",
			SubmittedAt:     &now,
			DueDate:         now.AddDate(0, 0, 3),
			ExceptionReason: "缺少道路运输证复印件",
			CreatedBy:       "客服专员-张三",
		},
		{
			ReviewNo:        fmt.Sprintf("DR%s", now.Format("20060102")+"003"),
			DriverID:        "DRV003",
			DriverName:      "逾期司机-王大勇",
			Phone:           "13800138003",
			IDCardNo:        "110101197503033456",
			VehiclePlate:    "京C34567",
			Status:          models.StatusPending,
			Exception:       models.ExceptionOverdue,
			LicenseStatus:   "待补证",
			DispatchLimit:   "已限制派车",
			CurrentHandler:  "调度主管-李四",
			SubmittedAt:     &now,
			DueDate:         now.AddDate(0, 0, -5),
			IsOverdue:       true,
			ExceptionReason: "驾驶证已过期5天，影响派车",
			CreatedBy:       "客服专员-张三",
		},
		{
			ReviewNo:        fmt.Sprintf("DR%s", now.Format("20060102")+"004"),
			DriverID:        "DRV004",
			DriverName:      "退回补正司机-赵晓峰",
			Phone:           "13800138004",
			IDCardNo:        "110101198804044567",
			VehiclePlate:    "京D45678",
			Status:          models.StatusPending,
			Exception:       models.ExceptionReturned,
			LicenseStatus:   "核验退回",
			DispatchLimit:   "临时限制",
			CurrentHandler:  "客服专员-张三",
			SubmittedAt:     &now,
			DueDate:         now.AddDate(0, 0, 7),
			ExceptionReason: "从业资格证照片模糊，请重新上传清晰版本",
			CreatedBy:       "客服专员-张三",
		},
		{
			ReviewNo:        fmt.Sprintf("DR%s", now.Format("20060102")+"005"),
			DriverID:        "DRV005",
			DriverName:      "状态冲突司机-孙明辉",
			Phone:           "13800138005",
			IDCardNo:        "110101199005055678",
			VehiclePlate:    "京E56789",
			Status:          models.StatusPending,
			Exception:       models.ExceptionConflict,
			LicenseStatus:   "状态异常",
			DispatchLimit:   "待确认",
			CurrentHandler:  "调度主管-李四",
			SubmittedAt:     &now,
			DueDate:         now.AddDate(0, 0, 2),
			IsNearDue:       true,
			ExceptionReason: "系统中驾驶证状态与交通部平台数据不一致，需人工核实",
			CreatedBy:       "客服专员-张三",
		},
		{
			ReviewNo:       fmt.Sprintf("DR%s", now.Format("20060102")+"006"),
			DriverID:       "DRV006",
			DriverName:     "临期司机-周海涛",
			Phone:          "13800138006",
			IDCardNo:       "110101198506066789",
			VehiclePlate:   "京F67890",
			Status:         models.StatusPending,
			Exception:      models.ExceptionNone,
			LicenseStatus:  "临期提醒",
			DispatchLimit:  "未核验",
			CurrentHandler: "调度主管-李四",
			SubmittedAt:    &now,
			DueDate:        now.AddDate(0, 0, 2),
			IsNearDue:      true,
			CreatedBy:      "客服专员-张三",
		},
		{
			ReviewNo:       fmt.Sprintf("DR%s", now.Format("20060102")+"007"),
			DriverID:       "DRV007",
			DriverName:     "审核通过司机-吴建华",
			Phone:          "13800138007",
			IDCardNo:       "110101197807077890",
			VehiclePlate:   "京G78901",
			Status:         models.StatusApproved,
			Exception:      models.ExceptionNone,
			LicenseStatus:  "已通过",
			DispatchLimit:  "无限制",
			CurrentHandler: "运营经理-王五",
			SubmittedAt:    &now,
			VerifiedAt:     &now,
			DueDate:        now.AddDate(0, 0, 10),
			CreatedBy:      "客服专员-张三",
		},
	}
	for i := range reviews {
		DB.Create(&reviews[i])
	}

	corrections := []models.Correction{
		{
			ReviewID:    4,
			Content:     "从业资格证照片模糊，需要重新上传清晰的扫描件",
			CorrectedBy: "调度主管-李四",
			IsResolved:  false,
			Remark:      "退回客服专员补正",
		},
		{
			ReviewID:    2,
			Content:     "补充道路运输证复印件",
			CorrectedBy: "调度主管-李四",
			IsResolved:  false,
		},
	}
	for _, c := range corrections {
		DB.Create(&c)
	}

	evidences := []models.Evidence{
		{
			ReviewID:     1,
			EvidenceType: "驾驶证",
			FileName:     "driver_license_001.jpg",
			UploadedBy:   "客服专员-张三",
		},
		{
			ReviewID:     1,
			EvidenceType: "道路运输证",
			FileName:     "road_transport_001.jpg",
			UploadedBy:   "客服专员-张三",
		},
		{
			ReviewID:     1,
			EvidenceType: "从业资格证",
			FileName:     "qualification_001.jpg",
			UploadedBy:   "客服专员-张三",
		},
	}
	for _, e := range evidences {
		DB.Create(&e)
	}

	statusHistories := []models.StatusHistory{
		{
			ReviewID:   1,
			FromStatus: "",
			ToStatus:   models.StatusPending,
			Operator:   "客服专员-张三",
			Remark:     "提交审核单",
		},
		{
			ReviewID:   1,
			FromStatus: models.StatusPending,
			ToStatus:   models.StatusApproved,
			Operator:   "调度主管-李四",
			Remark:     "核验通过",
		},
		{
			ReviewID:   1,
			FromStatus: models.StatusApproved,
			ToStatus:   models.StatusSynced,
			Operator:   "运营经理-王五",
			Remark:     "已同步至派车系统",
		},
		{
			ReviewID:   4,
			FromStatus: "",
			ToStatus:   models.StatusPending,
			Operator:   "客服专员-张三",
			Remark:     "提交审核单",
		},
		{
			ReviewID:   4,
			FromStatus: models.StatusPending,
			ToStatus:   models.StatusPending,
			Operator:   "调度主管-李四",
			Remark:     "退回补正：从业资格证照片模糊",
		},
	}
	for _, sh := range statusHistories {
		DB.Create(&sh)
	}

	log.Println("Database seeded successfully")
}
