package handlers

import (
	"database/sql"
	"fmt"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"xfjyz-inspection/internal/database"
	"xfjyz-inspection/internal/middleware"
	"xfjyz-inspection/internal/models"
	"xfjyz-inspection/internal/utils"
)

func checkModuleCompleteness(tx *sql.Tx, orderID string) (map[string]bool, error) {
	result := map[string]bool{
		"inspection": false,
		"loss":       false,
		"supplement": false,
	}

	var completed int
	err := tx.QueryRow(
		"SELECT COALESCE(completed, 0) FROM inspection_records WHERE order_id = ? ORDER BY created_at DESC LIMIT 1",
		orderID,
	).Scan(&completed)
	if err == nil && completed == 1 {
		result["inspection"] = true
	}

	err = tx.QueryRow(
		"SELECT COALESCE(completed, 0) FROM loss_records WHERE order_id = ? ORDER BY created_at DESC LIMIT 1",
		orderID,
	).Scan(&completed)
	if err == nil && completed == 1 {
		result["loss"] = true
	}

	err = tx.QueryRow(
		"SELECT COALESCE(completed, 0) FROM supplement_confirms WHERE order_id = ? ORDER BY created_at DESC LIMIT 1",
		orderID,
	).Scan(&completed)
	if err == nil && completed == 1 {
		result["supplement"] = true
	}

	return result, nil
}

func checkModuleCompletenessDB(orderID string) (map[string]bool, error) {
	result := map[string]bool{
		"inspection": false,
		"loss":       false,
		"supplement": false,
	}

	var completed int
	err := database.DB.QueryRow(
		"SELECT COALESCE(completed, 0) FROM inspection_records WHERE order_id = ? ORDER BY created_at DESC LIMIT 1",
		orderID,
	).Scan(&completed)
	if err == nil && completed == 1 {
		result["inspection"] = true
	}

	err = database.DB.QueryRow(
		"SELECT COALESCE(completed, 0) FROM loss_records WHERE order_id = ? ORDER BY created_at DESC LIMIT 1",
		orderID,
	).Scan(&completed)
	if err == nil && completed == 1 {
		result["loss"] = true
	}

	err = database.DB.QueryRow(
		"SELECT COALESCE(completed, 0) FROM supplement_confirms WHERE order_id = ? ORDER BY created_at DESC LIMIT 1",
		orderID,
	).Scan(&completed)
	if err == nil && completed == 1 {
		result["supplement"] = true
	}

	return result, nil
}

func getStationByOrder(tx *sql.Tx, orderID string) (string, error) {
	var station string
	err := tx.QueryRow("SELECT station FROM inspection_orders WHERE id = ?", orderID).Scan(&station)
	if err != nil {
		return "", err
	}
	return station, nil
}

func checkOrderPermission(tx *sql.Tx, user *models.User, orderID string) (error, *models.InspectionOrder) {
	var o models.InspectionOrder
	var currentHandler, lastHandler, lastOpinion, dueDate, importBatchNo, importSource, equipmentModel, inspectionDate, inspector sql.NullString
	var isOverdue int
	err := tx.QueryRow(
		`SELECT id, order_no, station, equipment_name, equipment_model, inspection_date, inspector, status, current_handler, last_handler, last_opinion, version, created_at, updated_at, due_date, is_overdue, import_batch_no, import_source
		 FROM inspection_orders WHERE id = ?`, orderID,
	).Scan(&o.ID, &o.OrderNo, &o.Station, &o.EquipmentName, &equipmentModel, &inspectionDate, &inspector,
		&o.Status, &currentHandler, &lastHandler, &lastOpinion, &o.Version, &o.CreatedAt, &o.UpdatedAt,
		&dueDate, &isOverdue, &importBatchNo, &importSource)
	if err != nil {
		if err == sql.ErrNoRows {
			return fmt.Errorf("单据不存在"), nil
		}
		return err, nil
	}
	o.EquipmentModel = equipmentModel.String
	o.InspectionDate = inspectionDate.String
	o.Inspector = inspector.String
	o.CurrentHandler = currentHandler.String
	o.LastHandler = lastHandler.String
	o.LastOpinion = lastOpinion.String
	o.DueDate = dueDate.String
	o.IsOverdue = isOverdue == 1
	o.ImportBatchNo = importBatchNo.String
	o.ImportSource = importSource.String

	if o.Station != user.Station {
		return fmt.Errorf("您无权查看其他站点的单据"), nil
	}

	return nil, &o
}

func refreshExceptionReasons(tx *sql.Tx, orderID string) error {
	_, err := tx.Exec("DELETE FROM exception_reasons WHERE order_id = ? AND created_by = 'system'", orderID)
	if err != nil {
		return err
	}

	completeness, err := checkModuleCompleteness(tx, orderID)
	if err != nil {
		return err
	}

	var status string
	tx.QueryRow("SELECT status FROM inspection_orders WHERE id = ?", orderID).Scan(&status)

	if status != "passed" {
		if !completeness["inspection"] {
			tx.Exec("INSERT INTO exception_reasons (id, order_id, reason, module, created_by) VALUES (?, ?, ?, ?, ?)",
				uuid.NewString(), orderID, "缺少器材巡检记录", "器材巡检", "system")
		}
		if !completeness["loss"] {
			tx.Exec("INSERT INTO exception_reasons (id, order_id, reason, module, created_by) VALUES (?, ?, ?, ?, ?)",
				uuid.NewString(), orderID, "缺少损耗登记信息", "损耗登记", "system")
		}
		if status == "accepted" && !completeness["supplement"] {
			tx.Exec("INSERT INTO exception_reasons (id, order_id, reason, module, created_by) VALUES (?, ?, ?, ?, ?)",
				uuid.NewString(), orderID, "缺少补充确认信息", "补充确认", "system")
		}

		var dueDate sql.NullString
		tx.QueryRow("SELECT due_date FROM inspection_orders WHERE id = ?", orderID).Scan(&dueDate)
		if dueDate.Valid && dueDate.String != "" {
			due, err := time.Parse("2006-01-02", dueDate.String)
			if err == nil && due.Before(time.Now().Truncate(24*time.Hour)) {
				tx.Exec("INSERT INTO exception_reasons (id, order_id, reason, module, created_by) VALUES (?, ?, ?, ?, ?)",
					uuid.NewString(), orderID, "单据已逾期", "系统校验", "system")
				tx.Exec("UPDATE inspection_orders SET is_overdue = 1 WHERE id = ?", orderID)
			}
		}
	}

	return nil
}

