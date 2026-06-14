package seed

import (
	"fmt"
	"log"
	"time"

	"knowledge-revision/models"
	"knowledge-revision/utils"

	"gorm.io/gorm"
)

func SeedAll(db *gorm.DB) error {
	log.Println("Starting database migration...")

	err := db.AutoMigrate(
		&models.User{},
		&models.KnowledgeRevision{},
		&models.Attachment{},
		&models.ProcessingRecord{},
		&models.AuditLog{},
		&models.ExceptionLog{},
		&models.BatchImport{},
		&models.BatchImportItem{},
		&models.BatchOperation{},
		&models.BatchOperationItem{},
	)
	if err != nil {
		return fmt.Errorf("migration failed: %w", err)
	}
	log.Println("Database migration completed")

	if err := seedUsers(db); err != nil {
		return err
	}
	if err := seedKnowledgeRevisions(db); err != nil {
		return err
	}
	if err := seedBatchData(db); err != nil {
		return err
	}
	if err := seedExceptionLogs(db); err != nil {
		return err
	}

	log.Println("All seed data completed")
	return nil
}

func seedUsers(db *gorm.DB) error {
	var count int64
	db.Model(&models.User{}).Count(&count)
	if count > 0 {
		log.Println("Users already exist, skipping")
		return nil
	}

	users := []models.User{
		{
			Username: "cs001",
			Password: utils.HashPassword("123456"),
			Name:     "张客服",
			Role:     models.RoleCustomerService,
			Status:   "active",
		},
		{
			Username: "cs002",
			Password: utils.HashPassword("123456"),
			Name:     "李客服",
			Role:     models.RoleCustomerService,
			Status:   "active",
		},
		{
			Username: "qs001",
			Password: utils.HashPassword("123456"),
			Name:     "王质检",
			Role:     models.RoleQualitySupervisor,
			Status:   "active",
		},
		{
			Username: "sm001",
			Password: utils.HashPassword("123456"),
			Name:     "赵经理",
			Role:     models.RoleServiceManager,
			Status:   "active",
		},
	}

	for _, u := range users {
		if err := db.Create(&u).Error; err != nil {
			return fmt.Errorf("create user %s failed: %w", u.Username, err)
		}
	}
	log.Println("Users seeded successfully")
	return nil
}

