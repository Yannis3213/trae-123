package handlers

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"garment-factory-outsourcing/models"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
)

type Handler struct {
	Models models.Models
}

func NewHandler(m models.Models) Handler {
	return Handler{
		Models: m,
	}
}

func (h *Handler) Home(w http.ResponseWriter, r *http.Request) {
	w.Write([]byte("Welcome to Garment Factory Outsourcing API"))
}

func (h *Handler) jsonResponse(w http.ResponseWriter, code int, msg string, data interface{}) {
	resp := models.ApiResponse{
		Code:    code,
		Message: msg,
		Data:    data,
	}
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(resp)
}

func (h *Handler) parseBody(r *http.Request, v interface{}) error {
	return json.NewDecoder(r.Body).Decode(v)
}

func (h *Handler) getCurrentUserFromToken(r *http.Request) (*models.User, error) {
	authHeader := r.Header.Get("Authorization")
	if authHeader == "" {
		return nil, nil
	}

	tokenParts := strings.Split(authHeader, ":")
	if len(tokenParts) != 3 || tokenParts[0] != "user" {
		return nil, nil
	}

	userID, err := strconv.ParseInt(tokenParts[1], 10, 64)
	if err != nil {
		return nil, nil
	}

	role := tokenParts[2]

	var user models.User
	err = h.Models.DB.QueryRow("SELECT id, username, role, name FROM users WHERE id = ? AND role = ?", userID, role).
		Scan(&user.ID, &user.Username, &user.Role, &user.Name)
	if err != nil {
		return nil, err
	}

	return &user, nil
}

func (h *Handler) calculateCurrentGroup(deadline time.Time) string {
	daysLeft := int(time.Until(deadline).Hours() / 24)
	if daysLeft < 0 {
		return models.GroupOverdue
	} else if daysLeft <= 3 {
		return models.GroupExpiring
	}
	return models.GroupNormal
}

