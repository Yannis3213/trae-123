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

type BatchProcessRequest struct {
	Action        string            `json:"action"`
	OrderIDs      []string          `json:"order_ids"`
	VersionMap    map[string]int    `json:"version_map"`
	EvidenceFiles []string          `json:"evidence_files"`
	Remark        string            `json:"remark"`
}

func BatchProcess(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return c.JSON(http.StatusUnauthorized, models.ErrorResponse(401, "未登录"))
	}

	var req BatchProcessRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "参数错误: "+err.Error()))
	}

	if len(req.OrderIDs) == 0 {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "请选择要处理的售后处理单"))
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
		orderNo := orderID
		result := models.BatchProcessResult{OrderID: orderID}

		var o models.AfterSalesOrder
		err := tx.QueryRow(`
			SELECT id, order_no, status, current_handler, version, is_overdue, deadline_at
			FROM after_sales_orders WHERE id = ?
		`, orderID).Scan(&o.ID, &o.OrderNo, &o.Status, &o.CurrentHandler, &o.Version, &o.IsOverdue, &o.DeadlineAt)
		orderNo = o.OrderNo
		result.OrderNo = o.OrderNo

		if err == sql.ErrNoRows {
			failedCount++
			ec := "ORDER_NOT_FOUND"
			em := "售后处理单不存在"
			result.Success = false
			result.ErrorCode = &ec
			result.Message = &em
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
			em := fmt.Sprintf("状态冲突/版本冲突：当前版本 v%d，提交版本 v%d 已过期", o.Version, expectedVersion)
			result.Success = false
			result.ErrorCode = &ec
			result.Message = &em
			results = append(results, result)
			continue
		}

		if o.IsOverdue || time.Now().After(o.DeadlineAt) {
			failedCount++
			ec := "OVERDUE"
			em := "超期未处理：此单已超期"
			result.Success = false
			result.ErrorCode = &ec
			result.Message = &em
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
			if user.Role != models.RoleAuditor && user.Role != models.RoleAdmin && user.Role != models.RoleReviewer {
				failedCount++
				ec := "UNAUTHORIZED"
				em := fmt.Sprintf("越权操作：角色[%s]无权执行接单操作", user.Role)
				result.Success = false
				result.ErrorCode = &ec
				result.Message = &em
				results = append(results, result)
				continue
			}
			if user.Role == models.RoleAuditor && o.Status == models.StatusPendingAccept {
				allowed = true
				newStatus = models.StatusAccepted
				newHandler = models.RoleAuditor
				actionName = "批量接单"
			} else if (user.Role == models.RoleReviewer || user.Role == models.RoleAdmin) && o.Status == models.StatusPendingReview {
				allowed = true
				newStatus = models.StatusPendingReview
				newHandler = models.RoleReviewer
				actionName = "批量复核接单"
			} else {
				failedCount++
				ec := "STATUS_CONFLICT"
				em := fmt.Sprintf("状态冲突：当前状态[%s]不允许接单操作", o.Status)
				result.Success = false
				result.ErrorCode = &ec
				result.Message = &em
				results = append(results, result)
				continue
			}
		case "process":
			if user.Role != models.RoleAuditor && user.Role != models.RoleAdmin {
				failedCount++
				ec := "UNAUTHORIZED"
				em := fmt.Sprintf("越权操作：角色[%s]无权执行核验操作", user.Role)
				result.Success = false
				result.ErrorCode = &ec
				result.Message = &em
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
					results = append(results, result)
					continue
				}
				allowed = true
				newStatus = models.StatusPendingReview
				newHandler = models.RoleReviewer
				actionName = "批量核验通过"
				requiredEvidence = []string{"refund_application", "proof_of_purchase", "product_photo"}
			} else {
				failedCount++
				ec := "STATUS_CONFLICT"
				em := fmt.Sprintf("状态冲突：当前状态[%s]不允许核验操作", o.Status)
				result.Success = false
				result.ErrorCode = &ec
				result.Message = &em
				results = append(results, result)
				continue
			}
		case "review":
			if user.Role != models.RoleReviewer && user.Role != models.RoleAdmin {
				failedCount++
				ec := "UNAUTHORIZED"
				em := fmt.Sprintf("越权操作：角色[%s]无权执行复核操作", user.Role)
				result.Success = false
				result.ErrorCode = &ec
				result.Message = &em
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
					results = append(results, result)
					continue
				}
				allowed = true
				newStatus = models.StatusReviewPassed
				newHandler = models.RoleReviewer
				actionName = "批量验收通过"
				requiredEvidence = []string{"refund_application", "return_shipping"}
			} else {
				failedCount++
				ec := "STATUS_CONFLICT"
				em := fmt.Sprintf("状态冲突：当前状态[%s]不允许复核操作", o.Status)
				result.Success = false
				result.ErrorCode = &ec
				result.Message = &em
				results = append(results, result)
				continue
			}
		}

		if !allowed {
			failedCount++
			ec := "UNAUTHORIZED"
			em := fmt.Sprintf("越权操作：角色[%s]在状态[%s]下无权执行[%s]",
				user.Role, o.Status, req.Action)
			result.Success = false
			result.ErrorCode = &ec
			result.Message = &em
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
			results = append(results, result)
			continue
		}

		addProcessRecordTx(tx, o, actionName, o.Status, newStatus, user,
			requiredEvidence, req.EvidenceFiles, req.Remark, newVersion)

		_, _ = tx.Exec(`
			INSERT INTO audit_notes (id, order_id, note_type, content, operator_id, operator_name, operator_role, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		`, "an_"+uuid.New().String()[:8], orderID, models.AuditNoteComment,
			fmt.Sprintf("%s执行%s: %s", user.Name, actionName, req.Remark),
			user.ID, user.Name, user.Role, now,
		)

		if newStatus == models.StatusReviewPassed {
			resolveExceptionsTx(tx, orderID)
		}

		successCount++
		result.Success = true
		result.OrderNo = o.OrderNo
		results = append(results, result)
	}

	addBatchAuditLogTx(tx, req.Action, user, len(req.OrderIDs), successCount, failedCount, req.Remark)

	if err = tx.Commit(); err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "提交失败"))
	}

	return c.JSON(http.StatusOK, models.SuccessResponse(results))
}

