package handlers

import (
	"settlement-system/middleware"
	"settlement-system/models"
	"settlement-system/utils"
	"strconv"

	"github.com/gofiber/fiber/v2"
)

type AuditRequest struct {
	Remark      string           `json:"remark"`
	Version     int              `json:"version"`
	Attachments []AttachmentInfo `json:"attachments"`
}

type ReturnRequest struct {
	Reason  string `json:"reason"`
	Remark  string `json:"remark"`
	Version int    `json:"version"`
}

type BatchRequest struct {
	Ids    []uint `json:"ids"`
	Action string `json:"action"`
	Remark string `json:"remark"`
	Reason string `json:"reason"`
}

type BatchResult struct {
	ID      uint   `json:"id"`
	OrderNo string `json:"orderNo"`
	Success bool   `json:"success"`
	Message string `json:"message"`
}

func ApproveOrder(c *fiber.Ctx) error {
	user := middleware.GetUser(c)
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "无效的ID"})
	}

	var req AuditRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "参数错误"})
	}

	var order models.SettlementOrder
	if err := utils.DB.First(&order, id).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"success": false, "message": "结算单不存在"})
	}

	if order.Version != req.Version {
		return c.Status(409).JSON(fiber.Map{
			"success": false,
			"message": "版本冲突，数据已被修改，请刷新后重试",
		})
	}

	if order.Status != models.StatusPending {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "当前状态不允许审核通过"})
	}

	if order.CurrentNode != "verification" {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "当前节点不在核验环节"})
	}

	var attCount int64
	utils.DB.Model(&models.Attachment{}).Where("order_id = ? AND category IN ?", id, []string{"sales_report", "commission_confirm"}).Count(&attCount)
	if attCount < 2 {
		return c.Status(400).JSON(fiber.Map{
			"success": false,
			"message": "缺少必填证据：销售明细报表和团长佣金确认单",
		})
	}

	tx := utils.DB.Begin()

	fromStatus := order.Status
	tx.Model(&order).Updates(map[string]interface{}{
		"status":       models.StatusApproved,
		"current_node": "review",
		"auditor_id":   user.UserID,
		"auditor_name": user.UserName,
		"handler_id":   5,
		"handler_name": "钱复核",
		"version":      order.Version + 1,
	})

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
		Node:         "verification",
		Action:       "approve",
		FromStatus:   fromStatus,
		ToStatus:     models.StatusApproved,
		OperatorID:   user.UserID,
		Operator:     user.UserName,
		OperatorRole: user.Role,
		Remark:       req.Remark,
	}
	tx.Create(&record)

	tx.Commit()

	return c.JSON(fiber.Map{
		"success": true,
		"message": "审核通过",
		"data":    order,
	})
}

func ReturnOrder(c *fiber.Ctx) error {
	user := middleware.GetUser(c)
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "无效的ID"})
	}

	var req ReturnRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "参数错误"})
	}

	var order models.SettlementOrder
	if err := utils.DB.First(&order, id).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"success": false, "message": "结算单不存在"})
	}

	if order.Version != req.Version {
		return c.Status(409).JSON(fiber.Map{
			"success": false,
			"message": "版本冲突，数据已被修改，请刷新后重试",
		})
	}

	if order.Status != models.StatusPending {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "当前状态不允许退回"})
	}

	if order.CurrentNode != "verification" {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "当前节点不在核验环节"})
	}

	if req.Reason == "" {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "请填写退回原因"})
	}

	tx := utils.DB.Begin()

	fromStatus := order.Status
	tx.Model(&order).Updates(map[string]interface{}{
		"status":       models.StatusReturned,
		"current_node": "registration",
		"handler_id":   order.RegistrarID,
		"handler_name": order.RegistrarName,
		"version":      order.Version + 1,
	})

	exception := models.ExceptionReason{
		OrderID:    order.ID,
		ReasonType: "verification_return",
		Reason:     req.Reason,
		Node:       "verification",
		OperatorID: user.UserID,
		Operator:   user.UserName,
		IsResolved: false,
	}
	tx.Create(&exception)

	record := models.ProcessRecord{
		OrderID:      order.ID,
		Node:         "verification",
		Action:       "return",
		FromStatus:   fromStatus,
		ToStatus:     models.StatusReturned,
		OperatorID:   user.UserID,
		Operator:     user.UserName,
		OperatorRole: user.Role,
		Remark:       req.Reason,
	}
	tx.Create(&record)

	tx.Commit()

	return c.JSON(fiber.Map{
		"success": true,
		"message": "已退回补正",
		"data":    order,
	})
}

