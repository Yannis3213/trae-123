package handlers

import (
	"backend/middleware"
	"backend/models"
	"database/sql"
	"encoding/json"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

type ValidationError struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

func (e *ValidationError) Error() string {
	return e.Message
}

func validateStatusTransition(from, to models.BillingStatus, role models.Role) error {
	validTransitions := map[models.BillingStatus]map[models.BillingStatus][]models.Role{
		models.StatusToVerify: {
			models.StatusToReview:   {models.RoleMaintenanceEng},
			models.StatusVerifyFail: {models.RoleMaintenanceEng},
		},
		models.StatusVerifyFail: {
			models.StatusToVerify: {models.RoleStationAttendant},
		},
		models.StatusToReview: {
			models.StatusCompleted:  {models.RoleOperationManager},
			models.StatusReviewFail: {models.RoleOperationManager},
		},
		models.StatusReviewFail: {
			models.StatusToReview: {models.RoleMaintenanceEng},
		},
	}

	if transitions, ok := validTransitions[from]; ok {
		if roles, ok := transitions[to]; ok {
			for _, r := range roles {
				if r == role {
					return nil
				}
			}
			return &ValidationError{Code: "ROLE_PERMISSION_DENIED", Message: "当前角色无权执行此状态变更"}
		}
	}
	return &ValidationError{Code: "INVALID_STATUS_TRANSITION", Message: "不允许的状态变更"}
}

func getEvidenceMapping() map[string][]string {
	return map[string][]string{
		"application_form":  {"application_form", "申请单", "调价申请单"},
		"operation_log":     {"operation_log", "运行日志", "设备运行日志"},
		"official_document": {"official_document", "官方文件", "官方调价文件"},
		"cost_analysis":     {"cost_analysis", "成本分析", "成本分析报告"},
	}
}

func getEvidenceDisplayName(evidenceType string) string {
	displayMap := map[string]string{
		"application_form":  "申请单",
		"operation_log":     "运行日志",
		"official_document": "官方文件",
		"cost_analysis":     "成本分析",
		"申请单":   "申请单",
		"运行日志":  "运行日志",
		"官方文件":  "官方文件",
		"成本分析":  "成本分析",
		"调价申请单": "申请单",
		"设备运行日志": "运行日志",
		"官方调价文件": "官方文件",
		"成本分析报告": "成本分析",
	}
	if name, ok := displayMap[evidenceType]; ok {
		return name
	}
	return evidenceType
}

func validateEvidence(bc *models.BillingChange, requiredEvidence []string) error {
	rows, err := models.DB.Query(`
		SELECT evidence_type FROM attachments WHERE billing_change_id = ?
	`, bc.ID)
	if err != nil {
		return err
	}
	defer rows.Close()

	existingEvidence := make(map[string]bool)
	for rows.Next() {
		var et string
		rows.Scan(&et)
		existingEvidence[et] = true
	}

	mapping := getEvidenceMapping()
	for _, required := range requiredEvidence {
		aliases, hasAlias := mapping[required]
		if !hasAlias {
			aliases = []string{required}
		}
		found := false
		for _, alias := range aliases {
			if existingEvidence[alias] {
				found = true
				break
			}
		}
		if !found {
			return &ValidationError{
				Code:    "MISSING_EVIDENCE",
				Message: "缺少必要证据: " + getEvidenceName(required),
			}
		}
	}
	return nil
}

func getEvidenceName(et string) string {
	names := map[string]string{
		"application_form":  "调价申请单",
		"operation_log":     "设备运行日志",
		"official_document": "官方调价文件",
		"cost_analysis":     "成本分析报告",
	}
	if name, ok := names[et]; ok {
		return name
	}
	return et
}

func checkVersion(bc *models.BillingChange, requestedVersion int) error {
	if bc.Version != requestedVersion {
		return &ValidationError{
			Code:    "VERSION_CONFLICT",
			Message: "版本冲突，当前版本已更新，请刷新后重试",
		}
	}
	return nil
}

func checkHandler(bc *models.BillingChange, userID string) error {
	if bc.CurrentHandler != userID {
		return &ValidationError{
			Code:    "NOT_CURRENT_HANDLER",
			Message: "您不是当前处理人，无权操作此单据",
		}
	}
	return nil
}

func checkDuplicateProcessing(bcID string, action string) error {
	var count int
	err := models.DB.QueryRow(`
		SELECT COUNT(*) FROM processing_records 
		WHERE billing_change_id = ? AND action = ? 
		AND processed_at > ?
	`, bcID, action, time.Now().Add(-5*time.Second)).Scan(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		return &ValidationError{
			Code:    "DUPLICATE_PROCESSING",
			Message: "5秒内请勿重复提交",
		}
	}
	return nil
}

func getExpirationStatus(bc *models.BillingChange) (string, string) {
	now := time.Now()
	if bc.Status == models.StatusToVerify {
		if bc.VerifyDeadline.Before(now) {
			return "expired", "VERIFY_TIMEOUT"
		}
		if bc.VerifyDeadline.Before(now.AddDate(0, 0, 1)) {
			return "soon", "VERIFY_SOON_EXPIRE"
		}
	} else if bc.Status == models.StatusToReview {
		if bc.ReviewDeadline.Before(now) {
			return "expired", "REVIEW_TIMEOUT"
		}
		if bc.ReviewDeadline.Before(now.AddDate(0, 0, 1)) {
			return "soon", "REVIEW_SOON_EXPIRE"
		}
	}
	return "normal", ""
}

func createAuditTrail(tx *sql.Tx, bcID string, action string, status models.BillingStatus, operator string, role models.Role, remarks string, ip string) error {
	_, err := tx.Exec(`
		INSERT INTO audit_trails (
			id, billing_change_id, action, status, operator, operator_role, operated_at, remarks, ip_address
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, uuid.NewString(), bcID, action, status, operator, role, time.Now(), remarks, ip)
	return err
}

func createProcessingRecord(tx *sql.Tx, bcID string, action string, fromStatus, toStatus models.BillingStatus, operator string, role models.Role, comments string, version int, processingTime int) error {
	_, err := tx.Exec(`
		INSERT INTO processing_records (
			id, billing_change_id, action, from_status, to_status, operator, operator_role, 
			processed_at, comments, version, processing_time_seconds
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, uuid.NewString(), bcID, action, fromStatus, toStatus, operator, role, time.Now(), comments, version, processingTime)
	return err
}

func createExceptionReason(tx *sql.Tx, bcID string, exceptionType, exceptionCode, description string, status models.BillingStatus, reportedBy string) error {
	_, err := tx.Exec(`
		INSERT INTO exception_reasons (
			id, billing_change_id, exception_type, exception_code, description, 
			status, reported_by, reported_at, is_resolved
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, uuid.NewString(), bcID, exceptionType, exceptionCode, description, status, reportedBy, time.Now(), 0)
	return err
}

func createExceptionReasonDB(bcID string, exceptionType, exceptionCode, description string, status models.BillingStatus, reportedBy string) error {
	_, err := models.DB.Exec(`
		INSERT INTO exception_reasons (
			id, billing_change_id, exception_type, exception_code, description, 
			status, reported_by, reported_at, is_resolved
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, uuid.NewString(), bcID, exceptionType, exceptionCode, description, status, reportedBy, time.Now(), 0)
	return err
}

func VerifyBillingChange(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	userID, _ := middleware.GetUserIDFromContext(r.Context())
	userRole, _ := middleware.GetUserRoleFromContext(r.Context())

	var req VerifyRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
		return
	}

	var bc models.BillingChange
	err := models.DB.QueryRow(`
		SELECT id, status, current_handler, current_handler_role, version, order_no, created_by
		FROM billing_changes WHERE id = ?
	`, id).Scan(&bc.ID, &bc.Status, &bc.CurrentHandler, &bc.CurrentHandlerRole, &bc.Version, &bc.OrderNo, &bc.CreatedBy)
	if err != nil {
		http.Error(w, `{"error":"billing change not found"}`, http.StatusNotFound)
		return
	}

	if err := checkHandler(&bc, userID); err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusForbidden)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   err.(*ValidationError),
		})
		return
	}

	if err := checkVersion(&bc, req.Version); err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusConflict)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   err.(*ValidationError),
		})
		return
	}

	if err := checkDuplicateProcessing(id, "verify"); err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusTooManyRequests)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   err.(*ValidationError),
		})
		return
	}

	var toStatus models.BillingStatus
	var action string
	if req.Pass {
		toStatus = models.StatusToReview
		action = "verify_pass"

		requiredEvidence := []string{"application_form", "operation_log", "official_document"}
		if err := validateEvidence(&bc, requiredEvidence); err != nil {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusBadRequest)
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   err.(*ValidationError),
			})
			return
		}
	} else {
		toStatus = models.StatusVerifyFail
		action = "verify_fail"
	}

	if err := validateStatusTransition(bc.Status, toStatus, models.Role(userRole)); err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusForbidden)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   err.(*ValidationError),
		})
		return
	}

	expStatus, expCode := getExpirationStatus(&bc)

	tx, err := models.DB.Begin()
	if err != nil {
		http.Error(w, `{"error":"failed to start transaction"}`, http.StatusInternalServerError)
		return
	}

	newVersion := bc.Version + 1

	var newHandler, newHandlerName string
	var newHandlerRole models.Role
	var exceptionReason, exceptionCode string

	if req.Pass {
		newHandler, newHandlerName = getUserByRole(string(models.RoleOperationManager))
		newHandlerRole = models.RoleOperationManager
	} else {
		newHandler = bc.CreatedBy
		newHandlerName = getUserName(newHandler)
		newHandlerRole = models.RoleStationAttendant
		exceptionReason = req.Comments
		exceptionCode = "VERIFY_FAIL"
	}

	_, err = tx.Exec(`
		UPDATE billing_changes 
		SET status = ?, current_handler = ?, current_handler_role = ?, 
		    version = ?, updated_at = ?, exception_reason = ?, exception_code = ?, is_overdue = ?
		WHERE id = ?
	`, toStatus, newHandler, newHandlerRole, newVersion, time.Now(),
		exceptionReason, exceptionCode, 0, id)
	if err != nil {
		tx.Rollback()
		http.Error(w, `{"error":"failed to update billing change"}`, http.StatusInternalServerError)
		return
	}

	if err := createProcessingRecord(tx, id, action, bc.Status, toStatus, userID, models.Role(userRole), req.Comments, newVersion, 3600); err != nil {
		tx.Rollback()
		http.Error(w, `{"error":"failed to create processing record"}`, http.StatusInternalServerError)
		return
	}

	auditRemarks := "核验通过，已推送至运营经理复核"
	if !req.Pass {
		auditRemarks = "核验失败，退回站点值班员补正: " + req.Comments
	}
	if err := createAuditTrail(tx, id, action, toStatus, userID, models.Role(userRole), auditRemarks, r.RemoteAddr); err != nil {
		tx.Rollback()
		http.Error(w, `{"error":"failed to create audit trail"}`, http.StatusInternalServerError)
		return
	}

	if !req.Pass {
		if err := createExceptionReason(tx, id, "evidence", exceptionCode, req.Comments, toStatus, userID); err != nil {
			tx.Rollback()
			http.Error(w, `{"error":"failed to create exception reason"}`, http.StatusInternalServerError)
			return
		}
	}

	if expStatus == "expired" {
		if err := createExceptionReason(tx, id, "timeout", expCode, "处理超时", toStatus, userID); err != nil {
			tx.Rollback()
			http.Error(w, `{"error":"failed to create exception reason"}`, http.StatusInternalServerError)
			return
		}
	}

	if err := tx.Commit(); err != nil {
		http.Error(w, `{"error":"failed to commit transaction"}`, http.StatusInternalServerError)
		return
	}

	bc.Status = toStatus
	bc.Version = newVersion
	bc.CurrentHandler = newHandler
	bc.CurrentHandlerRole = newHandlerRole
	bc.CurrentHandlerName = newHandlerName

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":        true,
		"billing_change": bc,
		"message":        "核验操作成功",
	})
}

