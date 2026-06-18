package handler

import (
	"database/sql"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"park-investment-center/database"
	"park-investment-center/middleware"
	"park-investment-center/model"

	"github.com/labstack/echo/v4"
)

func genOrderNo() string {
	return fmt.Sprintf("ESO%s%04d", time.Now().Format("20060102150405"), time.Now().Nanosecond()/100000)
}

func genBatchNo() string {
	return fmt.Sprintf("BAT%s%04d", time.Now().Format("20060102150405"), time.Now().Nanosecond()/100000)
}

func Login(c echo.Context) error {
	type loginReq struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	var req loginReq
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}

	var user model.User
	err := database.DB.QueryRow(
		"SELECT id, username, role, name FROM users WHERE username = ? AND password = ?",
		req.Username, req.Password,
	).Scan(&user.ID, &user.Username, &user.Role, &user.Name)
	if err != nil {
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": "用户名或密码错误"})
	}

	return c.JSON(http.StatusOK, map[string]interface{}{
		"id":       user.ID,
		"username": user.Username,
		"role":     user.Role,
		"name":     user.Name,
	})
}

func GetCurrentUser(c echo.Context) error {
	userIDStr, _, _ := middleware.GetUserIDs(c)
	if userIDStr == "" {
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": "未登录"})
	}

	userID, _ := strconv.Atoi(userIDStr)
	var user model.User
	err := database.DB.QueryRow(
		"SELECT id, username, role, name FROM users WHERE id = ?",
		userID,
	).Scan(&user.ID, &user.Username, &user.Role, &user.Name)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "用户不存在"})
	}

	return c.JSON(http.StatusOK, user)
}

func ListOrders(c echo.Context) error {
	userIDStr, userRole, _ := middleware.GetUserIDs(c)
	userID, _ := strconv.Atoi(userIDStr)

	status := c.QueryParam("status")
	keyword := c.QueryParam("keyword")
	page, _ := strconv.Atoi(c.QueryParam("page"))
	pageSize, _ := strconv.Atoi(c.QueryParam("page_size"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	baseQuery := `
		SELECT o.id, o.order_no, o.enterprise_name, o.service_type, o.description,
			o.status, o.priority, o.assignee_id, o.evidence_files, o.exception_reason,
			o.version, o.created_by, o.created_at, o.updated_at,
			COALESCE(a.name,'') as assignee_name,
			COALESCE(cr.name,'') as creator_name
		FROM enterprise_service_orders o
		LEFT JOIN users a ON o.assignee_id = a.id
		LEFT JOIN users cr ON o.created_by = cr.id
		WHERE 1=1
	`
	countQuery := `SELECT COUNT(*) FROM enterprise_service_orders o WHERE 1=1`
	args := []interface{}{}

	switch middleware.NormalizeRole(userRole) {
	case "specialist":
		baseQuery += " AND (o.created_by = ? OR o.assignee_id = ?)"
		countQuery += " AND (o.created_by = ? OR o.assignee_id = ?)"
		args = append(args, userID, userID)
	case "supervisor":
		baseQuery += " AND o.status IN ('待接单','已接单')"
		countQuery += " AND o.status IN ('待接单','已接单')"
	case "director":
	default:
	}

	if status != "" {
		baseQuery += " AND o.status = ?"
		countQuery += " AND o.status = ?"
		args = append(args, status)
	}
	if keyword != "" {
		baseQuery += " AND (o.enterprise_name LIKE ? OR o.order_no LIKE ?)"
		countQuery += " AND (o.enterprise_name LIKE ? OR o.order_no LIKE ?)"
		args = append(args, "%"+keyword+"%", "%"+keyword+"%")
	}

	var total int
	countArgs := make([]interface{}, len(args))
	copy(countArgs, args)
	err := database.DB.QueryRow(countQuery, countArgs...).Scan(&total)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}

	offset := (page - 1) * pageSize
	baseQuery += " ORDER BY o.updated_at DESC LIMIT ? OFFSET ?"
	args = append(args, pageSize, offset)

	rows, err := database.DB.Query(baseQuery, args...)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	defer rows.Close()

	orders := []model.EnterpriseServiceOrder{}
	for rows.Next() {
		var o model.EnterpriseServiceOrder
		var assigneeID sql.NullInt64
		err := rows.Scan(
			&o.ID, &o.OrderNo, &o.EnterpriseName, &o.ServiceType, &o.Description,
			&o.Status, &o.Priority, &assigneeID, &o.EvidenceFiles, &o.ExceptionReason,
			&o.Version, &o.CreatedBy, &o.CreatedAt, &o.UpdatedAt,
			&o.AssigneeName, &o.CreatorName,
		)
		if err != nil {
			continue
		}
		if assigneeID.Valid {
			aid := int(assigneeID.Int64)
			o.AssigneeID = &aid
		}
		orders = append(orders, o)
	}

	return c.JSON(http.StatusOK, map[string]interface{}{
		"total":     total,
		"page":      page,
		"page_size": pageSize,
		"items":     orders,
	})
}

func GetOrder(c echo.Context) error {
	id := c.Param("id")

	var o model.EnterpriseServiceOrder
	var assigneeID sql.NullInt64
	err := database.DB.QueryRow(`
		SELECT o.id, o.order_no, o.enterprise_name, o.service_type, o.description,
			o.status, o.priority, o.assignee_id, o.evidence_files, o.exception_reason,
			o.version, o.created_by, o.created_at, o.updated_at,
			COALESCE(a.name,'') as assignee_name,
			COALESCE(cr.name,'') as creator_name
		FROM enterprise_service_orders o
		LEFT JOIN users a ON o.assignee_id = a.id
		LEFT JOIN users cr ON o.created_by = cr.id
		WHERE o.id = ?
	`, id).Scan(
		&o.ID, &o.OrderNo, &o.EnterpriseName, &o.ServiceType, &o.Description,
		&o.Status, &o.Priority, &assigneeID, &o.EvidenceFiles, &o.ExceptionReason,
		&o.Version, &o.CreatedBy, &o.CreatedAt, &o.UpdatedAt,
		&o.AssigneeName, &o.CreatorName,
	)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "企业服务单不存在"})
	}
	if assigneeID.Valid {
		aid := int(assigneeID.Int64)
		o.AssigneeID = &aid
	}

	return c.JSON(http.StatusOK, o)
}

