package handlers

import (
	"adjustment-system/config"
	"adjustment-system/database"
	"adjustment-system/models"
	"adjustment-system/utils"
	"encoding/csv"
	"encoding/json"
	"io"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func BatchImport(c *gin.Context) {
	contentType := c.GetHeader("Content-Type")

	if strings.Contains(contentType, "multipart/form-data") {
		batchImportFile(c)
	} else {
		batchImportJSON(c)
	}
}

func batchImportJSON(c *gin.Context) {
	var req models.BatchImportRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "请求参数错误")
		return
	}

	username, _ := c.Get("username")
	role, _ := c.Get("role")

	processBatchImport(c, req.FileName, req.Source, req.Items, username.(string), role.(string))
}

func batchImportFile(c *gin.Context) {
	file, header, err := c.Request.FormFile("file")
	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "请求参数错误：请选择要上传的文件")
		return
	}
	defer file.Close()

	source := c.PostForm("source")
	if source == "" {
		source = "file_upload"
	}

	username, _ := c.Get("username")
	role, _ := c.Get("role")

	fileExt := strings.ToLower(filepath.Ext(header.Filename))

	var items []models.BatchImportItem

	switch fileExt {
	case ".csv":
		items, err = parseCSVFile(file)
	case ".json":
		items, err = parseJSONFile(file)
	default:
		utils.Error(c, utils.ErrCodeFileFormat, "材料异常：不支持的文件格式，仅支持 CSV 和 JSON")
		return
	}

	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "材料异常：文件解析失败: "+err.Error())
		return
	}

	if len(items) == 0 {
		utils.Error(c, utils.ErrCodeBadRequest, "材料异常：文件中没有有效的导入数据")
		return
	}

	processBatchImport(c, header.Filename, source, items, username.(string), role.(string))
}

func parseCSVFile(file io.Reader) ([]models.BatchImportItem, error) {
	reader := csv.NewReader(file)
	reader.TrimLeadingSpace = true

	headers, err := reader.Read()
	if err != nil {
		return nil, err
	}

	headerMap := make(map[string]int)
	for i, h := range headers {
		headerMap[strings.TrimSpace(strings.ToLower(h))] = i
	}

	var items []models.BatchImportItem

	for {
		record, err := reader.Read()
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, err
		}

		item := models.BatchImportItem{}

		if idx, ok := headerMap["order_no"]; ok && idx < len(record) {
			item.OrderNo = strings.TrimSpace(record[idx])
		}
		if idx, ok := headerMap["title"]; ok && idx < len(record) {
			item.Title = strings.TrimSpace(record[idx])
		}
		if idx, ok := headerMap["sku"]; ok && idx < len(record) {
			item.SKU = strings.TrimSpace(record[idx])
		}
		if idx, ok := headerMap["quantity"]; ok && idx < len(record) {
			qty, _ := strconv.Atoi(strings.TrimSpace(record[idx]))
			item.Quantity = qty
		}
		if idx, ok := headerMap["reason"]; ok && idx < len(record) {
			item.Reason = strings.TrimSpace(record[idx])
		}
		if idx, ok := headerMap["source_type"]; ok && idx < len(record) {
			item.SourceType = strings.TrimSpace(record[idx])
		}
		if idx, ok := headerMap["batch_no"]; ok && idx < len(record) {
			item.BatchNo = strings.TrimSpace(record[idx])
		}
		if idx, ok := headerMap["offline_ledger"]; ok && idx < len(record) {
			item.OfflineLedger = strings.TrimSpace(record[idx])
		}
		if idx, ok := headerMap["description"]; ok && idx < len(record) {
			item.Description = strings.TrimSpace(record[idx])
		}

		items = append(items, item)
	}

	return items, nil
}

func parseJSONFile(file io.Reader) ([]models.BatchImportItem, error) {
	var req models.BatchImportRequest
	decoder := json.NewDecoder(file)
	if err := decoder.Decode(&req); err != nil {
		return nil, err
	}
	return req.Items, nil
}

func createImportResult(batchNo string, rowIndex int, item models.BatchImportItem, orderID uint, orderNo string, success bool, message string) models.ImportResult {
	return models.ImportResult{
		BatchNo:       batchNo,
		RowIndex:      rowIndex,
		OrderID:       orderID,
		OrderNo:       orderNo,
		Title:         item.Title,
		SKU:           item.SKU,
		Quantity:      item.Quantity,
		Reason:        item.Reason,
		SourceType:    item.SourceType,
		ItemBatchNo:   item.BatchNo,
		OfflineLedger: item.OfflineLedger,
		Description:   item.Description,
		Success:       success,
		Message:       message,
	}
}

