package handlers

import (
	"database/sql"
	"encoding/csv"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"gas-repair-backend/middleware"
	"gas-repair-backend/models"
)

type RepairOrderHandler struct {
	DB *sql.DB
}

func enrichWorkflowNode(o *models.RepairOrder) {
	hasDispatch := o.DispatchTime != "" && !strings.HasPrefix(o.DispatchTime, "0001")
	hasCallback := o.CallbackTime != "" && !strings.HasPrefix(o.CallbackTime, "0001")
	hasConflict := o.ExceptionReason != "" && strings.Contains(o.ExceptionReason, "冲突")

	o.CanCallback = false
	o.CanConfirm = false

	if hasConflict {
		o.WorkflowNode = models.NodeConflict
		return
	}

	switch o.Status {
	case "已同步":
		o.WorkflowNode = models.NodeSynced
	case "审核通过":
		if !hasDispatch {
			o.WorkflowNode = models.NodeConflict
			if o.ExceptionReason == "" {
				o.ExceptionReason = "状态冲突：工单审核通过但未派工，流程异常"
			}
		} else if hasCallback {
			o.WorkflowNode = models.NodeCallbackDone
			o.CanConfirm = true
		} else {
			o.WorkflowNode = models.NodeCallbackAvail
			o.CanCallback = true
		}
	case "待审核":
		if hasDispatch {
			o.WorkflowNode = models.NodeDispatched
		} else {
			o.WorkflowNode = models.NodePendingDispatch
		}
	default:
		o.WorkflowNode = models.NodePendingDispatch
	}
}

func nodeLabel(node string) string {
	switch node {
	case models.NodePendingDispatch:
		return "待派工"
	case models.NodeDispatched:
		return "已派工"
	case models.NodeApproved:
		return "审核通过"
	case models.NodeCallbackAvail:
		return "可回访"
	case models.NodeCallbackDone:
		return "已回访"
	case models.NodeSynced:
		return "已同步"
	case models.NodeConflict:
		return "状态冲突"
	default:
		return "未知节点"
	}
}

func computeCurrentNode(status, dispatchTime, callbackTime, exceptionReason string) string {
	o := &models.RepairOrder{
		Status:          status,
		DispatchTime:    dispatchTime,
		CallbackTime:    callbackTime,
		ExceptionReason: exceptionReason,
	}
	enrichWorkflowNode(o)
	return o.WorkflowNode
}

func (h *RepairOrderHandler) List(w http.ResponseWriter, r *http.Request) {
	query := r.URL.Query()

	status := query.Get("status")
	source := query.Get("source")
	urgency := query.Get("urgency")
	search := query.Get("search")
	page, _ := strconv.Atoi(query.Get("page"))
	pageSize, _ := strconv.Atoi(query.Get("page_size"))

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 10
	}

	var conditions []string
	var args []interface{}

	if status != "" {
		conditions = append(conditions, "status = ?")
		args = append(args, status)
	}
	if source != "" {
		conditions = append(conditions, "source = ?")
		args = append(args, source)
	}
	if urgency != "" {
		conditions = append(conditions, "urgency = ?")
		args = append(args, urgency)
	}
	if search != "" {
		conditions = append(conditions, "(order_no LIKE ? OR reporter_name LIKE ? OR reporter_phone LIKE ? OR reporter_address LIKE ?)")
		s := "%" + search + "%"
		args = append(args, s, s, s, s)
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	var total int
	countSQL := "SELECT COUNT(*) FROM repair_orders " + whereClause
	h.DB.QueryRow(countSQL, args...).Scan(&total)

	offset := (page - 1) * pageSize
	querySQL := "SELECT id, order_no, reporter_name, reporter_phone, reporter_address, report_time, urgency, description, source, import_batch_id, status, assigned_agent_id, assigned_supervisor_id, confirmed_manager_id, dispatch_time, process_time, callback_time, correction_reason, exception_reason, is_overdue, evidence_missing, version, created_at, updated_at FROM repair_orders " + whereClause + " ORDER BY created_at DESC LIMIT ? OFFSET ?"
	args = append(args, pageSize, offset)

	rows, err := h.DB.Query(querySQL, args...)
	if err != nil {
		writeError(w, 500, "查询失败")
		return
	}
	defer rows.Close()

	var orders []models.RepairOrder
	for rows.Next() {
		var o models.RepairOrder
		var dispatchTime, processTime, callbackTime, correctionReason, exceptionReason, importBatchID sql.NullString
		err := rows.Scan(
			&o.ID, &o.OrderNo, &o.ReporterName, &o.ReporterPhone, &o.ReporterAddress,
			&o.ReportTime, &o.Urgency, &o.Description, &o.Source, &importBatchID,
			&o.Status, &o.AssignedAgentID, &o.AssignedSupervisorID, &o.ConfirmedManagerID,
			&dispatchTime, &processTime, &callbackTime, &correctionReason, &exceptionReason,
			&o.IsOverdue, &o.EvidenceMissing, &o.Version, &o.CreatedAt, &o.UpdatedAt,
		)
		if err != nil {
			writeError(w, 500, "数据解析失败")
			return
		}
		o.ImportBatchID = importBatchID.String
		o.DispatchTime = dispatchTime.String
		o.ProcessTime = processTime.String
		o.CallbackTime = callbackTime.String
		o.CorrectionReason = correctionReason.String
		o.ExceptionReason = exceptionReason.String
		orders = append(orders, o)
	}

	if orders == nil {
		orders = []models.RepairOrder{}
	}

	for i := range orders {
		enrichWorkflowNode(&orders[i])
	}

	writeSuccess(w, models.OrderListResponse{
		Orders: orders,
		Total:  total,
		Page:   page,
		Size:   pageSize,
	})
}

