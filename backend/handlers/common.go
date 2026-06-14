package handlers

import (
	"settlement-system/middleware"
	"settlement-system/models"
	"settlement-system/utils"
	"time"

	"github.com/gofiber/fiber/v2"
)

func GetCurrentUser(c *fiber.Ctx) error {
	user := middleware.GetUser(c)
	return c.JSON(fiber.Map{
		"success": true,
		"data": fiber.Map{
			"userId":   user.UserID,
			"userName": user.UserName,
			"role":     user.Role,
			"roleName": middleware.RoleName(user.Role),
		},
	})
}

func GetRoleList(c *fiber.Ctx) error {
	roles := []fiber.Map{
		{"role": models.RoleRegistrar, "roleName": "团长结算登记员", "description": "负责发起、补正团长结算单"},
		{"role": models.RoleAuditor, "roleName": "团长结算审核主管", "description": "负责过程核验、办理结算单"},
		{"role": models.RoleReviewer, "roleName": "社区团购平台复核负责人", "description": "负责复核归档、状态同步"},
	}
	return c.JSON(fiber.Map{
		"success": true,
		"data":    roles,
	})
}

func InitSeedData(c *fiber.Ctx) error {
	var userCount int64
	utils.DB.Model(&models.User{}).Count(&userCount)
	if userCount > 0 {
		return c.JSON(fiber.Map{
			"success": true,
			"message": "数据已存在，无需重复初始化",
		})
	}

	users := []models.User{
		{Username: "registrar01", RealName: "张登记", Role: models.RoleRegistrar, Phone: "13800138001", City: "上海"},
		{Username: "registrar02", RealName: "李登记", Role: models.RoleRegistrar, Phone: "13800138002", City: "北京"},
		{Username: "auditor01", RealName: "王审核", Role: models.RoleAuditor, Phone: "13800138003", City: "上海"},
		{Username: "auditor02", RealName: "赵审核", Role: models.RoleAuditor, Phone: "13800138004", City: "北京"},
		{Username: "reviewer01", RealName: "钱复核", Role: models.RoleReviewer, Phone: "13800138005", City: "上海"},
		{Username: "reviewer02", RealName: "孙复核", Role: models.RoleReviewer, Phone: "13800138006", City: "北京"},
	}
	utils.DB.Create(&users)

	leaders := []models.GroupLeader{
		{LeaderName: "陈团长", LeaderPhone: "13900139001", CommunityName: "阳光花园小区", City: "上海", Status: "active"},
		{LeaderName: "刘团长", LeaderPhone: "13900139002", CommunityName: "幸福里社区", City: "上海", Status: "active"},
		{LeaderName: "周团长", LeaderPhone: "13900139003", CommunityName: "金茂府小区", City: "北京", Status: "active"},
		{LeaderName: "吴团长", LeaderPhone: "13900139004", CommunityName: "万科城社区", City: "北京", Status: "active"},
		{LeaderName: "郑团长", LeaderPhone: "13900139005", CommunityName: "保利花园", City: "上海", Status: "active"},
	}
	utils.DB.Create(&leaders)

	now := timeNow()
	period := "2024-06"

	orders := []models.SettlementOrder{
		{
			OrderNo: utils.GenerateOrderNo(period), LeaderID: 1, LeaderName: "陈团长",
			LeaderPhone: "13900139001", CommunityName: "阳光花园小区", City: "上海",
			Period: period, TotalAmount: 12580.50, Commission: 629.03,
			Status: models.StatusPending, CurrentNode: "verification",
			RegistrarID: 1, RegistrarName: "张登记",
			HandlerID: 3, HandlerName: "王审核",
			DueDate: now.AddDate(0, 0, 5), WarningLevel: models.WarningNormal,
			Version: 1, Remark: "6月份团长结算单，销售明细齐全",
		},
		{
			OrderNo: utils.GenerateOrderNo(period), LeaderID: 2, LeaderName: "刘团长",
			LeaderPhone: "13900139002", CommunityName: "幸福里社区", City: "上海",
			Period: period, TotalAmount: 8920.00, Commission: 446.00,
			Status: models.StatusPending, CurrentNode: "verification",
			RegistrarID: 1, RegistrarName: "张登记",
			HandlerID: 3, HandlerName: "王审核",
			DueDate: now.AddDate(0, 0, 1), WarningLevel: models.WarningNearDue,
			Version: 1, Remark: "临期预警，需要尽快处理",
		},
		{
			OrderNo: utils.GenerateOrderNo(period), LeaderID: 3, LeaderName: "周团长",
			LeaderPhone: "13900139003", CommunityName: "金茂府小区", City: "北京",
			Period: period, TotalAmount: 15680.80, Commission: 784.04,
			Status: models.StatusApproved, CurrentNode: "review",
			RegistrarID: 2, RegistrarName: "李登记",
			AuditorID: 4, AuditorName: "赵审核",
			HandlerID: 5, HandlerName: "钱复核",
			DueDate: now.AddDate(0, 0, -2), WarningLevel: models.WarningOverdue,
			Version: 2, Remark: "已通过审核，等待复核归档",
		},
		{
			OrderNo: utils.GenerateOrderNo(period), LeaderID: 4, LeaderName: "吴团长",
			LeaderPhone: "13900139004", CommunityName: "万科城社区", City: "北京",
			Period: period, TotalAmount: 6750.00, Commission: 337.50,
			Status: models.StatusReturned, CurrentNode: "registration",
			RegistrarID: 2, RegistrarName: "李登记",
			AuditorID: 4, AuditorName: "赵审核",
			HandlerID: 2, HandlerName: "李登记",
			DueDate: now.AddDate(0, 0, 7), WarningLevel: models.WarningNormal,
			Version: 2, Remark: "退回补正：缺少销售凭证附件",
		},
		{
			OrderNo: utils.GenerateOrderNo(period), LeaderID: 5, LeaderName: "郑团长",
			LeaderPhone: "13900139005", CommunityName: "保利花园", City: "上海",
			Period: period, TotalAmount: 23450.00, Commission: 1172.50,
			Status: models.StatusSynced, CurrentNode: "archive",
			RegistrarID: 1, RegistrarName: "张登记",
			AuditorID: 3, AuditorName: "王审核",
			ReviewerID: 5, ReviewerName: "钱复核",
			DueDate: now.AddDate(0, 0, -10), WarningLevel: models.WarningNormal,
			Version: 3, Remark: "已完成全部流程，数据已同步财务系统",
		},
	}
	utils.DB.Create(&orders)

	attachments := []models.Attachment{
		{OrderID: 1, FileName: "销售明细报表.xlsx", FileType: "xlsx", FileSize: 24576, FileURL: "/attachments/sales_01.xlsx", Category: "sales_report", UploaderID: 1, Uploader: "张登记"},
		{OrderID: 1, FileName: "团长佣金确认单.pdf", FileType: "pdf", FileSize: 102400, FileURL: "/attachments/commission_01.pdf", Category: "commission_confirm", UploaderID: 1, Uploader: "张登记"},
		{OrderID: 2, FileName: "销售明细报表.xlsx", FileType: "xlsx", FileSize: 18432, FileURL: "/attachments/sales_02.xlsx", Category: "sales_report", UploaderID: 1, Uploader: "张登记"},
		{OrderID: 3, FileName: "销售明细报表.xlsx", FileType: "xlsx", FileSize: 32768, FileURL: "/attachments/sales_03.xlsx", Category: "sales_report", UploaderID: 2, Uploader: "李登记"},
		{OrderID: 3, FileName: "团长佣金确认单.pdf", FileType: "pdf", FileSize: 95232, FileURL: "/attachments/commission_03.pdf", Category: "commission_confirm", UploaderID: 2, Uploader: "李登记"},
		{OrderID: 3, FileName: "审核通过凭证.pdf", FileType: "pdf", FileSize: 51200, FileURL: "/attachments/audit_03.pdf", Category: "audit_voucher", UploaderID: 4, Uploader: "赵审核"},
		{OrderID: 4, FileName: "销售明细报表.xlsx", FileType: "xlsx", FileSize: 15360, FileURL: "/attachments/sales_04.xlsx", Category: "sales_report", UploaderID: 2, Uploader: "李登记"},
		{OrderID: 5, FileName: "销售明细报表.xlsx", FileType: "xlsx", FileSize: 45056, FileURL: "/attachments/sales_05.xlsx", Category: "sales_report", UploaderID: 1, Uploader: "张登记"},
		{OrderID: 5, FileName: "团长佣金确认单.pdf", FileType: "pdf", FileSize: 122880, FileURL: "/attachments/commission_05.pdf", Category: "commission_confirm", UploaderID: 1, Uploader: "张登记"},
		{OrderID: 5, FileName: "复核归档凭证.pdf", FileType: "pdf", FileSize: 67584, FileURL: "/attachments/review_05.pdf", Category: "review_voucher", UploaderID: 5, Uploader: "钱复核"},
	}
	utils.DB.Create(&attachments)

	processRecords := []models.ProcessRecord{
		{OrderID: 1, Node: "registration", Action: "create", FromStatus: "", ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "创建6月份团长结算单"},
		{OrderID: 1, Node: "registration", Action: "submit", FromStatus: models.StatusPending, ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "提交审核"},
		{OrderID: 2, Node: "registration", Action: "create", FromStatus: "", ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "创建6月份团长结算单"},
		{OrderID: 3, Node: "registration", Action: "create", FromStatus: "", ToStatus: models.StatusPending, OperatorID: 2, Operator: "李登记", OperatorRole: models.RoleRegistrar, Remark: "创建6月份团长结算单"},
		{OrderID: 3, Node: "verification", Action: "approve", FromStatus: models.StatusPending, ToStatus: models.StatusApproved, OperatorID: 4, Operator: "赵审核", OperatorRole: models.RoleAuditor, Remark: "审核通过，佣金核算正确"},
		{OrderID: 4, Node: "registration", Action: "create", FromStatus: "", ToStatus: models.StatusPending, OperatorID: 2, Operator: "李登记", OperatorRole: models.RoleRegistrar, Remark: "创建6月份团长结算单"},
		{OrderID: 4, Node: "verification", Action: "return", FromStatus: models.StatusPending, ToStatus: models.StatusReturned, OperatorID: 4, Operator: "赵审核", OperatorRole: models.RoleAuditor, Remark: "缺少佣金确认单，退回补正"},
		{OrderID: 5, Node: "registration", Action: "create", FromStatus: "", ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "创建6月份团长结算单"},
		{OrderID: 5, Node: "verification", Action: "approve", FromStatus: models.StatusPending, ToStatus: models.StatusApproved, OperatorID: 3, Operator: "王审核", OperatorRole: models.RoleAuditor, Remark: "审核通过"},
		{OrderID: 5, Node: "review", Action: "review", FromStatus: models.StatusApproved, ToStatus: models.StatusSynced, OperatorID: 5, Operator: "钱复核", OperatorRole: models.RoleReviewer, Remark: "复核通过，已同步财务系统"},
	}
	utils.DB.Create(&processRecords)

	exceptions := []models.ExceptionReason{
		{OrderID: 4, ReasonType: "missing_evidence", Reason: "缺少团长佣金确认单附件，无法确认佣金金额", Node: "verification", OperatorID: 4, Operator: "赵审核", IsResolved: false},
	}
	utils.DB.Create(&exceptions)

	return c.JSON(fiber.Map{
		"success": true,
		"message": "种子数据初始化成功",
		"data": fiber.Map{
			"users":       len(users),
			"leaders":     len(leaders),
			"orders":      len(orders),
			"attachments": len(attachments),
			"records":     len(processRecords),
			"exceptions":  len(exceptions),
		},
	})
}

func timeNow() time.Time {
	return timeNowFunc()
}

var timeNowFunc = func() time.Time {
	return time.Now()
}
