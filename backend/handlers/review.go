package handlers

import (
	"settlement-system/middleware"
	"settlement-system/models"
	"settlement-system/utils"
	"strconv"

	"github.com/gofiber/fiber/v2"
)

func ReviewOrder(c *fiber.Ctx) error {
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

	if order.Status != models.StatusApproved {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "当前状态不允许复核"})
	}

	if order.CurrentNode != "review" {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "当前节点不在复核环节"})
	}

	if order.HandlerID != user.UserID {
		return c.Status(403).JSON(fiber.Map{
			"success": false,
			"message": "非当前处理人，无权办理此结算单（当前处理人：" + order.HandlerName + "）",
		})
	}

	tx := utils.DB.Begin()

	fromStatus := order.Status
	tx.Model(&order).Updates(map[string]interface{}{
		"status":        models.StatusSynced,
		"current_node":  "archive",
		"reviewer_id":   user.UserID,
		"reviewer_name": user.UserName,
		"handler_id":    user.UserID,
		"handler_name":  user.UserName,
		"version":       order.Version + 1,
		"warning_level": models.WarningNormal,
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
		Node:         "review",
		Action:       "review",
		FromStatus:   fromStatus,
		ToStatus:     models.StatusSynced,
		OperatorID:   user.UserID,
		Operator:     user.UserName,
		OperatorRole: user.Role,
		Remark:       "复核通过，已同步财务系统 - " + req.Remark,
	}
	tx.Create(&record)

	tx.Commit()

	return c.JSON(fiber.Map{
		"success": true,
		"message": "复核通过，已同步归档",
		"data":    order,
	})
}

func ReturnReview(c *fiber.Ctx) error {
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

	if order.Status != models.StatusApproved {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "当前状态不允许退回"})
	}

	if order.CurrentNode != "review" {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "当前节点不在复核环节"})
	}

	if req.Reason == "" {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "请填写退回原因"})
	}

	tx := utils.DB.Begin()

	fromStatus := order.Status
	tx.Model(&order).Updates(map[string]interface{}{
		"status":       models.StatusReturned,
		"current_node": "verification",
		"handler_id":   order.AuditorID,
		"handler_name": order.AuditorName,
		"version":      order.Version + 1,
	})

	exception := models.ExceptionReason{
		OrderID:    order.ID,
		ReasonType: "review_return",
		Reason:     req.Reason,
		Node:       "review",
		OperatorID: user.UserID,
		Operator:   user.UserName,
		IsResolved: false,
	}
	tx.Create(&exception)

	record := models.ProcessRecord{
		OrderID:      order.ID,
		Node:         "review",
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
		"message": "已退回核验环节",
		"data":    order,
	})
}

func BatchReview(c *fiber.Ctx) error {
	user := middleware.GetUser(c)

	var req BatchRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "参数错误"})
	}

	if len(req.Ids) == 0 {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "请选择要处理的结算单"})
	}

	if req.Action != "review" && req.Action != "return" {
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

		if order.CurrentNode != "review" {
			results = append(results, BatchResult{
				ID:      id,
				OrderNo: order.OrderNo,
				Success: false,
				Message: "当前节点不在复核环节，无法批量处理",
			})
			continue
		}

		if order.Status != models.StatusApproved {
			results = append(results, BatchResult{
				ID:      id,
				OrderNo: order.OrderNo,
				Success: false,
				Message: "状态为" + order.Status + "，不允许此操作",
			})
			continue
		}

		if order.HandlerID != user.UserID {
			results = append(results, BatchResult{
				ID:      id,
				OrderNo: order.OrderNo,
				Success: false,
				Message: "非当前处理人，无权办理（当前处理人：" + order.HandlerName + "）",
			})
			continue
		}

		warningLevel := utils.CalculateWarningLevel(order.DueDate)
		if warningLevel == models.WarningOverdue && req.Action == "review" {
			results = append(results, BatchResult{
				ID:      id,
				OrderNo: order.OrderNo,
				Success: false,
				Message: "订单已逾期，请先到详情页处理逾期原因后再推进",
			})
			continue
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

		if req.Action == "review" {
			tx.Model(&order).Updates(map[string]interface{}{
				"status":        models.StatusSynced,
				"current_node":  "archive",
				"reviewer_id":   user.UserID,
				"reviewer_name": user.UserName,
				"handler_id":    user.UserID,
				"handler_name":  user.UserName,
				"version":       order.Version + 1,
				"warning_level": models.WarningNormal,
			})

			record := models.ProcessRecord{
				OrderID:      order.ID,
				Node:         "review",
				Action:       "batch_review",
				FromStatus:   fromStatus,
				ToStatus:     models.StatusSynced,
				OperatorID:   user.UserID,
				Operator:     user.UserName,
				OperatorRole: user.Role,
				Remark:       "批量复核归档 - " + req.Remark,
			}
			tx.Create(&record)

			results = append(results, BatchResult{
				ID:      id,
				OrderNo: order.OrderNo,
				Success: true,
				Message: "复核通过，已同步归档",
			})
		} else if req.Action == "return" {
			tx.Model(&order).Updates(map[string]interface{}{
				"status":       models.StatusReturned,
				"current_node": "verification",
				"handler_id":   order.AuditorID,
				"handler_name": order.AuditorName,
				"version":      order.Version + 1,
			})

			exception := models.ExceptionReason{
				OrderID:    order.ID,
				ReasonType: "batch_review_return",
				Reason:     req.Reason,
				Node:       "review",
				OperatorID: user.UserID,
				Operator:   user.UserName,
				IsResolved: false,
			}
			tx.Create(&exception)

			record := models.ProcessRecord{
				OrderID:      order.ID,
				Node:         "review",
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
				Message: "已退回核验环节",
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

func GetArchiveList(c *fiber.Ctx) error {
	leaderName := c.Query("leaderName")
	period := c.Query("period")
	city := c.Query("city")
	startDate := c.Query("startDate")
	endDate := c.Query("endDate")
	page, _ := strconv.Atoi(c.Query("page", "1"))
	pageSize, _ := strconv.Atoi(c.Query("pageSize", "10"))

	query := utils.DB.Model(&models.SettlementOrder{}).Where("status = ?", models.StatusSynced)

	if leaderName != "" {
		query = query.Where("leader_name LIKE ?", "%"+leaderName+"%")
	}
	if period != "" {
		query = query.Where("period = ?", period)
	}
	if city != "" {
		query = query.Where("city = ?", city)
	}
	if startDate != "" {
		query = query.Where("created_at >= ?", startDate)
	}
	if endDate != "" {
		query = query.Where("created_at <= ?", endDate)
	}

	var total int64
	query.Count(&total)

	var orders []models.SettlementOrder
	offset := (page - 1) * pageSize
	query.Order("id DESC").Offset(offset).Limit(pageSize).Find(&orders)

	var totalAmount float64
	var totalCommission float64
	type SumResult struct {
		TotalAmount     float64
		TotalCommission float64
	}
	var sumResult SumResult
	query.Select("COALESCE(SUM(total_amount), 0) as total_amount, COALESCE(SUM(commission), 0) as commission").
		Scan(&sumResult)
	totalAmount = sumResult.TotalAmount
	totalCommission = sumResult.TotalCommission

	return c.JSON(fiber.Map{
		"success": true,
		"data": fiber.Map{
			"list":            orders,
			"total":           total,
			"page":            page,
			"pageSize":        pageSize,
			"totalAmount":     totalAmount,
			"totalCommission": totalCommission,
		},
	})
}