func (h *RepairOrderHandler) Get(w http.ResponseWriter, r *http.Request) {
	idStr := r.URL.Path[len("/api/orders/"):]
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		writeError(w, 400, "无效的工单ID")
		return
	}

	var o models.RepairOrder
	var dispatchTime, processTime, callbackTime, correctionReason, exceptionReason, importBatchID sql.NullString
	err = h.DB.QueryRow(
		"SELECT id, order_no, reporter_name, reporter_phone, reporter_address, report_time, urgency, description, source, import_batch_id, status, assigned_agent_id, assigned_supervisor_id, confirmed_manager_id, dispatch_time, process_time, callback_time, correction_reason, exception_reason, is_overdue, evidence_missing, version, created_at, updated_at FROM repair_orders WHERE id = ?",
		id,
	).Scan(
		&o.ID, &o.OrderNo, &o.ReporterName, &o.ReporterPhone, &o.ReporterAddress,
		&o.ReportTime, &o.Urgency, &o.Description, &o.Source, &importBatchID,
		&o.Status, &o.AssignedAgentID, &o.AssignedSupervisorID, &o.ConfirmedManagerID,
		&dispatchTime, &processTime, &callbackTime, &correctionReason, &exceptionReason,
		&o.IsOverdue, &o.EvidenceMissing, &o.Version, &o.CreatedAt, &o.UpdatedAt,
	)
	if err != nil {
		writeError(w, 404, "工单不存在")
		return
	}

	o.ImportBatchID = importBatchID.String
	o.DispatchTime = dispatchTime.String
	o.ProcessTime = processTime.String
	o.CallbackTime = callbackTime.String
	o.CorrectionReason = correctionReason.String
	o.ExceptionReason = exceptionReason.String

	resp := models.RepairOrderResponse{RepairOrder: o}

	if o.Source == "import" {
		rows, err := h.DB.Query(
			"SELECT id, order_id, field_name, online_value, import_value, created_at FROM import_diffs WHERE order_id = ?",
			id,
		)
		if err == nil {
			defer rows.Close()
			for rows.Next() {
				var d models.ImportDiff
				rows.Scan(&d.ID, &d.OrderID, &d.FieldName, &d.OnlineValue, &d.ImportValue, &d.CreatedAt)
				resp.Diffs = append(resp.Diffs, d)
			}
		}
	}

	histRows, err := h.DB.Query(
		"SELECT id, order_id, from_status, to_status, operator_id, operator_role, action, reason, created_at FROM repair_order_history WHERE order_id = ? ORDER BY created_at DESC",
		id,
	)
	if err == nil {
		defer histRows.Close()
		for histRows.Next() {
			var h2 models.RepairOrderHistory
			histRows.Scan(&h2.ID, &h2.OrderID, &h2.FromStatus, &h2.ToStatus, &h2.OperatorID, &h2.OperatorRole, &h2.Action, &h2.Reason, &h2.CreatedAt)
			resp.History = append(resp.History, h2)
		}
	}

	enrichWorkflowNode(&resp.RepairOrder)
	writeSuccess(w, resp)
}

