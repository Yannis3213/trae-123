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
	forceReset := c.Query("force") == "true"

	if forceReset {
		utils.DB.Migrator().DropTable(
			&models.ProcessRecord{},
			&models.ExceptionReason{},
			&models.AuditNote{},
			&models.Attachment{},
			&models.SettlementOrder{},
			&models.GroupLeader{},
			&models.User{},
		)
		utils.DB.Migrator().AutoMigrate(
			&models.User{},
			&models.GroupLeader{},
			&models.SettlementOrder{},
			&models.Attachment{},
			&models.ProcessRecord{},
			&models.ExceptionReason{},
			&models.AuditNote{},
		)
	}

	var userCount int64
	utils.DB.Model(&models.User{}).Count(&userCount)
	if userCount > 0 && !forceReset {
		return c.JSON(fiber.Map{
			"success": true,
			"message": "数据已存在，无需重复初始化。如需重置请使用 ?force=true",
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
		{LeaderName: "马团长", LeaderPhone: "13900139006", CommunityName: "翠湖天地", City: "上海", Status: "active"},
		{LeaderName: "黄团长", LeaderPhone: "13900139007", CommunityName: "融科天城", City: "北京", Status: "active"},
		{LeaderName: "林团长", LeaderPhone: "13900139008", CommunityName: "碧桂园社区", City: "上海", Status: "active"},
		{LeaderName: "何团长", LeaderPhone: "13900139009", CommunityName: "恒大华府", City: "北京", Status: "active"},
		{LeaderName: "罗团长", LeaderPhone: "13900139010", CommunityName: "融创滨江", City: "上海", Status: "active"},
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
			Version: 1, Remark: "【场景1：正常流程待核验】6月团长结算单，销售明细和佣金确认单齐全，等待审核主管核验",
		},
		{
			OrderNo: utils.GenerateOrderNo(period), LeaderID: 2, LeaderName: "刘团长",
			LeaderPhone: "13900139002", CommunityName: "幸福里社区", City: "上海",
			Period: period, TotalAmount: 8920.00, Commission: 446.00,
			Status: models.StatusPending, CurrentNode: "verification",
			RegistrarID: 1, RegistrarName: "张登记",
			HandlerID: 3, HandlerName: "王审核",
			DueDate: now.AddDate(0, 0, 1), WarningLevel: models.WarningNearDue,
			Version: 1, Remark: "【场景2：临期预警】临期预警，需要尽快处理，否则将逾期",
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
			Version: 2, Remark: "【场景3：逾期待复核】已通过审核但等待复核归档，已逾期，批量推进时会被拦截",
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
			Version: 2, Remark: "【场景4：退回补正】核验退回：缺少团长佣金确认单，登记员需补正后重新提交",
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
			Version: 3, Remark: "【场景5：已完成】已完成全部流程，数据已同步财务系统",
		},
		{
			OrderNo: utils.GenerateOrderNo(period), LeaderID: 6, LeaderName: "马团长",
			LeaderPhone: "13900139006", CommunityName: "翠湖天地", City: "上海",
			Period: period, TotalAmount: 18900.00, Commission: 945.00,
			Status: models.StatusPending, CurrentNode: "verification",
			RegistrarID: 1, RegistrarName: "张登记",
			HandlerID: 3, HandlerName: "王审核",
			DueDate: now.AddDate(0, 0, -5), WarningLevel: models.WarningOverdue,
			Version: 1, Remark: "【场景6：缺材料+逾期】核验环节，缺少必填销售明细报表，已逾期5天",
		},
		{
			OrderNo: utils.GenerateOrderNo(period), LeaderID: 7, LeaderName: "黄团长",
			LeaderPhone: "13900139007", CommunityName: "融科天城", City: "北京",
			Period: period, TotalAmount: 45200.00, Commission: 2260.00,
			Status: models.StatusPending, CurrentNode: "verification",
			RegistrarID: 2, RegistrarName: "李登记",
			HandlerID: 4, HandlerName: "赵审核",
			DueDate: now.AddDate(0, 0, 3), WarningLevel: models.WarningNearDue,
			Version: 1, Remark: "【场景7：处理人越权】当前处理人为赵审核(ID=4)，王审核(ID=3)越权办理会被拦截",
		},
		{
			OrderNo: utils.GenerateOrderNo(period), LeaderID: 8, LeaderName: "林团长",
			LeaderPhone: "13900139008", CommunityName: "碧桂园社区", City: "上海",
			Period: period, TotalAmount: 31200.00, Commission: 1560.00,
			Status: models.StatusPending, CurrentNode: "verification",
			RegistrarID: 1, RegistrarName: "张登记",
			HandlerID: 3, HandlerName: "王审核",
			DueDate: now.AddDate(0, 0, 4), WarningLevel: models.WarningNormal,
			Version: 5, Remark: "【场景8：版本冲突/旧版本】当前版本 v5，传 v1/v0/不传 version 都会被拦截（测试 version_conflict）",
		},
		{
			OrderNo: utils.GenerateOrderNo(period), LeaderID: 9, LeaderName: "何团长",
			LeaderPhone: "13900139009", CommunityName: "恒大华府", City: "北京",
			Period: period, TotalAmount: 27800.00, Commission: 1390.00,
			Status: models.StatusApproved, CurrentNode: "review",
			RegistrarID: 2, RegistrarName: "李登记",
			AuditorID: 4, AuditorName: "赵审核",
			HandlerID: 5, HandlerName: "钱复核",
			DueDate: now.AddDate(0, 0, 2), WarningLevel: models.WarningNormal,
			Version: 3, Remark: "【场景9：节点错配】当前在复核节点，调用核验接口会返回 node_mismatch",
		},
		{
			OrderNo: utils.GenerateOrderNo(period), LeaderID: 10, LeaderName: "罗团长",
			LeaderPhone: "13900139010", CommunityName: "融创滨江", City: "上海",
			Period: period, TotalAmount: 52300.00, Commission: 2615.00,
			Status: models.StatusPending, CurrentNode: "registration",
			RegistrarID: 1, RegistrarName: "张登记",
			HandlerID: 1, HandlerName: "张登记",
			DueDate: now.AddDate(0, 0, 6), WarningLevel: models.WarningNormal,
			Version: 1, Remark: "【场景10：角色伪装】真实角色是登记员(ID=1)，在请求头伪装成 auditor/reviewer 会被拦截（permission_denied）",
		},
	}
	utils.DB.Create(&orders)

	attachments := []models.Attachment{
		{OrderID: 1, FileName: "陈团长-6月销售明细报表.xlsx", FileType: "xlsx", FileSize: 24576, FileURL: "/attachments/sales_01.xlsx", Category: "sales_report", UploaderID: 1, Uploader: "张登记"},
		{OrderID: 1, FileName: "陈团长-6月佣金确认单.pdf", FileType: "pdf", FileSize: 102400, FileURL: "/attachments/commission_01.pdf", Category: "commission_confirm", UploaderID: 1, Uploader: "张登记"},
		{OrderID: 1, FileName: "陈团长-配送签收清单.zip", FileType: "zip", FileSize: 512000, FileURL: "/attachments/delivery_01.zip", Category: "delivery_list", UploaderID: 1, Uploader: "张登记"},

		{OrderID: 2, FileName: "刘团长-6月销售明细报表.xlsx", FileType: "xlsx", FileSize: 18432, FileURL: "/attachments/sales_02.xlsx", Category: "sales_report", UploaderID: 1, Uploader: "张登记"},
		{OrderID: 2, FileName: "刘团长-6月佣金确认单.pdf", FileType: "pdf", FileSize: 98304, FileURL: "/attachments/commission_02.pdf", Category: "commission_confirm", UploaderID: 1, Uploader: "张登记"},

		{OrderID: 3, FileName: "周团长-6月销售明细报表.xlsx", FileType: "xlsx", FileSize: 32768, FileURL: "/attachments/sales_03.xlsx", Category: "sales_report", UploaderID: 2, Uploader: "李登记"},
		{OrderID: 3, FileName: "周团长-6月佣金确认单.pdf", FileType: "pdf", FileSize: 95232, FileURL: "/attachments/commission_03.pdf", Category: "commission_confirm", UploaderID: 2, Uploader: "李登记"},
		{OrderID: 3, FileName: "周团长-审核通过凭证.pdf", FileType: "pdf", FileSize: 51200, FileURL: "/attachments/audit_03.pdf", Category: "audit_voucher", UploaderID: 4, Uploader: "赵审核"},

		{OrderID: 4, FileName: "吴团长-6月销售明细报表.xlsx", FileType: "xlsx", FileSize: 15360, FileURL: "/attachments/sales_04.xlsx", Category: "sales_report", UploaderID: 2, Uploader: "李登记"},

		{OrderID: 5, FileName: "郑团长-6月销售明细报表.xlsx", FileType: "xlsx", FileSize: 45056, FileURL: "/attachments/sales_05.xlsx", Category: "sales_report", UploaderID: 1, Uploader: "张登记"},
		{OrderID: 5, FileName: "郑团长-6月佣金确认单.pdf", FileType: "pdf", FileSize: 122880, FileURL: "/attachments/commission_05.pdf", Category: "commission_confirm", UploaderID: 1, Uploader: "张登记"},
		{OrderID: 5, FileName: "郑团长-审核通过凭证.pdf", FileType: "pdf", FileSize: 49152, FileURL: "/attachments/audit_05.pdf", Category: "audit_voucher", UploaderID: 3, Uploader: "王审核"},
		{OrderID: 5, FileName: "郑团长-复核归档凭证.pdf", FileType: "pdf", FileSize: 67584, FileURL: "/attachments/review_05.pdf", Category: "review_voucher", UploaderID: 5, Uploader: "钱复核"},

		{OrderID: 6, FileName: "马团长-6月佣金确认单.pdf", FileType: "pdf", FileSize: 86016, FileURL: "/attachments/commission_06.pdf", Category: "commission_confirm", UploaderID: 1, Uploader: "张登记"},

		{OrderID: 7, FileName: "黄团长-6月销售明细报表.xlsx", FileType: "xlsx", FileSize: 53248, FileURL: "/attachments/sales_07.xlsx", Category: "sales_report", UploaderID: 2, Uploader: "李登记"},
		{OrderID: 7, FileName: "黄团长-6月佣金确认单.pdf", FileType: "pdf", FileSize: 112640, FileURL: "/attachments/commission_07.pdf", Category: "commission_confirm", UploaderID: 2, Uploader: "李登记"},

		{OrderID: 8, FileName: "林团长-6月销售明细报表.xlsx", FileType: "xlsx", FileSize: 40960, FileURL: "/attachments/sales_08.xlsx", Category: "sales_report", UploaderID: 1, Uploader: "张登记"},
		{OrderID: 8, FileName: "林团长-6月佣金确认单.pdf", FileType: "pdf", FileSize: 106496, FileURL: "/attachments/commission_08.pdf", Category: "commission_confirm", UploaderID: 1, Uploader: "张登记"},

		{OrderID: 9, FileName: "何团长-6月销售明细报表.xlsx", FileType: "xlsx", FileSize: 36864, FileURL: "/attachments/sales_09.xlsx", Category: "sales_report", UploaderID: 2, Uploader: "李登记"},
		{OrderID: 9, FileName: "何团长-6月佣金确认单.pdf", FileType: "pdf", FileSize: 92160, FileURL: "/attachments/commission_09.pdf", Category: "commission_confirm", UploaderID: 2, Uploader: "李登记"},
		{OrderID: 9, FileName: "何团长-审核通过凭证.pdf", FileType: "pdf", FileSize: 47104, FileURL: "/attachments/audit_09.pdf", Category: "audit_voucher", UploaderID: 4, Uploader: "赵审核"},

		{OrderID: 10, FileName: "罗团长-6月销售明细报表.xlsx", FileType: "xlsx", FileSize: 62464, FileURL: "/attachments/sales_10.xlsx", Category: "sales_report", UploaderID: 1, Uploader: "张登记"},
	}
	utils.DB.Create(&attachments)

	processRecords := []models.ProcessRecord{
		{OrderID: 1, Node: "registration", Action: "create", FromStatus: "", ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "创建6月团长结算单"},
		{OrderID: 1, Node: "registration", Action: "upload_attachment", FromStatus: models.StatusPending, ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "上传附件：陈团长-6月销售明细报表.xlsx [sales_report]"},
		{OrderID: 1, Node: "registration", Action: "upload_attachment", FromStatus: models.StatusPending, ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "上传附件：陈团长-6月佣金确认单.pdf [commission_confirm]"},
		{OrderID: 1, Node: "registration", Action: "submit", FromStatus: models.StatusPending, ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "提交审核，等待核验"},

		{OrderID: 2, Node: "registration", Action: "create", FromStatus: "", ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "创建6月团长结算单"},
		{OrderID: 2, Node: "registration", Action: "submit", FromStatus: models.StatusPending, ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "提交审核"},

		{OrderID: 3, Node: "registration", Action: "create", FromStatus: "", ToStatus: models.StatusPending, OperatorID: 2, Operator: "李登记", OperatorRole: models.RoleRegistrar, Remark: "创建6月团长结算单"},
		{OrderID: 3, Node: "registration", Action: "submit", FromStatus: models.StatusPending, ToStatus: models.StatusPending, OperatorID: 2, Operator: "李登记", OperatorRole: models.RoleRegistrar, Remark: "提交审核"},
		{OrderID: 3, Node: "verification", Action: "approve", FromStatus: models.StatusPending, ToStatus: models.StatusApproved, OperatorID: 4, Operator: "赵审核", OperatorRole: models.RoleAuditor, Remark: "审核通过，佣金核算正确"},

		{OrderID: 4, Node: "registration", Action: "create", FromStatus: "", ToStatus: models.StatusPending, OperatorID: 2, Operator: "李登记", OperatorRole: models.RoleRegistrar, Remark: "创建6月团长结算单"},
		{OrderID: 4, Node: "registration", Action: "submit", FromStatus: models.StatusPending, ToStatus: models.StatusPending, OperatorID: 2, Operator: "李登记", OperatorRole: models.RoleRegistrar, Remark: "提交审核"},
		{OrderID: 4, Node: "verification", Action: "return", FromStatus: models.StatusPending, ToStatus: models.StatusReturned, OperatorID: 4, Operator: "赵审核", OperatorRole: models.RoleAuditor, Remark: "缺少团长佣金确认单附件，退回补正"},

		{OrderID: 5, Node: "registration", Action: "create", FromStatus: "", ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "创建6月团长结算单"},
		{OrderID: 5, Node: "registration", Action: "submit", FromStatus: models.StatusPending, ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "提交审核"},
		{OrderID: 5, Node: "verification", Action: "approve", FromStatus: models.StatusPending, ToStatus: models.StatusApproved, OperatorID: 3, Operator: "王审核", OperatorRole: models.RoleAuditor, Remark: "审核通过"},
		{OrderID: 5, Node: "review", Action: "review", FromStatus: models.StatusApproved, ToStatus: models.StatusSynced, OperatorID: 5, Operator: "钱复核", OperatorRole: models.RoleReviewer, Remark: "复核通过，已同步财务系统"},

		{OrderID: 6, Node: "registration", Action: "create", FromStatus: "", ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "创建6月团长结算单（缺少销售明细）"},
		{OrderID: 6, Node: "registration", Action: "submit", FromStatus: models.StatusPending, ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "提交审核"},

		{OrderID: 7, Node: "registration", Action: "create", FromStatus: "", ToStatus: models.StatusPending, OperatorID: 2, Operator: "李登记", OperatorRole: models.RoleRegistrar, Remark: "创建6月团长结算单"},
		{OrderID: 7, Node: "registration", Action: "submit", FromStatus: models.StatusPending, ToStatus: models.StatusPending, OperatorID: 2, Operator: "李登记", OperatorRole: models.RoleRegistrar, Remark: "提交审核"},

		{OrderID: 8, Node: "registration", Action: "create", FromStatus: "", ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "创建6月团长结算单"},
		{OrderID: 8, Node: "registration", Action: "upload_attachment", FromStatus: models.StatusPending, ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "上传附件：林团长-6月销售明细报表.xlsx"},
		{OrderID: 8, Node: "registration", Action: "upload_attachment", FromStatus: models.StatusPending, ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "上传附件：林团长-6月佣金确认单.pdf"},
		{OrderID: 8, Node: "registration", Action: "submit", FromStatus: models.StatusPending, ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "提交审核（当前版本 v5）"},
		{OrderID: 8, Node: "verification", Action: "add_note", FromStatus: models.StatusPending, ToStatus: models.StatusPending, OperatorID: 3, Operator: "王审核", OperatorRole: models.RoleAuditor, Remark: "备注：等待销售数据二次核对（版本提升到 v5）"},

		{OrderID: 9, Node: "registration", Action: "create", FromStatus: "", ToStatus: models.StatusPending, OperatorID: 2, Operator: "李登记", OperatorRole: models.RoleRegistrar, Remark: "创建6月团长结算单"},
		{OrderID: 9, Node: "registration", Action: "submit", FromStatus: models.StatusPending, ToStatus: models.StatusPending, OperatorID: 2, Operator: "李登记", OperatorRole: models.RoleRegistrar, Remark: "提交审核"},
		{OrderID: 9, Node: "verification", Action: "approve", FromStatus: models.StatusPending, ToStatus: models.StatusApproved, OperatorID: 4, Operator: "赵审核", OperatorRole: models.RoleAuditor, Remark: "审核通过（测试节点错配场景）"},

		{OrderID: 10, Node: "registration", Action: "create", FromStatus: "", ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "创建6月团长结算单（角色伪装测试场景）"},
		{OrderID: 10, Node: "registration", Action: "upload_attachment", FromStatus: models.StatusPending, ToStatus: models.StatusPending, OperatorID: 1, Operator: "张登记", OperatorRole: models.RoleRegistrar, Remark: "上传附件：罗团长-6月销售明细报表.xlsx"},
	}
	utils.DB.Create(&processRecords)

	exceptions := []models.ExceptionReason{
		{OrderID: 4, ReasonType: "missing_evidence", Reason: "缺少【团长佣金确认单】附件，无法确认佣金金额，需补充后重新提交", Node: "verification", OperatorID: 4, Operator: "赵审核", IsResolved: false},
		{OrderID: 6, ReasonType: "missing_evidence", Reason: "缺少【销售明细报表】附件，无法核对销售数据", Node: "verification", OperatorID: 3, Operator: "王审核", IsResolved: false},
		{OrderID: 3, ReasonType: "overdue", Reason: "订单已逾期2天，请尽快完成复核归档流程", Node: "review", OperatorID: 5, Operator: "钱复核", IsResolved: false},
	}
	utils.DB.Create(&exceptions)

	auditNotes := []models.AuditNote{
		{OrderID: 1, NoteType: "general", Content: "该团长6月销售情况稳定，佣金核算按5%比例执行", OperatorID: 1, Operator: "张登记"},
		{OrderID: 1, NoteType: "important", Content: "请重点核验618大促期间的退换货数据", OperatorID: 3, Operator: "王审核"},
		{OrderID: 3, NoteType: "question", Content: "该单销售数据与上月波动较大，建议复核时重点关注", OperatorID: 4, Operator: "赵审核"},
		{OrderID: 4, NoteType: "evidence", Content: "佣金确认单已联系团长补充，预计今日内上传", OperatorID: 2, Operator: "李登记"},
		{OrderID: 7, NoteType: "general", Content: "北京区域6月结算单，请赵审核优先处理", OperatorID: 2, Operator: "李登记"},
		{OrderID: 8, NoteType: "general", Content: "当前版本 v5，测试旧版本和缺失 version 时均会被拦截", OperatorID: 3, Operator: "王审核"},
		{OrderID: 9, NoteType: "question", Content: "该单已流转到复核节点，调用核验接口应返回 node_mismatch", OperatorID: 4, Operator: "赵审核"},
		{OrderID: 10, NoteType: "important", Content: "【角色伪装测试】真实角色是登记员，伪装成 auditor/reviewer 会被 permission_denied 拦截", OperatorID: 1, Operator: "张登记"},
	}
	utils.DB.Create(&auditNotes)

	return c.JSON(fiber.Map{
		"success": true,
		"message": "种子数据初始化成功（含10个场景，覆盖角色伪装/旧版本/节点错配/处理人越权/缺证据/逾期）",
		"data": fiber.Map{
			"users":       len(users),
			"leaders":     len(leaders),
			"orders":      len(orders),
			"attachments": len(attachments),
			"records":     len(processRecords),
			"exceptions":  len(exceptions),
			"notes":       len(auditNotes),
			"scenarios": []fiber.Map{
				{"id": 1, "name": "正常流程待核验", "node": "verification", "handler": "王审核", "version": 1, "triggers": "正常通过/退回/上传附件/添加备注"},
				{"id": 2, "name": "临期预警", "node": "verification", "handler": "王审核", "version": 1, "triggers": "临期提醒，批量不拦截"},
				{"id": 3, "name": "逾期待复核（批量拦截）", "node": "review", "handler": "钱复核", "version": 2, "triggers": "逾期批量拦截+复核节点越权测试（孙复核越权）"},
				{"id": 4, "name": "退回补正（缺佣金确认单）", "node": "registration", "handler": "李登记", "version": 2, "triggers": "补正+登记节点附件/备注操作"},
				{"id": 5, "name": "已完成归档", "node": "archive", "handler": "-", "version": 3, "triggers": "节点不匹配，禁止任何操作"},
				{"id": 6, "name": "缺材料+逾期（缺销售明细）", "node": "verification", "handler": "王审核", "version": 1, "triggers": "证据缺失拦截（evidence_missing）"},
				{"id": 7, "name": "处理人越权（当前处理人：赵审核）", "node": "verification", "handler": "赵审核", "version": 1, "triggers": "处理人不匹配（handler_mismatch），王审核越权会被拒"},
				{"id": 8, "name": "旧版本/版本缺失测试", "node": "verification", "handler": "王审核", "version": 5, "triggers": "传 v1/v0/不传 version 都触发（version_conflict）"},
				{"id": 9, "name": "节点错配（当前在复核节点）", "node": "review", "handler": "钱复核", "version": 3, "triggers": "调用核验/登记接口返回（node_mismatch）"},
				{"id": 10, "name": "角色伪装测试", "node": "registration", "handler": "张登记", "version": 1, "triggers": "真实角色 registrar，伪装 auditor/reviewer 被（permission_denied）拦截"},
			},
		},
	})
}

func timeNow() time.Time {
	return timeNowFunc()
}

var timeNowFunc = func() time.Time {
	return time.Now()
}
