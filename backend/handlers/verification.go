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

type BatchItem struct {
	ID      uint `json:"id"`
	Version int  `json:"version"`
}

type BatchRequest struct {
	Items  []BatchItem `json:"items"`
	Action string      `json:"action"`
	Reason string      `json:"reason"`
	Remark string      `json:"remark"`
}

type BatchResult struct {
	ID      uint   `json:"id"`
	OrderNo string `json:"orderNo"`
	Success bool   `json:"success"`
	Message string `json:"message"`
	Type    string `json:"type"`
}

func ApproveOrder(c *fiber.Ctx) error {
	user := middleware.GetUser(c)
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "无效的ID"})
	}

	var req struct {
		Version int    `json:"version"`
		Remark  string `json:"remark"`
	}
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "参数解析失败"})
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
		ExpectNode:   "verification",
		ExpectStatus: []string{models.StatusPending},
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
			"message": "缺少必填附件：" + joinStrings(missing, "、"),
			"type":    utils.ValidateTypeEvidence,
		})
	}

	now := time.Now()
	tx := utils.DB.Begin()

	newVersion := order.Version + 1
	if err := tx.Model(&models.SettlementOrder{}).Where("id = ?", id).Updates(map[string]interface{}{
		"status":       models.StatusApproved,
		"current_node": "review",
		"auditor_id":   user.UserID,
		"auditor_name": user.UserName,
		"handler_id":   5,
		"handler_name": "钱复核",
		"audit_time":   &now,
		"version":      newVersion,
	}).Error; err != nil {
		tx.Rollback()
		return c.Status(500).JSON(fiber.Map{"success": false, "message": "更新结算单失败：" + err.Error()})
	}

	tx.Create(&models.ProcessRecord{
		OrderID:      uint(id),
		Node:         "verification",
		Action:       "approve",
		FromStatus:   models.StatusPending,
		ToStatus:     models.StatusApproved,
		OperatorID:   user.UserID,
		Operator:     user.UserName,
		OperatorRole: user.Role,
		Remark:       req.Remark,
	})

	tx.Model(&models.ExceptionReason{}).Where("order_id = ? AND is_resolved = ?", id, false).Updates(map[string]interface{}{
		"is_resolved": true,
		"resolved_at": &now,
	})

	if err := tx.Commit().Error; err != nil {
		tx.Rollback()
		return c.Status(500).JSON(fiber.Map{"success": false, "message": "提交事务失败"})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"message": "审核通过，已流转至复核环节",
		"data": fiber.Map{
			"orderId": id,
			"version": newVersion,
			"status":  models.StatusApproved,
		},
	})
}

func ReturnOrder(c *fiber.Ctx) error {
	user := middleware.GetUser(c)
	id, err := strconv.Atoi(c.Params("id"))
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "无效的ID"})
	}

	var req struct {
		Version int    `json:"version"`
		Reason  string `json:"reason"`
		Remark  string `json:"remark"`
	}
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "参数解析失败"})
	}

	if req.Reason == "" {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "退回原因不能为空"})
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
		ExpectNode:   "verification",
		ExpectStatus: []string{models.StatusPending},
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

	if err := tx.Model(&models.SettlementOrder{}).Where("id = ?", id).Updates(map[string]interface{}{
		"status":       models.StatusReturned,
		"current_node": "registration",
		"handler_id":   order.RegistrarID,
		"handler_name": order.RegistrarName,
		"version":      newVersion,
	}).Error; err != nil {
		tx.Rollback()
		return c.Status(500).JSON(fiber.Map{"success": false, "message": "更新结算单失败：" + err.Error()})
	}

	tx.Create(&models.ExceptionReason{
		OrderID:    uint(id),
		ReasonType: "return_from_audit",
		Reason:     req.Reason,
		Node:       "verification",
		OperatorID: user.UserID,
		Operator:   user.UserName,
		IsResolved: false,
	})

	actionRemark := req.Reason
	if req.Remark != "" {
		actionRemark += " - " + req.Remark
	}
	tx.Create(&models.ProcessRecord{
		OrderID:      uint(id),
		Node:         "verification",
		Action:       "return",
		FromStatus:   models.StatusPending,
		ToStatus:     models.StatusReturned,
		OperatorID:   user.UserID,
		Operator:     user.UserName,
		OperatorRole: user.Role,
		Remark:       actionRemark,
	})

	if err := tx.Commit().Error; err != nil {
		tx.Rollback()
		return c.Status(500).JSON(fiber.Map{"success": false, "message": "提交事务失败"})
	}

	return c.JSON(fiber.Map{
		"success": true,
		"message": "已退回登记员补正",
		"data": fiber.Map{
			"orderId": id,
			"version": newVersion,
			"status":  models.StatusReturned,
		},
	})
}