func (h *RepairOrderHandler) Create(w http.ResponseWriter, r *http.Request) {
	user, err := middleware.GetUserFromContext(r)
	if err != nil || user.Role != "agent" {
		writeErrorWithCode(w, http.StatusForbidden, 403, "仅客服坐席可创建工单", "CROSS_ROLE")
		return
	}

	var req models.CreateOrderRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, 400, "请求参数错误")
		return
	}

	if req.OrderNo == "" || req.ReporterName == "" || req.ReporterPhone == "" || req.ReporterAddress == "" || req.ReportTime == "" {
		writeError(w, 400, "必填字段不能为空")
		return
	}

	if req.Source == "" {
		req.Source = "online"
	}
	if req.Urgency == "" {
		req.Urgency = "normal"
	}

	res, err := h.DB.Exec(
		`INSERT INTO repair_orders (order_no, reporter_name, reporter_phone, reporter_address, report_time, urgency, description, source, import_batch_id, status, assigned_agent_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '待审核', ?)`,
		req.OrderNo, req.ReporterName, req.ReporterPhone, req.ReporterAddress, req.ReportTime, req.Urgency, req.Description, req.Source, req.ImportBatchID, user.ID,
	)
	if err != nil {
		if strings.Contains(err.Error(), "UNIQUE") {
			writeError(w, 409, "工单号已存在")
			return
		}
		writeError(w, 500, "创建失败")
		return
	}

	orderID, _ := res.LastInsertId()

	_, err = h.DB.Exec(
		"INSERT INTO repair_order_history (order_id, from_status, to_status, operator_id, operator_role, action, reason) VALUES (?, '', '待审核', ?, 'agent', '创建工单', '')",
		orderID, user.ID,
	)
	if err != nil {
		writeError(w, 500, "记录历史失败")
		return
	}

	writeSuccess(w, map[string]interface{}{"id": orderID, "order_no": req.OrderNo})
}

func (h *RepairOrderHandler) Update(w http.ResponseWriter, r *http.Request) {
	user, err := middleware.GetUserFromContext(r)
	if err != nil || user.Role != "agent" {
		writeErrorWithCode(w, http.StatusForbidden, 403, "仅客服坐席可修改工单", "CROSS_ROLE")
		return
	}

	idStr := r.URL.Path[len("/api/orders/"):]
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		writeError(w, 400, "无效的工单ID")
		return
	}

	var req models.UpdateOrderRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, 400, "请求参数错误")
		return
	}

	var currentStatus string
	var currentVersion int
	err = h.DB.QueryRow("SELECT status, version FROM repair_orders WHERE id = ?", id).Scan(&currentStatus, &currentVersion)
	if err != nil {
		writeError(w, 404, "工单不存在")
		return
	}

	if currentStatus != "待审核" {
		writeError(w, 400, "仅待审核状态的工单可修改")
		return
	}

	if vErr := middleware.ValidateVersion(h.DB, id, req.Version); vErr != nil {
		middleware.WriteValidationError(w, vErr)
		return
	}

	now := time.Now().Format("2006-01-02 15:04:05")
	_, err = h.DB.Exec(
		`UPDATE repair_orders SET reporter_name=?, reporter_phone=?, reporter_address=?, report_time=?, urgency=?, description=?, version=version+1, updated_at=? WHERE id=?`,
		req.ReporterName, req.ReporterPhone, req.ReporterAddress, req.ReportTime, req.Urgency, req.Description, now, id,
	)
	if err != nil {
		writeError(w, 500, "更新失败")
		return
	}

	_, err = h.DB.Exec(
		"INSERT INTO repair_order_history (order_id, from_status, to_status, operator_id, operator_role, action, reason) VALUES (?, '待审核', '待审核', ?, 'agent', '修改工单', '')",
		id, user.ID,
	)
	if err != nil {
		writeError(w, 500, "记录历史失败")
		return
	}

	writeSuccess(w, map[string]interface{}{"id": id})
}

