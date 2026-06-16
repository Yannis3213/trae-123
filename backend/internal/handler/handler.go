package handler

import (
	"database/sql"
	"encoding/csv"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"

	"batch-order-system/internal/middleware"
	"batch-order-system/internal/model"

	"github.com/go-chi/chi/v5"
)

type Handler struct {
	DB *sql.DB
}

func (h *Handler) jsonOK(w http.ResponseWriter, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	fmt.Fprintf(w, `{"success":true,"data":%s}`, mustMarshal(data))
}

func (h *Handler) jsonError(w http.ResponseWriter, code int, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	fmt.Fprintf(w, `{"success":false,"error":%q}`, msg)
}

func (h *Handler) readJSON(r *http.Request, v interface{}) error {
	return json.NewDecoder(r.Body).Decode(v)
}

func mustMarshal(v interface{}) []byte {
	b, _ := json.Marshal(v)
	return b
}

func (h *Handler) getContextUser(r *http.Request) (string, string) {
	username, _ := r.Context().Value(model.ContextKeyUsername).(string)
	role, _ := r.Context().Value(model.ContextKeyRole).(string)
	return username, role
}

func (h *Handler) getUserID(username string) int64 {
	var id int64
	h.DB.QueryRow("SELECT id FROM users WHERE username = ?", username).Scan(&id)
	return id
}

func (h *Handler) getUserDisplayName(username string) string {
	var name string
	h.DB.QueryRow("SELECT display_name FROM users WHERE username = ?", username).Scan(&name)
	return name
}

