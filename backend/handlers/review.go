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

func ReviewOrder(c *fiber.Ctx) error {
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
		ExpectNode:   "review",
		ExpectStatus: []string{models.StatusApproved},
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

	var reviewCount int64
	utils.DB.Model(&models.Attachment{}).Where("order_id = ? AND category = ?", id, "audit_voucher").Count(&reviewCount)
	if reviewCount == 0 {
		return c.Status(400).JSON(fiber.Map{
			"success": false,
			"message": "缺少必填附件：审核通过凭证，请要求核验环节补充",
			"type":    utils.ValidateTypeEvidence,
		})
	}

	newVersion := order.Version + 1
	now := time.Now()
	tx := utils.DB.Begin()

	tx.Model(&order).Updates(map[string]interface{}{
		"status":        models.StatusSynced,
		"current_node":  "archive",
		"reviewer_id":   user.UserID,
		"reviewer_name": user.UserName,
		"handler_id":    0,
		"handler_name":  "-",
		"review_time":   &now,
		"version":       newVersion,
		"sync_time":     &now,
	})

	tx.Create(&models.ProcessRecord{
		OrderID:      uint(id),
		Node:         "review",
		Action:       "review",
		FromStatus:   models.StatusApproved,
		ToStatus:     models.StatusSynced,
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
		"message": "复核通过，已同步归档",
		"data": fiber.Map{
			"orderId": id,
			"version": newVersion,
			"status":  models.StatusSynced,
		},
	})
}

func ReturnReview(c *fiber.Ctx) error {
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
		ExpectNode:   "review",
		ExpectStatus: []string{models.StatusApproved},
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

	tx.Model(&order).Updates(map[string]interface{}{
		"status":       models.StatusPending,
		"current_node": "verification",
		"handler_id":   order.AuditorID,
		"handler_name": order.AuditorName,
		"version":      newVersion,
	})

	tx.Create(&models.ExceptionReason{
		OrderID:    uint(id),
		ReasonType: "return_from_review",
		Reason:     req.Reason,
		Node:       "review",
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
		Node:         "review",
		Action:       "return",
		FromStatus:   models.StatusApproved,
		ToStatus:     models.StatusPending,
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
		"message": "已退回核验环节",
		"data": fiber.Map{
			"orderId": id,
			"version": newVersion,
			"status":  models.StatusPending,
		},
	})
}

func BatchReview(c *fiber.Ctx) error {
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
			ExpectNode:   "review",
			ExpectStatus: []string{models.StatusApproved},
			CheckHandler: true,
			CheckVersion: true,
			CheckOverdue: req.Action == "review",
		})
		if !vResult.Pass {
			results = append(results, BatchResult{
				ID: item.ID, OrderNo: order.OrderNo, Success: false,
				Message: vResult.Message, Type: vResult.Type,
			})
			failCount++
			continue
		}

		if req.Action == "review" {
			var voucherCount int64
			utils.DB.Model(&models.Attachment{}).Where("order_id = ? AND category = ?", id, "audit_voucher").Count(&voucherCount)
			if voucherCount == 0 {
				results = append(results, BatchResult{
					ID: item.ID, OrderNo: order.OrderNo, Success: false,
					Message: "缺少必填附件：审核通过凭证",
					Type:    utils.ValidateTypeEvidence,
				})
				failCount++
				continue
			}

			err := utils.DB.Transaction(func(tx *gorm.DB) error {
				now := time.Now()
				newVersion := order.Version + 1
				if err := tx.Model(&order).Updates(map[string]interface{}{
					"status": models.StatusSynced, "current_node": "archive",
					"reviewer_id": user.UserID, "reviewer_name": user.UserName,
					"handler_id": 0, "handler_name": "-",
					"review_time": &now, "sync_time": &now, "version": newVersion,
				}).Error; err != nil {
					return err
				}
				if err := tx.Create(&models.ProcessRecord{
					OrderID: uint(id), Node: "review", Action: "batch_review",
					FromStatus: models.StatusApproved, ToStatus: models.StatusSynced,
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
					Message: "复核通过，已同步归档", Type: "",
				})
				successCount++
			}

		} else if req.Action == "return" {
			err := utils.DB.Transaction(func(tx *gorm.DB) error {
				newVersion := order.Version + 1
				if err := tx.Model(&order).Updates(map[string]interface{}{
					"status": models.StatusPending, "current_node": "verification",
					"handler_id": order.AuditorID, "handler_name": order.AuditorName, "version": newVersion,
				}).Error; err != nil {
					return err
				}
				if err := tx.Create(&models.ExceptionReason{
					OrderID: uint(id), ReasonType: "batch_return", Reason: req.Reason,
					Node: "review", OperatorID: user.UserID, Operator: user.UserName, IsResolved: false,
				}).Error; err != nil {
					return err
				}
				actionRemark := req.Reason
				if req.Remark != "" {
					actionRemark += " - " + req.Remark
				}
				if err := tx.Create(&models.ProcessRecord{
					OrderID: uint(id), Node: "review", Action: "batch_return",
					FromStatus: models.StatusApproved, ToStatus: models.StatusPending,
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
					Message: "已退回核验环节", Type: "",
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

func GetArchiveList(c *fiber.Ctx) error {
	page, _ := strconv.Atoi(c.Query("page", "1"))
	pageSize, _ := strconv.Atoi(c.Query("pageSize", "10"))
	leaderName := c.Query("leaderName", "")
	city := c.Query("city", "")
	period := c.Query("period", "")

	var orders []models.SettlementOrder
	var total int64
	query := utils.DB.Where("status = ?", models.StatusSynced)

	if leaderName != "" {
		query = query.Where("leader_name LIKE ?", "%"+leaderName+"%")
	}
	if city != "" {
		query = query.Where("city LIKE ?", "%"+city+"%")
	}
	if period != "" {
		query = query.Where("period = ?", period)
	}

	query.Model(&models.SettlementOrder{}).Count(&total)
	query.Preload("AuditNotes").
		Preload("ProcessRecords").
		Order("id DESC").
		Offset((page - 1) * pageSize).Limit(pageSize).
		Find(&orders)

	type archiveStats struct {
		TotalAmount  float64
		TotalComm    float64
		CommVerified int64
		WithdrawOk   int64
	}
	var stats archiveStats
	utils.DB.Model(&models.SettlementOrder{}).Where("status = ?", models.StatusSynced).
		Select("COALESCE(SUM(total_amount),0) as total_amount, COALESCE(SUM(commission),0) as commission").
		Scan(&stats)
	stats.CommVerified = int64(len(orders))
	stats.WithdrawOk = int64(len(orders))

	return c.JSON(fiber.Map{
		"success": true,
		"data": fiber.Map{
			"list":  orders,
			"total": total,
			"stats": fiber.Map{
				"totalAmount":     stats.TotalAmount,
				"totalCommission": stats.TotalComm,
				"orderCount":      total,
				"commissionOk":    stats.CommVerified,
				"withdrawOk":      stats.WithdrawOk,
			},
		},
	})
}
