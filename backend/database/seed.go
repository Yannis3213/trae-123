package database

import (
	"log"
	"repair-quote-system/models"
	"time"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

func Seed() error {
	if err := DB.AutoMigrate(
		&models.User{},
		&models.RepairQuote{},
		&models.QuoteAttachment{},
		&models.ProcessingRecord{},
		&models.AuditNote{},
		&models.AbnormalReason{},
		&models.ImportBatch{},
		&models.RolePermission{},
	); err != nil {
		return err
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte("123456"), bcrypt.DefaultCost)
	if err != nil {
		return err
	}

	users := []models.User{
		{Username: "registrar01", Password: string(hashedPassword), Role: models.RoleRegistrar, Name: "王登记"},
		{Username: "auditor01", Password: string(hashedPassword), Role: models.RoleAuditor, Name: "李审核"},
		{Username: "reviewer01", Password: string(hashedPassword), Role: models.RoleReviewer, Name: "张复核"},
		{Username: "cs01", Password: string(hashedPassword), Role: models.RoleCS, Name: "赵客服"},
		{Username: "dispatcher01", Password: string(hashedPassword), Role: models.RoleDispatcher, Name: "刘调度"},
		{Username: "manager01", Password: string(hashedPassword), Role: models.RoleManager, Name: "陈经理"},
	}
	for _, u := range users {
		var count int64
		DB.Model(&models.User{}).Where("username = ?", u.Username).Count(&count)
		if count == 0 {
			if err := DB.Create(&u).Error; err != nil {
				log.Printf("Failed to create user %s: %v", u.Username, err)
			}
		}
	}

	var userMap map[string]*models.User
	if err := seedUserMap(&userMap); err != nil {
		return err
	}

	rolePermissions := []models.RolePermission{
		{Role: models.RoleRegistrar, CanView: true, CanEdit: true, CanAudit: false, CanReview: false, CanBatchProcess: false, CanArchive: false},
		{Role: models.RoleAuditor, CanView: true, CanEdit: true, CanAudit: true, CanReview: false, CanBatchProcess: true, CanArchive: false},
		{Role: models.RoleReviewer, CanView: true, CanEdit: false, CanAudit: false, CanReview: true, CanBatchProcess: true, CanArchive: true},
		{Role: models.RoleCS, CanView: true, CanEdit: true, CanAudit: false, CanReview: false, CanBatchProcess: false, CanArchive: false},
		{Role: models.RoleDispatcher, CanView: true, CanEdit: true, CanAudit: false, CanReview: false, CanBatchProcess: false, CanArchive: false},
		{Role: models.RoleManager, CanView: true, CanEdit: true, CanAudit: true, CanReview: true, CanBatchProcess: true, CanArchive: true},
	}
	for _, rp := range rolePermissions {
		var count int64
		DB.Model(&models.RolePermission{}).Where("role = ?", rp.Role).Count(&count)
		if count == 0 {
			if err := DB.Create(&rp).Error; err != nil {
				log.Printf("Failed to create role permission %s: %v", rp.Role, err)
			}
		}
	}

	batchNo := "IMP2024060001"
	var importBatch models.ImportBatch
	if err := DB.Where("batch_no = ?", batchNo).First(&importBatch).Error; err != nil {
		importBatch = models.ImportBatch{
			BatchNo:      batchNo,
			FileName:     "2024年6月线下台账导入批次1.xlsx",
			TotalCount:   10,
			SuccessCount: 8,
			FailCount:    2,
			ImportedBy:   userMap["registrar01"].ID,
			ImportedAt:   time.Date(2024, 6, 1, 10, 0, 0, 0, time.Local),
			Source:       "manual",
		}
		if err := DB.Create(&importBatch).Error; err != nil {
			log.Printf("Failed to create import batch: %v", err)
		}
	}

	now := time.Now()
	futureDeadline := now.AddDate(0, 0, 7)
	pastDeadline := now.AddDate(0, 0, -3)

	actualAmount := 2850.00
	quote1ID := uuid.New()
	quote1 := models.RepairQuote{
		ID:              quote1ID,
		QuoteNo:         "Q2024060001",
		CustomerName:    "张伟",
		Phone:           "13800138001",
		DeviceType:      "空调",
		DeviceModel:     "格力KFR-35GW",
		FaultDesc:       "空调不制冷，外机运转正常，内机无冷风输出",
		EstimatedAmount: 2850.00,
		ActualAmount:    &actualAmount,
		Status:          models.StatusPendingReview,
		Version:         1,
		CreatedBy:       userMap["registrar01"].ID,
		CurrentHandler:  &userMap["auditor01"].ID,
		IsOverdue:       false,
		EvidenceChecked: true,
		ImportBatchNo:   &batchNo,
		OfflineLedgerNo: strPtr("XZ20240601001"),
		DataSource:      "offline",
		NeedSupplement:  false,
		CreatedAt:       time.Date(2024, 6, 10, 9, 30, 0, 0, time.Local),
		UpdatedAt:       time.Date(2024, 6, 10, 14, 20, 0, 0, time.Local),
		DeadlineAt:      &futureDeadline,
	}
	var count int64
	DB.Model(&models.RepairQuote{}).Where("quote_no = ?", quote1.QuoteNo).Count(&count)
	if count == 0 {
		if err := DB.Create(&quote1).Error; err != nil {
			log.Printf("Failed to create quote Q2024060001: %v", err)
		} else {
			seedAttachmentsForQuote(quote1ID, userMap, true, true, true)
			seedProcessingRecordsForQuote1(quote1ID, userMap)
			seedAuditNotesForQuote(quote1ID, userMap["auditor01"], "金额核对一致，附件齐全，建议通过审核")
		}
	}

	quote2ID := uuid.New()
	quote2 := models.RepairQuote{
		ID:              quote2ID,
		QuoteNo:         "Q2024060002",
		CustomerName:    "李娜",
		Phone:           "13800138002",
		DeviceType:      "冰箱",
		DeviceModel:     "海尔BCD-452WDPF",
		FaultDesc:       "冰箱冷冻室温度不够低，食物无法冻结",
		EstimatedAmount: 1580.00,
		ActualAmount:    nil,
		Status:          models.StatusPendingReview,
		Version:         1,
		CreatedBy:       userMap["registrar01"].ID,
		CurrentHandler:  &userMap["auditor01"].ID,
		IsOverdue:       false,
		EvidenceChecked: false,
		NeedSupplement:  true,
		CreatedAt:       time.Date(2024, 6, 11, 10, 15, 0, 0, time.Local),
		UpdatedAt:       time.Date(2024, 6, 11, 15, 0, 0, 0, time.Local),
		DeadlineAt:      &futureDeadline,
	}
	DB.Model(&models.RepairQuote{}).Where("quote_no = ?", quote2.QuoteNo).Count(&count)
	if count == 0 {
		if err := DB.Create(&quote2).Error; err != nil {
			log.Printf("Failed to create quote Q2024060002: %v", err)
		} else {
			seedAttachmentsForQuote(quote2ID, userMap, true, true, false)
			seedProcessingRecordsForQuote2(quote2ID, userMap)
			seedAbnormalReason(quote2ID, models.AbnormalMissingMaterial, "缺少发票凭证，财务无法入账")
			seedAuditNotesForQuote(quote2ID, userMap["auditor01"], "请补充提供发票扫描件")
		}
	}

	quote3ID := uuid.New()
	quote3 := models.RepairQuote{
		ID:              quote3ID,
		QuoteNo:         "Q2024060003",
		CustomerName:    "王芳",
		Phone:           "13800138003",
		DeviceType:      "洗衣机",
		DeviceModel:     "美的MG100V11D",
		FaultDesc:       "洗衣机无法启动，按电源键无反应",
		EstimatedAmount: 980.00,
		ActualAmount:    nil,
		Status:          models.StatusPendingReview,
		Version:         1,
		CreatedBy:       userMap["registrar01"].ID,
		CurrentHandler:  &userMap["auditor01"].ID,
		IsOverdue:       true,
		EvidenceChecked: true,
		NeedSupplement:  false,
		CreatedAt:       time.Date(2024, 6, 5, 11, 0, 0, 0, time.Local),
		UpdatedAt:       time.Date(2024, 6, 6, 9, 0, 0, 0, time.Local),
		DeadlineAt:      &pastDeadline,
	}
	DB.Model(&models.RepairQuote{}).Where("quote_no = ?", quote3.QuoteNo).Count(&count)
	if count == 0 {
		if err := DB.Create(&quote3).Error; err != nil {
			log.Printf("Failed to create quote Q2024060003: %v", err)
		} else {
			seedAttachmentsForQuote(quote3ID, userMap, true, true, true)
			seedProcessingRecordsForQuote3(quote3ID, userMap)
			seedAbnormalReason(quote3ID, models.AbnormalOverdue, "已超过审核期限，请尽快处理")
			seedAuditNotesForQuote(quote3ID, userMap["manager01"], "此单已超时，请优先审核处理")
		}
	}

	quote4ID := uuid.New()
	quote4 := models.RepairQuote{
		ID:              quote4ID,
		QuoteNo:         "Q2024060004",
		CustomerName:    "刘强",
		Phone:           "13800138004",
		DeviceType:      "热水器",
		DeviceModel:     "万家乐JSQ30-16Z3",
		FaultDesc:       "热水器漏水，底部有明显水渍",
		EstimatedAmount: 680.00,
		ActualAmount:    nil,
		Status:          models.StatusReturned,
		Version:         2,
		CreatedBy:       userMap["registrar01"].ID,
		CurrentHandler:  &userMap["registrar01"].ID,
		IsOverdue:       false,
		EvidenceChecked: false,
		NeedSupplement:  true,
		CreatedAt:       time.Date(2024, 6, 8, 14, 0, 0, 0, time.Local),
		UpdatedAt:       time.Date(2024, 6, 9, 16, 30, 0, 0, time.Local),
		DeadlineAt:      &futureDeadline,
	}
	DB.Model(&models.RepairQuote{}).Where("quote_no = ?", quote4.QuoteNo).Count(&count)
	if count == 0 {
		if err := DB.Create(&quote4).Error; err != nil {
			log.Printf("Failed to create quote Q2024060004: %v", err)
		} else {
			seedAttachmentsForQuote(quote4ID, userMap, true, false, false)
			seedProcessingRecordsForQuote4(quote4ID, userMap)
			seedAbnormalReason(quote4ID, models.AbnormalEvidenceMissing, "支付凭证不清晰，故障描述不完整")
			seedAuditNotesForQuote(quote4ID, userMap["auditor01"], "退回原因：1.支付凭证照片模糊 2.故障描述不够详细 3.缺少维修现场照片")
		}
	}

	batchNo2 := "IMP2024060002"
	var importBatch2 models.ImportBatch
	if err := DB.Where("batch_no = ?", batchNo2).First(&importBatch2).Error; err != nil {
		importBatch2 = models.ImportBatch{
			BatchNo:      batchNo2,
			FileName:     "2024年6月线下台账导入批次2-重复版.xlsx",
			TotalCount:   3,
			SuccessCount: 0,
			FailCount:    3,
			ImportedBy:   userMap["registrar01"].ID,
			ImportedAt:   time.Date(2024, 6, 2, 14, 30, 0, 0, time.Local),
			Source:       "batch_retry",
		}
		if err := DB.Create(&importBatch2).Error; err != nil {
			log.Printf("Failed to create import batch 2: %v", err)
		}
	}

	quote5ID := uuid.New()
	actualAmount5 := 3200.00
	quote5 := models.RepairQuote{
		ID:              quote5ID,
		QuoteNo:         "Q2024060005",
		CustomerName:    "孙丽",
		Phone:           "13800138005",
		DeviceType:      "空调",
		DeviceModel:     "美的KFR-72LW",
		FaultDesc:       "客户报修空调不制冷，客服待核实客户信息及保修情况",
		EstimatedAmount: 3200.00,
		ActualAmount:    &actualAmount5,
		Status:          models.StatusPendingReview,
		Version:         1,
		CreatedBy:       userMap["registrar01"].ID,
		CurrentHandler:  &userMap["cs01"].ID,
		IsOverdue:       false,
		EvidenceChecked: false,
		NeedSupplement:  false,
		ImportBatchNo:   &batchNo,
		OfflineLedgerNo: strPtr("XZ20240601005"),
		DataSource:      "offline",
		CreatedAt:       time.Date(2024, 6, 12, 9, 0, 0, 0, time.Local),
		UpdatedAt:       time.Date(2024, 6, 12, 11, 30, 0, 0, time.Local),
		DeadlineAt:      &futureDeadline,
	}
	DB.Model(&models.RepairQuote{}).Where("quote_no = ?", quote5.QuoteNo).Count(&count)
	if count == 0 {
		if err := DB.Create(&quote5).Error; err != nil {
			log.Printf("Failed to create quote Q2024060005: %v", err)
		} else {
			seedAttachmentsForQuote(quote5ID, userMap, true, true, false)
			seedProcessingRecordsForQuote5(quote5ID, userMap)
		}
	}

	quote6ID := uuid.New()
	actualAmount6 := 1800.00
	quote6 := models.RepairQuote{
		ID:              quote6ID,
		QuoteNo:         "Q2024060006",
		CustomerName:    "周强",
		Phone:           "13800138006",
		DeviceType:      "冰箱",
		DeviceModel:     "容声BCD-529WD11HP",
		FaultDesc:       "冰箱不制冷，调度待安排上门维修师傅，客户急需处理",
		EstimatedAmount: 1800.00,
		ActualAmount:    &actualAmount6,
		Status:          models.StatusPendingReview,
		Version:         1,
		CreatedBy:       userMap["registrar01"].ID,
		CurrentHandler:  &userMap["dispatcher01"].ID,
		IsOverdue:       false,
		EvidenceChecked: true,
		NeedSupplement:  false,
		ImportBatchNo:   &batchNo,
		OfflineLedgerNo: strPtr("XZ20240601006"),
		DataSource:      "offline",
		CreatedAt:       time.Date(2024, 6, 12, 10, 0, 0, 0, time.Local),
		UpdatedAt:       time.Date(2024, 6, 12, 13, 0, 0, 0, time.Local),
		DeadlineAt:      &futureDeadline,
	}
	DB.Model(&models.RepairQuote{}).Where("quote_no = ?", quote6.QuoteNo).Count(&count)
	if count == 0 {
		if err := DB.Create(&quote6).Error; err != nil {
			log.Printf("Failed to create quote Q2024060006: %v", err)
		} else {
			seedAttachmentsForQuote(quote6ID, userMap, true, true, true)
			seedProcessingRecordsForQuote6(quote6ID, userMap)
		}
	}

	quote7ID := uuid.New()
	actualAmount7 := 4500.00
	quote7 := models.RepairQuote{
		ID:              quote7ID,
		QuoteNo:         "Q2024060007",
		CustomerName:    "吴敏",
		Phone:           "13800138007",
		DeviceType:      "洗衣机",
		DeviceModel:     "小天鹅TG100V868WMADY",
		FaultDesc:       "洗衣机脱水时异响严重，已审核通过待复核归档",
		EstimatedAmount: 4500.00,
		ActualAmount:    &actualAmount7,
		Status:          models.StatusAudited,
		Version:         2,
		CreatedBy:       userMap["registrar01"].ID,
		CurrentHandler:  &userMap["reviewer01"].ID,
		IsOverdue:       false,
		EvidenceChecked: true,
		NeedSupplement:  false,
		CreatedAt:       time.Date(2024, 6, 10, 14, 0, 0, 0, time.Local),
		UpdatedAt:       time.Date(2024, 6, 11, 16, 0, 0, 0, time.Local),
		DeadlineAt:      &futureDeadline,
	}
	DB.Model(&models.RepairQuote{}).Where("quote_no = ?", quote7.QuoteNo).Count(&count)
	if count == 0 {
		if err := DB.Create(&quote7).Error; err != nil {
			log.Printf("Failed to create quote Q2024060007: %v", err)
		} else {
			seedAttachmentsForQuote(quote7ID, userMap, true, true, true)
			seedProcessingRecordsForQuote7(quote7ID, userMap)
			seedAuditNotesForQuote7(quote7ID, userMap["auditor01"])
		}
	}

	quote8ID := uuid.New()
	actualAmount8 := 2200.00
	quote8 := models.RepairQuote{
		ID:                 quote8ID,
		QuoteNo:            "Q2024060008",
		CustomerName:       "郑华",
		Phone:              "13800138008",
		DeviceType:         "热水器",
		DeviceModel:        "林内JSQ26-C05",
		FaultDesc:          "热水器无法点火，此单已存在线上来源，离线导入冲突样例",
		EstimatedAmount:    2200.00,
		ActualAmount:       &actualAmount8,
		Status:             models.StatusPendingReview,
		Version:            1,
		CreatedBy:          userMap["registrar01"].ID,
		CurrentHandler:     &userMap["auditor01"].ID,
		IsOverdue:          false,
		EvidenceChecked:    false,
		NeedSupplement:     false,
		OfflineLedgerNo:    strPtr("XZ20240601008"),
		DataSource:         "online",
		HasOnlineConflict:  true,
		CreatedAt:          time.Date(2024, 6, 8, 15, 0, 0, 0, time.Local),
		UpdatedAt:          time.Date(2024, 6, 9, 10, 0, 0, 0, time.Local),
		DeadlineAt:         &futureDeadline,
	}
	DB.Model(&models.RepairQuote{}).Where("quote_no = ?", quote8.QuoteNo).Count(&count)
	if count == 0 {
		if err := DB.Create(&quote8).Error; err != nil {
			log.Printf("Failed to create quote Q2024060008: %v", err)
		} else {
			seedAttachmentsForQuote(quote8ID, userMap, true, true, true)
			seedAbnormalReason(quote8ID, models.AbnormalStateConflict, "此离线台账号已存在线上单据，禁止覆盖导入")
			seedAuditNotesForQuote(quote8ID, userMap["registrar01"], "导入冲突拦截：XZ20240601008 已为线上来源单据")
		}
	}

	quote9ID := uuid.New()
	actualAmount9 := 3600.00
	quote9 := models.RepairQuote{
		ID:              quote9ID,
		QuoteNo:         "Q2024060009",
		CustomerName:    "冯磊",
		Phone:           "13800138009",
		DeviceType:      "空调",
		DeviceModel:     "海尔KFR-50LW",
		FaultDesc:       "空调外机噪音大，之前已成功导入，再次导入被拦截的重复样例",
		EstimatedAmount: 3600.00,
		ActualAmount:    &actualAmount9,
		Status:          models.StatusAudited,
		Version:         2,
		CreatedBy:       userMap["registrar01"].ID,
		CurrentHandler:  &userMap["reviewer01"].ID,
		IsOverdue:       false,
		EvidenceChecked: true,
		NeedSupplement:  false,
		ImportBatchNo:   &batchNo,
		OfflineLedgerNo: strPtr("XZ20240601009"),
		DataSource:      "import",
		CreatedAt:       time.Date(2024, 6, 9, 9, 0, 0, 0, time.Local),
		UpdatedAt:       time.Date(2024, 6, 10, 14, 0, 0, 0, time.Local),
		DeadlineAt:      &futureDeadline,
	}
	DB.Model(&models.RepairQuote{}).Where("quote_no = ?", quote9.QuoteNo).Count(&count)
	if count == 0 {
		if err := DB.Create(&quote9).Error; err != nil {
			log.Printf("Failed to create quote Q2024060009: %v", err)
		} else {
			seedAttachmentsForQuote(quote9ID, userMap, true, true, true)
			seedProcessingRecordsForQuote9(quote9ID, userMap)
			seedAbnormalReason(quote9ID, models.AbnormalDuplicateSubmit, "此离线台账号已导入，禁止重复覆盖")
			seedAuditNotesForQuote(quote9ID, userMap["registrar01"], "重复导入拦截：XZ20240601009 已在 IMP2024060001 批次导入")
		}
	}

	log.Println("Database seeding completed successfully")
	return nil
}

func seedUserMap(userMap *map[string]*models.User) error {
	var users []models.User
	if err := DB.Find(&users).Error; err != nil {
		return err
	}
	*userMap = make(map[string]*models.User)
	for i := range users {
		(*userMap)[users[i].Username] = &users[i]
	}
	return nil
}

func seedAttachmentsForQuote(quoteID uuid.UUID, userMap map[string]*models.User, hasQuote, hasPayment, hasInvoice bool) {
	uploadTime := time.Date(2024, 6, 10, 10, 0, 0, 0, time.Local)
	if hasQuote {
		DB.Create(&models.QuoteAttachment{
			QuoteID:    quoteID,
			Type:       models.AttachmentQuoteConfirm,
			FileName:   "报价确认单.pdf",
			FilePath:   "/uploads/quotes/" + quoteID.String() + "/quote_confirm.pdf",
			FileSize:   156000,
			UploadedBy: userMap["registrar01"].ID,
			UploadedAt: uploadTime,
		})
	}
	if hasPayment {
		DB.Create(&models.QuoteAttachment{
			QuoteID:    quoteID,
			Type:       models.AttachmentPayment,
			FileName:   "支付凭证.jpg",
			FilePath:   "/uploads/quotes/" + quoteID.String() + "/payment.jpg",
			FileSize:   245000,
			UploadedBy: userMap["cs01"].ID,
			UploadedAt: uploadTime.Add(time.Hour),
		})
	}
	if hasInvoice {
		DB.Create(&models.QuoteAttachment{
			QuoteID:    quoteID,
			Type:       models.AttachmentInvoice,
			FileName:   "发票.pdf",
			FilePath:   "/uploads/quotes/" + quoteID.String() + "/invoice.pdf",
			FileSize:   89000,
			UploadedBy: userMap["cs01"].ID,
			UploadedAt: uploadTime.Add(2 * time.Hour),
		})
	}
}

func seedProcessingRecordsForQuote1(quoteID uuid.UUID, userMap map[string]*models.User) {
	records := []models.ProcessingRecord{
		{
			QuoteID:      quoteID,
			OperatorID:   userMap["registrar01"].ID,
			OperatorName: userMap["registrar01"].Name,
			OperatorRole: userMap["registrar01"].Role,
			FromStatus:   "",
			ToStatus:     models.StatusPendingReview,
			Action:       "create",
			Remark:       "新建维修报价单，信息填写完整",
			CreatedAt:    time.Date(2024, 6, 10, 9, 30, 0, 0, time.Local),
		},
		{
			QuoteID:      quoteID,
			OperatorID:   userMap["registrar01"].ID,
			OperatorName: userMap["registrar01"].Name,
			OperatorRole: userMap["registrar01"].Role,
			FromStatus:   models.StatusPendingReview,
			ToStatus:     models.StatusPendingReview,
			Action:       "upload_evidence",
			Remark:       "上传报价确认单、支付凭证、发票",
			CreatedAt:    time.Date(2024, 6, 10, 11, 0, 0, 0, time.Local),
		},
		{
			QuoteID:      quoteID,
			OperatorID:   userMap["cs01"].ID,
			OperatorName: userMap["cs01"].Name,
			OperatorRole: userMap["cs01"].Role,
			FromStatus:   models.StatusPendingReview,
			ToStatus:     models.StatusPendingReview,
			Action:       "verify_amount",
			Remark:       "客服核实客户已支付，金额与报价一致",
			CreatedAt:    time.Date(2024, 6, 10, 14, 20, 0, 0, time.Local),
		},
	}
	for _, r := range records {
		DB.Create(&r)
	}
}

func seedProcessingRecordsForQuote2(quoteID uuid.UUID, userMap map[string]*models.User) {
	records := []models.ProcessingRecord{
		{
			QuoteID:      quoteID,
			OperatorID:   userMap["registrar01"].ID,
			OperatorName: userMap["registrar01"].Name,
			OperatorRole: userMap["registrar01"].Role,
			FromStatus:   "",
			ToStatus:     models.StatusPendingReview,
			Action:       "create",
			Remark:       "新建维修报价单",
			CreatedAt:    time.Date(2024, 6, 11, 10, 15, 0, 0, time.Local),
		},
		{
			QuoteID:      quoteID,
			OperatorID:   userMap["registrar01"].ID,
			OperatorName: userMap["registrar01"].Name,
			OperatorRole: userMap["registrar01"].Role,
			FromStatus:   models.StatusPendingReview,
			ToStatus:     models.StatusPendingReview,
			Action:       "upload_evidence",
			Remark:       "上传报价确认单和支付凭证，发票暂未获取",
			CreatedAt:    time.Date(2024, 6, 11, 12, 0, 0, 0, time.Local),
		},
		{
			QuoteID:          quoteID,
			OperatorID:       userMap["auditor01"].ID,
			OperatorName:     userMap["auditor01"].Name,
			OperatorRole:     userMap["auditor01"].Role,
			FromStatus:       models.StatusPendingReview,
			ToStatus:         models.StatusPendingReview,
			Action:           "mark_supplement",
			SupplementReason: "缺少发票凭证",
			CreatedAt:        time.Date(2024, 6, 11, 15, 0, 0, 0, time.Local),
		},
	}
	for _, r := range records {
		DB.Create(&r)
	}
}

func seedProcessingRecordsForQuote3(quoteID uuid.UUID, userMap map[string]*models.User) {
	records := []models.ProcessingRecord{
		{
			QuoteID:      quoteID,
			OperatorID:   userMap["registrar01"].ID,
			OperatorName: userMap["registrar01"].Name,
			OperatorRole: userMap["registrar01"].Role,
			FromStatus:   "",
			ToStatus:     models.StatusPendingReview,
			Action:       "create",
			Remark:       "新建维修报价单",
			CreatedAt:    time.Date(2024, 6, 5, 11, 0, 0, 0, time.Local),
		},
		{
			QuoteID:      quoteID,
			OperatorID:   userMap["cs01"].ID,
			OperatorName: userMap["cs01"].Name,
			OperatorRole: userMap["cs01"].Role,
			FromStatus:   models.StatusPendingReview,
			ToStatus:     models.StatusPendingReview,
			Action:       "upload_evidence",
			Remark:       "客户补交支付凭证和发票",
			CreatedAt:    time.Date(2024, 6, 6, 9, 0, 0, 0, time.Local),
		},
	}
	for _, r := range records {
		DB.Create(&r)
	}
}

func seedProcessingRecordsForQuote4(quoteID uuid.UUID, userMap map[string]*models.User) {
	records := []models.ProcessingRecord{
		{
			QuoteID:      quoteID,
			OperatorID:   userMap["registrar01"].ID,
			OperatorName: userMap["registrar01"].Name,
			OperatorRole: userMap["registrar01"].Role,
			FromStatus:   "",
			ToStatus:     models.StatusPendingReview,
			Action:       "create",
			Remark:       "新建维修报价单",
			CreatedAt:    time.Date(2024, 6, 8, 14, 0, 0, 0, time.Local),
		},
		{
			QuoteID:      quoteID,
			OperatorID:   userMap["registrar01"].ID,
			OperatorName: userMap["registrar01"].Name,
			OperatorRole: userMap["registrar01"].Role,
			FromStatus:   models.StatusPendingReview,
			ToStatus:     models.StatusPendingReview,
			Action:       "submit",
			Remark:       "提交审核",
			CreatedAt:    time.Date(2024, 6, 8, 16, 0, 0, 0, time.Local),
		},
		{
			QuoteID:               quoteID,
			OperatorID:            userMap["auditor01"].ID,
			OperatorName:          userMap["auditor01"].Name,
			OperatorRole:          userMap["auditor01"].Role,
			FromStatus:            models.StatusPendingReview,
			ToStatus:              models.StatusReturned,
			Action:                "return",
			ReturnOpinion:         "1.支付凭证照片模糊无法辨认 2.故障描述不够详细，需补充具体故障现象 3.缺少维修现场照片",
			PreviousHandlerResult: "登记员提交的材料不完整，信息不够详细",
			CreatedAt:             time.Date(2024, 6, 9, 16, 30, 0, 0, time.Local),
		},
	}
	for _, r := range records {
		DB.Create(&r)
	}
}

func seedProcessingRecordsForQuote5(quoteID uuid.UUID, userMap map[string]*models.User) {
	records := []models.ProcessingRecord{
		{
			QuoteID:      quoteID,
			OperatorID:   userMap["registrar01"].ID,
			OperatorName: userMap["registrar01"].Name,
			OperatorRole: userMap["registrar01"].Role,
			FromStatus:   "",
			ToStatus:     models.StatusPendingReview,
			Action:       "create",
			Remark:       "新建维修报价单，转客服核实客户信息",
			CreatedAt:    time.Date(2024, 6, 12, 9, 0, 0, 0, time.Local),
		},
		{
			QuoteID:      quoteID,
			OperatorID:   userMap["cs01"].ID,
			OperatorName: userMap["cs01"].Name,
			OperatorRole: userMap["cs01"].Role,
			FromStatus:   models.StatusPendingReview,
			ToStatus:     models.StatusPendingReview,
			Action:       "verify_info",
			Remark:       "客服已联系客户核实信息，客户信息正确，保修期内",
			CreatedAt:    time.Date(2024, 6, 12, 10, 0, 0, 0, time.Local),
		},
		{
			QuoteID:      quoteID,
			OperatorID:   userMap["cs01"].ID,
			OperatorName: userMap["cs01"].Name,
			OperatorRole: userMap["cs01"].Role,
			FromStatus:   models.StatusPendingReview,
			ToStatus:     models.StatusPendingReview,
			Action:       "upload_evidence",
			Remark:       "客服上传支付凭证，报价确认单已有，发票待补",
			CreatedAt:    time.Date(2024, 6, 12, 11, 30, 0, 0, time.Local),
		},
	}
	for _, r := range records {
		DB.Create(&r)
	}
}

func seedProcessingRecordsForQuote6(quoteID uuid.UUID, userMap map[string]*models.User) {
	records := []models.ProcessingRecord{
		{
			QuoteID:      quoteID,
			OperatorID:   userMap["registrar01"].ID,
			OperatorName: userMap["registrar01"].Name,
			OperatorRole: userMap["registrar01"].Role,
			FromStatus:   "",
			ToStatus:     models.StatusPendingReview,
			Action:       "create",
			Remark:       "新建维修报价单，转调度安排师傅",
			CreatedAt:    time.Date(2024, 6, 12, 10, 0, 0, 0, time.Local),
		},
		{
			QuoteID:      quoteID,
			OperatorID:   userMap["dispatcher01"].ID,
			OperatorName: userMap["dispatcher01"].Name,
			OperatorRole: userMap["dispatcher01"].Role,
			FromStatus:   models.StatusPendingReview,
			ToStatus:     models.StatusPendingReview,
			Action:       "dispatch_receive",
			Remark:       "调度收到单据，正在联系合适的维修师傅",
			CreatedAt:    time.Date(2024, 6, 12, 11, 0, 0, 0, time.Local),
		},
		{
			QuoteID:      quoteID,
			OperatorID:   userMap["dispatcher01"].ID,
			OperatorName: userMap["dispatcher01"].Name,
			OperatorRole: userMap["dispatcher01"].Role,
			FromStatus:   models.StatusPendingReview,
			ToStatus:     models.StatusPendingReview,
			Action:       "await_confirm",
			Remark:       "已联系李师傅，等待确认上门时间，预计明天上午",
			CreatedAt:    time.Date(2024, 6, 12, 13, 0, 0, 0, time.Local),
		},
	}
	for _, r := range records {
		DB.Create(&r)
	}
}

func seedProcessingRecordsForQuote7(quoteID uuid.UUID, userMap map[string]*models.User) {
	records := []models.ProcessingRecord{
		{
			QuoteID:      quoteID,
			OperatorID:   userMap["registrar01"].ID,
			OperatorName: userMap["registrar01"].Name,
			OperatorRole: userMap["registrar01"].Role,
			FromStatus:   "",
			ToStatus:     models.StatusPendingReview,
			Action:       "create",
			Remark:       "新建维修报价单，信息填写完整",
			CreatedAt:    time.Date(2024, 6, 10, 14, 0, 0, 0, time.Local),
		},
		{
			QuoteID:               quoteID,
			OperatorID:            userMap["auditor01"].ID,
			OperatorName:          userMap["auditor01"].Name,
			OperatorRole:          userMap["auditor01"].Role,
			FromStatus:            models.StatusPendingReview,
			ToStatus:              models.StatusAudited,
			Action:                "audit_pass",
			Remark:                "审核通过，信息完整，金额一致",
			EvidenceCheckResult:   "all evidence verified",
			PreviousHandlerResult: "登记员提交的材料完整，审核通过",
			CreatedAt:             time.Date(2024, 6, 11, 16, 0, 0, 0, time.Local),
		},
	}
	for _, r := range records {
		DB.Create(&r)
	}
}

func seedProcessingRecordsForQuote9(quoteID uuid.UUID, userMap map[string]*models.User) {
	records := []models.ProcessingRecord{
		{
			QuoteID:      quoteID,
			OperatorID:   userMap["registrar01"].ID,
			OperatorName: userMap["registrar01"].Name,
			OperatorRole: userMap["registrar01"].Role,
			FromStatus:   "",
			ToStatus:     models.StatusPendingReview,
			Action:       "import",
			Remark:       "导入来源: manual, 离线台账号: XZ20240601009",
			CreatedAt:    time.Date(2024, 6, 9, 9, 0, 0, 0, time.Local),
		},
		{
			QuoteID:               quoteID,
			OperatorID:            userMap["auditor01"].ID,
			OperatorName:          userMap["auditor01"].Name,
			OperatorRole:          userMap["auditor01"].Role,
			FromStatus:            models.StatusPendingReview,
			ToStatus:              models.StatusAudited,
			Action:                "audit_pass",
			Remark:                "审核通过，信息完整",
			EvidenceCheckResult:   "all evidence verified",
			PreviousHandlerResult: "导入的材料完整，审核通过",
			CreatedAt:             time.Date(2024, 6, 10, 14, 0, 0, 0, time.Local),
		},
	}
	for _, r := range records {
		DB.Create(&r)
	}
}

func seedAuditNotesForQuote7(quoteID uuid.UUID, user *models.User) {
	DB.Create(&models.AuditNote{
		QuoteID:      quoteID,
		OperatorID:   user.ID,
		OperatorName: user.Name,
		Content:      "审核通过，信息完整，附件齐全（报价确认单、支付凭证、发票），金额一致",
		CreatedAt:    time.Date(2024, 6, 11, 16, 0, 0, 0, time.Local),
	})
}

func seedAuditNotesForQuote(quoteID uuid.UUID, user *models.User, content string) {
	DB.Create(&models.AuditNote{
		QuoteID:      quoteID,
		OperatorID:   user.ID,
		OperatorName: user.Name,
		Content:      content,
		CreatedAt:    time.Date(2024, 6, 12, 10, 0, 0, 0, time.Local),
	})
}

func seedAbnormalReason(quoteID uuid.UUID, abnormalType models.AbnormalType, description string) {
	DB.Create(&models.AbnormalReason{
		QuoteID:     quoteID,
		Type:        abnormalType,
		Description: description,
		Resolved:    false,
		CreatedAt:   time.Date(2024, 6, 12, 10, 0, 0, 0, time.Local),
	})
}

func strPtr(s string) *string {
	return &s
}
