package seed

import (
	"adjustment-system/config"
	"adjustment-system/database"
	"adjustment-system/models"
	"adjustment-system/utils"
	"log"
	"time"
)

func Init() {
	seedUsers()
	seedOrders()
	seedImportData()
	log.Println("Demo data initialized successfully")
}

func seedUsers() {
	var count int64
	database.DB.Model(&models.User{}).Count(&count)
	if count > 0 {
		log.Println("Users already exist, skipping...")
		return
	}

	hashedPassword, _ := utils.HashPassword("123456")

	users := []models.User{
		{
			Username:   "keeper",
			Password:   hashedPassword,
			Role:       config.RoleWarehouseKeeper,
			Name:       "张三",
			Department: "仓储部",
		},
		{
			Username:   "supervisor",
			Password:   hashedPassword,
			Role:       config.RoleWarehouseSupervisor,
			Name:       "李四",
			Department: "仓储部",
		},
		{
			Username:   "manager",
			Password:   hashedPassword,
			Role:       config.RoleOperationManager,
			Name:       "王五",
			Department: "运营部",
		},
	}

	for _, user := range users {
		result := database.DB.Create(&user)
		if result.Error != nil {
			log.Printf("Failed to create user %s: %v", user.Username, result.Error)
		}
	}
}

func seedOrders() {
	var count int64
	database.DB.Model(&models.AdjustmentOrder{}).Count(&count)
	if count > 0 {
		log.Println("Orders already exist, skipping...")
		return
	}

	now := time.Now()
	pastDeadline := now.AddDate(0, 0, -3)
	futureDeadline := now.AddDate(0, 0, 7)

	orders := []models.AdjustmentOrder{
		{
			OrderNo:        "AO2024011500001",
			Title:          "正常流转-库存盘点差异调整",
			Description:    "2024年1月盘点发现SKU-001数量差异，需要调整",
			SKU:            "SKU-001",
			Quantity:       50,
			Reason:         "盘点差异",
			SourceType:     "inventory_check",
			BatchNo:        "BATCH-2024-001",
			OfflineLedger:  "台账-2024-01-001",
			Status:         config.StatusRechecking,
			CurrentHandler: "manager",
			CreatedBy:      "keeper",
			Version:        2,
			DeadlineAt:     &futureDeadline,
			SubmittedAt:    &now,
			ReviewedAt:     &now,
		},
		{
			OrderNo:        "AO2024011500002",
			Title:          "待核验-新品入库调整",
			Description:    "新品SKU-002入库数量调整",
			SKU:            "SKU-002",
			Quantity:       100,
			Reason:         "入库数量修正",
			SourceType:     "purchase",
			BatchNo:        "BATCH-2024-002",
			OfflineLedger:  "台账-2024-01-002",
			Status:         config.StatusReviewing,
			CurrentHandler: "supervisor",
			CreatedBy:      "keeper",
			Version:        1,
			DeadlineAt:     &futureDeadline,
			SubmittedAt:    &now,
		},
		{
			OrderNo:        "AO2024011500003",
			Title:          "草稿-损耗调整单",
			Description:    "库存损耗调整，待完善",
			SKU:            "SKU-003",
			Quantity:       20,
			Reason:         "正常损耗",
			SourceType:     "loss",
			BatchNo:        "BATCH-2024-003",
			Status:         config.StatusDraft,
			CurrentHandler: "keeper",
			CreatedBy:      "keeper",
			Version:        1,
		},
		{
			OrderNo:        "AO2024011500004",
			Title:          "退回补正-资料不齐",
			Description:    "因缺少必要证明材料被退回，需要补正",
			SKU:            "SKU-004",
			Quantity:       30,
			Reason:         "退货调整",
			SourceType:     "return",
			BatchNo:        "BATCH-2024-004",
			OfflineLedger:  "台账-2024-01-004",
			Status:         config.StatusReturned,
			CurrentHandler: "keeper",
			CreatedBy:      "keeper",
			Version:        1,
			DeadlineAt:     &futureDeadline,
			SubmittedAt:    &now,
		},
		{
			OrderNo:        "AO2024011500005",
			Title:          "超时未处理-超期预警",
			Description:    "该单据已超过处理期限",
			SKU:            "SKU-005",
			Quantity:       25,
			Reason:         "调拨差异",
			SourceType:     "transfer",
			BatchNo:        "BATCH-2024-005",
			OfflineLedger:  "台账-2024-01-005",
			Status:         config.StatusReviewing,
			CurrentHandler: "supervisor",
			CreatedBy:      "keeper",
			Version:        1,
			DeadlineAt:     &pastDeadline,
			SubmittedAt:    &pastDeadline,
		},
		{
			OrderNo:        "AO2024011500006",
			Title:          "已归档-历史调整单",
			Description:    "已完成归档的历史单据",
			SKU:            "SKU-006",
			Quantity:       10,
			Reason:         "盘点差异",
			SourceType:     "inventory_check",
			BatchNo:        "BATCH-2024-006",
			OfflineLedger:  "台账-2024-01-006",
			Status:         config.StatusArchived,
			CurrentHandler: "",
			CreatedBy:      "keeper",
			Version:        3,
			SubmittedAt:    &pastDeadline,
			ReviewedAt:     &pastDeadline,
			ArchivedAt:     &now,
		},
		{
			OrderNo:        "AO2024011500007",
			Title:          "缺材料-缺少附件证据",
			Description:    "该单据缺少必要的附件证据，需要补充",
			SKU:            "SKU-007",
			Quantity:       45,
			Reason:         "质量问题",
			SourceType:     "quality",
			BatchNo:        "BATCH-2024-007",
			Status:         config.StatusSubmitted,
			CurrentHandler: "supervisor",
			CreatedBy:      "keeper",
			Version:        1,
			DeadlineAt:     &futureDeadline,
			SubmittedAt:    &now,
		},
		{
			OrderNo:        "AO2024011500008",
			Title:          "重新提交-已补正材料",
			Description:    "退回后已补正材料，重新提交审核",
			SKU:            "SKU-008",
			Quantity:       60,
			Reason:         "供应商差异",
			SourceType:     "supplier",
			BatchNo:        "BATCH-2024-008",
			OfflineLedger:  "台账-2024-01-008",
			Status:         config.StatusResubmitted,
			CurrentHandler: "supervisor",
			CreatedBy:      "keeper",
			Version:        2,
			DeadlineAt:     &futureDeadline,
			SubmittedAt:    &now,
		},
		{
			OrderNo:        "AO2024011500009",
			Title:          "草稿-线下台账调整单",
			Description:    "线下台账草稿，用于演示重复回填拦截",
			SKU:            "SKU-009",
			Quantity:       15,
			Reason:         "台账调整",
			SourceType:     "ledger",
			BatchNo:        "BATCH-2024-009",
			OfflineLedger:  "台账-2024-01-003",
			Status:         config.StatusDraft,
			CurrentHandler: "keeper",
			CreatedBy:      "keeper",
			Version:        1,
		},
	}

	for i := range orders {
		result := database.DB.Create(&orders[i])
		if result.Error != nil {
			log.Printf("Failed to create order %s: %v", orders[i].OrderNo, result.Error)
		}
	}

	seedProcessingRecords()
	seedExceptionReasons()
	seedAuditLogs()
	seedAttachments()
}

