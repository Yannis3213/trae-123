package handlers

import (
	"database/sql"
	"fmt"
	"net/http"
	"time"

	"after-sales-backend/db"
	"after-sales-backend/middleware"
	"after-sales-backend/models"

	"github.com/google/uuid"
	"github.com/labstack/echo/v4"
)

func RetryImportBatch(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return c.JSON(http.StatusUnauthorized, models.ErrorResponse(401, "未登录"))
	}

	originalBatchID := c.Param("id")
	if originalBatchID == "" {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "缺少批次ID"))
	}

	rows, err := db.DB.Query(`
		SELECT id, order_no, row_num, error_code, message
		FROM import_batch_results
		WHERE batch_id = ? AND success = 0
		ORDER BY row_num
	`, originalBatchID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "查询失败项失败"))
	}
	defer rows.Close()

	type failedItem struct {
		ID        string
		OrderNo   string
		RowNum    int
		ErrorCode string
		Message   string
	}
	var failedItems []failedItem
	for rows.Next() {
		var fi failedItem
		var ec, msg sql.NullString
		rows.Scan(&fi.ID, &fi.OrderNo, &fi.RowNum, &ec, &msg)
		if ec.Valid {
			fi.ErrorCode = ec.String
		}
		if msg.Valid {
			fi.Message = msg.String
		}
		failedItems = append(failedItems, fi)
	}

	if len(failedItems) == 0 {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "该批次没有失败项可重试"))
	}

	var originalBatch models.ImportBatch
	var obRemark, obFileName sql.NullString
	err = db.DB.QueryRow(`
		SELECT id, batch_no, source, file_name, total_count, success_count, failed_count, imported_by, imported_at, remark
		FROM import_batches WHERE id = ?
	`, originalBatchID).Scan(&originalBatch.ID, &originalBatch.BatchNo, &originalBatch.Source,
		&obFileName, &originalBatch.TotalCount, &originalBatch.SuccessCount, &originalBatch.FailedCount,
		&originalBatch.ImportedBy, &originalBatch.ImportedAt, &obRemark)
	if err != nil {
		return c.JSON(http.StatusNotFound, models.ErrorResponse(404, "原批次不存在"))
	}
	if obRemark.Valid {
		originalBatch.Remark = obRemark.String
	}
	if obFileName.Valid {
		originalBatch.FileName = obFileName.String
	}

	tx, err := db.DB.Begin()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "事务启动失败"))
	}
	defer tx.Rollback()

	now := time.Now()
	retryBatchID := "rb_" + uuid.New().String()[:8]
	retryBatchNo := fmt.Sprintf("RETRY%s", now.Format("20060102150405"))

	_, err = tx.Exec(`
		INSERT INTO import_batches (id, batch_no, source, file_name, total_count, success_count, failed_count, imported_by, imported_at, remark)
		VALUES (?, ?, 'retry', ?, ?, 0, 0, ?, ?, ?)
	`, retryBatchID, retryBatchNo, originalBatch.FileName, len(failedItems),
		user.Name, now,
		fmt.Sprintf("重试批次：来源于 %s 的 %d 条失败项", originalBatch.BatchNo, len(failedItems)))
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "创建重试批次失败: "+err.Error()))
	}

	successCount := 0
	failedCount := 0
	results := []models.ImportResult{}

	for idx, fi := range failedItems {
		result := models.ImportResult{
			OrderNo:          fi.OrderNo,
			RowNum:           idx + 1,
			RetryBatchID:     originalBatchID,
			OriginalResultID: fi.ID,
			OriginalError:    fmt.Sprintf("[%s] %s", fi.ErrorCode, fi.Message),
		}

		var exists int
		tx.QueryRow("SELECT COUNT(*) FROM after_sales_orders WHERE order_no = ?", fi.OrderNo).Scan(&exists)
		if exists > 0 {
			if fi.ErrorCode == "DUPLICATE_ORDER_NO" || fi.ErrorCode == "duplicate" {
				failedCount++
				ec := "DUPLICATE_ORDER_NO"
				em := fmt.Sprintf("重试仍失败：订单号 [%s] 依然存在，无法覆盖", fi.OrderNo)
				result.Success = false
				result.ErrorCode = &ec
				result.Message = &em
				saveRetryImportResultTx(tx, retryBatchID, result, originalBatchID, fi.ID)
				results = append(results, result)
				continue
			}
		}

		orderID := "o_" + uuid.New().String()[:8]
		_, err = tx.Exec(`
			INSERT INTO after_sales_orders
			(id, order_no, live_stream_id, product_id, product_name, buyer_id, buyer_name,
			 refund_amount, reason, status, current_handler, version, is_overdue,
			 deadline_at, created_by, created_at, updated_at, import_batch_id)
			VALUES (?, ?, '', '', ?, '', '', 0, '', 'pending_accept', 'auditor', 1, 0, ?, ?, ?, ?, ?)
		`, orderID, fi.OrderNo, "重试补录商品", now.Add(24*time.Hour), user.ID, now, now, retryBatchID)
		if err != nil {
			failedCount++
			ec := "RETRY_FAILED"
			em := "重试写入失败: " + err.Error()
			result.Success = false
			result.ErrorCode = &ec
			result.Message = &em
			saveRetryImportResultTx(tx, retryBatchID, result, originalBatchID, fi.ID)
			results = append(results, result)
			continue
		}

		successCount++
		result.Success = true
		em := fmt.Sprintf("重试导入成功（原失败原因: %s）", fi.Message)
		result.Message = &em
		saveRetryImportResultTx(tx, retryBatchID, result, originalBatchID, fi.ID)
		results = append(results, result)

		_, _ = tx.Exec(`
			INSERT INTO audit_notes (id, order_id, note_type, content, operator_id, operator_name, operator_role, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		`, "an_"+uuid.New().String()[:8], orderID, models.AuditNoteCorrection,
			fmt.Sprintf("重试导入创建 [%s]，来源于批次 %s 的失败项（原原因: [%s] %s）", retryBatchNo, originalBatch.BatchNo, fi.ErrorCode, fi.Message),
			user.ID, user.Name, user.Role, now,
		)
	}

	_, err = tx.Exec(`
		UPDATE import_batches SET success_count = ?, failed_count = ? WHERE id = ?
	`, successCount, failedCount, retryBatchID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "更新重试批次统计失败"))
	}

	addBatchAuditLogTxWithRetry(tx, "retry_import", user, len(failedItems), successCount, failedCount,
		originalBatchID,
		fmt.Sprintf("重试导入：来源于批次 %s 的%d条失败项，成功%d条，失败%d条",
			originalBatch.BatchNo, len(failedItems), successCount, failedCount))

	if err = tx.Commit(); err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "提交失败"))
	}

	batch := models.ImportBatch{
		ID:            retryBatchID,
		BatchNo:       retryBatchNo,
		Source:        "retry",
		FileName:      originalBatch.FileName,
		TotalCount:    len(failedItems),
		SuccessCount:  successCount,
		FailedCount:   failedCount,
		ImportedBy:    user.Name,
		ImportedAt:    now,
		RetrySourceID: originalBatchID,
	}

	return c.JSON(http.StatusOK, models.SuccessResponse(map[string]interface{}{
		"batch":   batch,
		"results": results,
	}))
}

