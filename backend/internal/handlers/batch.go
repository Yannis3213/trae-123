package handlers

import (
	"fmt"
	"instrument-maintenance/internal/database"
	"instrument-maintenance/internal/middleware"
	"instrument-maintenance/internal/models"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

type BatchImportItem struct {
	OrderNo       string    `json:"order_no"`
	InstrumentNo  string    `json:"instrument_no"`
	Title         string    `json:"title"`
	Description   string    `json:"description"`
	Priority      string    `json:"priority"`
	DueDate       *time.Time `json:"due_date"`
	SourceRefNo   string    `json:"source_ref_no"`
}

type BatchImportRequest struct {
	FileName  string             `json:"file_name"`
	Source    string             `json:"source"`
	Items     []BatchImportItem  `json:"items"`
	BatchNo   string             `json:"batch_no"`
	Remark    string             `json:"remark"`
	Overwrite bool               `json:"overwrite"`
}

type BatchImportResultItem struct {
	RowIndex       int    `json:"row_index"`
	OrderNo        string `json:"order_no"`
	IsSuccess      bool   `json:"is_success"`
	OrderID        string `json:"order_id,omitempty"`
	ErrorMessage   string `json:"error_message,omitempty"`
	IsDuplicate    bool   `json:"is_duplicate"`
	IsConflict     bool   `json:"is_conflict"`
	IsNew          bool   `json:"is_new"`
	IsOverwrite    bool   `json:"is_overwrite"`
	IsOverdue      bool   `json:"is_overdue"`
	ConflictReason string `json:"conflict_reason,omitempty"`
	DiffSummary    string `json:"diff_summary,omitempty"`
	InstrumentNo   string `json:"instrument_no"`
	Title          string `json:"title"`
}

type BatchImportResponse struct {
	BatchImportID string                `json:"batch_import_id"`
	BatchNo       string                `json:"batch_no"`
	TotalCount    int                   `json:"total_count"`
	SuccessCount  int                   `json:"success_count"`
	FailedCount   int                   `json:"failed_count"`
	Results       []BatchImportResultItem `json:"results"`
}

func BatchImportOrders(c *fiber.Ctx) error {
	userCtx := middleware.GetCurrentUser(c)

	var req BatchImportRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Invalid request",
			"message": "Failed to parse request body",
		})
	}

	if len(req.Items) == 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Validation error",
			"message": "导入数据不能为空",
		})
	}

	batchNo := req.BatchNo
	if batchNo == "" {
		now := time.Now()
		var count int64
		database.DB.Model(&models.BatchImport{}).
			Where("DATE(created_at) = ?", now.Format("2006-01-02")).
			Count(&count)
		batchNo = fmt.Sprintf("BATCH-%s-%03d", now.Format("20060102"), count+1)
	} else {
		var existingCount int64
		database.DB.Model(&models.BatchImport{}).Where("batch_no = ?", batchNo).Count(&existingCount)
		if existingCount > 0 {
			database.CreateAuditLog("", userCtx.UserID, "batch_import_duplicate_batch",
				fmt.Sprintf("批次号重复: %s", batchNo), c.IP(), true, "duplicate_batch_no")
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{
				"error":   "Duplicate batch number",
				"message": "批次号已存在",
			})
		}
	}

	source := req.Source
	if source == "" {
		source = "import"
	}

	batchImport := &models.BatchImport{
		BatchNo:     batchNo,
		FileName:    req.FileName,
		Source:      source,
		TotalCount:  len(req.Items),
		ImportedBy:  userCtx.UserID,
		Status:      "processing",
		Remark:      req.Remark,
	}
	if err := database.DB.Create(batchImport).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": err.Error(),
		})
	}

	results := make([]BatchImportResultItem, 0, len(req.Items))
	successCount := 0
	failedCount := 0
	newCount := 0
	overwriteCount := 0
	duplicateCount := 0
	conflictCount := 0
	overdueCount := 0

	seenOrderNos := make(map[string]int)

	for idx, item := range req.Items {
		orderNo := item.OrderNo
		result := BatchImportResultItem{
			RowIndex:     idx + 1,
			OrderNo:      orderNo,
			InstrumentNo: item.InstrumentNo,
			Title:        item.Title,
		}

		isOverdue := false
		if item.DueDate != nil && item.DueDate.Before(time.Now()) {
			isOverdue = true
			overdueCount++
		}

		if item.InstrumentNo == "" || item.Title == "" {
			failedCount++
			result.IsSuccess = false
			result.IsOverdue = isOverdue
			result.ErrorMessage = "仪器编号和标题不能为空"
			result.ConflictReason = "必填字段缺失"
			results = append(results, result)
			createImportItem(batchImport.ID, idx+1, item, orderNo, false, "仪器编号和标题不能为空",
				false, false, false, false, isOverdue, "必填字段缺失", "", nil, nil)
			continue
		}

		instr, err := database.GetInstrumentByNo(item.InstrumentNo)
		if err != nil {
			failedCount++
			conflictCount++
			result.IsSuccess = false
			result.IsConflict = true
			result.IsOverdue = isOverdue
			result.ErrorMessage = fmt.Sprintf("仪器不存在: %s", item.InstrumentNo)
			result.ConflictReason = "仪器不存在"
			results = append(results, result)
			createImportItem(batchImport.ID, idx+1, item, orderNo, false, result.ErrorMessage,
				false, false, false, true, isOverdue, "仪器不存在", "", nil, nil)
			continue
		}

		if orderNo != "" {
			if prevIdx, exists := seenOrderNos[orderNo]; exists {
				failedCount++
				duplicateCount++
				conflictCount++
				result.IsSuccess = false
				result.IsDuplicate = true
				result.IsConflict = true
				result.IsOverdue = isOverdue
				result.ErrorMessage = fmt.Sprintf("批次内重复单号，与第 %d 行相同", prevIdx)
				result.ConflictReason = fmt.Sprintf("批次内与第%d行重复", prevIdx)
				results = append(results, result)
				createImportItem(batchImport.ID, idx+1, item, orderNo, false, result.ErrorMessage,
					false, false, true, true, isOverdue,
					fmt.Sprintf("批次内与第%d行重复", prevIdx), "", &instr.ID, nil)
				continue
			}
			seenOrderNos[orderNo] = idx + 1
		}

		var existingOrder *models.MaintenanceOrder
		if orderNo != "" {
			existingOrder, _ = database.GetOrderByNo(orderNo)
		}

		if existingOrder != nil {
			if !req.Overwrite {
				failedCount++
				duplicateCount++
				conflictCount++
				result.IsSuccess = false
				result.IsDuplicate = true
				result.IsConflict = true
				result.IsOverdue = isOverdue
				result.ErrorMessage = fmt.Sprintf("维护单编号已存在: %s", orderNo)
				result.ConflictReason = "编号重复(未开启覆盖)"
				results = append(results, result)
				createImportItem(batchImport.ID, idx+1, item, orderNo, false, result.ErrorMessage,
					false, false, true, true, isOverdue, "编号重复(未开启覆盖)",
					"", &instr.ID, &existingOrder.ID)
				database.CreateAuditLog(existingOrder.ID, userCtx.UserID, "batch_import_duplicate",
					fmt.Sprintf("批次 %s 导入时发现重复单号: %s", batchNo, orderNo), c.IP(), true, "duplicate_order")
				continue
			}

			if existingOrder.Status == models.StatusClosed {
				failedCount++
				conflictCount++
				result.IsSuccess = false
				result.IsConflict = true
				result.IsOverdue = isOverdue
				result.ErrorMessage = "已关闭的维护单不能覆盖"
				result.ConflictReason = "状态冲突(已关闭不可覆盖)"
				results = append(results, result)
				createImportItem(batchImport.ID, idx+1, item, orderNo, false, result.ErrorMessage,
					false, false, false, true, isOverdue, "状态冲突(已关闭不可覆盖)",
					"", &instr.ID, &existingOrder.ID)
				database.CreateAuditLog(existingOrder.ID, userCtx.UserID, "batch_import_conflict",
					fmt.Sprintf("批次 %s 导入时发现状态冲突（已关闭）: %s", batchNo, orderNo), c.IP(), true, "status_conflict")
				continue
			}

			diffParts := []string{}
			if existingOrder.Title != item.Title {
				diffParts = append(diffParts, fmt.Sprintf("标题: %q → %q", existingOrder.Title, item.Title))
			}
			if existingOrder.InstrumentID != instr.ID {
				diffParts = append(diffParts, fmt.Sprintf("仪器: %s → %s", existingOrder.InstrumentID, instr.ID))
			}
			if (existingOrder.DueDate == nil && item.DueDate != nil) ||
				(existingOrder.DueDate != nil && item.DueDate == nil) ||
				(existingOrder.DueDate != nil && item.DueDate != nil && !existingOrder.DueDate.Equal(*item.DueDate)) {
				diffParts = append(diffParts, "到期日期变更")
			}
			if existingOrder.Description != item.Description {
				diffParts = append(diffParts, "描述内容变更")
			}
			diffSummary := strings.Join(diffParts, "; ")
			if diffSummary == "" {
				diffSummary = "无实质变更"
			}

			existingOrder.Title = item.Title
			existingOrder.Description = item.Description
			existingOrder.InstrumentID = instr.ID
			existingOrder.DueDate = item.DueDate
			existingOrder.SourceRefNo = item.SourceRefNo
			existingOrder.Version++
			existingOrder.BatchImportID = &batchImport.ID

			if err := database.DB.Save(existingOrder).Error; err != nil {
				failedCount++
				result.IsSuccess = false
				result.IsOverdue = isOverdue
				result.DiffSummary = diffSummary
				result.ErrorMessage = fmt.Sprintf("更新失败: %v", err)
				results = append(results, result)
				createImportItem(batchImport.ID, idx+1, item, orderNo, false, result.ErrorMessage,
					false, false, false, false, isOverdue, "", diffSummary, &instr.ID, &existingOrder.ID)
				continue
			}

			successCount++
			overwriteCount++
			result.IsSuccess = true
			result.IsOverwrite = true
			result.IsOverdue = isOverdue
			result.OrderID = existingOrder.ID
			result.DiffSummary = diffSummary
			results = append(results, result)
			createImportItem(batchImport.ID, idx+1, item, orderNo, true, "",
				false, true, false, false, isOverdue, "", diffSummary, &instr.ID, &existingOrder.ID)

			database.CreateAuditLog(existingOrder.ID, userCtx.UserID, "batch_import_update",
				fmt.Sprintf("批次[%s]覆盖更新维护单[%s]，变更: %s", batchNo, orderNo, diffSummary), c.IP(), false, "")
			database.CreateProcessingRecord(existingOrder.ID, models.PhaseInstrumentMaintenance, "import_update",
				userCtx.UserID, existingOrder.Status, existingOrder.Status,
				fmt.Sprintf("批量导入覆盖更新，批次: %s，变更: %s", batchNo, diffSummary))
			continue
		}

		if orderNo == "" {
			orderNo = generateOrderNoFromBatch(batchNo, idx+1)
			result.OrderNo = orderNo
		}

		priority := item.Priority
		if priority == "" {
			priority = "medium"
		}

		order := &models.MaintenanceOrder{
			OrderNo:       orderNo,
			InstrumentID:  instr.ID,
			Title:         item.Title,
			Description:   item.Description,
			Status:        models.StatusPendingAssignment,
			CurrentPhase:  models.PhaseInstrumentMaintenance,
			Priority:      priority,
			DueDate:       item.DueDate,
			BatchImportID: &batchImport.ID,
			Source:        source,
			SourceRefNo:   item.SourceRefNo,
			Version:       1,
		}

		if err := database.DB.Create(order).Error; err != nil {
			failedCount++
			result.IsSuccess = false
			result.IsOverdue = isOverdue
			result.DiffSummary = "新创建失败"
			result.ErrorMessage = fmt.Sprintf("创建失败: %v", err)
			results = append(results, result)
			createImportItem(batchImport.ID, idx+1, item, orderNo, false, result.ErrorMessage,
				false, false, false, false, isOverdue, "", "新创建失败", &instr.ID, nil)
			continue
		}

		successCount++
		newCount++
		result.IsSuccess = true
		result.IsNew = true
		result.IsOverdue = isOverdue
		result.OrderID = order.ID
		result.DiffSummary = "新创建"
		results = append(results, result)
		createImportItem(batchImport.ID, idx+1, item, orderNo, true, "",
			true, false, false, false, isOverdue, "", "新创建", &instr.ID, &order.ID)

		database.CreateAuditLog(order.ID, userCtx.UserID, "batch_import_create",
			fmt.Sprintf("批次[%s]导入创建维护单[%s]，仪器[%s]", batchNo, orderNo, instr.InstrumentNo), c.IP(), false, "")
		database.CreateProcessingRecord(order.ID, models.PhaseInstrumentMaintenance, "import_create",
			userCtx.UserID, "", models.StatusPendingAssignment,
			fmt.Sprintf("批量导入创建维护单，批次: %s，仪器: %s", batchNo, instr.InstrumentNo))
	}

	batchImport.SuccessCount = successCount
	batchImport.FailedCount = failedCount
	batchImport.NewCount = newCount
	batchImport.OverwriteCount = overwriteCount
	batchImport.DuplicateCount = duplicateCount
	batchImport.ConflictCount = conflictCount
	batchImport.OverdueCount = overdueCount
	batchImport.Status = "completed"
	database.DB.Save(batchImport)

	database.CreateAuditLog("", userCtx.UserID, "batch_import_complete",
		fmt.Sprintf("批次 %s 导入完成，共 %d 条，成功 %d，失败 %d，新增 %d，覆盖 %d，重复 %d，冲突 %d，逾期 %d",
			batchNo, len(req.Items), successCount, failedCount, newCount, overwriteCount, duplicateCount, conflictCount, overdueCount),
		c.IP(), false, "")

	return c.JSON(BatchImportResponse{
		BatchImportID: batchImport.ID,
		BatchNo:       batchNo,
		TotalCount:    len(req.Items),
		SuccessCount:  successCount,
		FailedCount:   failedCount,
		Results:       results,
	})
}