func seedKnowledgeRevisions(db *gorm.DB) error {
	var count int64
	db.Model(&models.KnowledgeRevision{}).Count(&count)
	if count > 0 {
		log.Println("Knowledge revisions already exist, skipping")
		return nil
	}

	now := time.Now()

	revisions := []models.KnowledgeRevision{
		{
			RevisionNo:      "KD202406010001",
			Title:           "【正常流转】产品退换货流程更新",
			Category:        "售后服务",
			Description:     "根据最新政策更新退换货流程，从7天无理由延长至15天。",
			Status:          models.StatusConfirmPending,
			Source:          models.SourceSingle,
			CurrentHandler:  "sm001",
			Version:         4,
			Priority:        "high",
			FeedbackContent: "已核实最新退换货政策文件，确认15天无理由退换。附政策扫描件。",
			FeedbackBy:      "cs001",
			FeedbackAt:      ptrTime(now.AddDate(0, 0, -3)),
			FeedbackEvidence: "退换货政策2024版.pdf",
			RevisionContent: "已更新知识库第3章第2节，将7天改为15天，补充特殊商品除外条款。",
			RevisionBy:      "qs001",
			RevisionAt:      ptrTime(now.AddDate(0, 0, -1)),
			RevisionEvidence: "知识库修订对比表.xlsx",
			LastOpinion:     "修订完成，提交发布确认",
			LastOperator:    "qs001",
			LastOperateAt:   ptrTime(now.AddDate(0, 0, -1)),
		},
		{
			RevisionNo:      "KD202406020002",
			Title:           "【缺材料】会员积分兑换规则咨询",
			Category:        "会员服务",
			Description:     "客户咨询会员积分兑换规则，需要补充最新的积分兑换比例和限制条件。",
			Status:          models.StatusFeedbackPending,
			Source:          models.SourceSingle,
			CurrentHandler:  "cs001",
			Version:         1,
			Priority:        "medium",
			LastOpinion:     "请客服坐席补充积分兑换的具体证据材料",
			LastOperator:    "qs001",
			LastOperateAt:   ptrTime(now.AddDate(0, 0, -2)),
			ExceptionReason: "缺少积分兑换比例的官方文件作为证据",
		},
		{
			RevisionNo:      "KD202405200003",
			Title:           "【超时逾期】物流配送时效说明",
			Category:        "物流配送",
			Description:     "偏远地区配送时效需要更新，部分地区配送时间延长。",
			Status:          models.StatusRevisionPending,
			Source:          models.SourceSingle,
			CurrentHandler:  "qs001",
			Version:         2,
			Priority:        "low",
			Deadline:        ptrTime(now.AddDate(0, 0, -5)),
			IsOverdue:       true,
			FeedbackContent: "已收集各地区物流配送数据，偏远地区平均延迟2-3天。",
			FeedbackBy:      "cs002",
			FeedbackAt:      ptrTime(now.AddDate(0, 0, -10)),
			FeedbackEvidence: "物流时效统计表.csv",
			LastOpinion:     "已派发内容修订，请尽快处理，已逾期",
			LastOperator:    "qs001",
			LastOperateAt:   ptrTime(now.AddDate(0, 0, -7)),
		},
		{
			RevisionNo:      "KD202406050004",
			Title:           "【退回补正】发票开具规范修订",
			Category:        "财务管理",
			Description:     "更新发票开具的规范要求，包括电子发票和纸质发票的区别。",
			Status:          models.StatusReturned,
			Source:          models.SourceSingle,
			CurrentHandler:  "qs001",
			Version:         3,
			Priority:        "high",
			FeedbackContent: "已整理发票开具的基本流程和所需资料。",
			FeedbackBy:      "cs001",
			FeedbackAt:      ptrTime(now.AddDate(0, 0, -5)),
			RevisionContent: "初稿已完成，涵盖电子发票和纸质发票两种类型。",
			RevisionBy:      "qs001",
			RevisionAt:      ptrTime(now.AddDate(0, 0, -2)),
			LastOpinion:     "退回原因：缺少增值税专用发票的特殊规定，请补充后重新提交",
			LastOperator:    "sm001",
			LastOperateAt:   ptrTime(now.AddDate(0, 0, -1)),
			ExceptionReason: "内容修订不完整，缺少专票相关规定",
		},
		{
			RevisionNo:      "KD202406100005",
			Title:           "待派发：新增会员等级权益",
			Category:        "会员服务",
			Description:     "新增钻石会员等级，包含专属客服、免费上门取件等权益。",
			Status:          models.StatusPendingDispatch,
			Source:          models.SourceSingle,
			Version:         1,
			Priority:        "high",
			LastOpinion:     "新登记，待派发",
			LastOperator:    "qs001",
			LastOperateAt:   ptrTime(now.AddDate(0, 0, 0)),
		},
		{
			RevisionNo:      "KD202406080006",
			Title:           "【已关闭】商品详情页规格参数更新",
			Category:        "产品信息",
			Description:     "更新手机类商品的详细规格参数表。",
			Status:          models.StatusClosed,
			Source:          models.SourceSingle,
			CurrentHandler:  "",
			Version:         5,
			Priority:        "medium",
			FeedbackContent: "已核实手机产品规格参数，与官方网站数据一致。",
			FeedbackBy:      "cs002",
			FeedbackAt:      ptrTime(now.AddDate(0, 0, -10)),
			RevisionContent: "已更新所有手机型号的规格参数，包括屏幕、处理器、电池等。",
			RevisionBy:      "qs001",
			RevisionAt:      ptrTime(now.AddDate(0, 0, -8)),
			ConfirmRemark:   "参数准确无误，同意发布",
			ConfirmBy:       "sm001",
			ConfirmAt:       ptrTime(now.AddDate(0, 0, -5)),
			LastOpinion:     "已发布归档",
			LastOperator:    "sm001",
			LastOperateAt:   ptrTime(now.AddDate(0, 0, -5)),
		},
		{
			RevisionNo:      "PI20240610006",
			Title:           "批量导入-新品上架知识更新（已重试）",
			Category:        "产品知识",
			Description:     "新品上架 FAQ 模板（初次导入失败，已重试成功）",
			Status:          models.StatusPendingDispatch,
			Source:          models.SourceBatch,
			BatchNo:         "BATCH20240610001",
			CurrentHandler:  "",
			Version:         1,
			Priority:        "medium",
			LastOpinion:     "重试批量导入成功",
			LastOperator:    "qs001",
			LastOperateAt:   ptrTime(now.AddDate(0, 0, -1)),
		},
	}

	for i := range revisions {
		if err := db.Create(&revisions[i]).Error; err != nil {
			return fmt.Errorf("create revision %s failed: %w", revisions[i].RevisionNo, err)
		}
	}

	if err := seedProcessingRecords(db); err != nil {
		return err
	}
	if err := seedAttachments(db); err != nil {
		return err
	}
	if err := seedAuditLogs(db); err != nil {
		return err
	}

	log.Println("Knowledge revisions seeded successfully")
	return nil
}