func seedProcessingRecords() {
	now := time.Now()
	past := now.AddDate(0, 0, -2)
	earlier := now.AddDate(0, 0, -5)

	records := []models.ProcessingRecord{
		{
			OrderID:      1,
			Action:       "submit",
			FromStatus:   config.StatusDraft,
			ToStatus:     config.StatusSubmitted,
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Remark:       "提交库存盘点调整单",
			CreatedAt:    earlier,
		},
		{
			OrderID:      1,
			Action:       "review",
			FromStatus:   config.StatusSubmitted,
			ToStatus:     config.StatusRechecking,
			Operator:     "supervisor",
			OperatorRole: config.RoleWarehouseSupervisor,
			Remark:       "核验通过，提交运营经理复核",
			CreatedAt:    past,
		},
		{
			OrderID:      2,
			Action:       "submit",
			FromStatus:   config.StatusDraft,
			ToStatus:     config.StatusSubmitted,
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Remark:       "提交新品入库调整单",
			CreatedAt:    earlier,
		},
		{
			OrderID:      2,
			Action:       "review",
			FromStatus:   config.StatusSubmitted,
			ToStatus:     config.StatusReviewing,
			Operator:     "supervisor",
			OperatorRole: config.RoleWarehouseSupervisor,
			Remark:       "开始核验",
			CreatedAt:    past,
		},
		{
			OrderID:      3,
			Action:       "create",
			FromStatus:   "",
			ToStatus:     config.StatusDraft,
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Remark:       "创建草稿单据",
			CreatedAt:    past,
		},
		{
			OrderID:      4,
			Action:       "submit",
			FromStatus:   config.StatusDraft,
			ToStatus:     config.StatusSubmitted,
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Remark:       "提交退货调整单",
			CreatedAt:    earlier,
		},
		{
			OrderID:      4,
			Action:       "return",
			FromStatus:   config.StatusSubmitted,
			ToStatus:     config.StatusReturned,
			Operator:     "supervisor",
			OperatorRole: config.RoleWarehouseSupervisor,
			Remark:       "缺少必要证明材料，请补充",
			CreatedAt:    past,
		},
		{
			OrderID:      5,
			Action:       "submit",
			FromStatus:   config.StatusDraft,
			ToStatus:     config.StatusSubmitted,
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Remark:       "提交调拨差异调整单",
			CreatedAt:    earlier,
		},
		{
			OrderID:      5,
			Action:       "review",
			FromStatus:   config.StatusSubmitted,
			ToStatus:     config.StatusReviewing,
			Operator:     "supervisor",
			OperatorRole: config.RoleWarehouseSupervisor,
			Remark:       "开始核验",
			CreatedAt:    past,
		},
		{
			OrderID:      6,
			Action:       "submit",
			FromStatus:   config.StatusDraft,
			ToStatus:     config.StatusSubmitted,
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Remark:       "提交盘点调整单",
			CreatedAt:    earlier,
		},
		{
			OrderID:      6,
			Action:       "review",
			FromStatus:   config.StatusSubmitted,
			ToStatus:     config.StatusRechecking,
			Operator:     "supervisor",
			OperatorRole: config.RoleWarehouseSupervisor,
			Remark:       "核验通过",
			CreatedAt:    past,
		},
		{
			OrderID:      6,
			Action:       "archive",
			FromStatus:   config.StatusRechecking,
			ToStatus:     config.StatusArchived,
			Operator:     "manager",
			OperatorRole: config.RoleOperationManager,
			Remark:       "复核通过，归档",
			CreatedAt:    now,
		},
		{
			OrderID:      7,
			Action:       "submit",
			FromStatus:   config.StatusDraft,
			ToStatus:     config.StatusSubmitted,
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Remark:       "提交质量问题调整单",
			CreatedAt:    past,
		},
		{
			OrderID:      8,
			Action:       "submit",
			FromStatus:   config.StatusDraft,
			ToStatus:     config.StatusSubmitted,
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Remark:       "提交供应商差异调整单",
			CreatedAt:    earlier,
		},
		{
			OrderID:      8,
			Action:       "return",
			FromStatus:   config.StatusSubmitted,
			ToStatus:     config.StatusReturned,
			Operator:     "supervisor",
			OperatorRole: config.RoleWarehouseSupervisor,
			Remark:       "资料不齐，需要补充",
			CreatedAt:    past,
		},
		{
			OrderID:      8,
			Action:       "resubmit",
			FromStatus:   config.StatusReturned,
			ToStatus:     config.StatusResubmitted,
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Remark:       "已补充材料，重新提交",
			CreatedAt:    now,
		},
		{
			OrderID:      9,
			Action:       "create",
			FromStatus:   "",
			ToStatus:     config.StatusDraft,
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Remark:       "创建线下台账草稿单据",
			CreatedAt:    past,
		},
	}

	for _, record := range records {
		result := database.DB.Create(&record)
		if result.Error != nil {
			log.Printf("Failed to create processing record: %v", result.Error)
		}
	}
}

