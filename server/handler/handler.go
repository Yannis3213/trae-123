package handler

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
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
	var currentEnterpriseName string
	var currentServiceType string
	var currentEvidence string
	err = tx.QueryRow(
		"SELECT status, version, enterprise_name, service_type, evidence_files FROM enterprise_service_orders WHERE id = ?",
		id,
	).Scan(&currentStatus, &currentVersion, &currentEnterpriseName, &currentServiceType, &currentEvidence)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "企业服务单不存在"})
	}

	if req.Version != 0 && req.Version != currentVersion {
		return c.JSON(http.StatusConflict, map[string]interface{}{
			"error":           "状态冲突：该企业服务单已被其他操作修改（旧版本号 " + strconv.Itoa(req.Version) + "，当前版本号 " + strconv.Itoa(currentVersion) + "），请刷新后重试",
			"current_version": currentVersion,
			"fail_reason":     "状态版本冲突",
		})
	}

	allowed := map[string]map[string][]string{
		"specialist": {"待接单": {"已接单"}, "已接单": {"验收通过"}, "已退回": {"已接单"}},
		"supervisor": {"待接单": {"已接单", "已退回"}, "已接单": {"验收通过", "已退回"}},
		"director":   {"待接单": {"已接单", "已退回"}, "已接单": {"验收通过", "已退回"}, "验收通过": {}},
	}

	role := middleware.NormalizeRole(userRole)
	if role == "" {
		return c.JSON(http.StatusForbidden, map[string]string{
			"error":       "越权操作：缺少角色标识",
			"fail_reason": "越权",
		})
	}
	transitions, ok := allowed[role]
	if !ok {
		return c.JSON(http.StatusForbidden, map[string]string{
			"error":       "越权操作：当前角色「" + role + "」无此权限",
			"fail_reason": "越权",
		})
	}
	allowedTargets, ok := transitions[currentStatus]
	if !ok {
		return c.JSON(http.StatusForbidden, map[string]string{
			"error":       "越权操作：当前角色不允许在状态「" + currentStatus + "」下执行任何流转",
			"fail_reason": "越权",
		})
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
			"error":       "状态流转不合法：角色「" + role + "」不允许从「" + currentStatus + "」变更为「" + req.TargetStatus + "」",
			"fail_reason": "越权",
		})
	}

	evidenceUpdated := false
	var finalEvidence string
	if req.EvidenceFiles != nil && *req.EvidenceFiles != "" {
		finalEvidence = *req.EvidenceFiles
		if finalEvidence != currentEvidence {
			evidenceUpdated = true
		}
	} else {
		finalEvidence = currentEvidence
	}
	if finalEvidence == "" {
		finalEvidence = "[]"
	}

	if req.TargetStatus == "验收通过" {
		var evidenceList []interface{}
		hasEvidence := false
		if finalEvidence != "[]" && finalEvidence != "" {
			if err := json.Unmarshal([]byte(finalEvidence), &evidenceList); err == nil && len(evidenceList) > 0 {
				hasEvidence = true
			}
		}
		if !hasEvidence {
			return c.JSON(http.StatusBadRequest, map[string]string{
				"error":       "缺证据：验收通过必须上传证据材料，请在「证据材料」中补充文件后再提交",
				"fail_reason": "缺证据",
			})
		}
	}

	if req.TargetStatus == "已退回" && req.Reason == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{
			"error":       "退回时必须填写原因",
			"fail_reason": "缺原因",
		})
	}

	actionMap := map[string]string{
		"已接单":   "办理",
		"验收通过": "复核通过",
		"已退回":   "退回",
	}
	action := actionMap[req.TargetStatus]

	diffDesc := ""
	if evidenceUpdated {
		diffDesc += "证据材料已更新；"
	}
	if req.Reason != "" {
		diffDesc += action + "原因：" + req.Reason
	}
	if diffDesc == "" {
		diffDesc = action + "（仅变更状态）"
	}

	newAssigneeID := interface{}(nil)
	if req.TargetStatus == "已接单" {
		newAssigneeID = userID
	}

	var updateErr error
	if newAssigneeID != nil {
		_, updateErr = tx.Exec(`
			UPDATE enterprise_service_orders
			SET status = ?, exception_reason = ?, evidence_files = ?, version = version + 1, updated_at = ?, assignee_id = ?
			WHERE id = ?
		`, req.TargetStatus, req.Reason, finalEvidence, time.Now(), newAssigneeID, id)
	} else {
		_, updateErr = tx.Exec(`
			UPDATE enterprise_service_orders
			SET status = ?, exception_reason = ?, evidence_files = ?, version = version + 1, updated_at = ?
			WHERE id = ?
		`, req.TargetStatus, req.Reason, finalEvidence, time.Now(), id)
	}
	if updateErr != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "状态更新失败：" + updateErr.Error()})
	}

	_, err = tx.Exec(`
		INSERT INTO order_audit_trail (order_id, action, from_status, to_status, operator_id, operator_name, reason)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`, id, action, currentStatus, req.TargetStatus, userID, userName, req.Reason)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "审计轨迹写入失败：" + err.Error()})
	}

	_, err = tx.Exec(`
		INSERT INTO offline_ledger (order_id, batch_no, source, original_content, diff_description, is_duplicate)
		VALUES (?, ?, ?, ?, ?, 0)
	`, id, "", "手动状态流转",
		fmt.Sprintf("%s|%s|原状态=%s|新状态=%s|原证据=%s",
			currentEnterpriseName, currentServiceType, currentStatus, req.TargetStatus, currentEvidence),
		diffDesc)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "线下台账写入失败：" + err.Error()})
	}

	if err = tx.Commit(); err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "事务提交失败：" + err.Error()})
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
	var curEnterpriseName, curServiceType, curDescription, curPriority, curEvidence, curExceptionReason string
	err := database.DB.QueryRow(
		"SELECT status, enterprise_name, service_type, description, priority, evidence_files, COALESCE(exception_reason,'') FROM enterprise_service_orders WHERE id = ?",
		id,
	).Scan(&currentStatus, &curEnterpriseName, &curServiceType, &curDescription, &curPriority, &curEvidence, &curExceptionReason)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "企业服务单不存在"})
	}
	if currentStatus != "已退回" && currentStatus != "待接单" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "仅「待接单」或「已退回」状态的企业服务单可补正"})
	}

	tx, _ := database.DB.Begin()
	defer tx.Rollback()

	newEnterpriseName := firstNonEmpty(req.EnterpriseName, curEnterpriseName)
	newServiceType := firstNonEmpty(req.ServiceType, curServiceType)
	newDescription := firstNonEmpty(req.Description, curDescription)
	newPriority := firstNonEmpty(req.Priority, curPriority)
	newEvidence := firstNonEmpty(req.EvidenceFiles, curEvidence)

	updates := []string{"enterprise_name = ?", "service_type = ?", "description = ?", "priority = ?", "evidence_files = ?", "exception_reason = ?", "version = version + 1", "updated_at = ?"}
	args := []interface{}{newEnterpriseName, newServiceType, newDescription, newPriority, newEvidence, req.Reason, time.Now(), id}

	query := "UPDATE enterprise_service_orders SET " + strings.Join(updates, ", ") + " WHERE id = ?"

	_, err = tx.Exec(query, args...)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "补正失败：" + err.Error()})
	}

	_, err = tx.Exec(`
		INSERT INTO order_audit_trail (order_id, action, from_status, to_status, operator_id, operator_name, reason)
		VALUES (?, '补正', ?, ?, ?, ?, ?)
	`, id, currentStatus, currentStatus, userID, userName, req.Reason)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "审计轨迹写入失败：" + err.Error()})
	}

	diffParts := []string{}
	if newEnterpriseName != curEnterpriseName {
		diffParts = append(diffParts, fmt.Sprintf("企业名称 %s → %s", curEnterpriseName, newEnterpriseName))
	}
	if newServiceType != curServiceType {
		diffParts = append(diffParts, fmt.Sprintf("服务类型 %s → %s", curServiceType, newServiceType))
	}
	if newDescription != curDescription {
		diffParts = append(diffParts, "描述已更新")
	}
	if newPriority != curPriority {
		diffParts = append(diffParts, fmt.Sprintf("优先级 %s → %s", curPriority, newPriority))
	}
	if newEvidence != curEvidence {
		diffParts = append(diffParts, "证据材料已更新")
	}
	diffParts = append(diffParts, "补正原因："+req.Reason)
	if curExceptionReason != "" {
		diffParts = append(diffParts, "原异常原因："+curExceptionReason)
	}

	_, err = tx.Exec(`
		INSERT INTO offline_ledger (order_id, batch_no, source, original_content, diff_description, is_duplicate)
		VALUES (?, ?, ?, ?, ?, 0)
	`, id, "", "手动补正",
		fmt.Sprintf("%s|%s|%s|%s|%s|%s",
			curEnterpriseName, curServiceType, curDescription, curPriority, curEvidence, curExceptionReason),
		strings.Join(diffParts, "；"))
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "线下台账写入失败：" + err.Error()})
	}

	_ = tx.Commit()
	return c.JSON(http.StatusOK, map[string]string{"message": "补正成功"})
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if v != "" {
			return v
		}
	}
	return ""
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

		originalContent := fmt.Sprintf("%s|%s|%s|%s", record.EnterpriseName, record.ServiceType, record.Description, record.Priority)
		detail.Source = req.Source

		if record.EnterpriseName == "" || record.ServiceType == "" {
			detail.Result = "失败"
			detail.FailReason = "缺证据：企业名称和服务类型不能为空"
			detail.DiffDescription = "必填字段缺失"
			failCount++
			details = append(details, detail)
			_, _ = tx.Exec(`
				INSERT INTO batch_import_details (batch_id, row_index, enterprise_name, service_type, result, fail_reason)
				VALUES (?, ?, ?, ?, ?, ?)
			`, batchID, i+1, record.EnterpriseName, record.ServiceType, "失败", detail.FailReason)
			continue
		}

		var existingID int
		var existingOrderNo string
		err := tx.QueryRow(
			"SELECT id, order_no FROM enterprise_service_orders WHERE enterprise_name = ? AND service_type = ? AND status IN ('待接单','已接单')",
			record.EnterpriseName, record.ServiceType,
		).Scan(&existingID, &existingOrderNo)
		if err == nil {
			detail.Result = "失败"
			detail.FailReason = "重复回填拦截：已存在相同企业名称和服务类型的待处理企业服务单（单号：" + existingOrderNo + "）"
			detail.OrderID = &existingID
			detail.DuplicateOrderID = &existingID
			detail.DuplicateOrderNo = existingOrderNo
			detail.DiffDescription = fmt.Sprintf("重复回填拦截：与已有企业服务单 %s 冲突，企业名称=%s，服务类型=%s",
				existingOrderNo, record.EnterpriseName, record.ServiceType)
			failCount++
			details = append(details, detail)
			_, _ = tx.Exec(`
				INSERT INTO batch_import_details (batch_id, row_index, enterprise_name, service_type, result, fail_reason, order_id)
				VALUES (?, ?, ?, ?, ?, ?, ?)
			`, batchID, i+1, record.EnterpriseName, record.ServiceType, "失败", detail.FailReason, existingID)

			_, _ = tx.Exec(`
				INSERT INTO offline_ledger (order_id, batch_no, source, original_content, diff_description, is_duplicate, duplicate_order_id)
				VALUES (?, ?, ?, ?, ?, 1, ?)
			`, existingID, batchNo, req.Source, originalContent, detail.DiffDescription, existingID)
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
			detail.DiffDescription = "创建失败"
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

		diffDesc := ""
		if record.Priority == "" {
			diffDesc = "来源：批量导入（优先级未指定，已补默认值「普通」）"
		} else {
			diffDesc = "来源：批量导入（字段完整，无需补正）"
		}
		if record.Description == "" {
			diffDesc += "；描述为空"
		}
		detail.DiffDescription = diffDesc

		_, _ = tx.Exec(`
			INSERT INTO offline_ledger (order_id, batch_no, source, original_content, diff_description, is_duplicate)
			VALUES (?, ?, ?, ?, ?, 0)
		`, insertedID, batchNo, req.Source, originalContent, diffDesc)

		_, _ = tx.Exec(`
			INSERT INTO batch_import_details (batch_id, row_index, enterprise_name, service_type, result, order_id)
			VALUES (?, ?, ?, ?, ?, ?)
		`, batchID, i+1, record.EnterpriseName, record.ServiceType, "成功", insertedID)

		details = append(details, detail)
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

	var b model.BatchImport
	_ = database.DB.QueryRow(`
		SELECT id, batch_no, source, total_count, success_count, fail_count, status, imported_by, created_at,
			COALESCE((SELECT name FROM users WHERE id = batch_imports.imported_by), '') as importer_name
		FROM batch_imports WHERE id = ?
	`, batchID).Scan(&b.ID, &b.BatchNo, &b.Source, &b.TotalCount, &b.SuccessCount, &b.FailCount, &b.Status, &b.ImportedBy, &b.CreatedAt, &b.ImporterName)

	return c.JSON(http.StatusOK, map[string]interface{}{
		"batch":   b,
		"details": details,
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
		SELECT d.id, d.batch_id, d.row_index, d.enterprise_name, d.service_type, d.result, d.fail_reason, d.order_id, d.created_at,
			COALESCE(l.diff_description,
				CASE
					WHEN d.fail_reason LIKE '%缺证据%' THEN '必填字段缺失'
					WHEN d.fail_reason LIKE '%创建失败%' THEN '创建失败'
					ELSE '' END
			),
			COALESCE(l.duplicate_order_id, 0),
			COALESCE((SELECT order_no FROM enterprise_service_orders o WHERE o.id = l.duplicate_order_id), '')
		FROM batch_import_details d
		LEFT JOIN offline_ledger l ON l.batch_no = ?
			AND (d.order_id IS NOT NULL AND l.order_id = d.order_id)
			AND (
				(l.is_duplicate = 0 AND d.result = '成功') OR
				(l.is_duplicate = 1 AND d.result = '失败' AND d.fail_reason LIKE '%重复%')
			)
		WHERE d.batch_id = ?
		ORDER BY d.row_index
	`, b.BatchNo, id)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "明细查询失败：" + err.Error()})
	}
	defer rows.Close()

	details := []model.BatchImportDetail{}
	for rows.Next() {
		var d model.BatchImportDetail
		var orderID sql.NullInt64
		var dupOrderID int64
		if err := rows.Scan(
			&d.ID, &d.BatchID, &d.RowIndex, &d.EnterpriseName, &d.ServiceType,
			&d.Result, &d.FailReason, &orderID, &d.CreatedAt,
			&d.DiffDescription, &dupOrderID, &d.DuplicateOrderNo,
		); err != nil {
			continue
		}
		if orderID.Valid {
			oid := int(orderID.Int64)
			d.OrderID = &oid
		}
		if dupOrderID > 0 {
			did := int(dupOrderID)
			d.DuplicateOrderID = &did
		}
		d.Source = b.Source
		details = append(details, d)
	}

	return c.JSON(http.StatusOK, map[string]interface{}{
		"batch":   b,
		"details": details,
	})
}

func ListBatchImports(c echo.Context) error {
	rows, err := database.DB.Query(`
		SELECT b.id, b.batch_no, b.source, b.total_count, b.success_count, b.fail_count, b.status, b.imported_by, b.created_at,
			COALESCE(u.name, '') as importer_name
		FROM batch_imports b
		LEFT JOIN users u ON u.id = b.imported_by
		ORDER BY b.created_at DESC
	`)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	defer rows.Close()

	batches := []model.BatchImport{}
	for rows.Next() {
		var b model.BatchImport
		if err := rows.Scan(&b.ID, &b.BatchNo, &b.Source, &b.TotalCount, &b.SuccessCount, &b.FailCount, &b.Status, &b.ImportedBy, &b.CreatedAt, &b.ImporterName); err != nil {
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