func seedProcessingRecords(db *gorm.DB) error {
	var revisions []models.KnowledgeRevision
	db.Find(&revisions)

	revisionMap := make(map[string]uint)
	for _, r := range revisions {
		revisionMap[r.RevisionNo] = r.ID
	}

	now := time.Now()

	records := []models.ProcessingRecord{
		{
			RevisionID:   revisionMap["KD202406010001"],
			Action:       models.ActionCreate,
			FromStatus:   "",
			ToStatus:     models.StatusPendingDispatch,
			Operator:     "qs001",
			OperatorName: "王质检",
			Opinion:      "新建知识修订单",
			Version:      1,
		},
		{
			RevisionID:   revisionMap["KD202406010001"],
			Action:       models.ActionDispatch,
			FromStatus:   models.StatusPendingDispatch,
			ToStatus:     models.StatusFeedbackPending,
			Operator:     "qs001",
			OperatorName: "王质检",
			Opinion:      "派发至客服坐席处理",
			Version:      1,
		},
		{
			RevisionID:   revisionMap["KD202406010001"],
			Action:       models.ActionFeedbackSubmit,
			FromStatus:   models.StatusFeedbackPending,
			ToStatus:     models.StatusFeedbackDone,
			Operator:     "cs001",
			OperatorName: "张客服",
			Opinion:      "已完成知识库反馈，附政策文件",
			Evidence:     "退换货政策2024版.pdf",
			Version:      2,
		},
		{
			RevisionID:   revisionMap["KD202406010001"],
			Action:       models.ActionDispatch,
			FromStatus:   models.StatusFeedbackDone,
			ToStatus:     models.StatusRevisionPending,
			Operator:     "qs001",
			OperatorName: "王质检",
			Opinion:      "派发至质检主管进行内容修订",
			Version:      2,
		},
		{
			RevisionID:   revisionMap["KD202406010001"],
			Action:       models.ActionRevisionSubmit,
			FromStatus:   models.StatusRevisionPending,
			ToStatus:     models.StatusRevisionDone,
			Operator:     "qs001",
			OperatorName: "王质检",
			Opinion:      "已完成内容修订",
			Evidence:     "知识库修订对比表.xlsx",
			Version:      3,
		},
		{
			RevisionID:   revisionMap["KD202406010001"],
			Action:       models.ActionDispatch,
			FromStatus:   models.StatusRevisionDone,
			ToStatus:     models.StatusConfirmPending,
			Operator:     "qs001",
			OperatorName: "王质检",
			Opinion:      "提交客服经理发布确认",
			Version:      3,
		},
		{
			RevisionID:   revisionMap["KD202406020002"],
			Action:       models.ActionCreate,
			ToStatus:     models.StatusPendingDispatch,
			Operator:     "qs001",
			OperatorName: "王质检",
			Opinion:      "新建知识修订单",
			Version:      1,
		},
		{
			RevisionID:   revisionMap["KD202406020002"],
			Action:       models.ActionDispatch,
			FromStatus:   models.StatusPendingDispatch,
			ToStatus:     models.StatusFeedbackPending,
			Operator:     "qs001",
			OperatorName: "王质检",
			Opinion:      "派发至客服坐席，请注意补充完整证据材料",
			Version:      1,
		},
		{
			RevisionID:   revisionMap["KD202405200003"],
			Action:       models.ActionCreate,
			ToStatus:     models.StatusPendingDispatch,
			Operator:     "qs001",
			OperatorName: "王质检",
			Opinion:      "新建知识修订单",
			Version:      1,
		},
		{
			RevisionID:   revisionMap["KD202405200003"],
			Action:       models.ActionDispatch,
			FromStatus:   models.StatusPendingDispatch,
			ToStatus:     models.StatusFeedbackPending,
			Operator:     "qs001",
			OperatorName: "王质检",
			Opinion:      "派发至客服坐席",
			Version:      1,
		},
		{
			RevisionID:   revisionMap["KD202405200003"],
			Action:       models.ActionFeedbackSubmit,
			FromStatus:   models.StatusFeedbackPending,
			ToStatus:     models.StatusFeedbackDone,
			Operator:     "cs002",
			OperatorName: "李客服",
			Opinion:      "已完成反馈，数据来源物流系统",
			Evidence:     "物流时效统计表.csv",
			Version:      2,
		},
		{
			RevisionID:   revisionMap["KD202405200003"],
			Action:       models.ActionDispatch,
			FromStatus:   models.StatusFeedbackDone,
			ToStatus:     models.StatusRevisionPending,
			Operator:     "qs001",
			OperatorName: "王质检",
			Opinion:      "派发内容修订，注意 deadline",
			Version:      2,
		},
		{
			RevisionID:   revisionMap["KD202406050004"],
			Action:       models.ActionCreate,
			ToStatus:     models.StatusPendingDispatch,
			Operator:     "qs001",
			OperatorName: "王质检",
			Opinion:      "新建知识修订单",
			Version:      1,
		},
		{
			RevisionID:   revisionMap["KD202406050004"],
			Action:       models.ActionDispatch,
			FromStatus:   models.StatusPendingDispatch,
			ToStatus:     models.StatusFeedbackPending,
			Operator:     "qs001",
			OperatorName: "王质检",
			Opinion:      "派发反馈",
			Version:      1,
		},
		{
			RevisionID:   revisionMap["KD202406050004"],
			Action:       models.ActionFeedbackSubmit,
			FromStatus:   models.StatusFeedbackPending,
			ToStatus:     models.StatusFeedbackDone,
			Operator:     "cs001",
			OperatorName: "张客服",
			Opinion:      "已提交反馈",
			Evidence:     "发票管理办法.pdf",
			Version:      2,
		},
		{
			RevisionID:   revisionMap["KD202406050004"],
			Action:       models.ActionDispatch,
			FromStatus:   models.StatusFeedbackDone,
			ToStatus:     models.StatusRevisionPending,
			Operator:     "qs001",
			OperatorName: "王质检",
			Opinion:      "派发修订",
			Version:      2,
		},
		{
			RevisionID:   revisionMap["KD202406050004"],
			Action:       models.ActionRevisionSubmit,
			FromStatus:   models.StatusRevisionPending,
			ToStatus:     models.StatusRevisionDone,
			Operator:     "qs001",
			OperatorName: "王质检",
			Opinion:      "已提交修订初稿",
			Version:      3,
		},
		{
			RevisionID:   revisionMap["KD202406050004"],
			Action:       models.ActionDispatch,
			FromStatus:   models.StatusRevisionDone,
			ToStatus:     models.StatusConfirmPending,
			Operator:     "qs001",
			OperatorName: "王质检",
			Opinion:      "提交确认",
			Version:      3,
		},
		{
			RevisionID:   revisionMap["KD202406050004"],
			Action:       models.ActionReturn,
			FromStatus:   models.StatusConfirmPending,
			ToStatus:     models.StatusReturned,
			Operator:     "sm001",
			OperatorName: "赵经理",
			Opinion:      "退回：缺少增值税专用发票相关规定",
			Evidence:     "审批意见单.docx",
			Version:      3,
		},
	}

	for i := range records {
		offset := len(records) - i
		records[i].CreatedAt = now.AddDate(0, 0, -offset/2)
	}

	for _, r := range records {
		if err := db.Create(&r).Error; err != nil {
			return fmt.Errorf("create processing record failed: %w", err)
		}
	}

	log.Println("Processing records seeded successfully")
	return nil
}