func processBatchImport(c *gin.Context, fileName string, source string, items []models.BatchImportItem, username string, role string) {
	batchNo := utils.GenerateBatchNo()

	batch := models.ImportBatch{
		BatchNo:      batchNo,
		FileName:     fileName,
		TotalCount:   len(items),
		SuccessCount: 0,
		FailCount:    0,
		ImportedBy:   username,
		ImportedAt:   time.Now(),
		Source:       source,
	}

	tx := database.DB.Begin()
	if tx.Error != nil {
		utils.Error(c, utils.ErrCodeInternal, "服务器内部错误：启动事务失败")
		return
	}

	if err := tx.Create(&batch).Error; err != nil {
		tx.Rollback()
		utils.Error(c, utils.ErrCodeInternal, "服务器内部错误：创建批次失败")
		return
	}

	results := make([]models.BatchProcessResult, len(items))
	orderNoMap := make(map[string]bool)

	for i, item := range items {
		orderNo := item.OrderNo
		if orderNo == "" {
			orderNo = utils.GenerateOrderNo()
		}

		if orderNoMap[orderNo] {
			batch.FailCount++
			results[i] = models.BatchProcessResult{
				ID:      0,
				Success: false,
				Message: "状态异常：批次内存在重复单据号，请修改后重试",
			}

			importResult := createImportResult(batchNo, i+1, item, 0, orderNo, false, "状态异常：批次内存在重复单据号，请修改后重试")
			tx.Create(&importResult)

			auditLog := models.AuditLog{
				OrderID:      0,
				Action:       "批量导入失败",
				Operator:     username,
				OperatorRole: role,
				Detail:       "单据号: " + orderNo + "，失败原因: 状态异常：批次内存在重复单据号，请修改后重试",
				IP:           c.ClientIP(),
				CreatedAt:    time.Now(),
			}
			tx.Create(&auditLog)
			continue
		}
		orderNoMap[orderNo] = true

		var existingOrder models.AdjustmentOrder
		orderExists := tx.Where("order_no = ?", orderNo).First(&existingOrder).Error == nil

		if orderExists {
			var message string
			var existingOrderID uint
			if existingOrder.Status == config.StatusDraft {
				message = "材料异常：草稿单据号已存在，不允许重复回填，请使用原有草稿"
				existingOrderID = existingOrder.ID
			} else {
				message = "状态异常：单据已进入审批流程，不允许覆盖，请联系管理员"
				existingOrderID = existingOrder.ID
			}
			batch.FailCount++
			results[i] = models.BatchProcessResult{
				ID:      existingOrderID,
				Success: false,
				Message: message,
			}

			importResult := createImportResult(batchNo, i+1, item, existingOrderID, orderNo, false, message)
			tx.Create(&importResult)

			auditLog := models.AuditLog{
				OrderID:      existingOrderID,
				Action:       "重复导入被拦截",
				Operator:     username,
				OperatorRole: role,
				Detail:       "单据号: " + orderNo + "，拦截原因: " + message,
				IP:           c.ClientIP(),
				CreatedAt:    time.Now(),
			}
			tx.Create(&auditLog)
			continue
		}

		if item.OfflineLedger != "" {
			var existingLedger models.AdjustmentOrder
			ledgerExists := tx.Where("offline_ledger = ? AND status != ?", item.OfflineLedger, config.StatusArchived).First(&existingLedger).Error == nil

			if ledgerExists && existingLedger.OrderNo != orderNo {
				var message string
				var existingOrderID uint
				if existingLedger.Status == config.StatusDraft {
					message = "材料异常：线下台账已存在草稿单据，不允许重复回填"
					existingOrderID = existingLedger.ID
				} else {
					message = "状态异常：线下台账已进入审批流程，覆盖请求已拦截"
					existingOrderID = existingLedger.ID
				}
				batch.FailCount++
				results[i] = models.BatchProcessResult{
					ID:      existingOrderID,
					Success: false,
					Message: message,
				}

				importResult := createImportResult(batchNo, i+1, item, existingOrderID, orderNo, false, message)
				tx.Create(&importResult)

				auditLog := models.AuditLog{
					OrderID:      existingOrderID,
					Action:       "重复导入被拦截",
					Operator:     username,
					OperatorRole: role,
					Detail:       "单据号: " + orderNo + "，离线台账: " + item.OfflineLedger + "，拦截原因: " + message,
					IP:           c.ClientIP(),
					CreatedAt:    time.Now(),
				}
				tx.Create(&auditLog)
				continue
			}
		}

		var missingField string
		if item.Title == "" {
			missingField = "title"
		} else if item.SKU == "" {
			missingField = "sku"
		} else if item.Reason == "" {
			missingField = "reason"
		} else if item.SourceType == "" {
			missingField = "source_type"
		}
		if missingField != "" {
			batch.FailCount++
			results[i] = models.BatchProcessResult{
				ID:      0,
				Success: false,
				Message: "材料异常：缺少必填字段：" + missingField,
			}

			importResult := createImportResult(batchNo, i+1, item, 0, orderNo, false, "材料异常：缺少必填字段："+missingField)
			tx.Create(&importResult)

			auditLog := models.AuditLog{
				OrderID:      0,
				Action:       "批量导入失败",
				Operator:     username,
				OperatorRole: role,
				Detail:       "单据号: " + orderNo + "，失败原因: 缺少必填字段：" + missingField,
				IP:           c.ClientIP(),
				CreatedAt:    time.Now(),
			}
			tx.Create(&auditLog)
			continue
		}

		if item.Quantity == 0 {
			batch.FailCount++
			results[i] = models.BatchProcessResult{
				ID:      0,
				Success: false,
				Message: "材料异常：调整数量不能为0",
			}

			importResult := createImportResult(batchNo, i+1, item, 0, orderNo, false, "材料异常：调整数量不能为0")
			tx.Create(&importResult)

			auditLog := models.AuditLog{
				OrderID:      0,
				Action:       "批量导入失败",
				Operator:     username,
				OperatorRole: role,
				Detail:       "单据号: " + orderNo + "，失败原因: 调整数量不能为0",
				IP:           c.ClientIP(),
				CreatedAt:    time.Now(),
			}
			tx.Create(&auditLog)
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
			CurrentHandler: username,
			CreatedBy:      username,
			Version:        1,
		}

		if err := tx.Create(&order).Error; err != nil {
			batch.FailCount++
			results[i] = models.BatchProcessResult{
				ID:      0,
				Success: false,
				Message: "创建失败: " + err.Error(),
			}

			importResult := createImportResult(batchNo, i+1, item, 0, orderNo, false, err.Error())
			tx.Create(&importResult)

			auditLog := models.AuditLog{
				OrderID:      0,
				Action:       "批量导入失败",
				Operator:     username,
				OperatorRole: role,
				Detail:       "单据号: " + orderNo + "，失败原因: " + err.Error(),
				IP:           c.ClientIP(),
				CreatedAt:    time.Now(),
			}
			tx.Create(&auditLog)
			continue
		}

		batch.SuccessCount++
		results[i] = models.BatchProcessResult{
			ID:      order.ID,
			Success: true,
			Message: "导入成功",
		}

		importResult := createImportResult(batchNo, i+1, item, order.ID, orderNo, true, "导入成功")
		tx.Create(&importResult)

		auditLog := models.AuditLog{
			OrderID:      order.ID,
			Action:       "批量导入",
			Operator:     username,
			OperatorRole: role,
			Detail:       "通过批次 " + batchNo + " 导入单据: " + orderNo,
			IP:           c.ClientIP(),
			CreatedAt:    time.Now(),
		}
		tx.Create(&auditLog)
	}

	if err := tx.Save(&batch).Error; err != nil {
		tx.Rollback()
		utils.Error(c, utils.ErrCodeInternal, "服务器内部错误：保存批次信息失败")
		return
	}

	if err := tx.Commit().Error; err != nil {
		tx.Rollback()
		utils.Error(c, utils.ErrCodeInternal, "服务器内部错误：提交事务失败")
		return
	}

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
		utils.Error(c, utils.ErrCodeBadRequest, "请求参数错误：处理项不能为空")
		return
	}

	action := req.Items[0].Action
	for _, item := range req.Items {
		if item.Action != action {
			utils.Error(c, utils.ErrCodeBadRequest, "请求参数错误：批量处理的动作类型必须一致")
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
		utils.Error(c, utils.ErrCodeBadRequest, "请求参数错误：不支持的操作类型: "+action)
		return
	}

	tx := database.DB.Begin()
	if tx.Error != nil {
		utils.Error(c, utils.ErrCodeInternal, "服务器内部错误：启动事务失败")
		return
	}

	results := make([]models.BatchProcessResult, len(req.Items))

	for i, item := range req.Items {
		success, message := processSingleBatchItem(tx, item, action, username.(string), role.(string), c.ClientIP())
		results[i] = models.BatchProcessResult{
			ID:      item.ID,
			Success: success,
			Message: message,
		}
	}

	if err := tx.Commit().Error; err != nil {
		tx.Rollback()
		utils.Error(c, utils.ErrCodeInternal, "服务器内部错误：提交事务失败")
		return
	}

	utils.Success(c, results)
}