func BatchProcess(c *fiber.Ctx) error {
	user := middleware.GetUser(c)
	var req BatchRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "参数解析失败"})
	}

	if len(req.Items) == 0 {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "请选择要处理的结算单"})
	}

	if req.Action == "return" && req.Reason == "" {
		return c.Status(400).JSON(fiber.Map{"success": false, "message": "批量退回必须填写退回原因"})
	}

	results := make([]BatchResult, 0, len(req.Items))
	successCount := 0
	failCount := 0

	for _, item := range req.Items {
		id := int(item.ID)
		version := item.Version

		var order models.SettlementOrder
		if err := utils.DB.First(&order, id).Error; err != nil {
			results = append(results, BatchResult{
				ID: item.ID, OrderNo: "", Success: false,
				Message: "结算单不存在", Type: utils.ValidateTypePermission,
			})
			failCount++
			continue
		}

		vResult := utils.ValidateOrderAccess(utils.ValidationContext{
			Role:         user.Role,
			UserID:       user.UserID,
			UserName:     user.UserName,
			Order:        &order,
			Version:      version,
			ExpectNode:   "verification",
			ExpectStatus: []string{models.StatusPending},
			CheckHandler: true,
			CheckVersion: true,
			CheckOverdue: req.Action == "approve",
		})
		if !vResult.Pass {
			results = append(results, BatchResult{
				ID: item.ID, OrderNo: order.OrderNo, Success: false,
				Message: vResult.Message, Type: vResult.Type,
			})
			failCount++
			continue
		}

		if req.Action == "approve" {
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
				results = append(results, BatchResult{
					ID: item.ID, OrderNo: order.OrderNo, Success: false,
					Message: "缺少必填附件：" + joinStrings(missing, "、"),
					Type:    utils.ValidateTypeEvidence,
				})
				failCount++
				continue
			}

			err := utils.DB.Transaction(func(tx *gorm.DB) error {
				now := time.Now()
				newVersion := order.Version + 1
				if err := tx.Model(&order).Updates(map[string]interface{}{
					"status":       models.StatusApproved,
					"current_node": "review",
					"auditor_id":   user.UserID,
					"auditor_name": user.UserName,
					"handler_id":   5,
					"handler_name": "钱复核",
					"audit_time":   &now,
					"version":      newVersion,
				}).Error; err != nil {
					return err
				}

				if err := tx.Create(&models.ProcessRecord{
					OrderID: uint(id), Node: "verification", Action: "batch_approve",
					FromStatus: models.StatusPending, ToStatus: models.StatusApproved,
					OperatorID: user.UserID, Operator: user.UserName, OperatorRole: user.Role,
					Remark: req.Remark,
				}).Error; err != nil {
					return err
				}

				tx.Model(&models.ExceptionReason{}).Where("order_id = ? AND is_resolved = ?", id, false).Updates(map[string]interface{}{
					"is_resolved": true, "resolved_at": &now,
				})
				return nil
			})

			if err != nil {
				results = append(results, BatchResult{
					ID: item.ID, OrderNo: order.OrderNo, Success: false,
					Message: "处理失败：" + err.Error(), Type: "transaction_error",
				})
				failCount++
			} else {
				results = append(results, BatchResult{
					ID: item.ID, OrderNo: order.OrderNo, Success: true,
					Message: "审核通过", Type: "",
				})
				successCount++
			}

		} else if req.Action == "return" {
			err := utils.DB.Transaction(func(tx *gorm.DB) error {
				newVersion := order.Version + 1
				if err := tx.Model(&order).Updates(map[string]interface{}{
					"status": models.StatusReturned, "current_node": "registration",
					"handler_id": order.RegistrarID, "handler_name": order.RegistrarName, "version": newVersion,
				}).Error; err != nil {
					return err
				}
				if err := tx.Create(&models.ExceptionReason{
					OrderID: uint(id), ReasonType: "batch_return", Reason: req.Reason,
					Node: "verification", OperatorID: user.UserID, Operator: user.UserName, IsResolved: false,
				}).Error; err != nil {
					return err
				}
				actionRemark := req.Reason
				if req.Remark != "" {
					actionRemark += " - " + req.Remark
				}
				if err := tx.Create(&models.ProcessRecord{
					OrderID: uint(id), Node: "verification", Action: "batch_return",
					FromStatus: models.StatusPending, ToStatus: models.StatusReturned,
					OperatorID: user.UserID, Operator: user.UserName, OperatorRole: user.Role,
					Remark: actionRemark,
				}).Error; err != nil {
					return err
				}
				return nil
			})

			if err != nil {
				results = append(results, BatchResult{
					ID: item.ID, OrderNo: order.OrderNo, Success: false,
					Message: "处理失败：" + err.Error(), Type: "transaction_error",
				})
				failCount++
			} else {
				results = append(results, BatchResult{
					ID: item.ID, OrderNo: order.OrderNo, Success: true,
					Message: "已退回补正", Type: "",
				})
				successCount++
			}
		} else {
			results = append(results, BatchResult{
				ID: item.ID, OrderNo: order.OrderNo, Success: false,
				Message: "不支持的操作类型：" + req.Action, Type: "invalid_action",
			})
			failCount++
		}
	}

	return c.JSON(fiber.Map{
		"success": true,
		"message": "批量处理完成",
		"data": fiber.Map{
			"total":        len(req.Items),
			"successCount": successCount,
			"failCount":    failCount,
			"results":      results,
		},
	})
}

