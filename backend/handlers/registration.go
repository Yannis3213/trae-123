package handlers

import (
	"settlement-system/middleware"
	"settlement-system/models"
	"settlement-system/utils"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type CreateOrderRequest struct {
	LeaderID      uint             `json:"leaderId"`
	LeaderName    string           `json:"leaderName"`
	LeaderPhone   string           `json:"leaderPhone"`
	CommunityName string           `json:"communityName"`
	City          string           `json:"city"`
	Period        string           `json:"period"`
	TotalAmount   float64          `json:"totalAmount"`
	Commission    float64          `json:"commission"`
	Remark        string           `json:"remark"`
	Attachments   []AttachmentInfo `json:"attachments"`
}

type AttachmentInfo struct {
	FileName string `json:"fileName"`
	FileType string `json:"fileType"`
	FileSize int64  `json:"fileSize"`
	FileURL  string `json:"fileUrl"`
	Category string `json:"category"`
}

func GetSettlementList(c *fiber.Ctx) error {
	user := middleware.GetUser(c)
	status := c.Query("status")
	leaderName := c.Query("leaderName")
	period := c.Query("period")
	city := c.Query("city")
	warningLevel := c.Query("warningLevel")
	page, _ := strconv.Atoi(c.Query("page", "1"))
	pageSize, _ := strconv.Atoi(c.Query("pageSize", "10"))

	utils.UpdateWarningLevels()

	query := utils.DB.Model(&models.SettlementOrder{})

	switch user.Role {
	case models.RoleRegistrar:
		query = query.Where("registrar_id = ? OR current_node = ?", user.UserID, "registration")
	case models.RoleAuditor:
		query = query.Where("current_node = ? AND handler_id = ?", "verification", user.UserID)
	case models.RoleReviewer:
		query = query.Where("current_node = ? AND handler_id = ?", "review", user.UserID)
	}

	if status != "" {
		query = query.Where("status = ?", status)
	}
	if leaderName != "" {
		query = query.Where("leader_name LIKE ?", "%"+leaderName+"%")
	}
	if period != "" {
		query = query.Where("period = ?", period)
	}
	if city != "" {
		query = query.Where("city = ?", city)
	}
	if warningLevel != "" {
		query = query.Where("warning_level = ?", warningLevel)
	}

	var total int64
	query.Count(&total)

	var orders []models.SettlementOrder
	offset := (page - 1) * pageSize
	query.Order("id DESC").Offset(offset).Limit(pageSize).Find(&orders)

	var stats struct {
		Total    int64 `json:"total"`
		Pending  int64 `json:"pending"`
		Approved int64 `json:"approved"`
		Synced   int64 `json:"synced"`
		Returned int64 `json:"returned"`
		Normal   int64 `json:"normal"`
		NearDue  int64 `json:"nearDue"`
		Overdue  int64 `json:"overdue"`
	}
	stats.Total = total

	statsQuery := utils.DB.Model(&models.SettlementOrder{})
	switch user.Role {
	case models.RoleRegistrar:
		statsQuery = statsQuery.Where("registrar_id = ? OR current_node = ?", user.UserID, "registration")
	case models.RoleAuditor:
		statsQuery = statsQuery.Where("current_node = ? AND handler_id = ?", "verification", user.UserID)
	case models.RoleReviewer:
		statsQuery = statsQuery.Where("current_node = ? AND handler_id = ?", "review", user.UserID)
	}

	statsQuery.Where("status = ?", models.StatusPending).Count(&stats.Pending)
	statsQuery.Where("status = ?", models.StatusApproved).Count(&stats.Approved)
	statsQuery.Where("status = ?", models.StatusSynced).Count(&stats.Synced)
	statsQuery.Where("status = ?", models.StatusReturned).Count(&stats.Returned)
	statsQuery.Where("warning_level = ?", models.WarningNormal).Count(&stats.Normal)
	statsQuery.Where("warning_level = ?", models.WarningNearDue).Count(&stats.NearDue)
	statsQuery.Where("warning_level = ?", models.WarningOverdue).Count(&stats.Overdue)

	return c.JSON(fiber.Map{
		"success": true,
		"data": fiber.Map{
			"list":     orders,
			"total":    total,
			"page":     page,
			"pageSize": pageSize,
			"stats":    stats,
		},
	})
}

func GetSettlementDetail(c *fiber.Ctx) error {
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "无效的ID"})
	}

	var order models.SettlementOrder
	if err := utils.DB.Preload("Attachments").Preload("ProcessRecords", func(db *gorm.DB) *gorm.DB {
		return db.Order("id ASC")
	}).Preload("AuditNotes").Preload("ExceptionReasons").First(&order, id).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"success": false, "message": "结算单不存在"})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"data":    order,
	})
}