func (h *Handler) recordAuditLog(orderID int64, user *models.User, action, oldStatus, newStatus, remark string) error {
	_, err := h.Models.DB.Exec(`INSERT INTO audit_logs 
		(order_id, operator_id, operator_name, operator_role, action, old_status, new_status, remark)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		orderID, user.ID, user.Name, user.Role, action, oldStatus, newStatus, remark)
	return err
}

func (h *Handler) getOrderByID(orderID int64) (*models.OutsourcingOrder, error) {
	var order models.OutsourcingOrder
	var supervisorID, reviewerID sql.NullInt64
	var supervisorName, reviewerName sql.NullString
	var checkedAt, reviewedAt sql.NullTime

	err := h.Models.DB.QueryRow(`SELECT 
		id, order_no, style_name, quantity, unit_price, total_amount, supplier,
		delivery_date, status, data_type, registrar_id, registrar_name,
		supervisor_id, supervisor_name, reviewer_id, reviewer_name,
		registered_at, checked_at, reviewed_at, deadline, current_group, remark
		FROM outsourcing_orders WHERE id = ?`, orderID).
		Scan(
			&order.ID, &order.OrderNo, &order.StyleName, &order.Quantity, &order.UnitPrice,
			&order.TotalAmount, &order.Supplier, &order.DeliveryDate, &order.Status, &order.DataType,
			&order.RegistrarID, &order.RegistrarName, &supervisorID, &supervisorName,
			&reviewerID, &reviewerName, &order.RegisteredAt, &checkedAt, &reviewedAt,
			&order.Deadline, &order.CurrentGroup, &order.Remark,
		)
	if err != nil {
		return nil, err
	}

	if supervisorID.Valid {
		order.SupervisorID = &supervisorID.Int64
		order.SupervisorName = supervisorName.String
	}
	if reviewerID.Valid {
		order.ReviewerID = &reviewerID.Int64
		order.ReviewerName = reviewerName.String
	}
	if checkedAt.Valid {
		order.CheckedAt = &checkedAt.Time
	}
	if reviewedAt.Valid {
		order.ReviewedAt = &reviewedAt.Time
	}

	return &order, nil
}

func (h *Handler) updateOrderStatus(orderID int64, newStatus string, user *models.User) error {
	now := time.Now()
	_, err := h.Models.DB.Exec(`UPDATE outsourcing_orders 
		SET status = ?, updated_at = ? 
		WHERE id = ?`, newStatus, now, orderID)
	return err
}

func (h *Handler) Login(w http.ResponseWriter, r *http.Request) {
	var req models.LoginRequest
	if err := h.parseBody(r, &req); err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "请求参数错误", nil)
		return
	}

	var user models.User
	err := h.Models.DB.QueryRow(`SELECT id, username, password, role, name FROM users WHERE username = ?`, req.Username).
		Scan(&user.ID, &user.Username, &user.Password, &user.Role, &user.Name)
	if err != nil {
		if err == sql.ErrNoRows {
			h.jsonResponse(w, http.StatusUnauthorized, "用户名或密码错误", nil)
			return
		}
		h.jsonResponse(w, http.StatusInternalServerError, "查询用户失败", nil)
		return
	}

	if user.Password != req.Password {
		h.jsonResponse(w, http.StatusUnauthorized, "用户名或密码错误", nil)
		return
	}

	token := "user:" + strconv.FormatInt(user.ID, 10) + ":" + user.Role
	user.Password = ""

	h.jsonResponse(w, http.StatusOK, "登录成功", models.LoginResponse{
		Token: token,
		User:  user,
	})
}

func (h *Handler) GetCurrentUser(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}
	h.jsonResponse(w, http.StatusOK, "获取成功", user)
}

func (h *Handler) ListOrders(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	status := r.URL.Query().Get("status")
	dataType := r.URL.Query().Get("data_type")
	currentGroup := r.URL.Query().Get("current_group")

	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	if page < 1 {
		page = 1
	}
	pageSize, _ := strconv.Atoi(r.URL.Query().Get("page_size"))
	if pageSize < 1 {
		pageSize = 10
	}
	offset := (page - 1) * pageSize

	_, err = h.Models.DB.Exec(`UPDATE outsourcing_orders SET current_group = ? WHERE 1=1`, models.GroupNormal)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "更新分组失败", nil)
		return
	}
	_, err = h.Models.DB.Exec(`UPDATE outsourcing_orders SET current_group = ? WHERE DATE(deadline) <= DATE('now')`, models.GroupOverdue)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "更新分组失败", nil)
		return
	}
	_, err = h.Models.DB.Exec(`UPDATE outsourcing_orders SET current_group = ? WHERE DATE(deadline) > DATE('now') AND DATE(deadline) <= DATE('now', '+3 days')`, models.GroupExpiring)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "更新分组失败", nil)
		return
	}

	whereClauses := []string{"1=1"}
	args := []interface{}{}

	if status != "" {
		whereClauses = append(whereClauses, "status = ?")
		args = append(args, status)
	}
	if dataType != "" {
		whereClauses = append(whereClauses, "data_type = ?")
		args = append(args, dataType)
	}
	if currentGroup != "" {
		whereClauses = append(whereClauses, "current_group = ?")
		args = append(args, currentGroup)
	}

	whereSQL := strings.Join(whereClauses, " AND ")

	countSQL := "SELECT COUNT(*) FROM outsourcing_orders WHERE " + whereSQL
	var total int
	err = h.Models.DB.QueryRow(countSQL, args...).Scan(&total)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "查询总数失败", nil)
		return
	}

	querySQL := `SELECT 
		id, order_no, style_name, quantity, unit_price, total_amount, supplier,
		delivery_date, status, data_type, registrar_id, registrar_name,
		supervisor_id, supervisor_name, reviewer_id, reviewer_name,
		registered_at, checked_at, reviewed_at, deadline, current_group, remark
		FROM outsourcing_orders WHERE ` + whereSQL + ` ORDER BY id DESC LIMIT ? OFFSET ?`
	args = append(args, pageSize, offset)

	rows, err := h.Models.DB.Query(querySQL, args...)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "查询列表失败", nil)
		return
	}
	defer rows.Close()

	orders := []models.OutsourcingOrder{}
	for rows.Next() {
		var order models.OutsourcingOrder
		var supervisorID, reviewerID sql.NullInt64
		var supervisorName, reviewerName sql.NullString
		var checkedAt, reviewedAt sql.NullTime

		err := rows.Scan(
			&order.ID, &order.OrderNo, &order.StyleName, &order.Quantity, &order.UnitPrice,
			&order.TotalAmount, &order.Supplier, &order.DeliveryDate, &order.Status, &order.DataType,
			&order.RegistrarID, &order.RegistrarName, &supervisorID, &supervisorName,
			&reviewerID, &reviewerName, &order.RegisteredAt, &checkedAt, &reviewedAt,
			&order.Deadline, &order.CurrentGroup, &order.Remark,
		)
		if err != nil {
			h.jsonResponse(w, http.StatusInternalServerError, "解析数据失败", nil)
			return
		}

		if supervisorID.Valid {
			order.SupervisorID = &supervisorID.Int64
			order.SupervisorName = supervisorName.String
		}
		if reviewerID.Valid {
			order.ReviewerID = &reviewerID.Int64
			order.ReviewerName = reviewerName.String
		}
		if checkedAt.Valid {
			order.CheckedAt = &checkedAt.Time
		}
		if reviewedAt.Valid {
			order.ReviewedAt = &reviewedAt.Time
		}

		orders = append(orders, order)
	}

	result := map[string]interface{}{
		"list":  orders,
		"total": total,
		"page":  page,
		"size":  pageSize,
	}
	h.jsonResponse(w, http.StatusOK, "获取成功", result)
}

func (h *Handler) GetOrder(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	orderID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "无效的工单ID", nil)
		return
	}

	order, err := h.getOrderByID(orderID)
	if err != nil {
		if err == sql.ErrNoRows {
			h.jsonResponse(w, http.StatusNotFound, "工单不存在", nil)
			return
		}
		h.jsonResponse(w, http.StatusInternalServerError, "查询工单失败", nil)
		return
	}

	evidenceRows, err := h.Models.DB.Query(`SELECT id, order_id, uploader_id, uploader_name, type, file_name, file_url, description, uploaded_at 
		FROM order_evidence WHERE order_id = ? ORDER BY id DESC`, orderID)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "查询凭证失败", nil)
		return
	}
	defer evidenceRows.Close()

	evidence := []models.OrderEvidence{}
	for evidenceRows.Next() {
		var e models.OrderEvidence
		err := evidenceRows.Scan(&e.ID, &e.OrderID, &e.UploaderID, &e.UploaderName, &e.Type, &e.FileName, &e.FileUrl, &e.Description, &e.UploadedAt)
		if err != nil {
			continue
		}
		evidence = append(evidence, e)
	}

	exceptionRows, err := h.Models.DB.Query(`SELECT id, order_id, handler_id, handler_name, exception_type, description, resolved, resolved_at, created_at 
		FROM order_exceptions WHERE order_id = ? ORDER BY id DESC`, orderID)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "查询异常失败", nil)
		return
	}
	defer exceptionRows.Close()

	exceptions := []models.OrderException{}
	for exceptionRows.Next() {
		var e models.OrderException
		var resolvedAt sql.NullTime
		err := exceptionRows.Scan(&e.ID, &e.OrderID, &e.HandlerID, &e.HandlerName, &e.ExceptionType, &e.Description, &e.Resolved, &resolvedAt, &e.CreatedAt)
		if err != nil {
			continue
		}
		if resolvedAt.Valid {
			e.ResolvedAt = &resolvedAt.Time
		}
		exceptions = append(exceptions, e)
	}

	correctionRows, err := h.Models.DB.Query(`SELECT id, order_id, proposer_id, proposer_name, correction_type, content, status, handler_id, handler_name, handle_remark, created_at, handled_at 
		FROM order_corrections WHERE order_id = ? ORDER BY id DESC`, orderID)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "查询补正失败", nil)
		return
	}
	defer correctionRows.Close()

	corrections := []models.OrderCorrection{}
	for correctionRows.Next() {
		var c models.OrderCorrection
		var handlerID sql.NullInt64
		var handlerName sql.NullString
		var handledAt sql.NullTime
		err := correctionRows.Scan(&c.ID, &c.OrderID, &c.ProposerID, &c.ProposerName, &c.CorrectionType, &c.Content, &c.Status, &handlerID, &handlerName, &c.HandleRemark, &c.CreatedAt, &handledAt)
		if err != nil {
			continue
		}
		if handlerID.Valid {
			c.HandlerID = &handlerID.Int64
			c.HandlerName = handlerName.String
		}
		if handledAt.Valid {
			c.HandledAt = &handledAt.Time
		}
		corrections = append(corrections, c)
	}

	auditRows, err := h.Models.DB.Query(`SELECT id, order_id, operator_id, operator_name, operator_role, action, old_status, new_status, remark, created_at 
		FROM audit_logs WHERE order_id = ? ORDER BY id DESC`, orderID)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "查询审计日志失败", nil)
		return
	}
	defer auditRows.Close()

	auditLogs := []models.AuditLog{}
	for auditRows.Next() {
		var a models.AuditLog
		var oldStatus, newStatus sql.NullString
		err := auditRows.Scan(&a.ID, &a.OrderID, &a.OperatorID, &a.OperatorName, &a.OperatorRole, &a.Action, &oldStatus, &newStatus, &a.Remark, &a.CreatedAt)
		if err != nil {
			continue
		}
		if oldStatus.Valid {
			a.OldStatus = &oldStatus.String
		}
		if newStatus.Valid {
			a.NewStatus = &newStatus.String
		}
		auditLogs = append(auditLogs, a)
	}

	result := map[string]interface{}{
		"order":       order,
		"evidence":    evidence,
		"exceptions":  exceptions,
		"corrections": corrections,
		"audit_logs":  auditLogs,
	}
	h.jsonResponse(w, http.StatusOK, "获取成功", result)
}

func (h *Handler) CreateOrder(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	if user.Role != models.RoleRegistrar {
		h.jsonResponse(w, http.StatusForbidden, "无权限创建工单", nil)
		return
	}

	var req models.CreateOrderRequest
	if err := h.parseBody(r, &req); err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "请求参数错误", nil)
		return
	}

	if req.OrderNo == "" || req.StyleName == "" || req.Quantity <= 0 || req.UnitPrice <= 0 || req.Supplier == "" {
		h.jsonResponse(w, http.StatusBadRequest, "必填参数不能为空", nil)
		return
	}

	var existingCount int
	err = h.Models.DB.QueryRow("SELECT COUNT(*) FROM outsourcing_orders WHERE order_no = ?", req.OrderNo).Scan(&existingCount)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "检查工单号失败", nil)
		return
	}
	if existingCount > 0 {
		h.jsonResponse(w, http.StatusBadRequest, "工单号已存在", nil)
		return
	}

	totalAmount := float64(req.Quantity) * req.UnitPrice
	currentGroup := h.calculateCurrentGroup(req.Deadline)
	now := time.Now()

	result, err := h.Models.DB.Exec(`INSERT INTO outsourcing_orders 
		(order_no, style_name, quantity, unit_price, total_amount, supplier, delivery_date,
		 status, data_type, registrar_id, registrar_name, registered_at, deadline, current_group, remark)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		req.OrderNo, req.StyleName, req.Quantity, req.UnitPrice, totalAmount, req.Supplier, req.DeliveryDate,
		models.StatusRegistered, req.DataType, user.ID, user.Name, now, req.Deadline, currentGroup, req.Remark)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "创建工单失败", nil)
		return
	}

	orderID, _ := result.LastInsertId()

	h.recordAuditLog(orderID, user, models.ActionCreate, "", models.StatusRegistered, "创建外协派工单")

	order, _ := h.getOrderByID(orderID)
	h.jsonResponse(w, http.StatusOK, "创建成功", order)
}

