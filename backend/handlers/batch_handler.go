package handlers

import (
	"adjustment-system/config"
	"adjustment-system/database"
	"adjustment-system/models"
	"adjustment-system/utils"
	"time"

	"github.com/gin-gonic/gin"
)

func BatchImport(c *gin.Context) {
	var req models.BatchImportRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "请求参数错误")
		return
	}

	username, _ := c.Get("username")
	role, _ := c.Get("role")

	batchNo := utils.GenerateBatchNo()

	batch := models.ImportBatch{
		BatchNo:      batchNo,
		FileName:     req.FileName,
		TotalCount:   len(req.Items),
		SuccessCount: 0,
		FailCount:    0,
		ImportedBy:   username.(string),
		ImportedAt:   time.Now(),
		Source:       req.Source,
	}

	tx := database.DB.Begin()
	tx.Create(&batch)

	results := make([]models.BatchProcessResult, len(req.Items))
	orderNoMap := make(map[string]bool)

	for i, item := range req.Items {
		orderNo := item.OrderNo
		if orderNo == "" {
			orderNo = utils.GenerateOrderNo()
		}

		if orderNoMap[orderNo] {
			batch.FailCount++
			results[i] = models.BatchProcessResult{
				ID:      0,
				Success: false,
				Message: "同一批次内单据号重复",
			}

			importResult := models.ImportResult{
				BatchNo: batchNo,
				RowIndex: i + 1,
				OrderNo: orderNo,
				Success: false,
				Message: "同一批次内单据号重复",
			}
			tx.Create(&importResult)
			continue
		}
		orderNoMap[orderNo] = true

		var existingOrder models.AdjustmentOrder
		existingResult := tx.Where("order_no = ?", orderNo).First(&existingOrder)
		if existingResult.Error == nil {
			if existingOrder.Status != config.StatusDraft {
				batch.FailCount++
				results[i] = models.BatchProcessResult{
					ID:      0,
					Success: false,
					Message: "单据已存在且非草稿状态，不允许覆盖",
				}

				importResult := models.ImportResult{
					BatchNo: batchNo,
					RowIndex: i + 1,
					OrderNo: orderNo,
					Success: false,
					Message: "单据已存在且非草稿状态，不允许覆盖",
				}
				tx.Create(&importResult)
				continue
			}
		}

		if item.OfflineLedger != "" {
			var ledgerCount int64
			tx.Model(&models.AdjustmentOrder{}).
				Where("offline_ledger = ? AND status != ?", item.OfflineLedger, config.StatusArchived).
				Count(&ledgerCount)
			if ledgerCount > 0 {
				batch.FailCount++
				results[i] = models.BatchProcessResult{
					ID:      0,
					Success: false,
					Message: "线上线下冲突：该离线台账已存在未归档的单据",
				}

				importResult := models.ImportResult{
					BatchNo: batchNo,
					RowIndex: i + 1,
					OrderNo: orderNo,
					Success: false,
					Message: "线上线下冲突：该离线台账已存在未归档的单据",
				}
				tx.Create(&importResult)
				continue
			}
		}

		if item.Quantity == 0 {
			batch.FailCount++
			results[i] = models.BatchProcessResult{
				ID:      0,
				Success: false,
				Message: "数量不能为0",
			}

			importResult := models.ImportResult{
				BatchNo: batchNo,
				RowIndex: i + 1,
				OrderNo: orderNo,
				Success: false,
				Message: "数量不能为0",
			}
			tx.Create(&importResult)
			continue
		}

		order := models.AdjustmentOrder{
			OrderNo:        orderNo,
			Title:          item.Title,
			Description:    item.Description,
			SKU:            item.SKU,
			Quantity:       item.Quantity,
			Reason:         item.Reason,
			SourceType:     item.SourceType,
			BatchNo:        item.BatchNo,
			OfflineLedger:  item.OfflineLedger,
			Status:         config.StatusDraft,
			CurrentHandler: username.(string),
			CreatedBy:      username.(string),
			Version:        1,
		}

		if err := tx.Create(&order).Error; err != nil {
			batch.FailCount++
			results[i] = models.BatchProcessResult{
				ID:      0,
				Success: false,
				Message: "创建失败: " + err.Error(),
			}

			importResult := models.ImportResult{
				BatchNo: batchNo,
				RowIndex: i + 1,
				OrderNo: orderNo,
				Success: false,
				Message: err.Error(),
			}
			tx.Create(&importResult)
			continue
		}

		batch.SuccessCount++
		results[i] = models.BatchProcessResult{
			ID:      order.ID,
			Success: true,
			Message: "导入成功",
		}

		importResult := models.ImportResult{
			BatchNo: batchNo,
			RowIndex: i + 1,
			OrderNo: orderNo,
			Success: true,
			Message: "导入成功",
		}
		tx.Create(&importResult)

		auditLog := models.AuditLog{
			OrderID:      order.ID,
			Action:       "批量导入",
			Operator:     username.(string),
			OperatorRole: role.(string),
			Detail:       "通过批次 " + batchNo + " 导入",
			IP:           c.ClientIP(),
			CreatedAt:    time.Now(),
		}
		tx.Create(&auditLog)
	}

	tx.Save(&batch)
	tx.Commit()

	result := map[string]interface{}{
		"batch_no":      batchNo,
		"total_count":   batch.TotalCount,
		"success_count": batch.SuccessCount,
		"fail_count":    batch.FailCount,
		"results":       results,
	}

	utils.Success(c, result)
}