func seedExceptionReasons() {
	now := time.Now()
	past := now.AddDate(0, 0, -1)
	earlier := now.AddDate(0, 0, -3)

	reasons := []models.ExceptionReason{
		{
			OrderID:  4,
			Type:     "material",
			Reason:   "缺少必要证明材料",
			Detail:   "缺少退货验收单和质检报告，需要补充上传",
			RaisedBy: "supervisor",
			RaisedAt: past,
		},
		{
			OrderID:  5,
			Type:     "time",
			Reason:   "处理超时",
			Detail:   "单据已超过处理期限3天，请尽快处理",
			RaisedBy: "system",
			RaisedAt: earlier,
		},
		{
			OrderID:  7,
			Type:     "material",
			Reason:   "缺少附件证据",
			Detail:   "缺少质量检验报告等证明文件",
			RaisedBy: "supervisor",
			RaisedAt: past,
		},
		{
			OrderID:  8,
			Type:     "material",
			Reason:   "资料不齐",
			Detail:   "缺少供应商对账单和入库凭证",
			RaisedBy: "supervisor",
			RaisedAt: earlier,
		},
	}

	for _, reason := range reasons {
		result := database.DB.Create(&reason)
		if result.Error != nil {
			log.Printf("Failed to create exception reason: %v", result.Error)
		}
	}
}