func ListOrdersHandler(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())
	if user == nil {
		utils.ErrorResponse(w, http.StatusUnauthorized, "用户信息未找到")
		return
	}

	status := r.URL.Query().Get("status")
	keyword := r.URL.Query().Get("keyword")
	onlyMine := r.URL.Query().Get("only_mine")
	hasException := r.URL.Query().Get("has_exception")

	query := `
		SELECT o.id, o.order_no, o.station, o.equipment_name, o.equipment_model,
		       o.inspection_date, o.inspector, o.status, o.current_handler,
		       o.last_handler, o.last_opinion, o.version, o.created_at, o.updated_at,
		       o.due_date, o.is_overdue, o.import_batch_no, o.import_source,
		       u.name as current_handler_name, u.role as current_handler_role,
		       (SELECT COUNT(*) FROM exception_reasons er WHERE er.order_id = o.id) as exception_count
		FROM inspection_orders o
		LEFT JOIN users u ON o.current_handler = u.username
		WHERE o.station = ?`
	args := []interface{}{user.Station}

	if status != "" {
		query += " AND o.status = ?"
		args = append(args, status)
	}

	if keyword != "" {
		query += " AND (o.order_no LIKE ? OR o.equipment_name LIKE ?)"
		args = append(args, "%"+keyword+"%", "%"+keyword+"%")
	}

	if onlyMine == "true" {
		query += " AND (o.current_handler = ? OR o.current_handler = '')"
		args = append(args, user.Username)
	}

	if hasException == "true" {
		query += " AND o.id IN (SELECT order_id FROM exception_reasons)"
	}

	query += " ORDER BY o.created_at DESC"

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "查询失败: "+err.Error())
		return
	}
	defer rows.Close()

	type OrderWithExtra struct {
		models.InspectionOrder
		CurrentHandlerName  string `json:"current_handler_name"`
		CurrentHandlerRole  string `json:"current_handler_role"`
		Source              string `json:"source"`
		HasException        bool   `json:"has_exception"`
		ExceptionCount      int    `json:"exception_count"`
		ExceptionReasons    []models.ExceptionReason `json:"exception_reasons"`
	}

	orders := []OrderWithExtra{}
	for rows.Next() {
		var o OrderWithExtra
		var currentHandler, lastHandler, lastOpinion, dueDate, importBatchNo, importSource sql.NullString
		var equipmentModel, inspectionDate, inspector, handlerName, handlerRole sql.NullString
		var isOverdue, exceptionCount int
		err := rows.Scan(&o.ID, &o.OrderNo, &o.Station, &o.EquipmentName, &equipmentModel,
			&inspectionDate, &inspector, &o.Status, &currentHandler, &lastHandler, &lastOpinion,
			&o.Version, &o.CreatedAt, &o.UpdatedAt, &dueDate, &isOverdue, &importBatchNo,
			&importSource, &handlerName, &handlerRole, &exceptionCount)
		if err != nil {
			continue
		}
		o.EquipmentModel = equipmentModel.String
		o.InspectionDate = inspectionDate.String
		o.Inspector = inspector.String
		o.CurrentHandler = currentHandler.String
		o.LastHandler = lastHandler.String
		o.LastOpinion = lastOpinion.String
		o.DueDate = dueDate.String
		o.IsOverdue = isOverdue == 1
		o.ImportBatchNo = importBatchNo.String
		o.ImportSource = importSource.String
		o.CurrentHandlerName = handlerName.String
		o.CurrentHandlerRole = handlerRole.String
		o.ExceptionCount = exceptionCount
		o.HasException = exceptionCount > 0

		if importSource.String != "" {
			o.Source = importSource.String
		} else {
			o.Source = "手工创建"
		}

		if o.DueDate != "" {
			due, err := time.Parse("2006-01-02", o.DueDate)
			if err == nil && due.Before(time.Now().Truncate(24*time.Hour)) {
				o.IsOverdue = true
			}
		}

		if exceptionCount > 0 {
			erRows, _ := database.DB.Query(
				"SELECT id, order_id, reason, module, created_by, created_at FROM exception_reasons WHERE order_id = ? ORDER BY created_at DESC",
				o.ID,
			)
			if erRows != nil {
				defer erRows.Close()
				var reasons []models.ExceptionReason
				for erRows.Next() {
					var e models.ExceptionReason
					erRows.Scan(&e.ID, &e.OrderID, &e.Reason, &e.Module, &e.CreatedBy, &e.CreatedAt)
					reasons = append(reasons, e)
				}
				o.ExceptionReasons = reasons
			}
		}

		orders = append(orders, o)
	}

	utils.SuccessResponse(w, map[string]interface{}{
		"list":  orders,
		"total": len(orders),
	})
}