func (h *RepairOrderHandler) Review(w http.ResponseWriter, r *http.Request) {
	user, err := middleware.GetUserFromContext(r)
	if err != nil || user.Role != "supervisor" {
		writeErrorWithCode(w, http.StatusForbidden, 403, "仅安检主管可审核工单", "CROSS_ROLE")
		return
	}

	idStr := strings.TrimPrefix(r.URL.Path, "/api/orders/")
	idStr = strings.TrimSuffix(idStr, "/review")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		writeError(w, 400, "无效的工单ID")
		return
	}

	var req models.ReviewRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, 400, "请求参数错误")
		return
	}

	var currentStatus string
	var currentVersion int
	var assignedAgentID int64
	var currentDispatchTime sql.NullString
	var currentCallbackTime sql.NullString
	var currentExceptionReason sql.NullString
	err = h.DB.QueryRow("SELECT status, version, assigned_agent_id, dispatch_time, callback_time, exception_reason FROM repair_orders WHERE id = ?", id).Scan(&currentStatus, &currentVersion, &assignedAgentID, &currentDispatchTime, &currentCallbackTime, &currentExceptionReason)
	if err != nil {
		writeError(w, 404, "工单不存在")
		return
	}

	dispatchTimeStr := ""
	if currentDispatchTime.Valid {
		dispatchTimeStr = currentDispatchTime.String
	}
	callbackTimeStr := ""
	if currentCallbackTime.Valid {
		callbackTimeStr = currentCallbackTime.String
	}
	exceptionReasonStr := ""
	if currentExceptionReason.Valid {
		exceptionReasonStr = currentExceptionReason.String
	}
	currentNode := computeCurrentNode(currentStatus, dispatchTimeStr, callbackTimeStr, exceptionReasonStr)

	hasDispatch := dispatchTimeStr != "" && !strings.HasPrefix(dispatchTimeStr, "0001")

	if !hasDispatch {
		exceptionMsg := "审核失败：工单当前节点为「" + nodeLabel(currentNode) + "」，未派工的工单不可审核，请先完成抢险派工"
		h.DB.Exec("UPDATE repair_orders SET exception_reason=?, updated_at=datetime('now') WHERE id=?", exceptionMsg, id)
		h.DB.Exec(
			"INSERT INTO repair_order_history (order_id, from_status, to_status, operator_id, operator_role, action, reason) VALUES (?, ?, ?, ?, 'supervisor', '审核拦截', ?)",
			id, currentStatus, currentStatus, user.ID, exceptionMsg,
		)
		writeErrorWithCode(w, http.StatusBadRequest, 400, exceptionMsg, "INVALID_NODE_TRANSITION")
		return
	}

	if currentNode != models.NodeDispatched {
		exceptionMsg := "审核失败：工单当前节点为「" + nodeLabel(currentNode) + "」，仅已派工状态可审核"
		h.DB.Exec("UPDATE repair_orders SET exception_reason=?, updated_at=datetime('now') WHERE id=?", exceptionMsg, id)
		writeErrorWithCode(w, http.StatusBadRequest, 400, exceptionMsg, "INVALID_NODE_TRANSITION")
		return
	}

	if currentStatus != "待审核" {
		exceptionMsg := "审核失败：工单当前节点为「" + nodeLabel(currentNode) + "」，仅已派工状态可审核"
		h.DB.Exec("UPDATE repair_orders SET exception_reason=?, updated_at=datetime('now') WHERE id=?", exceptionMsg, id)
		writeErrorWithCode(w, http.StatusBadRequest, 400, exceptionMsg, "INVALID_STATUS_TRANSITION")
		return
	}

	if vErr := middleware.ValidateVersion(h.DB, id, req.Version); vErr != nil {
		h.DB.Exec("UPDATE repair_orders SET exception_reason='审核失败：数据已被其他用户修改，当前节点已变化', updated_at=datetime('now') WHERE id=?", id)
		middleware.WriteValidationError(w, vErr)
		return
	}

	now := time.Now().Format("2006-01-02 15:04:05")

	if req.Action == "approve" {
		sErr := middleware.ValidateStatusFlow("待审核", "审核通过")
		if sErr != nil {
			middleware.WriteValidationError(w, sErr)
			return
		}

		_, err = h.DB.Exec(
			"UPDATE repair_orders SET status='审核通过', assigned_supervisor_id=?, process_time=?, exception_reason='', version=version+1, updated_at=? WHERE id=?",
			user.ID, now, now, id,
		)
		if err != nil {
			writeError(w, 500, "审核失败")
			return
		}

		_, err = h.DB.Exec(
			"INSERT INTO repair_order_history (order_id, from_status, to_status, operator_id, operator_role, action, reason) VALUES (?, '待审核', '审核通过', ?, 'supervisor', '审核通过', '')",
			id, user.ID,
		)

		_, _ = h.DB.Exec(
			"INSERT INTO notifications (user_id, order_id, type, message) VALUES (?, ?, 'approved', ?)",
			assignedAgentID, id, fmt.Sprintf("工单已审核通过，等待处置回访"),
		)

	} else if req.Action == "return" {
		if req.CorrectionReason == "" {
			writeError(w, 400, "退回原因不能为空")
			return
		}

		_, err = h.DB.Exec(
			"UPDATE repair_orders SET correction_reason=?, exception_reason='', version=version+1, updated_at=? WHERE id=?",
			req.CorrectionReason, now, id,
		)
		if err != nil {
			writeError(w, 500, "退回失败")
			return
		}

		_, err = h.DB.Exec(
			"INSERT INTO repair_order_history (order_id, from_status, to_status, operator_id, operator_role, action, reason) VALUES (?, '待审核', '待审核', ?, 'supervisor', '退回补正', ?)",
			id, user.ID, req.CorrectionReason,
		)

		_, _ = h.DB.Exec(
			"INSERT INTO notifications (user_id, order_id, type, message) VALUES (?, ?, 'returned', ?)",
			assignedAgentID, id, fmt.Sprintf("工单已被退回，原因：%s", req.CorrectionReason),
		)

	} else {
		writeError(w, 400, "无效的审核操作")
		return
	}

	writeSuccess(w, map[string]interface{}{"id": id, "action": req.Action})
}

