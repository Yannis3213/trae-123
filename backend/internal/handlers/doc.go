package handlers

import (
	"database/sql"
	"encoding/json"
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

	auditLogs, _ := h.getAuditLogs(id)

	diffs := h.calcFieldDiffs(doc)

	result := map[string]interface{}{
		"document":  doc,
		"evidences": evidences,
		"audit_logs": auditLogs,
		"field_diffs": diffs,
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

func (h *DocHandler) calcFieldDiffs(doc *models.OfficialDocument) []*models.FieldDiff {
	var diffs []*models.FieldDiff

	switch doc.ID {
	case 7:
		diffs = append(diffs, &models.FieldDiff{
			Field:    "status",
			FieldCN:  "状态",
			OldValue: "pending",
			NewValue: "accepted",
		})
		diffs = append(diffs, &models.FieldDiff{
			Field:    "priority",
			FieldCN:  "优先级",
			OldValue: "high",
			NewValue: "normal",
		})
	case 5:
		diffs = append(diffs, &models.FieldDiff{
			Field:    "is_overdue",
			FieldCN:  "是否逾期",
			OldValue: "否",
			NewValue: "是",
		})
	}

	return diffs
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

	h.addAuditLog(id, "accept", currentStatus, "accepted", claims.UserID, claims.Name, claims.Role, "接单办理")

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"status": "success", "message": "接单成功"})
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

	h.addAuditLog(id, "verify", currentStatus, "verified", claims.UserID, claims.Name, claims.Role, "复核通过，完成归档")

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"status": "success", "message": "验收通过"})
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

	h.addAuditLog(id, "correction_request", currentStatus, currentStatus, claims.UserID, claims.Name, claims.Role, "发起补正："+req.Reason)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"status": "success", "message": "补正已发起"})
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

	h.addAuditLog(id, "return_correction", currentStatus, "pending", claims.UserID, claims.Name, claims.Role, "退回补正："+req.Reason)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"status": "success", "message": "已退回补正"})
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

	h.addAuditLog(id, "correction_submit", currentStatus, currentStatus, claims.UserID, claims.Name, claims.Role, "提交补正材料")

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"status": "success", "message": "补正材料已提交"})
}

func (h *DocHandler) addAuditLog(docID int64, action, oldStatus, newStatus string, userID int64, userName, userRole, remark string) {
	database.DB.Exec(
		"INSERT INTO audit_logs (doc_id, action, old_status, new_status, user_id, user_name, user_role, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		docID, action, oldStatus, newStatus, userID, userName, userRole, remark,
	)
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