func CreateSettlementOrder(c *fiber.Ctx) error {
	user := middleware.GetUser(c)

	var req CreateOrderRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "参数错误"})
	}

	if req.LeaderID == 0 || req.Period == "" {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "团长和账期为必填项"})
	}

	orderNo := utils.GenerateOrderNo(req.Period)
	dueDate := time.Now().AddDate(0, 0, 7)
	warningLevel := utils.CalculateWarningLevel(dueDate)

	order := models.SettlementOrder{
		OrderNo:       orderNo,
		LeaderID:      req.LeaderID,
		LeaderName:    req.LeaderName,
		LeaderPhone:   req.LeaderPhone,
		CommunityName: req.CommunityName,
		City:          req.City,
		Period:        req.Period,
		TotalAmount:   req.TotalAmount,
		Commission:    req.Commission,
		Status:        models.StatusPending,
		CurrentNode:   "registration",
		RegistrarID:   user.UserID,
		RegistrarName: user.UserName,
		HandlerID:     user.UserID,
		HandlerName:   user.UserName,
		DueDate:       dueDate,
		WarningLevel:  warningLevel,
		Version:       1,
		Remark:        req.Remark,
	}

	tx := utils.DB.Begin()
	if err := tx.Create(&order).Error; err != nil {
		tx.Rollback()
		return c.Status(500).JSON(fiber.Map{"success": false, "message": "创建失败"})
	}

	if len(req.Attachments) > 0 {
		for _, att := range req.Attachments {
			attachment := models.Attachment{
				OrderID:    order.ID,
				FileName:   att.FileName,
				FileType:   att.FileType,
				FileSize:   att.FileSize,
				FileURL:    att.FileURL,
				Category:   att.Category,
				UploaderID: user.UserID,
				Uploader:   user.UserName,
			}
			tx.Create(&attachment)
		}
	}

	record := models.ProcessRecord{
		OrderID:      order.ID,
		Node:         "registration",
		Action:       "create",
		FromStatus:   "",
		ToStatus:     models.StatusPending,
		OperatorID:   user.UserID,
		Operator:     user.UserName,
		OperatorRole: user.Role,
		Remark:       "创建团长结算单",
	}
	tx.Create(&record)

	tx.Commit()

	return c.JSON(fiber.Map{
		"success": true,
		"message": "创建成功",
		"data":    order,
	})
}

func SubmitForAudit(c *fiber.Ctx) error {
	user := middleware.GetUser(c)
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "无效的ID"})
	}

	var req struct {
		Version int `json:"version"`
	}
	_ = c.BodyParser(&req)

	var order models.SettlementOrder
	if err := utils.DB.First(&order, id).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"success": false, "message": "结算单不存在"})
	}

	vResult := utils.ValidateOrderAccess(utils.ValidationContext{
		Role:         user.Role,
		UserID:       user.UserID,
		UserName:     user.UserName,
		Order:        &order,
		Version:      req.Version,
		ExpectNode:   "registration",
		ExpectStatus: []string{models.StatusPending, models.StatusReturned},
		CheckHandler: true,
		CheckVersion: true,
	})
	if !vResult.Pass {
		return c.Status(vResult.Code).JSON(fiber.Map{
			"success": false,
			"message": vResult.Message,
			"type":    vResult.Type,
		})
	}

	var salesCount, commissionCount int64
	utils.DB.Model(&models.Attachment{}).Where("order_id = ? AND category = ?", id, "sales_report").Count(&salesCount)
	utils.DB.Model(&models.Attachment{}).Where("order_id = ? AND category = ?", id, "commission_confirm").Count(&commissionCount)
	if salesCount == 0 || commissionCount == 0 {
		var missing []string
		if salesCount == 0 {
			missing = append(missing, "销售明细报表")
		}
		if commissionCount == 0 {
			missing = append(missing, "团长佣金确认单")
		}
		return c.Status(400).JSON(fiber.Map{
			"success": false,
			"message": "缺少必填附件：" + joinStrings(missing, "、") + "，请先在详情页上传",
			"type":    utils.ValidateTypeEvidence,
		})
	}

	hasUnresolved := false
	var unresolvedExc []models.ExceptionReason
	utils.DB.Where("order_id = ? AND is_resolved = ?", id, false).Find(&unresolvedExc)
	hasUnresolved = len(unresolvedExc) > 0
	if hasUnresolved {
		return c.Status(400).JSON(fiber.Map{
			"success": false,
			"message": "存在未解决的异常记录，请先处理完成后再提交审核",
			"type":    "unresolved_exception",
		})
	}

	tx := utils.DB.Begin()

	newVersion := order.Version + 1
	fromStatus := order.Status
	newStatus := models.StatusPending

	tx.Model(&order).Updates(map[string]interface{}{
		"status":       newStatus,
		"current_node": "verification",
		"handler_id":   3,
		"handler_name": "王审核",
		"version":      newVersion,
	})

	record := models.ProcessRecord{
		OrderID:      order.ID,
		Node:         "registration",
		Action:       "submit",
		FromStatus:   fromStatus,
		ToStatus:     newStatus,
		OperatorID:   user.UserID,
		Operator:     user.UserName,
		OperatorRole: user.Role,
		Remark:       "提交审核，等待核验",
	}
	tx.Create(&record)

	if err := tx.Commit().Error; err != nil {
		tx.Rollback()
		return c.Status(500).JSON(fiber.Map{"success": false, "message": "提交事务失败"})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"message": "提交成功",
		"data": fiber.Map{
			"orderId": id,
			"version": newVersion,
			"status":  newStatus,
		},
	})
}

