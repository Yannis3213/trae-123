package handlers

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"official-doc-system/internal/database"
	"official-doc-system/internal/middleware"
	"official-doc-system/internal/models"

	"github.com/go-chi/chi/v5"
)

type DocHandler struct{}

func NewDocHandler() *DocHandler {
	return &DocHandler{}
}

func (h *DocHandler) List(w http.ResponseWriter, r *http.Request) {
	status := r.URL.Query().Get("status")
	keyword := r.URL.Query().Get("keyword")
	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	pageSize, _ := strconv.Atoi(r.URL.Query().Get("page_size"))

	if page <= 0 {
		page = 1
	}
	if pageSize <= 0 {
		pageSize = 10
	}
	offset := (page - 1) * pageSize

	query := "SELECT id, doc_no, title, doc_type, applicant, patent_no, status, priority, due_date, import_batch_id, import_source, registered_by, registered_at, accepted_by, accepted_at, verified_by, verified_at, exception_reason, is_overdue, correction_count, remark, created_at, updated_at FROM official_documents WHERE 1=1"
	countQuery := "SELECT COUNT(*) FROM official_documents WHERE 1=1"
	statsQuery := `SELECT 
		SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_count,
		SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) as accepted_count,
		SUM(CASE WHEN status = 'verified' THEN 1 ELSE 0 END) as verified_count,
		SUM(CASE WHEN is_overdue = 1 THEN 1 ELSE 0 END) as overdue_count
		FROM official_documents WHERE 1=1`

	var args []interface{}
	var countArgs []interface{}
	var statsArgs []interface{}

	if status != "" && status != "all" {
		query += " AND status = ?"
		countQuery += " AND status = ?"
		statsQuery += " AND status = ?"
		args = append(args, status)
		countArgs = append(countArgs, status)
		statsArgs = append(statsArgs, status)
	}

	if keyword != "" {
		query += " AND (doc_no LIKE ? OR title LIKE ? OR applicant LIKE ? OR patent_no LIKE ?)"
		countQuery += " AND (doc_no LIKE ? OR title LIKE ? OR applicant LIKE ? OR patent_no LIKE ?)"
		statsQuery += " AND (doc_no LIKE ? OR title LIKE ? OR applicant LIKE ? OR patent_no LIKE ?)"
		kw := "%" + keyword + "%"
		args = append(args, kw, kw, kw, kw)
		countArgs = append(countArgs, kw, kw, kw, kw)
		statsArgs = append(statsArgs, kw, kw, kw, kw)
	}

	query += " ORDER BY created_at DESC LIMIT ? OFFSET ?"
	args = append(args, pageSize, offset)

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		http.Error(w, "查询失败: "+err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	var docs []*models.OfficialDocument
	for rows.Next() {
		doc := &models.OfficialDocument{}
		var dueDate, registeredAt, acceptedAt, verifiedAt sql.NullTime
		var registeredBy, acceptedBy, verifiedBy sql.NullInt64
		var importBatchID sql.NullInt64
		var exceptionReason, importSource, remark sql.NullString
		var isOverdue int

		err := rows.Scan(
			&doc.ID, &doc.DocNo, &doc.Title, &doc.DocType, &doc.Applicant, &doc.PatentNo,
			&doc.Status, &doc.Priority, &dueDate, &importBatchID, &importSource,
			&registeredBy, &registeredAt, &acceptedBy, &acceptedAt, &verifiedBy, &verifiedAt,
			&exceptionReason, &isOverdue, &doc.CorrectionCount, &remark, &doc.CreatedAt, &doc.UpdatedAt,
		)
		if err != nil {
			continue
		}
		if dueDate.Valid {
			doc.DueDate = dueDate.Time
		}
		if registeredAt.Valid {
			doc.RegisteredAt = registeredAt.Time
		}
		if acceptedAt.Valid {
			doc.AcceptedAt = acceptedAt.Time
		}
		if verifiedAt.Valid {
			doc.VerifiedAt = verifiedAt.Time
		}
		if registeredBy.Valid {
			doc.RegisteredBy = registeredBy.Int64
		}
		if acceptedBy.Valid {
			doc.AcceptedBy = acceptedBy.Int64
		}
		if verifiedBy.Valid {
			doc.VerifiedBy = verifiedBy.Int64
		}
		if importBatchID.Valid {
			doc.ImportBatchID = importBatchID.Int64
		}
		if exceptionReason.Valid {
			doc.ExceptionReason = exceptionReason.String
		}
		if importSource.Valid {
			doc.ImportSource = importSource.String
		}
		if remark.Valid {
			doc.Remark = remark.String
		}
		doc.IsOverdue = isOverdue == 1

		docs = append(docs, doc)
	}

	var total int64
	database.DB.QueryRow(countQuery, countArgs...).Scan(&total)

	var stats models.DocStats
	database.DB.QueryRow(statsQuery, statsArgs...).Scan(
		&stats.PendingCount, &stats.AcceptedCount, &stats.VerifiedCount, &stats.OverdueCount,
	)

	resp := models.DocListResponse{
		List:  docs,
		Total: total,
		Stats: &stats,
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(resp)
}

func (h *DocHandler) Get(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		http.Error(w, "无效的ID", http.StatusBadRequest)
		return
	}

	doc := &models.OfficialDocument{}
	var dueDate, registeredAt, acceptedAt, verifiedAt sql.NullTime
	var registeredBy, acceptedBy, verifiedBy sql.NullInt64
	var importBatchID sql.NullInt64
	var exceptionReason, importSource, remark sql.NullString
	var isOverdue int

	err = database.DB.QueryRow(
		`SELECT id, doc_no, title, doc_type, applicant, patent_no, status, priority, due_date,
		import_batch_id, import_source, registered_by, registered_at, accepted_by, accepted_at,
		verified_by, verified_at, exception_reason, is_overdue, correction_count, remark,
		created_at, updated_at FROM official_documents WHERE id = ?`,
		id,
	).Scan(
		&doc.ID, &doc.DocNo, &doc.Title, &doc.DocType, &doc.Applicant, &doc.PatentNo,
		&doc.Status, &doc.Priority, &dueDate, &importBatchID, &importSource,
		&registeredBy, &registeredAt, &acceptedBy, &acceptedAt, &verifiedBy, &verifiedAt,
		&exceptionReason, &isOverdue, &doc.CorrectionCount, &remark, &doc.CreatedAt, &doc.UpdatedAt,
	)

	if err == sql.ErrNoRows {
		http.Error(w, "官文处理单不存在", http.StatusNotFound)
		return
	}
	if err != nil {
		http.Error(w, "查询失败", http.StatusInternalServerError)
		return
	}

	if dueDate.Valid {
		doc.DueDate = dueDate.Time
	}
	if registeredAt.Valid {
		doc.RegisteredAt = registeredAt.Time
	}
	if acceptedAt.Valid {
		doc.AcceptedAt = acceptedAt.Time
	}
	if verifiedAt.Valid {
		doc.VerifiedAt = verifiedAt.Time
	}
	if registeredBy.Valid {
		doc.RegisteredBy = registeredBy.Int64
	}
	if acceptedBy.Valid {
		doc.AcceptedBy = acceptedBy.Int64
	}
	if verifiedBy.Valid {
		doc.VerifiedBy = verifiedBy.Int64
	}
	if importBatchID.Valid {
		doc.ImportBatchID = importBatchID.Int64
	}
	if exceptionReason.Valid {
		doc.ExceptionReason = exceptionReason.String
	}
	if importSource.Valid {
		doc.ImportSource = importSource.String
	}
	if remark.Valid {
		doc.Remark = remark.String
	}
	doc.IsOverdue = isOverdue == 1

	evidences, _ := h.getEvidences(id)
	if evidences == nil {
		evidences = []*models.DocEvidence{}
	}

	auditLogs, _ := h.getAuditLogs(id)
	if auditLogs == nil {
		auditLogs = []*models.AuditLog{}
	}

	fieldDiffs, _ := h.getFieldDiffs(id)
	if fieldDiffs == nil {
		fieldDiffs = []*models.FieldDiff{}
	}

	receipts, _ := h.getReceipts(id)
	if receipts == nil {
		receipts = []*models.ActionReceipt{}
	}

	result := map[string]interface{}{
		"document":    doc,
		"evidences":   evidences,
		"audit_logs":  auditLogs,
		"field_diffs": fieldDiffs,
		"receipts":    receipts,
		"stats":       h.getCurrentStats(),
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(result)
}

func (h *DocHandler) getEvidences(docID int64) ([]*models.DocEvidence, error) {
	rows, err := database.DB.Query(
		"SELECT id, doc_id, file_name, file_type, file_size, uploaded_by, uploaded_at FROM doc_evidences WHERE doc_id = ? ORDER BY uploaded_at DESC",
		docID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var evidences []*models.DocEvidence
	for rows.Next() {
		e := &models.DocEvidence{}
		var uploadedBy sql.NullInt64
		rows.Scan(&e.ID, &e.DocID, &e.FileName, &e.FileType, &e.FileSize, &uploadedBy, &e.UploadedAt)
		if uploadedBy.Valid {
			e.UploadedBy = uploadedBy.Int64
		}
		evidences = append(evidences, e)
	}
	return evidences, nil
}

func (h *DocHandler) getAuditLogs(docID int64) ([]*models.AuditLog, error) {
	rows, err := database.DB.Query(
		"SELECT id, doc_id, action, old_status, new_status, user_id, user_name, user_role, remark, created_at FROM audit_logs WHERE doc_id = ? ORDER BY created_at DESC",
		docID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var logs []*models.AuditLog
	for rows.Next() {
		log := &models.AuditLog{}
		var userID sql.NullInt64
		var userName, userRole, oldStatus, newStatus, remark sql.NullString
		rows.Scan(&log.ID, &log.DocID, &log.Action, &oldStatus, &newStatus, &userID, &userName, &userRole, &remark, &log.CreatedAt)
		if userID.Valid {
			log.UserID = userID.Int64
		}
		if userName.Valid {
			log.UserName = userName.String
		}
		if userRole.Valid {
			log.UserRole = userRole.String
		}
		if oldStatus.Valid {
			log.OldStatus = oldStatus.String
		}
		if newStatus.Valid {
			log.NewStatus = newStatus.String
		}
		if remark.Valid {
			log.Remark = remark.String
		}
		logs = append(logs, log)
	}
	return logs, nil
}

func (h *DocHandler) getFieldDiffs(docID int64) ([]*models.FieldDiff, error) {
	rows, err := database.DB.Query(
		"SELECT id, doc_id, field, field_cn, old_value, new_value, source, detected_at FROM field_diffs WHERE doc_id = ? ORDER BY detected_at DESC",
		docID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var diffs []*models.FieldDiff
	for rows.Next() {
		d := &models.FieldDiff{}
		var oldValue, newValue, source sql.NullString
		rows.Scan(&d.ID, &d.DocID, &d.Field, &d.FieldCN, &oldValue, &newValue, &source, &d.DetectedAt)
		if oldValue.Valid {
			d.OldValue = oldValue.String
		}
		if newValue.Valid {
			d.NewValue = newValue.String
		}
		if source.Valid {
			d.Source = source.String
		}
		diffs = append(diffs, d)
	}
	return diffs, nil
}

func (h *DocHandler) getCurrentStats() *models.DocStats {
	var stats models.DocStats
	database.DB.QueryRow(`
		SELECT 
			COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_count,
			COUNT(CASE WHEN status = 'accepted' THEN 1 END) as accepted_count,
			COUNT(CASE WHEN status = 'verified' THEN 1 END) as verified_count,
			COUNT(CASE WHEN is_overdue = 1 THEN 1 END) as overdue_count
		FROM official_documents
	`).Scan(&stats.PendingCount, &stats.AcceptedCount, &stats.VerifiedCount, &stats.OverdueCount)
	return &stats
}

func (h *DocHandler) getDocByID(id int64) (*models.OfficialDocument, error) {
	doc := &models.OfficialDocument{}
	var dueDate, registeredAt, acceptedAt, verifiedAt sql.NullTime
	var registeredBy, acceptedBy, verifiedBy sql.NullInt64
	var importBatchID sql.NullInt64
	var exceptionReason, importSource, remark sql.NullString
	var isOverdue int

	err := database.DB.QueryRow(
		`SELECT id, doc_no, title, doc_type, applicant, patent_no, status, priority, due_date,
		import_batch_id, import_source, registered_by, registered_at, accepted_by, accepted_at,
		verified_by, verified_at, exception_reason, is_overdue, correction_count, remark,
		created_at, updated_at FROM official_documents WHERE id = ?`,
		id,
	).Scan(
		&doc.ID, &doc.DocNo, &doc.Title, &doc.DocType, &doc.Applicant, &doc.PatentNo,
		&doc.Status, &doc.Priority, &dueDate, &importBatchID, &importSource,
		&registeredBy, &registeredAt, &acceptedBy, &acceptedAt, &verifiedBy, &verifiedAt,
		&exceptionReason, &isOverdue, &doc.CorrectionCount, &remark, &doc.CreatedAt, &doc.UpdatedAt,
	)

	if err != nil {
		return nil, err
	}

	if dueDate.Valid {
		doc.DueDate = dueDate.Time
	}
	if registeredAt.Valid {
		doc.RegisteredAt = registeredAt.Time
	}
	if acceptedAt.Valid {
		doc.AcceptedAt = acceptedAt.Time
	}
	if verifiedAt.Valid {
		doc.VerifiedAt = verifiedAt.Time
	}
	if registeredBy.Valid {
		doc.RegisteredBy = registeredBy.Int64
	}
	if acceptedBy.Valid {
		doc.AcceptedBy = acceptedBy.Int64
	}
	if verifiedBy.Valid {
		doc.VerifiedBy = verifiedBy.Int64
	}
	if importBatchID.Valid {
		doc.ImportBatchID = importBatchID.Int64
	}
	if exceptionReason.Valid {
		doc.ExceptionReason = exceptionReason.String
	}
	if importSource.Valid {
		doc.ImportSource = importSource.String
	}
	if remark.Valid {
		doc.Remark = remark.String
	}
	doc.IsOverdue = isOverdue == 1

	return doc, nil
}

func (h *DocHandler) buildActionResponse(docID int64, message string, oldStatus string, receipt *models.ActionReceipt) *models.ActionResponse {
	doc, _ := h.getDocByID(docID)
	evidences, _ := h.getEvidences(docID)
	auditLogs, _ := h.getAuditLogs(docID)
	fieldDiffs, _ := h.getFieldDiffs(docID)
	stats := h.getCurrentStats()

	if evidences == nil {
		evidences = []*models.DocEvidence{}
	}
	if auditLogs == nil {
		auditLogs = []*models.AuditLog{}
	}
	if fieldDiffs == nil {
		fieldDiffs = []*models.FieldDiff{}
	}

	newStatus := ""
	if doc != nil {
		newStatus = string(doc.Status)
	}

	return &models.ActionResponse{
		Status:     "success",
		Message:    message,
		OldStatus:  oldStatus,
		NewStatus:  newStatus,
		Receipt:    receipt,
		Document:   doc,
		Evidences:  evidences,
		AuditLogs:  auditLogs,
		FieldDiffs: fieldDiffs,
		Stats:      stats,
	}
}

func (h *DocHandler) Accept(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		http.Error(w, "无效的ID", http.StatusBadRequest)
		return
	}

	claims := middleware.GetUserFromContext(r.Context())
	if claims == nil {
		http.Error(w, "未授权", http.StatusUnauthorized)
		return
	}

	var currentStatus string
	err = database.DB.QueryRow("SELECT status FROM official_documents WHERE id = ?", id).Scan(&currentStatus)
	if err != nil {
		http.Error(w, "官文处理单不存在", http.StatusNotFound)
		return
	}

	if currentStatus != "pending" {
		http.Error(w, "状态冲突：只有待接单的单据才能接单", http.StatusConflict)
		return
	}

	now := time.Now()
	_, err = database.DB.Exec(
		"UPDATE official_documents SET status = ?, accepted_by = ?, accepted_at = ?, updated_at = ? WHERE id = ?",
		"accepted", claims.UserID, now, now, id,
	)
	if err != nil {
		http.Error(w, "更新失败", http.StatusInternalServerError)
		return
	}

	auditID := h.addAuditLog(id, "accept", currentStatus, "accepted", claims.UserID, claims.Name, claims.Role, "接单办理")
	receipt := h.generateReceipt(id, "accept", currentStatus, "accepted", claims.UserID, claims.Name, claims.Role, "官文处理审核主管接单办理，状态由待接单变更为已接单", auditID)

	resp := h.buildActionResponse(id, "接单成功", currentStatus, receipt)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(resp)
}

func (h *DocHandler) Verify(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		http.Error(w, "无效的ID", http.StatusBadRequest)
		return
	}

	claims := middleware.GetUserFromContext(r.Context())
	if claims == nil {
		http.Error(w, "未授权", http.StatusUnauthorized)
		return
	}

	var currentStatus string
	err = database.DB.QueryRow("SELECT status FROM official_documents WHERE id = ?", id).Scan(&currentStatus)
	if err != nil {
		http.Error(w, "官文处理单不存在", http.StatusNotFound)
		return
	}

	if currentStatus != "accepted" {
		http.Error(w, "状态冲突：只有已接单的单据才能验收通过", http.StatusConflict)
		return
	}

	now := time.Now()
	_, err = database.DB.Exec(
		"UPDATE official_documents SET status = ?, verified_by = ?, verified_at = ?, updated_at = ? WHERE id = ?",
		"verified", claims.UserID, now, now, id,
	)
	if err != nil {
		http.Error(w, "更新失败", http.StatusInternalServerError)
		return
	}

	auditID := h.addAuditLog(id, "verify", currentStatus, "verified", claims.UserID, claims.Name, claims.Role, "复核通过，完成归档")
	receipt := h.generateReceipt(id, "verify", currentStatus, "verified", claims.UserID, claims.Name, claims.Role, "知识产权代理所复核负责人验收通过，状态由已接单变更为验收通过", auditID)

	resp := h.buildActionResponse(id, "验收通过", currentStatus, receipt)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(resp)
}

func (h *DocHandler) RequestCorrection(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		http.Error(w, "无效的ID", http.StatusBadRequest)
		return
	}

	claims := middleware.GetUserFromContext(r.Context())
	if claims == nil {
		http.Error(w, "未授权", http.StatusUnauthorized)
		return
	}

	var req struct {
		Reason string `json:"reason"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "请求参数错误", http.StatusBadRequest)
		return
	}

	var currentStatus string
	var correctionCount int
	err = database.DB.QueryRow("SELECT status, correction_count FROM official_documents WHERE id = ?", id).Scan(&currentStatus, &correctionCount)
	if err != nil {
		http.Error(w, "官文处理单不存在", http.StatusNotFound)
		return
	}

	if currentStatus != "pending" {
		http.Error(w, "状态冲突：只有待接单状态才能发起补正", http.StatusConflict)
		return
	}

	now := time.Now()
	_, err = database.DB.Exec(
		"UPDATE official_documents SET exception_reason = ?, correction_count = correction_count + 1, updated_at = ? WHERE id = ?",
		req.Reason, now, id,
	)
	if err != nil {
		http.Error(w, "更新失败", http.StatusInternalServerError)
		return
	}

	auditID := h.addAuditLog(id, "correction_request", currentStatus, currentStatus, claims.UserID, claims.Name, claims.Role, "发起补正："+req.Reason)
	receipt := h.generateReceipt(id, "correction_request", currentStatus, currentStatus, claims.UserID, claims.Name, claims.Role, "官文处理登记员发起补正："+req.Reason, auditID)

	resp := h.buildActionResponse(id, "补正已发起", currentStatus, receipt)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(resp)
}

func (h *DocHandler) ReturnCorrection(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		http.Error(w, "无效的ID", http.StatusBadRequest)
		return
	}

	claims := middleware.GetUserFromContext(r.Context())
	if claims == nil {
		http.Error(w, "未授权", http.StatusUnauthorized)
		return
	}

	var req struct {
		Reason string `json:"reason"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "请求参数错误", http.StatusBadRequest)
		return
	}

	var currentStatus string
	err = database.DB.QueryRow("SELECT status FROM official_documents WHERE id = ?", id).Scan(&currentStatus)
	if err != nil {
		http.Error(w, "官文处理单不存在", http.StatusNotFound)
		return
	}

	if currentStatus != "accepted" {
		http.Error(w, "状态冲突：只有已接单的单据才能退回补正", http.StatusConflict)
		return
	}

	now := time.Now()
	_, err = database.DB.Exec(
		"UPDATE official_documents SET status = ?, exception_reason = ?, correction_count = correction_count + 1, updated_at = ? WHERE id = ?",
		"pending", req.Reason, now, id,
	)
	if err != nil {
		http.Error(w, "更新失败", http.StatusInternalServerError)
		return
	}

	auditID := h.addAuditLog(id, "return_correction", currentStatus, "pending", claims.UserID, claims.Name, claims.Role, "退回补正："+req.Reason)
	receipt := h.generateReceipt(id, "return_correction", currentStatus, "pending", claims.UserID, claims.Name, claims.Role, "官文处理审核主管退回补正："+req.Reason, auditID)

	resp := h.buildActionResponse(id, "已退回补正", currentStatus, receipt)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(resp)
}

func (h *DocHandler) SubmitCorrection(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		http.Error(w, "无效的ID", http.StatusBadRequest)
		return
	}

	claims := middleware.GetUserFromContext(r.Context())
	if claims == nil {
		http.Error(w, "未授权", http.StatusUnauthorized)
		return
	}

	var currentStatus string
	err = database.DB.QueryRow("SELECT status FROM official_documents WHERE id = ?", id).Scan(&currentStatus)
	if err != nil {
		http.Error(w, "官文处理单不存在", http.StatusNotFound)
		return
	}

	if currentStatus != "pending" {
		http.Error(w, "状态冲突：只有待接单状态才能提交补正材料", http.StatusConflict)
		return
	}

	now := time.Now()
	_, err = database.DB.Exec(
		"UPDATE official_documents SET exception_reason = NULL, updated_at = ? WHERE id = ?",
		now, id,
	)
	if err != nil {
		http.Error(w, "更新失败", http.StatusInternalServerError)
		return
	}

	auditID := h.addAuditLog(id, "correction_submit", currentStatus, currentStatus, claims.UserID, claims.Name, claims.Role, "提交补正材料")
	receipt := h.generateReceipt(id, "correction_submit", currentStatus, currentStatus, claims.UserID, claims.Name, claims.Role, "官文处理登记员提交补正材料", auditID)

	resp := h.buildActionResponse(id, "补正材料已提交", currentStatus, receipt)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(resp)
}