func BatchProcess(c *gin.Context) {
	var req models.BatchProcessRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "请求参数错误")
		return
	}

	username, _ := c.Get("username")
	role, _ := c.Get("role")

	if len(req.Items) == 0 {
		utils.Error(c, utils.ErrCodeBadRequest, "处理项不能为空")
		return
	}

	action := req.Items[0].Action
	for _, item := range req.Items {
		if item.Action != action {
			utils.Error(c, utils.ErrCodeBadRequest, "批量处理的动作类型必须一致")
			return
		}
	}

	switch action {
	case "submit":
		if role != config.RoleWarehouseKeeper {
			utils.Error(c, utils.ErrCodePermission, "权限异常：只有仓库管理员才能执行批量提交")
			return
		}
	case "review":
		if role != config.RoleWarehouseSupervisor {
			utils.Error(c, utils.ErrCodePermission, "权限异常：只有仓储主管才能执行批量核验")
			return
		}
	case "recheck", "archive":
		if role != config.RoleOperationManager {
			utils.Error(c, utils.ErrCodePermission, "权限异常：只有运营经理才能执行批量复核/归档")
			return
		}
	case "return":
		if role != config.RoleWarehouseSupervisor && role != config.RoleOperationManager {
			utils.Error(c, utils.ErrCodePermission, "权限异常：只有仓储主管或运营经理才能执行批量退回")
			return
		}
	default:
		utils.Error(c, utils.ErrCodeBadRequest, "不支持的操作类型: "+action)
		return
	}

	results := make([]models.BatchProcessResult, len(req.Items))

	tx := database.DB.Begin()

	for i, item := range req.Items {
		var order models.AdjustmentOrder
		if err := tx.First(&order, item.ID).Error; err != nil {
			results[i] = models.BatchProcessResult{
				ID:      item.ID,
				Success: false,
				Message: "订单不存在",
			}
			continue
		}

		if order.Version != item.Version {
			results[i] = models.BatchProcessResult{
				ID:      item.ID,
				Success: false,
				Message: "版本冲突",
			}
			continue
		}

		success := false
		message := ""
		now := time.Now()

		switch item.Action {
		case "submit":
			if order.Status != config.StatusDraft {
				message = "状态异常：当前状态不允许提交"
			} else if order.CreatedBy != username.(string) {
				message = "权限异常：无权提交此订单"
			} else if order.Title == "" || order.SKU == "" || order.Reason == "" || order.SourceType == "" {
				message = "材料异常：必填字段不完整（标题、SKU、原因、来源类型）"
			} else {
				deadline := now.AddDate(0, 0, 7)
				updates := map[string]interface{}{
					"status":          config.StatusSubmitted,
					"current_handler": "supervisor",
					"version":         order.Version + 1,
					"submitted_at":    &now,
					"deadline_at":     &deadline,
				}
				tx.Model(&order).Updates(updates)

				record := models.ProcessingRecord{
					OrderID:      order.ID,
					Action:       "submit",
					FromStatus:   config.StatusDraft,
					ToStatus:     config.StatusSubmitted,
					Operator:     username.(string),
					OperatorRole: role.(string),
					Remark:       item.Remark,
					CreatedAt:    now,
				}
				tx.Create(&record)

				auditLog := models.AuditLog{
					OrderID:      order.ID,
					Action:       "批量提交",
					Operator:     username.(string),
					OperatorRole: role.(string),
					Detail:       "批量提交",
					IP:           c.ClientIP(),
					CreatedAt:    now,
				}
				tx.Create(&auditLog)

				success = true
				message = "提交成功"
			}

		case "review":
			if order.Status != config.StatusSubmitted && order.Status != config.StatusResubmitted && order.Status != config.StatusReviewing {
				message = "状态异常：当前状态不允许核验"
			} else if order.CurrentHandler != username.(string) {
				message = "权限异常：您不是当前处理人，无权核验此订单"
			} else {
				var attachmentCount int64
				tx.Model(&models.Attachment{}).Where("order_id = ?", order.ID).Count(&attachmentCount)
				if attachmentCount == 0 {
					message = "材料异常：缺少必要的附件证据"
				} else {
					updates := map[string]interface{}{
						"status":          config.StatusRechecking,
						"current_handler": "manager",
						"version":         order.Version + 1,
						"reviewed_at":     &now,
					}
					tx.Model(&order).Updates(updates)

					record := models.ProcessingRecord{
						OrderID:      order.ID,
						Action:       "review",
						FromStatus:   order.Status,
						ToStatus:     config.StatusRechecking,
						Operator:     username.(string),
						OperatorRole: role.(string),
						Remark:       item.Remark,
						CreatedAt:    now,
					}
					tx.Create(&record)

					auditLog := models.AuditLog{
						OrderID:      order.ID,
						Action:       "批量核验",
						Operator:     username.(string),
						OperatorRole: role.(string),
						Detail:       "批量核验通过",
						IP:           c.ClientIP(),
						CreatedAt:    now,
					}
					tx.Create(&auditLog)

					success = true
					message = "核验成功"
				}
			}

		case "recheck", "archive":
			if order.Status != config.StatusRechecking {
				message = "状态异常：当前状态不是复核中，无法复核"
			} else if order.CurrentHandler != username.(string) {
				message = "权限异常：您不是当前处理人，无权复核此订单"
			} else {
				var attachmentCount int64
				tx.Model(&models.Attachment{}).Where("order_id = ?", order.ID).Count(&attachmentCount)
				if attachmentCount == 0 {
					message = "材料异常：缺少必要的附件证据"
				} else if order.DeadlineAt != nil && now.After(*order.DeadlineAt) {
					message = "时限异常：单据已超期，无法继续复核"
				} else {
					updates := map[string]interface{}{
						"status":          config.StatusArchived,
						"current_handler": "",
						"version":         order.Version + 1,
						"archived_at":     &now,
					}
					tx.Model(&order).Updates(updates)

					record := models.ProcessingRecord{
						OrderID:      order.ID,
						Action:       "archive",
						FromStatus:   config.StatusRechecking,
						ToStatus:     config.StatusArchived,
						Operator:     username.(string),
						OperatorRole: role.(string),
						Remark:       item.Remark,
						CreatedAt:    now,
					}
					tx.Create(&record)

					auditLog := models.AuditLog{
						OrderID:      order.ID,
						Action:       "批量复核",
						Operator:     username.(string),
						OperatorRole: role.(string),
						Detail:       "批量复核通过，单据归档",
						IP:           c.ClientIP(),
						CreatedAt:    now,
					}
					tx.Create(&auditLog)

					success = true
					message = "复核成功"
				}
			}

		case "return":
			validStatuses := []string{config.StatusSubmitted, config.StatusReviewing, config.StatusRechecking, config.StatusResubmitted}
			valid := false
			for _, s := range validStatuses {
				if order.Status == s {
					valid = true
					break
				}
			}
			if !valid {
				message = "状态异常：当前状态不允许退回"
			} else if order.CurrentHandler != username.(string) {
				message = "权限异常：您不是当前处理人，无权退回此订单"
			} else if item.ReasonType == "" || item.Reason == "" {
				message = "材料异常：退回原因类型和原因不能为空"
			} else {
				validReasonTypes := []string{"material", "authority", "time", "status"}
				reasonTypeValid := false
				for _, t := range validReasonTypes {
					if item.ReasonType == t {
						reasonTypeValid = true
						break
					}
				}
				if !reasonTypeValid {
					message = "材料异常：无效的异常原因类型，必须是 material/authority/time/status 之一"
				} else {
					updates := map[string]interface{}{
						"status":          config.StatusReturned,
						"current_handler": order.CreatedBy,
						"version":         order.Version + 1,
					}
					tx.Model(&order).Updates(updates)

					exception := models.ExceptionReason{
						OrderID:  order.ID,
						Type:     item.ReasonType,
						Reason:   item.Reason,
						Detail:   item.Detail,
						RaisedBy: username.(string),
						RaisedAt: now,
					}
					tx.Create(&exception)

					record := models.ProcessingRecord{
						OrderID:      order.ID,
						Action:       "return",
						FromStatus:   order.Status,
						ToStatus:     config.StatusReturned,
						Operator:     username.(string),
						OperatorRole: role.(string),
						Remark:       item.Reason,
						CreatedAt:    now,
					}
					tx.Create(&record)

					auditLog := models.AuditLog{
						OrderID:      order.ID,
						Action:       "批量退回",
						Operator:     username.(string),
						OperatorRole: role.(string),
						Detail:       "批量退回，原因：" + item.Reason,
						IP:           c.ClientIP(),
						CreatedAt:    now,
					}
					tx.Create(&auditLog)

					success = true
					message = "退回成功"
				}
			}

		default:
			message = "不支持的操作类型"
		}

		results[i] = models.BatchProcessResult{
			ID:      item.ID,
			Success: success,
			Message: message,
		}
	}

	tx.Commit()

	utils.Success(c, results)
}

func GetBatchResults(c *gin.Context) {
	batchNo := c.Param("batch_no")

	var batch models.ImportBatch
	result := database.DB.Where("batch_no = ?", batchNo).First(&batch)
	if result.Error != nil {
		utils.Error(c, utils.ErrCodeNotFound, "批次不存在")
		return
	}

	var importResults []models.ImportResult
	database.DB.Where("batch_no = ?", batchNo).Order("row_index ASC").Find(&importResults)

	resultData := map[string]interface{}{
		"batch":   batch,
		"results": importResults,
	}

	utils.Success(c, resultData)
}
