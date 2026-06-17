package database

import (
	"account-review-system/internal/model"
	"encoding/json"
	"fmt"
	"os"
	"time"

	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

func InitDB() (*gorm.DB, error) {
	dbPath := os.Getenv("DB_PATH")
	if dbPath == "" {
		dbPath = "./data/app.db"
	}

	if err := os.MkdirAll("./data", 0755); err != nil {
		return nil, fmt.Errorf("failed to create data directory: %w", err)
	}

	db, err := gorm.Open(sqlite.Open(dbPath), &gorm.Config{})
	if err != nil {
		return nil, fmt.Errorf("failed to open database: %w", err)
	}

	err = db.AutoMigrate(
		&model.User{},
		&model.AccountReview{},
		&model.AccountMaterials{},
		&model.ImageMaterials{},
		&model.ReviewArchive{},
		&model.AuditLog{},
		&model.BatchImport{},
		&model.Attachment{},
	)
	if err != nil {
		return nil, fmt.Errorf("failed to migrate database: %w", err)
	}

	if err := seedInitialData(db); err != nil {
		return nil, fmt.Errorf("failed to seed initial data: %w", err)
	}

	return db, nil
}

func seedInitialData(db *gorm.DB) error {
	var userCount int64
	db.Model(&model.User{}).Count(&userCount)
	if userCount > 0 {
		return nil
	}

	users := []model.User{
		{Username: "advisor", Password: "123456", Role: "advisor", Name: "李顾问"},
		{Username: "specialist", Password: "123456", Role: "specialist", Name: "王专员"},
		{Username: "manager", Password: "123456", Role: "manager", Name: "张经理"},
	}
	for i := range users {
		if err := db.Create(&users[i]).Error; err != nil {
			return err
		}
	}

	now := time.Now()
	exceptionTagsEmpty, _ := json.Marshal([]string{})
	exceptionTagsMissing, _ := json.Marshal([]string{"缺料"})
	exceptionTagsTimeout, _ := json.Marshal([]string{"超时"})
	exceptionTagsRejected, _ := json.Marshal([]string{"缺料", "退回"})

	batch := model.BatchImport{
		BatchNo:      "BAT20250618A001",
		FileName:     "开户复核单导入模板.csv",
		TotalCount:   3,
		SuccessCount: 3,
		FailCount:    0,
		Operator:     "advisor",
		Status:       "completed",
		CreatedAt:    now.AddDate(0, 0, -5),
	}
	if err := db.Create(&batch).Error; err != nil {
		return err
	}

	failDetails := []model.FailDetail{
		{Row: 5, Content: "测试用户,310101199000000000,高,2025-06-30,", Reason: "身份证号格式不正确", ErrorCode: 40001},
	}
	failDetailsJSON, _ := json.Marshal(failDetails)

	batch2 := model.BatchImport{
		BatchNo:      "BAT20250618A002",
		FileName:     "开户复核单导入模板2.csv",
		TotalCount:   4,
		SuccessCount: 3,
		FailCount:    1,
		Operator:     "advisor",
		Status:       "completed",
		FailDetails:  string(failDetailsJSON),
		CreatedAt:    now.AddDate(0, 0, -3),
	}
	if err := db.Create(&batch2).Error; err != nil {
		return err
	}

	procTime := now.AddDate(0, 0, -2)
	reviews := []model.AccountReview{
		{
			OrderNo:           "REV202506001",
			CustomerName:       "张三",
			IDCard:             "310101199001011234",
			Priority:           "high",
			Status:             "pending",
			Creator:            "advisor",
			CurrentHandler:     "specialist",
			Deadline:           now.AddDate(0, 0, 3),
			ResponsiblePerson:  "李顾问",
			ExceptionTags:      string(exceptionTagsEmpty),
			AuditRemark:        "正常开户复核，VIP客户优先处理",
			Version:            1,
			BatchID:            1,
			BatchNo:            "BAT20250618A001",
		},
		{
			OrderNo:            "REV202506002",
			CustomerName:       "李四",
			IDCard:             "310101199102022345",
			Priority:           "medium",
			Status:             "rejected",
			Creator:            "advisor",
			CurrentHandler:     "advisor",
			Deadline:           now.AddDate(0, 0, 1),
			ResponsiblePerson:  "李顾问",
			ExceptionTags:      string(exceptionTagsRejected),
			AuditRemark:        "客户资料不完整，已退回补正",
			RejectReason:       "缺少身份证反面扫描件和风险测评报告，请客户补充后重新提交",
			Version:            2,
			BatchID:            1,
			BatchNo:            "BAT20250618A001",
			ProcessingResult:   "资料审核中，发现缺料",
			Processor:          "specialist",
			ProcessingTime:     &procTime,
		},
		{
			OrderNo:            "REV202506003",
			CustomerName:       "王五",
			IDCard:             "310101199203033456",
			Priority:           "low",
			Status:             "closed",
			Creator:            "advisor",
			CurrentHandler:     "manager",
			Deadline:           now.AddDate(0, 0, -1),
			ResponsiblePerson:  "李顾问",
			ExceptionTags:      string(exceptionTagsEmpty),
			AuditRemark:        "已顺利办结，资料齐全，符合开户要求",
			Version:            3,
			BatchID:            1,
			BatchNo:            "BAT20250618A001",
			ProcessingResult:   "审核通过，顺利办结",
			Processor:          "specialist",
			ProcessingTime:     &procTime,
		},
		{
			OrderNo:            "REV202506004",
			CustomerName:       "赵六",
			IDCard:             "310101199304044567",
			Priority:           "high",
			Status:             "processing",
			Creator:            "advisor",
			CurrentHandler:     "specialist",
			Deadline:           now.AddDate(0, 0, -2),
			ResponsiblePerson:  "李顾问",
			ExceptionTags:      string(exceptionTagsTimeout),
			AuditRemark:        "已超时未处理，需要尽快跟进",
			Version:            2,
			ProcessingResult:   "超时预警，等待处理",
			Processor:          "specialist",
			ProcessingTime:     &procTime,
		},
		{
			OrderNo:            "REV202506005",
			CustomerName:       "钱七",
			IDCard:             "310101199405055678",
			Priority:           "medium",
			Status:             "processing",
			Creator:            "advisor",
			CurrentHandler:     "specialist",
			Deadline:           now.AddDate(0, 0, 5),
			ResponsiblePerson:  "李顾问",
			ExceptionTags:      string(exceptionTagsMissing),
			AuditRemark:        "资料审核中，缺少影像资料",
			Version:            2,
			BatchID:            2,
			BatchNo:            "BAT20250618A002",
			ProcessingResult:   "影像资料待补正",
			Processor:          "specialist",
			ProcessingTime:     &procTime,
		},
	}
	for i := range reviews {
		if err := db.Create(&reviews[i]).Error; err != nil {
			return err
		}
	}

	materials := []model.AccountMaterials{
		{ReviewID: 1, IDCardFront: true, IDCardBack: true, BankCard: true, RiskAssessment: true, AccountApplication: true},
		{ReviewID: 2, IDCardFront: true, IDCardBack: false, BankCard: true, RiskAssessment: false, AccountApplication: true},
		{ReviewID: 3, IDCardFront: true, IDCardBack: true, BankCard: true, RiskAssessment: true, AccountApplication: true},
		{ReviewID: 4, IDCardFront: true, IDCardBack: true, BankCard: false, RiskAssessment: true, AccountApplication: false},
		{ReviewID: 5, IDCardFront: true, IDCardBack: true, BankCard: true, RiskAssessment: true, AccountApplication: true},
	}
	for i := range materials {
		if err := db.Create(&materials[i]).Error; err != nil {
			return err
		}
	}

	images := []model.ImageMaterials{
		{ReviewID: 1, SignaturePhoto: true, ScenePhoto: true, IDCardHoldPhoto: true, BankCardHoldPhoto: true},
		{ReviewID: 2, SignaturePhoto: false, ScenePhoto: true, IDCardHoldPhoto: true, BankCardHoldPhoto: false},
		{ReviewID: 3, SignaturePhoto: true, ScenePhoto: true, IDCardHoldPhoto: true, BankCardHoldPhoto: true},
		{ReviewID: 4, SignaturePhoto: true, ScenePhoto: false, IDCardHoldPhoto: true, BankCardHoldPhoto: true},
		{ReviewID: 5, SignaturePhoto: true, ScenePhoto: false, IDCardHoldPhoto: true, BankCardHoldPhoto: true},
	}
	for i := range images {
		if err := db.Create(&images[i]).Error; err != nil {
			return err
		}
	}

	reviewTime := now.AddDate(0, 0, -1)
	archives := []model.ReviewArchive{
		{
			ReviewID:      1,
			ReviewOpinion: "",
			ArchiveStatus: "pending",
			ArchiveNumber: "",
			ArchiveLocation: "",
		},
		{
			ReviewID:      2,
			ReviewOpinion: "",
			ArchiveStatus: "pending",
			ArchiveNumber: "",
			ArchiveLocation: "",
		},
		{
			ReviewID:      3,
			ReviewOpinion: "资料齐全，影像完整，符合证券公司开户管理规定，同意办理开户手续。客户风险测评结果为稳健型，匹配所购买的基金产品。",
			ArchiveStatus: "completed",
			ArchiveNumber: "ARC202506180001",
			ArchiveLocation: "A区-3号柜-第5层",
			Reviewer:      "manager",
			ReviewTime:    &reviewTime,
		},
		{
			ReviewID:      4,
			ReviewOpinion: "",
			ArchiveStatus: "pending",
			ArchiveNumber: "",
			ArchiveLocation: "",
		},
		{
			ReviewID:      5,
			ReviewOpinion: "资料已齐全，影像资料待客户补充后可归档",
			ArchiveStatus: "pending",
			ArchiveNumber: "",
			ArchiveLocation: "",
			Reviewer:      "specialist",
			ReviewTime:    &procTime,
		},
	}
	for i := range archives {
		if err := db.Create(&archives[i]).Error; err != nil {
			return err
		}
	}

	attachments := []model.Attachment{
		{
			ReviewID:   1,
			Name:       "身份证正面.jpg",
			Type:       "image/jpeg",
			Size:       1024000,
			UploadedBy: "advisor",
			UploadedAt: now.AddDate(0, 0, -5),
			URL:        "/attachments/1/身份证正面.jpg",
			Category:   "idcard_front",
		},
		{
			ReviewID:   1,
			Name:       "身份证反面.jpg",
			Type:       "image/jpeg",
			Size:       987654,
			UploadedBy: "advisor",
			UploadedAt: now.AddDate(0, 0, -5),
			URL:        "/attachments/1/身份证反面.jpg",
			Category:   "idcard_back",
		},
		{
			ReviewID:   1,
			Name:       "银行卡.jpg",
			Type:       "image/jpeg",
			Size:       876543,
			UploadedBy: "advisor",
			UploadedAt: now.AddDate(0, 0, -5),
			URL:        "/attachments/1/银行卡.jpg",
			Category:   "bankcard",
		},
		{
			ReviewID:   1,
			Name:       "风险测评报告.pdf",
			Type:       "application/pdf",
			Size:       2048000,
			UploadedBy: "advisor",
			UploadedAt: now.AddDate(0, 0, -5),
			URL:        "/attachments/1/风险测评报告.pdf",
			Category:   "risk_assessment",
		},
		{
			ReviewID:   1,
			Name:       "开户申请书.pdf",
			Type:       "application/pdf",
			Size:       1536000,
			UploadedBy: "advisor",
			UploadedAt: now.AddDate(0, 0, -5),
			URL:        "/attachments/1/开户申请书.pdf",
			Category:   "account_application",
		},
		{
			ReviewID:   1,
			Name:       "客户签名照.jpg",
			Type:       "image/jpeg",
			Size:       765432,
			UploadedBy: "advisor",
			UploadedAt: now.AddDate(0, 0, -5),
			URL:        "/attachments/1/客户签名照.jpg",
			Category:   "signature_photo",
		},
		{
			ReviewID:   1,
			Name:       "开户场景照.jpg",
			Type:       "image/jpeg",
			Size:       2345678,
			UploadedBy: "advisor",
			UploadedAt: now.AddDate(0, 0, -5),
			URL:        "/attachments/1/开户场景照.jpg",
			Category:   "scene_photo",
		},
		{
			ReviewID:   1,
			Name:       "手持身份证照.jpg",
			Type:       "image/jpeg",
			Size:       1876543,
			UploadedBy: "advisor",
			UploadedAt: now.AddDate(0, 0, -5),
			URL:        "/attachments/1/手持身份证照.jpg",
			Category:   "idcard_hold",
		},
		{
			ReviewID:   1,
			Name:       "手持银行卡照.jpg",
			Type:       "image/jpeg",
			Size:       1654321,
			UploadedBy: "advisor",
			UploadedAt: now.AddDate(0, 0, -5),
			URL:        "/attachments/1/手持银行卡照.jpg",
			Category:   "bankcard_hold",
		},
		{
			ReviewID:   3,
			Name:       "身份证正面.jpg",
			Type:       "image/jpeg",
			Size:       1122334,
			UploadedBy: "advisor",
			UploadedAt: now.AddDate(0, 0, -6),
			URL:        "/attachments/3/身份证正面.jpg",
			Category:   "idcard_front",
		},
		{
			ReviewID:   3,
			Name:       "身份证反面.jpg",
			Type:       "image/jpeg",
			Size:       1223344,
			UploadedBy: "advisor",
			UploadedAt: now.AddDate(0, 0, -6),
			URL:        "/attachments/3/身份证反面.jpg",
			Category:   "idcard_back",
		},
		{
			ReviewID:   3,
			Name:       "风险测评报告.pdf",
			Type:       "application/pdf",
			Size:       2154321,
			UploadedBy: "advisor",
			UploadedAt: now.AddDate(0, 0, -6),
			URL:        "/attachments/3/风险测评报告.pdf",
			Category:   "risk_assessment",
		},
		{
			ReviewID:   2,
			Name:       "身份证正面.jpg",
			Type:       "image/jpeg",
			Size:       998877,
			UploadedBy: "advisor",
			UploadedAt: now.AddDate(0, 0, -4),
			URL:        "/attachments/2/身份证正面.jpg",
			Category:   "idcard_front",
		},
		{
			ReviewID:   2,
			Name:       "补充说明.docx",
			Type:       "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			Size:       123456,
			UploadedBy: "specialist",
			UploadedAt: now.AddDate(0, 0, -2),
			URL:        "/attachments/2/补充说明.docx",
			Category:   "other",
		},
	}
	for i := range attachments {
		if err := db.Create(&attachments[i]).Error; err != nil {
			return err
		}
	}

	auditLogs := []model.AuditLog{
		{ReviewID: 1, Operator: "advisor", OperatorRole: "advisor", Operation: "创建单据", NewStatus: "pending", Remark: "批量导入创建，批次号：BAT20250618A001，VIP客户优先处理", CreatedAt: now.AddDate(0, 0, -5), IPAddress: "192.168.1.100"},
		{ReviewID: 2, Operator: "advisor", OperatorRole: "advisor", Operation: "创建单据", NewStatus: "pending", Remark: "批量导入创建，批次号：BAT20250618A001", CreatedAt: now.AddDate(0, 0, -5), IPAddress: "192.168.1.100"},
		{ReviewID: 2, Operator: "specialist", OperatorRole: "specialist", Operation: "开始处理", OldStatus: "pending", NewStatus: "processing", Remark: "领取处理，开始审核资料", CreatedAt: now.AddDate(0, 0, -4), IPAddress: "192.168.1.101"},
		{ReviewID: 2, Operator: "specialist", OperatorRole: "specialist", Operation: "资料校验", OldStatus: "processing", NewStatus: "processing", Remark: "审核发现缺少身份证反面扫描件和风险测评报告", CreatedAt: now.AddDate(0, 0, -3), IPAddress: "192.168.1.101"},
		{ReviewID: 2, Operator: "specialist", OperatorRole: "specialist", Operation: "退回补正", OldStatus: "processing", NewStatus: "rejected", Remark: "退回客户补充资料：身份证反面、风险测评报告", CreatedAt: now.AddDate(0, 0, -2), IPAddress: "192.168.1.101"},
		{ReviewID: 3, Operator: "advisor", OperatorRole: "advisor", Operation: "创建单据", NewStatus: "pending", Remark: "手动创建，常规开户业务", CreatedAt: now.AddDate(0, 0, -6), IPAddress: "192.168.1.100"},
		{ReviewID: 3, Operator: "specialist", OperatorRole: "specialist", Operation: "开始处理", OldStatus: "pending", NewStatus: "processing", Remark: "领取处理", CreatedAt: now.AddDate(0, 0, -5), IPAddress: "192.168.1.101"},
		{ReviewID: 3, Operator: "specialist", OperatorRole: "specialist", Operation: "更新开户资料", OldStatus: "processing", NewStatus: "processing", Remark: "确认所有开户资料已齐全", CreatedAt: now.AddDate(0, 0, -4), IPAddress: "192.168.1.101"},
		{ReviewID: 3, Operator: "specialist", OperatorRole: "specialist", Operation: "更新影像资料", OldStatus: "processing", NewStatus: "processing", Remark: "确认所有影像资料已上传", CreatedAt: now.AddDate(0, 0, -3), IPAddress: "192.168.1.101"},
		{ReviewID: 3, Operator: "specialist", OperatorRole: "specialist", Operation: "更新复核归档", OldStatus: "processing", NewStatus: "processing", Remark: "填写初审意见，提交经理复核", CreatedAt: now.AddDate(0, 0, -2), IPAddress: "192.168.1.101"},
		{ReviewID: 3, Operator: "manager", OperatorRole: "manager", Operation: "复核通过", OldStatus: "processing", NewStatus: "closed", Remark: "顺利办结，资料齐全，符合开户要求", CreatedAt: now.AddDate(0, 0, -1), IPAddress: "192.168.1.102"},
		{ReviewID: 4, Operator: "advisor", OperatorRole: "advisor", Operation: "创建单据", NewStatus: "pending", Remark: "批量导入创建，高优先级", CreatedAt: now.AddDate(0, 0, -7), IPAddress: "192.168.1.100"},
		{ReviewID: 4, Operator: "specialist", OperatorRole: "specialist", Operation: "开始处理", OldStatus: "pending", NewStatus: "processing", Remark: "领取处理", CreatedAt: now.AddDate(0, 0, -5), IPAddress: "192.168.1.101"},
		{ReviewID: 4, Operator: "system", OperatorRole: "system", Operation: "超时预警", OldStatus: "processing", NewStatus: "processing", Remark: "单据已超过截止时间，触发超时预警", CreatedAt: now.AddDate(0, 0, -2), IPAddress: "127.0.0.1"},
		{ReviewID: 5, Operator: "advisor", OperatorRole: "advisor", Operation: "创建单据", NewStatus: "pending", Remark: "批量导入创建，批次号：BAT20250618A002", CreatedAt: now.AddDate(0, 0, -4), IPAddress: "192.168.1.100"},
		{ReviewID: 5, Operator: "specialist", OperatorRole: "specialist", Operation: "开始处理", OldStatus: "pending", NewStatus: "processing", Remark: "领取处理", CreatedAt: now.AddDate(0, 0, -3), IPAddress: "192.168.1.101"},
		{ReviewID: 5, Operator: "specialist", OperatorRole: "specialist", Operation: "更新开户资料", OldStatus: "processing", NewStatus: "processing", Remark: "开户资料已齐全", CreatedAt: now.AddDate(0, 0, -2), IPAddress: "192.168.1.101"},
	}
	for i := range auditLogs {
		if err := db.Create(&auditLogs[i]).Error; err != nil {
			return err
		}
	}

	return nil
}