func (h *Handler) UpdateOrder(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	if user.Role != models.RoleRegistrar {
		h.jsonResponse(w, http.StatusForbidden, "无权限更新工单", nil)
		return
	}

	orderID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "无效的工单ID", nil)
		return
	}

	order, err := h.getOrderByID(orderID)
	if err != nil {
		if err == sql.ErrNoRows {
			h.jsonResponse(w, http.StatusNotFound, "工单不存在", nil)
			return
		}
		h.jsonResponse(w, http.StatusInternalServerError, "查询工单失败", nil)
		return
	}

	if order.Status != models.StatusRegistered && order.Status != models.StatusReturned {
		h.jsonResponse(w, http.StatusBadRequest, "当前状态不允许更新", nil)
		return
	}

	var req models.UpdateOrderRequest
	if err := h.parseBody(r, &req); err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "请求参数错误", nil)
		return
	}

	totalAmount := float64(req.Quantity) * req.UnitPrice
	currentGroup := h.calculateCurrentGroup(req.Deadline)
	now := time.Now()

	_, err = h.Models.DB.Exec(`UPDATE outsourcing_orders 
		SET style_name = ?, quantity = ?, unit_price = ?, total_amount = ?, supplier = ?,
		 delivery_date = ?, deadline = ?, current_group = ?, remark = ?, updated_at = ?
		WHERE id = ?`,
		req.StyleName, req.Quantity, req.UnitPrice, totalAmount, req.Supplier,
		req.DeliveryDate, req.Deadline, currentGroup, req.Remark, now, orderID)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "更新工单失败", nil)
		return
	}

	h.recordAuditLog(orderID, user, models.ActionUpdate, order.Status, order.Status, "更新工单信息")

	updatedOrder, _ := h.getOrderByID(orderID)
	h.jsonResponse(w, http.StatusOK, "更新成功", updatedOrder)
}

func (h *Handler) DeleteOrder(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	if user.Role != models.RoleRegistrar {
		h.jsonResponse(w, http.StatusForbidden, "无权限删除工单", nil)
		return
	}

	orderID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "无效的工单ID", nil)
		return
	}

	order, err := h.getOrderByID(orderID)
	if err != nil {
		if err == sql.ErrNoRows {
			h.jsonResponse(w, http.StatusNotFound, "工单不存在", nil)
			return
		}
		h.jsonResponse(w, http.StatusInternalServerError, "查询工单失败", nil)
		return
	}

	if order.Status != models.StatusRegistered {
		h.jsonResponse(w, http.StatusBadRequest, "当前状态不允许删除", nil)
		return
	}

	tx, err := h.Models.DB.Begin()
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "事务启动失败", nil)
		return
	}

	_, err = tx.Exec("DELETE FROM order_evidence WHERE order_id = ?", orderID)
	if err != nil {
		tx.Rollback()
		h.jsonResponse(w, http.StatusInternalServerError, "删除凭证失败", nil)
		return
	}

	_, err = tx.Exec("DELETE FROM order_exceptions WHERE order_id = ?", orderID)
	if err != nil {
		tx.Rollback()
		h.jsonResponse(w, http.StatusInternalServerError, "删除异常失败", nil)
		return
	}

	_, err = tx.Exec("DELETE FROM order_corrections WHERE order_id = ?", orderID)
	if err != nil {
		tx.Rollback()
		h.jsonResponse(w, http.StatusInternalServerError, "删除补正失败", nil)
		return
	}

	_, err = tx.Exec("DELETE FROM audit_logs WHERE order_id = ?", orderID)
	if err != nil {
		tx.Rollback()
		h.jsonResponse(w, http.StatusInternalServerError, "删除审计日志失败", nil)
		return
	}

	_, err = tx.Exec("DELETE FROM outsourcing_orders WHERE id = ?", orderID)
	if err != nil {
		tx.Rollback()
		h.jsonResponse(w, http.StatusInternalServerError, "删除工单失败", nil)
		return
	}

	tx.Commit()
	h.jsonResponse(w, http.StatusOK, "删除成功", nil)
}

func (h *Handler) SubmitForCheck(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	if user.Role != models.RoleRegistrar {
		h.jsonResponse(w, http.StatusForbidden, "无权限提交核验", nil)
		return
	}

	orderID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "无效的工单ID", nil)
		return
	}

	order, err := h.getOrderByID(orderID)
	if err != nil {
		if err == sql.ErrNoRows {
			h.jsonResponse(w, http.StatusNotFound, "工单不存在", nil)
			return
		}
		h.jsonResponse(w, http.StatusInternalServerError, "查询工单失败", nil)
		return
	}

	if order.Status != models.StatusRegistered && order.Status != models.StatusReturned {
		h.jsonResponse(w, http.StatusBadRequest, "当前状态不允许提交核验", nil)
		return
	}

	var req models.HandleOrderRequest
	h.parseBody(r, &req)

	err = h.updateOrderStatus(orderID, models.StatusPendingCheck, user)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "更新状态失败", nil)
		return
	}

	h.recordAuditLog(orderID, user, models.ActionSubmit, order.Status, models.StatusPendingCheck, req.Remark)

	updatedOrder, _ := h.getOrderByID(orderID)
	h.jsonResponse(w, http.StatusOK, "提交成功", updatedOrder)
}

func (h *Handler) StartCheck(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	if user.Role != models.RoleSupervisor {
		h.jsonResponse(w, http.StatusForbidden, "无权限开始核验", nil)
		return
	}

	orderID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "无效的工单ID", nil)
		return
	}

	order, err := h.getOrderByID(orderID)
	if err != nil {
		if err == sql.ErrNoRows {
			h.jsonResponse(w, http.StatusNotFound, "工单不存在", nil)
			return
		}
		h.jsonResponse(w, http.StatusInternalServerError, "查询工单失败", nil)
		return
	}

	if order.Status != models.StatusPendingCheck {
		h.jsonResponse(w, http.StatusBadRequest, "当前状态不允许开始核验", nil)
		return
	}

	var req models.HandleOrderRequest
	h.parseBody(r, &req)

	now := time.Now()
	_, err = h.Models.DB.Exec(`UPDATE outsourcing_orders 
		SET status = ?, supervisor_id = ?, supervisor_name = ?, updated_at = ? 
		WHERE id = ?`,
		models.StatusChecking, user.ID, user.Name, now, orderID)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "更新状态失败", nil)
		return
	}

	h.recordAuditLog(orderID, user, models.ActionStartCheck, order.Status, models.StatusChecking, req.Remark)

	updatedOrder, _ := h.getOrderByID(orderID)
	h.jsonResponse(w, http.StatusOK, "核验开始", updatedOrder)
}