func generateOrderNoFromBatch(batchNo string, rowIndex int) string {
	parts := strings.Split(batchNo, "-")
	if len(parts) >= 3 {
		datePart := parts[1]
		seqPart := parts[2]
		if len(datePart) == 8 {
			return fmt.Sprintf("MO-%s-%s-%03d", datePart, seqPart, rowIndex)
		}
	}
	return fmt.Sprintf("MO-%s-%06d-%03d", time.Now().Format("20060102"), time.Now().Unix()%1000000, rowIndex)
}

func createImportItem(batchID string, rowIdx int, item BatchImportItem, orderNo string, isSuccess bool, errMsg string,
	isNew bool, isOverwrite bool, isDuplicate bool, isConflict bool, isOverdue bool,
	conflictReason string, diffSummary string, instrumentID *string, orderID *string) {
	importItem := &models.ImportItem{
		BatchImportID:  batchID,
		RowIndex:       rowIdx,
		OrderNo:        orderNo,
		InstrumentNo:   item.InstrumentNo,
		InstrumentID:   instrumentID,
		Title:          item.Title,
		Priority:       item.Priority,
		DueDate:        item.DueDate,
		SourceRefNo:    item.SourceRefNo,
		Status:         "",
		IsSuccess:      isSuccess,
		ErrorMessage:   errMsg,
		OrderID:        orderID,
		IsNew:          isNew,
		IsOverwrite:    isOverwrite,
		IsDuplicate:    isDuplicate,
		IsConflict:     isConflict,
		IsOverdue:      isOverdue,
		ConflictReason: conflictReason,
		DiffSummary:    diffSummary,
	}
	database.DB.Create(importItem)
}