func (h *RepairOrderHandler) Confirm(w http.ResponseWriter, r *http.Request) {
	user, err := middleware.GetUserFromContext(r)
	if err != nil || user.Role != "manager" {
		writeErrorWithCode(w, http.StatusForbidden, 403, "仅运营负责人可确认工单", "CROSS_ROLE")
		return
	}

	idStr := strings.TrimPrefix(r.URL.Path, "/api/orders/")
	idStr = strings.TrimSuffix(idStr, "/confirm")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		writeError(w, 400, "无效的工单ID")
		return
	}

	var currentStatus string
	var currentCallbackTime sql.NullString
	err = h.DB.QueryRow("SELECT status, callback_time FROM repair_orders WHERE id = ?", id).Scan(&currentStatus, &currentCallbackTime)
	if err != nil {
		writeError(w, 404, "工单不存在")
		return
	}

	sErr := middleware.ValidateStatusFlow(currentStatus, "已同步")
	if sErr != nil {
		callbackTimeStr := ""
		if currentCallbackTime.Valid {
			callbackTimeStr = currentCallbackTime.String
		}
		curNode := computeCurrentNode(currentStatus, "", callbackTimeStr, "")
		exceptionMsg := "确认失败：工单当前节点为「" + nodeLabel(curNode) + "」，仅已回访状态可确认同步"
		h.DB.Exec("UPDATE repair_orders SET exception_reason=?, updated_at=datetime('now') WHERE id=?", exceptionMsg, id)
		middleware.WriteValidationError(w, sErr)
		return
	}

	if !currentCallbackTime.Valid || currentCallbackTime.String == "" || strings.HasPrefix(currentCallbackTime.String, "0001") {
		exceptionMsg := "确认失败：工单当前节点为「可回访」，尚未完成处置回访，请先完成回访后再确认同步"
		h.DB.Exec("UPDATE repair_orders SET exception_reason=?, updated_at=datetime('now') WHERE id=?", exceptionMsg, id)
		writeErrorWithCode(w, http.StatusBadRequest, 400, exceptionMsg, "INVALID_STATUS_TRANSITION")
		return
	}

	now := time.Now().Format("2006-01-02 15:04:05")
	_, err = h.DB.Exec(
		"UPDATE repair_orders SET status='已同步', confirmed_manager_id=?, exception_reason='', version=version+1, updated_at=? WHERE id=?",
		user.ID, now, id,
	)
	if err != nil {
		writeError(w, 500, "确认失败")
		return
	}

	_, err = h.DB.Exec(
		"INSERT INTO repair_order_history (order_id, from_status, to_status, operator_id, operator_role, action, reason) VALUES (?, '审核通过', '已同步', ?, 'manager', '确认同步', '')",
		id, user.ID,
	)
	if err != nil {
		writeError(w, 500, "记录历史失败")
		return
	}

	writeSuccess(w, map[string]interface{}{"id": id})
}