func (h *Handler) PassCheck(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	if user.Role != models.RoleSupervisor {
		h.jsonResponse(w, http.StatusForbidden, "无权限通过核验", nil)
		return
	}

	orderID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "无效的工单ID", nil)
		return
	}

	order, err := h.getOrderByID(orderID)
	if err != nil {
		if err == sql.ErrNoRows {
			h.jsonResponse(w, http.StatusNotFound, "工单不存在", nil)
			return
		}
		h.jsonResponse(w, http.StatusInternalServerError, "查询工单失败", nil)
		return
	}

	validStatuses := map[string]bool{
		models.StatusChecking: true,
		models.StatusShortage: true,
		models.StatusOverdue:  true,
		models.StatusConflict: true,
	}
	if !validStatuses[order.Status] {
		h.jsonResponse(w, http.StatusBadRequest, "当前状态不允许通过核验", nil)
		return
	}

	var req models.HandleOrderRequest
	h.parseBody(r, &req)

	now := time.Now()
	_, err = h.Models.DB.Exec(`UPDATE outsourcing_orders 
		SET status = ?, checked_at = ?, updated_at = ? 
		WHERE id = ?`,
		models.StatusChecked, now, now, orderID)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "更新状态失败", nil)
		return
	}

	h.recordAuditLog(orderID, user, models.ActionPassCheck, order.Status, models.StatusChecked, req.Remark)

	updatedOrder, _ := h.getOrderByID(orderID)
	h.jsonResponse(w, http.StatusOK, "核验通过", updatedOrder)
}

func (h *Handler) ReturnForCorrection(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	if user.Role != models.RoleSupervisor {
		h.jsonResponse(w, http.StatusForbidden, "无权限退回补正", nil)
		return
	}

	orderID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "无效的工单ID", nil)
		return
	}

	order, err := h.getOrderByID(orderID)
	if err != nil {
		if err == sql.ErrNoRows {
			h.jsonResponse(w, http.StatusNotFound, "工单不存在", nil)
			return
		}
		h.jsonResponse(w, http.StatusInternalServerError, "查询工单失败", nil)
		return
	}

	if order.Status != models.StatusChecking {
		h.jsonResponse(w, http.StatusBadRequest, "当前状态不允许退回补正", nil)
		return
	}

	var req struct {
		CorrectionType string `json:"correction_type"`
		Content        string `json:"content"`
		Remark         string `json:"remark"`
	}
	if err := h.parseBody(r, &req); err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "请求参数错误", nil)
		return
	}

	if req.Content == "" {
		h.jsonResponse(w, http.StatusBadRequest, "补正内容不能为空", nil)
		return
	}

	tx, err := h.Models.DB.Begin()
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "事务启动失败", nil)
		return
	}

	now := time.Now()
	_, err = tx.Exec(`UPDATE outsourcing_orders 
		SET status = ?, updated_at = ?, data_type = ? 
		WHERE id = ?`,
		models.StatusReturned, now, models.DataTypeReturned, orderID)
	if err != nil {
		tx.Rollback()
		h.jsonResponse(w, http.StatusInternalServerError, "更新状态失败", nil)
		return
	}

	_, err = tx.Exec(`INSERT INTO order_corrections 
		(order_id, proposer_id, proposer_name, correction_type, content, status)
		VALUES (?, ?, ?, ?, ?, 'pending')`,
		orderID, user.ID, user.Name, req.CorrectionType, req.Content)
	if err != nil {
		tx.Rollback()
		h.jsonResponse(w, http.StatusInternalServerError, "创建补正记录失败", nil)
		return
	}

	_, err = tx.Exec(`INSERT INTO order_exceptions 
		(order_id, handler_id, handler_name, exception_type, description, resolved)
		VALUES (?, ?, ?, 'returned', ?, 0)`,
		orderID, user.ID, user.Name, req.Content)
	if err != nil {
		tx.Rollback()
		h.jsonResponse(w, http.StatusInternalServerError, "创建异常记录失败", nil)
		return
	}

	tx.Commit()

	h.recordAuditLog(orderID, user, models.ActionReturnCorrection, order.Status, models.StatusReturned, req.Remark)

	updatedOrder, _ := h.getOrderByID(orderID)
	h.jsonResponse(w, http.StatusOK, "已退回补正", updatedOrder)
}

func (h *Handler) MarkShortage(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	if user.Role != models.RoleSupervisor {
		h.jsonResponse(w, http.StatusForbidden, "无权限标记缺料", nil)
		return
	}

	orderID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "无效的工单ID", nil)
		return
	}

	order, err := h.getOrderByID(orderID)
	if err != nil {
		if err == sql.ErrNoRows {
			h.jsonResponse(w, http.StatusNotFound, "工单不存在", nil)
			return
		}
		h.jsonResponse(w, http.StatusInternalServerError, "查询工单失败", nil)
		return
	}

	if order.Status != models.StatusChecking {
		h.jsonResponse(w, http.StatusBadRequest, "当前状态不允许标记缺料", nil)
		return
	}

	var req struct {
		Description string `json:"description"`
		Remark      string `json:"remark"`
	}
	if err := h.parseBody(r, &req); err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "请求参数错误", nil)
		return
	}

	if req.Description == "" {
		h.jsonResponse(w, http.StatusBadRequest, "缺料描述不能为空", nil)
		return
	}

	tx, err := h.Models.DB.Begin()
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "事务启动失败", nil)
		return
	}

	now := time.Now()
	_, err = tx.Exec(`UPDATE outsourcing_orders 
		SET status = ?, updated_at = ?, data_type = ? 
		WHERE id = ?`,
		models.StatusShortage, now, models.DataTypeShortage, orderID)
	if err != nil {
		tx.Rollback()
		h.jsonResponse(w, http.StatusInternalServerError, "更新状态失败", nil)
		return
	}

	_, err = tx.Exec(`INSERT INTO order_exceptions 
		(order_id, handler_id, handler_name, exception_type, description, resolved)
		VALUES (?, ?, ?, 'shortage', ?, 0)`,
		orderID, user.ID, user.Name, req.Description)
	if err != nil {
		tx.Rollback()
		h.jsonResponse(w, http.StatusInternalServerError, "创建异常记录失败", nil)
		return
	}

	tx.Commit()

	h.recordAuditLog(orderID, user, models.ActionMarkShortage, order.Status, models.StatusShortage, req.Remark)

	updatedOrder, _ := h.getOrderByID(orderID)
	h.jsonResponse(w, http.StatusOK, "已标记缺料", updatedOrder)
}

func (h *Handler) MarkOverdue(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	if user.Role != models.RoleSupervisor && user.Role != models.RoleReviewer {
		h.jsonResponse(w, http.StatusForbidden, "无权限标记逾期", nil)
		return
	}

	orderID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "无效的工单ID", nil)
		return
	}

	order, err := h.getOrderByID(orderID)
	if err != nil {
		if err == sql.ErrNoRows {
			h.jsonResponse(w, http.StatusNotFound, "工单不存在", nil)
			return
		}
		h.jsonResponse(w, http.StatusInternalServerError, "查询工单失败", nil)
		return
	}

	validStatuses := map[string]bool{
		models.StatusChecked:       true,
		models.StatusPendingReview: true,
	}
	if !validStatuses[order.Status] {
		h.jsonResponse(w, http.StatusBadRequest, "当前状态不允许标记逾期", nil)
		return
	}

	var req struct {
		Description string `json:"description"`
		Remark      string `json:"remark"`
	}
	if err := h.parseBody(r, &req); err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "请求参数错误", nil)
		return
	}

	if req.Description == "" {
		h.jsonResponse(w, http.StatusBadRequest, "逾期描述不能为空", nil)
		return
	}

	tx, err := h.Models.DB.Begin()
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "事务启动失败", nil)
		return
	}

	now := time.Now()
	_, err = tx.Exec(`UPDATE outsourcing_orders 
		SET status = ?, updated_at = ?, data_type = ? 
		WHERE id = ?`,
		models.StatusOverdue, now, models.DataTypeOverdue, orderID)
	if err != nil {
		tx.Rollback()
		h.jsonResponse(w, http.StatusInternalServerError, "更新状态失败", nil)
		return
	}

	_, err = tx.Exec(`INSERT INTO order_exceptions 
		(order_id, handler_id, handler_name, exception_type, description, resolved)
		VALUES (?, ?, ?, 'overdue', ?, 0)`,
		orderID, user.ID, user.Name, req.Description)
	if err != nil {
		tx.Rollback()
		h.jsonResponse(w, http.StatusInternalServerError, "创建异常记录失败", nil)
		return
	}

	tx.Commit()

	h.recordAuditLog(orderID, user, models.ActionMarkOverdue, order.Status, models.StatusOverdue, req.Remark)

	updatedOrder, _ := h.getOrderByID(orderID)
	h.jsonResponse(w, http.StatusOK, "已标记逾期", updatedOrder)
}

