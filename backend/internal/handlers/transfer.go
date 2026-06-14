package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/labstack/echo/v4"
	"hr-transfer-system/internal/database"
	"hr-transfer-system/internal/models"
)

func ListTransfers(c echo.Context) error {
	db := database.GetDB()
	role := getCurrentRole(c)

	page, _ := strconv.Atoi(c.QueryParam("page"))
	if page < 1 {
		page = 1
	}
	pageSize, _ := strconv.Atoi(c.QueryParam("pageSize"))
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}
	offset := (page - 1) * pageSize

	status := c.QueryParam("status")
	priority := c.QueryParam("priority")
	department := c.QueryParam("department")
	transferType := c.QueryParam("transferType")
	search := c.QueryParam("search")
	hasException := c.QueryParam("hasException")
	isOverdue := c.QueryParam("isOverdue")
	isMissing := c.QueryParam("isMissing")

	whereClauses := []string{"1=1"}
	args := []interface{}{}

	if status != "" {
		whereClauses = append(whereClauses, "status = ?")
		args = append(args, status)
	}
	if priority != "" {
		whereClauses = append(whereClauses, "priority = ?")
		args = append(args, priority)
	}
	if department != "" {
		whereClauses = append(whereClauses, "department = ?")
		args = append(args, department)
	}
	if transferType != "" {
		whereClauses = append(whereClauses, "transfer_type = ?")
		args = append(args, transferType)
	}
	if search != "" {
		whereClauses = append(whereClauses, "(employee_name LIKE ? OR employee_id LIKE ? OR id LIKE ?)")
		searchPattern := "%" + search + "%"
		args = append(args, searchPattern, searchPattern, searchPattern)
	}
	if hasException == "true" {
		whereClauses = append(whereClauses, "(is_overdue = 1 OR is_missing_materials = 1 OR exception_tags IS NOT NULL)")
	}
	if isOverdue == "true" {
		whereClauses = append(whereClauses, "is_overdue = 1")
	}
	if isMissing == "true" {
		whereClauses = append(whereClauses, "is_missing_materials = 1")
	}

	switch role {
	case models.RolePersonnel:
		whereClauses = append(whereClauses, "status IN (?, ?)")
		args = append(args, models.StatusPending, models.StatusReturned)
	case models.RoleCompensation:
		whereClauses = append(whereClauses, "status = ?")
		args = append(args, models.StatusApproved)
	case models.RoleHRBP:
		whereClauses = append(whereClauses, "status = ?")
		args = append(args, models.StatusApproved)
	}

	whereSQL := strings.Join(whereClauses, " AND ")

	countQuery := "SELECT COUNT(*) FROM transfers WHERE " + whereSQL
	var total int64
	if err := db.QueryRow(countQuery, args...).Scan(&total); err != nil {
		return errorResponse(c, http.StatusInternalServerError, "查询总数失败: "+err.Error())
	}

	query := `SELECT id, batch_id, employee_id, employee_name, department, transfer_type,
		old_position, new_position, old_salary, new_salary, effective_date, deadline,
		status, priority, responsible_person, current_handler, is_overdue, is_missing_materials,
		exception_tags, version, created_at, updated_at
		FROM transfers WHERE ` + whereSQL + `
		ORDER BY CASE priority WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
		CASE WHEN deadline IS NOT NULL THEN deadline ELSE '9999-12-31' END,
		created_at DESC LIMIT ? OFFSET ?`

	queryArgs := append(args, pageSize, offset)
	rows, err := db.Query(query, queryArgs...)
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "查询列表失败: "+err.Error())
	}
	defer rows.Close()

	transfers := []models.Transfer{}
	now := time.Now()

	for rows.Next() {
		var t models.Transfer
		var createdAt, updatedAt string
		var deadline sql.NullString
		var batchID, responsiblePerson, currentHandler, exceptionTags sql.NullString

		err := rows.Scan(&t.ID, &batchID, &t.EmployeeID, &t.EmployeeName, &t.Department,
			&t.TransferType, &t.OldPosition, &t.NewPosition, &t.OldSalary, &t.NewSalary,
			&t.EffectiveDate, &deadline, &t.Status, &t.Priority, &responsiblePerson,
			&currentHandler, &t.IsOverdue, &t.IsMissingMaterials, &exceptionTags,
			&t.Version, &createdAt, &updatedAt)
		if err != nil {
			return errorResponse(c, http.StatusInternalServerError, "扫描数据失败: "+err.Error())
		}

		t.BatchID = batchID.String
		t.ResponsiblePerson = responsiblePerson.String
		t.CurrentHandler = currentHandler.String
		t.ExceptionTags = exceptionTags.String
		if deadline.Valid {
			t.Deadline = deadline.String
			if t.Status != models.StatusSynced {
				deadlineTime, _ := time.Parse("2006-01-02", deadline.String)
				if now.After(deadlineTime) {
					t.IsOverdue = true
				}
			}
		}
		t.CreatedAt, _ = time.Parse(time.RFC3339, createdAt)
		t.UpdatedAt, _ = time.Parse(time.RFC3339, updatedAt)

		transfers = append(transfers, t)
	}

	return successResponse(c, models.ListResponse{
		Items:    transfers,
		Total:    total,
		Page:     page,
		PageSize: pageSize,
	})
}