func GetWarningOrders(c *fiber.Ctx) error {
	user := middleware.GetUser(c)
	level := c.Query("level", "")

	query := utils.DB.Where("status != ?", models.StatusSynced)

	if user.Role == models.RoleAuditor {
		query = query.Where("current_node = ?", "verification")
	} else if user.Role == models.RoleReviewer {
		query = query.Where("current_node = ? OR current_node = ?", "review", "archive")
	}

	if level != "" {
		query = query.Where("warning_level = ?", level)
	}

	var allOrders []models.SettlementOrder
	query.Find(&allOrders)

	normalList := make([]models.SettlementOrder, 0)
	neardueList := make([]models.SettlementOrder, 0)
	overdueList := make([]models.SettlementOrder, 0)

	for _, order := range allOrders {
		actualLevel := utils.CalculateWarningLevel(order.DueDate)
		switch actualLevel {
		case models.WarningNormal:
			normalList = append(normalList, order)
		case models.WarningNearDue:
			neardueList = append(neardueList, order)
		case models.WarningOverdue:
			overdueList = append(overdueList, order)
		}
	}

	return c.JSON(fiber.Map{
		"success": true,
		"data": fiber.Map{
			"stats": fiber.Map{
				"total":   len(allOrders),
				"normal":  len(normalList),
				"neardue": len(neardueList),
				"overdue": len(overdueList),
			},
			"groups": fiber.Map{
				"normal":  normalList,
				"neardue": neardueList,
				"overdue": overdueList,
			},
		},
	})
}

func joinStrings(strs []string, sep string) string {
	result := ""
	for i, s := range strs {
		if i > 0 {
			result += sep
		}
		result += s
	}
	return result
}
