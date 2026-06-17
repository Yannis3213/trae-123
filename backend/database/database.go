package database

import (
	"encoding/json"
	"fmt"
	"log"
	"os"
	"time"

	"sports-registration/models"

	"github.com/google/uuid"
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
		&models.EvidenceFile{},
		&models.BatchOperation{},
		&models.BatchResult{},
	)
	if err != nil {
		return err
	}

	seedData()
	return nil
}

func generateBatchNo() string {
	now := time.Now()
	return fmt.Sprintf("PC%s%06d", now.Format("20060102"), time.Now().UnixNano()%1000000)
}

func toJSON(v interface{}) string {
	b, _ := json.Marshal(v)
	return string(b)
}

func mergeEvidenceJSONDB(existing, newStr string) string {
	var existingFiles, newFiles []map[string]interface{}
	if existing != "" {
		json.Unmarshal([]byte(existing), &existingFiles)
	}
	if newStr != "" {
		json.Unmarshal([]byte(newStr), &newFiles)
	}
	merged := append(existingFiles, newFiles...)
	if len(merged) == 0 {
		return ""
	}
	b, _ := json.Marshal(merged)
	return string(b)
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

	demoRegistrations := []models.Registration{}

	now := time.Now()
	dueSoon := now.AddDate(0, 0, 2)
	dueLater := now.AddDate(0, 0, 7)
	overdue := now.AddDate(0, 0, -2)
	createdAt1 := now.AddDate(0, 0, -5)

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
		EvidenceCount:      2,
		HasException:       true,
		ExceptionReason:    "报名单中队长联系方式缺失，需要补录",
		DueDate:            &dueSoon,
		CreatedByName:      "张登记",
		CurrentHandlerName: "",
		CreatedAt:          createdAt1,
		UpdatedAt:          createdAt1,
	})

	reg2Evidence := toJSON([]map[string]string{
		{"name": "报名登记表.pdf", "url": "/evidence/BM202406002_registration.pdf", "type": "application/pdf", "size": "320KB"},
		{"name": "队伍审核表.pdf", "url": "/evidence/BM202406002_audit.pdf", "type": "application/pdf", "size": "156KB"},
		{"name": "队员身份证扫描件.zip", "url": "/evidence/BM202406002_ids.zip", "type": "application/zip", "size": "2.4MB"},
	})
	reg2TeamAuditEvidence := toJSON([]map[string]string{
		{"name": "队伍资质审核结果报告.pdf", "url": "/evidence/BM202406002_team_audit.pdf", "type": "application/pdf", "size": "512KB"},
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
		CorrectionReason:   "队伍审核资料不齐，缺少3名队员身份证复印件",
		EvidenceFiles:      reg2Evidence,
		EvidenceCount:      3,
		TeamAuditEvidence:  reg2TeamAuditEvidence,
		HasException:       true,
		ExceptionReason:    "赛程发布延迟，原计划6月15日发布，现延期至6月20日",
		DueDate:            &dueLater,
		CreatedByName:      "张登记",
		CurrentHandlerName: "李主管",
		CreatedAt:          createdAt1,
		UpdatedAt:          now.AddDate(0, 0, -1),
	})

	reg3Evidence := toJSON([]map[string]string{
		{"name": "报名登记表.pdf", "url": "/evidence/BM202406003_registration.pdf", "type": "application/pdf", "size": "298KB"},
		{"name": "队伍名单.xlsx", "url": "/evidence/BM202406003_team.xlsx", "type": "application/vnd.ms-excel", "size": "22KB"},
	})
	reg3TeamAudit := toJSON([]map[string]string{
		{"name": "队伍资质审核表.pdf", "url": "/evidence/BM202406003_team_audit.pdf", "type": "application/pdf", "size": "435KB"},
	})
	reg3Schedule := toJSON([]map[string]string{
		{"name": "赛程安排表.pdf", "url": "/evidence/BM202406003_schedule.pdf", "type": "application/pdf", "size": "178KB"},
		{"name": "分组情况.png", "url": "/evidence/BM202406003_groups.png", "type": "image/png", "size": "890KB"},
	})
	reg3Archived := toJSON([]map[string]string{
		{"name": "复核归档确认书.pdf", "url": "/evidence/BM202406003_archive.pdf", "type": "application/pdf", "size": "156KB"},
		{"name": "赛事总结报告.docx", "url": "/evidence/BM202406003_summary.docx", "type": "application/msword", "size": "340KB"},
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
		EvidenceFiles:      reg3Evidence,
		EvidenceCount:      2,
		TeamAuditEvidence:  reg3TeamAudit,
		ScheduleEvidence:   reg3Schedule,
		ArchivedEvidence:   reg3Archived,
		HasException:       false,
		DueDate:            &overdue,
		CreatedByName:      "张登记",
		CurrentHandlerName: "王复核",
		ClosedAt:           &overdue,
		CreatedAt:          now.AddDate(0, 0, -20),
		UpdatedAt:          overdue,
	})

	reg4Evidence := toJSON([]map[string]string{
		{"name": "报名登记表.pdf", "url": "/evidence/BM202406004_registration.pdf", "type": "application/pdf", "size": "276KB"},
		{"name": "队伍资质证明.pdf", "url": "/evidence/BM202406004_qualification.pdf", "type": "application/pdf", "size": "412KB"},
	})

	demoRegistrations = append(demoRegistrations, models.Registration{
		RegistrationNo:     "BM202406004",
		EventName:          "羽毛球锦标赛",
		TeamName:           "飞跃队",
		ContactPerson:      "孙教练",
		ContactPhone:       "13800138004",
		Venue:              "羽毛球馆",
		Status:             models.StatusPendingDispatch,
		CurrentLine:        models.LineRegistration,
		TeamAuditPassed:    false,
		SchedulePublished:  false,
		HasCorrection:      false,
		EvidenceFiles:      reg4Evidence,
		EvidenceCount:      2,
		HasException:       false,
		DueDate:            &dueLater,
		CreatedByName:      "张登记",
		CurrentHandlerName: "张登记",
		CreatedAt:          now.AddDate(0, 0, -1),
		UpdatedAt:          now.AddDate(0, 0, -1),
	})

	if regCount == 0 {
		for _, reg := range demoRegistrations {
			DB.Create(&reg)
		}
	}

	var evidenceCount int64
	DB.Model(&models.EvidenceFile{}).Count(&evidenceCount)
	if evidenceCount == 0 {
		var regs []models.Registration
		DB.Find(&regs)
		regMap := make(map[string]models.Registration)
		for _, r := range regs {
			regMap[r.RegistrationNo] = r
		}

		evidences := []models.EvidenceFile{}

		if r, ok := regMap["BM202406001"]; ok {
			evidences = append(evidences,
				models.EvidenceFile{
					RegistrationID: r.ID, FileName: "报名登记表.pdf", FileURL: "/evidence/BM202406001_registration.pdf",
					FileSize: 250880, FileType: "application/pdf", EvidenceType: models.EvidenceRegistration,
					Description: "赛事报名登记表原件扫描件", UploaderName: "张登记",
					CreatedAt: r.CreatedAt,
				},
				models.EvidenceFile{
					RegistrationID: r.ID, FileName: "队伍名单.xlsx", FileURL: "/evidence/BM202406001_team.xlsx",
					FileSize: 18432, FileType: "application/vnd.ms-excel", EvidenceType: models.EvidenceRegistration,
					Description: "参赛队伍人员名单", UploaderName: "张登记",
					IsException: true, ExceptionNote: "队长联系方式缺失",
					CreatedAt: r.CreatedAt,
				},
			)
		}

		if r, ok := regMap["BM202406002"]; ok {
			evidences = append(evidences,
				models.EvidenceFile{
					RegistrationID: r.ID, FileName: "报名登记表.pdf", FileURL: "/evidence/BM202406002_registration.pdf",
					FileSize: 327680, FileType: "application/pdf", EvidenceType: models.EvidenceRegistration,
					Description: "赛事报名登记表", UploaderName: "张登记",
					CreatedAt: r.CreatedAt,
				},
				models.EvidenceFile{
					RegistrationID: r.ID, FileName: "队伍资质审核结果报告.pdf", FileURL: "/evidence/BM202406002_team_audit.pdf",
					FileSize: 524288, FileType: "application/pdf", EvidenceType: models.EvidenceTeamAudit,
					Description: "队伍资格审核正式报告，签章齐全", UploaderName: "李主管",
					CreatedAt: now.AddDate(0, 0, -2),
				},
				models.EvidenceFile{
					RegistrationID: r.ID, FileName: "队员身份证扫描件.zip", FileURL: "/evidence/BM202406002_ids.zip",
					FileSize: 2516582, FileType: "application/zip", EvidenceType: models.EvidenceCorrection,
					Description: "补正材料：队员身份证扫描件（缺少3份）", UploaderName: "张登记",
					IsException: true, ExceptionNote: "缺少3名队员身份证",
					CreatedAt: now.AddDate(0, 0, -1),
				},
			)
		}

		if r, ok := regMap["BM202406003"]; ok {
			evidences = append(evidences,
				models.EvidenceFile{
					RegistrationID: r.ID, FileName: "报名登记表.pdf", FileURL: "/evidence/BM202406003_registration.pdf",
					FileSize: 305152, FileType: "application/pdf", EvidenceType: models.EvidenceRegistration,
					Description: "赛事报名登记表原件", UploaderName: "张登记",
					CreatedAt: r.CreatedAt,
				},
				models.EvidenceFile{
					RegistrationID: r.ID, FileName: "队伍资质审核表.pdf", FileURL: "/evidence/BM202406003_team_audit.pdf",
					FileSize: 445440, FileType: "application/pdf", EvidenceType: models.EvidenceTeamAudit,
					Description: "队伍资质审核通过，资料完整", UploaderName: "李主管",
					CreatedAt: now.AddDate(0, 0, -18),
				},
				models.EvidenceFile{
					RegistrationID: r.ID, FileName: "赛程安排表.pdf", FileURL: "/evidence/BM202406003_schedule.pdf",
					FileSize: 182272, FileType: "application/pdf", EvidenceType: models.EvidenceSchedule,
					Description: "最终版赛程安排", UploaderName: "李主管",
					CreatedAt: now.AddDate(0, 0, -15),
				},
				models.EvidenceFile{
					RegistrationID: r.ID, FileName: "分组情况.png", FileURL: "/evidence/BM202406003_groups.png",
					FileSize: 911360, FileType: "image/png", EvidenceType: models.EvidenceSchedule,
					Description: "分组对阵图", UploaderName: "李主管",
					CreatedAt: now.AddDate(0, 0, -15),
				},
				models.EvidenceFile{
					RegistrationID: r.ID, FileName: "复核归档确认书.pdf", FileURL: "/evidence/BM202406003_archive.pdf",
					FileSize: 159744, FileType: "application/pdf", EvidenceType: models.EvidenceOther,
					Description: "场馆经理复核确认归档", UploaderName: "王复核",
					CreatedAt: overdue,
				},
			)
		}

		if r, ok := regMap["BM202406004"]; ok {
			evidences = append(evidences,
				models.EvidenceFile{
					RegistrationID: r.ID, FileName: "报名登记表.pdf", FileURL: "/evidence/BM202406004_registration.pdf",
					FileSize: 282624, FileType: "application/pdf", EvidenceType: models.EvidenceRegistration,
					Description: "赛事报名登记表原件", UploaderName: "张登记",
					CreatedAt: r.CreatedAt,
				},
				models.EvidenceFile{
					RegistrationID: r.ID, FileName: "队伍资质证明.pdf", FileURL: "/evidence/BM202406004_qualification.pdf",
					FileSize: 421888, FileType: "application/pdf", EvidenceType: models.EvidenceTeamAudit,
					Description: "队伍资质证明文件", UploaderName: "张登记",
					CreatedAt: r.CreatedAt,
				},
			)
		}

		for _, ev := range evidences {
			DB.Create(&ev)
		}
	}

	var correctionCount int64
	DB.Model(&models.CorrectionRecord{}).Count(&correctionCount)
	if correctionCount == 0 {
		var regs []models.Registration
		DB.Where("registration_no IN ?", []string{"BM202406002"}).Find(&regs)
		for _, reg := range regs {
			reg2CorrectionEvidence := toJSON([]map[string]string{
				{"name": "队员身份证扫描件.zip", "url": "/evidence/BM202406002_ids.zip", "type": "application/zip", "size": "2.4MB"},
			})
			correction := models.CorrectionRecord{
				RegistrationID:  reg.ID,
				Reason:          "队伍审核资料不齐，缺少3名队员身份证复印件",
				InitiatorName:   "张登记",
				IsResolved:      false,
				EvidenceFiles:   reg2CorrectionEvidence,
				ExceptionReason: "缺少3名队员身份证扫描件",
				CreatedAt:       now.AddDate(0, 0, -1),
				UpdatedAt:       now.AddDate(0, 0, -1),
			}
			DB.Create(&correction)
		}
	}

	var auditCount int64
	DB.Model(&models.AuditLog{}).Count(&auditCount)
	if auditCount == 0 {
		var regs []models.Registration
		DB.Find(&regs)
		regMap := make(map[string]models.Registration)
		for _, r := range regs {
			regMap[r.RegistrationNo] = r
		}

		if r, ok := regMap["BM202406001"]; ok {
			auditLogs := []models.AuditLog{
				{
					RegistrationID: r.ID,
					Action:         "create",
					FromStatus:     "",
					ToStatus:       models.StatusPendingDispatch,
					FromLine:       "",
					ToLine:         models.LineRegistration,
					OperatorName:   "张登记",
					OperatorRole:   models.RoleRegistrationClerk,
					Remark:         "场馆前台建单",
					EvidenceFiles: toJSON([]map[string]string{
						{"name": "报名登记表.pdf", "url": "/evidence/BM202406001_registration.pdf", "type": "application/pdf"},
						{"name": "队伍名单.xlsx", "url": "/evidence/BM202406001_team.xlsx", "type": "application/vnd.ms-excel"},
					}),
					ExceptionReason: "报名单中队长联系方式缺失，需要补录",
					CreatedAt:       r.CreatedAt,
				},
			}
			for _, al := range auditLogs {
				DB.Create(&al)
			}
		}

		if r, ok := regMap["BM202406002"]; ok {
			reg2Evidence := toJSON([]map[string]string{
				{"name": "报名登记表.pdf", "url": "/evidence/BM202406002_registration.pdf", "type": "application/pdf"},
			})
			reg2TeamEvidence := toJSON([]map[string]string{
				{"name": "队伍资质审核结果报告.pdf", "url": "/evidence/BM202406002_team_audit.pdf", "type": "application/pdf"},
			})
			reg2CorrectionEvidence := toJSON([]map[string]string{
				{"name": "队员身份证扫描件.zip", "url": "/evidence/BM202406002_ids.zip", "type": "application/zip"},
			})

			auditLogs := []models.AuditLog{
				{
					RegistrationID: r.ID,
					Action:         "create",
					FromStatus:     "",
					ToStatus:       models.StatusPendingDispatch,
					FromLine:       "",
					ToLine:         models.LineRegistration,
					OperatorName:   "张登记",
					OperatorRole:   models.RoleRegistrationClerk,
					Remark:         "场馆前台建单",
					EvidenceFiles:  reg2Evidence,
					CreatedAt:      r.CreatedAt,
				},
				{
					RegistrationID: r.ID,
					Action:         "dispatch",
					FromStatus:     models.StatusPendingDispatch,
					ToStatus:       models.StatusProcessing,
					FromLine:       models.LineRegistration,
					ToLine:         models.LineVerification,
					OperatorName:   "李主管",
					OperatorRole:   models.RoleAuditSupervisor,
					Remark:         "主管派发核验",
					CreatedAt:      now.AddDate(0, 0, -4),
				},
				{
					RegistrationID: r.ID,
					Action:         "verify_team",
					FromStatus:     models.StatusProcessing,
					ToStatus:       models.StatusProcessing,
					FromLine:       models.LineVerification,
					ToLine:         models.LineVerification,
					OperatorName:   "李主管",
					OperatorRole:   models.RoleAuditSupervisor,
					Remark:         "队伍审核通过",
					EvidenceFiles:  reg2TeamEvidence,
					CreatedAt:      now.AddDate(0, 0, -2),
				},
				{
					RegistrationID:  r.ID,
					Action:          "request_correction",
					FromStatus:      models.StatusProcessing,
					ToStatus:        models.StatusProcessing,
					FromLine:        models.LineVerification,
					ToLine:          models.LineVerification,
					OperatorName:    "张登记",
					OperatorRole:    models.RoleRegistrationClerk,
					Remark:          "发起补正",
					EvidenceFiles:   reg2CorrectionEvidence,
					ExceptionReason: "缺少3名队员身份证",
					CreatedAt:       now.AddDate(0, 0, -1),
				},
			}
			for _, al := range auditLogs {
				DB.Create(&al)
			}
		}

		if r, ok := regMap["BM202406003"]; ok {
			reg3Evidence := toJSON([]map[string]string{
				{"name": "报名登记表.pdf", "url": "/evidence/BM202406003_registration.pdf", "type": "application/pdf"},
			})
			reg3TeamEvidence := toJSON([]map[string]string{
				{"name": "队伍资质审核表.pdf", "url": "/evidence/BM202406003_team_audit.pdf", "type": "application/pdf"},
			})
			reg3ScheduleEvidence := toJSON([]map[string]string{
				{"name": "赛程安排表.pdf", "url": "/evidence/BM202406003_schedule.pdf", "type": "application/pdf"},
				{"name": "分组情况.png", "url": "/evidence/BM202406003_groups.png", "type": "image/png"},
			})

			auditLogs := []models.AuditLog{
				{
					RegistrationID: r.ID,
					Action:         "create",
					FromStatus:     "",
					ToStatus:       models.StatusPendingDispatch,
					FromLine:       "",
					ToLine:         models.LineRegistration,
					OperatorName:   "张登记",
					OperatorRole:   models.RoleRegistrationClerk,
					Remark:         "场馆前台建单",
					EvidenceFiles:  reg3Evidence,
					CreatedAt:      r.CreatedAt,
				},
				{
					RegistrationID: r.ID,
					Action:         "dispatch",
					FromStatus:     models.StatusPendingDispatch,
					ToStatus:       models.StatusProcessing,
					FromLine:       models.LineRegistration,
					ToLine:         models.LineVerification,
					OperatorName:   "李主管",
					OperatorRole:   models.RoleAuditSupervisor,
					Remark:         "主管派发核验",
					CreatedAt:      now.AddDate(0, 0, -17),
				},
				{
					RegistrationID: r.ID,
					Action:         "verify_team",
					FromStatus:     models.StatusProcessing,
					ToStatus:       models.StatusProcessing,
					FromLine:       models.LineVerification,
					ToLine:         models.LineVerification,
					OperatorName:   "李主管",
					OperatorRole:   models.RoleAuditSupervisor,
					Remark:         "队伍审核通过",
					EvidenceFiles:  reg3TeamEvidence,
					CreatedAt:      now.AddDate(0, 0, -15),
				},
				{
					RegistrationID: r.ID,
					Action:         "verify_schedule",
					FromStatus:     models.StatusProcessing,
					ToStatus:       models.StatusProcessing,
					FromLine:       models.LineVerification,
					ToLine:         models.LineVerification,
					OperatorName:   "李主管",
					OperatorRole:   models.RoleAuditSupervisor,
					Remark:         "赛程发布完成",
					EvidenceFiles:  reg3ScheduleEvidence,
					CreatedAt:      now.AddDate(0, 0, -12),
				},
				{
					RegistrationID: r.ID,
					Action:         "submit_for_archive",
					FromStatus:     models.StatusProcessing,
					ToStatus:       models.StatusProcessing,
					FromLine:       models.LineVerification,
					ToLine:         models.LineArchiving,
					OperatorName:   "李主管",
					OperatorRole:   models.RoleAuditSupervisor,
					Remark:         "提交复核归档",
					CreatedAt:      now.AddDate(0, 0, -10),
				},
			}
			for _, al := range auditLogs {
				DB.Create(&al)
			}
		}
	}

	var batchCount int64
	DB.Model(&models.BatchOperation{}).Count(&batchCount)
	if batchCount == 0 {
		var regs []models.Registration
		DB.Where("registration_no IN ?", []string{"BM202406003"}).Find(&regs)

		if len(regs) > 0 {
			finishedAt := overdue.Add(time.Hour * 2)
			batchOp := models.BatchOperation{
				BatchNo:         generateBatchNo(),
				Action:          "archive",
				TotalCount:      1,
				SuccessCount:    1,
				FailCount:       0,
				Status:          models.BatchSuccess,
				OperatorName:    "王复核",
				OperatorRole:    models.RoleVenueReviewer,
				Remark:          "6月上旬归档批次，共处理1个报名单",
				EvidenceFiles:   toJSON([]map[string]string{{"name": "批量归档审批表.pdf", "url": "/evidence/batch_20240610.pdf", "type": "application/pdf"}}),
				ExceptionReason: "",
				CreatedAt:       overdue,
				FinishedAt:      &finishedAt,
			}
			DB.Create(&batchOp)

			for _, reg := range regs {
				batchResult := models.BatchResult{
					BatchOperationID: batchOp.ID,
					RegistrationID:   reg.ID,
					RegistrationNo:   reg.RegistrationNo,
					Success:          true,
					EvidenceFiles:    reg.ArchivedEvidence,
					CreatedAt:        overdue,
				}
				DB.Create(&batchResult)

				reg.BatchProcessed = true
				reg.BatchOperationID = batchOp.ID
				DB.Save(&reg)

				auditLog := models.AuditLog{
					RegistrationID:   reg.ID,
					Action:           "archive(批量)",
					FromStatus:       models.StatusProcessing,
					ToStatus:         models.StatusClosed,
					FromLine:         models.LineVerification,
					ToLine:           models.LineArchiving,
					OperatorName:     "王复核",
					OperatorRole:     models.RoleVenueReviewer,
					Remark:           "批量归档",
					EvidenceFiles:    reg.ArchivedEvidence,
					BatchOperationID: batchOp.ID,
					CreatedAt:        overdue,
				}
				DB.Create(&auditLog)
			}
		}

		// 添加部分成功/失败的批量派发记录
		var regsPartial []models.Registration
		DB.Where("registration_no IN ?", []string{"BM202406001", "BM202406002", "BM202406004"}).Find(&regsPartial)
		regPartialMap := make(map[string]*models.Registration)
		for i := range regsPartial {
			regPartialMap[regsPartial[i].RegistrationNo] = &regsPartial[i]
		}

		if len(regsPartial) >= 2 {
			batchCreatedAt := now.AddDate(0, 0, -1).Add(time.Hour * 10)
			batchFinishedAt := batchCreatedAt.Add(time.Minute * 15)
			dispatchEvidence := toJSON([]map[string]string{
				{"name": "批量派发审批单.pdf", "url": "/evidence/batch_dispatch_20240616.pdf", "type": "application/pdf"},
			})

			batchOpPartial := models.BatchOperation{
				BatchNo:         generateBatchNo(),
				Action:          "dispatch",
				TotalCount:      3,
				SuccessCount:    2,
				FailCount:       1,
				Status:          models.BatchPartial,
				OperatorName:    "李主管",
				OperatorRole:    models.RoleAuditSupervisor,
				Remark:          "6月16日批量派发，共3个报名单，2个成功1个失败",
				EvidenceFiles:   dispatchEvidence,
				ExceptionReason: "其中1个报名单存在未解决补正，未完成派发",
				CreatedAt:       batchCreatedAt,
				FinishedAt:      &batchFinishedAt,
			}
			DB.Create(&batchOpPartial)

			// BM202406001：成功
			if reg, ok := regPartialMap["BM202406001"]; ok {
				reg1Result := models.BatchResult{
					BatchOperationID: batchOpPartial.ID,
					RegistrationID:   reg.ID,
					RegistrationNo:   reg.RegistrationNo,
					Success:          true,
					EvidenceFiles:    dispatchEvidence,
					CreatedAt:        batchCreatedAt,
				}
				DB.Create(&reg1Result)

				auditLog1 := models.AuditLog{
					RegistrationID:   reg.ID,
					Action:           "dispatch(批量)",
					FromStatus:       models.StatusPendingDispatch,
					ToStatus:         models.StatusProcessing,
					FromLine:         models.LineRegistration,
					ToLine:           models.LineVerification,
					OperatorName:     "李主管",
					OperatorRole:     models.RoleAuditSupervisor,
					Remark:           "批量派发核验，审核主管审批通过",
					EvidenceFiles:    dispatchEvidence,
					ExceptionReason:  "",
					BatchOperationID: batchOpPartial.ID,
					CreatedAt:        batchCreatedAt,
				}
				DB.Create(&auditLog1)

				// 更新 BM202406001 的状态
				reg.Status = models.StatusProcessing
				reg.CurrentLine = models.LineVerification
				reg.CurrentHandlerName = "李主管"
				reg.CurrentHandlerID = uuid.MustParse("b2222222-2222-2222-2222-222222222222")
				reg.HasException = false
				reg.ExceptionReason = ""
				reg.UpdatedAt = batchCreatedAt
				reg.BatchProcessed = true
				reg.BatchOperationID = batchOpPartial.ID
				reg.EvidenceFiles = mergeEvidenceJSONDB(reg.EvidenceFiles, dispatchEvidence)
				reg.EvidenceCount += 1
				DB.Save(reg)
			}

			// BM202406004：成功
			if reg, ok := regPartialMap["BM202406004"]; ok {
				reg4Result := models.BatchResult{
					BatchOperationID: batchOpPartial.ID,
					RegistrationID:   reg.ID,
					RegistrationNo:   reg.RegistrationNo,
					Success:          true,
					EvidenceFiles:    dispatchEvidence,
					CreatedAt:        batchCreatedAt,
				}
				DB.Create(&reg4Result)

				auditLog4 := models.AuditLog{
					RegistrationID:   reg.ID,
					Action:           "dispatch(批量)",
					FromStatus:       models.StatusPendingDispatch,
					ToStatus:         models.StatusProcessing,
					FromLine:         models.LineRegistration,
					ToLine:           models.LineVerification,
					OperatorName:     "李主管",
					OperatorRole:     models.RoleAuditSupervisor,
					Remark:           "批量派发核验，资料齐全",
					EvidenceFiles:    dispatchEvidence,
					ExceptionReason:  "",
					BatchOperationID: batchOpPartial.ID,
					CreatedAt:        batchCreatedAt,
				}
				DB.Create(&auditLog4)

				// 更新 BM202406004 的状态
				reg.Status = models.StatusProcessing
				reg.CurrentLine = models.LineVerification
				reg.CurrentHandlerName = "李主管"
				reg.CurrentHandlerID = uuid.MustParse("b2222222-2222-2222-2222-222222222222")
				reg.UpdatedAt = batchCreatedAt
				reg.BatchProcessed = true
				reg.BatchOperationID = batchOpPartial.ID
				reg.EvidenceFiles = mergeEvidenceJSONDB(reg.EvidenceFiles, dispatchEvidence)
				reg.EvidenceCount += 1
				DB.Save(reg)
			}

			// BM202406002：失败（存在未解决补正）
			if reg, ok := regPartialMap["BM202406002"]; ok {
				reg2Result := models.BatchResult{
					BatchOperationID: batchOpPartial.ID,
					RegistrationID:   reg.ID,
					RegistrationNo:   reg.RegistrationNo,
					Success:          false,
					ErrorMessage:     "存在未解决补正，不可派发",
					CreatedAt:        batchCreatedAt,
				}
				DB.Create(&reg2Result)

				// 失败不更新报名单状态，但记录审计轨迹
				auditLog2 := models.AuditLog{
					RegistrationID:   reg.ID,
					Action:           "dispatch(批量)",
					FromStatus:       models.StatusProcessing,
					ToStatus:         models.StatusProcessing,
					FromLine:         models.LineVerification,
					ToLine:           models.LineVerification,
					OperatorName:     "李主管",
					OperatorRole:     models.RoleAuditSupervisor,
					Remark:           "批量派发失败",
					EvidenceFiles:    dispatchEvidence,
					ExceptionReason:  "存在未解决补正，不可派发",
					BatchOperationID: batchOpPartial.ID,
					CreatedAt:        batchCreatedAt,
				}
				DB.Create(&auditLog2)
			}
		}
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