func GetTransfer(c echo.Context) error {
	db := database.GetDB()
	id := c.Param("id")

	query := `SELECT id, batch_id, employee_id, employee_name, department, transfer_type,
		old_position, new_position, old_salary, new_salary, effective_date, deadline,
		status, priority, responsible_person, current_handler, return_reason, correction_reason,
		previous_handler_result, budget_check_result, salary_adjustment_remark, confirmation_remark,
		version, created_at, updated_at, source, source_batch_no, ledger_batch_no,
		is_overdue, is_missing_materials, exception_tags
		FROM transfers WHERE id = ?`

	var t models.Transfer
	var createdAt, updatedAt string
	var batchID, deadline, responsiblePerson, currentHandler, returnReason, correctionReason sql.NullString
	var previousResult, budgetResult, salaryRemark, confirmationRemark, source, sourceBatchNo, ledgerBatchNo, exceptionTags sql.NullString

	err := db.QueryRow(query, id).Scan(&t.ID, &batchID, &t.EmployeeID, &t.EmployeeName, &t.Department,
		&t.TransferType, &t.OldPosition, &t.NewPosition, &t.OldSalary, &t.NewSalary,
		&t.EffectiveDate, &deadline, &t.Status, &t.Priority, &responsiblePerson, &currentHandler,
		&returnReason, &correctionReason, &previousResult, &budgetResult, &salaryRemark,
		&confirmationRemark, &t.Version, &createdAt, &updatedAt, &source, &sourceBatchNo,
		&ledgerBatchNo, &t.IsOverdue, &t.IsMissingMaterials, &exceptionTags)
	if err == sql.ErrNoRows {
		return errorResponse(c, http.StatusNotFound, "异动申请不存在")
	}
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "查询详情失败: "+err.Error())
	}

	t.BatchID = batchID.String
	t.Deadline = deadline.String
	t.ResponsiblePerson = responsiblePerson.String
	t.CurrentHandler = currentHandler.String
	t.ReturnReason = returnReason.String
	t.CorrectionReason = correctionReason.String
	t.PreviousHandlerResult = previousResult.String
	t.BudgetCheckResult = budgetResult.String
	t.SalaryAdjustmentRemark = salaryRemark.String
	t.ConfirmationRemark = confirmationRemark.String
	t.Source = source.String
	t.SourceBatchNo = sourceBatchNo.String
	t.LedgerBatchNo = ledgerBatchNo.String
	t.ExceptionTags = exceptionTags.String
	t.CreatedAt, _ = time.Parse(time.RFC3339, createdAt)
	t.UpdatedAt, _ = time.Parse(time.RFC3339, updatedAt)

	t.Attachments = getAttachments(db, t.ID)
	t.ProcessingRecords = getProcessingRecords(db, t.ID)
	t.AuditNotes = getAuditNotes(db, t.ID)
	t.ExceptionReasons = getExceptionReasons(db, t.ID)

	c.Response().Header().Set("X-Version", strconv.Itoa(t.Version))
	return successResponse(c, t)
}