func (h *DocHandler) addAuditLog(docID int64, action, oldStatus, newStatus string, userID int64, userName, userRole, remark string) int64 {
	result, err := database.DB.Exec(
		"INSERT INTO audit_logs (doc_id, action, old_status, new_status, user_id, user_name, user_role, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		docID, action, oldStatus, newStatus, userID, userName, userRole, remark,
	)
	if err != nil {
		return 0
	}
	id, _ := result.LastInsertId()
	return id
}

func (h *DocHandler) generateReceipt(docID int64, action, oldStatus, newStatus string, userID int64, userName, userRole, summary string, auditLogID int64) *models.ActionReceipt {
	var docNo string
	database.DB.QueryRow("SELECT doc_no FROM official_documents WHERE id = ?", docID).Scan(&docNo)

	var count int
	database.DB.QueryRow("SELECT COUNT(*) FROM action_receipts").Scan(&count)

	actionCode := "ACT"
	switch action {
	case "accept":
		actionCode = "JSD"
	case "verify":
		actionCode = "YSD"
	case "correction_request":
		actionCode = "BZD"
	case "return_correction":
		actionCode = "THD"
	case "correction_submit":
		actionCode = "TJD"
	}

	receiptNo := fmt.Sprintf("HZ-%s-%s-%04d", docNo, actionCode, count+1)

	result, err := database.DB.Exec(
		"INSERT INTO action_receipts (receipt_no, doc_id, action, old_status, new_status, handler_id, handler_name, handler_role, summary, audit_log_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
		receiptNo, docID, action, oldStatus, newStatus, userID, userName, userRole, summary, auditLogID,
	)
	if err != nil {
		return nil
	}

	id, _ := result.LastInsertId()

	var createdAt time.Time
	database.DB.QueryRow("SELECT created_at FROM action_receipts WHERE id = ?", id).Scan(&createdAt)

	return &models.ActionReceipt{
		ID:          id,
		ReceiptNo:   receiptNo,
		DocID:       docID,
		Action:      action,
		OldStatus:   oldStatus,
		NewStatus:   newStatus,
		HandlerID:   userID,
		HandlerName: userName,
		HandlerRole: userRole,
		Summary:     summary,
		AuditLogID:  auditLogID,
		CreatedAt:   createdAt,
	}
}