func seedAttachments(db *gorm.DB) error {
	var revisions []models.KnowledgeRevision
	db.Find(&revisions)

	revisionMap := make(map[string]uint)
	for _, r := range revisions {
		revisionMap[r.RevisionNo] = r.ID
	}

	attachments := []models.Attachment{
		{
			RevisionID: revisionMap["KD202406010001"],
			FileName:   "退换货政策2024版.pdf",
			FileSize:   2048000,
			FileType:   "application/pdf",
			FileURL:    "/attachments/policy_return_2024.pdf",
			AttachType: models.AttachFeedback,
			UploadedBy: "cs001",
			UploadedAt: time.Now().AddDate(0, 0, -3),
		},
		{
			RevisionID: revisionMap["KD202406010001"],
			FileName:   "知识库修订对比表.xlsx",
			FileSize:   1024000,
			FileType:   "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
			FileURL:    "/attachments/revision_compare.xlsx",
			AttachType: models.AttachRevision,
			UploadedBy: "qs001",
			UploadedAt: time.Now().AddDate(0, 0, -1),
		},
		{
			RevisionID: revisionMap["KD202405200003"],
			FileName:   "物流时效统计表.csv",
			FileSize:   512000,
			FileType:   "text/csv",
			FileURL:    "/attachments/logistics_stats.csv",
			AttachType: models.AttachFeedback,
			UploadedBy: "cs002",
			UploadedAt: time.Now().AddDate(0, 0, -10),
		},
		{
			RevisionID: revisionMap["KD202406050004"],
			FileName:   "发票管理办法.pdf",
			FileSize:   1536000,
			FileType:   "application/pdf",
			FileURL:    "/attachments/invoice_rules.pdf",
			AttachType: models.AttachFeedback,
			UploadedBy: "cs001",
			UploadedAt: time.Now().AddDate(0, 0, -5),
		},
		{
			RevisionID: revisionMap["KD202406050004"],
			FileName:   "审批意见单.docx",
			FileSize:   256000,
			FileType:   "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			FileURL:    "/attachments/approval_note.docx",
			AttachType: models.AttachConfirm,
			UploadedBy: "sm001",
			UploadedAt: time.Now().AddDate(0, 0, -1),
		},
		{
			RevisionID: revisionMap["KD202406080006"],
			FileName:   "手机规格参数表.xlsx",
			FileSize:   768000,
			FileType:   "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
			FileURL:    "/attachments/phone_specs.xlsx",
			AttachType: models.AttachRevision,
			UploadedBy: "qs001",
			UploadedAt: time.Now().AddDate(0, 0, -8),
		},
	}

	for _, a := range attachments {
		if err := db.Create(&a).Error; err != nil {
			return fmt.Errorf("create attachment failed: %w", err)
		}
	}

	log.Println("Attachments seeded successfully")
	return nil
}