func seedAuditLogs() {
	now := time.Now()
	past := now.AddDate(0, 0, -2)
	earlier := now.AddDate(0, 0, -5)

	logs := []models.AuditLog{
		{
			OrderID:      1,
			Action:       "创建单据",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "创建库存盘点差异调整单",
			IP:           "192.168.1.100",
			CreatedAt:    earlier,
		},
		{
			OrderID:      1,
			Action:       "提交单据",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "提交单据进入审核流程",
			IP:           "192.168.1.100",
			CreatedAt:    earlier,
		},
		{
			OrderID:      1,
			Action:       "核验通过",
			Operator:     "supervisor",
			OperatorRole: config.RoleWarehouseSupervisor,
			Detail:       "仓储主管核验通过，提交运营经理复核",
			IP:           "192.168.1.101",
			CreatedAt:    past,
		},
		{
			OrderID:      2,
			Action:       "创建单据",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "创建新品入库调整单",
			IP:           "192.168.1.100",
			CreatedAt:    earlier,
		},
		{
			OrderID:      2,
			Action:       "提交单据",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "提交单据进入审核流程",
			IP:           "192.168.1.100",
			CreatedAt:    earlier,
		},
		{
			OrderID:      2,
			Action:       "开始核验",
			Operator:     "supervisor",
			OperatorRole: config.RoleWarehouseSupervisor,
			Detail:       "仓储主管开始核验",
			IP:           "192.168.1.101",
			CreatedAt:    past,
		},
		{
			OrderID:      3,
			Action:       "创建单据",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "创建损耗调整单（草稿）",
			IP:           "192.168.1.100",
			CreatedAt:    past,
		},
		{
			OrderID:      4,
			Action:       "创建单据",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "创建退货调整单",
			IP:           "192.168.1.100",
			CreatedAt:    earlier,
		},
		{
			OrderID:      4,
			Action:       "提交单据",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "提交单据进入审核流程",
			IP:           "192.168.1.100",
			CreatedAt:    earlier,
		},
		{
			OrderID:      4,
			Action:       "退回单据",
			Operator:     "supervisor",
			OperatorRole: config.RoleWarehouseSupervisor,
			Detail:       "因缺少材料退回，需补充证明文件",
			IP:           "192.168.1.101",
			CreatedAt:    past,
		},
		{
			OrderID:      5,
			Action:       "创建单据",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "创建调拨差异调整单",
			IP:           "192.168.1.100",
			CreatedAt:    earlier,
		},
		{
			OrderID:      5,
			Action:       "提交单据",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "提交单据进入审核流程",
			IP:           "192.168.1.100",
			CreatedAt:    earlier,
		},
		{
			OrderID:      5,
			Action:       "开始核验",
			Operator:     "supervisor",
			OperatorRole: config.RoleWarehouseSupervisor,
			Detail:       "仓储主管开始核验",
			IP:           "192.168.1.101",
			CreatedAt:    past,
		},
		{
			OrderID:      6,
			Action:       "创建单据",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "创建历史盘点调整单",
			IP:           "192.168.1.100",
			CreatedAt:    earlier,
		},
		{
			OrderID:      6,
			Action:       "提交单据",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "提交单据进入审核流程",
			IP:           "192.168.1.100",
			CreatedAt:    earlier,
		},
		{
			OrderID:      6,
			Action:       "核验通过",
			Operator:     "supervisor",
			OperatorRole: config.RoleWarehouseSupervisor,
			Detail:       "仓储主管核验通过",
			IP:           "192.168.1.101",
			CreatedAt:    past,
		},
		{
			OrderID:      6,
			Action:       "复核通过",
			Operator:     "manager",
			OperatorRole: config.RoleOperationManager,
			Detail:       "运营经理复核通过，单据归档",
			IP:           "192.168.1.102",
			CreatedAt:    now,
		},
		{
			OrderID:      7,
			Action:       "创建单据",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "创建质量问题调整单",
			IP:           "192.168.1.100",
			CreatedAt:    past,
		},
		{
			OrderID:      7,
			Action:       "提交单据",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "提交单据进入审核流程",
			IP:           "192.168.1.100",
			CreatedAt:    past,
		},
		{
			OrderID:      8,
			Action:       "创建单据",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "创建供应商差异调整单",
			IP:           "192.168.1.100",
			CreatedAt:    earlier,
		},
		{
			OrderID:      8,
			Action:       "提交单据",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "提交单据进入审核流程",
			IP:           "192.168.1.100",
			CreatedAt:    earlier,
		},
		{
			OrderID:      8,
			Action:       "退回单据",
			Operator:     "supervisor",
			OperatorRole: config.RoleWarehouseSupervisor,
			Detail:       "因资料不齐退回，需补充材料",
			IP:           "192.168.1.101",
			CreatedAt:    past,
		},
		{
			OrderID:      8,
			Action:       "重新提交",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "补充材料后重新提交审核",
			IP:           "192.168.1.100",
			CreatedAt:    now,
		},
		{
			OrderID:      9,
			Action:       "创建单据",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "创建线下台账草稿单据（台账-2024-01-003）",
			IP:           "192.168.1.100",
			CreatedAt:    past,
		},
		{
			OrderID:      3,
			Action:       "重复导入被拦截",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "单据号: AO2024011500003，拦截原因: 材料异常：草稿单据号已存在，不允许重复回填，请使用原有草稿",
			IP:           "192.168.1.100",
			CreatedAt:    now,
		},
		{
			OrderID:      1,
			Action:       "重复导入被拦截",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "单据号: AO2024011500001，拦截原因: 状态异常：单据已进入审批流程，不允许覆盖，请联系管理员",
			IP:           "192.168.1.100",
			CreatedAt:    now,
		},
		{
			OrderID:      9,
			Action:       "重复导入被拦截",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "单据号: AO2024011500013，离线台账: 台账-2024-01-003，拦截原因: 材料异常：线下台账已存在草稿单据，不允许重复回填",
			IP:           "192.168.1.100",
			CreatedAt:    now,
		},
		{
			OrderID:      1,
			Action:       "重复导入被拦截",
			Operator:     "keeper",
			OperatorRole: config.RoleWarehouseKeeper,
			Detail:       "单据号: AO2024011500014，离线台账: 台账-2024-01-001，拦截原因: 状态异常：线下台账已进入审批流程，覆盖请求已拦截",
			IP:           "192.168.1.100",
			CreatedAt:    now,
		},
	}

	for _, auditLog := range logs {
		result := database.DB.Create(&auditLog)
		if result.Error != nil {
			log.Printf("Failed to create audit log: %v", result.Error)
		}
	}
}