func GetBatchImportDetail(c *fiber.Ctx) error {
	id := c.Params("id")

	var batchImport models.BatchImport
	if err := database.DB.Preload("Importer").
		First(&batchImport, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error":   "Not found",
			"message": "批次不存在",
		})
	}

	var importItems []models.ImportItem
	database.DB.Where("batch_import_id = ?", id).
		Order("row_index ASC").
		Find(&importItems)

	duplicateItems := make([]models.ImportItem, 0)
	conflictItems := make([]models.ImportItem, 0)
	overdueItems := make([]models.ImportItem, 0)
	newItems := make([]models.ImportItem, 0)
	overwriteItems := make([]models.ImportItem, 0)
	failedItems := make([]models.ImportItem, 0)

	for _, it := range importItems {
		if it.IsDuplicate {
			duplicateItems = append(duplicateItems, it)
		}
		if it.IsConflict {
			conflictItems = append(conflictItems, it)
		}
		if it.IsOverdue {
			overdueItems = append(overdueItems, it)
		}
		if it.IsNew {
			newItems = append(newItems, it)
		}
		if it.IsOverwrite {
			overwriteItems = append(overwriteItems, it)
		}
		if !it.IsSuccess {
			failedItems = append(failedItems, it)
		}
	}

	return c.JSON(fiber.Map{
		"batch_import":   batchImport,
		"items":          importItems,
		"breakdown": fiber.Map{
			"new_items":        newItems,
			"overwrite_items":  overwriteItems,
			"duplicate_items":  duplicateItems,
			"conflict_items":   conflictItems,
			"overdue_items":    overdueItems,
			"failed_items":     failedItems,
		},
	})
}