func seedAuditLogs(db *gorm.DB) error {
	var revisions []models.KnowledgeRevision
	db.Find(&revisions)

	revisionMap := make(map[string]uint)
	for _, r := range revisions {
		revisionMap[r.RevisionNo] = r.ID
	}

	auditLogs := []models.AuditLog{
		{
			RevisionID:   revisionMap["KD202406010001"],
			AuditType:    models.AuditStatus,
			Operator:     "qs001",
			OperatorName: "王质检",
			Action:       "状态变更",
			Detail:       "从 待派发 变更为 知识库反馈待处理",
			Success:      true,
		},
		{
			RevisionID:   revisionMap["KD202406010001"],
			AuditType:    models.AuditStatus,
			Operator:     "cs001",
			OperatorName: "张客服",
			Action:       "提交反馈",
			Detail:       "提交知识库反馈内容和证据",
			Success:      true,
		},
		{
			RevisionID:   revisionMap["KD202406050004"],
			AuditType:    models.AuditStatus,
			Operator:     "sm001",
			OperatorName: "赵经理",
			Action:       "退回补正",
			Detail:       "发布确认环节退回，原因：缺少增值税专用发票规定",
			Success:      true,
		},
	}

	for i := range auditLogs {
		auditLogs[i].CreatedAt = time.Now().AddDate(0, 0, -(i + 1))
	}

	for _, a := range auditLogs {
		if err := db.Create(&a).Error; err != nil {
			return fmt.Errorf("create audit log failed: %w", err)
		}
	}

	log.Println("Audit logs seeded successfully")
	return nil
}