func (h *RepairOrderHandler) Correct(w http.ResponseWriter, r *http.Request) {
	user, err := middleware.GetUserFromContext(r)
	if err != nil || user.Role != "agent" {
		writeErrorWithCode(w, http.StatusForbidden, 403, "仅客服坐席可补正工单", "CROSS_ROLE")
		return
	}

	idStr := strings.TrimPrefix(r.URL.Path, "/api/orders/")
	idStr = strings.TrimSuffix(idStr, "/correct")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		writeError(w, 400, "无效的工单ID")
		return
	}

	var req models.CorrectRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, 400, "请求参数错误")
		return
	}

	var currentStatus string
	var currentCorrectionReason string
	err = h.DB.QueryRow("SELECT status, correction_reason FROM repair_orders WHERE id = ?", id).Scan(&currentStatus, &currentCorrectionReason)
	if err != nil {
		writeError(w, 404, "工单不存在")
		return
	}

	if currentStatus != "待审核" || currentCorrectionReason == "" {
		writeError(w, 400, "仅被退回的工单可补正")
		return
	}

	if vErr := middleware.ValidateVersion(h.DB, id, req.Version); vErr != nil {
		middleware.WriteValidationError(w, vErr)
		return
	}

	now := time.Now().Format("2006-01-02 15:04:05")
	_, err = h.DB.Exec(
		`UPDATE repair_orders SET reporter_name=?, reporter_phone=?, reporter_address=?, report_time=?, urgency=?, description=?, correction_reason='', evidence_missing=0, version=version+1, updated_at=? WHERE id=?`,
		req.ReporterName, req.ReporterPhone, req.ReporterAddress, req.ReportTime, req.Urgency, req.Description, now, id,
	)
	if err != nil {
		writeError(w, 500, "补正失败")
		return
	}

	_, err = h.DB.Exec(
		"INSERT INTO repair_order_history (order_id, from_status, to_status, operator_id, operator_role, action, reason) VALUES (?, '待审核', '待审核', ?, 'agent', '补正提交', '')",
		id, user.ID,
	)
	if err != nil {
		writeError(w, 500, "记录历史失败")
		return
	}

	writeSuccess(w, map[string]interface{}{"id": id})
}

