package handlers

import (
	"backend/middleware"
	"backend/models"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
)

type BatchResultDetail struct {
	ID        string      `json:"id"`
	OrderNo   string      `json:"order_no"`
	Success   bool        `json:"success"`
	Message   string      `json:"message"`
	ErrorCode string      `json:"error_code,omitempty"`
	Data      interface{} `json:"data,omitempty"`
}

func BatchVerifyBillingChanges(w http.ResponseWriter, r *http.Request) {
	userID, _ := middleware.GetUserIDFromContext(r.Context())
	userRole, _ := middleware.GetUserRoleFromContext(r.Context())

	if userRole != string(models.RoleMaintenanceEng) {
		http.Error(w, `{"error":"only maintenance engineer can batch verify"}`, http.StatusForbidden)
		return
	}

	var req BatchRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
		return
	}

	if len(req.IDs) == 0 {
		http.Error(w, `{"error":"no ids provided"}`, http.StatusBadRequest)
		return
	}

	results := make([]BatchResultDetail, 0, len(req.IDs))

	for _, id := range req.IDs {
		submittedVersion := 0
		if v, ok := req.VersionMap[id]; ok {
			submittedVersion = v
		}
		result := processSingleVerify(id, userID, userRole, req.Pass, req.Comments, r.RemoteAddr, submittedVersion)
		results = append(results, result)
	}

	successCount := 0
	for _, r := range results {
		if r.Success {
			successCount++
		}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"total":        len(results),
		"success":      successCount,
		"failed":       len(results) - successCount,
		"results":      results,
		"message":      "批量处理完成",
	})
}