func CorrectOrder(c *fiber.Ctx) error {
	user := middleware.GetUser(c)
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "无效的ID"})
	}

	var req struct {
		TotalAmount float64          `json:"totalAmount"`
		Commission  float64          `json:"commission"`
		Remark      string           `json:"remark"`
		Attachments []AttachmentInfo `json:"attachments"`
		Version     int              `json:"version"`
	}
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "参数错误"})
	}

	var order models.SettlementOrder
	if err := utils.DB.First(&order, id).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"success": false, "message": "结算单不存在"})
	}

	vResult := utils.ValidateOrderAccess(utils.ValidationContext{
		Role:         user.Role,
		UserID:       user.UserID,
		UserName:     user.UserName,
		Order:        &order,
		Version:      req.Version,
		ExpectNode:   "registration",
		ExpectStatus: []string{models.StatusPending, models.StatusReturned},
		CheckHandler: true,
		CheckVersion: true,
	})
	if !vResult.Pass {
		return c.Status(vResult.Code).JSON(fiber.Map{
			"success": false,
			"message": vResult.Message,
			"type":    vResult.Type,
		})
	}

	newVersion := order.Version + 1
	tx := utils.DB.Begin()

	updates := map[string]interface{}{
		"version": newVersion,
	}
	if req.TotalAmount > 0 {
		updates["total_amount"] = req.TotalAmount
	}
	if req.Commission > 0 {
		updates["commission"] = req.Commission
	}
	if req.Remark != "" {
		updates["remark"] = req.Remark
	}

	tx.Model(&order).Updates(updates)

	if len(req.Attachments) > 0 {
		for _, att := range req.Attachments {
			attachment := models.Attachment{
				OrderID:    order.ID,
				FileName:   att.FileName,
				FileType:   att.FileType,
				FileSize:   att.FileSize,
				FileURL:    att.FileURL,
				Category:   att.Category,
				UploaderID: user.UserID,
				Uploader:   user.UserName,
			}
			tx.Create(&attachment)
		}
	}

	recordRemark := "补正结算单信息"
	if req.Remark != "" {
		recordRemark += "：" + req.Remark
	}
	record := models.ProcessRecord{
		OrderID:      order.ID,
		Node:         "registration",
		Action:       "correct",
		FromStatus:   order.Status,
		ToStatus:     order.Status,
		OperatorID:   user.UserID,
		Operator:     user.UserName,
		OperatorRole: user.Role,
		Remark:       recordRemark,
	}
	tx.Create(&record)

	if err := tx.Commit().Error; err != nil {
		tx.Rollback()
		return c.Status(500).JSON(fiber.Map{"success": false, "message": "提交事务失败"})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"message": "补正成功",
		"data": fiber.Map{
			"orderId": id,
			"version": newVersion,
		},
	})
}

func GetGroupLeaders(c *fiber.Ctx) error {
	keyword := c.Query("keyword")
	city := c.Query("city")

	query := utils.DB.Model(&models.GroupLeader{}).Where("status = ?", "active")
	if keyword != "" {
		query = query.Where("leader_name LIKE ? OR community_name LIKE ?", "%"+keyword+"%", "%"+keyword+"%")
	}
	if city != "" {
		query = query.Where("city = ?", city)
	}

	var leaders []models.GroupLeader
	query.Find(&leaders)

	return c.JSON(fiber.Map{
		"success": true,
		"data":    leaders,
	})
}