func (h *Handler) SubmitForReview(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	if user.Role != models.RoleSupervisor {
		h.jsonResponse(w, http.StatusForbidden, "无权限提交复核", nil)
		return
	}

	orderID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "无效的工单ID", nil)
		return
	}

	order, err := h.getOrderByID(orderID)
	if err != nil {
		if err == sql.ErrNoRows {
			h.jsonResponse(w, http.StatusNotFound, "工单不存在", nil)
			return
		}
		h.jsonResponse(w, http.StatusInternalServerError, "查询工单失败", nil)
		return
	}

	if order.Status != models.StatusChecked {
		h.jsonResponse(w, http.StatusBadRequest, "当前状态不允许提交复核", nil)
		return
	}

	var req models.HandleOrderRequest
	h.parseBody(r, &req)

	err = h.updateOrderStatus(orderID, models.StatusPendingReview, user)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "更新状态失败", nil)
		return
	}

	h.recordAuditLog(orderID, user, models.ActionSubmitReview, order.Status, models.StatusPendingReview, req.Remark)

	updatedOrder, _ := h.getOrderByID(orderID)
	h.jsonResponse(w, http.StatusOK, "提交成功", updatedOrder)
}

func (h *Handler) PassReview(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	if user.Role != models.RoleReviewer {
		h.jsonResponse(w, http.StatusForbidden, "无权限通过复核", nil)
		return
	}

	orderID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "无效的工单ID", nil)
		return
	}

	order, err := h.getOrderByID(orderID)
	if err != nil {
		if err == sql.ErrNoRows {
			h.jsonResponse(w, http.StatusNotFound, "工单不存在", nil)
			return
		}
		h.jsonResponse(w, http.StatusInternalServerError, "查询工单失败", nil)
		return
	}

	validStatuses := map[string]bool{
		models.StatusPendingReview: true,
		models.StatusChecked:       true,
	}
	if !validStatuses[order.Status] {
		h.jsonResponse(w, http.StatusBadRequest, "当前状态不允许通过复核", nil)
		return
	}

	var req models.HandleOrderRequest
	h.parseBody(r, &req)

	now := time.Now()
	_, err = h.Models.DB.Exec(`UPDATE outsourcing_orders 
		SET status = ?, reviewer_id = ?, reviewer_name = ?, reviewed_at = ?, updated_at = ? 
		WHERE id = ?`,
		models.StatusArchived, user.ID, user.Name, now, now, orderID)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "更新状态失败", nil)
		return
	}

	h.recordAuditLog(orderID, user, models.ActionPassReview, order.Status, models.StatusArchived, req.Remark)

	updatedOrder, _ := h.getOrderByID(orderID)
	h.jsonResponse(w, http.StatusOK, "已归档", updatedOrder)
}

func (h *Handler) MarkConflict(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	if user.Role != models.RoleReviewer {
		h.jsonResponse(w, http.StatusForbidden, "无权限标记状态冲突", nil)
		return
	}

	orderID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "无效的工单ID", nil)
		return
	}

	order, err := h.getOrderByID(orderID)
	if err != nil {
		if err == sql.ErrNoRows {
			h.jsonResponse(w, http.StatusNotFound, "工单不存在", nil)
			return
		}
		h.jsonResponse(w, http.StatusInternalServerError, "查询工单失败", nil)
		return
	}

	if order.Status != models.StatusPendingReview {
		h.jsonResponse(w, http.StatusBadRequest, "当前状态不允许标记状态冲突", nil)
		return
	}

	var req struct {
		Description string `json:"description"`
		Remark      string `json:"remark"`
	}
	if err := h.parseBody(r, &req); err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "请求参数错误", nil)
		return
	}

	if req.Description == "" {
		h.jsonResponse(w, http.StatusBadRequest, "冲突描述不能为空", nil)
		return
	}

	tx, err := h.Models.DB.Begin()
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "事务启动失败", nil)
		return
	}

	now := time.Now()
	_, err = tx.Exec(`UPDATE outsourcing_orders 
		SET status = ?, reviewer_id = ?, reviewer_name = ?, updated_at = ?, data_type = ? 
		WHERE id = ?`,
		models.StatusConflict, user.ID, user.Name, now, models.DataTypeConflict, orderID)
	if err != nil {
		tx.Rollback()
		h.jsonResponse(w, http.StatusInternalServerError, "更新状态失败", nil)
		return
	}

	_, err = tx.Exec(`INSERT INTO order_exceptions 
		(order_id, handler_id, handler_name, exception_type, description, resolved)
		VALUES (?, ?, ?, 'conflict', ?, 0)`,
		orderID, user.ID, user.Name, req.Description)
	if err != nil {
		tx.Rollback()
		h.jsonResponse(w, http.StatusInternalServerError, "创建异常记录失败", nil)
		return
	}

	tx.Commit()

	h.recordAuditLog(orderID, user, models.ActionMarkConflict, order.Status, models.StatusConflict, req.Remark)

	updatedOrder, _ := h.getOrderByID(orderID)
	h.jsonResponse(w, http.StatusOK, "已标记状态冲突", updatedOrder)
}

func (h *Handler) HandleCorrection(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	if user.Role != models.RoleRegistrar {
		h.jsonResponse(w, http.StatusForbidden, "无权限处理补正", nil)
		return
	}

	orderID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "无效的工单ID", nil)
		return
	}

	correctionID, err := strconv.ParseInt(chi.URLParam(r, "cid"), 10, 64)
	if err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "无效的补正ID", nil)
		return
	}

	var correction struct {
		ID      int64 `json:"id"`
		OrderID int64 `json:"order_id"`
		Status  string `json:"status"`
	}
	err = h.Models.DB.QueryRow("SELECT id, order_id, status FROM order_corrections WHERE id = ?", correctionID).
		Scan(&correction.ID, &correction.OrderID, &correction.Status)
	if err != nil {
		if err == sql.ErrNoRows {
			h.jsonResponse(w, http.StatusNotFound, "补正记录不存在", nil)
			return
		}
		h.jsonResponse(w, http.StatusInternalServerError, "查询补正记录失败", nil)
		return
	}

	if correction.OrderID != orderID {
		h.jsonResponse(w, http.StatusBadRequest, "补正记录与工单不匹配", nil)
		return
	}

	if correction.Status != "pending" {
		h.jsonResponse(w, http.StatusBadRequest, "当前状态不允许处理", nil)
		return
	}

	order, err := h.getOrderByID(correction.OrderID)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "查询工单失败", nil)
		return
	}

	if order.Status != models.StatusReturned {
		h.jsonResponse(w, http.StatusBadRequest, "工单状态不允许处理补正", nil)
		return
	}

	var req struct {
		HandleRemark string `json:"handle_remark"`
	}
	if err := h.parseBody(r, &req); err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "请求参数错误", nil)
		return
	}

	if req.HandleRemark == "" {
		h.jsonResponse(w, http.StatusBadRequest, "处理说明不能为空", nil)
		return
	}

	tx, err := h.Models.DB.Begin()
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "事务启动失败", nil)
		return
	}

	now := time.Now()
	_, err = tx.Exec(`UPDATE order_corrections 
		SET status = 'handled', handler_id = ?, handler_name = ?, handle_remark = ?, handled_at = ? 
		WHERE id = ?`,
		user.ID, user.Name, req.HandleRemark, now, correctionID)
	if err != nil {
		tx.Rollback()
		h.jsonResponse(w, http.StatusInternalServerError, "更新补正记录失败", nil)
		return
	}

	_, err = tx.Exec(`UPDATE outsourcing_orders 
		SET status = ?, updated_at = ? 
		WHERE id = ?`,
		models.StatusPendingCheck, now, correction.OrderID)
	if err != nil {
		tx.Rollback()
		h.jsonResponse(w, http.StatusInternalServerError, "更新工单状态失败", nil)
		return
	}

	tx.Commit()

	h.recordAuditLog(correction.OrderID, user, models.ActionHandleCorrection, models.StatusReturned, models.StatusPendingCheck, req.HandleRemark)

	updatedOrder, _ := h.getOrderByID(correction.OrderID)
	h.jsonResponse(w, http.StatusOK, "处理成功", updatedOrder)
}