func processSingleVerify(id, userID, userRole string, pass bool, comments, ip string, submittedVersion int) BatchResultDetail {
	var bc models.BillingChange
	err := models.DB.QueryRow(`
		SELECT id, status, current_handler, current_handler_role, version, order_no, created_by
		FROM billing_changes WHERE id = ?
	`, id).Scan(&bc.ID, &bc.Status, &bc.CurrentHandler, &bc.CurrentHandlerRole, &bc.Version, &bc.OrderNo, &bc.CreatedBy)
	if err != nil {
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "单据不存在",
			ErrorCode: "NOT_FOUND",
		}
	}

	if bc.CurrentHandler != userID {
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "您不是当前处理人，无权操作此单据",
			ErrorCode: "NOT_CURRENT_HANDLER",
		}
	}

	if submittedVersion > 0 && bc.Version != submittedVersion {
		msg := fmt.Sprintf("版本冲突：当前版本=%d，提交版本=%d，单据已被他人修改", bc.Version, submittedVersion)
		_ = createExceptionReasonDB(id, "version_conflict", "VERSION_CONFLICT", msg, bc.Status, userID)
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   msg,
			ErrorCode: "VERSION_CONFLICT",
		}
	}

	var toStatus models.BillingStatus
	if pass {
		toStatus = models.StatusToReview
		requiredEvidence := []string{"application_form", "operation_log", "official_document"}
		if err := validateEvidence(&bc, requiredEvidence); err != nil {
			return BatchResultDetail{
				ID:        id,
				OrderNo:   bc.OrderNo,
				Success:   false,
				Message:   err.(*ValidationError).Message,
				ErrorCode: err.(*ValidationError).Code,
			}
		}
	} else {
		toStatus = models.StatusVerifyFail
	}

	if err := validateStatusTransition(bc.Status, toStatus, models.Role(userRole)); err != nil {
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   err.(*ValidationError).Message,
			ErrorCode: err.(*ValidationError).Code,
		}
	}

	newVersion := bc.Version + 1
	var newHandler, newHandlerName string
	var newHandlerRole models.Role
	var exceptionReason, exceptionCode string

	if pass {
		newHandler, newHandlerName = getUserByRole(string(models.RoleOperationManager))
		newHandlerRole = models.RoleOperationManager
		exceptionReason = ""
		exceptionCode = ""
	} else {
		newHandler = bc.CreatedBy
		newHandlerName = getUserName(newHandler)
		newHandlerRole = models.RoleStationAttendant
		exceptionReason = comments
		exceptionCode = "VERIFY_FAIL"
	}

	tx, err := models.DB.Begin()
	if err != nil {
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "开启事务失败",
			ErrorCode: "TX_ERROR",
		}
	}

	result, err := tx.Exec(`
		UPDATE billing_changes 
		SET status = ?, current_handler = ?, current_handler_role = ?, 
		    version = ?, updated_at = ?, exception_reason = ?, exception_code = ?, is_overdue = ?
		WHERE id = ? AND version = ?
	`, toStatus, newHandler, newHandlerRole, newVersion, time.Now(),
		exceptionReason, exceptionCode, 0, id, bc.Version)
	if err != nil {
		tx.Rollback()
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "更新单据状态失败",
			ErrorCode: "UPDATE_ERROR",
		}
	}
	rowsAffected, _ := result.RowsAffected()
	if rowsAffected == 0 {
		tx.Rollback()
		msg := fmt.Sprintf("版本冲突：SELECT时version=%d，UPDATE时DB中version已变更，请刷新后重试", bc.Version)
		_ = createExceptionReasonDB(id, "version_conflict", "VERSION_CONFLICT", msg, bc.Status, userID)
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   msg,
			ErrorCode: "VERSION_CONFLICT",
		}
	}

	action := "verify_pass"
	auditRemarks := "批量核验通过，已推送至运营经理复核"
	processingAction := "verify"
	if !pass {
		action = "verify_fail"
		auditRemarks = "批量核验失败，退回站点值班员补正: " + comments
		processingAction = "verify_fail"
	}

	if err := createProcessingRecord(tx, id, processingAction, bc.Status, toStatus, userID, models.Role(userRole), comments, newVersion, 3600); err != nil {
		tx.Rollback()
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "创建处理记录失败",
			ErrorCode: "RECORD_ERROR",
		}
	}

	if err := createAuditTrail(tx, id, action, toStatus, userID, models.Role(userRole), auditRemarks, ip); err != nil {
		tx.Rollback()
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "创建审计轨迹失败",
			ErrorCode: "AUDIT_ERROR",
		}
	}

	if !pass {
		if err := createExceptionReason(tx, id, "evidence", exceptionCode, comments, toStatus, userID); err != nil {
			tx.Rollback()
			return BatchResultDetail{
				ID:        id,
				OrderNo:   bc.OrderNo,
				Success:   false,
				Message:   "创建异常记录失败",
				ErrorCode: "EXCEPTION_ERROR",
			}
		}
	}

	if err := tx.Commit(); err != nil {
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "提交事务失败",
			ErrorCode: "COMMIT_ERROR",
		}
	}

	bc.Status = toStatus
	bc.Version = newVersion
	bc.CurrentHandler = newHandler
	bc.CurrentHandlerRole = newHandlerRole
	bc.CurrentHandlerName = newHandlerName

	return BatchResultDetail{
		ID:      id,
		OrderNo: bc.OrderNo,
		Success: true,
		Message: "核验成功",
		Data:    bc,
	}
}

func BatchReviewBillingChanges(w http.ResponseWriter, r *http.Request) {
	userID, _ := middleware.GetUserIDFromContext(r.Context())
	userRole, _ := middleware.GetUserRoleFromContext(r.Context())

	if userRole != string(models.RoleOperationManager) {
		http.Error(w, `{"error":"only operation manager can batch review"}`, http.StatusForbidden)
		return
	}

	var req BatchRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
		return
	}

	if len(req.IDs) == 0 {
		http.Error(w, `{"error":"no ids provided"}`, http.StatusBadRequest)
		return
	}

	results := make([]BatchResultDetail, 0, len(req.IDs))

	for _, id := range req.IDs {
		submittedVersion := 0
		if v, ok := req.VersionMap[id]; ok {
			submittedVersion = v
		}
		result := processSingleReview(id, userID, userRole, req.Pass, req.Comments, r.RemoteAddr, submittedVersion)
		results = append(results, result)
	}

	successCount := 0
	for _, r := range results {
		if r.Success {
			successCount++
		}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"total":        len(results),
		"success":      successCount,
		"failed":       len(results) - successCount,
		"results":      results,
		"message":      "批量处理完成",
	})
}

