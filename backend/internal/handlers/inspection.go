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

func checkModuleCompleteness(orderID string) (map[string]bool, error) {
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

func ListOrdersHandler(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())
	if user == nil {
		utils.ErrorResponse(w, http.StatusUnauthorized, "用户信息未找到")
		return
	}

	status := r.URL.Query().Get("status")
	station := r.URL.Query().Get("station")
	keyword := r.URL.Query().Get("keyword")
	onlyMine := r.URL.Query().Get("only_mine")

	query := `SELECT id, order_no, station, equipment_name, equipment_model, inspection_date, inspector, status, current_handler, last_handler, last_opinion, version, created_at, updated_at, due_date, is_overdue, import_batch_no, import_source FROM inspection_orders WHERE 1=1`
	args := []interface{}{}
	argIdx := 1

	if station != "" {
		query += fmt.Sprintf(" AND station = $%d", argIdx)
		args = append(args, station)
		argIdx++
	} else {
		query += fmt.Sprintf(" AND station = $%d", argIdx)
		args = append(args, user.Station)
		argIdx++
	}

	if status != "" {
		query += fmt.Sprintf(" AND status = $%d", argIdx)
		args = append(args, status)
		argIdx++
	}

	if keyword != "" {
		query += fmt.Sprintf(" AND (order_no LIKE $%d OR equipment_name LIKE $%d)", argIdx, argIdx)
		args = append(args, "%"+keyword+"%")
		argIdx++
	}

	if onlyMine == "true" {
		query += fmt.Sprintf(" AND (current_handler = $%d OR current_handler = '')", argIdx)
		args = append(args, user.Username)
		argIdx++
	}

	query += " ORDER BY created_at DESC"

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "查询失败: "+err.Error())
		return
	}
	defer rows.Close()

	orders := []models.InspectionOrder{}
	for rows.Next() {
		var o models.InspectionOrder
		var currentHandler, lastHandler, lastOpinion, dueDate, importBatchNo, importSource, equipmentModel, inspectionDate, inspector sql.NullString
		var isOverdue int
		err := rows.Scan(&o.ID, &o.OrderNo, &o.Station, &o.EquipmentName, &equipmentModel, &inspectionDate, &inspector,
			&o.Status, &currentHandler, &lastHandler, &lastOpinion, &o.Version, &o.CreatedAt, &o.UpdatedAt,
			&dueDate, &isOverdue, &importBatchNo, &importSource)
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

		if o.DueDate != "" {
			due, err := time.Parse("2006-01-02", o.DueDate)
			if err == nil && due.Before(time.Now().Truncate(24*time.Hour)) {
				o.IsOverdue = true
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
	orderID := chi.URLParam(r, "id")
	if orderID == "" {
		utils.ErrorResponse(w, http.StatusBadRequest, "缺少单据ID")
		return
	}

	var o models.InspectionOrder
	var currentHandler, lastHandler, lastOpinion, dueDate, importBatchNo, importSource, equipmentModel, inspectionDate, inspector sql.NullString
	var isOverdue int
	err := database.DB.QueryRow(
		`SELECT id, order_no, station, equipment_name, equipment_model, inspection_date, inspector, status, current_handler, last_handler, last_opinion, version, created_at, updated_at, due_date, is_overdue, import_batch_no, import_source
		 FROM inspection_orders WHERE id = ?`,
		orderID,
	).Scan(&o.ID, &o.OrderNo, &o.Station, &o.EquipmentName, &equipmentModel, &inspectionDate, &inspector,
		&o.Status, &currentHandler, &lastHandler, &lastOpinion, &o.Version, &o.CreatedAt, &o.UpdatedAt,
		&dueDate, &isOverdue, &importBatchNo, &importSource)
	if err == sql.ErrNoRows {
		utils.ErrorResponse(w, http.StatusNotFound, "单据不存在")
		return
	}
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "查询失败")
		return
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

	inspectionRecords := []models.InspectionRecord{}
	rows, err := database.DB.Query("SELECT id, order_id, check_items, check_result, evidence, remark, completed, created_at FROM inspection_records WHERE order_id = ? ORDER BY created_at DESC", orderID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var r models.InspectionRecord
			rows.Scan(&r.ID, &r.OrderID, &r.CheckItems, &r.CheckResult, &r.Evidence, &r.Remark, &r.Completed, &r.CreatedAt)
			inspectionRecords = append(inspectionRecords, r)
		}
	}

	lossRecords := []models.LossRecord{}
	rows, err = database.DB.Query("SELECT id, order_id, loss_items, loss_reason, evidence, remark, completed, created_at FROM loss_records WHERE order_id = ? ORDER BY created_at DESC", orderID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var r models.LossRecord
			rows.Scan(&r.ID, &r.OrderID, &r.LossItems, &r.LossReason, &r.Evidence, &r.Remark, &r.Completed, &r.CreatedAt)
			lossRecords = append(lossRecords, r)
		}
	}

	supplementConfirms := []models.SupplementConfirm{}
	rows, err = database.DB.Query("SELECT id, order_id, confirm_items, confirm_result, evidence, remark, completed, created_at FROM supplement_confirms WHERE order_id = ? ORDER BY created_at DESC", orderID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var r models.SupplementConfirm
			rows.Scan(&r.ID, &r.OrderID, &r.ConfirmItems, &r.ConfirmResult, &r.Evidence, &r.Remark, &r.Completed, &r.CreatedAt)
			supplementConfirms = append(supplementConfirms, r)
		}
	}

	attachments := []models.Attachment{}
	rows, err = database.DB.Query("SELECT id, order_id, file_name, file_type, file_url, upload_by, module, created_at FROM attachments WHERE order_id = ? ORDER BY created_at DESC", orderID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var a models.Attachment
			rows.Scan(&a.ID, &a.OrderID, &a.FileName, &a.FileType, &a.FileURL, &a.UploadBy, &a.Module, &a.CreatedAt)
			attachments = append(attachments, a)
		}
	}

	processingRecords := []models.ProcessingRecord{}
	rows, err = database.DB.Query("SELECT id, order_id, handler, handler_role, action, from_status, to_status, opinion, evidence, created_at FROM processing_records WHERE order_id = ? ORDER BY created_at DESC", orderID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var p models.ProcessingRecord
			rows.Scan(&p.ID, &p.OrderID, &p.Handler, &p.HandlerRole, &p.Action, &p.FromStatus, &p.ToStatus, &p.Opinion, &p.Evidence, &p.CreatedAt)
			processingRecords = append(processingRecords, p)
		}
	}

	auditNotes := []models.AuditNote{}
	rows, err = database.DB.Query("SELECT id, order_id, content, created_by, created_at FROM audit_notes WHERE order_id = ? ORDER BY created_at DESC", orderID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var a models.AuditNote
			rows.Scan(&a.ID, &a.OrderID, &a.Content, &a.CreatedBy, &a.CreatedAt)
			auditNotes = append(auditNotes, a)
		}
	}

	exceptionReasons := []models.ExceptionReason{}
	rows, err = database.DB.Query("SELECT id, order_id, reason, module, created_by, created_at FROM exception_reasons WHERE order_id = ? ORDER BY created_at DESC", orderID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var e models.ExceptionReason
			rows.Scan(&e.ID, &e.OrderID, &e.Reason, &e.Module, &e.CreatedBy, &e.CreatedAt)
			exceptionReasons = append(exceptionReasons, e)
		}
	}

	completeness, _ := checkModuleCompleteness(orderID)

	utils.SuccessResponse(w, map[string]interface{}{
		"order":              o,
		"inspection_records": inspectionRecords,
		"loss_records":       lossRecords,
		"supplement_confirms": supplementConfirms,
		"attachments":        attachments,
		"processing_records": processingRecords,
		"audit_notes":        auditNotes,
		"exception_reasons":  exceptionReasons,
		"completeness":       completeness,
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
		if action == "reject" {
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
		if action == "reject" {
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

	tx, err := database.DB.Begin()
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "创建事务失败")
		return
	}
	defer tx.Rollback()

	var currentStatus models.InspectionStatus
	var currentVersion int
	var currentHandler string
	var orderNo string
	err = tx.QueryRow(
		"SELECT status, version, current_handler, order_no FROM inspection_orders WHERE id = ?",
		req.OrderID,
	).Scan(&currentStatus, &currentVersion, &currentHandler, &orderNo)
	if err == sql.ErrNoRows {
		utils.ErrorResponse(w, http.StatusNotFound, "单据不存在")
		return
	}
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "查询单据失败")
		return
	}

	if currentHandler != "" && currentHandler != user.Username {
		utils.ErrorResponse(w, http.StatusForbidden, "该单据由其他处理人负责，您无权操作")
		return
	}

	if req.Version > 0 && req.Version != currentVersion {
		utils.ErrorResponse(w, http.StatusConflict, fmt.Sprintf("版本冲突：当前版本为%d，您提交的是%d", currentVersion, req.Version))
		return
	}

	if req.Action == "accept" || req.Action == "pass" {
		if req.Evidence == "" {
			utils.ErrorResponse(w, http.StatusBadRequest, "办理时必须提供证据材料")
			return
		}
	}

	newStatus, err := validateTransition(user, currentStatus, req.Action)
	if err != nil {
		utils.ErrorResponse(w, http.StatusBadRequest, err.Error())
		return
	}

	completeness, _ := checkModuleCompleteness(req.OrderID)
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
	if req.Action == "reject" {
		nextHandler = getClerk(user.Station)
	}

	_, err = tx.Exec(
		`UPDATE inspection_orders SET status = ?, current_handler = ?, last_handler = ?, last_opinion = ?, version = version + 1, updated_at = ? WHERE id = ?`,
		newStatus, nextHandler, user.Username, req.Opinion, time.Now(), req.OrderID,
	)
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "更新状态失败")
		return
	}

	actionName := map[string]string{
		"accept":  "接单处理",
		"pass":    "复核通过",
		"reject":  "退回补正",
		"correct": "补正资料",
	}[req.Action]

	_, err = tx.Exec(
		`INSERT INTO processing_records (id, order_id, handler, handler_role, action, from_status, to_status, opinion, evidence)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		uuid.NewString(), req.OrderID, user.Username, user.Role, actionName,
		currentStatus, newStatus, req.Opinion, req.Evidence,
	)
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "保存处理记录失败")
		return
	}

	_, err = tx.Exec("DELETE FROM exception_reasons WHERE order_id = ?", req.OrderID)
	if newStatus != models.StatusPassed {
		if !completeness["inspection"] {
			tx.Exec("INSERT INTO exception_reasons (id, order_id, reason, module, created_by) VALUES (?, ?, ?, ?, ?)",
				uuid.NewString(), req.OrderID, "缺少器材巡检记录", "器材巡检", "system")
		}
		if !completeness["loss"] {
			tx.Exec("INSERT INTO exception_reasons (id, order_id, reason, module, created_by) VALUES (?, ?, ?, ?, ?)",
				uuid.NewString(), req.OrderID, "缺少损耗登记信息", "损耗登记", "system")
		}
		if newStatus == models.StatusAccepted && !completeness["supplement"] {
			tx.Exec("INSERT INTO exception_reasons (id, order_id, reason, module, created_by) VALUES (?, ?, ?, ?, ?)",
				uuid.NewString(), req.OrderID, "缺少补充确认信息", "补充确认", "system")
		}
	}

	if err = tx.Commit(); err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "提交事务失败")
		return
	}

	utils.SuccessResponse(w, map[string]interface{}{
		"order_id":    req.OrderID,
		"new_status":  newStatus,
		"new_version": currentVersion + 1,
	})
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

	var req struct {
		Content  map[string]string `json:"content"`
		Evidence string            `json:"evidence"`
		Remark   string            `json:"remark"`
	}
	if err := utils.ParseJSON(r, &req); err != nil {
		utils.ErrorResponse(w, http.StatusBadRequest, "请求参数错误")
		return
	}

	if req.Evidence == "" {
		utils.ErrorResponse(w, http.StatusBadRequest, "补正必须提供证据")
		return
	}

	tx, err := database.DB.Begin()
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "创建事务失败")
		return
	}
	defer tx.Rollback()

	var currentStatus models.InspectionStatus
	var currentVersion int
	err = tx.QueryRow("SELECT status, version FROM inspection_orders WHERE id = ?", orderID).Scan(&currentStatus, &currentVersion)
	if err != nil {
		utils.ErrorResponse(w, http.StatusNotFound, "单据不存在")
		return
	}

	switch module {
	case "inspection":
		_, err = tx.Exec(
			`INSERT INTO inspection_records (id, order_id, check_items, check_result, evidence, remark, completed)
			 VALUES (?, ?, ?, ?, ?, ?, 1)`,
			uuid.NewString(), orderID,
			req.Content["check_items"], req.Content["check_result"], req.Evidence, req.Remark,
		)
	case "loss":
		_, err = tx.Exec(
			`INSERT INTO loss_records (id, order_id, loss_items, loss_reason, evidence, remark, completed)
			 VALUES (?, ?, ?, ?, ?, ?, 1)`,
			uuid.NewString(), orderID,
			req.Content["loss_items"], req.Content["loss_reason"], req.Evidence, req.Remark,
		)
	case "supplement":
		if user.Role != models.RoleStationChief {
			utils.ErrorResponse(w, http.StatusForbidden, "只有站点负责人可以补正补充确认信息")
			return
		}
		_, err = tx.Exec(
			`INSERT INTO supplement_confirms (id, order_id, confirm_items, confirm_result, evidence, remark, completed)
			 VALUES (?, ?, ?, ?, ?, ?, 1)`,
			uuid.NewString(), orderID,
			req.Content["confirm_items"], req.Content["confirm_result"], req.Evidence, req.Remark,
		)
	default:
		utils.ErrorResponse(w, http.StatusBadRequest, "未知的模块类型")
		return
	}

	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "保存补正记录失败")
		return
	}

	_, err = tx.Exec(
		`INSERT INTO processing_records (id, order_id, handler, handler_role, action, from_status, to_status, opinion, evidence)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		uuid.NewString(), orderID, user.Username, user.Role, "补正资料",
		currentStatus, currentStatus, "补正"+map[string]string{"inspection": "器材巡检", "loss": "损耗登记", "supplement": "补充确认"}[module], req.Evidence,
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

	if err = tx.Commit(); err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "提交事务失败")
		return
	}

	utils.SuccessResponse(w, map[string]interface{}{
		"module": module,
		"order_id": orderID,
		"new_version": currentVersion + 1,
	})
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

	results := []models.BatchProcessResult{}

	for _, orderID := range req.OrderIDs {
		result := models.BatchProcessResult{OrderID: orderID}

		var orderNo string
		var currentStatus models.InspectionStatus
		var currentVersion int
		var currentHandler string
		err := database.DB.QueryRow(
			"SELECT order_no, status, version, current_handler FROM inspection_orders WHERE id = ?",
			orderID,
		).Scan(&orderNo, &currentStatus, &currentVersion, &currentHandler)
		result.OrderNo = orderNo

		if err != nil {
			result.Success = false
			result.Message = "单据不存在"
			results = append(results, result)
			continue
		}

		if currentHandler != "" && currentHandler != user.Username {
			result.Success = false
			result.Message = "该单据由其他处理人负责"
			results = append(results, result)
			continue
		}

		newStatus, err := validateTransition(user, currentStatus, req.Action)
		if err != nil {
			result.Success = false
			result.Message = err.Error()
			results = append(results, result)
			continue
		}

		completeness, _ := checkModuleCompleteness(orderID)
		if req.Action == "accept" && (!completeness["inspection"] || !completeness["loss"]) {
			result.Success = false
			result.Message = "器材巡检或损耗登记信息缺失"
			results = append(results, result)
			continue
		}
		if req.Action == "pass" && (!completeness["inspection"] || !completeness["loss"] || !completeness["supplement"]) {
			result.Success = false
			result.Message = "三项信息未全部齐全"
			results = append(results, result)
			continue
		}

		tx, _ := database.DB.Begin()
		nextHandler := ""
		if req.Action == "accept" {
			nextHandler = getStationChief(user.Station)
		}
		if req.Action == "reject" {
			nextHandler = getClerk(user.Station)
		}

		actionName := map[string]string{"accept": "接单处理", "pass": "复核通过", "reject": "退回补正"}[req.Action]

		_, err1 := tx.Exec(
			`UPDATE inspection_orders SET status = ?, current_handler = ?, last_handler = ?, last_opinion = ?, version = version + 1, updated_at = ? WHERE id = ?`,
			newStatus, nextHandler, user.Username, req.Opinion, time.Now(), orderID,
		)
		_, err2 := tx.Exec(
			`INSERT INTO processing_records (id, order_id, handler, handler_role, action, from_status, to_status, opinion, evidence)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			uuid.NewString(), orderID, user.Username, user.Role, actionName,
			currentStatus, newStatus, req.Opinion, req.Evidence,
		)

		if err1 != nil || err2 != nil {
			tx.Rollback()
			result.Success = false
			result.Message = "处理失败：数据库错误"
			results = append(results, result)
			continue
		}

		tx.Commit()
		result.Success = true
		result.Message = "处理成功"
		results = append(results, result)
	}

	successCount := 0
	for _, r := range results {
		if r.Success {
			successCount++
		}
	}

	utils.SuccessResponse(w, map[string]interface{}{
		"total":         len(results),
		"success_count": successCount,
		"fail_count":    len(results) - successCount,
		"results":       results,
	})
}

func ImportHandler(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())
	if user == nil {
		utils.ErrorResponse(w, http.StatusUnauthorized, "用户信息未找到")
		return
	}

	var req struct {
		Source string                    `json:"source"`
		Data   []map[string]interface{} `json:"data"`
	}
	if err := utils.ParseJSON(r, &req); err != nil {
		utils.ErrorResponse(w, http.StatusBadRequest, "请求参数错误")
		return
	}

	if req.Source == "" {
		req.Source = "批量导入"
	}

	batchNo := fmt.Sprintf("BATCH-%s-%03d", time.Now().Format("20060102150405"), time.Now().Nanosecond()%1000)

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

	for _, item := range req.Data {
		orderNo := fmt.Sprintf("%v", item["order_no"])
		record := models.ImportRecord{BatchNo: batchNo, OrderNo: orderNo}

		if orderNo == "" {
			record.Success = false
			record.Message = "单据编号为空"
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
			record.Success = false
			record.IsDuplicate = true
			record.Message = "单据编号已存在，不覆盖写入"
			failCount++
			results = append(results, record)
			tx.Exec(
				`INSERT INTO import_records (id, batch_no, order_no, success, message, is_duplicate, has_conflict) VALUES (?, ?, ?, 0, ?, 1, 0)`,
				uuid.NewString(), batchNo, orderNo, record.Message,
			)
			continue
		}

		equipmentName := fmt.Sprintf("%v", item["equipment_name"])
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

		orderID := uuid.NewString()
		station := user.Station
		if s, ok := item["station"].(string); ok && s != "" {
			station = s
		}

		_, err = tx.Exec(
			`INSERT INTO inspection_orders (id, order_no, station, equipment_name, equipment_model, inspection_date, inspector, status, current_handler, version, due_date, import_batch_no, import_source)
			 VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, 1, ?, ?, ?)`,
			orderID, orderNo, station, equipmentName,
			fmt.Sprintf("%v", item["equipment_model"]),
			fmt.Sprintf("%v", item["inspection_date"]),
			fmt.Sprintf("%v", item["inspector"]),
			user.Username,
			fmt.Sprintf("%v", item["due_date"]),
			batchNo, req.Source,
		)

		if err != nil {
			record.Success = false
			record.HasConflict = true
			record.Message = "写入冲突：" + err.Error()
			failCount++
			results = append(results, record)
			tx.Exec(
				`INSERT INTO import_records (id, batch_no, order_no, success, message, is_duplicate, has_conflict) VALUES (?, ?, ?, 0, ?, 0, 1)`,
				uuid.NewString(), batchNo, orderNo, record.Message,
			)
			continue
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
		"batch_no":      batchNo,
		"source":        req.Source,
		"total":         len(req.Data),
		"success_count": successCount,
		"fail_count":    failCount,
		"results":       results,
	})
}

func StatisticsHandler(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())
	if user == nil {
		utils.ErrorResponse(w, http.StatusUnauthorized, "用户信息未找到")
		return
	}

	station := r.URL.Query().Get("station")
	if station == "" {
		station = user.Station
	}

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
		"SELECT COUNT(*) FROM inspection_orders WHERE station = ? AND (is_overdue = 1 OR due_date < date('now'))", station,
	).Scan(&overdue)

	var myPending int
	database.DB.QueryRow(
		"SELECT COUNT(*) FROM inspection_orders WHERE station = ? AND (current_handler = ? OR current_handler = '') AND status != 'passed'",
		station, user.Username,
	).Scan(&myPending)

	utils.SuccessResponse(w, map[string]interface{}{
		"total":     total,
		"pending":   pending,
		"accepted":  accepted,
		"passed":    passed,
		"overdue":   overdue,
		"my_pending": myPending,
		"station":   station,
	})
}

func ListBatchesHandler(w http.ResponseWriter, r *http.Request) {
	rows, err := database.DB.Query(
		"SELECT batch_no, source, total_count, success_count, fail_count, created_by, created_at FROM import_batches ORDER BY created_at DESC LIMIT 50",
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
	rows, err := database.DB.Query(
		"SELECT id, username, name, role, station FROM users ORDER BY station, role",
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

	_, err := database.DB.Exec(
		"INSERT INTO audit_notes (id, order_id, content, created_by) VALUES (?, ?, ?, ?)",
		uuid.NewString(), orderID, req.Content, user.Username,
	)
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "保存失败")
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

	fileID := uuid.NewString()
	fileName := handler.Filename
	fileType := handler.Header.Get("Content-Type")
	fileURL := "/uploads/" + fileID + "-" + fileName

	_, err = database.DB.Exec(
		"INSERT INTO attachments (id, order_id, file_name, file_type, file_url, upload_by, module) VALUES (?, ?, ?, ?, ?, ?, ?)",
		fileID, orderID, fileName, fileType, fileURL, user.Username, module,
	)
	if err != nil {
		utils.ErrorResponse(w, http.StatusInternalServerError, "保存附件信息失败")
		return
	}

	utils.SuccessResponse(w, map[string]interface{}{
		"id":       fileID,
		"file_name": fileName,
		"file_url": fileURL,
		"module":   module,
	})
}