func ReviewBillingChange(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	userID, _ := middleware.GetUserIDFromContext(r.Context())
	userRole, _ := middleware.GetUserRoleFromContext(r.Context())

	var req ReviewRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
		return
	}

	var bc models.BillingChange
	err := models.DB.QueryRow(`
		SELECT id, status, current_handler, current_handler_role, version, order_no, created_by
		FROM billing_changes WHERE id = ?
	`, id).Scan(&bc.ID, &bc.Status, &bc.CurrentHandler, &bc.CurrentHandlerRole, &bc.Version, &bc.OrderNo, &bc.CreatedBy)
	if err != nil {
		http.Error(w, `{"error":"billing change not found"}`, http.StatusNotFound)
		return
	}

	if err := checkHandler(&bc, userID); err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusForbidden)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   err.(*ValidationError),
		})
		return
	}

	if err := checkVersion(&bc, req.Version); err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusConflict)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   err.(*ValidationError),
		})
		return
	}

	if err := checkDuplicateProcessing(id, "review"); err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusTooManyRequests)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   err.(*ValidationError),
		})
		return
	}

	var toStatus models.BillingStatus
	var action string
	if req.Pass {
		toStatus = models.StatusCompleted
		action = "review_pass"
	} else {
		toStatus = models.StatusReviewFail
		action = "review_fail"
	}

	if err := validateStatusTransition(bc.Status, toStatus, models.Role(userRole)); err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusForbidden)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   err.(*ValidationError),
		})
		return
	}

	tx, err := models.DB.Begin()
	if err != nil {
		http.Error(w, `{"error":"failed to start transaction"}`, http.StatusInternalServerError)
		return
	}

	newVersion := bc.Version + 1
	newHandler := bc.CreatedBy
	newHandlerRole := models.RoleStationAttendant
	newHandlerName := getUserName(newHandler)

	if !req.Pass {
		newHandler, newHandlerName = getUserByRole(string(models.RoleMaintenanceEng))
		newHandlerRole = models.RoleMaintenanceEng
	}

	_, err = tx.Exec(`
		UPDATE billing_changes 
		SET status = ?, current_handler = ?, current_handler_role = ?, 
		    version = ?, updated_at = ?, exception_reason = ?, exception_code = ?
		WHERE id = ?
	`, toStatus, newHandler, newHandlerRole, newVersion, time.Now(),
		"", "", id)
	if err != nil {
		tx.Rollback()
		http.Error(w, `{"error":"failed to update billing change"}`, http.StatusInternalServerError)
		return
	}

	processingAction := "review"
	if !req.Pass {
		processingAction = "review_fail"
	}
	if err := createProcessingRecord(tx, id, processingAction, bc.Status, toStatus, userID, models.Role(userRole), req.Comments, newVersion, 7200); err != nil {
		tx.Rollback()
		http.Error(w, `{"error":"failed to create processing record"}`, http.StatusInternalServerError)
		return
	}

	auditRemarks := "复核通过，归档完成"
	if !req.Pass {
		auditRemarks = "复核不通过: " + req.Comments
	}
	if err := createAuditTrail(tx, id, action, toStatus, userID, models.Role(userRole), auditRemarks, r.RemoteAddr); err != nil {
		tx.Rollback()
		http.Error(w, `{"error":"failed to create audit trail"}`, http.StatusInternalServerError)
		return
	}

	if !req.Pass {
		if err := createExceptionReason(tx, id, "review", "REVIEW_REJECTED", req.Comments, toStatus, userID); err != nil {
			tx.Rollback()
			http.Error(w, `{"error":"failed to create exception reason"}`, http.StatusInternalServerError)
			return
		}

		_, err = tx.Exec(`
			UPDATE billing_changes 
			SET exception_reason = ?, exception_code = ?, version = ?
			WHERE id = ?
		`, req.Comments, "REVIEW_REJECTED", newVersion, id)
		if err != nil {
			tx.Rollback()
			http.Error(w, `{"error":"failed to update exception info"}`, http.StatusInternalServerError)
			return
		}
	}

	if err := tx.Commit(); err != nil {
		http.Error(w, `{"error":"failed to commit transaction"}`, http.StatusInternalServerError)
		return
	}

	bc.Status = toStatus
	bc.Version = newVersion
	bc.CurrentHandler = newHandler
	bc.CurrentHandlerRole = newHandlerRole
	bc.CurrentHandlerName = newHandlerName

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":        true,
		"billing_change": bc,
		"message":        "复核操作成功",
	})
}