func seedAttachments() {
	now := time.Now()
	past := now.AddDate(0, 0, -2)
	earlier := now.AddDate(0, 0, -5)

	attachments := []models.Attachment{
		{
			OrderID:      1,
			FileName:     "盘点报告.pdf",
			FileType:     "pdf",
			FileURL:      "/uploads/2024/01/inventory_report.pdf",
			UploadedBy:   "keeper",
			UploadedAt:   earlier,
			EvidenceType: "report",
		},
		{
			OrderID:      1,
			FileName:     "差异明细表.xlsx",
			FileType:     "excel",
			FileURL:      "/uploads/2024/01/diff_detail.xlsx",
			UploadedBy:   "keeper",
			UploadedAt:   earlier,
			EvidenceType: "detail",
		},
		{
			OrderID:      2,
			FileName:     "入库单.pdf",
			FileType:     "pdf",
			FileURL:      "/uploads/2024/01/receipt.pdf",
			UploadedBy:   "keeper",
			UploadedAt:   earlier,
			EvidenceType: "receipt",
		},
		{
			OrderID:      5,
			FileName:     "调拨单.pdf",
			FileType:     "pdf",
			FileURL:      "/uploads/2024/01/transfer.pdf",
			UploadedBy:   "keeper",
			UploadedAt:   earlier,
			EvidenceType: "transfer",
		},
		{
			OrderID:      6,
			FileName:     "历史调整记录.pdf",
			FileType:     "pdf",
			FileURL:      "/uploads/2024/01/history.pdf",
			UploadedBy:   "keeper",
			UploadedAt:   earlier,
			EvidenceType: "record",
		},
		{
			OrderID:      8,
			FileName:     "供应商对账单.xlsx",
			FileType:     "excel",
			FileURL:      "/uploads/2024/01/supplier_statement.xlsx",
			UploadedBy:   "keeper",
			UploadedAt:   past,
			EvidenceType: "statement",
		},
		{
			OrderID:      8,
			FileName:     "入库凭证.pdf",
			FileType:     "pdf",
			FileURL:      "/uploads/2024/01/warehouse_receipt.pdf",
			UploadedBy:   "keeper",
			UploadedAt:   past,
			EvidenceType: "receipt",
		},
	}

	for _, attachment := range attachments {
		result := database.DB.Create(&attachment)
		if result.Error != nil {
			log.Printf("Failed to create attachment: %v", result.Error)
		}
	}
}

