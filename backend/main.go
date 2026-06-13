package main

import (
	"log"
	"time"
	"traceability-backend/config"
	"traceability-backend/handlers"
	"traceability-backend/middleware"
	"traceability-backend/models"
	"traceability-backend/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func seedData(db *gorm.DB) {
	var userCount int64
	db.Model(&models.User{}).Count(&userCount)
	if userCount > 0 {
		return
	}

	pwd1 := utils.HashPassword("123456")
	pwd2 := utils.HashPassword("123456")
	pwd3 := utils.HashPassword("123456")

	users := []models.User{
		{Username: "qiantai", RealName: "前台顾问-李芳", Role: models.RoleRegistrant, Password: pwd1, CreatedAt: time.Now()},
		{Username: "yisheng", RealName: "口腔医生-王强", Role: models.RoleAuditor, Password: pwd2, CreatedAt: time.Now()},
		{Username: "yuanzhang", RealName: "门店院长-赵敏", Role: models.RoleReviewer, Password: pwd3, CreatedAt: time.Now()},
	}
	for i := range users {
		db.Create(&users[i])
	}

	var registrant models.User
	db.Where("username = ?", "qiantai").First(&registrant)
	var auditor models.User
	db.Where("username = ?", "yisheng").First(&auditor)
	var reviewer models.User
	db.Where("username = ?", "yuanzhang").First(&reviewer)

	now := time.Now()

	orders := []models.TraceabilityOrder{
		{
			OrderNo: "QXZS-202606-001", PatientName: "张伟", PatientID: "P20260601001",
			DeviceName: "口腔种植体系统", DeviceBatchNo: "IMPL-2026-005A", DeviceType: "三类医疗器械",
			UsageDate: now.AddDate(0, 0, -2), MaterialList: "种植体×1,愈合基台×1,覆盖螺丝×1",
			EvidenceURL: "/evidence/implant-001.pdf", Quantity: 1, ClinicName: "阳光口腔连锁-朝阳门店",
			Status: models.StatusArchived, RegistrantID: registrant.ID, RegistrantName: registrant.RealName,
			CurrentHandlerID: reviewer.ID, CurrentHandlerRole: models.RoleReviewer,
			Version: 5, DueDate: now.AddDate(0, 0, 7),
			CreatedAt: now.AddDate(0, 0, -5), UpdatedAt: now.AddDate(0, 0, -1),
		},
		{
			OrderNo: "QXZS-202606-002", PatientName: "刘芳", PatientID: "P20260601002",
			DeviceName: "正畸托槽套装", DeviceBatchNo: "BRKT-2026-012C", DeviceType: "二类医疗器械",
			UsageDate: now.AddDate(0, 0, -1), MaterialList: "托槽×20,弓丝×2,结扎圈×40",
			EvidenceURL: "", Quantity: 1, ClinicName: "阳光口腔连锁-朝阳门店",
			Status: models.StatusSubmitted, RegistrantID: registrant.ID, RegistrantName: registrant.RealName,
			CurrentHandlerID: auditor.ID, CurrentHandlerRole: models.RoleAuditor,
			Version: 2, DueDate: now.AddDate(0, 0, 2),
			CreatedAt: now.AddDate(0, 0, -2), UpdatedAt: now.AddDate(0, 0, -1),
		},
		{
			OrderNo: "QXZS-202606-003", PatientName: "陈明", PatientID: "P20260601003",
			DeviceName: "一次性口腔器械盒", DeviceBatchNo: "KIT-2026-088B", DeviceType: "一类医疗器械",
			UsageDate: now.AddDate(0, 0, -10), MaterialList: "口镜×1,探针×1,镊子×1,围巾×1",
			EvidenceURL: "/evidence/kit-003.jpg", Quantity: 1, ClinicName: "阳光口腔连锁-朝阳门店",
			Status: models.StatusReturned, RegistrantID: registrant.ID, RegistrantName: registrant.RealName,
			CurrentHandlerID: registrant.ID, CurrentHandlerRole: models.RoleRegistrant,
			ReturnReason: "缺少消毒批次证明文件，请补充上传器械消毒凭证。",
			Version:      3, DueDate: now.AddDate(0, 0, -1),
			CreatedAt: now.AddDate(0, 0, -10), UpdatedAt: now.AddDate(0, 0, -3),
		},
		{
			OrderNo: "QXZS-202606-004", PatientName: "孙丽", PatientID: "P20260601004",
			DeviceName: "牙科光固化复合树脂", DeviceBatchNo: "RESIN-2026-033D", DeviceType: "二类医疗器械",
			UsageDate: now.AddDate(0, 0, -15), MaterialList: "树脂×1支,酸蚀剂×1,粘结剂×1",
			EvidenceURL: "/evidence/resin-004.png", Quantity: 1, ClinicName: "阳光口腔连锁-朝阳门店",
			Status: models.StatusAuditedPass, RegistrantID: registrant.ID, RegistrantName: registrant.RealName,
			CurrentHandlerID: reviewer.ID, CurrentHandlerRole: models.RoleReviewer,
			Version: 4, DueDate: now.AddDate(0, 0, 1),
			CreatedAt: now.AddDate(0, 0, -15), UpdatedAt: now.AddDate(0, 0, -8),
		},
	}
	for i := range orders {
		db.Create(&orders[i])
	}

	attachments := []models.Attachment{
		{OrderID: orders[0].ID, FileName: "种植体合格证.pdf", FileURL: "/evidence/implant-cert.pdf", UploaderID: registrant.ID, UploaderName: registrant.RealName, Type: "登记附件", CreatedAt: now.AddDate(0, 0, -5)},
		{OrderID: orders[0].ID, FileName: "核验过程记录表.pdf", FileURL: "/evidence/implant-audit.pdf", UploaderID: auditor.ID, UploaderName: auditor.RealName, Type: "核验证据", CreatedAt: now.AddDate(0, 0, -3)},
		{OrderID: orders[0].ID, FileName: "复核归档确认单.pdf", FileURL: "/evidence/implant-review.pdf", UploaderID: reviewer.ID, UploaderName: reviewer.RealName, Type: "复核证据", CreatedAt: now.AddDate(0, 0, -1)},
		{OrderID: orders[2].ID, FileName: "器械盒外包装.jpg", FileURL: "/evidence/kit-package.jpg", UploaderID: registrant.ID, UploaderName: registrant.RealName, Type: "登记附件", CreatedAt: now.AddDate(0, 0, -10)},
		{OrderID: orders[3].ID, FileName: "树脂材料检验单.pdf", FileURL: "/evidence/resin-check.pdf", UploaderID: registrant.ID, UploaderName: registrant.RealName, Type: "登记附件", CreatedAt: now.AddDate(0, 0, -15)},
		{OrderID: orders[3].ID, FileName: "医生核验签名.pdf", FileURL: "/evidence/resin-audit.pdf", UploaderID: auditor.ID, UploaderName: auditor.RealName, Type: "核验证据", CreatedAt: now.AddDate(0, 0, -8)},
	}
	for i := range attachments {
		db.Create(&attachments[i])
	}

	processRecords := []models.ProcessRecord{
		{OrderID: orders[0].ID, HandlerID: registrant.ID, HandlerName: registrant.RealName, HandlerRole: models.RoleRegistrant, Action: "登记", Remark: "种植体追溯单首次登记", EvidenceURL: "/evidence/implant-cert.pdf", PreviousStatus: "", CurrentStatus: models.StatusDraft, CreatedAt: now.AddDate(0, 0, -5)},
		{OrderID: orders[0].ID, HandlerID: registrant.ID, HandlerName: registrant.RealName, HandlerRole: models.RoleRegistrant, Action: "提交", Remark: "材料齐全，提交核验", EvidenceURL: "/evidence/implant-001.pdf", PreviousStatus: models.StatusDraft, CurrentStatus: models.StatusSubmitted, CreatedAt: now.AddDate(0, 0, -4).Add(2 * time.Hour)},
		{OrderID: orders[0].ID, HandlerID: auditor.ID, HandlerName: auditor.RealName, HandlerRole: models.RoleAuditor, Action: "核验通过", Remark: "种植体批次清晰，材料完整", EvidenceURL: "/evidence/implant-audit.pdf", PreviousStatus: models.StatusSubmitted, CurrentStatus: models.StatusAuditedPass, CreatedAt: now.AddDate(0, 0, -3)},
		{OrderID: orders[0].ID, HandlerID: reviewer.ID, HandlerName: reviewer.RealName, HandlerRole: models.RoleReviewer, Action: "复核通过", Remark: "同意核验结果", EvidenceURL: "/evidence/implant-review.pdf", PreviousStatus: models.StatusAuditedPass, CurrentStatus: models.StatusReviewed, CreatedAt: now.AddDate(0, 0, -2)},
		{OrderID: orders[0].ID, HandlerID: reviewer.ID, HandlerName: reviewer.RealName, HandlerRole: models.RoleReviewer, Action: "归档", Remark: "月末集中归档", EvidenceURL: "", PreviousStatus: models.StatusReviewed, CurrentStatus: models.StatusArchived, CreatedAt: now.AddDate(0, 0, -1)},
		{OrderID: orders[1].ID, HandlerID: registrant.ID, HandlerName: registrant.RealName, HandlerRole: models.RoleRegistrant, Action: "登记", Remark: "正畸托槽追溯单", EvidenceURL: "", PreviousStatus: "", CurrentStatus: models.StatusDraft, CreatedAt: now.AddDate(0, 0, -2)},
		{OrderID: orders[1].ID, HandlerID: registrant.ID, HandlerName: registrant.RealName, HandlerRole: models.RoleRegistrant, Action: "提交", Remark: "提交核验（证据待补充）", EvidenceURL: "", PreviousStatus: models.StatusDraft, CurrentStatus: models.StatusSubmitted, CreatedAt: now.AddDate(0, 0, -1)},
		{OrderID: orders[2].ID, HandlerID: registrant.ID, HandlerName: registrant.RealName, HandlerRole: models.RoleRegistrant, Action: "登记", Remark: "一次性器械盒追溯单", EvidenceURL: "/evidence/kit-package.jpg", PreviousStatus: "", CurrentStatus: models.StatusDraft, CreatedAt: now.AddDate(0, 0, -10)},
		{OrderID: orders[2].ID, HandlerID: registrant.ID, HandlerName: registrant.RealName, HandlerRole: models.RoleRegistrant, Action: "提交", Remark: "已上传照片", EvidenceURL: "/evidence/kit-003.jpg", PreviousStatus: models.StatusDraft, CurrentStatus: models.StatusSubmitted, CreatedAt: now.AddDate(0, 0, -9)},
		{OrderID: orders[2].ID, HandlerID: auditor.ID, HandlerName: auditor.RealName, HandlerRole: models.RoleAuditor, Action: "核验不通过", Remark: "缺少消毒批次证明", EvidenceURL: "", PreviousStatus: models.StatusSubmitted, CurrentStatus: models.StatusReturned, CreatedAt: now.AddDate(0, 0, -3)},
		{OrderID: orders[3].ID, HandlerID: registrant.ID, HandlerName: registrant.RealName, HandlerRole: models.RoleRegistrant, Action: "登记", Remark: "光固化树脂追溯单", EvidenceURL: "/evidence/resin-check.pdf", PreviousStatus: "", CurrentStatus: models.StatusDraft, CreatedAt: now.AddDate(0, 0, -15)},
		{OrderID: orders[3].ID, HandlerID: registrant.ID, HandlerName: registrant.RealName, HandlerRole: models.RoleRegistrant, Action: "提交", Remark: "材料齐全提交核验", EvidenceURL: "/evidence/resin-004.png", PreviousStatus: models.StatusDraft, CurrentStatus: models.StatusSubmitted, CreatedAt: now.AddDate(0, 0, -14)},
		{OrderID: orders[3].ID, HandlerID: auditor.ID, HandlerName: auditor.RealName, HandlerRole: models.RoleAuditor, Action: "核验通过", Remark: "树脂材料合规", EvidenceURL: "/evidence/resin-audit.pdf", PreviousStatus: models.StatusSubmitted, CurrentStatus: models.StatusAuditedPass, CreatedAt: now.AddDate(0, 0, -8)},
	}
	for i := range processRecords {
		db.Create(&processRecords[i])
	}

	auditLogs := []models.AuditLog{
		{OrderID: orders[0].ID, UserID: registrant.ID, UserName: registrant.RealName, Action: "CREATE_ORDER", Detail: "创建器械追溯单 QXZS-202606-001", IPAddress: "127.0.0.1", CreatedAt: now.AddDate(0, 0, -5)},
		{OrderID: orders[0].ID, UserID: auditor.ID, UserName: auditor.RealName, Action: "AUDIT_PASS", Detail: "核验通过种植体追溯单", IPAddress: "127.0.0.1", CreatedAt: now.AddDate(0, 0, -3)},
		{OrderID: orders[2].ID, UserID: auditor.ID, UserName: auditor.RealName, Action: "AUDIT_RETURN", Detail: "核验退回一次性器械盒追溯单：缺少消毒批次证明", IPAddress: "127.0.0.1", CreatedAt: now.AddDate(0, 0, -3)},
	}
	for i := range auditLogs {
		db.Create(&auditLogs[i])
	}

	abnormalRecords := []models.AbnormalRecord{
		{OrderID: orders[2].ID, Type: "退回补正", Reason: "缺少消毒批次证明文件，请补充上传器械消毒凭证。", CreatedAt: now.AddDate(0, 0, -3)},
		{OrderID: orders[2].ID, Type: "超时", Reason: "距应完成日期已逾期1天，当前仍处于已退回状态。", CreatedAt: now},
		{OrderID: orders[1].ID, Type: "缺材料", Reason: "登记证据 EvidenceURL 为空，可能缺少必要附件。", CreatedAt: now.AddDate(0, 0, -1)},
	}
	for i := range abnormalRecords {
		db.Create(&abnormalRecords[i])
	}
}