func CreateTransfer(c echo.Context) error {
	db := database.GetDB()
	role := getCurrentRole(c)
	userID := getCurrentUserID(c)
	userName := getCurrentUserName(c)

	var t models.Transfer
	if err := c.Bind(&t); err != nil {
		return errorResponse(c, http.StatusBadRequest, "请求参数错误: "+err.Error())
	}

	if t.EmployeeID == "" || t.EmployeeName == "" || t.Department == "" ||
		t.TransferType == "" || t.EffectiveDate == "" {
		return errorResponse(c, http.StatusBadRequest, "员工ID、姓名、部门、异动类型、生效日期为必填项")
	}

	now := time.Now()
	t.ID = newUUID()
	t.Status = models.StatusPending
	t.Version = 1
	t.CreatedAt = now
	t.UpdatedAt = now
	t.CurrentHandler = models.RolePersonnel
	t.ResponsiblePerson = userName

	if t.Priority == "" {
		t.Priority = models.PriorityNormal
	}

	if t.IsMissingMaterials {
		t.ExceptionTags = "缺材料"
	}

	if t.Deadline != "" {
		deadlineTime, _ := time.Parse("2006-01-02", t.Deadline)
		if now.After(deadlineTime) {
			t.IsOverdue = true
			if t.ExceptionTags != "" {
				t.ExceptionTags += ",已逾期"
			} else {
				t.ExceptionTags = "已逾期"
			}
		}
	}

	tx, err := db.Begin()
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "开启事务失败: "+err.Error())
	}
	defer tx.Rollback()

	insertSQL := `INSERT INTO transfers (
		id, batch_id, employee_id, employee_name, department, transfer_type,
		old_position, new_position, old_salary, new_salary, effective_date, deadline,
		status, priority, responsible_person, current_handler, version,
		created_at, updated_at, source, source_batch_no, ledger_batch_no,
		is_overdue, is_missing_materials, exception_tags
	) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`

	_, err = tx.Exec(insertSQL, t.ID, t.BatchID, t.EmployeeID, t.EmployeeName, t.Department,
		t.TransferType, t.OldPosition, t.NewPosition, t.OldSalary, t.NewSalary,
		t.EffectiveDate, t.Deadline, t.Status, t.Priority, t.ResponsiblePerson,
		t.CurrentHandler, t.Version, t.CreatedAt.Format(time.RFC3339),
		t.UpdatedAt.Format(time.RFC3339), t.Source, t.SourceBatchNo, t.LedgerBatchNo,
		t.IsOverdue, t.IsMissingMaterials, t.ExceptionTags)
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "创建异动申请失败: "+err.Error())
	}

	recordSQL := `INSERT INTO processing_records (
		id, transfer_id, action, from_status, to_status, handler_id, handler_name,
		handler_role, result, remark, created_at, version
	) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`

	_, err = tx.Exec(recordSQL, newUUID(), t.ID, "create", "", t.Status,
		userID, userName, role, "创建成功", "异动申请已创建",
		now.Format(time.RFC3339), t.Version)
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "创建处理记录失败: "+err.Error())
	}

	if err := tx.Commit(); err != nil {
		return errorResponse(c, http.StatusInternalServerError, "提交事务失败: "+err.Error())
	}

	return successResponse(c, t)
}

func UpdateTransfer(c echo.Context) error {
	db := database.GetDB()
	id := c.Param("id")
	role := getCurrentRole(c)
	userID := getCurrentUserID(c)
	userName := getCurrentUserName(c)

	var req models.Transfer
	if err := c.Bind(&req); err != nil {
		return errorResponse(c, http.StatusBadRequest, "请求参数错误: "+err.Error())
	}

	reqVersion, _ := strconv.Atoi(c.Request().Header.Get("X-Version"))
	if reqVersion == 0 {
		reqVersion = req.Version
	}

	var currentVersion int
	var currentStatus string
	err := db.QueryRow("SELECT version, status FROM transfers WHERE id = ?", id).Scan(&currentVersion, &currentStatus)
	if err == sql.ErrNoRows {
		return errorResponse(c, http.StatusNotFound, "异动申请不存在")
	}
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "查询版本失败: "+err.Error())
	}

	if reqVersion != currentVersion {
		return errorResponse(c, http.StatusConflict, "版本冲突，请刷新页面后重试")
	}

	if currentStatus == models.StatusSynced {
		return errorResponse(c, http.StatusBadRequest, "已同步的申请无法修改")
	}

	now := time.Now()
	newVersion := currentVersion + 1

	updateSQL := `UPDATE transfers SET
		employee_name = ?, department = ?, transfer_type = ?, old_position = ?,
		new_position = ?, old_salary = ?, new_salary = ?, effective_date = ?,
		deadline = ?, priority = ?, is_missing_materials = ?, exception_tags = ?,
		updated_at = ?, version = ?
		WHERE id = ? AND version = ?`

	exceptionTags := req.ExceptionTags
	if req.IsMissingMaterials {
		if !strings.Contains(exceptionTags, "缺材料") {
			if exceptionTags != "" {
				exceptionTags += ",缺材料"
			} else {
				exceptionTags = "缺材料"
			}
		}
	} else {
		exceptionTags = strings.Replace(exceptionTags, "缺材料", "", -1)
		exceptionTags = strings.Replace(exceptionTags, ",,", ",", -1)
		exceptionTags = strings.Trim(exceptionTags, ",")
	}

	result, err := db.Exec(updateSQL, req.EmployeeName, req.Department, req.TransferType,
		req.OldPosition, req.NewPosition, req.OldSalary, req.NewSalary, req.EffectiveDate,
		req.Deadline, req.Priority, req.IsMissingMaterials, exceptionTags,
		now.Format(time.RFC3339), newVersion, id, currentVersion)
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "更新异动申请失败: "+err.Error())
	}

	rowsAffected, _ := result.RowsAffected()
	if rowsAffected == 0 {
		return errorResponse(c, http.StatusConflict, "版本冲突，请刷新页面后重试")
	}

	recordSQL := `INSERT INTO processing_records (
		id, transfer_id, action, from_status, to_status, handler_id, handler_name,
		handler_role, result, remark, created_at, version
	) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`

	_, err = db.Exec(recordSQL, newUUID(), id, "update", currentStatus, currentStatus,
		userID, userName, role, "更新成功", "异动申请信息已更新",
		now.Format(time.RFC3339), newVersion)
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "创建处理记录失败: "+err.Error())
	}

	req.ID = id
	req.Version = newVersion
	req.Status = currentStatus
	req.UpdatedAt = now
	req.ExceptionTags = exceptionTags

	return successResponse(c, req)
}

