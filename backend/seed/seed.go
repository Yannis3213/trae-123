package seed

import (
	"fmt"
	"log"
	"time"
	"trae-123/backend/database"
	"trae-123/backend/models"

	"gorm.io/gorm"
)

func Seed() {
	db := database.DB

	var userCount int64
	db.Model(&models.User{}).Count(&userCount)
	if userCount > 0 {
		log.Println("Seed data already exists, skipping...")
		return
	}

	users := []models.User{
		{Username: "advisor01", Password: "123456", Name: "张理财", Role: models.RoleAdvisor},
		{Username: "advisor02", Password: "123456", Name: "李顾问", Role: models.RoleAdvisor},
		{Username: "compliance01", Password: "123456", Name: "王合规", Role: models.RoleCompliance},
		{Username: "compliance02", Password: "123456", Name: "赵审查", Role: models.RoleCompliance},
		{Username: "manager01", Password: "123456", Name: "陈经理", Role: models.RoleManager},
		{Username: "manager02", Password: "123456", Name: "刘总", Role: models.RoleManager},
	}

	for i := range users {
		if err := db.Create(&users[i]).Error; err != nil {
			log.Printf("Failed to create user %s: %v", users[i].Username, err)
		}
	}

	now := time.Now()

	orders := []models.InvestmentAdvisoryOrder{
		{
			OrderNo:             "TGFW20240601001",
			CustomerName:        "客户A-正常流转",
			CustomerAccount:     "88880001",
			ProductName:         "稳健型理财组合A",
			ServiceType:         "投资顾问服务",
			Status:              models.StatusPendingSupplement,
			CurrentHandler:      "advisor01",
			Advisor:             "advisor01",
			Compliance:          "",
			Manager:             "",
			Version:             1,
			DueDate:             now.AddDate(0, 0, 7),
			IsOverdue:           false,
			HasRequiredEvidence: true,
			Remark:              "这是一个正常流转的样例单据，将从待补正到复核中再到办结",
		},
		{
			OrderNo:             "TGFW20240601002",
			CustomerName:        "客户B-缺材料",
			CustomerAccount:     "88880002",
			ProductName:         "成长型股票组合B",
			ServiceType:         "投资顾问服务",
			Status:              models.StatusPendingSupplement,
			CurrentHandler:      "advisor01",
			Advisor:             "advisor01",
			Compliance:          "",
			Manager:             "",
			Version:             1,
			DueDate:             now.AddDate(0, 0, 5),
			IsOverdue:           false,
			HasRequiredEvidence: false,
			Remark:              "缺少风险测评书、身份证明文件等关键材料，需要补正",
		},
		{
			OrderNo:             "TGFW20240601003",
			CustomerName:        "客户C-临期处理",
			CustomerAccount:     "88880003",
			ProductName:         "平衡型基金组合C",
			ServiceType:         "投资顾问服务",
			Status:              models.StatusUnderReview,
			CurrentHandler:      "compliance01",
			Advisor:             "advisor02",
			Compliance:          "compliance01",
			Manager:             "",
			Version:             2,
			DueDate:             now.AddDate(0, 0, 2),
			IsOverdue:           false,
			HasRequiredEvidence: true,
			Remark:              "即将到期的单据，临期预警样例",
		},
		{
			OrderNo:             "TGFW20240601004",
			CustomerName:        "客户D-已逾期",
			CustomerAccount:     "88880004",
			ProductName:         "进取型股票组合D",
			ServiceType:         "投资顾问服务",
			Status:              models.StatusPendingSupplement,
			CurrentHandler:      "advisor02",
			Advisor:             "advisor02",
			Compliance:          "",
			Manager:             "",
			Version:             1,
			DueDate:             now.AddDate(0, 0, -3),
			IsOverdue:           true,
			HasRequiredEvidence: false,
			Remark:              "已逾期3天的单据，逾期样例",
		},
		{
			OrderNo:             "TGFW20240601005",
			CustomerName:        "客户E-退回补正",
			CustomerAccount:     "88880005",
			ProductName:         "稳健型债券组合E",
			ServiceType:         "投资顾问服务",
			Status:              models.StatusPendingSupplement,
			CurrentHandler:      "advisor01",
			Advisor:             "advisor01",
			Compliance:          "compliance01",
			Manager:             "",
			Version:             3,
			DueDate:             now.AddDate(0, 0, 10),
			IsOverdue:           false,
			HasRequiredEvidence: false,
			Remark:              "合规专员退回补正的单据，状态冲突样例",
		},
		{
			OrderNo:             "TGFW20240601006",
			CustomerName:        "客户F-复核中",
			CustomerAccount:     "88880006",
			ProductName:         "混合型理财组合F",
			ServiceType:         "投资顾问服务",
			Status:              models.StatusUnderReview,
			CurrentHandler:      "compliance02",
			Advisor:             "advisor02",
			Compliance:          "compliance02",
			Manager:             "",
			Version:             2,
			DueDate:             now.AddDate(0, 0, 8),
			IsOverdue:           false,
			HasRequiredEvidence: true,
			Remark:              "正在复审核中的单据",
		},
		{
			OrderNo:             "TGFW20240601007",
			CustomerName:        "客户G-经理复核",
			CustomerAccount:     "88880007",
			ProductName:         "高端财富管理计划G",
			ServiceType:         "投资顾问服务",
			Status:              models.StatusUnderReview,
			CurrentHandler:      "manager01",
			Advisor:             "advisor01",
			Compliance:          "compliance01",
			Manager:             "manager01",
			Version:             3,
			DueDate:             now.AddDate(0, 0, 4),
			IsOverdue:           false,
			HasRequiredEvidence: true,
			Remark:              "已通过合规审查，正在营业部经理复核阶段",
		},
		{
			OrderNo:             "TGFW20240601008",
			CustomerName:        "客户H-已办结",
			CustomerAccount:     "88880008",
			ProductName:         "稳健型理财计划H",
			ServiceType:         "投资顾问服务",
			Status:              models.StatusCompleted,
			CurrentHandler:      "",
			Advisor:             "advisor01",
			Compliance:          "compliance01",
			Manager:             "manager01",
			Version:             3,
			DueDate:             now.AddDate(0, 0, -5),
			IsOverdue:           false,
			HasRequiredEvidence: true,
			Remark:              "已办结的历史单据",
		},
		{
			OrderNo:             "TGFW20240601009",
			CustomerName:        "客户I-逾期复核中",
			CustomerAccount:     "88880009",
			ProductName:         "进取型组合I",
			ServiceType:         "投资顾问服务",
			Status:              models.StatusUnderReview,
			CurrentHandler:      "compliance01",
			Advisor:             "advisor02",
			Compliance:          "compliance01",
			Manager:             "",
			Version:             2,
			DueDate:             now.AddDate(0, 0, -2),
			IsOverdue:           true,
			HasRequiredEvidence: true,
			Remark:              "逾期但仍在复核中的单据",
		},
		{
			OrderNo:             "TGFW20240601010",
			CustomerName:        "客户J-状态冲突测试",
			CustomerAccount:     "88880010",
			ProductName:         "测试产品J",
			ServiceType:         "投资顾问服务",
			Status:              models.StatusPendingSupplement,
			CurrentHandler:      "advisor02",
			Advisor:             "advisor02",
			Compliance:          "",
			Manager:             "",
			Version:             2,
			DueDate:             now.AddDate(0, 0, 15),
			IsOverdue:           false,
			HasRequiredEvidence: true,
			Remark:              "用于测试状态冲突和旧版本提交的样例",
		},
	}

	for i := range orders {
		if err := db.Create(&orders[i]).Error; err != nil {
			log.Printf("Failed to create order %s: %v", orders[i].OrderNo, err)
		}
	}

	attachments := []models.Attachment{
		{OrderID: 1, FileName: "风险测评书.pdf", FileType: "pdf", FileSize: 1024000, IsEvidence: true, UploadedBy: "advisor01"},
		{OrderID: 1, FileName: "身份证明.jpg", FileType: "jpg", FileSize: 512000, IsEvidence: true, UploadedBy: "advisor01"},
		{OrderID: 1, FileName: "服务协议.pdf", FileType: "pdf", FileSize: 2048000, IsEvidence: true, UploadedBy: "advisor01"},
		{OrderID: 2, FileName: "初步沟通记录.docx", FileType: "docx", FileSize: 256000, IsEvidence: false, UploadedBy: "advisor01"},
		{OrderID: 3, FileName: "风险测评书.pdf", FileType: "pdf", FileSize: 1024000, IsEvidence: true, UploadedBy: "advisor02"},
		{OrderID: 3, FileName: "身份证明.jpg", FileType: "jpg", FileSize: 512000, IsEvidence: true, UploadedBy: "advisor02"},
		{OrderID: 3, FileName: "资产证明.pdf", FileType: "pdf", FileSize: 768000, IsEvidence: true, UploadedBy: "advisor02"},
		{OrderID: 5, FileName: "风险测评书.pdf", FileType: "pdf", FileSize: 1024000, IsEvidence: true, UploadedBy: "advisor01"},
		{OrderID: 6, FileName: "完整材料包.zip", FileType: "zip", FileSize: 5120000, IsEvidence: true, UploadedBy: "advisor02"},
		{OrderID: 7, FileName: "全套申请材料.pdf", FileType: "pdf", FileSize: 3072000, IsEvidence: true, UploadedBy: "advisor01"},
		{OrderID: 8, FileName: "办结归档材料.pdf", FileType: "pdf", FileSize: 4096000, IsEvidence: true, UploadedBy: "manager01"},
		{OrderID: 9, FileName: "申请材料.pdf", FileType: "pdf", FileSize: 1536000, IsEvidence: true, UploadedBy: "advisor02"},
		{OrderID: 10, FileName: "材料1.pdf", FileType: "pdf", FileSize: 512000, IsEvidence: true, UploadedBy: "advisor02"},
	}

	for i := range attachments {
		if err := db.Create(&attachments[i]).Error; err != nil {
			log.Printf("Failed to create attachment: %v", err)
		}
	}

	processRecords := []models.ProcessRecord{
		{OrderID: 1, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor01", OperatorRole: models.RoleAdvisor, Remark: "理财顾问创建投顾服务单", IsSupplement: false, IsReturn: false},
		{OrderID: 2, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor01", OperatorRole: models.RoleAdvisor, Remark: "创建单据，材料不齐待补正", IsSupplement: false, IsReturn: false},
		{OrderID: 3, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "创建单据", IsSupplement: false, IsReturn: false},
		{OrderID: 3, FromStatus: models.StatusPendingSupplement, ToStatus: models.StatusUnderReview, Action: "提交复核", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "材料齐全，提交合规审查", IsSupplement: false, IsReturn: false},
		{OrderID: 4, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "创建单据，已逾期", IsSupplement: false, IsReturn: false},
		{OrderID: 5, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor01", OperatorRole: models.RoleAdvisor, Remark: "第一次创建", IsSupplement: false, IsReturn: false},
		{OrderID: 5, FromStatus: models.StatusPendingSupplement, ToStatus: models.StatusUnderReview, Action: "提交复核", Operator: "advisor01", OperatorRole: models.RoleAdvisor, Remark: "第一次提交", IsSupplement: false, IsReturn: false},
		{OrderID: 5, FromStatus: models.StatusUnderReview, ToStatus: models.StatusPendingSupplement, Action: "退回补正", Operator: "compliance01", OperatorRole: models.RoleCompliance, Remark: "材料不完整，缺少资产证明，退回补正", IsSupplement: false, IsReturn: true},
		{OrderID: 5, FromStatus: models.StatusPendingSupplement, ToStatus: models.StatusUnderReview, Action: "补正提交", Operator: "advisor01", OperatorRole: models.RoleAdvisor, Remark: "补充材料后再次提交", IsSupplement: true, IsReturn: false},
		{OrderID: 5, FromStatus: models.StatusUnderReview, ToStatus: models.StatusPendingSupplement, Action: "退回补正", Operator: "compliance01", OperatorRole: models.RoleCompliance, Remark: "仍有材料不符合要求，再次退回", IsSupplement: false, IsReturn: true},
		{OrderID: 6, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "创建单据", IsSupplement: false, IsReturn: false},
		{OrderID: 6, FromStatus: models.StatusPendingSupplement, ToStatus: models.StatusUnderReview, Action: "提交复核", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "提交合规审查", IsSupplement: false, IsReturn: false},
		{OrderID: 7, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor01", OperatorRole: models.RoleAdvisor, Remark: "创建单据", IsSupplement: false, IsReturn: false},
		{OrderID: 7, FromStatus: models.StatusPendingSupplement, ToStatus: models.StatusUnderReview, Action: "提交复核", Operator: "advisor01", OperatorRole: models.RoleAdvisor, Remark: "提交合规审查", IsSupplement: false, IsReturn: false},
		{OrderID: 7, FromStatus: models.StatusUnderReview, ToStatus: models.StatusUnderReview, Action: "合规通过", Operator: "compliance01", OperatorRole: models.RoleCompliance, Remark: "合规审查通过，提交经理复核", IsSupplement: false, IsReturn: false},
		{OrderID: 8, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor01", OperatorRole: models.RoleAdvisor, Remark: "创建单据", IsSupplement: false, IsReturn: false},
		{OrderID: 8, FromStatus: models.StatusPendingSupplement, ToStatus: models.StatusUnderReview, Action: "提交复核", Operator: "advisor01", OperatorRole: models.RoleAdvisor, Remark: "提交复核", IsSupplement: false, IsReturn: false},
		{OrderID: 8, FromStatus: models.StatusUnderReview, ToStatus: models.StatusUnderReview, Action: "合规通过", Operator: "compliance01", OperatorRole: models.RoleCompliance, Remark: "合规通过", IsSupplement: false, IsReturn: false},
		{OrderID: 8, FromStatus: models.StatusUnderReview, ToStatus: models.StatusCompleted, Action: "经理办结", Operator: "manager01", OperatorRole: models.RoleManager, Remark: "经理复核通过，办结归档", IsSupplement: false, IsReturn: false},
		{OrderID: 9, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "创建单据", IsSupplement: false, IsReturn: false},
		{OrderID: 9, FromStatus: models.StatusPendingSupplement, ToStatus: models.StatusUnderReview, Action: "提交复核", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "提交复核", IsSupplement: false, IsReturn: false},
		{OrderID: 10, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "创建测试单据", IsSupplement: false, IsReturn: false},
	}

	for i := range processRecords {
		if err := db.Create(&processRecords[i]).Error; err != nil {
			log.Printf("Failed to create process record: %v", err)
		}
	}

	exceptionReasons := []models.ExceptionReason{
		{OrderID: 2, ReasonType: "missing_evidence", Reason: "缺少风险测评书和身份证明文件，无法进行合规审查", ReportedBy: "compliance01", IsResolved: false},
		{OrderID: 4, ReasonType: "overdue", Reason: "单据已逾期3天，责任人未及时处理", ReportedBy: "system", IsResolved: false},
		{OrderID: 5, ReasonType: "return_supplement", Reason: "合规审查发现材料不完整，已退回补正2次", ReportedBy: "compliance01", IsResolved: false},
		{OrderID: 9, ReasonType: "overdue", Reason: "单据已逾期2天，仍在合规审查中", ReportedBy: "system", IsResolved: false},
	}

	for i := range exceptionReasons {
		if err := db.Create(&exceptionReasons[i]).Error; err != nil {
			log.Printf("Failed to create exception reason: %v", err)
		}
	}

	auditNotes := []models.AuditNote{
		{OrderID: 2, ExceptionType: "missing_evidence", Operator: "compliance01", OperatorRole: models.RoleCompliance, Content: "系统检测到提交时缺少必填证据材料，拦截操作并记录审计", Version: 1},
		{OrderID: 5, ExceptionType: "status_conflict", Operator: "advisor01", OperatorRole: models.RoleAdvisor, Content: "单据被退回后状态变更为待补正，原版本已过期，需要重新提交", Version: 2},
		{OrderID: 5, ExceptionType: "return_supplement", Operator: "compliance01", OperatorRole: models.RoleCompliance, Content: "合规审查未通过，退回补正，原因：资产证明文件不清晰", Version: 2},
		{OrderID: 10, ExceptionType: "version_conflict", Operator: "system", OperatorRole: "", Content: "检测到用户可能使用旧版本数据提交，系统将进行版本校验拦截", Version: 2},
	}

	for i := range auditNotes {
		if err := db.Create(&auditNotes[i]).Error; err != nil {
			log.Printf("Failed to create audit note: %v", err)
		}
	}

	log.Println("Seed data created successfully")
}

func GenerateOrderNo() string {
	now := time.Now()
	var count int64
	database.DB.Model(&models.InvestmentAdvisoryOrder{}).Where("created_at >= ?", time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())).Count(&count)
	return fmt.Sprintf("TGFW%s%04d", now.Format("20060102"), count+1)
}

func GetWarningLevel(dueDate time.Time, isOverdue bool) models.WarningLevel {
	if isOverdue || dueDate.Before(time.Now()) {
		return models.WarningOverdue
	}
	daysUntilDue := int(time.Until(dueDate).Hours() / 24)
	if daysUntilDue <= 3 {
		return models.WarningApproaching
	}
	return models.WarningNormal
}

func UpdateOverdueStatus(db *gorm.DB) {
	now := time.Now()
	db.Model(&models.InvestmentAdvisoryOrder{}).
		Where("status != ? AND due_date < ? AND is_overdue = ?", models.StatusCompleted, now, false).
		Update("is_overdue", true)
}