func seedImportData() {
	var batchCount int64
	database.DB.Model(&models.ImportBatch{}).Count(&batchCount)
	if batchCount > 0 {
		log.Println("Import batches already exist, skipping...")
		return
	}

	now := time.Now()

	batches := []models.ImportBatch{
		{
			BatchNo:      "IMP20240115001",
			FileName:     "库存调整批量导入_20240115.xlsx",
			TotalCount:   5,
			SuccessCount: 3,
			FailCount:    2,
			ImportedBy:   "keeper",
			ImportedAt:   now,
			Source:       "file_upload",
		},
	}

	for _, batch := range batches {
		result := database.DB.Create(&batch)
		if result.Error != nil {
			log.Printf("Failed to create import batch: %v", result.Error)
		}
	}

	importResults := []models.ImportResult{
		{
			BatchNo:       "IMP20240115001",
			RowIndex:      1,
			OrderID:       1,
			OrderNo:       "AO2024011500001",
			Title:         "正常流转-库存盘点差异调整",
			SKU:           "SKU-001",
			Quantity:      50,
			Reason:        "盘点差异",
			SourceType:    "inventory_check",
			ItemBatchNo:   "BATCH-2024-001",
			OfflineLedger: "台账-2024-01-001",
			Description:   "2024年1月盘点发现SKU-001数量差异，需要调整",
			Success:       true,
			Message:       "导入成功",
		},
		{
			BatchNo:       "IMP20240115001",
			RowIndex:      2,
			OrderID:       2,
			OrderNo:       "AO2024011500002",
			Title:         "待核验-新品入库调整",
			SKU:           "SKU-002",
			Quantity:      100,
			Reason:        "入库数量修正",
			SourceType:    "purchase",
			ItemBatchNo:   "BATCH-2024-002",
			OfflineLedger: "台账-2024-01-002",
			Description:   "新品SKU-002入库数量调整",
			Success:       true,
			Message:       "导入成功",
		},
		{
			BatchNo:       "IMP20240115001",
			RowIndex:      3,
			OrderID:       3,
			OrderNo:       "AO2024011500003",
			Title:         "草稿-损耗调整单",
			SKU:           "SKU-003",
			Quantity:      20,
			Reason:        "正常损耗",
			SourceType:    "loss",
			ItemBatchNo:   "BATCH-2024-003",
			OfflineLedger: "",
			Description:   "库存损耗调整，待完善",
			Success:       true,
			Message:       "导入成功",
		},
		{
			BatchNo:       "IMP20240115001",
			RowIndex:      4,
			OrderID:       0,
			OrderNo:       "AO2024011500009",
			Title:         "",
			SKU:           "SKU-009",
			Quantity:      30,
			Reason:        "调拨差异",
			SourceType:    "transfer",
			ItemBatchNo:   "BATCH-2024-009",
			OfflineLedger: "",
			Description:   "",
			Success:       false,
			Message:       "材料异常：缺少必填字段：title",
		},
		{
			BatchNo:       "IMP20240115001",
			RowIndex:      5,
			OrderID:       0,
			OrderNo:       "AO2024011500010",
			Title:         "调整数量为0的单据",
			SKU:           "SKU-010",
			Quantity:      0,
			Reason:        "测试",
			SourceType:    "other",
			ItemBatchNo:   "BATCH-2024-010",
			OfflineLedger: "",
			Description:   "",
			Success:       false,
			Message:       "材料异常：调整数量不能为0",
		},
	}

	for _, importResult := range importResults {
		result := database.DB.Create(&importResult)
		if result.Error != nil {
			log.Printf("Failed to create import result: %v", result.Error)
		}
	}

	batches2 := []models.ImportBatch{
		{
			BatchNo:      "IMP20240115002",
			FileName:     "导入失败示例批次_20240115.xlsx",
			TotalCount:   5,
			SuccessCount: 1,
			FailCount:    4,
			ImportedBy:   "keeper",
			ImportedAt:   now,
			Source:       "file_upload",
		},
	}

	for _, batch := range batches2 {
		result := database.DB.Create(&batch)
		if result.Error != nil {
			log.Printf("Failed to create import batch: %v", result.Error)
		}
	}

	importResults2 := []models.ImportResult{
		{
			BatchNo:       "IMP20240115002",
			RowIndex:      1,
			OrderID:       9,
			OrderNo:       "AO2024011500011",
			Title:         "新单据-成功导入示例",
			SKU:           "SKU-011",
			Quantity:      25,
			Reason:        "库存调整",
			SourceType:    "inventory_check",
			ItemBatchNo:   "BATCH-2024-011",
			OfflineLedger: "台账-2024-01-011",
			Description:   "这是一个成功导入的示例单据",
			Success:       true,
			Message:       "导入成功",
		},
		{
			BatchNo:       "IMP20240115002",
			RowIndex:      2,
			OrderID:       3,
			OrderNo:       "AO2024011500003",
			Title:         "草稿重复-材料异常示例",
			SKU:           "SKU-003",
			Quantity:      30,
			Reason:        "正常损耗",
			SourceType:    "loss",
			ItemBatchNo:   "BATCH-2024-003",
			OfflineLedger: "",
			Description:   "尝试重复导入已存在的草稿单据",
			Success:       false,
			Message:       "材料异常：草稿单据号已存在，不允许重复回填，请使用原有草稿",
		},
		{
			BatchNo:       "IMP20240115002",
			RowIndex:      3,
			OrderID:       1,
			OrderNo:       "AO2024011500001",
			Title:         "非草稿重复-状态异常示例",
			SKU:           "SKU-001",
			Quantity:      60,
			Reason:        "盘点差异",
			SourceType:    "inventory_check",
			ItemBatchNo:   "BATCH-2024-001",
			OfflineLedger: "台账-2024-01-001",
			Description:   "尝试覆盖已进入审批流程的单据",
			Success:       false,
			Message:       "状态异常：单据已进入审批流程，不允许覆盖，请联系管理员",
		},
		{
			BatchNo:       "IMP20240115002",
			RowIndex:      4,
			OrderID:       9,
			OrderNo:       "AO2024011500013",
			Title:         "重复回填-材料异常示例",
			SKU:           "SKU-013",
			Quantity:      20,
			Reason:        "台账调整",
			SourceType:    "ledger",
			ItemBatchNo:   "BATCH-2024-013",
			OfflineLedger: "台账-2024-01-003",
			Description:   "尝试使用已存在草稿的线下台账",
			Success:       false,
			Message:       "材料异常：线下台账已存在草稿单据，不允许重复回填",
		},
		{
			BatchNo:       "IMP20240115002",
			RowIndex:      5,
			OrderID:       1,
			OrderNo:       "AO2024011500014",
			Title:         "覆盖请求-状态异常示例",
			SKU:           "SKU-014",
			Quantity:      35,
			Reason:        "台账调整",
			SourceType:    "ledger",
			ItemBatchNo:   "BATCH-2024-014",
			OfflineLedger: "台账-2024-01-001",
			Description:   "尝试覆盖已进入审批的线下台账对应的单据",
			Success:       false,
			Message:       "状态异常：线下台账已进入审批流程，覆盖请求已拦截",
		},
	}

	for _, importResult := range importResults2 {
		result := database.DB.Create(&importResult)
		if result.Error != nil {
			log.Printf("Failed to create import result: %v", result.Error)
		}
	}
}