type BatchProcessItem struct {
	OrderID string `json:"order_id"`
	Version int    `json:"version"`
}

type BatchProcessRequest struct {
	Action  string              `json:"action"`
	Phase   models.MaintenancePhase `json:"phase"`
	Items   []BatchProcessItem  `json:"items"`
	Remark  string              `json:"remark"`
	ReturnReason string          `json:"return_reason"`
	IsRetry bool                `json:"is_retry"`
}

type BatchProcessResultItem struct {
	OrderID      string `json:"order_id"`
	OrderNo      string `json:"order_no"`
	IsSuccess    bool   `json:"is_success"`
	ErrorMessage string `json:"error_message,omitempty"`
	IsRetryable  bool   `json:"is_retryable"`
}

type BatchProcessResponse struct {
	TotalCount   int                      `json:"total_count"`
	SuccessCount int                      `json:"success_count"`
	FailedCount  int                      `json:"failed_count"`
	Results      []BatchProcessResultItem `json:"results"`
}

func BatchProcessOrders(c *fiber.Ctx) error {
	userCtx := middleware.GetCurrentUser(c)

	var req BatchProcessRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Invalid request",
			"message": "Failed to parse request body",
		})
	}

	if len(req.Items) == 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Validation error",
			"message": "请选择要处理的维护单",
		})
	}

	if req.Action == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Validation error",
			"message": "请指定操作类型",
		})
	}

	results := make([]BatchProcessResultItem, 0, len(req.Items))
	successCount := 0
	failedCount := 0

	for _, item := range req.Items {
		result := BatchProcessResultItem{
			OrderID: item.OrderID,
		}

		var order models.MaintenanceOrder
		if err := database.DB.First(&order, "id = ? AND is_deleted = ?", item.OrderID, false).Error; err != nil {
			failedCount++
			result.IsSuccess = false
			result.ErrorMessage = "维护单不存在"
			result.IsRetryable = false
			results = append(results, result)
			database.CreateAuditLog(item.OrderID, userCtx.UserID, "batch_order_not_found",
				fmt.Sprintf("批量处理失败: 维护单不存在或已删除，操作: %s", req.Action),
				c.IP(), true, "not_found")
			continue
		}

		result.OrderNo = order.OrderNo

		if item.Version > 0 && item.Version != order.Version {
			failedCount++
			result.IsSuccess = false
			result.ErrorMessage = "版本冲突，请刷新后重试"
			result.IsRetryable = true
			results = append(results, result)
			database.CreateAuditLog(order.ID, userCtx.UserID, "batch_version_conflict",
				fmt.Sprintf("批量处理版本冲突: 期望 %d, 当前 %d", item.Version, order.Version),
				c.IP(), true, "version_conflict")
			continue
		}

		switch req.Action {
		case "submit":
			err := processSubmit(&order, req.Phase, req.Remark, userCtx.UserID, c.IP(), userCtx.Role)
			if err != nil {
				failedCount++
				result.IsSuccess = false
				result.ErrorMessage = err.Error()
				result.IsRetryable = isRetryableError(err.Error())
				results = append(results, result)
				continue
			}
			successCount++
			result.IsSuccess = true
			results = append(results, result)

		case "return":
			if req.ReturnReason == "" {
				failedCount++
				result.IsSuccess = false
				result.ErrorMessage = "退回原因不能为空"
				result.IsRetryable = true
				results = append(results, result)
				database.CreateAuditLog(order.ID, userCtx.UserID, "batch_return_missing_reason",
					"批量退回失败: 退回原因不能为空(可重试)", c.IP(), true, "missing_reason_retryable")
				continue
			}
			err := processReturn(&order, req.Phase, req.ReturnReason, userCtx.UserID, c.IP(), userCtx.Role)
			if err != nil {
				failedCount++
				result.IsSuccess = false
				result.ErrorMessage = err.Error()
				result.IsRetryable = isRetryableError(err.Error())
				results = append(results, result)
				continue
			}
			successCount++
			result.IsSuccess = true
			results = append(results, result)

		case "assign":
			if userCtx.Role != string(models.RoleAdmin) && userCtx.Role != string(models.RoleSampler) {
				failedCount++
				result.IsSuccess = false
				result.ErrorMessage = "无权派发"
				result.IsRetryable = false
				results = append(results, result)
				database.CreateAuditLog(order.ID, userCtx.UserID, "batch_assign_unauthorized",
					fmt.Sprintf("批量派发失败: 角色[%s]无权派发", userCtx.Role),
					c.IP(), true, "unauthorized_assign")
				continue
			}
			if order.Status != models.StatusPendingAssignment {
				failedCount++
				result.IsSuccess = false
				result.ErrorMessage = "只能派发待派发状态的维护单"
				result.IsRetryable = false
				results = append(results, result)
				database.CreateAuditLog(order.ID, userCtx.UserID, "batch_assign_invalid_status",
					fmt.Sprintf("批量派发失败: 状态为 %s，只能派发待派发状态", order.Status),
					c.IP(), true, "invalid_status")
				continue
			}
			order.Status = models.StatusInProgress
			order.AssigneeID = &userCtx.UserID
			order.SamplerID = &userCtx.UserID
			order.Version++
			database.DB.Save(&order)

			database.CreateProcessingRecord(order.ID, models.PhaseInstrumentMaintenance, "assign",
				userCtx.UserID, models.StatusPendingAssignment, models.StatusInProgress, req.Remark)
			database.CreateAuditLog(order.ID, userCtx.UserID, "batch_assign",
				fmt.Sprintf("批量派发，从待派发→处理中，处理人: %s，备注: %s", userCtx.UserID, req.Remark), c.IP(), false, "")

			successCount++
			result.IsSuccess = true
			results = append(results, result)

		default:
			failedCount++
			result.IsSuccess = false
			result.ErrorMessage = "不支持的操作类型"
			result.IsRetryable = false
			results = append(results, result)
			database.CreateAuditLog(order.ID, userCtx.UserID, "batch_invalid_action",
				fmt.Sprintf("批量处理失败: 不支持的操作类型 %s", req.Action),
				c.IP(), true, "invalid_action")
		}
	}

	retryLabel := ""
	if req.IsRetry {
		retryLabel = "[重试] "
	}
	actionLabel := req.Action
	if req.Action == "submit" {
		actionLabel = "提交"
	} else if req.Action == "return" {
		actionLabel = "退回"
	} else if req.Action == "assign" {
		actionLabel = "派发"
	}
	database.CreateAuditLog("", userCtx.UserID, "batch_process_complete",
		fmt.Sprintf("%s批量%s完成，共 %d 条，成功 %d，失败 %d，阶段: %s，操作人: %s，角色: %s，备注: %s",
			retryLabel, actionLabel, len(req.Items), successCount, failedCount, req.Phase, userCtx.UserID, userCtx.Role, req.Remark),
		c.IP(), false, "")

	return c.JSON(BatchProcessResponse{
		TotalCount:   len(req.Items),
		SuccessCount: successCount,
		FailedCount:  failedCount,
		Results:      results,
	})
}

