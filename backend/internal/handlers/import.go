package handlers

import (
	"encoding/json"
	"net/http"
	"strconv"

	"official-doc-system/internal/database"
	"official-doc-system/internal/models"

	"github.com/go-chi/chi/v5"
)

type ImportHandler struct{}

func NewImportHandler() *ImportHandler {
	return &ImportHandler{}
}

func (h *ImportHandler) ListBatches(w http.ResponseWriter, r *http.Request) {
	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	pageSize, _ := strconv.Atoi(r.URL.Query().Get("page_size"))

	if page <= 0 {
		page = 1
	}
	if pageSize <= 0 {
		pageSize = 10
	}
	offset := (page - 1) * pageSize

	rows, err := database.DB.Query(
		"SELECT id, batch_no, file_name, total_count, success_count, fail_count, imported_by, imported_at, status FROM import_batches ORDER BY imported_at DESC LIMIT ? OFFSET ?",
		pageSize, offset,
	)
	if err != nil {
		http.Error(w, "查询失败", http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	var batches []*models.ImportBatch
	for rows.Next() {
		b := &models.ImportBatch{}
		var importedBy interface{}
		rows.Scan(&b.ID, &b.BatchNo, &b.FileName, &b.TotalCount, &b.SuccessCount, &b.FailCount, &importedBy, &b.ImportedAt, &b.Status)
		batches = append(batches, b)
	}

	var total int64
	database.DB.QueryRow("SELECT COUNT(*) FROM import_batches").Scan(&total)

	result := map[string]interface{}{
		"list":  batches,
		"total": total,
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(result)
}

func (h *ImportHandler) GetBatch(w http.ResponseWriter, r *http.Request) {
	idStr := chi.URLParam(r, "id")
	batchID, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		http.Error(w, "无效的ID", http.StatusBadRequest)
		return
	}

	batch := &models.ImportBatch{}
	var importedBy interface{}
	err = database.DB.QueryRow(
		"SELECT id, batch_no, file_name, total_count, success_count, fail_count, imported_by, imported_at, status FROM import_batches WHERE id = ?",
		batchID,
	).Scan(&batch.ID, &batch.BatchNo, &batch.FileName, &batch.TotalCount, &batch.SuccessCount, &batch.FailCount, &importedBy, &batch.ImportedAt, &batch.Status)
	if err != nil {
		http.Error(w, "批次不存在", http.StatusNotFound)
		return
	}

	rows, err := database.DB.Query(
		"SELECT id, batch_id, row_number, doc_no, title, status, fail_reason, is_duplicate, doc_id FROM import_records WHERE batch_id = ? ORDER BY row_number",
		batchID,
	)
	if err != nil {
		http.Error(w, "查询失败", http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	var records []*models.ImportRecord
	for rows.Next() {
		rec := &models.ImportRecord{}
		var isDup int
		var docID interface{}
		rows.Scan(&rec.ID, &rec.BatchID, &rec.RowNumber, &rec.DocNo, &rec.Title, &rec.Status, &rec.FailReason, &isDup, &docID)
		rec.IsDuplicate = isDup == 1
		if id, ok := docID.(int64); ok {
			rec.DocID = id
		}
		records = append(records, rec)
	}

	result := map[string]interface{}{
		"batch":   batch,
		"records": records,
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(result)
}

func (h *ImportHandler) AuditLogs(w http.ResponseWriter, r *http.Request) {
	docIDStr := r.URL.Query().Get("doc_id")
	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	pageSize, _ := strconv.Atoi(r.URL.Query().Get("page_size"))

	if page <= 0 {
		page = 1
	}
	if pageSize <= 0 {
		pageSize = 20
	}
	offset := (page - 1) * pageSize

	var logs []*models.AuditLog
	var total int64

	if docIDStr != "" {
		docID, _ := strconv.ParseInt(docIDStr, 10, 64)
		rows, err := database.DB.Query(
			"SELECT id, doc_id, action, old_status, new_status, user_id, user_name, user_role, remark, created_at FROM audit_logs WHERE doc_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?",
			docID, pageSize, offset,
		)
		if err != nil {
			http.Error(w, "查询失败", http.StatusInternalServerError)
			return
		}
		defer rows.Close()

		for rows.Next() {
			log := &models.AuditLog{}
			var docID, userID interface{}
			var oldStatus, newStatus, userName, userRole, remark interface{}
			rows.Scan(&log.ID, &docID, &log.Action, &oldStatus, &newStatus, &userID, &userName, &userRole, &remark, &log.CreatedAt)
			if d, ok := docID.(int64); ok {
				log.DocID = d
			}
			if u, ok := userID.(int64); ok {
				log.UserID = u
			}
			if s, ok := oldStatus.(string); ok {
				log.OldStatus = s
			}
			if s, ok := newStatus.(string); ok {
				log.NewStatus = s
			}
			if n, ok := userName.(string); ok {
				log.UserName = n
			}
			if r, ok := userRole.(string); ok {
				log.UserRole = r
			}
			if r, ok := remark.(string); ok {
				log.Remark = r
			}
			logs = append(logs, log)
		}

		database.DB.QueryRow("SELECT COUNT(*) FROM audit_logs WHERE doc_id = ?", docID).Scan(&total)
	} else {
		rows, err := database.DB.Query(
			"SELECT id, doc_id, action, old_status, new_status, user_id, user_name, user_role, remark, created_at FROM audit_logs ORDER BY created_at DESC LIMIT ? OFFSET ?",
			pageSize, offset,
		)
		if err != nil {
			http.Error(w, "查询失败", http.StatusInternalServerError)
			return
		}
		defer rows.Close()

		for rows.Next() {
			log := &models.AuditLog{}
			var docID, userID interface{}
			var oldStatus, newStatus, userName, userRole, remark interface{}
			rows.Scan(&log.ID, &docID, &log.Action, &oldStatus, &newStatus, &userID, &userName, &userRole, &remark, &log.CreatedAt)
			if d, ok := docID.(int64); ok {
				log.DocID = d
			}
			if u, ok := userID.(int64); ok {
				log.UserID = u
			}
			if s, ok := oldStatus.(string); ok {
				log.OldStatus = s
			}
			if s, ok := newStatus.(string); ok {
				log.NewStatus = s
			}
			if n, ok := userName.(string); ok {
				log.UserName = n
			}
			if r, ok := userRole.(string); ok {
				log.UserRole = r
			}
			if r, ok := remark.(string); ok {
				log.Remark = r
			}
			logs = append(logs, log)
		}

		database.DB.QueryRow("SELECT COUNT(*) FROM audit_logs").Scan(&total)
	}

	result := map[string]interface{}{
		"list":  logs,
		"total": total,
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(result)
}