func GetOrderHandler(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())
	if user == nil {
		utils.ErrorResponse(w, http.StatusUnauthorized, "用户信息未找到")
		return
	}

	orderID := chi.URLParam(r, "id")
	if orderID == "" {
		utils.ErrorResponse(w, http.StatusBadRequest, "缺少单据ID")
		return
	}

	tx, err := database.DB.Begin()
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "创建事务失败")
		return
	}
	defer tx.Rollback()

	permErr, order := checkOrderPermission(tx, user, orderID)
	if permErr != nil {
		utils.ErrorResponse(w, http.StatusForbidden, permErr.Error())
		return
	}
	if order == nil {
		utils.ErrorResponse(w, http.StatusNotFound, "单据不存在")
		return
	}

	inspectionRecords := []models.InspectionRecord{}
	rows, err := tx.Query("SELECT id, order_id, check_items, check_result, evidence, remark, completed, created_at FROM inspection_records WHERE order_id = ? ORDER BY created_at DESC", orderID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var r models.InspectionRecord
			rows.Scan(&r.ID, &r.OrderID, &r.CheckItems, &r.CheckResult, &r.Evidence, &r.Remark, &r.Completed, &r.CreatedAt)
			inspectionRecords = append(inspectionRecords, r)
		}
	}

	lossRecords := []models.LossRecord{}
	rows, err = tx.Query("SELECT id, order_id, loss_items, loss_reason, evidence, remark, completed, created_at FROM loss_records WHERE order_id = ? ORDER BY created_at DESC", orderID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var r models.LossRecord
			rows.Scan(&r.ID, &r.OrderID, &r.LossItems, &r.LossReason, &r.Evidence, &r.Remark, &r.Completed, &r.CreatedAt)
			lossRecords = append(lossRecords, r)
		}
	}

	supplementConfirms := []models.SupplementConfirm{}
	rows, err = tx.Query("SELECT id, order_id, confirm_items, confirm_result, evidence, remark, completed, created_at FROM supplement_confirms WHERE order_id = ? ORDER BY created_at DESC", orderID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var r models.SupplementConfirm
			rows.Scan(&r.ID, &r.OrderID, &r.ConfirmItems, &r.ConfirmResult, &r.Evidence, &r.Remark, &r.Completed, &r.CreatedAt)
			supplementConfirms = append(supplementConfirms, r)
		}
	}

	attachments := []models.Attachment{}
	rows, err = tx.Query("SELECT id, order_id, file_name, file_type, file_url, upload_by, module, created_at FROM attachments WHERE order_id = ? ORDER BY created_at DESC", orderID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var a models.Attachment
			rows.Scan(&a.ID, &a.OrderID, &a.FileName, &a.FileType, &a.FileURL, &a.UploadBy, &a.Module, &a.CreatedAt)
			attachments = append(attachments, a)
		}
	}

	processingRecords := []models.ProcessingRecord{}
	rows, err = tx.Query("SELECT id, order_id, handler, handler_role, action, action_key, action_label, from_status, to_status, opinion, evidence, batch_id, is_batch, created_at FROM processing_records WHERE order_id = ? ORDER BY created_at DESC", orderID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var p models.ProcessingRecord
			var isBatch int
			rows.Scan(&p.ID, &p.OrderID, &p.Handler, &p.HandlerRole, &p.Action, &p.ActionKey, &p.ActionLabel, &p.FromStatus, &p.ToStatus, &p.Opinion, &p.Evidence, &p.BatchID, &isBatch, &p.CreatedAt)
			p.IsBatch = isBatch == 1
			processingRecords = append(processingRecords, p)
		}
	}

	auditNotes := []models.AuditNote{}
	rows, err = tx.Query("SELECT id, order_id, content, created_by, created_at FROM audit_notes WHERE order_id = ? ORDER BY created_at DESC", orderID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var a models.AuditNote
			rows.Scan(&a.ID, &a.OrderID, &a.Content, &a.CreatedBy, &a.CreatedAt)
			auditNotes = append(auditNotes, a)
		}
	}

	exceptionReasons := []models.ExceptionReason{}
	rows, err = tx.Query("SELECT id, order_id, reason, module, created_by, created_at FROM exception_reasons WHERE order_id = ? ORDER BY created_at DESC", orderID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var e models.ExceptionReason
			rows.Scan(&e.ID, &e.OrderID, &e.Reason, &e.Module, &e.CreatedBy, &e.CreatedAt)
			exceptionReasons = append(exceptionReasons, e)
		}
	}

	completeness, _ := checkModuleCompleteness(tx, orderID)

	tx.Commit()

	var currentHandlerName, currentHandlerRole, lastHandlerName string
	if order.CurrentHandler != "" {
		var name, role sql.NullString
		database.DB.QueryRow("SELECT name, role FROM users WHERE username = ?", order.CurrentHandler).Scan(&name, &role)
		currentHandlerName = name.String
		currentHandlerRole = role.String
	}
	if order.LastHandler != "" {
		var name sql.NullString
		database.DB.QueryRow("SELECT name FROM users WHERE username = ?", order.LastHandler).Scan(&name)
		lastHandlerName = name.String
	}

	source := order.ImportSource
	if source == "" {
		source = "手工创建"
	}

	type InspectionRecordView struct {
		ID            string `json:"id"`
		OrderID       string `json:"order_id"`
		InspectionDate string `json:"inspection_date"`
		Inspector     string `json:"inspector"`
		Result        string `json:"result"`
		Issues        string `json:"issues"`
		Evidence      string `json:"evidence"`
		Completed     bool   `json:"completed"`
		CreatedAt     time.Time `json:"created_at"`
	}

	type LossRecordView struct {
		ID         string `json:"id"`
		OrderID    string `json:"order_id"`
		LossType   string `json:"loss_type"`
		LossReason string `json:"loss_reason"`
		LossDate   string `json:"loss_date"`
		Quantity   int    `json:"quantity"`
		Evidence   string `json:"evidence"`
		Completed  bool   `json:"completed"`
		CreatedAt  time.Time `json:"created_at"`
	}

	type SupplementView struct {
		ID                string `json:"id"`
		OrderID           string `json:"order_id"`
		ConfirmDate       string `json:"confirm_date"`
		Confirmer         string `json:"confirmer"`
		SupplementQuantity int    `json:"supplement_quantity"`
		Remark            string `json:"remark"`
		Evidence          string `json:"evidence"`
		Completed         bool   `json:"completed"`
		CreatedAt         time.Time `json:"created_at"`
	}

	type ProcessingRecordView struct {
		ID           string `json:"id"`
		OrderID      string `json:"order_id"`
		Handler      string `json:"handler"`
		HandlerName  string `json:"handler_name"`
		HandlerRole  string `json:"handler_role"`
		Action       string `json:"action"`
		ActionKey    string `json:"action_key"`
		ActionLabel  string `json:"action_label"`
		FromStatus   string `json:"from_status"`
		ToStatus     string `json:"to_status"`
		Opinion      string `json:"opinion"`
		Evidence     string `json:"evidence"`
		BatchID      string `json:"batch_id"`
		IsBatch      bool   `json:"is_batch"`
		CreatedAt    time.Time `json:"created_at"`
	}

	type AuditNoteView struct {
		ID          string `json:"id"`
		OrderID     string `json:"order_id"`
		Content     string `json:"content"`
		CreatedBy   string `json:"created_by"`
		AuthorName  string `json:"author_name"`
		CreatedAt   time.Time `json:"created_at"`
	}

	inspectionView := []InspectionRecordView{}
	for _, r := range inspectionRecords {
		inspectionView = append(inspectionView, InspectionRecordView{
			ID: r.ID, OrderID: r.OrderID,
			Result: r.CheckResult, Issues: r.CheckItems,
			Evidence: r.Evidence, Completed: r.Completed, CreatedAt: r.CreatedAt,
		})
	}

	lossView := []LossRecordView{}
	for _, r := range lossRecords {
		lossView = append(lossView, LossRecordView{
			ID: r.ID, OrderID: r.OrderID,
			LossType: r.LossItems, LossReason: r.LossReason,
			Evidence: r.Evidence, Completed: r.Completed, CreatedAt: r.CreatedAt,
		})
	}

	supplementView := []SupplementView{}
	for _, r := range supplementConfirms {
		supplementView = append(supplementView, SupplementView{
			ID: r.ID, OrderID: r.OrderID,
			Confirmer: r.ConfirmItems, Remark: r.ConfirmResult,
			Evidence: r.Evidence, Completed: r.Completed, CreatedAt: r.CreatedAt,
		})
	}

	processingView := []ProcessingRecordView{}
	for _, p := range processingRecords {
		var hName sql.NullString
		database.DB.QueryRow("SELECT name FROM users WHERE username = ?", p.Handler).Scan(&hName)
		label := p.ActionLabel
		if label == "" {
			label = p.Action
		}
		key := p.ActionKey
		if key == "" {
			key = p.Action
		}
		processingView = append(processingView, ProcessingRecordView{
			ID: p.ID, OrderID: p.OrderID,
			Handler: p.Handler, HandlerName: hName.String,
			HandlerRole: string(p.HandlerRole), Action: p.Action,
			ActionKey: key, ActionLabel: label,
			FromStatus: string(p.FromStatus),
			ToStatus: string(p.ToStatus), Opinion: p.Opinion,
			Evidence: p.Evidence, BatchID: p.BatchID,
			IsBatch: p.IsBatch, CreatedAt: p.CreatedAt,
		})
	}

	auditView := []AuditNoteView{}
	for _, a := range auditNotes {
		var aName sql.NullString
		database.DB.QueryRow("SELECT name FROM users WHERE username = ?", a.CreatedBy).Scan(&aName)
		auditView = append(auditView, AuditNoteView{
			ID: a.ID, OrderID: a.OrderID,
			Content: a.Content, CreatedBy: a.CreatedBy,
			AuthorName: aName.String, CreatedAt: a.CreatedAt,
		})
	}

	var latestInspection *InspectionRecordView
	if len(inspectionView) > 0 {
		latestInspection = &inspectionView[0]
	}
	var latestLoss *LossRecordView
	if len(lossView) > 0 {
		latestLoss = &lossView[0]
	}
	var latestSupplement *SupplementView
	if len(supplementView) > 0 {
		latestSupplement = &supplementView[0]
	}

	utils.SuccessResponse(w, map[string]interface{}{
		"id":                    order.ID,
		"order_no":              order.OrderNo,
		"station":               order.Station,
		"equipment_name":        order.EquipmentName,
		"equipment_model":       order.EquipmentModel,
		"inspection_date":       order.InspectionDate,
		"inspector":             order.Inspector,
		"status":                order.Status,
		"current_handler":       order.CurrentHandler,
		"current_handler_name":  currentHandlerName,
		"current_handler_role":  currentHandlerRole,
		"last_handler":          order.LastHandler,
		"last_handler_name":     lastHandlerName,
		"last_opinion":          order.LastOpinion,
		"version":               order.Version,
		"created_at":            order.CreatedAt,
		"updated_at":            order.UpdatedAt,
		"due_date":              order.DueDate,
		"is_overdue":            order.IsOverdue,
		"import_batch_no":       order.ImportBatchNo,
		"import_source":         order.ImportSource,
		"source":                source,
		"inspection_record":     latestInspection,
		"loss_record":           latestLoss,
		"supplement_confirm":    latestSupplement,
		"inspection_records":    inspectionView,
		"loss_records":          lossView,
		"supplement_confirms":   supplementView,
		"attachments":           attachments,
		"processing_records":    processingView,
		"audit_notes":           auditView,
		"exception_reasons":     exceptionReasons,
		"completeness":          completeness,
	})
}