func ProcessTransfer(c echo.Context) error {
	db := database.GetDB()
	id := c.Param("id")
	role := getCurrentRole(c)
	userID := getCurrentUserID(c)
	userName := getCurrentUserName(c)

	var req models.ProcessRequest
	if err := c.Bind(&req); err != nil {
		return errorResponse(c, http.StatusBadRequest, "请求参数错误: "+err.Error())
	}
	req.TransferID = id

	var currentVersion int
	var currentStatus string
	var currentHandler string
	var hasAttachments bool
	var budgetCheckDone string

	err := db.QueryRow(`SELECT t.version, t.status, t.current_handler, t.budget_check_result,
		CASE WHEN EXISTS (SELECT 1 FROM attachments a WHERE a.transfer_id = t.id) THEN 1 ELSE 0 END
		FROM transfers t WHERE t.id = ?`, id).Scan(&currentVersion, &currentStatus, &currentHandler, &budgetCheckDone, &hasAttachments)
	if err == sql.ErrNoRows {
		return errorResponse(c, http.StatusNotFound, "异动申请不存在")
	}
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "查询数据失败: "+err.Error())
	}

	if req.Version != 0 && req.Version != currentVersion {
		return errorResponse(c, http.StatusConflict, "版本冲突，请刷新页面后重试")
	}

	if !canProcess(role, currentStatus) {
		return errorResponse(c, http.StatusForbidden,
			"当前角色["+getRoleHandler(role)+"]无权处理状态为["+getStatusDisplayName(currentStatus)+"]的申请")
	}

	if currentHandler != "" && currentHandler != role {
		return errorResponse(c, http.StatusForbidden,
			"当前处理人为["+getRoleHandler(currentHandler)+"]，您["+getRoleHandler(role)+"]无权办理此申请")
	}

	if isBudgetCheckStep(role, currentStatus) {
		if !hasAttachments {
			return errorResponse(c, http.StatusBadRequest, "缺少必填证据：薪酬调整审批单、预算校验表")
		}
		if req.BudgetCheckResult == "" {
			return errorResponse(c, http.StatusBadRequest, "预算校验结果为必填项")
		}
		if req.SalaryAdjustmentRemark == "" {
			return errorResponse(c, http.StatusBadRequest, "薪酬调整说明为必填项")
		}
	}

	if isFinalSyncStep(role, currentStatus) {
		if budgetCheckDone == "" {
			return errorResponse(c, http.StatusBadRequest, "薪酬主管尚未完成预算校验，无法最终同步")
		}
	}

	if currentStatus == models.StatusReturned && role == models.RolePersonnel {
		if req.CorrectionReason == "" {
			return errorResponse(c, http.StatusBadRequest, "退回重新提交时必须填写补正原因")
		}
		if req.PreviousHandlerResult == "" {
			return errorResponse(c, http.StatusBadRequest, "退回重新提交时必须附上上一处理人的结果")
		}
	}

	nextStatus := getNextStatus(role, currentStatus)
	nextHandler := getNextHandler(role, currentStatus)
	now := time.Now()
	newVersion := currentVersion + 1

	tx, err := db.Begin()
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "开启事务失败: "+err.Error())
	}
	defer tx.Rollback()

	updateSQL := `UPDATE transfers SET
		status = ?, current_handler = ?, previous_handler_result = ?,
		budget_check_result = ?, salary_adjustment_remark = ?, confirmation_remark = ?,
		correction_reason = ?, updated_at = ?, version = ?, return_reason = ''
		WHERE id = ? AND version = ?`

	_, err = tx.Exec(updateSQL, nextStatus, nextHandler, req.PreviousHandlerResult,
		req.BudgetCheckResult, req.SalaryAdjustmentRemark, req.ConfirmationRemark,
		req.CorrectionReason, now.Format(time.RFC3339), newVersion, id, currentVersion)
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "更新状态失败: "+err.Error())
	}

	action := "process"
	if isBudgetCheckStep(role, currentStatus) {
		action = "budget_check"
	} else if nextStatus == models.StatusSynced {
		action = "sync"
	} else if currentStatus == models.StatusReturned {
		action = "resubmit"
	}

	recordSQL := `INSERT INTO processing_records (
		id, transfer_id, action, from_status, to_status, handler_id, handler_name,
		handler_role, result, remark, created_at, version
	) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`

	resultRemark := req.Result
	if resultRemark == "" {
		if isBudgetCheckStep(role, currentStatus) {
			resultRemark = "预算校验通过"
		} else if nextStatus == models.StatusSynced {
			resultRemark = "最终确认同步"
		} else {
			resultRemark = "处理通过"
		}
	}
	remark := req.Remark
	if req.BudgetCheckResult != "" {
		if remark != "" {
			remark += " | 预算校验: " + req.BudgetCheckResult
		} else {
			remark = "预算校验: " + req.BudgetCheckResult
		}
	}
	if req.SalaryAdjustmentRemark != "" {
		if remark != "" {
			remark += " | 薪酬调整: " + req.SalaryAdjustmentRemark
		} else {
			remark = "薪酬调整: " + req.SalaryAdjustmentRemark
		}
	}

	_, err = tx.Exec(recordSQL, newUUID(), id, action, currentStatus, nextStatus,
		userID, userName, role, resultRemark, remark,
		now.Format(time.RFC3339), newVersion)
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "创建处理记录失败: "+err.Error())
	}

	if nextStatus == models.StatusApproved && role == models.RolePersonnel {
		auditSQL := `INSERT INTO audit_notes (id, transfer_id, note_type, content, created_by, created_at)
			VALUES (?, ?, ?, ?, ?, ?)`
		noteContent := "人事专员审核通过，已提交薪酬主管进行预算校验和薪酬调整确认"
		_, err = tx.Exec(auditSQL, newUUID(), id, "审核备注", noteContent, userName, now.Format(time.RFC3339))
		if err != nil {
			return errorResponse(c, http.StatusInternalServerError, "创建审计备注失败: "+err.Error())
		}
	}

	if isBudgetCheckStep(role, currentStatus) {
		auditSQL := `INSERT INTO audit_notes (id, transfer_id, note_type, content, created_by, created_at)
			VALUES (?, ?, ?, ?, ?, ?)`
		noteContent := "薪酬主管预算校验通过：" + req.BudgetCheckResult + "；薪酬调整：" + req.SalaryAdjustmentRemark + "，已提交HRBP负责人最终确认同步"
		_, err = tx.Exec(auditSQL, newUUID(), id, "预算校验备注", noteContent, userName, now.Format(time.RFC3339))
		if err != nil {
			return errorResponse(c, http.StatusInternalServerError, "创建审计备注失败: "+err.Error())
		}
	}

	if nextStatus == models.StatusSynced {
		auditSQL := `INSERT INTO audit_notes (id, transfer_id, note_type, content, created_by, created_at)
			VALUES (?, ?, ?, ?, ?, ?)`
		roleName := getRoleHandler(role)
		noteContent := roleName + "最终确认通过，异动已同步生效"
		_, err = tx.Exec(auditSQL, newUUID(), id, "同步备注", noteContent, userName, now.Format(time.RFC3339))
		if err != nil {
			return errorResponse(c, http.StatusInternalServerError, "创建审计备注失败: "+err.Error())
		}
	}

	if currentStatus == models.StatusReturned && nextStatus == models.StatusPending {
		auditSQL := `INSERT INTO audit_notes (id, transfer_id, note_type, content, created_by, created_at)
			VALUES (?, ?, ?, ?, ?, ?)`
		noteContent := "人事专员补正后重新提交：" + req.CorrectionReason
		_, err = tx.Exec(auditSQL, newUUID(), id, "补正备注", noteContent, userName, now.Format(time.RFC3339))
		if err != nil {
			return errorResponse(c, http.StatusInternalServerError, "创建审计备注失败: "+err.Error())
		}
	}

	if err := tx.Commit(); err != nil {
		return errorResponse(c, http.StatusInternalServerError, "提交事务失败: "+err.Error())
	}

	return successResponse(c, map[string]interface{}{
		"id":             id,
		"status":         nextStatus,
		"statusText":     getStatusDisplayName(nextStatus),
		"version":        newVersion,
		"nextHandler":    nextHandler,
		"nextHandlerName": getRoleHandler(nextHandler),
	})
}