func (h *DocHandler) getReceipts(docID int64) ([]*models.ActionReceipt, error) {
	rows, err := database.DB.Query(
		"SELECT id, receipt_no, doc_id, action, old_status, new_status, handler_id, handler_name, handler_role, summary, audit_log_id, created_at FROM action_receipts WHERE doc_id = ? ORDER BY created_at DESC",
		docID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var receipts []*models.ActionReceipt
	for rows.Next() {
		r := &models.ActionReceipt{}
		if err := rows.Scan(&r.ID, &r.ReceiptNo, &r.DocID, &r.Action, &r.OldStatus, &r.NewStatus, &r.HandlerID, &r.HandlerName, &r.HandlerRole, &r.Summary, &r.AuditLogID, &r.CreatedAt); err != nil {
			continue
		}
		receipts = append(receipts, r)
	}
	return receipts, nil
}

func (h *DocHandler) Stats(w http.ResponseWriter, r *http.Request) {
	var stats models.DocStats
	err := database.DB.QueryRow(`
		SELECT 
			COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_count,
			COUNT(CASE WHEN status = 'accepted' THEN 1 END) as accepted_count,
			COUNT(CASE WHEN status = 'verified' THEN 1 END) as verified_count,
			COUNT(CASE WHEN is_overdue = 1 THEN 1 END) as overdue_count
		FROM official_documents
	`).Scan(&stats.PendingCount, &stats.AcceptedCount, &stats.VerifiedCount, &stats.OverdueCount)

	if err != nil {
		http.Error(w, "查询失败", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(stats)
}