func CreateOrder(c echo.Context) error {
	userIDStr, userRole, _ := middleware.GetUserIDs(c)
	userID, _ := strconv.Atoi(userIDStr)

	if middleware.NormalizeRole(userRole) != "specialist" {
		return c.JSON(http.StatusForbidden, map[string]string{"error": "越权操作：仅招商专员可创建企业服务单"})
	}

	type createReq struct {
		EnterpriseName string `json:"enterprise_name"`
		ServiceType    string `json:"service_type"`
		Description    string `json:"description"`
		Priority       string `json:"priority"`
		EvidenceFiles  string `json:"evidence_files"`
	}
	var req createReq
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}
	if req.EnterpriseName == "" || req.ServiceType == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "企业名称和服务类型不能为空"})
	}
	if req.Priority == "" {
		req.Priority = "普通"
	}
	if req.EvidenceFiles == "" {
		req.EvidenceFiles = "[]"
	}

	orderNo := genOrderNo()
	now := time.Now()
	result, err := database.DB.Exec(`
		INSERT INTO enterprise_service_orders
		(order_no, enterprise_name, service_type, description, status, priority, evidence_files, created_by, created_at, updated_at)
		VALUES (?, ?, ?, ?, '待接单', ?, ?, ?, ?, ?)
	`, orderNo, req.EnterpriseName, req.ServiceType, req.Description, req.Priority, req.EvidenceFiles, userID, now, now)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "创建失败: " + err.Error()})
	}

	insertedID, _ := result.LastInsertId()

	_, _ = database.DB.Exec(`
		INSERT INTO order_audit_trail (order_id, action, from_status, to_status, operator_id, operator_name, reason)
		VALUES (?, '创建', '', '待接单', ?, ?, '')
	`, insertedID, userID, "招商专员")

	return c.JSON(http.StatusCreated, map[string]interface{}{
		"id":       insertedID,
		"order_no": orderNo,
		"status":   "待接单",
	})
}