func ReturnTransfer(c echo.Context) error {
	db := database.GetDB()
	id := c.Param("id")
	role := getCurrentRole(c)
	userID := getCurrentUserID(c)
	userName := getCurrentUserName(c)

	var req models.ReturnRequest
	if err := c.Bind(&req); err != nil {
		return errorResponse(c, http.StatusBadRequest, "请求参数错误: "+err.Error())
	}
	req.TransferID = id

	if req.ReturnReason == "" {
		return errorResponse(c, http.StatusBadRequest, "退回原因为必填项")
	}
	if req.CorrectionReason == "" {
		return errorResponse(c, http.StatusBadRequest, "补正要求为必填项")
	}

	var currentVersion int
	var currentStatus string

	err := db.QueryRow("SELECT version, status FROM transfers WHERE id = ?", id).Scan(&currentVersion, &currentStatus)
	if err == sql.ErrNoRows {
		return errorResponse(c, http.StatusNotFound, "异动申请不存在")
	}
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "查询数据失败: "+err.Error())
	}

	if req.Version != 0 && req.Version != currentVersion {
		return errorResponse(c, http.StatusConflict, "版本冲突，请刷新页面后重试")
	}

	var canReturn bool
	var returnToStatus string
	switch role {
	case models.RoleCompensation, models.RoleHRBP:
		canReturn = currentStatus == models.StatusApproved
		returnToStatus = models.StatusReturned
	case models.RolePersonnel:
		canReturn = currentStatus == models.StatusPending
		returnToStatus = models.StatusReturned
	}

	if !canReturn {
		return errorResponse(c, http.StatusForbidden,
			"当前角色无权退回状态为["+getStatusDisplayName(currentStatus)+"]的申请")
	}

	now := time.Now()
	newVersion := currentVersion + 1

	tx, err := db.Begin()
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "开启事务失败: "+err.Error())
	}
	defer tx.Rollback()

	updateSQL := `UPDATE transfers SET
		status = ?, return_reason = ?, correction_reason = ?,
		current_handler = ?, updated_at = ?, version = ?
		WHERE id = ? AND version = ?`

	_, err = tx.Exec(updateSQL, returnToStatus, req.ReturnReason, req.CorrectionReason,
		models.RolePersonnel, now.Format(time.RFC3339), newVersion, id, currentVersion)
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "更新状态失败: "+err.Error())
	}

	recordSQL := `INSERT INTO processing_records (
		id, transfer_id, action, from_status, to_status, handler_id, handler_name,
		handler_role, result, remark, created_at, version
	) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`

	remark := "退回原因: " + req.ReturnReason + " | 补正要求: " + req.CorrectionReason
	_, err = tx.Exec(recordSQL, newUUID(), id, "return", currentStatus, returnToStatus,
		userID, userName, role, "已退回", remark,
		now.Format(time.RFC3339), newVersion)
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "创建处理记录失败: "+err.Error())
	}

	exceptionSQL := `INSERT INTO exception_reasons (
		id, transfer_id, exception_type, reason, detected_by, detected_at, resolved
	) VALUES (?, ?, ?, ?, ?, ?, ?)`
	_, err = tx.Exec(exceptionSQL, newUUID(), id, "退回补正", req.ReturnReason,
		userName, now.Format(time.RFC3339), 0)
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "创建异常记录失败: "+err.Error())
	}

	auditNoteSQL := `INSERT INTO audit_notes (id, transfer_id, note_type, content, created_by, created_at)
		VALUES (?, ?, ?, ?, ?, ?)`
	auditContent := "退回原因: " + req.ReturnReason + " | 补正要求: " + req.CorrectionReason
	_, err = tx.Exec(auditNoteSQL, newUUID(), id, "退回备注", auditContent, userName, now.Format(time.RFC3339))
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "创建审计备注失败: "+err.Error())
	}

	if err := tx.Commit(); err != nil {
		return errorResponse(c, http.StatusInternalServerError, "提交事务失败: "+err.Error())
	}

	return successResponse(c, map[string]interface{}{
		"id":            id,
		"status":        returnToStatus,
		"statusText":    getStatusDisplayName(returnToStatus),
		"version":       newVersion,
		"returnReason":  req.ReturnReason,
		"correctionReason": req.CorrectionReason,
	})
}