func processSingleReview(id, userID, userRole string, pass bool, comments, ip string, submittedVersion int) BatchResultDetail {
	var bc models.BillingChange
	err := models.DB.QueryRow(`
		SELECT id, status, current_handler, current_handler_role, version, order_no, created_by
		FROM billing_changes WHERE id = ?
	`, id).Scan(&bc.ID, &bc.Status, &bc.CurrentHandler, &bc.CurrentHandlerRole, &bc.Version, &bc.OrderNo, &bc.CreatedBy)
	if err != nil {
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "单据不存在",
			ErrorCode: "NOT_FOUND",
		}
	}

	if bc.CurrentHandler != userID {
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "您不是当前处理人，无权操作此单据",
			ErrorCode: "NOT_CURRENT_HANDLER",
		}
	}

	if submittedVersion > 0 && bc.Version != submittedVersion {
		msg := fmt.Sprintf("版本冲突：当前版本=%d，提交版本=%d，单据已被他人修改", bc.Version, submittedVersion)
		_ = createExceptionReasonDB(id, "version_conflict", "VERSION_CONFLICT", msg, bc.Status, userID)
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   msg,
			ErrorCode: "VERSION_CONFLICT",
		}
	}

	var toStatus models.BillingStatus
	if pass {
		toStatus = models.StatusCompleted
	} else {
		toStatus = models.StatusReviewFail
	}

	if err := validateStatusTransition(bc.Status, toStatus, models.Role(userRole)); err != nil {
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   err.(*ValidationError).Message,
			ErrorCode: err.(*ValidationError).Code,
		}
	}

	newVersion := bc.Version + 1
	var newHandler, newHandlerName string
	var newHandlerRole models.Role
	var exceptionReason, exceptionCode string

	if pass {
		newHandler = bc.CreatedBy
		newHandlerName = getUserName(newHandler)
		newHandlerRole = models.RoleStationAttendant
		exceptionReason = ""
		exceptionCode = ""
	} else {
		newHandler, newHandlerName = getUserByRole(string(models.RoleMaintenanceEng))
		newHandlerRole = models.RoleMaintenanceEng
		exceptionReason = comments
		exceptionCode = "REVIEW_REJECTED"
	}

	tx, err := models.DB.Begin()
	if err != nil {
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "开启事务失败",
			ErrorCode: "TX_ERROR",
		}
	}

	result, err := tx.Exec(`
		UPDATE billing_changes 
		SET status = ?, current_handler = ?, current_handler_role = ?, 
		    version = ?, updated_at = ?, exception_reason = ?, exception_code = ?
		WHERE id = ? AND version = ?
	`, toStatus, newHandler, newHandlerRole, newVersion, time.Now(),
		exceptionReason, exceptionCode, id, bc.Version)
	if err != nil {
		tx.Rollback()
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "更新单据状态失败",
			ErrorCode: "UPDATE_ERROR",
		}
	}
	rowsAffected, _ := result.RowsAffected()
	if rowsAffected == 0 {
		tx.Rollback()
		msg := fmt.Sprintf("版本冲突：SELECT时version=%d，UPDATE时DB中version已变更，请刷新后重试", bc.Version)
		_ = createExceptionReasonDB(id, "version_conflict", "VERSION_CONFLICT", msg, bc.Status, userID)
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   msg,
			ErrorCode: "VERSION_CONFLICT",
		}
	}

	action := "review_pass"
	processingAction := "review"
	auditRemarks := "批量复核通过，归档完成"
	if !pass {
		action = "review_fail"
		processingAction = "review_fail"
		auditRemarks = "批量复核不通过，退回运维工程师补正: " + comments
	}

	if err := createProcessingRecord(tx, id, processingAction, bc.Status, toStatus, userID, models.Role(userRole), comments, newVersion, 7200); err != nil {
		tx.Rollback()
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "创建处理记录失败",
			ErrorCode: "RECORD_ERROR",
		}
	}

	if err := createAuditTrail(tx, id, action, toStatus, userID, models.Role(userRole), auditRemarks, ip); err != nil {
		tx.Rollback()
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "创建审计轨迹失败",
			ErrorCode: "AUDIT_ERROR",
		}
	}

	if !pass {
		if err := createExceptionReason(tx, id, "review", exceptionCode, comments, toStatus, userID); err != nil {
			tx.Rollback()
			return BatchResultDetail{
				ID:        id,
				OrderNo:   bc.OrderNo,
				Success:   false,
				Message:   "创建异常记录失败",
				ErrorCode: "EXCEPTION_ERROR",
			}
		}
	}

	if err := tx.Commit(); err != nil {
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "提交事务失败",
			ErrorCode: "COMMIT_ERROR",
		}
	}

	bc.Status = toStatus
	bc.Version = newVersion
	bc.CurrentHandler = newHandler
	bc.CurrentHandlerRole = newHandlerRole
	bc.CurrentHandlerName = newHandlerName

	return BatchResultDetail{
		ID:      id,
		OrderNo: bc.OrderNo,
		Success: true,
		Message: "复核成功",
		Data:    bc,
	}
}