func TransitionOrderStatus(c echo.Context) error {
	id := c.Param("id")
	userIDStr, userRole, userName := middleware.GetUserIDs(c)
	userID, _ := strconv.Atoi(userIDStr)

	var req model.StatusTransitionRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "数据库错误"})
	}
	defer tx.Rollback()

	var currentStatus string
	var currentVersion int
	err = tx.QueryRow("SELECT status, version FROM enterprise_service_orders WHERE id = ?", id).Scan(&currentStatus, &currentVersion)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "企业服务单不存在"})
	}

	if req.Version != 0 && req.Version != currentVersion {
		return c.JSON(http.StatusConflict, map[string]interface{}{
			"error":            "状态冲突：该企业服务单已被其他操作修改，请刷新后重试",
			"current_version":  currentVersion,
		})
	}

	allowed := map[string]map[string][]string{
		"specialist": {"待接单": {"已接单"}, "已接单": {"验收通过"}, "已退回": {"已接单"}},
		"supervisor": {"待接单": {"已接单", "已退回"}, "已接单": {"验收通过", "已退回"}},
		"director":   {"待接单": {"已接单", "已退回"}, "已接单": {"验收通过", "已退回"}, "验收通过": {}},
	}

	role := middleware.NormalizeRole(userRole)
	transitions, ok := allowed[role]
	if !ok {
		return c.JSON(http.StatusForbidden, map[string]string{"error": "越权操作：当前角色无此权限"})
	}
	allowedTargets, ok := transitions[currentStatus]
	if !ok {
		return c.JSON(http.StatusForbidden, map[string]string{"error": fmt.Sprintf("越权操作：当前状态「%s」不允许此角色操作", currentStatus)})
	}

	found := false
	for _, t := range allowedTargets {
		if t == req.TargetStatus {
			found = true
			break
		}
	}
	if !found {
		return c.JSON(http.StatusBadRequest, map[string]string{
			"error": fmt.Sprintf("状态流转不合法：不允许从「%s」变更为「%s」", currentStatus, req.TargetStatus),
		})
	}

	evidenceRequired := map[string]bool{"已接单": false, "验收通过": true, "已退回": false}
	if evidenceRequired[req.TargetStatus] {
		var evidence string
		err = tx.QueryRow("SELECT evidence_files FROM enterprise_service_orders WHERE id = ?", id).Scan(&evidence)
		if err != nil || evidence == "[]" || evidence == "" {
			if req.Reason == "" {
				return c.JSON(http.StatusBadRequest, map[string]string{"error": "缺证据：验收通过需要上传证据材料"})
			}
		}
	}

	if req.TargetStatus == "已退回" && req.Reason == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "退回时必须填写原因"})
	}

	actionMap := map[string]string{
		"已接单":   "办理",
		"验收通过": "复核通过",
		"已退回":   "退回",
	}
	action := actionMap[req.TargetStatus]

	_, err = tx.Exec(`
		UPDATE enterprise_service_orders
		SET status = ?, exception_reason = ?, version = version + 1, updated_at = ?
		WHERE id = ?
	`, req.TargetStatus, req.Reason, time.Now(), id)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "状态更新失败"})
	}

	if req.TargetStatus == "已接单" {
		_, _ = tx.Exec("UPDATE enterprise_service_orders SET assignee_id = ? WHERE id = ?", userID, id)
	}

	_, err = tx.Exec(`
		INSERT INTO order_audit_trail (order_id, action, from_status, to_status, operator_id, operator_name, reason)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`, id, action, currentStatus, req.TargetStatus, userID, userName, req.Reason)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "审计记录写入失败"})
	}

	if err = tx.Commit(); err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "事务提交失败"})
	}

	return c.JSON(http.StatusOK, map[string]interface{}{
		"id":          id,
		"from_status": currentStatus,
		"to_status":   req.TargetStatus,
		"action":      action,
	})
}