func validateTransition(user *models.User, fromStatus models.InspectionStatus, action string) (models.InspectionStatus, error) {
	switch user.Role {
	case models.RoleClerk:
		if action == "correct" {
			return fromStatus, nil
		}
		return "", fmt.Errorf("消防文员只能进行补正操作")
	case models.RoleSupervisor:
		if fromStatus != models.StatusPending {
			return "", fmt.Errorf("防火监督员只能处理待接单状态的单据")
		}
		if action == "accept" {
			return models.StatusAccepted, nil
		}
		if action == "reject" || action == "return_clerk" {
			return models.StatusPending, nil
		}
		return "", fmt.Errorf("无效的操作类型")
	case models.RoleStationChief:
		if fromStatus != models.StatusAccepted {
			return "", fmt.Errorf("站点负责人只能处理已接单状态的单据")
		}
		if action == "pass" {
			return models.StatusPassed, nil
		}
		if action == "reject" || action == "return_clerk" || action == "return_supervisor" {
			if action == "return_supervisor" {
				return models.StatusAccepted, nil
			}
			return models.StatusPending, nil
		}
		return "", fmt.Errorf("无效的操作类型")
	}
	return "", fmt.Errorf("未知角色")
}

func ProcessOrderHandler(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())
	if user == nil {
		utils.ErrorResponse(w, http.StatusUnauthorized, "用户信息未找到")
		return
	}

	var req models.ProcessRequest
	if err := utils.ParseJSON(r, &req); err != nil {
		utils.ErrorResponse(w, http.StatusBadRequest, "请求参数错误")
		return
	}

	if req.OrderID == "" {
		utils.ErrorResponse(w, http.StatusBadRequest, "缺少单据ID")
		return
	}

	if req.Action == "" {
		utils.ErrorResponse(w, http.StatusBadRequest, "缺少操作类型")
		return
	}

	tx, err := database.DB.Begin()
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "创建事务失败")
		return
	}
	defer tx.Rollback()

	permErr, order := checkOrderPermission(tx, user, req.OrderID)
	if permErr != nil {
		utils.ErrorResponse(w, http.StatusForbidden, permErr.Error())
		return
	}
	if order == nil {
		utils.ErrorResponse(w, http.StatusNotFound, "单据不存在")
		return
	}

	if order.Status == models.StatusPassed {
		utils.ErrorResponse(w, http.StatusBadRequest, "单据已验收通过，不可再操作")
		return
	}

	if order.CurrentHandler != "" && order.CurrentHandler != user.Username {
		utils.ErrorResponse(w, http.StatusForbidden, fmt.Sprintf("该单据由 %s 负责处理，您无权操作", order.CurrentHandler))
		return
	}

	if req.Version > 0 && req.Version != order.Version {
		utils.ErrorResponse(w, http.StatusConflict, fmt.Sprintf("版本冲突：当前版本为%d，您提交的是%d，请刷新后重试", order.Version, req.Version))
		return
	}

	if (req.Action == "accept" || req.Action == "pass" || req.Action == "reject" || req.Action == "return_clerk" || req.Action == "return_supervisor") && req.Evidence == "" {
		utils.ErrorResponse(w, http.StatusBadRequest, "办理时必须提供证据材料")
		return
	}

	newStatus, err := validateTransition(user, order.Status, req.Action)
	if err != nil {
		utils.ErrorResponse(w, http.StatusBadRequest, err.Error())
		return
	}

	completeness, _ := checkModuleCompleteness(tx, req.OrderID)
	if req.Action == "accept" {
		if !completeness["inspection"] {
			utils.ErrorResponse(w, http.StatusBadRequest, "器材巡检记录缺失，请先补正")
			return
		}
		if !completeness["loss"] {
			utils.ErrorResponse(w, http.StatusBadRequest, "损耗登记信息缺失，请先补正")
			return
		}
	}
	if req.Action == "pass" {
		if !completeness["inspection"] || !completeness["loss"] || !completeness["supplement"] {
			utils.ErrorResponse(w, http.StatusBadRequest, "验收通过需确保器材巡检、损耗登记、补充确认三项信息齐全")
			return
		}
	}

	nextHandler := ""
	if req.Action == "accept" {
		nextHandler = getStationChief(user.Station)
	}
	if req.Action == "reject" || req.Action == "return_clerk" {
		nextHandler = getClerk(user.Station)
	}
	if req.Action == "return_supervisor" {
		nextHandler = getSupervisor(user.Station)
	}

	actionKey := req.Action
	actionLabel := map[string]string{
		"accept":           "接单",
		"pass":             "验收通过",
		"reject":           "退回补正",
		"return_clerk":     "退回文员",
		"return_supervisor":"退回监督员",
		"correct":          "补正资料",
	}[actionKey]

	_, err = tx.Exec(
		`UPDATE inspection_orders SET status = ?, current_handler = ?, last_handler = ?, last_opinion = ?, version = version + 1, updated_at = ? WHERE id = ?`,
		newStatus, nextHandler, user.Username, req.Opinion, time.Now(), req.OrderID,
	)
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "更新状态失败")
		return
	}

	processingID := uuid.NewString()
	_, err = tx.Exec(
		`INSERT INTO processing_records (id, order_id, handler, handler_role, action, action_key, action_label, from_status, to_status, opinion, evidence, is_batch)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
		processingID, req.OrderID, user.Username, user.Role, actionLabel,
		actionKey, actionLabel, order.Status, newStatus, req.Opinion, req.Evidence,
	)
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "保存处理记录失败")
		return
	}

	auditNote := fmt.Sprintf("%s: %s", actionLabel, req.Opinion)
	if req.Opinion == "" {
		auditNote = actionLabel
	}

	refreshExceptionReasons(tx, req.OrderID)

	if err = tx.Commit(); err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "提交事务失败")
		return
	}

	result := models.ProcessResult{
		OrderID:        req.OrderID,
		OrderNo:        order.OrderNo,
		Action:         actionLabel,
		ActionKey:      actionKey,
		ActionLabel:    actionLabel,
		Status:         newStatus,
		FromStatus:     order.Status,
		ToStatus:       newStatus,
		Version:        order.Version + 1,
		CurrentHandler: nextHandler,
		Opinion:        req.Opinion,
		Evidence:       req.Evidence,
		AuditNote:      auditNote,
		ProcessingID:   processingID,
	}

	utils.SuccessResponse(w, result)
}

func getStationChief(station string) string {
	var username string
	database.DB.QueryRow("SELECT username FROM users WHERE role = ? AND station = ? LIMIT 1",
		models.RoleStationChief, station).Scan(&username)
	return username
}

func getClerk(station string) string {
	var username string
	database.DB.QueryRow("SELECT username FROM users WHERE role = ? AND station = ? LIMIT 1",
		models.RoleClerk, station).Scan(&username)
	return username
}

func CorrectModuleHandler(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())
	if user == nil {
		utils.ErrorResponse(w, http.StatusUnauthorized, "用户信息未找到")
		return
	}

	module := chi.URLParam(r, "module")
	orderID := chi.URLParam(r, "id")

	if orderID == "" || module == "" {
		utils.ErrorResponse(w, http.StatusBadRequest, "缺少必要参数")
		return
	}

	var req map[string]interface{}
	if err := utils.ParseJSON(r, &req); err != nil {
		utils.ErrorResponse(w, http.StatusBadRequest, "请求参数错误")
		return
	}

	version, _ := req["version"].(float64)
	evidence, _ := req["evidence"].(string)
	remark, _ := req["remark"].(string)

	if evidence == "" {
		utils.ErrorResponse(w, http.StatusBadRequest, "补正必须提供证据")
		return
	}

	tx, err := database.DB.Begin()
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "创建事务失败")
		return
	}
	defer tx.Rollback()

	permErr, order := checkOrderPermission(tx, user, orderID)
	if permErr != nil {
		utils.ErrorResponse(w, http.StatusForbidden, permErr.Error())
		return
	}
	if order == nil {
		utils.ErrorResponse(w, http.StatusNotFound, "单据不存在")
		return
	}

	if order.Status == models.StatusPassed {
		utils.ErrorResponse(w, http.StatusBadRequest, "单据已验收通过，不可补正")
		return
	}

	if int(version) > 0 && int(version) != order.Version {
		utils.ErrorResponse(w, http.StatusConflict, fmt.Sprintf("版本冲突：当前版本为%d，请刷新后重试", order.Version))
		return
	}

	if module == "supplement" && user.Role != models.RoleStationChief && user.Role != models.RoleClerk {
		utils.ErrorResponse(w, http.StatusForbidden, "只有站点负责人和消防文员可以补正补充确认信息")
		return
	}

	if (module == "inspection" || module == "loss") && user.Role != models.RoleClerk && user.Role != models.RoleSupervisor {
		utils.ErrorResponse(w, http.StatusForbidden, "只有消防文员和防火监督员可以补正器材巡检/损耗登记")
		return
	}

	getStr := func(key string) string {
		if v, ok := req[key]; ok {
			if s, ok := v.(string); ok {
				return s
			}
		}
		return ""
	}

	switch module {
	case "inspection":
		checkItems := getStr("check_items")
		checkResult := getStr("check_result")
		if checkItems == "" {
			checkItems = getStr("result")
		}
		if checkResult == "" {
			checkResult = getStr("issues")
		}

		_, err = tx.Exec(
			`INSERT INTO inspection_records (id, order_id, check_items, check_result, evidence, remark, completed)
			 VALUES (?, ?, ?, ?, ?, ?, 1)`,
			uuid.NewString(), orderID,
			checkItems, checkResult, evidence, remark,
		)

		inspectionDate := getStr("inspection_date")
		inspector := getStr("inspector")
		if inspectionDate != "" || inspector != "" {
			tx.Exec("UPDATE inspection_orders SET "+
				"updated_at = ?, "+
				"inspection_date = COALESCE(NULLIF(?, ''), inspection_date), "+
				"inspector = COALESCE(NULLIF(?, ''), inspector) "+
				"WHERE id = ?",
				time.Now(), inspectionDate, inspector, orderID)
		}
	case "loss":
		lossItems := getStr("loss_items")
		lossReason := getStr("loss_reason")
		if lossItems == "" {
			lossItems = getStr("loss_type")
		}
		if lossReason == "" {
			lossReason = getStr("loss_reason")
		}

		_, err = tx.Exec(
			`INSERT INTO loss_records (id, order_id, loss_items, loss_reason, evidence, remark, completed)
			 VALUES (?, ?, ?, ?, ?, ?, 1)`,
			uuid.NewString(), orderID,
			lossItems, lossReason, evidence, remark,
		)
	case "supplement":
		confirmItems := getStr("confirm_items")
		confirmResult := getStr("confirm_result")
		if confirmItems == "" {
			confirmItems = getStr("confirmer")
		}
		if confirmResult == "" {
			confirmResult = getStr("remark")
		}

		_, err = tx.Exec(
			`INSERT INTO supplement_confirms (id, order_id, confirm_items, confirm_result, evidence, remark, completed)
			 VALUES (?, ?, ?, ?, ?, ?, 1)`,
			uuid.NewString(), orderID,
			confirmItems, confirmResult, evidence, remark,
		)
	default:
		utils.ErrorResponse(w, http.StatusBadRequest, "未知的模块类型")
		return
	}

	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "保存补正记录失败")
		return
	}

	moduleName := map[string]string{"inspection": "器材巡检", "loss": "损耗登记", "supplement": "补充确认"}[module]

	_, err = tx.Exec(
		`INSERT INTO processing_records (id, order_id, handler, handler_role, action, action_key, action_label, from_status, to_status, opinion, evidence, is_batch)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
		uuid.NewString(), orderID, user.Username, user.Role, "补正资料", "correct", "补正资料",
		order.Status, order.Status, "补正"+moduleName, evidence,
	)
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "保存处理记录失败")
		return
	}

	_, err = tx.Exec(
		`UPDATE inspection_orders SET version = version + 1, updated_at = ? WHERE id = ?`,
		time.Now(), orderID,
	)
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "更新版本失败")
		return
	}

	refreshExceptionReasons(tx, orderID)

	if err = tx.Commit(); err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "提交事务失败")
		return
	}

	utils.SuccessResponse(w, map[string]interface{}{
		"module":      module,
		"order_id":    orderID,
		"new_version": order.Version + 1,
	})
}