func (h *Handler) addAuditTrail(orderID int64, action, fromStatus, toStatus, username, operatorRole, detail, exceptionReason string) {
	operatorID := h.getUserID(username)
	displayName := h.getUserDisplayName(username)
	h.DB.Exec(
		`INSERT INTO audit_trail (order_id, action, from_status, to_status, operator_id, operator_name, operator_role, detail, exception_reason)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		orderID, action, fromStatus, toStatus, operatorID, displayName, operatorRole, detail, exceptionReason,
	)
}

func (h *Handler) addProcessingRecord(orderID int64, action, username, opinion, remark string) {
	operatorID := h.getUserID(username)
	displayName := h.getUserDisplayName(username)
	h.DB.Exec(
		"INSERT INTO processing_records (order_id, action, operator_id, operator_name, opinion, remark) VALUES (?, ?, ?, ?, ?, ?)",
		orderID, action, operatorID, displayName, opinion, remark,
	)
}

func (h *Handler) addSampleArchive(orderID int64, sampleNo, sampleName, archiveLocation, username, remark string) {
	operatorID := h.getUserID(username)
	h.DB.Exec(
		"INSERT INTO sample_archives (order_id, sample_no, sample_name, archive_location, archived_by, remark) VALUES (?, ?, ?, ?, ?, ?)",
		orderID, sampleNo, sampleName, archiveLocation, operatorID, remark,
	)
}

func (h *Handler) addNotification(userID int64, title, content, nType string, relatedOrderID int64) {
	h.DB.Exec(
		"INSERT INTO notifications (user_id, title, content, type, related_order_id) VALUES (?, ?, ?, ?, ?)",
		userID, title, content, nType, relatedOrderID,
	)
}

func (h *Handler) Login(w http.ResponseWriter, r *http.Request) {
	var req model.LoginRequest
	if err := h.readJSON(r, &req); err != nil {
		h.jsonError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	var user model.User
	err := h.DB.QueryRow(
		"SELECT id, username, password, role, display_name, created_at FROM users WHERE username = ?",
		req.Username,
	).Scan(&user.ID, &user.Username, &user.Password, &user.Role, &user.DisplayName, &user.CreatedAt)
	if err != nil {
		h.jsonError(w, http.StatusUnauthorized, "用户名或密码错误")
		return
	}

	if user.Password != req.Password {
		h.jsonError(w, http.StatusUnauthorized, "用户名或密码错误")
		return
	}

	token := middleware.GenerateToken(user.Username, user.Role)
	h.jsonOK(w, model.LoginResponse{Token: token, User: user})
}

func (h *Handler) Me(w http.ResponseWriter, r *http.Request) {
	username, _ := h.getContextUser(r)
	var user model.User
	err := h.DB.QueryRow(
		"SELECT id, username, role, display_name, created_at FROM users WHERE username = ?",
		username,
	).Scan(&user.ID, &user.Username, &user.Role, &user.DisplayName, &user.CreatedAt)
	if err != nil {
		h.jsonError(w, http.StatusNotFound, "user not found")
		return
	}
	h.jsonOK(w, user)
}

func (h *Handler) ListBatchOrders(w http.ResponseWriter, r *http.Request) {
	username, role := h.getContextUser(r)
	status := r.URL.Query().Get("status")

	query := "SELECT id, order_no, batch_no, material_name, material_spec, quantity, unit, status, responsible_person, deadline, processing_opinion, audit_remark, is_overdue, created_by, created_at, updated_at FROM batch_orders WHERE 1=1"
	args := []interface{}{}

	if status != "" {
		query += " AND status = ?"
		args = append(args, status)
	}

	if role == "production_planner" {
		query += " AND created_by = ?"
		args = append(args, h.getUserID(username))
	}

	query += " ORDER BY created_at DESC"

	rows, err := h.DB.Query(query, args...)
	if err != nil {
		h.jsonError(w, http.StatusInternalServerError, err.Error())
		return
	}
	defer rows.Close()

	orders := []model.BatchOrder{}
	for rows.Next() {
		var o model.BatchOrder
		var isOverdue int
		err := rows.Scan(&o.ID, &o.OrderNo, &o.BatchNo, &o.MaterialName, &o.MaterialSpec, &o.Quantity, &o.Unit, &o.Status, &o.ResponsiblePerson, &o.Deadline, &o.ProcessingOpinion, &o.AuditRemark, &isOverdue, &o.CreatedBy, &o.CreatedAt, &o.UpdatedAt)
		if err != nil {
			continue
		}
		o.IsOverdue = isOverdue == 1
		orders = append(orders, o)
	}
	h.jsonOK(w, orders)
}

func (h *Handler) GetBatchOrder(w http.ResponseWriter, r *http.Request) {
	id, _ := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)

	var o model.BatchOrder
	var isOverdue int
	err := h.DB.QueryRow(
		"SELECT id, order_no, batch_no, material_name, material_spec, quantity, unit, status, responsible_person, deadline, processing_opinion, audit_remark, is_overdue, created_by, created_at, updated_at FROM batch_orders WHERE id = ?",
		id,
	).Scan(&o.ID, &o.OrderNo, &o.BatchNo, &o.MaterialName, &o.MaterialSpec, &o.Quantity, &o.Unit, &o.Status, &o.ResponsiblePerson, &o.Deadline, &o.ProcessingOpinion, &o.AuditRemark, &isOverdue, &o.CreatedBy, &o.CreatedAt, &o.UpdatedAt)
	if err != nil {
		h.jsonError(w, http.StatusNotFound, "order not found")
		return
	}
	o.IsOverdue = isOverdue == 1

	records := []model.ProcessingRecord{}
	rows, _ := h.DB.Query("SELECT id, order_id, action, operator_id, operator_name, opinion, remark, created_at FROM processing_records WHERE order_id = ? ORDER BY created_at DESC", id)
	if rows != nil {
		defer rows.Close()
		for rows.Next() {
			var rec model.ProcessingRecord
			rows.Scan(&rec.ID, &rec.OrderID, &rec.Action, &rec.OperatorID, &rec.OperatorName, &rec.Opinion, &rec.Remark, &rec.CreatedAt)
			records = append(records, rec)
		}
	}

	archives := []model.SampleArchive{}
	rows2, _ := h.DB.Query("SELECT id, order_id, sample_no, sample_name, archive_location, archived_by, archived_at, remark FROM sample_archives WHERE order_id = ? ORDER BY archived_at DESC", id)
	if rows2 != nil {
		defer rows2.Close()
		for rows2.Next() {
			var a model.SampleArchive
			rows2.Scan(&a.ID, &a.OrderID, &a.SampleNo, &a.SampleName, &a.ArchiveLocation, &a.ArchivedBy, &a.ArchivedAt, &a.Remark)
			archives = append(archives, a)
		}
	}

	h.jsonOK(w, map[string]interface{}{
		"order":              o,
		"processing_records": records,
		"sample_archives":    archives,
	})
}

func (h *Handler) CreateBatchOrder(w http.ResponseWriter, r *http.Request) {
	var req model.BatchOrderCreateRequest
	if err := h.readJSON(r, &req); err != nil {
		h.jsonError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	username, _ := h.getContextUser(r)
	userID := h.getUserID(username)
	now := model.NowStr()

	var count int
	h.DB.QueryRow("SELECT COUNT(*) FROM batch_orders").Scan(&count)
	orderNo := fmt.Sprintf("BO-2026-%03d", count+1)

	result, err := h.DB.Exec(
		`INSERT INTO batch_orders (order_no, batch_no, material_name, material_spec, quantity, unit, status, responsible_person, deadline, created_by, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?)`,
		orderNo, req.BatchNo, req.MaterialName, req.MaterialSpec, req.Quantity, req.Unit, req.ResponsiblePerson, req.Deadline, userID, now, now,
	)
	if err != nil {
		h.jsonError(w, http.StatusInternalServerError, err.Error())
		return
	}

	orderID, _ := result.LastInsertId()
	displayName := h.getUserDisplayName(username)
	h.addAuditTrail(orderID, "create", "", "draft", username, "production_planner", displayName+"创建了加工单", "")

	h.jsonOK(w, map[string]interface{}{"id": orderID, "order_no": orderNo})
}

func (h *Handler) UpdateBatchOrder(w http.ResponseWriter, r *http.Request) {
	id, _ := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)

	var status string
	h.DB.QueryRow("SELECT status FROM batch_orders WHERE id = ?", id).Scan(&status)
	if status != "draft" {
		h.jsonError(w, http.StatusBadRequest, "只能编辑草稿状态的加工单")
		return
	}

	var req model.BatchOrderUpdateRequest
	if err := h.readJSON(r, &req); err != nil {
		h.jsonError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	now := model.NowStr()
	_, err := h.DB.Exec(
		`UPDATE batch_orders SET batch_no=?, material_name=?, material_spec=?, quantity=?, unit=?, responsible_person=?, deadline=?, processing_opinion=?, audit_remark=?, updated_at=? WHERE id=?`,
		req.BatchNo, req.MaterialName, req.MaterialSpec, req.Quantity, req.Unit, req.ResponsiblePerson, req.Deadline, req.ProcessingOpinion, req.AuditRemark, now, id,
	)
	if err != nil {
		h.jsonError(w, http.StatusInternalServerError, err.Error())
		return
	}

	username, _ := h.getContextUser(r)
	displayName := h.getUserDisplayName(username)
	h.addAuditTrail(id, "update", "draft", "draft", username, "production_planner", displayName+"更新了加工单", "")

	h.jsonOK(w, map[string]interface{}{"id": id})
}

func (h *Handler) ExportCSV(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Query(
		"SELECT id, order_no, batch_no, material_name, material_spec, quantity, unit, status, responsible_person, deadline, processing_opinion, audit_remark, is_overdue, created_at, updated_at FROM batch_orders ORDER BY created_at DESC",
	)
	if err != nil {
		h.jsonError(w, http.StatusInternalServerError, err.Error())
		return
	}
	defer rows.Close()

	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", "attachment; filename=batch_orders.csv")
	w.Write([]byte("\xEF\xBB\xBF"))

	cw := csv.NewWriter(w)
	cw.Write([]string{"ID", "加工单号", "批次号", "物料名称", "物料规格", "数量", "单位", "状态", "负责人", "截止日期", "加工意见", "审核备注", "是否逾期", "创建时间", "更新时间"})

	statusMap := map[string]string{"draft": "草稿", "pending_review": "待审核", "archived": "已归档"}
	for rows.Next() {
		var o model.BatchOrder
		var isOverdue int
		rows.Scan(&o.ID, &o.OrderNo, &o.BatchNo, &o.MaterialName, &o.MaterialSpec, &o.Quantity, &o.Unit, &o.Status, &o.ResponsiblePerson, &o.Deadline, &o.ProcessingOpinion, &o.AuditRemark, &isOverdue, &o.CreatedAt, &o.UpdatedAt)

		overdueStr := "否"
		if isOverdue == 1 {
			overdueStr = "是"
		}
		cw.Write([]string{
			strconv.FormatInt(o.ID, 10), o.OrderNo, o.BatchNo, o.MaterialName, o.MaterialSpec,
			o.Quantity, o.Unit, statusMap[o.Status], o.ResponsiblePerson, o.Deadline,
			o.ProcessingOpinion, o.AuditRemark, overdueStr, o.CreatedAt, o.UpdatedAt,
		})
	}
	cw.Flush()
}