func BatchProcess(c *fiber.Ctx) error {
	user := middleware.GetUser(c)

	var req BatchRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "参数错误"})
	}

	if len(req.Ids) == 0 {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "请选择要处理的结算单"})
	}

	if req.Action != "approve" && req.Action != "return" {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "无效的操作类型"})
	}

	var results []BatchResult

	for _, id := range req.Ids {
		var order models.SettlementOrder
		if err := utils.DB.First(&order, id).Error; err != nil {
			results = append(results, BatchResult{
				ID:      id,
				OrderNo: "",
				Success: false,
				Message: "结算单不存在",
			})
			continue
		}

		if order.CurrentNode != "verification" {
			results = append(results, BatchResult{
				ID:      id,
				OrderNo: order.OrderNo,
				Success: false,
				Message: "当前节点不在核验环节，无法批量处理",
			})
			continue
		}

		if order.Status != models.StatusPending {
			results = append(results, BatchResult{
				ID:      id,
				OrderNo: order.OrderNo,
				Success: false,
				Message: "状态为" + order.Status + "，不允许此操作",
			})
			continue
		}

		if req.Action == "approve" {
			var attCount int64
			utils.DB.Model(&models.Attachment{}).Where("order_id = ? AND category IN ?", id, []string{"sales_report", "commission_confirm"}).Count(&attCount)
			if attCount < 2 {
				results = append(results, BatchResult{
					ID:      id,
					OrderNo: order.OrderNo,
					Success: false,
					Message: "缺少必填证据：销售明细报表和团长佣金确认单",
				})
				continue
			}
		}

		if req.Action == "return" && req.Reason == "" {
			results = append(results, BatchResult{
				ID:      id,
				OrderNo: order.OrderNo,
				Success: false,
				Message: "批量退回需要填写退回原因",
			})
			continue
		}

		tx := utils.DB.Begin()
		fromStatus := order.Status

		if req.Action == "approve" {
			tx.Model(&order).Updates(map[string]interface{}{
				"status":       models.StatusApproved,
				"current_node": "review",
				"auditor_id":   user.UserID,
				"auditor_name": user.UserName,
				"handler_id":   5,
				"handler_name": "钱复核",
				"version":      order.Version + 1,
			})

			record := models.ProcessRecord{
				OrderID:      order.ID,
				Node:         "verification",
				Action:       "batch_approve",
				FromStatus:   fromStatus,
				ToStatus:     models.StatusApproved,
				OperatorID:   user.UserID,
				Operator:     user.UserName,
				OperatorRole: user.Role,
				Remark:       "批量审核通过 - " + req.Remark,
			}
			tx.Create(&record)

			results = append(results, BatchResult{
				ID:      id,
				OrderNo: order.OrderNo,
				Success: true,
				Message: "审核通过",
			})
		} else if req.Action == "return" {
			tx.Model(&order).Updates(map[string]interface{}{
				"status":       models.StatusReturned,
				"current_node": "registration",
				"handler_id":   order.RegistrarID,
				"handler_name": order.RegistrarName,
				"version":      order.Version + 1,
			})

			exception := models.ExceptionReason{
				OrderID:    order.ID,
				ReasonType: "batch_return",
				Reason:     req.Reason,
				Node:       "verification",
				OperatorID: user.UserID,
				Operator:   user.UserName,
				IsResolved: false,
			}
			tx.Create(&exception)

			record := models.ProcessRecord{
				OrderID:      order.ID,
				Node:         "verification",
				Action:       "batch_return",
				FromStatus:   fromStatus,
				ToStatus:     models.StatusReturned,
				OperatorID:   user.UserID,
				Operator:     user.UserName,
				OperatorRole: user.Role,
				Remark:       req.Reason,
			}
			tx.Create(&record)

			results = append(results, BatchResult{
				ID:      id,
				OrderNo: order.OrderNo,
				Success: true,
				Message: "已退回补正",
			})
		}

		tx.Commit()
	}

	successCount := 0
	for _, r := range results {
		if r.Success {
			successCount++
		}
	}

	return c.JSON(fiber.Map{
		"success": true,
		"message": "批量处理完成，成功 " + strconv.Itoa(successCount) + " 条，失败 " + strconv.Itoa(len(results)-successCount) + " 条",
		"data": fiber.Map{
			"results": results,
			"total":   len(results),
			"success": successCount,
			"failed":  len(results) - successCount,
		},
	})
}

func AddAuditNote(c *fiber.Ctx) error {
	user := middleware.GetUser(c)
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "无效的ID"})
	}

	var req struct {
		NoteType string `json:"noteType"`
		Content  string `json:"content"`
	}
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "参数错误"})
	}

	if req.Content == "" {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "备注内容不能为空"})
	}

	note := models.AuditNote{
		OrderID:    uint(id),
		NoteType:   req.NoteType,
		Content:    req.Content,
		OperatorID: user.UserID,
		Operator:   user.UserName,
	}
	utils.DB.Create(&note)

	return c.JSON(fiber.Map{
		"success": true,
		"message": "添加备注成功",
		"data":    note,
	})
}

func GetWarningOrders(c *fiber.Ctx) error {
	user := middleware.GetUser(c)
	level := c.Query("level", "all")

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

	if level != "all" {
		query = query.Where("warning_level = ?", level)
	}

	query = query.Where("status != ?", models.StatusSynced)

	var orders []models.SettlementOrder
	query.Order("due_date ASC").Find(&orders)

	groups := map[string][]models.SettlementOrder{
		"normal":  {},
		"neardue": {},
		"overdue": {},
	}
	for _, order := range orders {
		key := order.WarningLevel
		groups[key] = append(groups[key], order)
	}

	return c.JSON(fiber.Map{
		"success": true,
		"data": fiber.Map{
			"groups": groups,
			"stats": fiber.Map{
				"normal":  len(groups["normal"]),
				"nearDue": len(groups["neardue"]),
				"overdue": len(groups["overdue"]),
			},
		},
	})
}
