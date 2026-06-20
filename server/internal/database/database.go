package database

import (
	"fmt"
	"log"
	"os"
	"path/filepath"
	"time"

	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

var DB *gorm.DB

func InitDB() error {
	dataDir := "./data"
	if err := os.MkdirAll(dataDir, 0755); err != nil {
		return fmt.Errorf("failed to create data directory: %w", err)
	}

	dbPath := filepath.Join(dataDir, "followup.db")
	db, err := gorm.Open(sqlite.Open(dbPath), &gorm.Config{})
	if err != nil {
		return fmt.Errorf("failed to connect database: %w", err)
	}

	DB = db

	err = DB.AutoMigrate(
		&User{},
		&FollowUpRecord{},
		&Appointment{},
		&Triage{},
		&FollowUpEvidence{},
		&Appeal{},
		&AuditLog{},
	)
	if err != nil {
		return fmt.Errorf("failed to migrate database: %w", err)
	}

	log.Println("Database initialized successfully")
	return nil
}

func SeedDemoData() error {
	var count int64
	DB.Model(&User{}).Count(&count)
	if count > 0 {
		log.Println("Demo data already exists, skipping...")
		return nil
	}

	users := []User{
		{
			ID:       "user-guide-001",
			Username: "guide1",
			Password: "123456",
			Name:     "李导诊",
			Role:     RoleGuide,
		},
		{
			ID:       "user-doctor-001",
			Username: "doctor1",
			Password: "123456",
			Name:     "王医生",
			Role:     RoleDoctor,
		},
		{
			ID:       "user-director-001",
			Password: "123456",
			Username: "director1",
			Name:     "张主任",
			Role:     RoleDirector,
		},
	}

	for _, u := range users {
		u.CreatedAt = time.Now()
		u.UpdatedAt = time.Now()
		if err := DB.Create(&u).Error; err != nil {
			return err
		}
	}

	now := time.Now()

	records := []FollowUpRecord{
		{
			ID:                "rec-001",
			PatientName:        "张三",
			PatientIDCard:      "110101199001011234",
			PatientPhone:     "13800138001",
			VisitDate:         now.AddDate(0, 0, -3),
			Department:       "内科",
			DoctorName:       "王医生",
			Diagnosis:        "高血压2级",
			Prescription:     "硝苯地平缓释片 10mg bid",
			Status:           StatusPending,
			CurrentHandler:   "user-doctor-001",
			CurrentHandlerName: "王医生",
			Version:          1,
			CreatedBy:        "user-guide-001",
			CreatedByName:    "李导诊",
			ExpectedFollowUpDate: now.AddDate(0, 0, 7),
			FollowUpContent:  "监测血压，定期复诊",
			EvidenceMissing: false,
		},
		{
			ID:                "rec-002",
			PatientName:        "李四",
			PatientIDCard:      "110101198505055678",
			PatientPhone:     "13800138002",
			VisitDate:         now.AddDate(0, 0, -5),
			Department:       "内科",
			DoctorName:       "王医生",
			Diagnosis:        "2型糖尿病",
			Prescription:     "二甲双胍 0.5g tid",
			Status:           StatusAccepted,
			CurrentHandler:   "user-doctor-001",
			CurrentHandlerName: "王医生",
			Version:          2,
			CreatedBy:        "user-guide-001",
			CreatedByName:    "李导诊",
			ExpectedFollowUpDate: now.AddDate(0, 0, 5),
			FollowUpContent:  "控制饮食，监测血糖",
			EvidenceMissing: false,
		},
		{
			ID:                "rec-003",
			PatientName:        "王五",
			PatientIDCard:      "110101197808089012",
			PatientPhone:     "13800138003",
			VisitDate:         now.AddDate(0, 0, -10),
			Department:       "内科",
			DoctorName:       "王医生",
			Diagnosis:        "冠心病",
			Prescription:     "阿司匹林 100mg qd",
			Status:           StatusCompleted,
			CurrentHandler:   "user-director-001",
			CurrentHandlerName: "张主任",
			Version:          3,
			CreatedBy:        "user-guide-001",
			CreatedByName:    "李导诊",
			ExpectedFollowUpDate: now.AddDate(0, 0, -2),
			ActualFollowUpDate: &now,
			FollowUpContent:  "定期复查心电图",
			FollowUpResult:   "患者病情稳定，血压控制良好",
			EvidenceMissing: false,
		},
		{
			ID:                "rec-004",
			PatientName:        "赵六",
			PatientIDCard:      "110101199202023456",
			PatientPhone:     "13800138004",
			VisitDate:         now.AddDate(0, 0, -15),
			Department:       "内科",
			DoctorName:       "王医生",
			Diagnosis:        "慢性支气管炎",
			Prescription:     "布地奈德福莫特罗粉吸入剂",
			Status:           StatusEvidenceMissing,
			CurrentHandler:   "user-guide-001",
			CurrentHandlerName: "李导诊",
			Version:          1,
			CreatedBy:        "user-guide-001",
			CreatedByName:    "李导诊",
			ExpectedFollowUpDate: now.AddDate(0, 0, -1),
			FollowUpContent:  "戒烟，避免感冒",
			EvidenceMissing: true,
			EvidenceReason:  "缺少通话录音证据，缺少复诊化验单",
		},
		{
			ID:                "rec-005",
			PatientName:        "钱七",
			PatientIDCard:      "110101196503037890",
			PatientPhone:     "13800138005",
			VisitDate:         now.AddDate(0, 0, -20),
			Department:       "内科",
			DoctorName:       "王医生",
			Diagnosis:        "脑梗塞后遗症",
			Prescription:     "阿托伐他汀 20mg qn",
			Status:           StatusOverdue,
			CurrentHandler:   "user-doctor-001",
			CurrentHandlerName: "王医生",
			Version:          1,
			CreatedBy:        "user-guide-001",
			CreatedByName:    "李导诊",
			ExpectedFollowUpDate: now.AddDate(0, 0, -5),
			FollowUpContent:  "康复训练，定期复查",
			EvidenceMissing: false,
			IsOverdue:       true,
		},
		{
			ID:                "rec-006",
			PatientName:        "孙八",
			PatientIDCard:      "110101198804042345",
			PatientPhone:     "13800138006",
			VisitDate:         now.AddDate(0, 0, -7),
			Department:       "内科",
			DoctorName:       "王医生",
			Diagnosis:        "胃溃疡",
			Prescription:     "奥美拉唑 20mg bid",
			Status:           StatusReturned,
			CurrentHandler:   "user-guide-001",
			CurrentHandlerName: "李导诊",
			Version:          2,
			CreatedBy:        "user-guide-001",
			CreatedByName:    "李导诊",
			ExpectedFollowUpDate: now.AddDate(0, 0, 3),
			FollowUpContent:  "清淡饮食，规律服药",
			EvidenceMissing: false,
			RejectReason:    "随访记录不完整，请补充患者服药依从性信息",
		},
	}

	for _, r := range records {
		r.CreatedAt = now
		r.UpdatedAt = now
		if err := DB.Create(&r).Error; err != nil {
			return err
		}
	}

	appointments := []Appointment{
		{
			ID:              "app-001",
			FollowUpID:       "rec-001",
			PatientName:     "张三",
			PatientPhone:    "13800138001",
			AppointmentDate: now.AddDate(0, 0, 7),
			Department:      "内科",
			Status:          "confirmed",
			Remark:          "复诊预约",
		},
		{
			ID:              "app-004",
			FollowUpID:       "rec-004",
			PatientName:     "赵六",
			PatientPhone:    "13800138004",
			AppointmentDate: now.AddDate(0, 0, 3),
			Department:      "呼吸内科",
			Status:          "pending",
			Remark:          "复查肺功能",
		},
	}

	for _, a := range appointments {
		a.CreatedAt = now
		if err := DB.Create(&a).Error; err != nil {
			return err
		}
	}

	triages := []Triage{
		{
			ID:          "tri-001",
			FollowUpID:   "rec-001",
			PatientName: "张三",
			TriageTime:  now.AddDate(0, 0, -3),
			DoctorName:  "王医生",
			Department:  "内科",
			VitalSigns: "BP: 145/95mmHg, P: 78次/分",
			Symptoms:    "头晕，头痛",
			Remark:      "高血压复诊",
		},
		{
			ID:          "tri-004",
			FollowUpID:   "rec-004",
			PatientName: "赵六",
			TriageTime:  now.AddDate(0, 0, -15),
			DoctorName:  "王医生",
			Department:  "呼吸内科",
			VitalSigns: "T: 36.8, P: 85次/分, R: 20次/分",
			Symptoms:    "咳嗽，咳痰",
			Remark:      "慢性支气管炎急性发作",
		},
	}

	for _, t := range triages {
		t.CreatedAt = now
		if err := DB.Create(&t).Error; err != nil {
			return err
		}
	}

	evidences := []FollowUpEvidence{
		{
			ID:             "evi-001",
			FollowUpID:     "rec-003",
			EvidenceType:   "call_recording",
			EvidenceURL:    "/evidence/call_003.mp3",
			Description:  "电话随访录音，患者自述血压控制良好",
			UploadedBy:    "user-doctor-001",
			UploadedByName: "王医生",
		},
		{
			ID:             "evi-002",
			FollowUpID:     "rec-003",
			EvidenceType:   "laboratory_report",
			EvidenceURL:    "/evidence/lab_003.pdf",
			Description:  "血脂化验报告，血脂指标正常",
			UploadedBy:    "user-doctor-001",
			UploadedByName: "王医生",
		},
	}

	for _, e := range evidences {
		e.CreatedAt = now
		if err := DB.Create(&e).Error; err != nil {
			return err
		}
	}

	appeals := []Appeal{
		{
			ID:                "app-001",
			FollowUpID:       "rec-006",
			PatientName:       "孙八",
			AppealReason:      "患者对退回理由有异议，认为记录已完整",
			Status:              AppealStatusSubmitted,
			Submitter:         "user-guide-001",
			SubmitterName:     "李导诊",
		},
		{
			ID:                "app-002",
			FollowUpID:       "rec-004",
			PatientName:       "赵六",
			AppealReason:      "缺料申诉，化验结果尚未出具",
			Status:              AppealStatusRejected,
			Submitter:         "user-guide-001",
			SubmitterName:     "李导诊",
			Handler:           "user-director-001",
			HandlerName:       "张主任",
			RejectReason:      "请提供化验申请单或与检验科沟通记录",
			ResubmitCount:     1,
		},
	}

	for _, a := range appeals {
		a.CreatedAt = now
		a.UpdatedAt = now
		if err := DB.Create(&a).Error; err != nil {
			return err
		}
	}

	auditLogs := []AuditLog{
		{
			ID:           "audit-001",
			FollowUpID:  "rec-001",
			Action:       "create",
			NewStatus:    StatusPending,
			Operator:     "user-guide-001",
			OperatorName: "李导诊",
			Remark:       "创建随访记录",
		},
		{
			ID:           "audit-002",
			FollowUpID:  "rec-002",
			Action:       "accept",
			OldStatus:    StatusPending,
			NewStatus:    StatusAccepted,
			Operator:     "user-doctor-001",
			OperatorName: "王医生",
			Remark:       "医生接单处理",
		},
		{
			ID:           "audit-003",
			FollowUpID:  "rec-003",
			Action:       "complete",
			OldStatus:    StatusAccepted,
			NewStatus:    StatusCompleted,
			Operator:     "user-director-001",
			OperatorName: "张主任",
			Remark:       "主任验收通过",
		},
	}

	for _, a := range auditLogs {
		a.CreatedAt = now
		if err := DB.Create(&a).Error; err != nil {
			return err
		}
	}

	log.Println("Demo data seeded successfully")
	return nil
}
