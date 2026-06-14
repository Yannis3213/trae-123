package handlers

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/labstack/echo/v4"
	"hr-transfer-system/internal/database"
	"hr-transfer-system/internal/models"
)

func BatchImport(c echo.Context) error {
	db := database.GetDB()
	role := getCurrentRole(c)
	userID := getCurrentUserID(c)
	userName := getCurrentUserName(c)

	var req models.BatchImportRequest
	if err := c.Bind(&req); err != nil {
		return errorResponse(c, http.StatusBadRequest, "请求参数错误: "+err.Error())
	}

	if len(req.Items) == 0 {
		return errorResponse(c, http.StatusBadRequest, "导入数据不能为空")
	}
	if req.Source == "" {
		return errorResponse(c, http.StatusBadRequest, "数据来源为必填项")
	}

	now := time.Now()
	batchNo := req.BatchNo
	if batchNo == "" {
		batchNo = fmt.Sprintf("BATCH-%s-%04d", now.Format("20060102"), time.Now().Unix()%10000)
	}
	batchID := newUUID()

	tx, err := db.Begin()
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "开启事务失败: "+err.Error())
	}
	defer tx.Rollback()

	ledgerDiffs := []map[string]interface{}{}
	var existingLedger string
	var duplicateBatchBlocked bool

	if req.LedgerBatchNo != "" {
		err = tx.QueryRow("SELECT ledger_batch_no FROM transfers WHERE ledger_batch_no = ? LIMIT 1",
			req.LedgerBatchNo).Scan(&existingLedger)
		if err == nil {
			duplicateBatchBlocked = true
			ledgerDiffs = append(ledgerDiffs, map[string]interface{}{
				"type":         "duplicate_ledger",
				"severity":     "error",
				"message":      "离线台账批次号已存在，已拦截全部条目，防止重复回填",
				"batchNo":      req.LedgerBatchNo,
				"conflictType": "duplicate_batch",
			})
		}
	}

	insertBatchSQL := `INSERT INTO batch_imports (
		id, batch_no, source, source_file_name, total_count,
		success_count, fail_count, imported_by, imported_at, status
	) VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, 'processing')`

	_, err = tx.Exec(insertBatchSQL, batchID, batchNo, req.Source,
		req.SourceFileName, len(req.Items), userName, now.Format(time.RFC3339))
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "创建批次失败: "+err.Error())
	}

	successCount := 0
	failCount := 0
	batchItems := []models.BatchItem{}

	for idx, item := range req.Items {
		rowData, _ := json.Marshal(item)
		itemID := newUUID()

		employeeID, _ := item["employeeId"].(string)
		employeeName, _ := item["employeeName"].(string)
		department, _ := item["department"].(string)
		transferType, _ := item["transferType"].(string)
		effectiveDate, _ := item["effectiveDate"].(string)

		var errorReason string
		var successReason string
		itemStatus := "pending"

		if duplicateBatchBlocked {
			errorReason = "台账批次冲突：离线台账批次号[" + req.LedgerBatchNo + "]已存在，已拦截"
			itemStatus = "failed"
			failCount++
		} else if employeeID == "" || employeeName == "" || department == "" ||
			transferType == "" || effectiveDate == "" {
			errorReason = "必填字段缺失：员工ID、姓名、部门、异动类型、生效日期"
			itemStatus = "failed"
			failCount++
		} else {
			var existingTransfer string
			var existingEmployeeName, existingStatus string
			err = tx.QueryRow(`SELECT t.id, t.employee_name, t.status FROM transfers t
				WHERE t.employee_id = ? AND t.status != 'synced'
				AND t.transfer_type = ? AND t.effective_date = ? LIMIT 1`,
				employeeID, transferType, effectiveDate).Scan(&existingTransfer, &existingEmployeeName, &existingStatus)
			if err == nil {
				errorReason = "线上线下冲突：员工[" + employeeName + "/" + employeeID + "]存在同类型[" + transferType + "]同生效日期[" + effectiveDate + "]的未完成异动(状态:" + getStatusDisplayName(existingStatus) + ")"
				itemStatus = "failed"
				failCount++
				ledgerDiffs = append(ledgerDiffs, map[string]interface{}{
					"type":             "online_offline_conflict",
					"severity":         "error",
					"rowIndex":         idx,
					"employeeId":       employeeID,
					"employeeName":     employeeName,
					"transferType":     transferType,
					"effectiveDate":    effectiveDate,
					"message":          errorReason,
					"existingId":       existingTransfer,
					"existingStatus":   existingStatus,
					"existingStatusText": getStatusDisplayName(existingStatus),
					"conflictType":     "online_offline",
				})
			}
		}

		var transferID string
		if itemStatus == "pending" {
			transferID = newUUID()

			oldPosition, _ := item["oldPosition"].(string)
			newPosition, _ := item["newPosition"].(string)
			oldSalary, _ := item["oldSalary"].(float64)
			newSalary, _ := item["newSalary"].(float64)
			deadline, _ := item["deadline"].(string)
			priority, _ := item["priority"].(string)
			if priority == "" {
				priority = models.PriorityNormal
			}
			sourceBatchNo, _ := item["sourceBatchNo"].(string)

			isOverdue := 0
			isMissing := 0
			exceptionTags := ""

			if deadline != "" {
				deadlineTime, _ := time.Parse("2006-01-02", deadline)
				if now.After(deadlineTime) {
					isOverdue = 1
					exceptionTags = "已逾期"
				}
			}

			insertTransferSQL := `INSERT INTO transfers (
				id, batch_id, employee_id, employee_name, department, transfer_type,
				old_position, new_position, old_salary, new_salary, effective_date,
				deadline, status, priority, responsible_person, current_handler,
				version, created_at, updated_at, source, source_batch_no, ledger_batch_no,
				is_overdue, is_missing_materials, exception_tags
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`

			_, err = tx.Exec(insertTransferSQL, transferID, batchID, employeeID, employeeName,
				department, transferType, oldPosition, newPosition, oldSalary, newSalary,
				effectiveDate, deadline, models.StatusPending, priority, userName, models.RolePersonnel,
				1, now.Format(time.RFC3339), now.Format(time.RFC3339), req.Source, sourceBatchNo,
				req.LedgerBatchNo, isOverdue, isMissing, exceptionTags)
			if err != nil {
				errorReason = "创建异动申请失败: " + err.Error()
				itemStatus = "failed"
				failCount++
			} else {
				recordSQL := `INSERT INTO processing_records (
					id, transfer_id, action, from_status, to_status, handler_id, handler_name,
					handler_role, result, remark, created_at, version
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
				_, err = tx.Exec(recordSQL, newUUID(), transferID, "import", "", models.StatusPending,
					userID, userName, role, "批量导入成功", "通过批量导入创建",
					now.Format(time.RFC3339), 1)
				if err == nil {
					itemStatus = "success"
					successReason = fmt.Sprintf("成功创建异动申请，ID: %s", transferID)
					successCount++
				} else {
					errorReason = "创建处理记录失败: " + err.Error()
					itemStatus = "failed"
					failCount++
				}
			}
		}

		insertItemSQL := `INSERT INTO batch_items (
			id, batch_id, transfer_id, row_index, row_data, status,
			error_reason, success_reason, retry_count
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`

		_, err = tx.Exec(insertItemSQL, itemID, batchID, transferID, idx,
			string(rowData), itemStatus, errorReason, successReason)
		if err != nil {
			return errorResponse(c, http.StatusInternalServerError, "创建批次条目失败: "+err.Error())
		}

		batchItems = append(batchItems, models.BatchItem{
			ID:            itemID,
			BatchID:       batchID,
			TransferID:    transferID,
			RowIndex:      idx,
			RowData:       string(rowData),
			Status:        itemStatus,
			ErrorReason:   errorReason,
			SuccessReason: successReason,
			RetryCount:    0,
		})
	}

	ledgerDiffJSON, _ := json.Marshal(ledgerDiffs)
	updateBatchSQL := `UPDATE batch_imports SET success_count = ?, fail_count = ?,
		ledger_diff = ?, status = 'completed' WHERE id = ?`
	_, err = tx.Exec(updateBatchSQL, successCount, failCount, string(ledgerDiffJSON), batchID)
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "更新批次统计失败: "+err.Error())
	}

	if err := tx.Commit(); err != nil {
		return errorResponse(c, http.StatusInternalServerError, "提交事务失败: "+err.Error())
	}

	return successResponse(c, map[string]interface{}{
		"batchId":       batchID,
		"batchNo":       batchNo,
		"source":        req.Source,
		"totalCount":    len(req.Items),
		"successCount":  successCount,
		"failCount":     failCount,
		"ledgerDiffs":   ledgerDiffs,
		"items":         batchItems,
		"importedAt":    now,
	})
}

func BatchProcess(c echo.Context) error {
	db := database.GetDB()
	role := getCurrentRole(c)
	userID := getCurrentUserID(c)
	userName := getCurrentUserName(c)

	var req models.BatchProcessRequest
	if err := c.Bind(&req); err != nil {
		return errorResponse(c, http.StatusBadRequest, "请求参数错误: "+err.Error())
	}

	if len(req.TransferIDs) == 0 {
		return errorResponse(c, http.StatusBadRequest, "请选择要处理的异动申请")
	}

	now := time.Now()
	results := make([]map[string]interface{}, 0, len(req.TransferIDs))
	successCount := 0
	failCount := 0

	for _, transferID := range req.TransferIDs {
		result := map[string]interface{}{
			"transferId": transferID,
			"success":    false,
		}

		var currentVersion int
		var currentStatus string
		var currentHandler string
		var hasAttachments bool
		var budgetCheckDone string

		err := db.QueryRow(`SELECT t.version, t.status, t.current_handler, t.budget_check_result,
			CASE WHEN EXISTS (SELECT 1 FROM attachments a WHERE a.transfer_id = t.id) THEN 1 ELSE 0 END
			FROM transfers t WHERE t.id = ?`, transferID).Scan(&currentVersion, &currentStatus, &currentHandler, &budgetCheckDone, &hasAttachments)
		if err == sql.ErrNoRows {
			result["errorReason"] = "异动申请不存在"
			failCount++
			results = append(results, result)
			continue
		}
		if err != nil {
			result["errorReason"] = "查询数据失败: " + err.Error()
			failCount++
			results = append(results, result)
			continue
		}

		if !canProcess(role, currentStatus) {
			result["errorReason"] = fmt.Sprintf("当前角色[%s]无权处理状态为[%s]的申请",
				getRoleHandler(role), getStatusDisplayName(currentStatus))
			result["currentStatus"] = currentStatus
			failCount++
			results = append(results, result)
			continue
		}

		if currentHandler != "" && currentHandler != role {
			result["errorReason"] = fmt.Sprintf("当前处理人为[%s]，您[%s]无权办理",
				getRoleHandler(currentHandler), getRoleHandler(role))
			failCount++
			results = append(results, result)
			continue
		}

		if isBudgetCheckStep(role, currentStatus) {
			if !hasAttachments {
				result["errorReason"] = "缺少必填证据：薪酬调整审批单、预算校验表"
				failCount++
				results = append(results, result)
				continue
			}
			if req.BudgetCheckResult == "" {
				result["errorReason"] = "预算校验结果为必填项"
				failCount++
				results = append(results, result)
				continue
			}
			if req.SalaryAdjustmentRemark == "" {
				result["errorReason"] = "薪酬调整说明为必填项"
				failCount++
				results = append(results, result)
				continue
			}
		}

		if isFinalSyncStep(role, currentStatus) {
			if budgetCheckDone == "" {
				result["errorReason"] = "薪酬主管尚未完成预算校验，无法最终同步"
				failCount++
				results = append(results, result)
				continue
			}
		}

		nextStatus := getNextStatus(role, currentStatus)
		nextHandler := getNextHandler(role, currentStatus)
		newVersion := currentVersion + 1

		tx, err := db.Begin()
		if err != nil {
			result["errorReason"] = "开启事务失败: " + err.Error()
			failCount++
			results = append(results, result)
			continue
		}

		updateSQL := `UPDATE transfers SET
			status = ?, current_handler = ?, budget_check_result = ?,
			salary_adjustment_remark = ?, confirmation_remark = ?,
			updated_at = ?, version = ?, return_reason = ''
			WHERE id = ? AND version = ?`

		updateResult, err := tx.Exec(updateSQL, nextStatus, nextHandler, req.BudgetCheckResult,
			req.SalaryAdjustmentRemark, req.ConfirmationRemark,
			now.Format(time.RFC3339), newVersion, transferID, currentVersion)
		if err != nil {
			tx.Rollback()
			result["errorReason"] = "更新状态失败: " + err.Error()
			failCount++
			results = append(results, result)
			continue
		}

		rowsAffected, _ := updateResult.RowsAffected()
		if rowsAffected == 0 {
			tx.Rollback()
			result["errorReason"] = "版本冲突，请刷新后重试"
			failCount++
			results = append(results, result)
			continue
		}

		recordSQL := `INSERT INTO processing_records (
			id, transfer_id, action, from_status, to_status, handler_id, handler_name,
			handler_role, result, remark, created_at, version
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`

		resultRemark := req.Result
		if resultRemark == "" {
			if isBudgetCheckStep(role, currentStatus) {
				resultRemark = "预算校验通过"
			} else if nextStatus == models.StatusSynced {
				resultRemark = "最终确认同步"
			} else {
				resultRemark = "批量处理通过"
			}
		}
		remark := req.Remark
		if req.BudgetCheckResult != "" {
			if remark != "" {
				remark += " | 预算校验: " + req.BudgetCheckResult
			} else {
				remark = "预算校验: " + req.BudgetCheckResult
			}
		}
		if req.SalaryAdjustmentRemark != "" {
			if remark != "" {
				remark += " | 薪酬调整: " + req.SalaryAdjustmentRemark
			} else {
				remark = "薪酬调整: " + req.SalaryAdjustmentRemark
			}
		}

		action := "batch_process"
		if isBudgetCheckStep(role, currentStatus) {
			action = "batch_budget_check"
		} else if nextStatus == models.StatusSynced {
			action = "batch_sync"
		}

		_, err = tx.Exec(recordSQL, newUUID(), transferID, action,
			currentStatus, nextStatus, userID, userName, role, resultRemark, remark,
			now.Format(time.RFC3339), newVersion)
		if err != nil {
			tx.Rollback()
			result["errorReason"] = "创建处理记录失败: " + err.Error()
			failCount++
			results = append(results, result)
			continue
		}

		if nextStatus == models.StatusApproved && role == models.RolePersonnel {
			auditSQL := `INSERT INTO audit_notes (id, transfer_id, note_type, content, created_by, created_at)
				VALUES (?, ?, ?, ?, ?, ?)`
			noteContent := "批量审核通过，已提交薪酬主管进行预算校验和薪酬调整确认"
			_, err = tx.Exec(auditSQL, newUUID(), transferID, "批量审核备注", noteContent, userName, now.Format(time.RFC3339))
			if err != nil {
				tx.Rollback()
				result["errorReason"] = "创建审计备注失败: " + err.Error()
				failCount++
				results = append(results, result)
				continue
			}
		}

		if isBudgetCheckStep(role, currentStatus) {
			auditSQL := `INSERT INTO audit_notes (id, transfer_id, note_type, content, created_by, created_at)
				VALUES (?, ?, ?, ?, ?, ?)`
			noteContent := "批量预算校验通过：" + req.BudgetCheckResult + "；薪酬调整：" + req.SalaryAdjustmentRemark + "，已提交HRBP负责人最终确认同步"
			_, err = tx.Exec(auditSQL, newUUID(), transferID, "批量预算校验备注", noteContent, userName, now.Format(time.RFC3339))
			if err != nil {
				tx.Rollback()
				result["errorReason"] = "创建审计备注失败: " + err.Error()
				failCount++
				results = append(results, result)
				continue
			}
		}

		if nextStatus == models.StatusSynced {
			auditSQL := `INSERT INTO audit_notes (id, transfer_id, note_type, content, created_by, created_at)
				VALUES (?, ?, ?, ?, ?, ?)`
			noteContent := getRoleHandler(role) + "批量最终确认通过，异动已同步生效"
			_, err = tx.Exec(auditSQL, newUUID(), transferID, "批量同步备注", noteContent, userName, now.Format(time.RFC3339))
			if err != nil {
				tx.Rollback()
				result["errorReason"] = "创建审计备注失败: " + err.Error()
				failCount++
				results = append(results, result)
				continue
			}
		}

		if err := tx.Commit(); err != nil {
			result["errorReason"] = "提交事务失败: " + err.Error()
			failCount++
			results = append(results, result)
			continue
		}

		result["success"] = true
		result["successReason"] = fmt.Sprintf("成功流转为[%s]", getStatusDisplayName(nextStatus))
		result["status"] = nextStatus
		result["statusText"] = getStatusDisplayName(nextStatus)
		result["version"] = newVersion
		result["nextHandler"] = nextHandler
		result["nextHandlerName"] = getRoleHandler(nextHandler)
		successCount++
		results = append(results, result)
	}

	return successResponse(c, map[string]interface{}{
		"totalCount":   len(req.TransferIDs),
		"successCount": successCount,
		"failCount":    failCount,
		"results":      results,
		"processedAt":  now,
	})
}

func ListBatches(c echo.Context) error {
	db := database.GetDB()

	query := `SELECT id, batch_no, source, source_file_name, total_count,
		success_count, fail_count, imported_by, imported_at, status
		FROM batch_imports ORDER BY imported_at DESC`

	rows, err := db.Query(query)
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "查询批次列表失败: "+err.Error())
	}
	defer rows.Close()

	type BatchSummary struct {
		ID            string `json:"id"`
		BatchNo       string `json:"batchNo"`
		Source        string `json:"source"`
		SourceFileName string `json:"sourceFileName,omitempty"`
		TotalCount    int    `json:"totalCount"`
		SuccessCount  int    `json:"successCount"`
		FailCount     int    `json:"failCount"`
		ImportedBy    string `json:"importedBy,omitempty"`
		ImportedAt    string `json:"importedAt"`
		Status        string `json:"status"`
	}

	batches := []BatchSummary{}
	for rows.Next() {
		var b BatchSummary
		var importedAt string
		var sourceFileName, importedBy sql.NullString

		err := rows.Scan(&b.ID, &b.BatchNo, &b.Source, &sourceFileName,
			&b.TotalCount, &b.SuccessCount, &b.FailCount,
			&importedBy, &importedAt, &b.Status)
		if err != nil {
			continue
		}
		b.SourceFileName = sourceFileName.String
		b.ImportedBy = importedBy.String
		b.ImportedAt = importedAt
		batches = append(batches, b)
	}

	return successResponse(c, batches)
}

func GetBatchResults(c echo.Context) error {
	db := database.GetDB()
	batchID := c.Param("batchId")

	var batch models.BatchImport
	var importedAt string
	var ledgerDiff sql.NullString

	err := db.QueryRow(`SELECT id, batch_no, source, source_file_name, total_count,
		success_count, fail_count, imported_by, imported_at, ledger_diff, status
		FROM batch_imports WHERE id = ?`, batchID).Scan(
		&batch.ID, &batch.BatchNo, &batch.Source, &batch.SourceFileName,
		&batch.TotalCount, &batch.SuccessCount, &batch.FailCount,
		&batch.ImportedBy, &importedAt, &ledgerDiff, &batch.Status)
	if err == sql.ErrNoRows {
		return errorResponse(c, http.StatusNotFound, "批次不存在")
	}
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "查询批次失败: "+err.Error())
	}

	batch.ImportedAt, _ = time.Parse(time.RFC3339, importedAt)
	if ledgerDiff.Valid {
		batch.LedgerDiff = ledgerDiff.String
	}

	itemsQuery := `SELECT id, batch_id, transfer_id, row_index, row_data, status,
		error_reason, success_reason, retry_count FROM batch_items
		WHERE batch_id = ? ORDER BY row_index`

	rows, err := db.Query(itemsQuery, batchID)
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "查询批次条目失败: "+err.Error())
	}
	defer rows.Close()

	items := []models.BatchItem{}
	for rows.Next() {
		var item models.BatchItem
		var rowData, errorReason, successReason sql.NullString

		err := rows.Scan(&item.ID, &item.BatchID, &item.TransferID, &item.RowIndex,
			&rowData, &item.Status, &errorReason, &successReason, &item.RetryCount)
		if err != nil {
			continue
		}
		item.RowData = rowData.String
		item.ErrorReason = errorReason.String
		item.SuccessReason = successReason.String
		items = append(items, item)
	}

	batch.Items = items
	return successResponse(c, batch)
}

func BatchRetry(c echo.Context) error {
	db := database.GetDB()
	role := getCurrentRole(c)
	userID := getCurrentUserID(c)
	userName := getCurrentUserName(c)

	var req models.BatchRetryRequest
	if err := c.Bind(&req); err != nil {
		return errorResponse(c, http.StatusBadRequest, "请求参数错误: "+err.Error())
	}

	if req.BatchID == "" {
		return errorResponse(c, http.StatusBadRequest, "批次ID为必填项")
	}

	var existingBatch string
	err := db.QueryRow("SELECT id FROM batch_imports WHERE id = ?", req.BatchID).Scan(&existingBatch)
	if err == sql.ErrNoRows {
		return errorResponse(c, http.StatusNotFound, "批次不存在")
	}

	now := time.Now()
	results := make([]map[string]interface{}, 0)
	successCount := 0
	failCount := 0

	var itemIDs []string
	if len(req.ItemIDs) > 0 {
		itemIDs = req.ItemIDs
	} else {
		rows, err := db.Query(`SELECT id FROM batch_items WHERE batch_id = ? AND status = 'failed'`, req.BatchID)
		if err != nil {
			return errorResponse(c, http.StatusInternalServerError, "查询失败条目失败: "+err.Error())
		}
		defer rows.Close()
		for rows.Next() {
			var id string
			if rows.Scan(&id) == nil {
				itemIDs = append(itemIDs, id)
			}
		}
	}

	if len(itemIDs) == 0 {
		return errorResponse(c, http.StatusBadRequest, "没有需要重试的失败条目")
	}

	for _, itemID := range itemIDs {
		result := map[string]interface{}{
			"itemId": itemID,
			"success": false,
		}

		var rowDataStr string
		var retryCount int
		err := db.QueryRow(`SELECT row_data, retry_count FROM batch_items WHERE id = ? AND status = 'failed'`,
			itemID).Scan(&rowDataStr, &retryCount)
		if err == sql.ErrNoRows {
			result["errorReason"] = "条目不存在或不是失败状态"
			failCount++
			results = append(results, result)
			continue
		}
		if err != nil {
			result["errorReason"] = "查询条目失败: " + err.Error()
			failCount++
			results = append(results, result)
			continue
		}

		var item map[string]interface{}
		if err := json.Unmarshal([]byte(rowDataStr), &item); err != nil {
			result["errorReason"] = "解析行数据失败: " + err.Error()
			failCount++
			results = append(results, result)
			continue
		}

		employeeID, _ := item["employeeId"].(string)
		employeeName, _ := item["employeeName"].(string)
		department, _ := item["department"].(string)
		transferType, _ := item["transferType"].(string)
		effectiveDate, _ := item["effectiveDate"].(string)

		if employeeID == "" || employeeName == "" || department == "" ||
			transferType == "" || effectiveDate == "" {
			result["errorReason"] = "必填字段仍然缺失：员工ID、姓名、部门、异动类型、生效日期"
			failCount++
			results = append(results, result)
			continue
		}

		var existingTransfer string
		err = db.QueryRow(`SELECT id FROM transfers WHERE employee_id = ? AND status != 'synced'
			AND transfer_type = ? AND effective_date = ? LIMIT 1`,
			employeeID, transferType, effectiveDate).Scan(&existingTransfer)
		if err == nil {
			result["errorReason"] = "线上线下冲突仍然存在：该员工存在相同类型和生效日期的未完成异动"
			failCount++
			results = append(results, result)
			continue
		}

		tx, err := db.Begin()
		if err != nil {
			result["errorReason"] = "开启事务失败: " + err.Error()
			failCount++
			results = append(results, result)
			continue
		}

		transferID := newUUID()
		oldPosition, _ := item["oldPosition"].(string)
		newPosition, _ := item["newPosition"].(string)
		oldSalary, _ := item["oldSalary"].(float64)
		newSalary, _ := item["newSalary"].(float64)
		deadline, _ := item["deadline"].(string)
		priority, _ := item["priority"].(string)
		if priority == "" {
			priority = models.PriorityNormal
		}

		insertTransferSQL := `INSERT INTO transfers (
			id, batch_id, employee_id, employee_name, department, transfer_type,
			old_position, new_position, old_salary, new_salary, effective_date,
			deadline, status, priority, responsible_person, current_handler,
			version, created_at, updated_at, source
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`

		_, err = tx.Exec(insertTransferSQL, transferID, req.BatchID, employeeID, employeeName,
			department, transferType, oldPosition, newPosition, oldSalary, newSalary,
			effectiveDate, deadline, models.StatusPending, priority, userName, models.RolePersonnel,
			1, now.Format(time.RFC3339), now.Format(time.RFC3339), "batch_retry")
		if err != nil {
			tx.Rollback()
			result["errorReason"] = "创建异动申请失败: " + err.Error()
			failCount++
			results = append(results, result)
			continue
		}

		recordSQL := `INSERT INTO processing_records (
			id, transfer_id, action, from_status, to_status, handler_id, handler_name,
			handler_role, result, remark, created_at, version
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		_, err = tx.Exec(recordSQL, newUUID(), transferID, "retry", "", models.StatusPending,
			userID, userName, role, "重试成功", "批量失败重试后创建",
			now.Format(time.RFC3339), 1)

		retryCount++
		_, err = tx.Exec(`UPDATE batch_items SET status = 'success', transfer_id = ?,
			error_reason = '', success_reason = ?, retry_count = ? WHERE id = ?`,
			transferID, "重试成功，创建异动申请ID: "+transferID, retryCount, itemID)
		if err != nil {
			tx.Rollback()
			result["errorReason"] = "更新批次条目失败: " + err.Error()
			failCount++
			results = append(results, result)
			continue
		}

		if err := tx.Commit(); err != nil {
			result["errorReason"] = "提交事务失败: " + err.Error()
			failCount++
			results = append(results, result)
			continue
		}

		result["success"] = true
		result["transferId"] = transferID
		result["successReason"] = fmt.Sprintf("重试成功，创建异动申请ID: %s", transferID)
		result["retryCount"] = retryCount
		successCount++
		results = append(results, result)
	}

	if successCount > 0 || failCount > 0 {
		var currentSuccessCount, currentFailCount int
		db.QueryRow("SELECT success_count, fail_count FROM batch_imports WHERE id = ?",
			req.BatchID).Scan(&currentSuccessCount, &currentFailCount)

		newSuccessCount := currentSuccessCount + successCount
		newFailCount := currentFailCount - successCount + failCount
		if newFailCount < 0 {
			newFailCount = 0
		}

		batchAuditContent := fmt.Sprintf("批次重试结果：成功 %d 条，失败 %d 条，操作人: %s",
			successCount, failCount, userName)
		_, _ = db.Exec(`INSERT INTO audit_notes (id, transfer_id, note_type, content, created_by, created_at)
			VALUES (?, ?, '批量重试备注', ?, ?, ?)`,
			newUUID(), req.BatchID, batchAuditContent, userName, now.Format(time.RFC3339))

		_, _ = db.Exec("UPDATE batch_imports SET success_count = ?, fail_count = ? WHERE id = ?",
			newSuccessCount, newFailCount, req.BatchID)
	}

	return successResponse(c, map[string]interface{}{
		"batchId":      req.BatchID,
		"totalCount":   len(itemIDs),
		"successCount": successCount,
		"failCount":    failCount,
		"results":      results,
		"retriedAt":    now,
	})
}

func GetBatchAudit(c echo.Context) error {
	db := database.GetDB()
	batchID := c.Param("batchId")

	var batchNo string
	err := db.QueryRow("SELECT batch_no FROM batch_imports WHERE id = ?", batchID).Scan(&batchNo)
	if err == sql.ErrNoRows {
		return errorResponse(c, http.StatusNotFound, "批次不存在")
	}
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "查询批次失败: "+err.Error())
	}

	transferIDs := []string{}
	rows, err := db.Query("SELECT transfer_id FROM batch_items WHERE batch_id = ? AND transfer_id IS NOT NULL", batchID)
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "查询转移ID失败: "+err.Error())
	}
	defer rows.Close()
	for rows.Next() {
		var tid sql.NullString
		if rows.Scan(&tid) == nil && tid.Valid {
			transferIDs = append(transferIDs, tid.String)
		}
	}

	allRecords := []models.ProcessingRecord{}
	allNotes := []models.AuditNote{}
	allExceptions := []models.ExceptionReason{}

	for _, tid := range transferIDs {
		allRecords = append(allRecords, getProcessingRecords(db, tid)...)
		allNotes = append(allNotes, getAuditNotes(db, tid)...)
		allExceptions = append(allExceptions, getExceptionReasons(db, tid)...)
	}

	batchLevelNotes := getAuditNotes(db, batchID)
	allNotes = append(allNotes, batchLevelNotes...)

	return successResponse(c, map[string]interface{}{
		"batchId":           batchID,
		"batchNo":           batchNo,
		"processingRecords": allRecords,
		"auditNotes":        allNotes,
		"exceptionReasons":  allExceptions,
	})
}

func CheckLedger(c echo.Context) error {
	db := database.GetDB()

	var req models.LedgerCheckRequest
	if err := c.Bind(&req); err != nil {
		return errorResponse(c, http.StatusBadRequest, "请求参数错误: "+err.Error())
	}

	now := time.Now()
	diffs := []map[string]interface{}{}
	warnings := []map[string]interface{}{}
	conflicts := []map[string]interface{}{}
	isDuplicateBatch := false

	if req.LedgerBatchNo != "" {
		var existingLedger string
		err := db.QueryRow("SELECT ledger_batch_no FROM transfers WHERE ledger_batch_no = ? LIMIT 1",
			req.LedgerBatchNo).Scan(&existingLedger)
		if err == nil {
			isDuplicateBatch = true
			conflicts = append(conflicts, map[string]interface{}{
				"type":    "duplicate_ledger_batch",
				"severity": "error",
				"message": "离线台账批次号已存在，禁止重复回填",
				"batchNo": req.LedgerBatchNo,
				"conflictType": "duplicate_batch",
			})
		}
	}

	if req.Source == "" {
		warnings = append(warnings, map[string]interface{}{
			"type":    "missing_source",
			"severity": "warning",
			"message": "未指定数据来源，可能影响追溯",
		})
	}

	for idx, employeeID := range req.EmployeeIDs {
		if employeeID == "" {
			continue
		}

		var existingID, existingStatus, existingEmployeeName string
		err := db.QueryRow(`SELECT id, status, employee_name
			FROM transfers WHERE employee_id = ? AND status != 'synced' LIMIT 1`,
			employeeID).Scan(&existingID, &existingStatus, &existingEmployeeName)
		if err == nil {
			conflicts = append(conflicts, map[string]interface{}{
				"rowIndex":      idx,
				"employeeId":    employeeID,
				"employeeName":  existingEmployeeName,
				"conflictType":  "online_offline_conflict",
				"severity":      "error",
				"message":       "线上线下冲突：该员工存在未完成的异动申请",
				"existingId":    existingID,
				"existingStatus": getStatusDisplayName(existingStatus),
			})
		}

		var sourceCount int
		db.QueryRow(`SELECT COUNT(*) FROM transfers WHERE employee_id = ? AND source = ?`,
			employeeID, req.Source).Scan(&sourceCount)
		if sourceCount > 0 {
			diffs = append(diffs, map[string]interface{}{
				"rowIndex":     idx,
				"employeeId":   employeeID,
				"field":        "source",
				"ledgerValue":  req.Source,
				"importValue":  fmt.Sprintf("已有%d条记录", sourceCount),
				"type":         "source_duplicate",
				"severity":     "info",
				"message":      fmt.Sprintf("该员工在来源[%s]已有%d条记录", req.Source, sourceCount),
			})
		}
	}

	return successResponse(c, map[string]interface{}{
		"ledgerBatchNo":   req.LedgerBatchNo,
		"source":          req.Source,
		"checkedAt":       now,
		"totalItems":      len(req.EmployeeIDs),
		"conflicts":       conflicts,
		"diffs":           diffs,
		"warnings":        warnings,
		"hasConflict":     len(conflicts) > 0,
		"isDuplicateBatch": isDuplicateBatch,
		"canImport":       len(conflicts) == 0,
		"summary": map[string]interface{}{
			"conflictCount": len(conflicts),
			"diffCount":     len(diffs),
			"warningCount":  len(warnings),
		},
	})
}