func processSingleBatchItem(tx *gorm.DB, item models.BatchProcessItem, action string, username string, role string, clientIP string) (bool, string) {
	var order models.AdjustmentOrder
	if err := tx.First(&order, item.ID).Error; err != nil {
		auditLog := models.AuditLog{
			OrderID:      item.ID,
			Action:       "批量操作失败：" + action,
			Operator:     username,
			OperatorRole: role,
			Detail:       "批量操作失败：资源不存在，订单不存在",
			IP:           clientIP,
			CreatedAt:    time.Now(),
		}
		tx.Create(&auditLog)
		return false, "资源不存在：订单不存在"
	}

	if order.Version != item.Version {
		auditLog := models.AuditLog{
			OrderID:      order.ID,
			Action:       "批量操作失败：" + action,
			Operator:     username,
			OperatorRole: role,
			Detail:       "批量操作失败：单据号 " + order.OrderNo + "，状态异常：版本冲突，单据已被他人修改",
			IP:           clientIP,
			CreatedAt:    time.Now(),
		}
		tx.Create(&auditLog)
		return false, "状态异常：版本冲突，单据已被他人修改"
	}

	success := false
	message := ""
	now := time.Now()

	switch action {
	case "submit":
		if order.Status != config.StatusDraft {
			message = "状态异常：当前状态不允许提交"
		} else if order.CreatedBy != username {
			message = "权限异常：当前角色无权执行该操作"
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
			if err := tx.Model(&order).Updates(updates).Error; err != nil {
				message = "操作失败: " + err.Error()
			} else {
				record := models.ProcessingRecord{
					OrderID:      order.ID,
					Action:       "submit",
					FromStatus:   config.StatusDraft,
					ToStatus:     config.StatusSubmitted,
					Operator:     username,
					OperatorRole: role,
					Remark:       item.Remark,
					CreatedAt:    now,
				}
				tx.Create(&record)

				auditLog := models.AuditLog{
					OrderID:      order.ID,
					Action:       "批量提交",
					Operator:     username,
					OperatorRole: role,
					Detail:       "单据号: " + order.OrderNo + "，批量提交成功",
					IP:           clientIP,
					CreatedAt:    now,
				}
				tx.Create(&auditLog)

				success = true
				message = "提交成功"
			}
		}

	case "review":
		if order.Status != config.StatusSubmitted && order.Status != config.StatusResubmitted && order.Status != config.StatusReviewing {
			message = "状态异常：当前状态不允许核验"
		} else if order.CurrentHandler != username {
			message = "权限异常：您不是当前处理人，无权操作此单据"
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
				if err := tx.Model(&order).Updates(updates).Error; err != nil {
					message = "操作失败: " + err.Error()
				} else {
					record := models.ProcessingRecord{
						OrderID:      order.ID,
						Action:       "review",
						FromStatus:   order.Status,
						ToStatus:     config.StatusRechecking,
						Operator:     username,
						OperatorRole: role,
						Remark:       item.Remark,
						CreatedAt:    now,
					}
					tx.Create(&record)

					auditLog := models.AuditLog{
						OrderID:      order.ID,
						Action:       "批量核验",
						Operator:     username,
						OperatorRole: role,
						Detail:       "单据号: " + order.OrderNo + "，批量核验通过",
						IP:           clientIP,
						CreatedAt:    now,
					}
					tx.Create(&auditLog)

					success = true
					message = "核验成功"
				}
			}
		}

	case "recheck", "archive":
		if order.Status != config.StatusRechecking {
			message = "状态异常：当前状态不是复核中，无法复核"
		} else if order.CurrentHandler != username {
			message = "权限异常：您不是当前处理人，无权操作此单据"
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
				if err := tx.Model(&order).Updates(updates).Error; err != nil {
					message = "操作失败: " + err.Error()
				} else {
					record := models.ProcessingRecord{
						OrderID:      order.ID,
						Action:       "archive",
						FromStatus:   config.StatusRechecking,
						ToStatus:     config.StatusArchived,
						Operator:     username,
						OperatorRole: role,
						Remark:       item.Remark,
						CreatedAt:    now,
					}
					tx.Create(&record)

					auditLog := models.AuditLog{
						OrderID:      order.ID,
						Action:       "批量复核",
						Operator:     username,
						OperatorRole: role,
						Detail:       "单据号: " + order.OrderNo + "，批量复核通过，单据归档",
						IP:           clientIP,
						CreatedAt:    now,
					}
					tx.Create(&auditLog)

					success = true
					message = "复核成功"
				}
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
		} else if order.CurrentHandler != username {
			message = "权限异常：您不是当前处理人，无权操作此单据"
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
				if err := tx.Model(&order).Updates(updates).Error; err != nil {
					message = "操作失败: " + err.Error()
				} else {
					exception := models.ExceptionReason{
						OrderID:  order.ID,
						Type:     item.ReasonType,
						Reason:   item.Reason,
						Detail:   item.Detail,
						RaisedBy: username,
						RaisedAt: now,
					}
					tx.Create(&exception)

					record := models.ProcessingRecord{
						OrderID:      order.ID,
						Action:       "return",
						FromStatus:   order.Status,
						ToStatus:     config.StatusReturned,
						Operator:     username,
						OperatorRole: role,
						Remark:       item.Reason,
						CreatedAt:    now,
					}
					tx.Create(&record)

					auditLog := models.AuditLog{
						OrderID:      order.ID,
						Action:       "批量退回",
						Operator:     username,
						OperatorRole: role,
						Detail:       "单据号: " + order.OrderNo + "，批量退回，原因: " + item.Reason,
						IP:           clientIP,
						CreatedAt:    now,
					}
					tx.Create(&auditLog)

					success = true
					message = "退回成功"
				}
			}
		}

	default:
		message = "不支持的操作类型"
	}

	if !success && message != "" {
		auditLog := models.AuditLog{
			OrderID:      order.ID,
			Action:       "批量操作失败：" + action,
			Operator:     username,
			OperatorRole: role,
			Detail:       "批量操作失败：单据号 " + order.OrderNo + "，" + message,
			IP:           clientIP,
			CreatedAt:    now,
		}
		tx.Create(&auditLog)
	}

	return success, message
}