func GetTransferAudit(c echo.Context) error {
	db := database.GetDB()
	id := c.Param("id")

	records := getProcessingRecords(db, id)
	notes := getAuditNotes(db, id)
	exceptions := getExceptionReasons(db, id)

	return successResponse(c, map[string]interface{}{
		"processingRecords": records,
		"auditNotes":        notes,
		"exceptionReasons":  exceptions,
	})
}

func AddAuditNote(c echo.Context) error {
	db := database.GetDB()
	id := c.Param("id")
	userName := getCurrentUserName(c)

	var req struct {
		NoteType string `json:"noteType"`
		Content  string `json:"content"`
	}
	if err := c.Bind(&req); err != nil {
		return errorResponse(c, http.StatusBadRequest, "请求参数错误: "+err.Error())
	}
	if req.Content == "" {
		return errorResponse(c, http.StatusBadRequest, "备注内容不能为空")
	}

	var exists string
	err := db.QueryRow("SELECT id FROM transfers WHERE id = ?", id).Scan(&exists)
	if err == sql.ErrNoRows {
		return errorResponse(c, http.StatusNotFound, "异动申请不存在")
	}

	now := time.Now()
	noteType := req.NoteType
	if noteType == "" {
		noteType = "审计备注"
	}

	_, err = db.Exec(`INSERT INTO audit_notes (id, transfer_id, note_type, content, created_by, created_at)
		VALUES (?, ?, ?, ?, ?, ?)`, newUUID(), id, noteType, req.Content, userName, now.Format(time.RFC3339))
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "创建审计备注失败: "+err.Error())
	}

	return successResponse(c, map[string]interface{}{
		"transferId": id,
		"noteType":   noteType,
		"content":    req.Content,
		"createdBy":  userName,
		"createdAt":  now,
	})
}