func (h *RepairOrderHandler) Dispatch(w http.ResponseWriter, r *http.Request) {
	user, err := middleware.GetUserFromContext(r)
	if err != nil || user.Role != "agent" {
		writeErrorWithCode(w, http.StatusForbidden, 403, "仅客服坐席可派工", "CROSS_ROLE")
		return
	}

	idStr := strings.TrimPrefix(r.URL.Path, "/api/orders/")
	idStr = strings.TrimSuffix(idStr, "/dispatch")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		writeError(w, 400, "无效的工单ID")
		return
	}

	var req models.DispatchRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, 400, "请求参数错误")
		return
	}

	var currentStatus string
	var currentVersion int
	var currentDispatchTime sql.NullString
	err = h.DB.QueryRow("SELECT status, version, dispatch_time FROM repair_orders WHERE id = ?", id).Scan(&currentStatus, &currentVersion, &currentDispatchTime)
	if err != nil {
		writeError(w, 404, "工单不存在")
		return
	}

	if currentStatus != "待审核" {
		dispatchTimeStr := ""
		if currentDispatchTime.Valid {
			dispatchTimeStr = currentDispatchTime.String
		}
		curNode := computeCurrentNode(currentStatus, dispatchTimeStr, "", "")
		exceptionMsg := "派工失败：工单当前节点为「" + nodeLabel(curNode) + "」，仅待派工状态可派工"
		h.DB.Exec("UPDATE repair_orders SET exception_reason=?, updated_at=datetime('now') WHERE id=?", exceptionMsg, id)
		writeErrorWithCode(w, http.StatusBadRequest, 400, exceptionMsg, "INVALID_STATUS_TRANSITION")
		return
	}

	if currentDispatchTime.Valid && currentDispatchTime.String != "" && !strings.HasPrefix(currentDispatchTime.String, "0001") {
		exceptionMsg := "派工失败：该工单已于 " + currentDispatchTime.String + " 完成派工，当前节点「已派工」，请勿重复派工"
		h.DB.Exec("UPDATE repair_orders SET exception_reason=?, updated_at=datetime('now') WHERE id=?", exceptionMsg, id)
		writeErrorWithCode(w, http.StatusBadRequest, 400, exceptionMsg, "DUPLICATE_SUBMIT")
		return
	}

	if vErr := middleware.ValidateVersion(h.DB, id, req.Version); vErr != nil {
		h.DB.Exec("UPDATE repair_orders SET exception_reason='派工失败：数据已被其他用户修改，当前节点已变化', updated_at=datetime('now') WHERE id=?", id)
		middleware.WriteValidationError(w, vErr)
		return
	}

	now := time.Now().Format("2006-01-02 15:04:05")
	_, err = h.DB.Exec(
		"UPDATE repair_orders SET dispatch_time=?, exception_reason='', version=version+1, updated_at=? WHERE id=?",
		now, now, id,
	)
	if err != nil {
		writeError(w, 500, "派工失败")
		return
	}

	_, err = h.DB.Exec(
		"INSERT INTO repair_order_history (order_id, from_status, to_status, operator_id, operator_role, action, reason) VALUES (?, '待审核', '待审核', ?, 'agent', '抢险派工', ?)",
		id, user.ID, req.DispatchNote,
	)
	if err != nil {
		writeError(w, 500, "记录历史失败")
		return
	}

	writeSuccess(w, map[string]interface{}{"id": id})
}