func RetryBatchProcess(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return c.JSON(http.StatusUnauthorized, models.ErrorResponse(401, "未登录"))
	}

	auditLogID := c.Param("id")
	if auditLogID == "" {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "缺少审计日志ID"))
	}

	var logAction, logOperatorID, logOperatorName, logOperatorRole string
	var logTotal, logSuccess, logFailed int
	var logRemark sql.NullString
	err := db.DB.QueryRow(`
		SELECT action, operator_id, operator_name, operator_role, total_count, success_count, failed_count, remark
		FROM batch_audit_log WHERE id = ?
	`, auditLogID).Scan(&logAction, &logOperatorID, &logOperatorName, &logOperatorRole,
		&logTotal, &logSuccess, &logFailed, &logRemark)
	if err != nil {
		return c.JSON(http.StatusNotFound, models.ErrorResponse(404, "审计记录不存在"))
	}

	if logFailed == 0 {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "该批次没有失败项可重试"))
	}

	var req BatchProcessRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "参数错误: "+err.Error()))
	}

	if len(req.OrderIDs) == 0 {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "请选择要重试的售后处理单"))
	}

	tx, err := db.DB.Begin()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "事务启动失败"))
	}
	defer tx.Rollback()

	results := []models.BatchProcessResult{}
	successCount := 0
	failedCount := 0

	for _, orderID := range req.OrderIDs {
		var o models.AfterSalesOrder
		err := tx.QueryRow(`
			SELECT id, order_no, status, current_handler, version, is_overdue, deadline_at
			FROM after_sales_orders WHERE id = ?
		`, orderID).Scan(&o.ID, &o.OrderNo, &o.Status, &o.CurrentHandler, &o.Version, &o.IsOverdue, &o.DeadlineAt)

		result := models.BatchProcessResult{OrderID: orderID, OrderNo: o.OrderNo}

		if err == sql.ErrNoRows {
			failedCount++
			ec := "ORDER_NOT_FOUND"
			em := "售后处理单不存在"
			result.Success = false
			result.ErrorCode = &ec
			result.Message = &em
			result.OriginalError = "重试原批次失败项"
			results = append(results, result)
			continue
		}
		if err != nil {
			failedCount++
			ec := "DB_ERROR"
			em := "查询失败: " + err.Error()
			result.Success = false
			result.ErrorCode = &ec
			result.Message = &em
			result.OriginalError = "重试原批次失败项"
			results = append(results, result)
			continue
		}

		expectedVersion, ok := req.VersionMap[orderID]
		if !ok {
			expectedVersion = o.Version
		}
		if o.Version != expectedVersion {
			failedCount++
			ec := "VERSION_CONFLICT"
			em := fmt.Sprintf("版本冲突：当前版本 v%d，提交版本 v%d 已过期", o.Version, expectedVersion)
			result.Success = false
			result.ErrorCode = &ec
			result.Message = &em
			result.OriginalError = "重试原批次失败项"
			results = append(results, result)
			continue
		}

		allowed := false
		newStatus := o.Status
		newHandler := o.CurrentHandler
		actionName := ""
		requiredEvidence := []string{}

		switch req.Action {
		case "accept":
			if user.Role == models.RoleAuditor && o.Status == models.StatusPendingAccept {
				allowed = true
				newStatus = models.StatusAccepted
				newHandler = models.RoleAuditor
				actionName = "重试批量接单"
			} else if (user.Role == models.RoleReviewer || user.Role == models.RoleAdmin) && o.Status == models.StatusPendingReview {
				allowed = true
				newStatus = models.StatusPendingReview
				newHandler = models.RoleReviewer
				actionName = "重试批量复核接单"
			} else {
				if user.Role != models.RoleAuditor && user.Role != models.RoleAdmin && user.Role != models.RoleReviewer {
					failedCount++
					ec := "UNAUTHORIZED"
					em := fmt.Sprintf("越权操作：角色[%s]无权执行接单", user.Role)
					result.Success = false
					result.ErrorCode = &ec
					result.Message = &em
					result.OriginalError = "重试原批次失败项"
					results = append(results, result)
					continue
				}
				failedCount++
				ec := "STATUS_CONFLICT"
				em := fmt.Sprintf("状态冲突：当前状态[%s]不允许接单", o.Status)
				result.Success = false
				result.ErrorCode = &ec
				result.Message = &em
				result.OriginalError = "重试原批次失败项"
				results = append(results, result)
				continue
			}
		case "process":
			if user.Role != models.RoleAuditor && user.Role != models.RoleAdmin {
				failedCount++
				ec := "UNAUTHORIZED"
				em := fmt.Sprintf("越权操作：角色[%s]无权执行核验", user.Role)
				result.Success = false
				result.ErrorCode = &ec
				result.Message = &em
				result.OriginalError = "重试原批次失败项"
				results = append(results, result)
				continue
			}
			if o.Status == models.StatusAccepted || o.Status == models.StatusProcessing || o.Status == models.StatusReturned {
				if len(req.EvidenceFiles) == 0 {
					failedCount++
					ec := "MISSING_EVIDENCE"
					em := "缺少必要证据：批量核验必须提供证据材料"
					result.Success = false
					result.ErrorCode = &ec
					result.Message = &em
					result.OriginalError = "重试原批次失败项"
					results = append(results, result)
					continue
				}
				allowed = true
				newStatus = models.StatusPendingReview
				newHandler = models.RoleReviewer
				actionName = "重试批量核验通过"
				requiredEvidence = []string{"refund_application", "proof_of_purchase", "product_photo"}
			} else {
				failedCount++
				ec := "STATUS_CONFLICT"
				em := fmt.Sprintf("状态冲突：当前状态[%s]不允许核验", o.Status)
				result.Success = false
				result.ErrorCode = &ec
				result.Message = &em
				result.OriginalError = "重试原批次失败项"
				results = append(results, result)
				continue
			}
		case "review":
			if user.Role != models.RoleReviewer && user.Role != models.RoleAdmin {
				failedCount++
				ec := "UNAUTHORIZED"
				em := fmt.Sprintf("越权操作：角色[%s]无权执行复核", user.Role)
				result.Success = false
				result.ErrorCode = &ec
				result.Message = &em
				result.OriginalError = "重试原批次失败项"
				results = append(results, result)
				continue
			}
			if o.Status == models.StatusPendingReview || o.Status == models.StatusProcessing {
				if len(req.EvidenceFiles) == 0 {
					failedCount++
					ec := "MISSING_EVIDENCE"
					em := "缺少必要证据：批量复核通过必须验证证据材料"
					result.Success = false
					result.ErrorCode = &ec
					result.Message = &em
					result.OriginalError = "重试原批次失败项"
					results = append(results, result)
					continue
				}
				allowed = true
				newStatus = models.StatusReviewPassed
				newHandler = models.RoleReviewer
				actionName = "重试批量验收通过"
				requiredEvidence = []string{"refund_application", "return_shipping"}
			} else {
				failedCount++
				ec := "STATUS_CONFLICT"
				em := fmt.Sprintf("状态冲突：当前状态[%s]不允许复核", o.Status)
				result.Success = false
				result.ErrorCode = &ec
				result.Message = &em
				result.OriginalError = "重试原批次失败项"
				results = append(results, result)
				continue
			}
		}

		if !allowed {
			failedCount++
			ec := "UNAUTHORIZED"
			em := fmt.Sprintf("越权操作：角色[%s]在状态[%s]下无权执行[%s]", user.Role, o.Status, req.Action)
			result.Success = false
			result.ErrorCode = &ec
			result.Message = &em
			result.OriginalError = "重试原批次失败项"
			results = append(results, result)
			continue
		}

		now := time.Now()
		newVersion := o.Version + 1
		_, err = tx.Exec(`
			UPDATE after_sales_orders
			SET status = ?, current_handler = ?, version = ?, updated_at = ?, is_overdue = 0
			WHERE id = ?
		`, newStatus, newHandler, newVersion, now, orderID)
		if err != nil {
			failedCount++
			ec := "UPDATE_FAILED"
			em := "更新失败: " + err.Error()
			result.Success = false
			result.ErrorCode = &ec
			result.Message = &em
			result.OriginalError = "重试原批次失败项"
			results = append(results, result)
			continue
		}

		addProcessRecordTx(tx, o, actionName, o.Status, newStatus, user,
			requiredEvidence, req.EvidenceFiles, req.Remark, newVersion)

		_, _ = tx.Exec(`
			INSERT INTO audit_notes (id, order_id, note_type, content, operator_id, operator_name, operator_role, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		`, "an_"+uuid.New().String()[:8], orderID, models.AuditNoteCorrection,
			fmt.Sprintf("%s执行%s(重试): %s", user.Name, actionName, req.Remark),
			user.ID, user.Name, user.Role, now,
		)

		if newStatus == models.StatusReviewPassed {
			resolveExceptionsTx(tx, orderID)
		}

		successCount++
		result.Success = true
		results = append(results, result)
	}

	addBatchAuditLogTxWithRetry(tx, "retry_"+req.Action, user, len(req.OrderIDs), successCount, failedCount,
		auditLogID,
		fmt.Sprintf("重试批量操作[%s]：来源于审计记录 %s，成功%d条，失败%d条",
			req.Action, auditLogID, successCount, failedCount))

	if err = tx.Commit(); err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "提交失败"))
	}

	return c.JSON(http.StatusOK, models.SuccessResponse(results))
}

func saveRetryImportResultTx(tx *sql.Tx, batchID string, r models.ImportResult, retryBatchID string, originalResultID string) {
	suc := 0
	if r.Success {
		suc = 1
	}
	var ec, em *string
	if r.ErrorCode != nil {
		ec = r.ErrorCode
	}
	if r.Message != nil {
		em = r.Message
	}
	_, _ = tx.Exec(`
		INSERT INTO import_batch_results (id, batch_id, order_no, row_num, success, error_code, message, retry_batch_id, original_result_id, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, "ir_"+uuid.New().String()[:8], batchID, r.OrderNo, r.RowNum, suc, ec, em, retryBatchID, originalResultID, time.Now())
}

func addBatchAuditLogTxWithRetry(tx *sql.Tx, action string, user *models.User, total, success, failed int, retrySourceID string, remark string) {
	_, _ = tx.Exec(`
		INSERT INTO batch_audit_log
		(id, action, operator_id, operator_name, operator_role, total_count, success_count, failed_count, retry_source_id, remark, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, "bal_"+uuid.New().String()[:8], action, user.ID, user.Name, user.Role, total, success, failed, retrySourceID, remark, time.Now())
}
