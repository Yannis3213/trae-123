package handler

import (
	"net/http"
	"strconv"

	"batch-order-system/internal/model"

	"github.com/go-chi/chi/v5"
)

func (h *Handler) ListProcessingRecords(w http.ResponseWriter, r *http.Request) {
	orderID := r.URL.Query().Get("order_id")
	if orderID == "" {
		h.jsonError(w, http.StatusBadRequest, "order_id is required")
		return
	}

	rows, err := h.DB.Query(
		"SELECT id, order_id, action, operator_id, operator_name, opinion, remark, created_at FROM processing_records WHERE order_id = ? ORDER BY created_at DESC",
		orderID,
	)
	if err != nil {
		h.jsonError(w, http.StatusInternalServerError, err.Error())
		return
	}
	defer rows.Close()

	records := []model.ProcessingRecord{}
	for rows.Next() {
		var rec model.ProcessingRecord
		rows.Scan(&rec.ID, &rec.OrderID, &rec.Action, &rec.OperatorID, &rec.OperatorName, &rec.Opinion, &rec.Remark, &rec.CreatedAt)
		records = append(records, rec)
	}
	h.jsonOK(w, records)
}

func (h *Handler) CreateProcessingRecord(w http.ResponseWriter, r *http.Request) {
	var rec model.ProcessingRecord
	if err := h.readJSON(r, &rec); err != nil {
		h.jsonError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	username, _ := h.getContextUser(r)
	rec.OperatorID = h.getUserID(username)
	rec.OperatorName = h.getUserDisplayName(username)

	result, err := h.DB.Exec(
		"INSERT INTO processing_records (order_id, action, operator_id, operator_name, opinion, remark) VALUES (?, ?, ?, ?, ?, ?)",
		rec.OrderID, rec.Action, rec.OperatorID, rec.OperatorName, rec.Opinion, rec.Remark,
	)
	if err != nil {
		h.jsonError(w, http.StatusInternalServerError, err.Error())
		return
	}

	id, _ := result.LastInsertId()
	h.jsonOK(w, map[string]interface{}{"id": id})
}

func (h *Handler) ListSampleArchives(w http.ResponseWriter, r *http.Request) {
	orderID := r.URL.Query().Get("order_id")
	if orderID == "" {
		h.jsonError(w, http.StatusBadRequest, "order_id is required")
		return
	}

	rows, err := h.DB.Query(
		"SELECT id, order_id, sample_no, sample_name, archive_location, archived_by, archived_at, remark FROM sample_archives WHERE order_id = ? ORDER BY archived_at DESC",
		orderID,
	)
	if err != nil {
		h.jsonError(w, http.StatusInternalServerError, err.Error())
		return
	}
	defer rows.Close()

	archives := []model.SampleArchive{}
	for rows.Next() {
		var a model.SampleArchive
		rows.Scan(&a.ID, &a.OrderID, &a.SampleNo, &a.SampleName, &a.ArchiveLocation, &a.ArchivedBy, &a.ArchivedAt, &a.Remark)
		archives = append(archives, a)
	}
	h.jsonOK(w, archives)
}

func (h *Handler) CreateSampleArchive(w http.ResponseWriter, r *http.Request) {
	var a model.SampleArchive
	if err := h.readJSON(r, &a); err != nil {
		h.jsonError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	username, _ := h.getContextUser(r)
	a.ArchivedBy = h.getUserID(username)

	result, err := h.DB.Exec(
		"INSERT INTO sample_archives (order_id, sample_no, sample_name, archive_location, archived_by, remark) VALUES (?, ?, ?, ?, ?, ?)",
		a.OrderID, a.SampleNo, a.SampleName, a.ArchiveLocation, a.ArchivedBy, a.Remark,
	)
	if err != nil {
		h.jsonError(w, http.StatusInternalServerError, err.Error())
		return
	}

	id, _ := result.LastInsertId()
	h.jsonOK(w, map[string]interface{}{"id": id})
}

func (h *Handler) ListAuditTrail(w http.ResponseWriter, r *http.Request) {
	orderID := r.URL.Query().Get("order_id")
	if orderID == "" {
		h.jsonError(w, http.StatusBadRequest, "order_id is required")
		return
	}

	rows, err := h.DB.Query(
		"SELECT id, order_id, action, from_status, to_status, operator_id, operator_name, operator_role, detail, exception_reason, created_at FROM audit_trail WHERE order_id = ? ORDER BY created_at DESC",
		orderID,
	)
	if err != nil {
		h.jsonError(w, http.StatusInternalServerError, err.Error())
		return
	}
	defer rows.Close()

	trails := []model.AuditTrail{}
	for rows.Next() {
		var t model.AuditTrail
		rows.Scan(&t.ID, &t.OrderID, &t.Action, &t.FromStatus, &t.ToStatus, &t.OperatorID, &t.OperatorName, &t.OperatorRole, &t.Detail, &t.ExceptionReason, &t.CreatedAt)
		trails = append(trails, t)
	}
	h.jsonOK(w, trails)
}

func (h *Handler) ListNotifications(w http.ResponseWriter, r *http.Request) {
	username, _ := h.getContextUser(r)
	userID := h.getUserID(username)

	rows, err := h.DB.Query(
		"SELECT id, user_id, title, content, type, related_order_id, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC",
		userID,
	)
	if err != nil {
		h.jsonError(w, http.StatusInternalServerError, err.Error())
		return
	}
	defer rows.Close()

	notifs := []model.Notification{}
	for rows.Next() {
		var n model.Notification
		var isRead int
		rows.Scan(&n.ID, &n.UserID, &n.Title, &n.Content, &n.Type, &n.RelatedOrderID, &isRead, &n.CreatedAt)
		n.IsRead = isRead == 1
		notifs = append(notifs, n)
	}
	h.jsonOK(w, notifs)
}

func (h *Handler) MarkNotificationRead(w http.ResponseWriter, r *http.Request) {
	id, _ := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	_, err := h.DB.Exec("UPDATE notifications SET is_read = 1 WHERE id = ?", id)
	if err != nil {
		h.jsonError(w, http.StatusInternalServerError, err.Error())
		return
	}
	h.jsonOK(w, map[string]interface{}{"id": id})
}

func (h *Handler) GetOverview(w http.ResponseWriter, r *http.Request) {
	var stats model.StatsOverview
	h.DB.QueryRow("SELECT COUNT(*) FROM batch_orders").Scan(&stats.Total)
	h.DB.QueryRow("SELECT COUNT(*) FROM batch_orders WHERE status = 'draft'").Scan(&stats.DraftCount)
	h.DB.QueryRow("SELECT COUNT(*) FROM batch_orders WHERE status = 'pending_review'").Scan(&stats.PendingReviewCount)
	h.DB.QueryRow("SELECT COUNT(*) FROM batch_orders WHERE status = 'archived'").Scan(&stats.ArchivedCount)
	h.DB.QueryRow("SELECT COUNT(*) FROM batch_orders WHERE is_overdue = 1").Scan(&stats.OverdueCount)
	h.jsonOK(w, stats)
}

func (h *Handler) GetByStatus(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Query("SELECT status, COUNT(*) as count FROM batch_orders GROUP BY status")
	if err != nil {
		h.jsonError(w, http.StatusInternalServerError, err.Error())
		return
	}
	defer rows.Close()

	result := []model.StatusBreakdown{}
	for rows.Next() {
		var sb model.StatusBreakdown
		rows.Scan(&sb.Status, &sb.Count)
		result = append(result, sb)
	}
	h.jsonOK(w, result)
}

func (h *Handler) GetByMonth(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Query("SELECT strftime('%Y-%m', created_at) as month, COUNT(*) as count FROM batch_orders GROUP BY month ORDER BY month DESC")
	if err != nil {
		h.jsonError(w, http.StatusInternalServerError, err.Error())
		return
	}
	defer rows.Close()

	result := []model.MonthBreakdown{}
	for rows.Next() {
		var mb model.MonthBreakdown
		rows.Scan(&mb.Month, &mb.Count)
		result = append(result, mb)
	}
	h.jsonOK(w, result)
}

func (h *Handler) CreateAuditTrailEntry(w http.ResponseWriter, r *http.Request) {
	var t model.AuditTrail
	if err := h.readJSON(r, &t); err != nil {
		h.jsonError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	username, role := h.getContextUser(r)
	t.OperatorID = h.getUserID(username)
	t.OperatorName = h.getUserDisplayName(username)
	t.OperatorRole = role

	result, err := h.DB.Exec(
		`INSERT INTO audit_trail (order_id, action, from_status, to_status, operator_id, operator_name, operator_role, detail, exception_reason)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		t.OrderID, t.Action, t.FromStatus, t.ToStatus, t.OperatorID, t.OperatorName, t.OperatorRole, t.Detail, t.ExceptionReason,
	)
	if err != nil {
		h.jsonError(w, http.StatusInternalServerError, err.Error())
		return
	}

	id, _ := result.LastInsertId()
	h.jsonOK(w, map[string]interface{}{"id": id})
}