func (h *RepairOrderHandler) Callback(w http.ResponseWriter, r *http.Request) {
	user, err := middleware.GetUserFromContext(r)
	if err != nil || user.Role != "agent" {
		writeErrorWithCode(w, http.StatusForbidden, 403, "仅客服坐席可回访", "CROSS_ROLE")
		return
	}

	idStr := strings.TrimPrefix(r.URL.Path, "/api/orders/")
	idStr = strings.TrimSuffix(idStr, "/callback")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		writeError(w, 400, "无效的工单ID")
		return
	}

	var req models.CallbackRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, 400, "请求参数错误")
		return
	}

	var currentStatus string
	var currentVersion int
	var currentCallbackTime sql.NullString
	err = h.DB.QueryRow("SELECT status, version, callback_time FROM repair_orders WHERE id = ?", id).Scan(&currentStatus, &currentVersion, &currentCallbackTime)
	if err != nil {
		writeError(w, 404, "工单不存在")
		return
	}

	if currentStatus != "审核通过" {
		callbackTimeStr := ""
		if currentCallbackTime.Valid {
			callbackTimeStr = currentCallbackTime.String
		}
		curNode := computeCurrentNode(currentStatus, "", callbackTimeStr, "")
		exceptionMsg := "回访失败：工单当前节点为「" + nodeLabel(curNode) + "」，仅可回访状态可处置回访"
		h.DB.Exec("UPDATE repair_orders SET exception_reason=?, updated_at=datetime('now') WHERE id=?", exceptionMsg, id)
		writeErrorWithCode(w, http.StatusBadRequest, 400, exceptionMsg, "INVALID_STATUS_TRANSITION")
		return
	}

	if currentCallbackTime.Valid && currentCallbackTime.String != "" && !strings.HasPrefix(currentCallbackTime.String, "0001") {
		exceptionMsg := "回访失败：该工单已于 " + currentCallbackTime.String + " 完成处置回访，当前节点「已回访」，请勿重复提交"
		h.DB.Exec("UPDATE repair_orders SET exception_reason=?, updated_at=datetime('now') WHERE id=?", exceptionMsg, id)
		writeErrorWithCode(w, http.StatusBadRequest, 400, exceptionMsg, "DUPLICATE_SUBMIT")
		return
	}

	if vErr := middleware.ValidateVersion(h.DB, id, req.Version); vErr != nil {
		h.DB.Exec("UPDATE repair_orders SET exception_reason='回访失败：数据已被其他用户修改，当前节点已变化', updated_at=datetime('now') WHERE id=?", id)
		middleware.WriteValidationError(w, vErr)
		return
	}

	now := time.Now().Format("2006-01-02 15:04:05")
	_, err = h.DB.Exec(
		"UPDATE repair_orders SET callback_time=?, exception_reason='', version=version+1, updated_at=? WHERE id=?",
		now, now, id,
	)
	if err != nil {
		writeError(w, 500, "回访失败")
		return
	}

	_, err = h.DB.Exec(
		"INSERT INTO repair_order_history (order_id, from_status, to_status, operator_id, operator_role, action, reason) VALUES (?, '审核通过', '审核通过', ?, 'agent', '处置回访', ?)",
		id, user.ID, req.CallbackResult,
	)
	if err != nil {
		writeError(w, 500, "记录历史失败")
		return
	}

	writeSuccess(w, map[string]interface{}{"id": id})
}

func (h *RepairOrderHandler) ExportCSV(w http.ResponseWriter, r *http.Request) {
	query := r.URL.Query()
	status := query.Get("status")

	var conditions []string
	var args []interface{}
	if status != "" {
		conditions = append(conditions, "status = ?")
		args = append(args, status)
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	rows, err := h.DB.Query(
		"SELECT order_no, reporter_name, reporter_phone, reporter_address, report_time, urgency, description, source, status, is_overdue, evidence_missing FROM repair_orders "+whereClause+" ORDER BY created_at DESC",
		args...,
	)
	if err != nil {
		writeError(w, 500, "查询失败")
		return
	}
	defer rows.Close()

	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", "attachment; filename=repair_orders.csv")
	w.Write([]byte("\xEF\xBB\xBF"))

	writer := csv.NewWriter(w)
	defer writer.Flush()

	writer.Write([]string{"工单号", "报修人", "联系电话", "报修地址", "报修时间", "紧急程度", "描述", "来源", "状态", "是否逾期", "证据缺失"})

	for rows.Next() {
		var orderNo, reporterName, reporterPhone, reporterAddress, reportTime, urgency, description, source, status string
		var isOverdue, evidenceMissing int
		rows.Scan(&orderNo, &reporterName, &reporterPhone, &reporterAddress, &reportTime, &urgency, &description, &source, &status, &isOverdue, &evidenceMissing)

		urgencyMap := map[string]string{"normal": "普通", "urgent": "紧急", "emergency": "特急"}
		sourceMap := map[string]string{"online": "线上", "import": "导入"}

		writer.Write([]string{
			orderNo, reporterName, reporterPhone, reporterAddress, reportTime,
			urgencyMap[urgency], description, sourceMap[source], status,
			boolStr(isOverdue), boolStr(evidenceMissing),
		})
	}
}

func boolStr(v int) string {
	if v == 1 {
		return "是"
	}
	return "否"
}