func BatchRetry(c *gin.Context) {
	batchNo := c.Param("batch_no")

	username, _ := c.Get("username")
	role, _ := c.Get("role")

	var batch models.ImportBatch
	result := database.DB.Where("batch_no = ?", batchNo).First(&batch)
	if result.Error != nil {
		utils.Error(c, utils.ErrCodeNotFound, "资源不存在：批次不存在")
		return
	}

	var failedResults []models.ImportResult
	database.DB.Where("batch_no = ? AND success = ?", batchNo, false).
		Order("row_index ASC").
		Find(&failedResults)

	if len(failedResults) == 0 {
		utils.Error(c, utils.ErrCodeBadRequest, "该批次没有失败的条目，无需重试")
		return
	}

	var items []models.BatchImportItem
	for _, r := range failedResults {
		items = append(items, models.BatchImportItem{
			OrderNo:       r.OrderNo,
			Title:         r.Title,
			SKU:           r.SKU,
			Quantity:      r.Quantity,
			Reason:        r.Reason,
			SourceType:    r.SourceType,
			BatchNo:       r.ItemBatchNo,
			OfflineLedger: r.OfflineLedger,
			Description:   r.Description,
		})
	}

	processBatchImport(c, batch.FileName+" (重试)", batch.Source+"_retry", items, username.(string), role.(string))
}

func GetBatchResults(c *gin.Context) {
	batchNo := c.Param("batch_no")

	var batch models.ImportBatch
	result := database.DB.Where("batch_no = ?", batchNo).First(&batch)
	if result.Error != nil {
		utils.Error(c, utils.ErrCodeNotFound, "资源不存在：批次不存在")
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