func CreateOrderHandler(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())
	if user == nil {
		utils.ErrorResponse(w, http.StatusUnauthorized, "用户信息未找到")
		return
	}

	if user.Role != models.RoleClerk {
		utils.ErrorResponse(w, http.StatusForbidden, "只有消防文员可以创建器材巡检单")
		return
	}

	var req struct {
		OrderNo        string `json:"order_no"`
		EquipmentName  string `json:"equipment_name"`
		EquipmentModel string `json:"equipment_model"`
		InspectionDate string `json:"inspection_date"`
		Inspector      string `json:"inspector"`
		DueDate        string `json:"due_date"`
		Source         string `json:"source"`
	}
	if err := utils.ParseJSON(r, &req); err != nil {
		utils.ErrorResponse(w, http.StatusBadRequest, "请求参数错误")
		return
	}

	if req.OrderNo == "" {
		utils.ErrorResponse(w, http.StatusBadRequest, "单据编号不能为空")
		return
	}
	if req.EquipmentName == "" {
		utils.ErrorResponse(w, http.StatusBadRequest, "器材名称不能为空")
		return
	}

	tx, err := database.DB.Begin()
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "创建事务失败")
		return
	}
	defer tx.Rollback()

	var existingCount int
	tx.QueryRow("SELECT COUNT(*) FROM inspection_orders WHERE order_no = ?", req.OrderNo).Scan(&existingCount)
	if existingCount > 0 {
		utils.ErrorResponse(w, http.StatusConflict, "单据编号已存在，请勿重复创建")
		return
	}

	orderID := uuid.NewString()
	supervisor := getSupervisor(user.Station)

	_, err = tx.Exec(
		`INSERT INTO inspection_orders (id, order_no, station, equipment_name, equipment_model, inspection_date, inspector, status, current_handler, version, due_date, source)
		 VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, 1, ?, ?)`,
		orderID, req.OrderNo, user.Station, req.EquipmentName, req.EquipmentModel,
		req.InspectionDate, req.Inspector, supervisor, req.DueDate, req.Source,
	)
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "创建单据失败")
		return
	}

	_, err = tx.Exec(
		`INSERT INTO processing_records (id, order_id, handler, handler_role, action, action_key, action_label, from_status, to_status, opinion, evidence, is_batch)
		 VALUES (?, ?, ?, ?, ?, ?, ?, '', 'pending', ?, '', 0)`,
		uuid.NewString(), orderID, user.Username, user.Role, "创建单据", "create", "创建单据",
		"创建器材巡检单，等待防火监督员接单",
	)
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "保存处理记录失败")
		return
	}

	refreshExceptionReasons(tx, orderID)

	if err = tx.Commit(); err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "提交事务失败")
		return
	}

	utils.SuccessResponse(w, map[string]interface{}{
		"order_id": orderID,
		"order_no": req.OrderNo,
		"status":   "pending",
		"version":  1,
	})
}