func (h *Handler) ResolveException(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	exceptionID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "无效的异常ID", nil)
		return
	}

	var exception struct {
		ID        int64 `json:"id"`
		OrderID   int64 `json:"order_id"`
		HandlerID int64 `json:"handler_id"`
		Resolved  bool  `json:"resolved"`
	}
	err = h.Models.DB.QueryRow("SELECT id, order_id, handler_id, resolved FROM order_exceptions WHERE id = ?", exceptionID).
		Scan(&exception.ID, &exception.OrderID, &exception.HandlerID, &exception.Resolved)
	if err != nil {
		if err == sql.ErrNoRows {
			h.jsonResponse(w, http.StatusNotFound, "异常记录不存在", nil)
			return
		}
		h.jsonResponse(w, http.StatusInternalServerError, "查询异常记录失败", nil)
		return
	}

	if exception.Resolved {
		h.jsonResponse(w, http.StatusBadRequest, "异常已解决", nil)
		return
	}

	if exception.HandlerID != user.ID {
		h.jsonResponse(w, http.StatusForbidden, "只能解决自己创建的异常", nil)
		return
	}

	now := time.Now()
	_, err = h.Models.DB.Exec(`UPDATE order_exceptions 
		SET resolved = 1, resolved_at = ? 
		WHERE id = ?`,
		now, exceptionID)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "更新异常记录失败", nil)
		return
	}

	h.recordAuditLog(exception.OrderID, user, models.ActionResolveException, "", "", "解决异常")

	h.jsonResponse(w, http.StatusOK, "已解决", nil)
}

func (h *Handler) BatchHandle(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	var req models.BatchHandleRequest
	if err := h.parseBody(r, &req); err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "请求参数错误", nil)
		return
	}

	if len(req.Ids) == 0 {
		h.jsonResponse(w, http.StatusBadRequest, "请选择要处理的工单", nil)
		return
	}

	result := models.BatchResult{
		SuccessIds:  []int64{},
		FailedIds:   []int64{},
		FailReasons: map[int64]string{},
	}

	statusLabel := map[string]string{
		models.StatusRegistered:    "已登记",
		models.StatusPendingCheck:  "待核验",
		models.StatusChecking:      "核验中",
		models.StatusChecked:       "核验通过",
		models.StatusPendingReview: "待复核",
		models.StatusArchived:      "已归档",
		models.StatusReturned:      "已退回",
		models.StatusShortage:      "缺料",
		models.StatusOverdue:       "逾期",
		models.StatusConflict:      "状态冲突",
	}
	roleLabel := map[string]string{
		models.RoleRegistrar:  "外协派登记员",
		models.RoleSupervisor: "外协派审核主管",
		models.RoleReviewer:   "服装加工厂复核负责人",
	}

	actionHandlers := map[string]func(int64, *models.User, string) error{
		"pass_check": func(orderID int64, user *models.User, remark string) error {
			if user.Role != models.RoleSupervisor {
				return fmt.Errorf("权限不足：操作需要外协派审核主管，当前角色为%s", roleLabel[user.Role])
			}
			order, err := h.getOrderByID(orderID)
			if err != nil {
				if err == sql.ErrNoRows {
					return fmt.Errorf("工单不存在")
				}
				return fmt.Errorf("查询工单失败：%v", err)
			}
			validStatuses := map[string]bool{
				models.StatusChecking: true,
				models.StatusShortage: true,
				models.StatusOverdue:  true,
				models.StatusConflict: true,
			}
			if !validStatuses[order.Status] {
				return fmt.Errorf("状态不匹配：当前状态为%s，允许的状态为核验中/缺料/逾期/状态冲突", statusLabel[order.Status])
			}
			now := time.Now()
			_, err = h.Models.DB.Exec(`UPDATE outsourcing_orders 
				SET status = ?, checked_at = ?, updated_at = ? 
				WHERE id = ?`,
				models.StatusChecked, now, now, orderID)
			if err != nil {
				return fmt.Errorf("更新状态失败：%v", err)
			}
			h.recordAuditLog(orderID, user, models.ActionPassCheck, order.Status, models.StatusChecked, remark)
			return nil
		},
		"pass_review": func(orderID int64, user *models.User, remark string) error {
			if user.Role != models.RoleReviewer {
				return fmt.Errorf("权限不足：操作需要服装加工厂复核负责人，当前角色为%s", roleLabel[user.Role])
			}
			order, err := h.getOrderByID(orderID)
			if err != nil {
				if err == sql.ErrNoRows {
					return fmt.Errorf("工单不存在")
				}
				return fmt.Errorf("查询工单失败：%v", err)
			}
			validStatuses := map[string]bool{
				models.StatusPendingReview: true,
				models.StatusChecked:       true,
			}
			if !validStatuses[order.Status] {
				return fmt.Errorf("状态不匹配：当前状态为%s，允许的状态为待复核/核验通过", statusLabel[order.Status])
			}
			now := time.Now()
			_, err = h.Models.DB.Exec(`UPDATE outsourcing_orders 
				SET status = ?, reviewer_id = ?, reviewer_name = ?, reviewed_at = ?, updated_at = ? 
				WHERE id = ?`,
				models.StatusArchived, user.ID, user.Name, now, now, orderID)
			if err != nil {
				return fmt.Errorf("更新状态失败：%v", err)
			}
			h.recordAuditLog(orderID, user, models.ActionPassReview, order.Status, models.StatusArchived, remark)
			return nil
		},
		"mark_shortage": func(orderID int64, user *models.User, remark string) error {
			if user.Role != models.RoleSupervisor {
				return fmt.Errorf("权限不足：操作需要外协派审核主管，当前角色为%s", roleLabel[user.Role])
			}
			order, err := h.getOrderByID(orderID)
			if err != nil {
				if err == sql.ErrNoRows {
					return fmt.Errorf("工单不存在")
				}
				return fmt.Errorf("查询工单失败：%v", err)
			}
			if order.Status != models.StatusChecking {
				return fmt.Errorf("状态不匹配：当前状态为%s，仅允许核验中状态标记缺料", statusLabel[order.Status])
			}
			tx, err := h.Models.DB.Begin()
			if err != nil {
				return fmt.Errorf("事务启动失败：%v", err)
			}
			now := time.Now()
			_, err = tx.Exec(`UPDATE outsourcing_orders 
				SET status = ?, updated_at = ?, data_type = ? 
				WHERE id = ?`,
				models.StatusShortage, now, models.DataTypeShortage, orderID)
			if err != nil {
				tx.Rollback()
				return fmt.Errorf("更新状态失败：%v", err)
			}
			_, err = tx.Exec(`INSERT INTO order_exceptions 
				(order_id, handler_id, handler_name, exception_type, description, resolved)
				VALUES (?, ?, ?, 'shortage', ?, 0)`,
				orderID, user.ID, user.Name, "批量标记缺料")
			if err != nil {
				tx.Rollback()
				return fmt.Errorf("创建异常记录失败：%v", err)
			}
			tx.Commit()
			h.recordAuditLog(orderID, user, models.ActionMarkShortage, order.Status, models.StatusShortage, remark)
			return nil
		},
		"mark_overdue": func(orderID int64, user *models.User, remark string) error {
			if user.Role != models.RoleSupervisor && user.Role != models.RoleReviewer {
				return fmt.Errorf("权限不足：操作需要外协派审核主管或服装加工厂复核负责人，当前角色为%s", roleLabel[user.Role])
			}
			order, err := h.getOrderByID(orderID)
			if err != nil {
				if err == sql.ErrNoRows {
					return fmt.Errorf("工单不存在")
				}
				return fmt.Errorf("查询工单失败：%v", err)
			}
			validStatuses := map[string]bool{
				models.StatusChecked:       true,
				models.StatusPendingReview: true,
			}
			if !validStatuses[order.Status] {
				return fmt.Errorf("状态不匹配：当前状态为%s，允许的状态为核验通过/待复核", statusLabel[order.Status])
			}
			tx, err := h.Models.DB.Begin()
			if err != nil {
				return fmt.Errorf("事务启动失败：%v", err)
			}
			now := time.Now()
			_, err = tx.Exec(`UPDATE outsourcing_orders 
				SET status = ?, updated_at = ?, data_type = ? 
				WHERE id = ?`,
				models.StatusOverdue, now, models.DataTypeOverdue, orderID)
			if err != nil {
				tx.Rollback()
				return fmt.Errorf("更新状态失败：%v", err)
			}
			_, err = tx.Exec(`INSERT INTO order_exceptions 
				(order_id, handler_id, handler_name, exception_type, description, resolved)
				VALUES (?, ?, ?, 'overdue', ?, 0)`,
				orderID, user.ID, user.Name, "批量标记逾期")
			if err != nil {
				tx.Rollback()
				return fmt.Errorf("创建异常记录失败：%v", err)
			}
			tx.Commit()
			h.recordAuditLog(orderID, user, models.ActionMarkOverdue, order.Status, models.StatusOverdue, remark)
			return nil
		},
		"submit_review": func(orderID int64, user *models.User, remark string) error {
			if user.Role != models.RoleSupervisor {
				return fmt.Errorf("权限不足：操作需要外协派审核主管，当前角色为%s", roleLabel[user.Role])
			}
			order, err := h.getOrderByID(orderID)
			if err != nil {
				if err == sql.ErrNoRows {
					return fmt.Errorf("工单不存在")
				}
				return fmt.Errorf("查询工单失败：%v", err)
			}
			if order.Status != models.StatusChecked {
				return fmt.Errorf("状态不匹配：当前状态为%s，仅允许核验通过状态提交复核", statusLabel[order.Status])
			}
			err = h.updateOrderStatus(orderID, models.StatusPendingReview, user)
			if err != nil {
				return fmt.Errorf("更新状态失败：%v", err)
			}
			h.recordAuditLog(orderID, user, models.ActionSubmitReview, order.Status, models.StatusPendingReview, remark)
			return nil
		},
	}

	handler, ok := actionHandlers[req.Action]
	if !ok {
		h.jsonResponse(w, http.StatusBadRequest, "不支持的批量操作："+req.Action, nil)
		return
	}

	for _, orderID := range req.Ids {
		err := handler(orderID, user, req.Remark)
		if err != nil {
			result.FailedIds = append(result.FailedIds, orderID)
			result.FailReasons[orderID] = err.Error()
		} else {
			result.SuccessIds = append(result.SuccessIds, orderID)
		}
	}

	h.jsonResponse(w, http.StatusOK, "批量处理完成", result)
}

