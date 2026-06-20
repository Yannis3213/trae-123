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
			Department:       "内分泌科",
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
			Department:       "心内科",
			DoctorName:       "王医生",
			Diagnosis:        "冠心病",
			Prescription:     "阿司匹林 100mg qd",
			Status:           StatusReviewing,
			CurrentHandler:   "user-director-001",
			CurrentHandlerName: "张主任",
			Version:          3,
			CreatedBy:        "user-guide-001",
			CreatedByName:    "李导诊",
			ExpectedFollowUpDate: now.AddDate(0, 0, -2),
			FollowUpContent:  "定期复查心电图",
			FollowUpResult:   "患者病情稳定，血压控制良好，已完成电话随访，证据齐全",
			EvidenceMissing: false,
		},
		{
			ID:                "rec-004",
			PatientName:        "赵六",
			PatientIDCard:      "110101199202023456",
			PatientPhone:     "13800138004",
			VisitDate:         now.AddDate(0, 0, -15),
			Department:       "呼吸内科",
			DoctorName:       "王医生",
			Diagnosis:        "慢性支气管炎",
			Prescription:     "布地奈德福莫特罗粉吸入剂",
			Status:           StatusEvidenceMissing,
			CurrentHandler:   "user-guide-001",
			CurrentHandlerName: "李导诊",
			Version:          2,
			CreatedBy:        "user-guide-001",
			CreatedByName:    "李导诊",
			ExpectedFollowUpDate: now.AddDate(0, 0, -1),
			FollowUpContent:  "戒烟，避免感冒",
			EvidenceMissing: true,
			EvidenceReason:  "缺少通话录音证据，缺少复诊化验单，请尽快补充",
		},
		{
			ID:                "rec-005",
			PatientName:        "钱七",
			PatientIDCard:      "110101196503037890",
			PatientPhone:     "13800138005",
			VisitDate:         now.AddDate(0, 0, -20),
			Department:       "神经内科",
			DoctorName:       "王医生",
			Diagnosis:        "脑梗塞后遗症",
			Prescription:     "阿托伐他汀 20mg qn",
			Status:           StatusOverdue,
			CurrentHandler:   "user-doctor-001",
			CurrentHandlerName: "王医生",
			Version:          2,
			CreatedBy:        "user-guide-001",
			CreatedByName:    "李导诊",
			ExpectedFollowUpDate: now.AddDate(0, 0, -5),
			FollowUpContent:  "康复训练，定期复查",
			EvidenceMissing: false,
			IsOverdue:       true,
			OverdueReason:   "患者钱七康复评估预约逾期5天未到诊，多次电话联系未接听，家属表示患者近期行动不便需择日复诊",
		},
		{
			ID:                "rec-006",
			PatientName:        "孙八",
			PatientIDCard:      "110101198804042345",
			PatientPhone:     "13800138006",
			VisitDate:         now.AddDate(0, 0, -7),
			Department:       "消化内科",
			DoctorName:       "王医生",
			Diagnosis:        "胃溃疡",
			Prescription:     "奥美拉唑 20mg bid",
			Status:           StatusReturned,
			CurrentHandler:   "user-guide-001",
			CurrentHandlerName: "李导诊",
			Version:          3,
			CreatedBy:        "user-guide-001",
			CreatedByName:    "李导诊",
			ExpectedFollowUpDate: now.AddDate(0, 0, 3),
			FollowUpContent:  "清淡饮食，规律服药",
			EvidenceMissing: false,
			RejectReason:    "随访记录不完整，请补充患者服药依从性信息及饮食控制情况",
		},
		{
			ID:                "rec-007",
			PatientName:        "周九",
			PatientIDCard:      "110101195512128888",
			PatientPhone:     "13800138007",
			VisitDate:         now.AddDate(0, 0, -25),
			Department:       "心内科",
			DoctorName:       "王医生",
			Diagnosis:        "心房颤动",
			Prescription:     "华法林 2.5mg qd，监测INR",
			Status:           StatusCompleted,
			CurrentHandler:   "",
			CurrentHandlerName: "",
			Version:          4,
			CreatedBy:        "user-guide-001",
			CreatedByName:    "李导诊",
			ExpectedFollowUpDate: now.AddDate(0, 0, -10),
			ActualFollowUpDate: &now,
			FollowUpContent:  "抗凝治疗，每月复查INR",
			FollowUpResult:   "主任审核：INR控制在2.0-2.5之间，房颤心率稳定70-80次/分，电话随访配合良好，通话录音和3次INR化验报告齐全，同意验收通过",
			EvidenceMissing: false,
		},
		{
			ID:                "rec-008",
			PatientName:        "吴十",
			PatientIDCard:      "110101197404046666",
			PatientPhone:     "13800138008",
			VisitDate:         now.AddDate(0, 0, -12),
			Department:       "内分泌科",
			DoctorName:       "王医生",
			Diagnosis:        "甲状腺功能亢进",
			Prescription:     "甲巯咪唑 10mg tid",
			Status:           StatusAccepted,
			CurrentHandler:   "user-doctor-001",
			CurrentHandlerName: "王医生",
			Version:          5,
			CreatedBy:        "user-guide-001",
			CreatedByName:    "李导诊",
			ExpectedFollowUpDate: now.AddDate(0, 0, 2),
			FollowUpContent:  "低碘饮食，每周复查血常规、每月复查甲功",
			EvidenceMissing: false,
			RejectReason:    "首次退回：未提供肝功能基线结果（已补充，请忽略本条历史原因）",
		},
		{
			ID:                "rec-009",
			PatientName:        "郑十一",
			PatientIDCard:      "110101198706067777",
			PatientPhone:     "13800138009",
			VisitDate:         now.AddDate(0, 0, -18),
			Department:       "呼吸内科",
			DoctorName:       "王医生",
			Diagnosis:        "支气管哮喘",
			Prescription:     "沙美特罗替卡松粉吸入剂 bid",
			Status:           StatusAccepted,
			CurrentHandler:   "user-doctor-001",
			CurrentHandlerName: "王医生",
			Version:          3,
			CreatedBy:        "user-guide-001",
			CreatedByName:    "李导诊",
			ExpectedFollowUpDate: now.AddDate(0, 0, 4),
			FollowUpContent:  "避免过敏原，正确使用吸入剂",
			EvidenceMissing: false,
			EvidenceReason:  "历史缺料：首次提交缺少肺功能报告和峰流速日记（已在v3版本补充完整）",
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
			Remark:          "复诊预约，监测血压变化",
		},
		{
			ID:              "app-002",
			FollowUpID:       "rec-002",
			PatientName:     "李四",
			PatientPhone:    "13800138002",
			AppointmentDate: now.AddDate(0, 0, 5),
			Department:      "内分泌科",
			Status:          "pending",
			Remark:          "血糖复查预约，检查糖化血红蛋白",
		},
		{
			ID:              "app-003",
			FollowUpID:       "rec-003",
			PatientName:     "王五",
			PatientPhone:    "13800138003",
			AppointmentDate: now.AddDate(0, 0, -2),
			Department:      "心内科",
			Status:          "completed",
			Remark:          "心电图和心脏彩超复查",
		},
		{
			ID:              "app-004",
			FollowUpID:       "rec-004",
			PatientName:     "赵六",
			PatientPhone:    "13800138004",
			AppointmentDate: now.AddDate(0, 0, 3),
			Department:      "呼吸内科",
			Status:          "pending",
			Remark:          "复查肺功能，需等待化验结果",
		},
		{
			ID:              "app-005",
			FollowUpID:       "rec-005",
			PatientName:     "钱七",
			PatientPhone:    "13800138005",
			AppointmentDate: now.AddDate(0, 0, -5),
			Department:      "神经内科",
			Status:          "missed",
			Remark:          "康复评估预约，患者逾期未到",
		},
		{
			ID:              "app-006",
			FollowUpID:       "rec-006",
			PatientName:     "孙八",
			PatientPhone:    "13800138006",
			AppointmentDate: now.AddDate(0, 0, 3),
			Department:      "消化内科",
			Status:          "pending",
			Remark:          "胃镜复查预约，需空腹",
		},
		{
			ID:              "app-007",
			FollowUpID:       "rec-007",
			PatientName:     "周九",
			PatientPhone:    "13800138007",
			AppointmentDate: now.AddDate(0, 0, -10),
			Department:      "心内科",
			Status:          "completed",
			Remark:          "房颤抗凝随访，复查INR结果稳定",
		},
		{
			ID:              "app-008",
			FollowUpID:       "rec-008",
			PatientName:     "吴十",
			PatientPhone:    "13800138008",
			AppointmentDate: now.AddDate(0, 0, 2),
			Department:      "内分泌科",
			Status:          "confirmed",
			Remark:          "甲亢复查，预约甲功和血常规化验",
		},
		{
			ID:              "app-009",
			FollowUpID:       "rec-009",
			PatientName:     "郑十一",
			PatientPhone:    "13800138009",
			AppointmentDate: now.AddDate(0, 0, 4),
			Department:      "呼吸内科",
			Status:          "confirmed",
			Remark:          "哮喘随访，预约肺功能检测",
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
			VitalSigns: "BP: 145/95mmHg, P: 78次/分, T: 36.5℃",
			Symptoms:    "头晕，头痛，持续1周",
			Remark:      "高血压复诊，血压控制一般，建议调整用药",
		},
		{
			ID:          "tri-002",
			FollowUpID:   "rec-002",
			PatientName: "李四",
			TriageTime:  now.AddDate(0, 0, -5),
			DoctorName:  "王医生",
			Department:  "内分泌科",
			VitalSigns: "BP: 130/80mmHg, P: 82次/分, 空腹血糖: 8.5mmol/L",
			Symptoms:    "多饮多尿，乏力",
			Remark:      "2型糖尿病，血糖控制不佳，需调整降糖方案",
		},
		{
			ID:          "tri-003",
			FollowUpID:   "rec-003",
			PatientName: "王五",
			TriageTime:  now.AddDate(0, 0, -10),
			DoctorName:  "王医生",
			Department:  "心内科",
			VitalSigns: "BP: 128/78mmHg, P: 70次/分, 心电图: 窦性心律",
			Symptoms:    "偶有胸闷，活动后加重",
			Remark:      "冠心病病情稳定，继续目前治疗方案",
		},
		{
			ID:          "tri-004",
			FollowUpID:   "rec-004",
			PatientName: "赵六",
			TriageTime:  now.AddDate(0, 0, -15),
			DoctorName:  "王医生",
			Department:  "呼吸内科",
			VitalSigns: "T: 36.8℃, P: 85次/分, R: 20次/分, SpO2: 96%",
			Symptoms:    "咳嗽，咳痰，活动后气促",
			Remark:      "慢性支气管炎急性发作，需抗感染和平喘治疗",
		},
		{
			ID:          "tri-005",
			FollowUpID:   "rec-005",
			PatientName: "钱七",
			TriageTime:  now.AddDate(0, 0, -20),
			DoctorName:  "王医生",
			Department:  "神经内科",
			VitalSigns: "BP: 150/90mmHg, P: 76次/分, 神志清楚",
			Symptoms:    "右侧肢体活动不利，言语欠清",
			Remark:      "脑梗塞后遗症，需加强康复训练和二级预防",
		},
		{
			ID:          "tri-006",
			FollowUpID:   "rec-006",
			PatientName: "孙八",
			TriageTime:  now.AddDate(0, 0, -7),
			DoctorName:  "王医生",
			Department:  "消化内科",
			VitalSigns: "BP: 120/75mmHg, P: 72次/分, T: 36.7℃",
			Symptoms:    "上腹部疼痛，反酸，嗳气",
			Remark:      "胃溃疡活动期，需抑酸保护胃黏膜治疗",
		},
		{
			ID:          "tri-007",
			FollowUpID:   "rec-007",
			PatientName: "周九",
			TriageTime:  now.AddDate(0, 0, -25),
			DoctorName:  "王医生",
			Department:  "心内科",
			VitalSigns: "BP: 118/72mmHg, P: 74次/分, 心律绝对不齐, ECG:房颤",
			Symptoms:    "心悸，胸闷，活动后气短",
			Remark:      "心房颤动，华法林抗凝达标，需每月复查INR维持2.0-3.0",
		},
		{
			ID:          "tri-008",
			FollowUpID:   "rec-008",
			PatientName: "吴十",
			TriageTime:  now.AddDate(0, 0, -12),
			DoctorName:  "王医生",
			Department:  "内分泌科",
			VitalSigns: "BP: 130/80mmHg, P: 96次/分, T: 36.9℃, 体重下降3kg/月",
			Symptoms:    "怕热多汗，手抖，心慌，易怒",
			Remark:      "甲亢治疗中，首次复查肝功能正常，白细胞计数正常，继续甲巯咪唑",
		},
		{
			ID:          "tri-009",
			FollowUpID:   "rec-009",
			PatientName: "郑十一",
			TriageTime:  now.AddDate(0, 0, -18),
			DoctorName:  "王医生",
			Department:  "呼吸内科",
			VitalSigns: "BP: 125/80mmHg, P: 88次/分, R: 22次/分, SpO2: 95%",
			Symptoms:    "反复喘息，夜间憋醒，接触尘螨后加重",
			Remark:      "支气管哮喘，吸入剂使用方法纠正，PEF变异率>20%需加强治疗",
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
			FollowUpID:     "rec-001",
			EvidenceType:   "visit_record",
			EvidenceURL:    "/evidence/visit_001.pdf",
			Description:  "门诊就诊记录，血压145/95mmHg",
			UploadedBy:    "user-guide-001",
			UploadedByName: "李导诊",
		},
		{
			ID:             "evi-002",
			FollowUpID:     "rec-002",
			EvidenceType:   "laboratory_report",
			EvidenceURL:    "/evidence/lab_002.pdf",
			Description:  "血糖化验报告，空腹血糖8.5mmol/L",
			UploadedBy:    "user-guide-001",
			UploadedByName: "李导诊",
		},
		{
			ID:             "evi-003",
			FollowUpID:     "rec-003",
			EvidenceType:   "call_recording",
			EvidenceURL:    "/evidence/call_003.mp3",
			Description:  "电话随访录音，患者自述血压控制良好，胸闷发作减少",
			UploadedBy:    "user-doctor-001",
			UploadedByName: "王医生",
		},
		{
			ID:             "evi-004",
			FollowUpID:     "rec-003",
			EvidenceType:   "laboratory_report",
			EvidenceURL:    "/evidence/lab_003.pdf",
			Description:  "血脂化验报告，总胆固醇4.2mmol/L，LDL 2.1mmol/L，HDL 1.2mmol/L",
			UploadedBy:    "user-doctor-001",
			UploadedByName: "王医生",
		},
		{
			ID:             "evi-005",
			FollowUpID:     "rec-003",
			EvidenceType:   "image_report",
			EvidenceURL:    "/evidence/ecg_003.pdf",
			Description:  "心电图报告，窦性心律，ST段无明显压低",
			UploadedBy:    "user-doctor-001",
			UploadedByName: "王医生",
		},
		{
			ID:             "evi-006",
			FollowUpID:     "rec-005",
			EvidenceType:   "visit_record",
			EvidenceURL:    "/evidence/visit_005.pdf",
			Description:  "神经内科门诊记录，康复评估结果",
			UploadedBy:    "user-guide-001",
			UploadedByName: "李导诊",
		},
		{
			ID:             "evi-007",
			FollowUpID:     "rec-006",
			EvidenceType:   "laboratory_report",
			EvidenceURL:    "/evidence/lab_006.pdf",
			Description:  "幽门螺杆菌检测报告，阳性++",
			UploadedBy:    "user-guide-001",
			UploadedByName: "李导诊",
		},
		{
			ID:             "evi-008",
			FollowUpID:     "rec-007",
			EvidenceType:   "call_recording",
			EvidenceURL:    "/evidence/call_007.mp3",
			Description:  "房颤电话随访录音，患者自述心悸症状减轻，按时服药",
			UploadedBy:    "user-doctor-001",
			UploadedByName: "王医生",
		},
		{
			ID:             "evi-009",
			FollowUpID:     "rec-007",
			EvidenceType:   "laboratory_report",
			EvidenceURL:    "/evidence/lab_007_inr1.pdf",
			Description:  "INR化验报告1：2.3（目标2.0-3.0）",
			UploadedBy:    "user-guide-001",
			UploadedByName: "李导诊",
		},
		{
			ID:             "evi-010",
			FollowUpID:     "rec-007",
			EvidenceType:   "laboratory_report",
			EvidenceURL:    "/evidence/lab_007_inr2.pdf",
			Description:  "INR化验报告2：2.5",
			UploadedBy:    "user-guide-001",
			UploadedByName: "李导诊",
		},
		{
			ID:             "evi-011",
			FollowUpID:     "rec-007",
			EvidenceType:   "laboratory_report",
			EvidenceURL:    "/evidence/lab_007_inr3.pdf",
			Description:  "INR化验报告3：2.1",
			UploadedBy:    "user-guide-001",
			UploadedByName: "李导诊",
		},
		{
			ID:             "evi-012",
			FollowUpID:     "rec-008",
			EvidenceType:   "laboratory_report",
			EvidenceURL:    "/evidence/lab_008_thyroid.pdf",
			Description:  "甲功五项：FT3 7.2pmol/L，FT4 22pmol/L，TSH 0.1mIU/L",
			UploadedBy:    "user-guide-001",
			UploadedByName: "李导诊",
		},
		{
			ID:             "evi-013",
			FollowUpID:     "rec-008",
			EvidenceType:   "laboratory_report",
			EvidenceURL:    "/evidence/lab_008_cbc.pdf",
			Description:  "血常规：白细胞6.2×10^9/L，中性粒细胞正常",
			UploadedBy:    "user-guide-001",
			UploadedByName: "李导诊",
		},
		{
			ID:             "evi-014",
			FollowUpID:     "rec-008",
			EvidenceType:   "laboratory_report",
			EvidenceURL:    "/evidence/lab_008_liver.pdf",
			Description:  "肝功能：ALT 35U/L，AST 30U/L（补回退回时要求的基线结果）",
			UploadedBy:    "user-guide-001",
			UploadedByName: "李导诊",
		},
		{
			ID:             "evi-015",
			FollowUpID:     "rec-009",
			EvidenceType:   "image_report",
			EvidenceURL:    "/evidence/pft_009.pdf",
			Description:  "肺功能报告：FEV1 78%预计值，支气管舒张试验阳性",
			UploadedBy:    "user-guide-001",
			UploadedByName: "李导诊",
		},
		{
			ID:             "evi-016",
			FollowUpID:     "rec-009",
			EvidenceType:   "patient_record",
			EvidenceURL:    "/evidence/pef_009.xlsx",
			Description:  "峰流速日记：连续14天PEF记录，变异率约22%（补回首次缺料内容）",
			UploadedBy:    "user-guide-001",
			UploadedByName: "李导诊",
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
			Remark:       "创建随访记录：高血压复诊随访，v1版本",
		},
		{
			ID:           "audit-002",
			FollowUpID:  "rec-002",
			Action:       "create",
			NewStatus:    StatusPending,
			Operator:     "user-guide-001",
			OperatorName: "李导诊",
			Remark:       "创建随访记录：糖尿病随访，监测血糖控制，v1版本",
		},
		{
			ID:           "audit-003",
			FollowUpID:  "rec-002",
			Action:       "accept",
			OldStatus:    StatusPending,
			NewStatus:    StatusAccepted,
			Operator:     "user-doctor-001",
			OperatorName: "王医生",
			Remark:       "医生接单处理，开始糖尿病随访，v1→v2",
		},
		{
			ID:           "audit-004",
			FollowUpID:  "rec-003",
			Action:       "create",
			NewStatus:    StatusPending,
			Operator:     "user-guide-001",
			OperatorName: "李导诊",
			Remark:       "创建随访记录：冠心病二级预防随访，v1版本",
		},
		{
			ID:           "audit-005",
			FollowUpID:  "rec-003",
			Action:       "accept",
			OldStatus:    StatusPending,
			NewStatus:    StatusAccepted,
			Operator:     "user-doctor-001",
			OperatorName: "王医生",
			Remark:       "医生接单，完成电话随访并上传心电图/血脂证据，v1→v2",
		},
		{
			ID:           "audit-006",
			FollowUpID:  "rec-003",
			Action:       "submit_for_review",
			OldStatus:    StatusAccepted,
			NewStatus:    StatusReviewing,
			Operator:     "user-doctor-001",
			OperatorName: "王医生",
			Remark:       "医生提交主任验收：电话随访完成，证据上传齐全（心电图+血脂+录音），患者胸闷减轻，v2→v3 转张主任",
		},
		{
			ID:           "audit-007",
			FollowUpID:  "rec-004",
			Action:       "create",
			NewStatus:    StatusPending,
			Operator:     "user-guide-001",
			OperatorName: "李导诊",
			Remark:       "创建随访记录：慢性支气管炎急性发作后随访，v1版本",
		},
		{
			ID:           "audit-008",
			FollowUpID:  "rec-004",
			Action:       "accept",
			OldStatus:    StatusPending,
			NewStatus:    StatusAccepted,
			Operator:     "user-doctor-001",
			OperatorName: "王医生",
			Remark:       "医生初步接单，发现缺少随访证据，v1→v2",
		},
		{
			ID:           "audit-009",
			FollowUpID:  "rec-004",
			Action:       "mark_evidence_missing",
			OldStatus:    StatusAccepted,
			NewStatus:    StatusEvidenceMissing,
			Operator:     "user-doctor-001",
			OperatorName: "王医生",
			Remark:       "标记缺证据：缺少通话录音证据，缺少复诊化验单，请导诊护士补充，转李导诊处理，v2保留",
		},
		{
			ID:           "audit-010",
			FollowUpID:  "rec-005",
			Action:       "create",
			NewStatus:    StatusPending,
			Operator:     "user-guide-001",
			OperatorName: "李导诊",
			Remark:       "创建随访记录：脑梗塞后遗症康复随访，v1版本",
		},
		{
			ID:           "audit-011",
			FollowUpID:  "rec-005",
			Action:       "accept",
			OldStatus:    StatusPending,
			NewStatus:    StatusAccepted,
			Operator:     "user-doctor-001",
			OperatorName: "王医生",
			Remark:       "医生接单处理，v1→v2",
		},
		{
			ID:           "audit-012",
			FollowUpID:  "rec-005",
			Action:       "mark_overdue",
			OldStatus:    StatusAccepted,
			NewStatus:    StatusOverdue,
			Operator:     "user-doctor-001",
			OperatorName: "王医生",
			Remark:       "标记逾期：患者钱七康复评估预约逾期5天未到诊，多次电话联系未接听，家属表示患者近期行动不便需择日复诊，v2保留，overdue_reason已持久化",
		},
		{
			ID:           "audit-013",
			FollowUpID:  "rec-006",
			Action:       "create",
			NewStatus:    StatusPending,
			Operator:     "user-guide-001",
			OperatorName: "李导诊",
			Remark:       "创建随访记录：胃溃疡治疗后随访，v1版本",
		},
		{
			ID:           "audit-014",
			FollowUpID:  "rec-006",
			Action:       "accept",
			OldStatus:    StatusPending,
			NewStatus:    StatusAccepted,
			Operator:     "user-doctor-001",
			OperatorName: "王医生",
			Remark:       "医生初查，v1→v2",
		},
		{
			ID:           "audit-015",
			FollowUpID:  "rec-006",
			Action:       "return",
			OldStatus:    StatusAccepted,
			NewStatus:    StatusReturned,
			Operator:     "user-doctor-001",
			OperatorName: "王医生",
			Remark:       "退回导诊：随访记录不完整，请补充患者服药依从性信息及饮食控制情况，v2→v3 转李导诊",
		},
		{
			ID:           "audit-016",
			FollowUpID:  "rec-007",
			Action:       "create",
			NewStatus:    StatusPending,
			Operator:     "user-guide-001",
			OperatorName: "李导诊",
			Remark:       "创建随访记录：心房颤动抗凝随访，v1版本",
		},
		{
			ID:           "audit-017",
			FollowUpID:  "rec-007",
			Action:       "accept",
			OldStatus:    StatusPending,
			NewStatus:    StatusAccepted,
			Operator:     "user-doctor-001",
			OperatorName: "王医生",
			Remark:       "医生接单，完成电话随访，上传3次INR化验单+通话录音，v1→v2",
		},
		{
			ID:           "audit-018",
			FollowUpID:  "rec-007",
			Action:       "submit_for_review",
			OldStatus:    StatusAccepted,
			NewStatus:    StatusReviewing,
			Operator:     "user-doctor-001",
			OperatorName: "王医生",
			Remark:       "医生提交主任验收：3次INR均在2.0-3.0范围内，心率稳定70-80次/分，证据齐全，v2→v3 转张主任",
		},
		{
			ID:           "audit-019",
			FollowUpID:  "rec-007",
			Action:       "complete",
			OldStatus:    StatusReviewing,
			NewStatus:    StatusCompleted,
			Operator:     "user-director-001",
			OperatorName: "张主任",
			Remark:       "主任验收通过：INR控制2.0-2.5，房颤心率稳定，电话随访配合良好，通话录音+3次INR报告齐全，符合《心房颤动抗凝治疗指南》要求，同意归档，v3→v4",
		},
		{
			ID:           "audit-020",
			FollowUpID:  "rec-008",
			Action:       "create",
			NewStatus:    StatusPending,
			Operator:     "user-guide-001",
			OperatorName: "李导诊",
			Remark:       "创建随访记录：甲亢药物治疗随访，v1版本",
		},
		{
			ID:           "audit-021",
			FollowUpID:  "rec-008",
			Action:       "accept",
			OldStatus:    StatusPending,
			NewStatus:    StatusAccepted,
			Operator:     "user-doctor-001",
			OperatorName: "王医生",
			Remark:       "医生初查接单，v1→v2",
		},
		{
			ID:           "audit-022",
			FollowUpID:  "rec-008",
			Action:       "return",
			OldStatus:    StatusAccepted,
			NewStatus:    StatusReturned,
			Operator:     "user-doctor-001",
			OperatorName: "王医生",
			Remark:       "退回：未提供肝功能基线结果，甲巯咪唑需在肝功能正常前提下使用，v2→v3 转李导诊",
		},
		{
			ID:           "audit-023",
			FollowUpID:  "rec-008",
			Action:       "resubmit",
			OldStatus:    StatusReturned,
			NewStatus:    StatusAccepted,
			Operator:     "user-guide-001",
			OperatorName: "李导诊",
			Remark:       "导诊补充肝功能报告（ALT35U/L正常）后重新提交，v3→v4 转王医生",
		},
		{
			ID:           "audit-024",
			FollowUpID:  "rec-008",
			Action:       "status_update",
			OldStatus:    StatusAccepted,
			NewStatus:    StatusAccepted,
			Operator:     "user-doctor-001",
			OperatorName: "王医生",
			Remark:       "医生编辑：补充随访内容，增加甲巯咪唑用药说明，v4→v5（高版本，用于并发冲突演示：如用v4提交将触发409冲突）",
		},
		{
			ID:           "audit-025",
			FollowUpID:  "rec-009",
			Action:       "create",
			NewStatus:    StatusPending,
			Operator:     "user-guide-001",
			OperatorName: "李导诊",
			Remark:       "创建随访记录：支气管哮喘控制随访，v1版本",
		},
		{
			ID:           "audit-026",
			FollowUpID:  "rec-009",
			Action:       "accept",
			OldStatus:    StatusPending,
			NewStatus:    StatusAccepted,
			Operator:     "user-doctor-001",
			OperatorName: "王医生",
			Remark:       "医生初查接单，v1→v2",
		},
		{
			ID:           "audit-027",
			FollowUpID:  "rec-009",
			Action:       "mark_evidence_missing",
			OldStatus:    StatusAccepted,
			NewStatus:    StatusEvidenceMissing,
			Operator:     "user-doctor-001",
			OperatorName: "王医生",
			Remark:       "标记缺证据：首次提交缺少肺功能报告和峰流速日记，v2保留 转李导诊",
		},
		{
			ID:           "audit-028",
			FollowUpID:  "rec-009",
			Action:       "resubmit",
			OldStatus:    StatusEvidenceMissing,
			NewStatus:    StatusAccepted,
			Operator:     "user-guide-001",
			OperatorName: "李导诊",
			Remark:       "导诊补回肺功能报告（FEV1 78%）和峰流速日记（变异率22%）后重新提交，v2→v3 转王医生，证据原因保留用于追溯",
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