func processSubmit(order *models.MaintenanceOrder, phase models.MaintenancePhase, remark string, userID string, ip string, userRole string) error {
	fromStatus := order.Status
	var toStatus models.OrderStatus
	var nextPhase models.MaintenancePhase
	var action string

	if order.Status == models.StatusClosed {
		database.CreateAuditLog(order.ID, userID, "batch_submit_invalid_status",
			fmt.Sprintf("状态错误: 已关闭的维护单不能提交 (当前状态: %s)", order.Status), ip, true, "invalid_status")
		return fmt.Errorf("已关闭的维护单不能提交")
	}

	switch phase {
	case models.PhaseInstrumentMaintenance:
		if userRole != string(models.RoleSampler) && userRole != string(models.RoleAdmin) {
			database.CreateAuditLog(order.ID, userID, "batch_submit_unauthorized",
				fmt.Sprintf("角色[%s]无权提交仪器维护阶段", userRole), ip, true, "unauthorized_submit")
			return fmt.Errorf("您无权提交仪器维护阶段")
		}

		if order.CurrentPhase != models.PhaseInstrumentMaintenance && order.Status != models.StatusReturned {
			database.CreateAuditLog(order.ID, userID, "batch_submit_invalid_phase",
				fmt.Sprintf("阶段错误: 当前阶段是 %s，不是仪器维护阶段", order.CurrentPhase), ip, true, "invalid_phase")
			return fmt.Errorf("当前阶段不是仪器维护阶段")
		}

		if order.AssigneeID != nil && *order.AssigneeID != userID && userRole != string(models.RoleAdmin) {
			database.CreateAuditLog(order.ID, userID, "batch_submit_not_assignee",
				fmt.Sprintf("处理人不一致: 当前处理人 %s，操作人 %s", *order.AssigneeID, userID), ip, true, "not_assignee")
			return fmt.Errorf("您不是当前处理人，无权提交")
		}

		var attachCount int64
		database.DB.Model(&models.Attachment{}).
			Where("order_id = ? AND phase = ?", order.ID, models.PhaseInstrumentMaintenance).
			Count(&attachCount)
		if attachCount == 0 {
			database.CreateAuditLog(order.ID, userID, "batch_submit_missing_evidence",
				fmt.Sprintf("仪器维护阶段缺少维护记录附件(可重试)，当前处理人: %s", order.AssigneeID), ip, true, "missing_evidence_retryable")
			return fmt.Errorf("缺少维护记录附件")
		}

		toStatus = models.StatusInProgress
		nextPhase = models.PhaseCalibrationVerify
		action = "submit_maintenance"

		supervisors := getUsersByRole(models.RoleInspectionSupervisor)
		var supervisorID *string
		if len(supervisors) > 0 {
			supervisorID = &supervisors[0].ID
		}

		database.DB.Model(order).Updates(map[string]interface{}{
			"sampler_id":    userID,
			"supervisor_id": supervisorID,
			"assignee_id":   supervisorID,
			"version":       order.Version + 1,
		})

	case models.PhaseCalibrationVerify:
		if userRole != string(models.RoleInspectionSupervisor) && userRole != string(models.RoleAdmin) {
			database.CreateAuditLog(order.ID, userID, "batch_submit_unauthorized",
				fmt.Sprintf("角色[%s]无权提交校准确认阶段", userRole), ip, true, "unauthorized_submit")
			return fmt.Errorf("您无权提交校准确认阶段")
		}

		if order.CurrentPhase != models.PhaseCalibrationVerify {
			database.CreateAuditLog(order.ID, userID, "batch_submit_invalid_phase",
				fmt.Sprintf("阶段错误: 当前阶段是 %s，不是校准确认阶段", order.CurrentPhase), ip, true, "invalid_phase")
			return fmt.Errorf("当前阶段不是校准确认阶段")
		}

		if order.Status != models.StatusInProgress {
			database.CreateAuditLog(order.ID, userID, "batch_submit_invalid_status",
				fmt.Sprintf("状态错误: 状态为 %s，需要处理中才能提交", order.Status), ip, true, "invalid_status")
			return fmt.Errorf("只有处理中状态的维护单才能提交校准确认")
		}

		if order.AssigneeID != nil && *order.AssigneeID != userID && userRole != string(models.RoleAdmin) {
			database.CreateAuditLog(order.ID, userID, "batch_submit_not_assignee",
				fmt.Sprintf("处理人不一致: 当前处理人 %s，操作人 %s", *order.AssigneeID, userID), ip, true, "not_assignee")
			return fmt.Errorf("您不是当前处理人，无权提交")
		}

		var attachCount int64
		database.DB.Model(&models.Attachment{}).
			Where("order_id = ? AND phase = ?", order.ID, models.PhaseCalibrationVerify).
			Count(&attachCount)
		if attachCount == 0 {
			database.CreateAuditLog(order.ID, userID, "batch_submit_missing_evidence",
				fmt.Sprintf("校准确认阶段缺少校准证书附件(可重试)，当前处理人: %s", order.AssigneeID), ip, true, "missing_evidence_retryable")
			return fmt.Errorf("缺少校准证书附件")
		}

		toStatus = models.StatusUnderReview
		nextPhase = models.PhaseDecommissionRelease
		action = "submit_calibration"

		managers := getUsersByRole(models.RoleProjectManager)
		var managerID *string
		if len(managers) > 0 {
			managerID = &managers[0].ID
		}

		database.DB.Model(order).Updates(map[string]interface{}{
			"manager_id":  managerID,
			"assignee_id": managerID,
			"version":     order.Version + 1,
		})

	case models.PhaseDecommissionRelease:
		if userRole != string(models.RoleProjectManager) && userRole != string(models.RoleAdmin) {
			database.CreateAuditLog(order.ID, userID, "batch_submit_unauthorized",
				fmt.Sprintf("角色[%s]无权提交停用解除阶段", userRole), ip, true, "unauthorized_submit")
			return fmt.Errorf("您无权提交停用解除阶段")
		}

		if order.CurrentPhase != models.PhaseDecommissionRelease {
			database.CreateAuditLog(order.ID, userID, "batch_submit_invalid_phase",
				fmt.Sprintf("阶段错误: 当前阶段是 %s，不是停用解除阶段", order.CurrentPhase), ip, true, "invalid_phase")
			return fmt.Errorf("当前阶段不是停用解除阶段")
		}

		if order.Status != models.StatusUnderReview {
			database.CreateAuditLog(order.ID, userID, "batch_submit_invalid_status",
				fmt.Sprintf("状态错误: 状态为 %s，需要复核中才能关闭", order.Status), ip, true, "invalid_status")
			return fmt.Errorf("只有复核中状态的维护单才能关闭")
		}

		if order.AssigneeID != nil && *order.AssigneeID != userID && userRole != string(models.RoleAdmin) {
			database.CreateAuditLog(order.ID, userID, "batch_submit_not_assignee",
				fmt.Sprintf("处理人不一致: 当前处理人 %s，操作人 %s", *order.AssigneeID, userID), ip, true, "not_assignee")
			return fmt.Errorf("您不是当前处理人，无权关闭")
		}

		var attachCount int64
		database.DB.Model(&models.Attachment{}).
			Where("order_id = ? AND phase = ?", order.ID, models.PhaseDecommissionRelease).
			Count(&attachCount)
		if attachCount == 0 {
			database.CreateAuditLog(order.ID, userID, "batch_submit_missing_evidence",
				fmt.Sprintf("停用解除阶段缺少最终验收证据(可重试)，当前处理人: %s", order.AssigneeID), ip, true, "missing_evidence_retryable")
			return fmt.Errorf("缺少最终验收证据")
		}

		toStatus = models.StatusClosed
		nextPhase = models.PhaseDecommissionRelease
		action = "close_order"
		now := time.Now()

		database.DB.Model(order).Updates(map[string]interface{}{
			"status":        toStatus,
			"current_phase": nextPhase,
			"completed_at":  now,
			"version":       order.Version + 1,
		})
		database.CreateProcessingRecord(order.ID, phase, action, userID, fromStatus, toStatus, remark)
		database.CreateAuditLog(order.ID, userID, "batch_"+action,
			fmt.Sprintf("批量提交关闭维护单，阶段: %s，备注: %s", phase, remark), ip, false, "")
		return nil

	default:
		database.CreateAuditLog(order.ID, userID, "batch_submit_invalid_phase",
			fmt.Sprintf("无效的阶段: %s", phase), ip, true, "invalid_phase")
		return fmt.Errorf("无效的阶段")
	}

	database.DB.Model(order).Updates(map[string]interface{}{
		"status":        toStatus,
		"current_phase": nextPhase,
	})

	database.CreateProcessingRecord(order.ID, phase, action, userID, fromStatus, toStatus, remark)
	database.CreateAuditLog(order.ID, userID, "batch_"+action,
		fmt.Sprintf("批量提交阶段 %s → %s，备注: %s", phase, nextPhase, remark), ip, false, "")

	return nil
}