func (h *Handler) GetStatistics(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	_, err = h.Models.DB.Exec(`UPDATE outsourcing_orders SET current_group = ? WHERE 1=1`, models.GroupNormal)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "更新分组失败", nil)
		return
	}
	_, err = h.Models.DB.Exec(`UPDATE outsourcing_orders SET current_group = ? WHERE DATE(deadline) <= DATE('now')`, models.GroupOverdue)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "更新逾期分组失败", nil)
		return
	}
	_, err = h.Models.DB.Exec(`UPDATE outsourcing_orders SET current_group = ? WHERE DATE(deadline) > DATE('now') AND DATE(deadline) <= DATE('now', '+3 days')`, models.GroupExpiring)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "更新临期分组失败", nil)
		return
	}

	var stats models.Statistics

	statusQuery := `SELECT 
		COUNT(*) as total,
		SUM(CASE WHEN status = 'registered' THEN 1 ELSE 0 END) as registered,
		SUM(CASE WHEN status = 'pending_check' THEN 1 ELSE 0 END) as pending_check,
		SUM(CASE WHEN status = 'checking' THEN 1 ELSE 0 END) as checking,
		SUM(CASE WHEN status = 'checked' THEN 1 ELSE 0 END) as checked,
		SUM(CASE WHEN status = 'pending_review' THEN 1 ELSE 0 END) as pending_review,
		SUM(CASE WHEN status = 'archived' THEN 1 ELSE 0 END) as archived,
		SUM(CASE WHEN status = 'returned' THEN 1 ELSE 0 END) as returned,
		SUM(CASE WHEN status = 'shortage' THEN 1 ELSE 0 END) as shortage,
		SUM(CASE WHEN status = 'overdue' THEN 1 ELSE 0 END) as overdue,
		SUM(CASE WHEN status = 'conflict' THEN 1 ELSE 0 END) as conflict
		FROM outsourcing_orders`

	err = h.Models.DB.QueryRow(statusQuery).Scan(
		&stats.Total, &stats.Registered, &stats.PendingCheck, &stats.Checking, &stats.Checked,
		&stats.PendingReview, &stats.Archived, &stats.Returned, &stats.Shortage, &stats.Overdue, &stats.Conflict,
	)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "查询状态统计失败", nil)
		return
	}

	groupQuery := `SELECT 
		SUM(CASE WHEN current_group = 'normal' THEN 1 ELSE 0 END) as normal_group,
		SUM(CASE WHEN current_group = 'expiring' THEN 1 ELSE 0 END) as expiring_group,
		SUM(CASE WHEN current_group = 'overdue' THEN 1 ELSE 0 END) as overdue_group
		FROM outsourcing_orders`

	err = h.Models.DB.QueryRow(groupQuery).Scan(&stats.NormalGroup, &stats.ExpiringGroup, &stats.OverdueGroup)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "查询分组统计失败", nil)
		return
	}

	dataTypeStats := map[string]int{}
	dataTypeRows, err := h.Models.DB.Query(`SELECT data_type, COUNT(*) as count FROM outsourcing_orders GROUP BY data_type`)
	if err == nil {
		defer dataTypeRows.Close()
		for dataTypeRows.Next() {
			var dt string
			var count int
			err := dataTypeRows.Scan(&dt, &count)
			if err == nil {
				dataTypeStats[dt] = count
			}
		}
	}

	result := map[string]interface{}{
		"status":      stats,
		"data_types":  dataTypeStats,
		"groups": map[string]int{
			"normal":   stats.NormalGroup,
			"expiring": stats.ExpiringGroup,
			"overdue":  stats.OverdueGroup,
		},
	}

	h.jsonResponse(w, http.StatusOK, "获取成功", result)
}