func main() {
	cfg := config.LoadConfig()

	db, err := utils.InitDB(cfg.DBPath)
	if err != nil {
		log.Fatal("Failed to connect database:", err)
	}
	utils.AutoMigrate(db)
	handlers.SetDB(db)
	seedData(db)

	r := gin.Default()
	r.Use(middleware.CORS(cfg.FrontendURL))

	api := r.Group("/api")
	{
		api.POST("/auth/login", handlers.Login)

		auth := api.Group("")
		auth.Use(middleware.AuthMiddleware(cfg.JWTSecret))
		{
			auth.GET("/auth/me", handlers.GetMe)
			auth.GET("/users", handlers.ListUsers)

			orders := auth.Group("/orders")
			{
				orders.GET("", handlers.ListOrders)
				orders.GET("/:id", handlers.GetOrder)
				orders.POST("", middleware.RequireRole(models.RoleRegistrant), handlers.CreateOrder)
				orders.POST("/:id/submit", middleware.RequireRole(models.RoleRegistrant), handlers.SubmitOrder)
				orders.POST("/:id/correct", middleware.RequireRole(models.RoleRegistrant), handlers.CorrectOrder)
				orders.POST("/:id/audit", middleware.RequireRole(models.RoleAuditor), handlers.AuditOrder)
				orders.POST("/:id/review", middleware.RequireRole(models.RoleReviewer), handlers.ReviewOrder)
				orders.POST("/:id/attachments", handlers.AddAttachment)
			}

			batch := auth.Group("/batch")
			{
				batch.POST("/process", handlers.BatchProcess)
			}

			auth.GET("/warning-queue", handlers.WarningQueue)
			auth.GET("/audit-logs", handlers.GetAuditLogs)
			auth.GET("/process-records", handlers.GetProcessRecords)
			auth.GET("/abnormal-records", handlers.GetAbnormalRecords)
			auth.GET("/statistics", handlers.Statistics)
		}
	}

	log.Println("Server running on port", cfg.ServerPort)
	log.Println("Frontend URL:", cfg.FrontendURL)
	r.Run(":" + cfg.ServerPort)
}