func ReturnBillingChange(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	userID, _ := middleware.GetUserIDFromContext(r.Context())
	userRole, _ := middleware.GetUserRoleFromContext(r.Context())

	var req ReturnRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
		return
	}

	var bc models.BillingChange
	err := models.DB.QueryRow(`
		SELECT id, status, current_handler, current_handler_role, version, order_no, created_by
		FROM billing_changes WHERE id = ?
	`, id).Scan(&bc.ID, &bc.Status, &bc.CurrentHandler, &bc.CurrentHandlerRole, &bc.Version, &bc.OrderNo, &bc.CreatedBy)
	if err != nil {
		http.Error(w, `{"error":"billing change not found"}`, http.StatusNotFound)
		return
	}

	if err := checkHandler(&bc, userID); err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusForbidden)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   err.(*ValidationError),
		})
		return
	}

	if err := checkVersion(&bc, req.Version); err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusConflict)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   err.(*ValidationError),
		})
		return
	}

	var toStatus models.BillingStatus
	if bc.Status == models.StatusVerifyFail {
		toStatus = models.StatusToVerify
	} else if bc.Status == models.StatusReviewFail {
		toStatus = models.StatusToReview
	} else {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error": &ValidationError{
				Code:    "INVALID_RETURN_STATUS",
				Message: "当前状态不支持退回补正",
			},
		})
		return
	}

	if err := validateStatusTransition(bc.Status, toStatus, models.Role(userRole)); err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusForbidden)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   err.(*ValidationError),
		})
		return
	}

	tx, err := models.DB.Begin()
	if err != nil {
		http.Error(w, `{"error":"failed to start transaction"}`, http.StatusInternalServerError)
		return
	}

	newVersion := bc.Version + 1
	var newHandler string
	var newHandlerRole models.Role

	if bc.Status == models.StatusVerifyFail {
		newHandler, _ = getUserByRole(string(models.RoleMaintenanceEng))
		newHandlerRole = models.RoleMaintenanceEng
	} else {
		newHandler, _ = getUserByRole(string(models.RoleOperationManager))
		newHandlerRole = models.RoleOperationManager
	}

	_, err = tx.Exec(`
		UPDATE billing_changes 
		SET status = ?, current_handler = ?, current_handler_role = ?, 
		    version = ?, updated_at = ?, exception_reason = ?, exception_code = ?
		WHERE id = ?
	`, toStatus, newHandler, newHandlerRole, newVersion, time.Now(),
		"", "", id)
	if err != nil {
		tx.Rollback()
		http.Error(w, `{"error":"failed to update billing change"}`, http.StatusInternalServerError)
		return
	}

	if err := createProcessingRecord(tx, id, "return", bc.Status, toStatus, userID, models.Role(userRole), req.Comments, newVersion, 1800); err != nil {
		tx.Rollback()
		http.Error(w, `{"error":"failed to create processing record"}`, http.StatusInternalServerError)
		return
	}

	if err := createAuditTrail(tx, id, "return_correction", toStatus, userID, models.Role(userRole), "退回补正: "+req.Comments, r.RemoteAddr); err != nil {
		tx.Rollback()
		http.Error(w, `{"error":"failed to create audit trail"}`, http.StatusInternalServerError)
		return
	}

	_, err = tx.Exec(`
		UPDATE exception_reasons 
		SET is_resolved = 1, resolution = ?, resolved_at = ?
		WHERE billing_change_id = ? AND is_resolved = 0
	`, "已补充材料并重新提交", time.Now(), id)
	if err != nil {
		tx.Rollback()
		http.Error(w, `{"error":"failed to resolve exception"}`, http.StatusInternalServerError)
		return
	}

	if err := tx.Commit(); err != nil {
		http.Error(w, `{"error":"failed to commit transaction"}`, http.StatusInternalServerError)
		return
	}

	bc.Status = toStatus
	bc.Version = newVersion
	bc.CurrentHandler = newHandler
	bc.CurrentHandlerRole = newHandlerRole
	bc.CurrentHandlerName = getUserName(newHandler)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":        true,
		"billing_change": bc,
		"message":        "退回补正成功",
	})
}