func (h *Handler) UploadEvidence(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	var req struct {
		OrderID     int64  `json:"order_id"`
		Type        string `json:"type"`
		FileName    string `json:"file_name"`
		FileUrl     string `json:"file_url"`
		Description string `json:"description"`
	}
	if err := h.parseBody(r, &req); err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "请求参数错误", nil)
		return
	}

	if req.OrderID == 0 || req.FileName == "" || req.FileUrl == "" {
		h.jsonResponse(w, http.StatusBadRequest, "必填参数不能为空", nil)
		return
	}

	_, err = h.getOrderByID(req.OrderID)
	if err != nil {
		if err == sql.ErrNoRows {
			h.jsonResponse(w, http.StatusNotFound, "工单不存在", nil)
			return
		}
		h.jsonResponse(w, http.StatusInternalServerError, "查询工单失败", nil)
		return
	}

	now := time.Now()
	result, err := h.Models.DB.Exec(`INSERT INTO order_evidence 
		(order_id, uploader_id, uploader_name, type, file_name, file_url, description, uploaded_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		req.OrderID, user.ID, user.Name, req.Type, req.FileName, req.FileUrl, req.Description, now)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "上传凭证失败", nil)
		return
	}

	evidenceID, _ := result.LastInsertId()

	h.recordAuditLog(req.OrderID, user, models.ActionUploadEvidence, "", "", "上传凭证: "+req.FileName)

	evidence := models.OrderEvidence{
		ID:           evidenceID,
		OrderID:      req.OrderID,
		UploaderID:   user.ID,
		UploaderName: user.Name,
		Type:         req.Type,
		FileName:     req.FileName,
		FileUrl:      req.FileUrl,
		Description:  req.Description,
		UploadedAt:   now,
	}

	h.jsonResponse(w, http.StatusOK, "上传成功", evidence)
}

func (h *Handler) GetAuditLogs(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	orderIDStr := r.URL.Query().Get("order_id")
	whereSQL := "1=1"
	args := []interface{}{}

	if orderIDStr != "" {
		orderID, err := strconv.ParseInt(orderIDStr, 10, 64)
		if err == nil {
			whereSQL = "order_id = ?"
			args = append(args, orderID)
		}
	}

	querySQL := `SELECT id, order_id, operator_id, operator_name, operator_role, action, 
		old_status, new_status, remark, created_at 
		FROM audit_logs WHERE ` + whereSQL + ` ORDER BY id DESC`

	rows, err := h.Models.DB.Query(querySQL, args...)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "查询审计日志失败", nil)
		return
	}
	defer rows.Close()

	logs := []models.AuditLog{}
	for rows.Next() {
		var a models.AuditLog
		var oldStatus, newStatus sql.NullString
		err := rows.Scan(&a.ID, &a.OrderID, &a.OperatorID, &a.OperatorName, &a.OperatorRole,
			&a.Action, &oldStatus, &newStatus, &a.Remark, &a.CreatedAt)
		if err != nil {
			continue
		}
		if oldStatus.Valid {
			a.OldStatus = &oldStatus.String
		}
		if newStatus.Valid {
			a.NewStatus = &newStatus.String
		}
		logs = append(logs, a)
	}

	h.jsonResponse(w, http.StatusOK, "获取成功", logs)
}

func (h *Handler) GetOrderAuditLogs(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	orderID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		h.jsonResponse(w, http.StatusBadRequest, "无效的工单ID", nil)
		return
	}

	querySQL := `SELECT id, order_id, operator_id, operator_name, operator_role, action, 
		old_status, new_status, remark, created_at 
		FROM audit_logs WHERE order_id = ? ORDER BY id DESC`

	rows, err := h.Models.DB.Query(querySQL, orderID)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "查询审计日志失败", nil)
		return
	}
	defer rows.Close()

	logs := []models.AuditLog{}
	for rows.Next() {
		var a models.AuditLog
		var oldStatus, newStatus sql.NullString
		err := rows.Scan(&a.ID, &a.OrderID, &a.OperatorID, &a.OperatorName, &a.OperatorRole,
			&a.Action, &oldStatus, &newStatus, &a.Remark, &a.CreatedAt)
		if err != nil {
			continue
		}
		if oldStatus.Valid {
			a.OldStatus = &oldStatus.String
		}
		if newStatus.Valid {
			a.NewStatus = &newStatus.String
		}
		logs = append(logs, a)
	}

	h.jsonResponse(w, http.StatusOK, "获取成功", logs)
}

func (h *Handler) GetAllAuditLogs(w http.ResponseWriter, r *http.Request) {
	user, err := h.getCurrentUserFromToken(r)
	if err != nil || user == nil {
		h.jsonResponse(w, http.StatusUnauthorized, "未登录或登录已过期", nil)
		return
	}

	orderNo := r.URL.Query().Get("order_no")
	operatorName := r.URL.Query().Get("operator_name")
	operatorRole := r.URL.Query().Get("operator_role")
	action := r.URL.Query().Get("action")

	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	if page < 1 {
		page = 1
	}
	pageSize, _ := strconv.Atoi(r.URL.Query().Get("page_size"))
	if pageSize < 1 {
		pageSize = 10
	}
	offset := (page - 1) * pageSize

	whereClauses := []string{"1=1"}
	args := []interface{}{}
	joinClause := ""

	if orderNo != "" {
		joinClause = " LEFT JOIN outsourcing_orders o ON a.order_id = o.id"
		whereClauses = append(whereClauses, "o.order_no LIKE ?")
		args = append(args, "%"+orderNo+"%")
	}
	if operatorName != "" {
		whereClauses = append(whereClauses, "a.operator_name LIKE ?")
		args = append(args, "%"+operatorName+"%")
	}
	if operatorRole != "" {
		whereClauses = append(whereClauses, "a.operator_role = ?")
		args = append(args, operatorRole)
	}
	if action != "" {
		whereClauses = append(whereClauses, "a.action = ?")
		args = append(args, action)
	}

	whereSQL := strings.Join(whereClauses, " AND ")

	countSQL := "SELECT COUNT(*) FROM audit_logs a" + joinClause + " WHERE " + whereSQL
	var total int
	err = h.Models.DB.QueryRow(countSQL, args...).Scan(&total)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "查询总数失败", nil)
		return
	}

	querySQL := `SELECT a.id, a.order_id, a.operator_id, a.operator_name, a.operator_role, a.action, 
		a.old_status, a.new_status, a.remark, a.created_at 
		FROM audit_logs a` + joinClause + " WHERE " + whereSQL + ` ORDER BY a.id DESC LIMIT ? OFFSET ?`
	queryArgs := append([]interface{}{}, args...)
	queryArgs = append(queryArgs, pageSize, offset)

	rows, err := h.Models.DB.Query(querySQL, queryArgs...)
	if err != nil {
		h.jsonResponse(w, http.StatusInternalServerError, "查询审计日志失败", nil)
		return
	}
	defer rows.Close()

	logs := []models.AuditLog{}
	for rows.Next() {
		var a models.AuditLog
		var oldStatus, newStatus sql.NullString
		err := rows.Scan(&a.ID, &a.OrderID, &a.OperatorID, &a.OperatorName, &a.OperatorRole,
			&a.Action, &oldStatus, &newStatus, &a.Remark, &a.CreatedAt)
		if err != nil {
			continue
		}
		if oldStatus.Valid {
			a.OldStatus = &oldStatus.String
		}
		if newStatus.Valid {
			a.NewStatus = &newStatus.String
		}
		logs = append(logs, a)
	}

	result := map[string]interface{}{
		"list":  logs,
		"total": total,
		"page":  page,
		"size":  pageSize,
	}
	h.jsonResponse(w, http.StatusOK, "获取成功", result)
}