func CorrectOrder(c echo.Context) error {
	id := c.Param("id")
	userIDStr, userRole, userName := middleware.GetUserIDs(c)
	userID, _ := strconv.Atoi(userIDStr)

	if middleware.NormalizeRole(userRole) != "specialist" {
		return c.JSON(http.StatusForbidden, map[string]string{"error": "越权操作：仅招商专员可补正企业服务单"})
	}

	type correctReq struct {
		EnterpriseName string `json:"enterprise_name"`
		ServiceType    string `json:"service_type"`
		Description    string `json:"description"`
		Priority       string `json:"priority"`
		EvidenceFiles  string `json:"evidence_files"`
		Reason         string `json:"reason"`
	}
	var req correctReq
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}
	if req.Reason == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "补正原因不能为空"})
	}

	var currentStatus string
	err := database.DB.QueryRow("SELECT status FROM enterprise_service_orders WHERE id = ?", id).Scan(&currentStatus)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "企业服务单不存在"})
	}
	if currentStatus != "已退回" && currentStatus != "待接单" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "仅「待接单」或「已退回」状态的企业服务单可补正"})
	}

	tx, _ := database.DB.Begin()
	defer tx.Rollback()

	updates := []string{}
	args := []interface{}{}
	if req.EnterpriseName != "" {
		updates = append(updates, "enterprise_name = ?")
		args = append(args, req.EnterpriseName)
	}
	if req.ServiceType != "" {
		updates = append(updates, "service_type = ?")
		args = append(args, req.ServiceType)
	}
	if req.Description != "" {
		updates = append(updates, "description = ?")
		args = append(args, req.Description)
	}
	if req.Priority != "" {
		updates = append(updates, "priority = ?")
		args = append(args, req.Priority)
	}
	if req.EvidenceFiles != "" {
		updates = append(updates, "evidence_files = ?")
		args = append(args, req.EvidenceFiles)
	}

	if len(updates) == 0 {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "无更新内容"})
	}

	updates = append(updates, "exception_reason = ?", "version = version + 1", "updated_at = ?")
	args = append(args, req.Reason, time.Now(), id)

	query := "UPDATE enterprise_service_orders SET " + updates[0]
	for i := 1; i < len(updates); i++ {
		query += ", " + updates[i]
	}
	query += " WHERE id = ?"

	_, err = tx.Exec(query, args...)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "补正失败"})
	}

	_, err = tx.Exec(`
		INSERT INTO order_audit_trail (order_id, action, from_status, to_status, operator_id, operator_name, reason)
		VALUES (?, '补正', ?, ?, ?, ?, ?)
	`, id, currentStatus, currentStatus, userID, userName, req.Reason)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "审计记录写入失败"})
	}

	_ = tx.Commit()
	return c.JSON(http.StatusOK, map[string]string{"message": "补正成功"})
}

func GetOrderAuditTrail(c echo.Context) error {
	id := c.Param("id")

	rows, err := database.DB.Query(`
		SELECT id, order_id, action, from_status, to_status, operator_id, operator_name, reason, created_at
		FROM order_audit_trail
		WHERE order_id = ?
		ORDER BY created_at DESC
	`, id)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	defer rows.Close()

	trails := []model.OrderAuditTrail{}
	for rows.Next() {
		var t model.OrderAuditTrail
		if err := rows.Scan(&t.ID, &t.OrderID, &t.Action, &t.FromStatus, &t.ToStatus, &t.OperatorID, &t.OperatorName, &t.Reason, &t.CreatedAt); err != nil {
			continue
		}
		trails = append(trails, t)
	}

	return c.JSON(http.StatusOK, trails)
}

