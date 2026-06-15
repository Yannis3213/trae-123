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
			ServiceNode:         models.NodeAdvisory,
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
			FollowupStatus:      "pending",
			ArchiveStatus:       "pending",
		},
		{
			OrderNo:             "TGFW20240601002",
			CustomerName:        "客户B-缺材料",
			CustomerAccount:     "88880002",
			ProductName:         "成长型股票组合B",
			ServiceType:         "投资顾问服务",
			ServiceNode:         models.NodeAdvisory,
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
			FollowupStatus:      "pending",
			ArchiveStatus:       "pending",
		},
		{
			OrderNo:             "TGFW20240601003",
			CustomerName:        "客户C-临期处理",
			CustomerAccount:     "88880003",
			ProductName:         "平衡型基金组合C",
			ServiceType:         "投资顾问服务",
			ServiceNode:         models.NodeAdvisory,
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
			FollowupStatus:      "pending",
			ArchiveStatus:       "pending",
		},
		{
			OrderNo:             "TGFW20240601004",
			CustomerName:        "客户D-已逾期",
			CustomerAccount:     "88880004",
			ProductName:         "进取型股票组合D",
			ServiceType:         "投资顾问服务",
			ServiceNode:         models.NodeAdvisory,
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
			FollowupStatus:      "pending",
			ArchiveStatus:       "pending",
		},
		{
			OrderNo:             "TGFW20240601005",
			CustomerName:        "客户E-退回补正",
			CustomerAccount:     "88880005",
			ProductName:         "稳健型债券组合E",
			ServiceType:         "投资顾问服务",
			ServiceNode:         models.NodeAdvisory,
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
			FollowupStatus:      "pending",
			ArchiveStatus:       "pending",
		},
		{
			OrderNo:             "TGFW20240601006",
			CustomerName:        "客户F-复核中",
			CustomerAccount:     "88880006",
			ProductName:         "混合型理财组合F",
			ServiceType:         "投资顾问服务",
			ServiceNode:         models.NodeAdvisory,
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
			FollowupStatus:      "pending",
			ArchiveStatus:       "pending",
		},
		{
			OrderNo:             "TGFW20240601007",
			CustomerName:        "客户G-经理复核",
			CustomerAccount:     "88880007",
			ProductName:         "高端财富管理计划G",
			ServiceType:         "投资顾问服务",
			ServiceNode:         models.NodeAdvisory,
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
			FollowupStatus:      "pending",
			ArchiveStatus:       "pending",
		},
		{
			OrderNo:             "TGFW20240601008",
			CustomerName:        "客户H-已办结-待回访",
			CustomerAccount:     "88880008",
			ProductName:         "稳健型理财计划H",
			ServiceType:         "投资顾问服务",
			ServiceNode:         models.NodeFollowup,
			Status:              models.StatusCompleted,
			CurrentHandler:      "advisor01",
			Advisor:             "advisor01",
			Compliance:          "compliance01",
			Manager:             "manager01",
			Version:             3,
			DueDate:             now.AddDate(0, 0, -5),
			IsOverdue:           false,
			HasRequiredEvidence: true,
			Remark:              "已办结的历史单据，待回访确认",
			FollowupStatus:      "pending",
			ArchiveStatus:       "pending",
		},
		{
			OrderNo:             "TGFW20240601009",
			CustomerName:        "客户I-逾期复核中",
			CustomerAccount:     "88880009",
			ProductName:         "进取型组合I",
			ServiceType:         "投资顾问服务",
			ServiceNode:         models.NodeAdvisory,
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
			FollowupStatus:      "pending",
			ArchiveStatus:       "pending",
		},
		{
			OrderNo:             "TGFW20240601010",
			CustomerName:        "客户J-状态冲突测试",
			CustomerAccount:     "88880010",
			ProductName:         "测试产品J",
			ServiceType:         "投资顾问服务",
			ServiceNode:         models.NodeAdvisory,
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
			FollowupStatus:      "pending",
			ArchiveStatus:       "pending",
		},
		{
			OrderNo:             "TGFW20240601011",
			CustomerName:        "客户K-回访确认中",
			CustomerAccount:     "88880011",
			ProductName:         "增值服务计划K",
			ServiceType:         "投资顾问服务",
			ServiceNode:         models.NodeFollowup,
			Status:              models.StatusCompleted,
			CurrentHandler:      "advisor02",
			Advisor:             "advisor02",
			Compliance:          "compliance01",
			Manager:             "manager01",
			Version:             4,
			DueDate:             now.AddDate(0, 0, -10),
			IsOverdue:           false,
			HasRequiredEvidence: true,
			Remark:              "已完成投顾服务，正在进行客户回访确认",
			FollowupStatus:      "processing",
			ArchiveStatus:       "pending",
		},
		{
			OrderNo:             "TGFW20240601012",
			CustomerName:        "客户L-已回访待归档",
			CustomerAccount:     "88880012",
			ProductName:         "综合理财规划L",
			ServiceType:         "投资顾问服务",
			ServiceNode:         models.NodeArchive,
			Status:              models.StatusCompleted,
			CurrentHandler:      "compliance01",
			Advisor:             "advisor01",
			Compliance:          "compliance01",
			Manager:             "manager01",
			Version:             5,
			DueDate:             now.AddDate(0, 0, -15),
			IsOverdue:           false,
			HasRequiredEvidence: true,
			Remark:              "客户回访已确认，待合规留痕归档",
			FollowupStatus:      "completed",
			FollowupTime:        func() *time.Time { t := now.AddDate(0, 0, -8); return &t }(),
			FollowupOperator:    "advisor01",
			FollowupResult:      "客户对服务满意，确认已充分了解投资风险，回访录音已存档",
			ArchiveStatus:       "pending",
		},
		{
			OrderNo:             "TGFW20240601013",
			CustomerName:        "客户M-全部完成",
			CustomerAccount:     "88880013",
			ProductName:         "高端资产配置M",
			ServiceType:         "投资顾问服务",
			ServiceNode:         models.NodeArchive,
			Status:              models.StatusCompleted,
			CurrentHandler:      "",
			Advisor:             "advisor02",
			Compliance:          "compliance01",
			Manager:             "manager01",
			Version:             6,
			DueDate:             now.AddDate(0, 0, -20),
			IsOverdue:           false,
			HasRequiredEvidence: true,
			Remark:              "投顾服务、回访确认、留痕归档全部完成",
			FollowupStatus:      "completed",
			FollowupTime:        func() *time.Time { t := now.AddDate(0, 0, -18); return &t }(),
			FollowupOperator:    "advisor02",
			FollowupResult:      "客户表示非常满意，愿意继续合作，已推荐给朋友",
			ArchiveStatus:       "completed",
			ArchiveTime:         func() *time.Time { t := now.AddDate(0, 0, -15); return &t }(),
			ArchiveOperator:     "compliance01",
			ArchiveRemark:       "全部材料已整理归档，电子档案和纸质档案均已入库存档，档案编号：DA202406001",
		},
		{
			OrderNo:             "TGFW20240601014",
			CustomerName:        "客户N-可办理回访样例",
			CustomerAccount:     "88880014",
			ProductName:         "标准化理财服务N",
			ServiceType:         "投资顾问服务",
			ServiceNode:         models.NodeFollowup,
			Status:              models.StatusCompleted,
			CurrentHandler:      "advisor01",
			Advisor:             "advisor01",
			Compliance:          "compliance02",
			Manager:             "manager01",
			Version:             4,
			DueDate:             now.AddDate(0, 0, -6),
			IsOverdue:           false,
			HasRequiredEvidence: true,
			Remark:              "样例：已办结，advisor01 可进行回访确认操作",
			FollowupStatus:      "pending",
			ArchiveStatus:       "pending",
		},
		{
			OrderNo:             "TGFW20240601015",
			CustomerName:        "客户O-越权回访样例",
			CustomerAccount:     "88880015",
			ProductName:         "定制化投资方案O",
			ServiceType:         "投资顾问服务",
			ServiceNode:         models.NodeFollowup,
			Status:              models.StatusCompleted,
			CurrentHandler:      "advisor02",
			Advisor:             "advisor02",
			Compliance:          "compliance01",
			Manager:             "manager02",
			Version:             4,
			DueDate:             now.AddDate(0, 0, -7),
			IsOverdue:           false,
			HasRequiredEvidence: true,
			Remark:              "样例：理财顾问是 advisor02，advisor01 尝试操作将触发越权拦截",
			FollowupStatus:      "pending",
			ArchiveStatus:       "pending",
		},
		{
			OrderNo:             "TGFW20240601016",
			CustomerName:        "客户P-跳过回访归档样例",
			CustomerAccount:     "88880016",
			ProductName:         "基金定投计划P",
			ServiceType:         "投资顾问服务",
			ServiceNode:         models.NodeFollowup,
			Status:              models.StatusCompleted,
			CurrentHandler:      "advisor01",
			Advisor:             "advisor01",
			Compliance:          "compliance01",
			Manager:             "manager01",
			Version:             4,
			DueDate:             now.AddDate(0, 0, -8),
			IsOverdue:           false,
			HasRequiredEvidence: true,
			Remark:              "样例：回访未完成，compliance01 直接尝试归档将触发节点顺序冲突拦截",
			FollowupStatus:      "pending",
			ArchiveStatus:       "pending",
		},
		{
			OrderNo:             "TGFW20240601017",
			CustomerName:        "客户Q-可办理归档样例",
			CustomerAccount:     "88880017",
			ProductName:         "私募产品配置Q",
			ServiceType:         "投资顾问服务",
			ServiceNode:         models.NodeArchive,
			Status:              models.StatusCompleted,
			CurrentHandler:      "compliance02",
			Advisor:             "advisor02",
			Compliance:          "compliance02",
			Manager:             "manager02",
			Version:             5,
			DueDate:             now.AddDate(0, 0, -12),
			IsOverdue:           false,
			HasRequiredEvidence: true,
			Remark:              "样例：回访已完成，compliance02 可进行留痕归档操作",
			FollowupStatus:      "completed",
			FollowupTime:        func() *time.Time { t := now.AddDate(0, 0, -10); return &t }(),
			FollowupOperator:    "advisor02",
			FollowupResult:      "回访完成，客户已签署确认文件",
			ArchiveStatus:       "pending",
		},
		{
			OrderNo:             "TGFW20240601018",
			CustomerName:        "客户R-缺证据节点样例",
			CustomerAccount:     "88880018",
			ProductName:         "股票投顾服务R",
			ServiceType:         "投资顾问服务",
			ServiceNode:         models.NodeFollowup,
			Status:              models.StatusCompleted,
			CurrentHandler:      "advisor01",
			Advisor:             "advisor01",
			Compliance:          "compliance02",
			Manager:             "manager02",
			Version:             4,
			DueDate:             now.AddDate(0, 0, -5),
			IsOverdue:           false,
			HasRequiredEvidence: false,
			Remark:              "样例：缺少必填证据，节点操作将被拦截",
			FollowupStatus:      "pending",
			ArchiveStatus:       "pending",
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
		{OrderID: 11, FileName: "服务记录报告.pdf", FileType: "pdf", FileSize: 1200000, IsEvidence: true, UploadedBy: "advisor02"},
		{OrderID: 11, FileName: "客户沟通记录.docx", FileType: "docx", FileSize: 200000, IsEvidence: false, UploadedBy: "advisor02"},
		{OrderID: 11, FileName: "回访录音.mp3", FileType: "mp3", FileSize: 5120000, IsEvidence: true, UploadedBy: "advisor02"},
		{OrderID: 12, FileName: "回访确认书.pdf", FileType: "pdf", FileSize: 800000, IsEvidence: true, UploadedBy: "advisor01"},
		{OrderID: 12, FileName: "客户签字确认页.jpg", FileType: "jpg", FileSize: 600000, IsEvidence: true, UploadedBy: "advisor01"},
		{OrderID: 12, FileName: "服务质量评价表.docx", FileType: "docx", FileSize: 150000, IsEvidence: true, UploadedBy: "advisor01"},
		{OrderID: 13, FileName: "全套服务档案.pdf", FileType: "pdf", FileSize: 8192000, IsEvidence: true, UploadedBy: "compliance01"},
		{OrderID: 13, FileName: "归档确认单.pdf", FileType: "pdf", FileSize: 500000, IsEvidence: true, UploadedBy: "compliance01"},
		{OrderID: 13, FileName: "电子档案索引.xlsx", FileType: "xlsx", FileSize: 100000, IsEvidence: true, UploadedBy: "compliance01"},
		{OrderID: 14, FileName: "服务报告.pdf", FileType: "pdf", FileSize: 1000000, IsEvidence: true, UploadedBy: "advisor01"},
		{OrderID: 14, FileName: "客户确认函.pdf", FileType: "pdf", FileSize: 300000, IsEvidence: true, UploadedBy: "advisor01"},
		{OrderID: 15, FileName: "投资建议书.pdf", FileType: "pdf", FileSize: 800000, IsEvidence: true, UploadedBy: "advisor02"},
		{OrderID: 15, FileName: "风险告知书.pdf", FileType: "pdf", FileSize: 400000, IsEvidence: true, UploadedBy: "advisor02"},
		{OrderID: 16, FileName: "服务记录.pdf", FileType: "pdf", FileSize: 600000, IsEvidence: true, UploadedBy: "advisor01"},
		{OrderID: 17, FileName: "回访确认书.pdf", FileType: "pdf", FileSize: 500000, IsEvidence: true, UploadedBy: "advisor02"},
		{OrderID: 17, FileName: "客户签字页.jpg", FileType: "jpg", FileSize: 300000, IsEvidence: true, UploadedBy: "advisor02"},
		{OrderID: 17, FileName: "归档材料清单.xlsx", FileType: "xlsx", FileSize: 80000, IsEvidence: true, UploadedBy: "compliance02"},
		{OrderID: 18, FileName: "不完整材料.pdf", FileType: "pdf", FileSize: 200000, IsEvidence: false, UploadedBy: "advisor01"},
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
		{OrderID: 8, FromStatus: models.StatusUnderReview, ToStatus: models.StatusCompleted, Action: "经理办结", Operator: "manager01", OperatorRole: models.RoleManager, Remark: "经理复核通过，办结归档，待回访确认", IsSupplement: false, IsReturn: false},
		{OrderID: 9, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "创建单据", IsSupplement: false, IsReturn: false},
		{OrderID: 9, FromStatus: models.StatusPendingSupplement, ToStatus: models.StatusUnderReview, Action: "提交复核", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "提交复核", IsSupplement: false, IsReturn: false},
		{OrderID: 10, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "创建测试单据", IsSupplement: false, IsReturn: false},
		{OrderID: 11, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "创建投顾服务单", IsSupplement: false, IsReturn: false},
		{OrderID: 11, FromStatus: models.StatusPendingSupplement, ToStatus: models.StatusUnderReview, Action: "提交复核", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "材料齐全，提交合规审查", IsSupplement: false, IsReturn: false},
		{OrderID: 11, FromStatus: models.StatusUnderReview, ToStatus: models.StatusUnderReview, Action: "合规通过", Operator: "compliance01", OperatorRole: models.RoleCompliance, Remark: "合规审查通过", IsSupplement: false, IsReturn: false},
		{OrderID: 11, FromStatus: models.StatusUnderReview, ToStatus: models.StatusCompleted, Action: "经理办结", Operator: "manager01", OperatorRole: models.RoleManager, Remark: "经理复核通过，办结归档", IsSupplement: false, IsReturn: false},
		{OrderID: 11, FromStatus: models.StatusCompleted, ToStatus: models.StatusCompleted, Action: "回访确认", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "正在进行客户回访确认，节点：回访确认", IsSupplement: false, IsReturn: false},
		{OrderID: 12, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor01", OperatorRole: models.RoleAdvisor, Remark: "创建投顾服务单", IsSupplement: false, IsReturn: false},
		{OrderID: 12, FromStatus: models.StatusPendingSupplement, ToStatus: models.StatusUnderReview, Action: "提交复核", Operator: "advisor01", OperatorRole: models.RoleAdvisor, Remark: "提交复核", IsSupplement: false, IsReturn: false},
		{OrderID: 12, FromStatus: models.StatusUnderReview, ToStatus: models.StatusUnderReview, Action: "合规通过", Operator: "compliance01", OperatorRole: models.RoleCompliance, Remark: "合规审查通过", IsSupplement: false, IsReturn: false},
		{OrderID: 12, FromStatus: models.StatusUnderReview, ToStatus: models.StatusCompleted, Action: "经理办结", Operator: "manager01", OperatorRole: models.RoleManager, Remark: "经理复核通过", IsSupplement: false, IsReturn: false},
		{OrderID: 12, FromStatus: models.StatusCompleted, ToStatus: models.StatusCompleted, Action: "回访确认", Operator: "advisor01", OperatorRole: models.RoleAdvisor, Remark: "客户回访确认完成，客户表示满意，节点：留痕归档", IsSupplement: false, IsReturn: false},
		{OrderID: 13, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "创建高端资产配置服务单", IsSupplement: false, IsReturn: false},
		{OrderID: 13, FromStatus: models.StatusPendingSupplement, ToStatus: models.StatusUnderReview, Action: "提交复核", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "材料齐全，提交复核", IsSupplement: false, IsReturn: false},
		{OrderID: 13, FromStatus: models.StatusUnderReview, ToStatus: models.StatusUnderReview, Action: "合规通过", Operator: "compliance01", OperatorRole: models.RoleCompliance, Remark: "合规审查通过，材料完整", IsSupplement: false, IsReturn: false},
		{OrderID: 13, FromStatus: models.StatusUnderReview, ToStatus: models.StatusCompleted, Action: "经理办结", Operator: "manager01", OperatorRole: models.RoleManager, Remark: "经理复核通过，办结", IsSupplement: false, IsReturn: false},
		{OrderID: 13, FromStatus: models.StatusCompleted, ToStatus: models.StatusCompleted, Action: "回访确认", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "客户回访确认完成，客户非常满意，愿意继续合作", IsSupplement: false, IsReturn: false},
		{OrderID: 13, FromStatus: models.StatusCompleted, ToStatus: models.StatusCompleted, Action: "留痕归档", Operator: "compliance01", OperatorRole: models.RoleCompliance, Remark: "全部材料整理归档完成，电子档案和纸质档案均已入库存档", IsSupplement: false, IsReturn: false},
		{OrderID: 14, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor01", OperatorRole: models.RoleAdvisor, Remark: "创建标准化理财服务单", IsSupplement: false, IsReturn: false},
		{OrderID: 14, FromStatus: models.StatusPendingSupplement, ToStatus: models.StatusUnderReview, Action: "提交复核", Operator: "advisor01", OperatorRole: models.RoleAdvisor, Remark: "材料齐全提交复核", IsSupplement: false, IsReturn: false},
		{OrderID: 14, FromStatus: models.StatusUnderReview, ToStatus: models.StatusUnderReview, Action: "合规通过", Operator: "compliance02", OperatorRole: models.RoleCompliance, Remark: "合规审查通过", IsSupplement: false, IsReturn: false},
		{OrderID: 14, FromStatus: models.StatusUnderReview, ToStatus: models.StatusCompleted, Action: "经理办结", Operator: "manager01", OperatorRole: models.RoleManager, Remark: "经理复核通过办结，待回访确认", IsSupplement: false, IsReturn: false},
		{OrderID: 15, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "创建定制化投资方案服务单", IsSupplement: false, IsReturn: false},
		{OrderID: 15, FromStatus: models.StatusPendingSupplement, ToStatus: models.StatusUnderReview, Action: "提交复核", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "材料齐全提交复核", IsSupplement: false, IsReturn: false},
		{OrderID: 15, FromStatus: models.StatusUnderReview, ToStatus: models.StatusUnderReview, Action: "合规通过", Operator: "compliance01", OperatorRole: models.RoleCompliance, Remark: "合规审查通过", IsSupplement: false, IsReturn: false},
		{OrderID: 15, FromStatus: models.StatusUnderReview, ToStatus: models.StatusCompleted, Action: "经理办结", Operator: "manager02", OperatorRole: models.RoleManager, Remark: "经理复核通过办结", IsSupplement: false, IsReturn: false},
		{OrderID: 16, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor01", OperatorRole: models.RoleAdvisor, Remark: "创建基金定投服务单", IsSupplement: false, IsReturn: false},
		{OrderID: 16, FromStatus: models.StatusPendingSupplement, ToStatus: models.StatusUnderReview, Action: "提交复核", Operator: "advisor01", OperatorRole: models.RoleAdvisor, Remark: "提交复核", IsSupplement: false, IsReturn: false},
		{OrderID: 16, FromStatus: models.StatusUnderReview, ToStatus: models.StatusUnderReview, Action: "合规通过", Operator: "compliance01", OperatorRole: models.RoleCompliance, Remark: "合规通过", IsSupplement: false, IsReturn: false},
		{OrderID: 16, FromStatus: models.StatusUnderReview, ToStatus: models.StatusCompleted, Action: "经理办结", Operator: "manager01", OperatorRole: models.RoleManager, Remark: "经理办结", IsSupplement: false, IsReturn: false},
		{OrderID: 17, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "创建私募产品配置服务单", IsSupplement: false, IsReturn: false},
		{OrderID: 17, FromStatus: models.StatusPendingSupplement, ToStatus: models.StatusUnderReview, Action: "提交复核", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "提交复核", IsSupplement: false, IsReturn: false},
		{OrderID: 17, FromStatus: models.StatusUnderReview, ToStatus: models.StatusUnderReview, Action: "合规通过", Operator: "compliance02", OperatorRole: models.RoleCompliance, Remark: "合规审查通过", IsSupplement: false, IsReturn: false},
		{OrderID: 17, FromStatus: models.StatusUnderReview, ToStatus: models.StatusCompleted, Action: "经理办结", Operator: "manager02", OperatorRole: models.RoleManager, Remark: "经理复核通过办结", IsSupplement: false, IsReturn: false},
		{OrderID: 17, FromStatus: models.StatusCompleted, ToStatus: models.StatusCompleted, Action: "回访确认", Operator: "advisor02", OperatorRole: models.RoleAdvisor, Remark: "回访完成，客户已签署确认文件，待合规归档", IsSupplement: false, IsReturn: false},
		{OrderID: 18, FromStatus: "", ToStatus: models.StatusPendingSupplement, Action: "创建", Operator: "advisor01", OperatorRole: models.RoleAdvisor, Remark: "创建股票投顾服务单", IsSupplement: false, IsReturn: false},
		{OrderID: 18, FromStatus: models.StatusPendingSupplement, ToStatus: models.StatusUnderReview, Action: "提交复核", Operator: "advisor01", OperatorRole: models.RoleAdvisor, Remark: "提交复核（证据不齐仍通过异常路径办结用于测试节点拦截）", IsSupplement: false, IsReturn: false},
		{OrderID: 18, FromStatus: models.StatusUnderReview, ToStatus: models.StatusUnderReview, Action: "合规通过", Operator: "compliance02", OperatorRole: models.RoleCompliance, Remark: "合规审查通过", IsSupplement: false, IsReturn: false},
		{OrderID: 18, FromStatus: models.StatusUnderReview, ToStatus: models.StatusCompleted, Action: "经理办结", Operator: "manager02", OperatorRole: models.RoleManager, Remark: "经理办结（用于测试缺证据节点拦截）", IsSupplement: false, IsReturn: false},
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