func GetBatchAuditLog(c echo.Context) error {
	rows, err := db.DB.Query(`
		SELECT id, action, operator_id, operator_name, operator_role, total_count, success_count, failed_count, retry_source_id, remark, created_at
		FROM batch_audit_log ORDER BY created_at DESC
	`)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "查询失败"))
	}
	defer rows.Close()

	var logs []map[string]interface{}
	for rows.Next() {
		var id, action, operatorID, operatorName, operatorRole string
		var totalCount, successCount, failedCount int
		var retrySourceID, remark sql.NullString
		var createdAt time.Time
		rows.Scan(&id, &action, &operatorID, &operatorName, &operatorRole, &totalCount, &successCount, &failedCount, &retrySourceID, &remark, &createdAt)
		r := remark.String
		rsid := retrySourceID.String
		logs = append(logs, map[string]interface{}{
			"id":               id,
			"action":           action,
			"operator_id":      operatorID,
			"operator_name":    operatorName,
			"operator_role":    operatorRole,
			"total_count":      totalCount,
			"success_count":    successCount,
			"failed_count":     failedCount,
			"retry_source_id":  rsid,
			"remark":           r,
			"created_at":       createdAt,
		})
	}
	return c.JSON(http.StatusOK, models.SuccessResponse(logs))
}

func addBatchAuditLogTx(tx *sql.Tx, action string, user *models.User, total, success, failed int, remark string) {
	_, _ = tx.Exec(`
		INSERT INTO batch_audit_log
		(id, action, operator_id, operator_name, operator_role, total_count, success_count, failed_count, retry_source_id, remark, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, "bal_"+uuid.New().String()[:8], action, user.ID, user.Name, user.Role, total, success, failed, "", remark, time.Now())
}