func processReturn(order *models.MaintenanceOrder, phase models.MaintenancePhase, returnReason string, userID string, ip string, userRole string) error {
	if order.Status == models.StatusClosed {
		database.CreateAuditLog(order.ID, userID, "batch_return_invalid_status",
			fmt.Sprintf("状态错误: 已关闭的维护单不能退回"), ip, true, "invalid_status")
		return fmt.Errorf("已关闭的维护单不能退回")
	}
	if order.Status == models.StatusReturned {
		database.CreateAuditLog(order.ID, userID, "batch_return_invalid_status",
			fmt.Sprintf("状态错误: 维护单已处于退回状态"), ip, true, "invalid_status")
		return fmt.Errorf("维护单已处于退回状态")
	}

	if order.AssigneeID != nil && *order.AssigneeID != userID && userRole != string(models.RoleAdmin) {
		database.CreateAuditLog(order.ID, userID, "batch_return_not_assignee",
			fmt.Sprintf("处理人不一致: 当前处理人 %s，操作人 %s", *order.AssigneeID, userID), ip, true, "not_assignee")
		return fmt.Errorf("您不是当前处理人，无权退回")
	}

	canReturn := false
	if userRole == string(models.RoleAdmin) {
		canReturn = true
	} else if userRole == string(models.RoleInspectionSupervisor) &&
		order.CurrentPhase == models.PhaseCalibrationVerify &&
		order.Status == models.StatusInProgress {
		canReturn = true
	} else if userRole == string(models.RoleProjectManager) &&
		order.CurrentPhase == models.PhaseDecommissionRelease &&
		order.Status == models.StatusUnderReview {
		canReturn = true
	}

	if !canReturn {
		database.CreateAuditLog(order.ID, userID, "batch_return_unauthorized",
			fmt.Sprintf("角色[%s]无权退回维护单，当前阶段: %s，状态: %s", userRole, order.CurrentPhase, order.Status), ip, true, "unauthorized_return")
		return fmt.Errorf("您无权退回此维护单")
	}

	fromStatus := order.Status
	returnedFrom := order.CurrentPhase
	var returnToPhase models.MaintenancePhase

	returnToPhase = models.PhaseInstrumentMaintenance

	var assigneeID *string
	if order.SamplerID != nil {
		assigneeID = order.SamplerID
	}

	database.DB.Model(order).Updates(map[string]interface{}{
		"status":        models.StatusReturned,
		"current_phase": returnToPhase,
		"assignee_id":   assigneeID,
		"return_reason": returnReason,
		"returned_from": returnedFrom,
		"version":       order.Version + 1,
	})

	database.CreateProcessingRecord(order.ID, returnedFrom, "return", userID,
		fromStatus, models.StatusReturned, returnReason)
	database.CreateAuditLog(order.ID, userID, "batch_return_order",
		fmt.Sprintf("批量退回，从 %s(%s) 退回到 %s(%s)，原因: %s，退回给处理人: %v",
			returnedFrom, fromStatus, returnToPhase, models.StatusReturned, returnReason, assigneeID), ip, false, "")

	return nil
}

func isRetryableError(errMsg string) bool {
	retryableErrors := []string{
		"版本冲突",
		"缺少",
		"退回原因不能为空",
		"您不是当前处理人",
	}
	nonRetryableErrors := []string{
		"无权",
		"不存在",
		"已关闭",
		"不支持",
	}
	for _, e := range nonRetryableErrors {
		if strings.Contains(errMsg, e) {
			return false
		}
	}
	for _, e := range retryableErrors {
		if strings.Contains(errMsg, e) {
			return true
		}
	}
	return false
}