func seedBatchData(db *gorm.DB) error {
	var count int64
	db.Model(&models.BatchImport{}).Count(&count)
	if count > 0 {
		log.Println("Batch data already exists, skipping")
		return nil
	}

	var revisions []models.KnowledgeRevision
	db.Find(&revisions)

	revisionMap := make(map[string]uint)
	for _, r := range revisions {
		revisionMap[r.RevisionNo] = r.ID
	}

	now := time.Now()

	batch := models.BatchImport{
		BatchNo:      "BATCH20240610001",
		Source:       "线下台账导入",
		TotalCount:   6,
		SuccessCount: 4,
		FailCount:    2,
		Status:       models.BatchPartial,
		ImportedBy:   "qs001",
		ImportedAt:   &now,
		FileName:     "知识修订单批量导入6月.xlsx",
		Remark:       "6月份第一批批量导入",
		DiffSummary:  "新增4条，冲突2条（重复单据号1条，状态冲突1条）；其中1条失败项已重试成功",
	}
	db.Create(&batch)

	batchItems := []models.BatchImportItem{
		{
			BatchID:     batch.ID,
			BatchNo:     batch.BatchNo,
			LineNo:      1,
			RevisionNo:  "PI20240610001",
			Title:       "批量导入-产品保修政策更新",
			Category:    "售后服务",
			Description: "更新产品保修期限，从1年延长至2年",
			Success:     true,
			IsDuplicate: false,
			IsConflict:  false,
			Processed:   true,
		},
		{
			BatchID:     batch.ID,
			BatchNo:     batch.BatchNo,
			LineNo:      2,
			RevisionNo:  "PI20240610002",
			Title:       "批量导入-会员生日福利新增",
			Category:    "会员服务",
			Description: "新增会员生日当月双倍积分福利",
			Success:     true,
			IsDuplicate: false,
			IsConflict:  false,
			Processed:   true,
		},
		{
			BatchID:     batch.ID,
			BatchNo:     batch.BatchNo,
			LineNo:      3,
			RevisionNo:  "KD202406010001",
			Title:       "批量导入-退换货流程更新",
			Category:    "售后服务",
			Description: "与已有单据重复",
			Success:     false,
			FailReason:  "重复回填：单据号已存在",
			IsDuplicate: true,
			IsConflict:  false,
			Processed:   true,
		},
		{
			BatchID:     batch.ID,
			BatchNo:     batch.BatchNo,
			LineNo:      4,
			RevisionNo:  "PI20240610004",
			Title:       "批量导入-配送范围调整",
			Category:    "物流配送",
			Description: "线下已处理但线上状态不一致",
			Success:     false,
			FailReason:  "线上线下冲突：线下状态为已完成，线上状态为处理中",
			IsDuplicate: false,
			IsConflict:  true,
			ConflictDetail: "线下状态:已完成 vs 线上状态:处理中",
			Processed:   true,
		},
		{
			BatchID:     batch.ID,
			BatchNo:     batch.BatchNo,
			LineNo:      5,
			RevisionNo:  "PI20240610005",
			Title:       "批量导入-客服话术更新",
			Category:    "服务规范",
			Description: "新增标准话术模板",
			Success:     true,
			IsDuplicate: false,
			IsConflict:  false,
			Processed:   true,
		},
		{
			BatchID:     batch.ID,
			BatchNo:     batch.BatchNo,
			LineNo:      6,
			RevisionID:  revisionMap["PI20240610006"],
			RevisionNo:  "PI20240610006",
			Title:       "批量导入-新品上架知识更新（已重试）",
			Category:    "产品知识",
			Description: "新品上架 FAQ 模板（初次导入失败，已重试成功）",
			Success:     true,
			IsDuplicate: false,
			IsConflict:  false,
			Processed:   true,
			Retried:     true,
			RetryCount:  1,
		},
	}

	for _, item := range batchItems {
		db.Create(&item)
	}

	batchOp := models.BatchOperation{
		BatchNo:       "BATCHOP20240610001",
		OperationType: "batch_dispatch",
		TargetStatus:  models.StatusFeedbackPending,
		TotalCount:    2,
		SuccessCount:  1,
		FailCount:     1,
		Operator:      "qs001",
		OperatorName:  "王质检",
		Remark:        "批量派发测试",
		Status:        models.BatchPartial,
	}
	db.Create(&batchOp)

	batchOpItems := []models.BatchOperationItem{
		{
			BatchOperationID: batchOp.ID,
			RevisionID:       revisionMap["KD202406100005"],
			RevisionNo:       "KD202406100005",
			Success:          true,
			FromStatus:       models.StatusPendingDispatch,
			ToStatus:         models.StatusFeedbackPending,
		},
		{
			BatchOperationID: batchOp.ID,
			RevisionID:       revisionMap["KD202406020002"],
			RevisionNo:       "KD202406020002",
			Success:          false,
			FailReason:       "状态冲突：当前状态不是待派发，无法派发",
			FromStatus:       models.StatusFeedbackPending,
			ToStatus:         "",
		},
	}

	for _, item := range batchOpItems {
		db.Create(&item)
	}

	log.Println("Batch data seeded successfully")
	return nil
}

