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
		BatchNo:     batchNo,
		FileName:    req.FileName,
		TotalCount:  len(req.Items),
		SuccessCount: 0,
		FailCount:   0,
		ImportedBy:  username.(string),
		ImportedAt:  time.Now(),
		Source:      req.Source,
	}

	tx := database.DB.Begin()
	tx.Create(&batch)

	results := make([]models.BatchProcessResult, len(req.Items))

	for i, item := range req.Items {
		orderNo := item.OrderNo
		if orderNo == "" {
			orderNo = utils.GenerateOrderNo()
		}

		var existingCount int64
		tx.Model(&models.AdjustmentOrder{}).Where("order_no = ?", orderNo).Count(&existingCount)
		if existingCount > 0 {
			batch.FailCount++
			results[i] = models.BatchProcessResult{
				ID:      0,
				Success: false,
				Message: "单据号已存在，跳过导入",
			}

			importResult := models.ImportResult{
				BatchNo: batchNo,
				RowIndex: i + 1,
				OrderNo: orderNo,
				Success: false,
				Message: "单据号已存在",
			}
			tx.Create(&importResult)
			continue
		}

		if item.Quantity <= 0 {
			batch.FailCount++
			results[i] = models.BatchProcessResult{
				ID:      0,
				Success: false,
				Message: "数量必须大于0",
			}

			importResult := models.ImportResult{
				BatchNo: batchNo,
				RowIndex: i + 1,
				OrderNo: orderNo,
				Success: false,
				Message: "数量必须大于0",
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
		"batch_no":       batchNo,
		"total_count":    batch.TotalCount,
		"success_count":  batch.SuccessCount,
		"fail_count":     batch.FailCount,
		"results":        results,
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
				message = "当前状态不允许提交"
			} else if order.CreatedBy != username.(string) {
				message = "无权提交此订单"
			} else {
				updates := map[string]interface{}{
					"status":          config.StatusSubmitted,
					"current_handler": "supervisor",
					"version":         order.Version + 1,
					"submitted_at":    &now,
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
				message = "当前状态不允许核验"
			} else {
				var attachmentCount int64
				tx.Model(&models.Attachment{}).Where("order_id = ?", order.ID).Count(&attachmentCount)
				if attachmentCount == 0 {
					message = "缺少必要的附件证据"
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

		case "archive":
			if order.Status != config.StatusRechecking {
				message = "当前状态不允许归档"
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

				success = true
				message = "归档成功"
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