func BatchImport(c echo.Context) error {
	userIDStr, userRole, userName := middleware.GetUserIDs(c)
	userID, _ := strconv.Atoi(userIDStr)

	if middleware.NormalizeRole(userRole) != "supervisor" {
		return c.JSON(http.StatusForbidden, map[string]string{"error": "越权操作：仅招商主管可执行批量导入"})
	}

	var req model.BatchImportRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}
	if len(req.Records) == 0 {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "导入记录不能为空"})
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "数据库错误"})
	}
	defer tx.Rollback()

	batchNo := genBatchNo()
	result, err := tx.Exec(`
		INSERT INTO batch_imports (batch_no, source, total_count, success_count, fail_count, status, imported_by)
		VALUES (?, ?, ?, 0, 0, '处理中', ?)
	`, batchNo, req.Source, len(req.Records), userID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "批次创建失败"})
	}
	batchID, _ := result.LastInsertId()

	successCount := 0
	failCount := 0
	details := []model.BatchImportDetail{}

	for i, record := range req.Records {
		detail := model.BatchImportDetail{
			BatchID:        int(batchID),
			RowIndex:       i + 1,
			EnterpriseName: record.EnterpriseName,
			ServiceType:    record.ServiceType,
		}

		if record.EnterpriseName == "" || record.ServiceType == "" {
			detail.Result = "失败"
			detail.FailReason = "缺证据：企业名称和服务类型不能为空"
			failCount++
			details = append(details, detail)
			_, _ = tx.Exec(`
				INSERT INTO batch_import_details (batch_id, row_index, enterprise_name, service_type, result, fail_reason)
				VALUES (?, ?, ?, ?, ?, ?)
			`, batchID, i+1, record.EnterpriseName, record.ServiceType, "失败", detail.FailReason)
			continue
		}

		var existingID int
		err := tx.QueryRow(
			"SELECT id FROM enterprise_service_orders WHERE enterprise_name = ? AND service_type = ? AND status IN ('待接单','已接单')",
			record.EnterpriseName, record.ServiceType,
		).Scan(&existingID)
		if err == nil {
			detail.Result = "失败"
			detail.FailReason = "重复回填拦截：已存在相同企业名称和服务类型的待处理企业服务单"
			detail.OrderID = &existingID
			failCount++
			details = append(details, detail)
			_, _ = tx.Exec(`
				INSERT INTO batch_import_details (batch_id, row_index, enterprise_name, service_type, result, fail_reason, order_id)
				VALUES (?, ?, ?, ?, ?, ?, ?)
			`, batchID, i+1, record.EnterpriseName, record.ServiceType, "失败", detail.FailReason, existingID)
			continue
		}

		orderNo := genOrderNo()
		priority := record.Priority
		if priority == "" {
			priority = "普通"
		}
		now := time.Now()

		res, err := tx.Exec(`
			INSERT INTO enterprise_service_orders
			(order_no, enterprise_name, service_type, description, status, priority, evidence_files, created_by, created_at, updated_at)
			VALUES (?, ?, ?, ?, '待接单', ?, '[]', ?, ?, ?)
		`, orderNo, record.EnterpriseName, record.ServiceType, record.Description, priority, userID, now, now)
		if err != nil {
			detail.Result = "失败"
			detail.FailReason = "创建失败: " + err.Error()
			failCount++
			details = append(details, detail)
			_, _ = tx.Exec(`
				INSERT INTO batch_import_details (batch_id, row_index, enterprise_name, service_type, result, fail_reason)
				VALUES (?, ?, ?, ?, ?, ?)
			`, batchID, i+1, record.EnterpriseName, record.ServiceType, "失败", detail.FailReason)
			continue
		}

		insertedID, _ := res.LastInsertId()
		oid := int(insertedID)
		detail.Result = "成功"
		detail.OrderID = &oid
		successCount++

		_, _ = tx.Exec(`
			INSERT INTO order_audit_trail (order_id, action, from_status, to_status, operator_id, operator_name, reason)
			VALUES (?, '批量导入创建', '', '待接单', ?, ?, ?)
		`, insertedID, userID, userName, "批次"+batchNo)

		_, _ = tx.Exec(`
			INSERT INTO offline_ledger (order_id, batch_no, source, original_content, diff_description, is_duplicate)
			VALUES (?, ?, ?, ?, '', 0)
		`, insertedID, batchNo, req.Source, fmt.Sprintf("%s|%s|%s", record.EnterpriseName, record.ServiceType, record.Description))

		_, _ = tx.Exec(`
			INSERT INTO batch_import_details (batch_id, row_index, enterprise_name, service_type, result, order_id)
			VALUES (?, ?, ?, ?, ?, ?)
		`, batchID, i+1, record.EnterpriseName, record.ServiceType, "成功", insertedID)
	}

	batchStatus := "已完成"
	if failCount > 0 && successCount > 0 {
		batchStatus = "部分成功"
	} else if failCount > 0 {
		batchStatus = "已完成"
	}

	_, _ = tx.Exec(`
		UPDATE batch_imports SET success_count = ?, fail_count = ?, status = ? WHERE id = ?
	`, successCount, failCount, batchStatus, batchID)

	if err = tx.Commit(); err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "事务提交失败"})
	}

	return c.JSON(http.StatusOK, map[string]interface{}{
		"batch_id":       batchID,
		"batch_no":       batchNo,
		"total_count":    len(req.Records),
		"success_count":  successCount,
		"fail_count":     failCount,
		"status":         batchStatus,
		"details":        details,
	})
}