func GetAuditTrails(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	rows, err := models.DB.Query(`
		SELECT at.id, at.billing_change_id, at.action, at.status, at.operator, 
		       at.operator_role, at.operated_at, at.remarks, at.ip_address
		FROM audit_trails at
		WHERE at.billing_change_id = ?
		ORDER BY at.operated_at DESC
	`, id)
	if err != nil {
		http.Error(w, `{"error":"failed to query audit trails"}`, http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	var trails []models.AuditTrail
	for rows.Next() {
		var at models.AuditTrail
		err := rows.Scan(&at.ID, &at.BillingChangeID, &at.Action, &at.Status, &at.Operator,
			&at.OperatorRole, &at.OperatedAt, &at.Remarks, &at.IpAddress)
		if err != nil {
			continue
		}
		at.OperatorName = getUserName(at.Operator)
		trails = append(trails, at)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(trails)
}

func GetStatistics(w http.ResponseWriter, r *http.Request) {
	userID, _ := middleware.GetUserIDFromContext(r.Context())
	userRole, _ := middleware.GetUserRoleFromContext(r.Context())

	baseQuery := "SELECT status, COUNT(*) FROM billing_changes WHERE 1=1"
	var args []interface{}

	if userRole != "auditor" {
		baseQuery += " AND (current_handler = ? OR created_by = ?)"
		args = append(args, userID, userID)
	}

	baseQuery += " GROUP BY status"

	rows, err := models.DB.Query(baseQuery, args...)
	if err != nil {
		http.Error(w, `{"error":"failed to query statistics"}`, http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	statusCounts := make(map[string]int)
	for rows.Next() {
		var status string
		var count int
		rows.Scan(&status, &count)
		statusCounts[status] = count
	}

	now := time.Now()
	soonDate := now.AddDate(0, 0, 2)

	expiredQuery := `
		SELECT COUNT(*) FROM billing_changes 
		WHERE (status = ? AND verify_deadline < ?) OR (status = ? AND review_deadline < ?)
	`
	var expiredCount int
	args2 := []interface{}{models.StatusToVerify, now, models.StatusToReview, now}
	if userRole != "auditor" {
		expiredQuery += " AND (current_handler = ? OR created_by = ?)"
		args2 = append(args2, userID, userID)
	}
	_ = models.DB.QueryRow(expiredQuery, args2...).Scan(&expiredCount)

	soonQuery := `
		SELECT COUNT(*) FROM billing_changes 
		WHERE (status = ? AND verify_deadline >= ? AND verify_deadline <= ?) 
		   OR (status = ? AND review_deadline >= ? AND review_deadline <= ?)
	`
	var soonCount int
	args3 := []interface{}{models.StatusToVerify, now, soonDate, models.StatusToReview, now, soonDate}
	if userRole != "auditor" {
		soonQuery += " AND (current_handler = ? OR created_by = ?)"
		args3 = append(args3, userID, userID)
	}
	_ = models.DB.QueryRow(soonQuery, args3...).Scan(&soonCount)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status_counts":    statusCounts,
		"expired_count":    expiredCount,
		"soon_count":       soonCount,
		"total_to_verify":  statusCounts[string(models.StatusToVerify)],
		"total_to_review":  statusCounts[string(models.StatusToReview)],
		"total_completed":  statusCounts[string(models.StatusCompleted)],
		"total_exception":  statusCounts[string(models.StatusVerifyFail)] + statusCounts[string(models.StatusReviewFail)],
		"total_pending":    statusCounts[string(models.StatusToVerify)] + statusCounts[string(models.StatusToReview)],
	})
}

func GetExpirationStats(w http.ResponseWriter, r *http.Request) {
	userID, _ := middleware.GetUserIDFromContext(r.Context())
	userRole, _ := middleware.GetUserRoleFromContext(r.Context())

	now := time.Now()
	soonDate := now.AddDate(0, 0, 2)
	normalDate := now.AddDate(0, 0, 2)

	type ExpirationGroup struct {
		Group  string                `json:"group"`
		Count  int                   `json:"count"`
		Items  []models.BillingChange `json:"items"`
	}

	groups := []ExpirationGroup{
		{Group: "expired", Count: 0},
		{Group: "soon", Count: 0},
		{Group: "normal", Count: 0},
	}

	baseFilter := " WHERE 1=1"
	var args []interface{}
	if userRole != "auditor" {
		baseFilter += " AND (current_handler = ? OR created_by = ?)"
		args = append(args, userID, userID)
	}

	expiredQuery := `
		SELECT bc.id, bc.order_no, bc.station_name, bc.status, 
		       bc.current_handler, bc.verify_deadline, bc.review_deadline, COALESCE(bc.exception_reason, '')
		FROM billing_changes bc
	` + baseFilter + ` AND ((bc.status = ? AND bc.verify_deadline < ?) OR (bc.status = ? AND bc.review_deadline < ?))
		ORDER BY bc.verify_deadline ASC
	`
	expArgs := append([]interface{}{}, args...)
	expArgs = append(expArgs, models.StatusToVerify, now, models.StatusToReview, now)
	expRows, _ := models.DB.Query(expiredQuery, expArgs...)
	var expiredItems []models.BillingChange
	for expRows.Next() {
		var bc models.BillingChange
		expRows.Scan(&bc.ID, &bc.OrderNo, &bc.StationName, &bc.Status, &bc.CurrentHandler, &bc.VerifyDeadline, &bc.ReviewDeadline, &bc.ExceptionReason)
		bc.CurrentHandlerName = getUserName(bc.CurrentHandler)
		bc.IsOverdue = true
		expiredItems = append(expiredItems, bc)
	}
	expRows.Close()
	groups[0].Count = len(expiredItems)
	groups[0].Items = expiredItems

	soonQuery := `
		SELECT bc.id, bc.order_no, bc.station_name, bc.status, 
		       bc.current_handler, bc.verify_deadline, bc.review_deadline, COALESCE(bc.exception_reason, '')
		FROM billing_changes bc
	` + baseFilter + ` AND ((bc.status = ? AND bc.verify_deadline >= ? AND bc.verify_deadline <= ?) 
		                  OR (bc.status = ? AND bc.review_deadline >= ? AND bc.review_deadline <= ?))
		ORDER BY bc.verify_deadline ASC
	`
	soonArgs := append([]interface{}{}, args...)
	soonArgs = append(soonArgs, models.StatusToVerify, now, soonDate, models.StatusToReview, now, soonDate)
	soonRows, _ := models.DB.Query(soonQuery, soonArgs...)
	var soonItems []models.BillingChange
	for soonRows.Next() {
		var bc models.BillingChange
		soonRows.Scan(&bc.ID, &bc.OrderNo, &bc.StationName, &bc.Status, &bc.CurrentHandler, &bc.VerifyDeadline, &bc.ReviewDeadline, &bc.ExceptionReason)
		bc.CurrentHandlerName = getUserName(bc.CurrentHandler)
		bc.ExpirationWarning = "即将到期"
		soonItems = append(soonItems, bc)
	}
	soonRows.Close()
	groups[1].Count = len(soonItems)
	groups[1].Items = soonItems

	normalQuery := `
		SELECT bc.id, bc.order_no, bc.station_name, bc.status, 
		       bc.current_handler, bc.verify_deadline, bc.review_deadline
		FROM billing_changes bc
	` + baseFilter + ` AND ((bc.status = ? AND bc.verify_deadline > ?) OR (bc.status = ? AND bc.review_deadline > ?))
		ORDER BY bc.verify_deadline ASC
	`
	normalArgs := append([]interface{}{}, args...)
	normalArgs = append(normalArgs, models.StatusToVerify, normalDate, models.StatusToReview, normalDate)
	normalRows, _ := models.DB.Query(normalQuery, normalArgs...)
	var normalItems []models.BillingChange
	for normalRows.Next() {
		var bc models.BillingChange
		normalRows.Scan(&bc.ID, &bc.OrderNo, &bc.StationName, &bc.Status, &bc.CurrentHandler, &bc.VerifyDeadline, &bc.ReviewDeadline)
		bc.CurrentHandlerName = getUserName(bc.CurrentHandler)
		normalItems = append(normalItems, bc)
	}
	normalRows.Close()
	groups[2].Count = len(normalItems)
	groups[2].Items = normalItems

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(groups)
}

func BatchProcessExpiration(w http.ResponseWriter, r *http.Request) {
	userID, _ := middleware.GetUserIDFromContext(r.Context())
	userRole, _ := middleware.GetUserRoleFromContext(r.Context())

	var req BatchRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
		return
	}

	if len(req.IDs) == 0 {
		http.Error(w, `{"error":"no ids provided"}`, http.StatusBadRequest)
		return
	}

	results := make([]BatchResultDetail, 0, len(req.IDs))

	for _, id := range req.IDs {
		submittedVersion := 0
		if v, ok := req.VersionMap[id]; ok {
			submittedVersion = v
		}
		result := processSingleExpiration(id, userID, userRole, req.Comments, r.RemoteAddr, submittedVersion)
		results = append(results, result)
	}

	successCount := 0
	for _, r := range results {
		if r.Success {
			successCount++
		}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"total":        len(results),
		"success":      successCount,
		"failed":       len(results) - successCount,
		"results":      results,
		"message":      "逾期批量推进完成",
	})
}

func processSingleExpiration(id, userID, userRole, comments, ip string, submittedVersion int) BatchResultDetail {
	var bc models.BillingChange
	err := models.DB.QueryRow(`
		SELECT id, status, current_handler, current_handler_role, version, order_no, verify_deadline, review_deadline, created_by
		FROM billing_changes WHERE id = ?
	`, id).Scan(&bc.ID, &bc.Status, &bc.CurrentHandler, &bc.CurrentHandlerRole, &bc.Version, &bc.OrderNo, &bc.VerifyDeadline, &bc.ReviewDeadline, &bc.CreatedBy)
	if err != nil {
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "单据不存在",
			ErrorCode: "NOT_FOUND",
		}
	}

	now := time.Now()
	var isExpired bool
	var expType string
	if bc.Status == models.StatusToVerify && bc.VerifyDeadline.Before(now) {
		isExpired = true
		expType = "VERIFY_TIMEOUT"
	} else if bc.Status == models.StatusToReview && bc.ReviewDeadline.Before(now) {
		isExpired = true
		expType = "REVIEW_TIMEOUT"
	}

	if !isExpired {
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "单据未逾期，无需推进",
			ErrorCode: "NOT_EXPIRED",
		}
	}

	if bc.CurrentHandler != userID {
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "您不是当前处理人，无权操作此单据",
			ErrorCode: "NOT_CURRENT_HANDLER",
		}
	}

	if submittedVersion > 0 && bc.Version != submittedVersion {
		msg := fmt.Sprintf("版本冲突：当前版本=%d，提交版本=%d，单据已被他人修改", bc.Version, submittedVersion)
		_ = createExceptionReasonDB(id, "version_conflict", "VERSION_CONFLICT", msg, bc.Status, userID)
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   msg,
			ErrorCode: "VERSION_CONFLICT",
		}
	}

	var toStatus models.BillingStatus
	var action string
	var processingAction string
	var newHandler string
	var newHandlerRole models.Role
	var newHandlerName string
	var processingTime int
	var successMessage string

	switch bc.Status {
	case models.StatusToVerify:
		toStatus = models.StatusToReview
		action = "verify_pass"
		processingAction = "verify_pass"
		processingTime = 3600
		successMessage = "逾期核验通过，已推进至待复核"
		requiredEvidence := []string{"application_form", "operation_log", "official_document"}
		if err := validateEvidence(&bc, requiredEvidence); err != nil {
			return BatchResultDetail{
				ID:        id,
				OrderNo:   bc.OrderNo,
				Success:   false,
				Message:   err.(*ValidationError).Message,
				ErrorCode: err.(*ValidationError).Code,
			}
		}
		newHandler, newHandlerName = getUserByRole(string(models.RoleOperationManager))
		newHandlerRole = models.RoleOperationManager
	case models.StatusToReview:
		toStatus = models.StatusCompleted
		action = "review_pass"
		processingAction = "review"
		processingTime = 7200
		successMessage = "逾期复核通过，已归档完成"
		newHandler = bc.CreatedBy
		newHandlerRole = models.RoleStationAttendant
		newHandlerName = getUserName(newHandler)
	default:
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "当前状态不支持逾期推进",
			ErrorCode: "INVALID_STATUS",
		}
	}

	if err := validateStatusTransition(bc.Status, toStatus, models.Role(userRole)); err != nil {
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   err.(*ValidationError).Message,
			ErrorCode: err.(*ValidationError).Code,
		}
	}

	tx, err := models.DB.Begin()
	if err != nil {
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "开启事务失败",
			ErrorCode: "TX_ERROR",
		}
	}

	newVersion := bc.Version + 1

	result, err := tx.Exec(`
		UPDATE billing_changes 
		SET status = ?, current_handler = ?, current_handler_role = ?, 
		    version = ?, updated_at = ?, exception_reason = ?, exception_code = ?, is_overdue = ?
		WHERE id = ? AND version = ?
	`, toStatus, newHandler, newHandlerRole, newVersion, time.Now(),
		"", "", 0, id, bc.Version)
	if err != nil {
		tx.Rollback()
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "更新单据状态失败",
			ErrorCode: "UPDATE_ERROR",
		}
	}
	rowsAffected, _ := result.RowsAffected()
	if rowsAffected == 0 {
		tx.Rollback()
		msg := fmt.Sprintf("版本冲突：SELECT时version=%d，UPDATE时DB中version已变更，请刷新后重试", bc.Version)
		_ = createExceptionReasonDB(id, "version_conflict", "VERSION_CONFLICT", msg, bc.Status, userID)
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   msg,
			ErrorCode: "VERSION_CONFLICT",
		}
	}

	if err := createExceptionReason(tx, id, "timeout", expType, "单据已逾期，已自动推进", toStatus, userID); err != nil {
		tx.Rollback()
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "创建异常记录失败",
			ErrorCode: "EXCEPTION_ERROR",
		}
	}

	if err := createProcessingRecord(tx, id, processingAction, bc.Status, toStatus, userID, models.Role(userRole), comments, newVersion, processingTime); err != nil {
		tx.Rollback()
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "创建处理记录失败",
			ErrorCode: "RECORD_ERROR",
		}
	}

	if err := createAuditTrail(tx, id, action, toStatus, userID, models.Role(userRole), "逾期批量推进: "+successMessage+" - "+comments, ip); err != nil {
		tx.Rollback()
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "创建审计轨迹失败",
			ErrorCode: "AUDIT_ERROR",
		}
	}

	if err := tx.Commit(); err != nil {
		return BatchResultDetail{
			ID:        id,
			OrderNo:   bc.OrderNo,
			Success:   false,
			Message:   "提交事务失败",
			ErrorCode: "COMMIT_ERROR",
		}
	}

	bc.Status = toStatus
	bc.Version = newVersion
	bc.CurrentHandler = newHandler
	bc.CurrentHandlerRole = newHandlerRole
	bc.CurrentHandlerName = newHandlerName

	return BatchResultDetail{
		ID:      id,
		OrderNo: bc.OrderNo,
		Success: true,
		Message: successMessage,
		Data:    bc,
	}
}