func AddAttachment(c echo.Context) error {
	db := database.GetDB()
	id := c.Param("id")
	userName := getCurrentUserName(c)

	var req struct {
		FileName     string `json:"fileName"`
		EvidenceType string `json:"evidenceType"`
		FileType     string `json:"fileType"`
		FileSize     int64  `json:"fileSize"`
	}
	if err := c.Bind(&req); err != nil {
		return errorResponse(c, http.StatusBadRequest, "请求参数错误: "+err.Error())
	}
	if req.FileName == "" {
		return errorResponse(c, http.StatusBadRequest, "文件名不能为空")
	}

	var exists string
	err := db.QueryRow("SELECT id FROM transfers WHERE id = ?", id).Scan(&exists)
	if err == sql.ErrNoRows {
		return errorResponse(c, http.StatusNotFound, "异动申请不存在")
	}

	now := time.Now()
	attID := newUUID()

	_, err = db.Exec(`INSERT INTO attachments (id, transfer_id, file_name, file_type, file_size, uploaded_by, uploaded_at, evidence_type)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, attID, id, req.FileName, req.FileType, req.FileSize, userName, now.Format(time.RFC3339), req.EvidenceType)
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "创建附件记录失败: "+err.Error())
	}

	return successResponse(c, map[string]interface{}{
		"id":           attID,
		"transferId":   id,
		"fileName":     req.FileName,
		"evidenceType": req.EvidenceType,
		"uploadedBy":   userName,
		"uploadedAt":   now,
	})
}

func GetStatistics(c echo.Context) error {
	db := database.GetDB()
	role := getCurrentRole(c)

	var stats models.Statistics

	now := time.Now()
	today := now.Format("2006-01-02")

	err := db.QueryRow("SELECT COUNT(*) FROM transfers WHERE status = ?", models.StatusPending).Scan(&stats.PendingCount)
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "统计失败: "+err.Error())
	}

	db.QueryRow("SELECT COUNT(*) FROM transfers WHERE status = ?", models.StatusApproved).Scan(&stats.ApprovedCount)
	db.QueryRow("SELECT COUNT(*) FROM transfers WHERE status = ?", models.StatusSynced).Scan(&stats.SyncedCount)
	db.QueryRow("SELECT COUNT(*) FROM transfers WHERE status = ?", models.StatusReturned).Scan(&stats.ReturnedCount)
	db.QueryRow("SELECT COUNT(*) FROM transfers WHERE is_overdue = 1 AND status != ?", models.StatusSynced).Scan(&stats.OverdueCount)
	db.QueryRow("SELECT COUNT(*) FROM transfers WHERE is_missing_materials = 1 AND status != ?", models.StatusSynced).Scan(&stats.MissingCount)
	db.QueryRow("SELECT COUNT(*) FROM transfers WHERE DATE(updated_at) = ?", today).Scan(&stats.TodayProcessed)
	db.QueryRow("SELECT COUNT(*) FROM transfers").Scan(&stats.TotalTransfers)

	return successResponse(c, stats)
}

func getAttachments(db *sql.DB, transferID string) []models.Attachment {
	query := `SELECT id, transfer_id, file_name, file_type, file_size, file_path,
		uploaded_by, uploaded_at, evidence_type FROM attachments WHERE transfer_id = ?
		ORDER BY uploaded_at DESC`

	rows, err := db.Query(query, transferID)
	if err != nil {
		return []models.Attachment{}
	}
	defer rows.Close()

	var attachments []models.Attachment
	for rows.Next() {
		var a models.Attachment
		var uploadedAt string
		var fileType, filePath, uploadedBy, evidenceType sql.NullString
		var fileSize sql.NullInt64

		err := rows.Scan(&a.ID, &a.TransferID, &a.FileName, &fileType, &fileSize,
			&filePath, &uploadedBy, &uploadedAt, &evidenceType)
		if err != nil {
			continue
		}

		a.FileType = fileType.String
		a.FileSize = fileSize.Int64
		a.FilePath = filePath.String
		a.UploadedBy = uploadedBy.String
		a.EvidenceType = evidenceType.String
		a.UploadedAt, _ = time.Parse(time.RFC3339, uploadedAt)

		attachments = append(attachments, a)
	}

	return attachments
}

func getProcessingRecords(db *sql.DB, transferID string) []models.ProcessingRecord {
	query := `SELECT id, transfer_id, action, from_status, to_status, handler_id,
		handler_name, handler_role, result, remark, created_at, version
		FROM processing_records WHERE transfer_id = ? ORDER BY created_at DESC`

	rows, err := db.Query(query, transferID)
	if err != nil {
		return []models.ProcessingRecord{}
	}
	defer rows.Close()

	var records []models.ProcessingRecord
	for rows.Next() {
		var r models.ProcessingRecord
		var createdAt string
		var fromStatus, toStatus, result, remark sql.NullString
		var version sql.NullInt64

		err := rows.Scan(&r.ID, &r.TransferID, &r.Action, &fromStatus, &toStatus,
			&r.HandlerID, &r.HandlerName, &r.HandlerRole, &result, &remark, &createdAt, &version)
		if err != nil {
			continue
		}

		r.FromStatus = fromStatus.String
		r.ToStatus = toStatus.String
		r.Result = result.String
		r.Remark = remark.String
		r.Version = int(version.Int64)
		r.CreatedAt, _ = time.Parse(time.RFC3339, createdAt)

		records = append(records, r)
	}

	return records
}

func getAuditNotes(db *sql.DB, transferID string) []models.AuditNote {
	query := `SELECT id, transfer_id, note_type, content, created_by, created_at
		FROM audit_notes WHERE transfer_id = ? ORDER BY created_at DESC`

	rows, err := db.Query(query, transferID)
	if err != nil {
		return []models.AuditNote{}
	}
	defer rows.Close()

	var notes []models.AuditNote
	for rows.Next() {
		var n models.AuditNote
		var createdAt string
		var createdBy sql.NullString
		var noteType sql.NullString

		err := rows.Scan(&n.ID, &n.TransferID, &noteType, &n.Content, &createdBy, &createdAt)
		if noteType.Valid {
			n.NoteType = noteType.String
		}
		if err != nil {
			continue
		}

		n.CreatedBy = createdBy.String
		n.CreatedAt, _ = time.Parse(time.RFC3339, createdAt)

		notes = append(notes, n)
	}

	return notes
}

func getExceptionReasons(db *sql.DB, transferID string) []models.ExceptionReason {
	query := `SELECT id, transfer_id, exception_type, reason, detected_by,
		detected_at, resolved, resolved_at
		FROM exception_reasons WHERE transfer_id = ? ORDER BY detected_at DESC`

	rows, err := db.Query(query, transferID)
	if err != nil {
		return []models.ExceptionReason{}
	}
	defer rows.Close()

	var reasons []models.ExceptionReason
	for rows.Next() {
		var e models.ExceptionReason
		var detectedAt, resolvedAt string
		var detectedBy sql.NullString

		err := rows.Scan(&e.ID, &e.TransferID, &e.ExceptionType, &e.Reason,
			&detectedBy, &detectedAt, &e.Resolved, &resolvedAt)
		if err != nil {
			continue
		}

		e.DetectedBy = detectedBy.String
		e.DetectedAt, _ = time.Parse(time.RFC3339, detectedAt)
		e.ResolvedAt, _ = time.Parse(time.RFC3339, resolvedAt)

		reasons = append(reasons, e)
	}

	return reasons
}