func getSupervisor(station string) string {
	var username string
	database.DB.QueryRow("SELECT username FROM users WHERE role = ? AND station = ? LIMIT 1",
		models.RoleSupervisor, station).Scan(&username)
	return username
}

func BatchProcessHandler(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())
	if user == nil {
		utils.ErrorResponse(w, http.StatusUnauthorized, "用户信息未找到")
		return
	}

	var req struct {
		OrderIDs []string `json:"order_ids"`
		Action   string   `json:"action"`
		Opinion  string   `json:"opinion"`
		Evidence string   `json:"evidence"`
	}
	if err := utils.ParseJSON(r, &req); err != nil {
		utils.ErrorResponse(w, http.StatusBadRequest, "请求参数错误")
		return
	}

	if len(req.OrderIDs) == 0 {
		utils.ErrorResponse(w, http.StatusBadRequest, "请选择要处理的单据")
		return
	}

	if req.Action == "" {
		utils.ErrorResponse(w, http.StatusBadRequest, "请选择操作类型")
		return
	}

	if (req.Action == "accept" || req.Action == "pass" || req.Action == "reject" || req.Action == "return_clerk" || req.Action == "return_supervisor") && req.Evidence == "" {
		utils.ErrorResponse(w, http.StatusBadRequest, "批量处理必须提供证据")
		return
	}

	results := []models.BatchProcessResult{}
	successCount := 0
	failCount := 0

	actionKey := req.Action
	actionLabel := map[string]string{
		"accept":           "接单",
		"pass":             "验收通过",
		"reject":           "退回补正",
		"return_clerk":     "退回文员",
		"return_supervisor":"退回监督员",
	}[actionKey]

	batchAuditID := uuid.NewString()

	for _, orderID := range req.OrderIDs {
		result := models.BatchProcessResult{OrderID: orderID}

		tx, err := database.DB.Begin()
		if err != nil {
			result.Success = false
			result.Message = "创建事务失败"
			failCount++
			results = append(results, result)
			continue
		}

		permErr, order := checkOrderPermission(tx, user, orderID)
		if order != nil {
			result.OrderNo = order.OrderNo
		}

		if permErr != nil {
			result.Success = false
			result.Message = permErr.Error()
			failCount++
			results = append(results, result)
			tx.Rollback()
			continue
		}
		if order == nil {
			result.Success = false
			result.Message = "单据不存在"
			failCount++
			results = append(results, result)
			tx.Rollback()
			continue
		}

		if order.Status == models.StatusPassed {
			result.Success = false
			result.Message = "单据已验收通过，不可再操作"
			failCount++
			results = append(results, result)
			tx.Rollback()
			continue
		}

		if order.CurrentHandler != "" && order.CurrentHandler != user.Username {
			result.Success = false
			result.Message = "该单据由其他处理人负责"
			failCount++
			results = append(results, result)
			tx.Rollback()
			continue
		}

		newStatus, err := validateTransition(user, order.Status, req.Action)
		if err != nil {
			result.Success = false
			result.Message = err.Error()
			failCount++
			results = append(results, result)
			tx.Rollback()
			continue
		}

		completeness, _ := checkModuleCompleteness(tx, orderID)
		if req.Action == "accept" && (!completeness["inspection"] || !completeness["loss"]) {
			result.Success = false
			result.Message = "器材巡检或损耗登记信息缺失"
			failCount++
			results = append(results, result)
			tx.Rollback()
			continue
		}
		if req.Action == "pass" && (!completeness["inspection"] || !completeness["loss"] || !completeness["supplement"]) {
			result.Success = false
			result.Message = "三项信息未全部齐全"
			failCount++
			results = append(results, result)
			tx.Rollback()
			continue
		}

		nextHandler := ""
		if req.Action == "accept" {
			nextHandler = getStationChief(user.Station)
		}
		if req.Action == "reject" || req.Action == "return_clerk" {
			nextHandler = getClerk(user.Station)
		}
		if req.Action == "return_supervisor" {
			nextHandler = getSupervisor(user.Station)
		}

		_, err1 := tx.Exec(
			`UPDATE inspection_orders SET status = ?, current_handler = ?, last_handler = ?, last_opinion = ?, version = version + 1, updated_at = ? WHERE id = ?`,
			newStatus, nextHandler, user.Username, req.Opinion, time.Now(), orderID,
		)
		_, err2 := tx.Exec(
			`INSERT INTO processing_records (id, order_id, handler, handler_role, action, action_key, action_label, from_status, to_status, opinion, evidence, batch_id, is_batch)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
			uuid.NewString(), orderID, user.Username, user.Role, actionLabel,
			actionKey, actionLabel, order.Status, newStatus, req.Opinion, req.Evidence, batchAuditID,
		)

		if err1 != nil || err2 != nil {
			result.Success = false
			result.Message = "处理失败：数据库错误"
			failCount++
			results = append(results, result)
			tx.Rollback()
			continue
		}

		refreshExceptionReasons(tx, orderID)

		tx.Commit()
		result.Success = true
		result.Message = "处理成功"
		result.Status = newStatus
		result.Version = order.Version + 1
		successCount++
		results = append(results, result)
	}

	auditNote := fmt.Sprintf("批量%s：共%d单，成功%d，失败%d",
		actionLabel, len(results), successCount, failCount)
	if req.Opinion != "" {
		auditNote = fmt.Sprintf("%s｜%s", auditNote, req.Opinion)
	}

	database.DB.Exec(
		"INSERT INTO audit_notes (id, order_id, content, created_by) VALUES (?, '', ?, ?)",
		batchAuditID, auditNote, user.Username,
	)

	resp := models.BatchProcessResponse{
		Total:        len(results),
		SuccessCount: successCount,
		FailCount:    failCount,
		Action:       actionLabel,
		ActionKey:    actionKey,
		ActionLabel:  actionLabel,
		Opinion:      req.Opinion,
		Evidence:     req.Evidence,
		AuditID:      batchAuditID,
		AuditNote:    auditNote,
		Results:      results,
	}

	utils.SuccessResponse(w, resp)
}

func ImportHandler(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())
	if user == nil {
		utils.ErrorResponse(w, http.StatusUnauthorized, "用户信息未找到")
		return
	}

	var req struct {
		Source  string                   `json:"source"`
		Data    []map[string]interface{} `json:"data"`
		Overwrite bool                   `json:"overwrite"`
	}
	if err := utils.ParseJSON(r, &req); err != nil {
		utils.ErrorResponse(w, http.StatusBadRequest, "请求参数错误")
		return
	}

	if req.Source == "" {
		req.Source = "批量导入"
	}

	if len(req.Data) == 0 {
		utils.ErrorResponse(w, http.StatusBadRequest, "导入数据不能为空")
		return
	}

	batchNo := fmt.Sprintf("BATCH-%s", time.Now().Format("20060102150405"))

	tx, err := database.DB.Begin()
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "创建事务失败")
		return
	}
	defer tx.Rollback()

	_, err = tx.Exec(
		`INSERT INTO import_batches (batch_no, source, total_count, success_count, fail_count, created_by) VALUES (?, ?, ?, 0, 0, ?)`,
		batchNo, req.Source, len(req.Data), user.Username,
	)
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "创建批次失败")
		return
	}

	results := []models.ImportRecord{}
	successCount := 0
	failCount := 0
	duplicateCount := 0
	conflictCount := 0

	for idx, item := range req.Data {
		orderNo := ""
		if on, ok := item["order_no"].(string); ok {
			orderNo = on
		}
		record := models.ImportRecord{BatchNo: batchNo, OrderNo: orderNo}

		if orderNo == "" {
			record.Success = false
			record.Message = "单据编号为空"
			failCount++
			results = append(results, record)
			tx.Exec(
				`INSERT INTO import_records (id, batch_no, order_no, success, message, is_duplicate, has_conflict) VALUES (?, ?, ?, 0, ?, 0, 0)`,
				uuid.NewString(), batchNo, fmt.Sprintf("ROW-%d", idx), record.Message,
			)
			continue
		}

		equipmentName := ""
		if en, ok := item["equipment_name"].(string); ok {
			equipmentName = en
		}
		if equipmentName == "" {
			record.Success = false
			record.Message = "器材名称为空"
			failCount++
			results = append(results, record)
			tx.Exec(
				`INSERT INTO import_records (id, batch_no, order_no, success, message, is_duplicate, has_conflict) VALUES (?, ?, ?, 0, ?, 0, 0)`,
				uuid.NewString(), batchNo, orderNo, record.Message,
			)
			continue
		}

		var existingCount int
		tx.QueryRow("SELECT COUNT(*) FROM inspection_orders WHERE order_no = ?", orderNo).Scan(&existingCount)
		if existingCount > 0 {
			record.IsDuplicate = true
			duplicateCount++

			if !req.Overwrite {
				record.Success = false
				record.Message = "单据编号已存在，已跳过（未启用覆盖模式）"
				failCount++
				results = append(results, record)
				tx.Exec(
					`INSERT INTO import_records (id, batch_no, order_no, success, message, is_duplicate, has_conflict) VALUES (?, ?, ?, 0, ?, 1, 0)`,
					uuid.NewString(), batchNo, orderNo, record.Message,
				)
				continue
			}

			record.HasConflict = true
			conflictCount++
			record.Success = false
			record.Message = "检测到线上线下冲突：系统已存在该单据，为保证数据安全，禁止覆盖写入"
			failCount++
			results = append(results, record)
			tx.Exec(
				`INSERT INTO import_records (id, batch_no, order_no, success, message, is_duplicate, has_conflict) VALUES (?, ?, ?, 0, ?, 1, 1)`,
				uuid.NewString(), batchNo, orderNo, record.Message,
			)
			continue
		}

		var batchDuplicateCount int
		tx.QueryRow("SELECT COUNT(*) FROM import_records WHERE batch_no = ? AND order_no = ? AND success = 1",
			batchNo, orderNo).Scan(&batchDuplicateCount)
		if batchDuplicateCount > 0 {
			record.IsDuplicate = true
			record.Success = false
			record.Message = "同一批次内重复单据"
			failCount++
			results = append(results, record)
			tx.Exec(
				`INSERT INTO import_records (id, batch_no, order_no, success, message, is_duplicate, has_conflict) VALUES (?, ?, ?, 0, ?, 1, 0)`,
				uuid.NewString(), batchNo, orderNo, record.Message,
			)
			continue
		}

		orderID := uuid.NewString()
		station := user.Station
		if s, ok := item["station"].(string); ok && s != "" {
			station = s
		}

		equipmentModel := ""
		if em, ok := item["equipment_model"].(string); ok {
			equipmentModel = em
		}
		inspectionDate := ""
		if id, ok := item["inspection_date"].(string); ok {
			inspectionDate = id
		}
		inspector := ""
		if ip, ok := item["inspector"].(string); ok {
			inspector = ip
		}
		dueDate := ""
		if dd, ok := item["due_date"].(string); ok {
			dueDate = dd
		}

		supervisor := ""
		rows, _ := tx.Query("SELECT username FROM users WHERE role = ? AND station = ? LIMIT 1",
			models.RoleSupervisor, station)
		if rows.Next() {
			rows.Scan(&supervisor)
		}
		rows.Close()

		_, err = tx.Exec(
			`INSERT INTO inspection_orders (id, order_no, station, equipment_name, equipment_model, inspection_date, inspector, status, current_handler, version, due_date, import_batch_no, import_source, source)
			 VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, 1, ?, ?, ?, ?)`,
			orderID, orderNo, station, equipmentName, equipmentModel,
			inspectionDate, inspector, supervisor, dueDate, batchNo, req.Source, req.Source,
		)

		if err != nil {
			record.Success = false
			record.HasConflict = true
			record.Message = "写入冲突：" + err.Error()
			failCount++
			conflictCount++
			results = append(results, record)
			tx.Exec(
				`INSERT INTO import_records (id, batch_no, order_no, success, message, is_duplicate, has_conflict) VALUES (?, ?, ?, 0, ?, 0, 1)`,
				uuid.NewString(), batchNo, orderNo, record.Message,
			)
			continue
		}

		_, err = tx.Exec(
			`INSERT INTO processing_records (id, order_id, handler, handler_role, action, action_key, action_label, from_status, to_status, opinion, evidence, batch_id, is_batch)
			 VALUES (?, ?, ?, ?, ?, ?, ?, '', 'pending', ?, ?, ?, 1)`,
			uuid.NewString(), orderID, user.Username, user.Role, "导入创建", "import_create", "导入创建",
			fmt.Sprintf("通过%s批量导入创建", req.Source), "", batchNo,
		)
		if err == nil {
			refreshExceptionReasons(tx, orderID)
		}

		record.Success = true
		record.Message = "导入成功"
		successCount++
		results = append(results, record)
		tx.Exec(
			`INSERT INTO import_records (id, batch_no, order_no, success, message, is_duplicate, has_conflict) VALUES (?, ?, ?, 1, ?, 0, 0)`,
			uuid.NewString(), batchNo, orderNo, record.Message,
		)
	}

	_, err = tx.Exec(
		`UPDATE import_batches SET success_count = ?, fail_count = ? WHERE batch_no = ?`,
		successCount, failCount, batchNo,
	)
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "更新批次统计失败")
		return
	}

	if err = tx.Commit(); err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "提交事务失败")
		return
	}

	utils.SuccessResponse(w, map[string]interface{}{
		"batch_no":       batchNo,
		"source":         req.Source,
		"total":          len(req.Data),
		"success_count":  successCount,
		"fail_count":     failCount,
		"duplicate_count": duplicateCount,
		"conflict_count": conflictCount,
		"results":        results,
	})
}

func StatisticsHandler(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())
	if user == nil {
		utils.ErrorResponse(w, http.StatusUnauthorized, "用户信息未找到")
		return
	}

	station := user.Station

	var total, pending, accepted, passed, overdue int
	database.DB.QueryRow(
		"SELECT COUNT(*) FROM inspection_orders WHERE station = ?", station,
	).Scan(&total)
	database.DB.QueryRow(
		"SELECT COUNT(*) FROM inspection_orders WHERE station = ? AND status = 'pending'", station,
	).Scan(&pending)
	database.DB.QueryRow(
		"SELECT COUNT(*) FROM inspection_orders WHERE station = ? AND status = 'accepted'", station,
	).Scan(&accepted)
	database.DB.QueryRow(
		"SELECT COUNT(*) FROM inspection_orders WHERE station = ? AND status = 'passed'", station,
	).Scan(&passed)
	database.DB.QueryRow(
		"SELECT COUNT(*) FROM inspection_orders WHERE station = ? AND (is_overdue = 1 OR (due_date IS NOT NULL AND due_date != '' AND date(due_date) < date('now')))",
		station,
	).Scan(&overdue)

	var myPending int
	database.DB.QueryRow(
		"SELECT COUNT(*) FROM inspection_orders WHERE station = ? AND (current_handler = ? OR current_handler = '') AND status != 'passed'",
		station, user.Username,
	).Scan(&myPending)

	var hasException int
	database.DB.QueryRow(
		"SELECT COUNT(DISTINCT o.id) FROM inspection_orders o JOIN exception_reasons e ON o.id = e.order_id WHERE o.station = ?",
		station,
	).Scan(&hasException)

	utils.SuccessResponse(w, map[string]interface{}{
		"total":         total,
		"pending":       pending,
		"accepted":      accepted,
		"passed":        passed,
		"overdue":       overdue,
		"my_pending":    myPending,
		"has_exception": hasException,
		"station":       station,
	})
}

func ListBatchesHandler(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())
	if user == nil {
		utils.ErrorResponse(w, http.StatusUnauthorized, "用户信息未找到")
		return
	}

	rows, err := database.DB.Query(
		`SELECT b.batch_no, b.source, b.total_count, b.success_count, b.fail_count, b.created_by, b.created_at 
		 FROM import_batches b 
		 WHERE b.created_by IN (SELECT username FROM users WHERE station = ?)
		 ORDER BY b.created_at DESC LIMIT 50`,
		user.Station,
	)
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "查询失败")
		return
	}
	defer rows.Close()

	batches := []models.ImportBatch{}
	for rows.Next() {
		var b models.ImportBatch
		rows.Scan(&b.BatchNo, &b.Source, &b.TotalCount, &b.SuccessCount, &b.FailCount, &b.CreatedBy, &b.CreatedAt)
		batches = append(batches, b)
	}

	utils.SuccessResponse(w, batches)
}

func ListUsersHandler(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())
	if user == nil {
		utils.ErrorResponse(w, http.StatusUnauthorized, "用户信息未找到")
		return
	}

	rows, err := database.DB.Query(
		"SELECT id, username, name, role, station FROM users WHERE station = ? ORDER BY role",
		user.Station,
	)
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "查询失败")
		return
	}
	defer rows.Close()

	users := []models.User{}
	for rows.Next() {
		var u models.User
		rows.Scan(&u.ID, &u.Username, &u.Name, &u.Role, &u.Station)
		users = append(users, u)
	}

	utils.SuccessResponse(w, users)
}

func AddAuditNoteHandler(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())
	if user == nil {
		utils.ErrorResponse(w, http.StatusUnauthorized, "用户信息未找到")
		return
	}

	orderID := chi.URLParam(r, "id")

	tx, err := database.DB.Begin()
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "创建事务失败")
		return
	}
	defer tx.Rollback()

	permErr, _ := checkOrderPermission(tx, user, orderID)
	if permErr != nil {
		utils.ErrorResponse(w, http.StatusForbidden, permErr.Error())
		return
	}

	var req struct {
		Content string `json:"content"`
	}
	if err := utils.ParseJSON(r, &req); err != nil {
		utils.ErrorResponse(w, http.StatusBadRequest, "请求参数错误")
		return
	}
	if req.Content == "" {
		utils.ErrorResponse(w, http.StatusBadRequest, "备注内容不能为空")
		return
	}

	_, err = tx.Exec(
		"INSERT INTO audit_notes (id, order_id, content, created_by) VALUES (?, ?, ?, ?)",
		uuid.NewString(), orderID, req.Content, user.Username,
	)
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "保存失败")
		return
	}

	if err = tx.Commit(); err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "提交事务失败")
		return
	}
	utils.SuccessResponse(w, nil)
}

func UploadAttachmentHandler(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())
	if user == nil {
		utils.ErrorResponse(w, http.StatusUnauthorized, "用户信息未找到")
		return
	}

	r.ParseMultipartForm(32 << 20)
	file, handler, err := r.FormFile("file")
	if err != nil {
		utils.ErrorResponse(w, http.StatusBadRequest, "获取文件失败")
		return
	}
	defer file.Close()

	orderID := r.FormValue("order_id")
	module := r.FormValue("module")

	tx, err := database.DB.Begin()
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "创建事务失败")
		return
	}
	defer tx.Rollback()

	permErr, _ := checkOrderPermission(tx, user, orderID)
	if permErr != nil {
		utils.ErrorResponse(w, http.StatusForbidden, permErr.Error())
		return
	}

	fileID := uuid.NewString()
	fileName := handler.Filename
	fileType := handler.Header.Get("Content-Type")
	fileURL := "/uploads/" + fileID + "-" + fileName

	_, err = tx.Exec(
		"INSERT INTO attachments (id, order_id, file_name, file_type, file_url, upload_by, module) VALUES (?, ?, ?, ?, ?, ?, ?)",
		fileID, orderID, fileName, fileType, fileURL, user.Username, module,
	)
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "保存附件信息失败")
		return
	}

	if err = tx.Commit(); err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "提交事务失败")
		return
	}

	utils.SuccessResponse(w, map[string]interface{}{
		"id":        fileID,
		"file_name": fileName,
		"file_url":  fileURL,
		"module":    module,
	})
}