func seedExceptionLogs(db *gorm.DB) error {
	var count int64
	db.Model(&models.ExceptionLog{}).Count(&count)
	if count > 0 {
		log.Println("Exception logs already exist, skipping")
		return nil
	}

	var revisions []models.KnowledgeRevision
	db.Find(&revisions)

	revisionMap := make(map[string]uint)
	for _, r := range revisions {
		revisionMap[r.RevisionNo] = r.ID
	}

	exceptions := []models.ExceptionLog{
		{
			RevisionID:    revisionMap["KD202406020002"],
			ExceptionType: models.ExceptionMissingEvidence,
			Operator:      "cs001",
			RequestPath:   "/api/revisions/2/submit-feedback",
			RequestMethod: "POST",
			Detail:        "提交反馈时缺少必要证据材料",
			Evidence:      "反馈内容为空，附件数量为0",
			Resolved:      false,
		},
		{
			ExceptionType: models.ExceptionDuplicateSubmit,
			Operator:      "cs001",
			RequestPath:   "/api/revisions/2/submit-feedback",
			RequestMethod: "POST",
			Detail:        "重复提交同一单据",
			Evidence:      "版本号不匹配，当前版本2，提交版本1",
			Resolved:      false,
		},
		{
			ExceptionType: models.ExceptionCrossRole,
			Operator:      "cs001",
			RequestPath:   "/api/revisions/1/confirm",
			RequestMethod: "POST",
			Detail:        "客服坐席尝试执行发布确认操作",
			Evidence:      "角色: customer_service, 操作需要角色: service_manager",
			Resolved:      false,
		},
		{
			RevisionID:    revisionMap["KD202406010001"],
			ExceptionType: models.ExceptionStatusConflict,
			Operator:      "qs001",
			RequestPath:   "/api/revisions/1/submit-revision",
			RequestMethod: "POST",
			Detail:        "状态冲突，当前状态不允许执行该操作",
			Evidence:      "当前状态: confirm_pending, 期望状态: revision_pending",
			Resolved:      false,
		},
		{
			ExceptionType: models.ExceptionVersionMismatch,
			Operator:      "qs001",
			RequestPath:   "/api/revisions/1/update",
			RequestMethod: "PUT",
			Detail:        "旧版本提交，数据可能已被修改",
			Evidence:      "提交版本: 3, 当前版本: 4",
			Resolved:      false,
		},
		{
			ExceptionType: models.ExceptionOverwriteRequest,
			BatchNo:       "BATCH20240610001",
			Operator:      "qs001",
			RequestPath:   "/api/batch/import",
			RequestMethod: "POST",
			Detail:        "批量导入检测到覆盖请求，已拦截",
			Evidence:      "单据号 KD202406010001 已存在，不允许覆盖",
			Resolved:      false,
		},
	}

	for i := range exceptions {
		exceptions[i].CreatedAt = time.Now().AddDate(0, 0, -(i + 1))
	}

	for _, e := range exceptions {
		if err := db.Create(&e).Error; err != nil {
			return fmt.Errorf("create exception log failed: %w", err)
		}
	}

	log.Println("Exception logs seeded successfully")
	return nil
}

func ptrTime(t time.Time) *time.Time {
	return &t
}