func GetBatchImport(c echo.Context) error {
	id := c.Param("id")

	var b model.BatchImport
	err := database.DB.QueryRow(`
		SELECT id, batch_no, source, total_count, success_count, fail_count, status, imported_by, created_at,
			COALESCE((SELECT name FROM users WHERE id = batch_imports.imported_by), '') as importer_name
		FROM batch_imports WHERE id = ?
	`, id).Scan(&b.ID, &b.BatchNo, &b.Source, &b.TotalCount, &b.SuccessCount, &b.FailCount, &b.Status, &b.ImportedBy, &b.CreatedAt, &b.ImporterName)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "批次不存在"})
	}

	rows, err := database.DB.Query(`
		SELECT id, batch_id, row_index, enterprise_name, service_type, result, fail_reason, order_id, created_at
		FROM batch_import_details WHERE batch_id = ? ORDER BY row_index
	`, id)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	defer rows.Close()

	details := []model.BatchImportDetail{}
	for rows.Next() {
		var d model.BatchImportDetail
		var orderID sql.NullInt64
		if err := rows.Scan(&d.ID, &d.BatchID, &d.RowIndex, &d.EnterpriseName, &d.ServiceType, &d.Result, &d.FailReason, &orderID, &d.CreatedAt); err != nil {
			continue
		}
		if orderID.Valid {
			oid := int(orderID.Int64)
			d.OrderID = &oid
		}
		details = append(details, d)
	}

	return c.JSON(http.StatusOK, map[string]interface{}{
		"batch":   b,
		"details": details,
	})
}

func ListBatchImports(c echo.Context) error {
	rows, err := database.DB.Query(`
		SELECT id, batch_no, source, total_count, success_count, fail_count, status, imported_by, created_at
		FROM batch_imports ORDER BY created_at DESC
	`)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	defer rows.Close()

	batches := []model.BatchImport{}
	for rows.Next() {
		var b model.BatchImport
		if err := rows.Scan(&b.ID, &b.BatchNo, &b.Source, &b.TotalCount, &b.SuccessCount, &b.FailCount, &b.Status, &b.ImportedBy, &b.CreatedAt); err != nil {
			continue
		}
		batches = append(batches, b)
	}

	return c.JSON(http.StatusOK, batches)
}

func GetOfflineLedger(c echo.Context) error {
	orderID := c.Param("id")

	rows, err := database.DB.Query(`
		SELECT id, order_id, batch_no, source, original_content, diff_description, is_duplicate, duplicate_order_id, created_at
		FROM offline_ledger WHERE order_id = ? ORDER BY created_at DESC
	`, orderID)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	defer rows.Close()

	ledgers := []model.OfflineLedger{}
	for rows.Next() {
		var l model.OfflineLedger
		var isDup int
		var dupOrderID sql.NullInt64
		if err := rows.Scan(&l.ID, &l.OrderID, &l.BatchNo, &l.Source, &l.OriginalContent, &l.DiffDescription, &isDup, &dupOrderID, &l.CreatedAt); err != nil {
			continue
		}
		l.IsDuplicate = isDup == 1
		if dupOrderID.Valid {
			doid := int(dupOrderID.Int64)
			l.DuplicateOrderID = &doid
		}
		ledgers = append(ledgers, l)
	}

	return c.JSON(http.StatusOK, ledgers)
}

func GetStats(c echo.Context) error {
	userIDStr, userRole, _ := middleware.GetUserIDs(c)
	userID, _ := strconv.Atoi(userIDStr)

	stats := map[string]interface{}{}

	statusQuery := `
		SELECT status, COUNT(*) FROM enterprise_service_orders
	`
	args := []interface{}{}

	switch middleware.NormalizeRole(userRole) {
	case "specialist":
		statusQuery += " WHERE created_by = ? OR assignee_id = ?"
		args = append(args, userID, userID)
	case "supervisor":
		statusQuery += " WHERE status IN ('待接单','已接单')"
	case "director":
	default:
	}

	statusQuery += " GROUP BY status"

	rows, err := database.DB.Query(statusQuery, args...)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	defer rows.Close()

	statusCounts := map[string]int{}
	for rows.Next() {
		var status string
		var count int
		if err := rows.Scan(&status, &count); err != nil {
			continue
		}
		statusCounts[status] = count
	}
	stats["status_counts"] = statusCounts

	var totalOrders int
	database.DB.QueryRow("SELECT COUNT(*) FROM enterprise_service_orders").Scan(&totalOrders)
	stats["total_orders"] = totalOrders

	var todayOrders int
	database.DB.QueryRow("SELECT COUNT(*) FROM enterprise_service_orders WHERE DATE(created_at) = DATE('now','localtime')").Scan(&todayOrders)
	stats["today_orders"] = todayOrders

	return c.JSON(http.StatusOK, stats)
}
