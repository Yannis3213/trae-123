package handlers

import (
	"database/sql"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"backend/database"
	"backend/models"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

const (
	RoleWindowClerk    = "window_clerk"
	RoleApprovalOfficer   = "approval_officer"
	RoleHallManager      = "hall_manager"

	StatusPendingSign     = "pending_sign"
	StatusSigned         = "signed"
	StatusConfirmed      = "confirmed"
	StatusExceptionReturn = "exception_return"

	ErrCodeMissingMaterial = "缺材料"
	ErrCodeOverdue      = "逾期"
	ErrCodeReturned      = "退回"
	ErrCodeConcurrency   = "并发冲突"
	ErrCodePermission    = "无权限"
	ErrCodeInvalidStatus = "状态不允许"
)

var roleTransitionMap = map[string][]string{
	RoleWindowClerk:    {StatusExceptionReturn + "->" + StatusPendingSign},
	RoleApprovalOfficer: {StatusPendingSign + "->" + StatusSigned, StatusPendingSign + "->" + StatusExceptionReturn},
	RoleHallManager:    {StatusSigned + "->" + StatusConfirmed},
}

func getCurrentUser(c *gin.Context) (userID string, username string, role string) {
	uid, _ := c.Get("userID")
	uname, _ := c.Get("username")
	r, _ := c.Get("role")
	userID, _ = uid.(string)
	username, _ = uname.(string)
	role, _ = r.(string)
	return userID, username, role
}

func canTransition(role, fromStatus, toStatus string) bool {
	allowed, ok := roleTransitionMap[role]
	if !ok {
		return false
	}
	transition := fromStatus + "->" + toStatus
	for _, t := range allowed {
		if t == transition {
			return true
		}
	}
	return false
}

func isOverdue(deadline time.Time) bool {
	return deadline.Before(time.Now())
}

func CreateForm(c *gin.Context) {
	_, username, role := getCurrentUser(c)

	if role != RoleWindowClerk {
		c.JSON(http.StatusForbidden, gin.H{"error": ErrCodePermission + ": 仅窗口受理员可创建预约办理单"})
		return
	}

	var req models.CreateFormRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
		return
	}

	if req.ResponsiblePerson == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": ErrCodeMissingMaterial + ": 责任人为必填项"})
		return
	}

	id := uuid.New().String()
	now := time.Now()

	deadline, err := time.Parse(time.RFC3339, req.Deadline)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "截止时间格式错误，请使用 RFC3339 格式"})
		return
	}

	currentHandler := req.CurrentHandler
	if currentHandler == "" {
		currentHandler = "审批科员办理池"
	}

	currentHandlerRole := req.CurrentHandlerRole
	if currentHandlerRole == "" {
		currentHandlerRole = RoleApprovalOfficer
	}

	exceptionTags := req.ExceptionTags
	if exceptionTags == "" {
		exceptionTags = "[]"
	}
	attachments := req.Attachments
	if attachments == "" {
		attachments = "[]"
	}

	processingResult := req.ProcessingResult
	if processingResult == "" {
		processingResult = "待签收"
	}

	tx, err := database.DB.Begin()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "事务启动失败"})
		return
	}
	defer tx.Rollback()

	_, err = tx.Exec(`
		INSERT INTO appointment_forms (
			id, ticket_number, status, priority, responsible_person,
			current_handler, current_handler_role, window_number,
			deadline, exception_tags, attachments, processing_result,
			return_reason, audit_remarks, missing_evidence_reason,
			version, created_by, created_at, updated_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id, req.TicketNumber, StatusPendingSign, req.Priority, req.ResponsiblePerson,
		currentHandler, currentHandlerRole, req.WindowNumber,
		deadline, exceptionTags, attachments, processingResult,
		req.ReturnReason, req.AuditRemarks, req.MissingEvidenceReason,
		1, username, now, now,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建失败: " + err.Error()})
		return
	}

	_, err = tx.Exec(`
		INSERT INTO audit_trails (id, form_id, action, from_status, to_status, operator, operator_role, remarks, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		uuid.New().String(), id, "创建", "", StatusPendingSign,
		username, role, req.AuditRemarks, now,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "审计轨迹写入失败: " + err.Error()})
		return
	}

	if err := tx.Commit(); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "事务提交失败"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"id":      id,
		"message": "创建成功",
	})
}

func ListForms(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}
	offset := (page - 1) * pageSize

	var conditions []string
	var args []interface{}

	if status := c.Query("status"); status != "" {
		conditions = append(conditions, "f.status = ?")
		args = append(args, status)
	}
	if priority := c.Query("priority"); priority != "" {
		conditions = append(conditions, "f.priority = ?")
		args = append(args, priority)
	}
	if responsiblePerson := c.Query("responsible_person"); responsiblePerson != "" {
		conditions = append(conditions, "f.responsible_person LIKE ?")
		args = append(args, "%"+responsiblePerson+"%")
	}
	if currentHandler := c.Query("current_handler"); currentHandler != "" {
		conditions = append(conditions, "f.current_handler LIKE ?")
		args = append(args, "%"+currentHandler+"%")
	}
	if exceptionTags := c.Query("exception_tags"); exceptionTags != "" {
		conditions = append(conditions, "f.exception_tags LIKE ?")
		args = append(args, "%"+exceptionTags+"%")
	}
	if keyword := c.Query("keyword"); keyword != "" {
		conditions = append(conditions, "(f.ticket_number LIKE ? OR f.responsible_person LIKE ? OR f.current_handler LIKE ?)")
		args = append(args, "%"+keyword+"%", "%"+keyword+"%", "%"+keyword+"%")
	}
	if expiryStatus := c.Query("expiry_status"); expiryStatus != "" {
		now := time.Now()
		switch expiryStatus {
		case "normal":
			conditions = append(conditions, "f.deadline > ?")
			args = append(args, now.Add(24*time.Hour).Format(time.RFC3339))
		case "approaching":
			conditions = append(conditions, "f.deadline <= ? AND f.deadline > ?")
			args = append(args, now.Add(24*time.Hour).Format(time.RFC3339), now.Format(time.RFC3339))
		case "overdue":
			conditions = append(conditions, "f.deadline <= ?")
			args = append(args, now.Format(time.RFC3339))
		}
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	var total int
	countQuery := fmt.Sprintf("SELECT COUNT(*) FROM appointment_forms f %s", whereClause)
	err := database.DB.QueryRow(countQuery, args...).Scan(&total)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}

	query := fmt.Sprintf(`
		SELECT f.id, f.ticket_number, f.status, f.priority, f.responsible_person,
			f.current_handler, f.current_handler_role, f.window_number,
			f.deadline, f.exception_tags, f.attachments, f.processing_result,
			f.return_reason, f.audit_remarks, f.missing_evidence_reason,
			f.version, f.created_by, f.created_at, f.updated_at
		FROM appointment_forms f %s
		ORDER BY f.created_at DESC
		LIMIT ? OFFSET ?`, whereClause)
	queryArgs := append(args, pageSize, offset)

	rows, err := database.DB.Query(query, queryArgs...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}
	defer rows.Close()

	var forms []models.AppointmentForm
	for rows.Next() {
		var f models.AppointmentForm
		err := rows.Scan(
			&f.ID, &f.TicketNumber, &f.Status, &f.Priority, &f.ResponsiblePerson,
			&f.CurrentHandler, &f.CurrentHandlerRole, &f.WindowNumber,
			&f.Deadline, &f.ExceptionTags, &f.Attachments, &f.ProcessingResult,
			&f.ReturnReason, &f.AuditRemarks, &f.MissingEvidenceReason,
			&f.Version, &f.CreatedBy, &f.CreatedAt, &f.UpdatedAt,
		)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "数据解析失败"})
			return
		}
		forms = append(forms, f)
	}

	if forms == nil {
		forms = []models.AppointmentForm{}
	}

	c.JSON(http.StatusOK, gin.H{
		"data":        forms,
		"total":       total,
		"page":        page,
		"page_size":   pageSize,
		"total_pages": (total + pageSize - 1) / pageSize,
	})
}

func GetForm(c *gin.Context) {
	id := c.Param("id")

	var f models.AppointmentForm
	err := database.DB.QueryRow(`
		SELECT id, ticket_number, status, priority, responsible_person,
			current_handler, current_handler_role, window_number,
			deadline, exception_tags, attachments, processing_result,
			return_reason, audit_remarks, missing_evidence_reason,
			version, created_by, created_at, updated_at
		FROM appointment_forms WHERE id = ?`, id,
	).Scan(
		&f.ID, &f.TicketNumber, &f.Status, &f.Priority, &f.ResponsiblePerson,
		&f.CurrentHandler, &f.CurrentHandlerRole, &f.WindowNumber,
		&f.Deadline, &f.ExceptionTags, &f.Attachments, &f.ProcessingResult,
		&f.ReturnReason, &f.AuditRemarks, &f.MissingEvidenceReason,
		&f.Version, &f.CreatedBy, &f.CreatedAt, &f.UpdatedAt,
	)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "预约办理单不存在"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}

	rows, err := database.DB.Query(`
		SELECT id, form_id, action, from_status, to_status, operator, operator_role, remarks, created_at
		FROM audit_trails WHERE form_id = ? ORDER BY created_at DESC`, id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询审计轨迹失败"})
		return
	}
	defer rows.Close()

	var trails []models.AuditTrail
	for rows.Next() {
		var t models.AuditTrail
		err := rows.Scan(&t.ID, &t.FormID, &t.Action, &t.FromStatus, &t.ToStatus, &t.Operator, &t.OperatorRole, &t.Remarks, &t.CreatedAt)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "审计轨迹解析失败"})
			return
		}
		trails = append(trails, t)
	}

	if trails == nil {
		trails = []models.AuditTrail{}
	}

	c.JSON(http.StatusOK, gin.H{
		"form":         f,
		"audit_trails": trails,
	})
}

func UpdateForm(c *gin.Context) {
	_, _, role := getCurrentUser(c)

	if role != RoleWindowClerk {
		c.JSON(http.StatusForbidden, gin.H{"error": ErrCodePermission + ": 仅窗口受理员可修改预约办理单"})
		return
	}

	id := c.Param("id")

	var req models.UpdateFormRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
		return
	}

	var currentVersion int
	err := database.DB.QueryRow("SELECT version FROM appointment_forms WHERE id = ?", id).Scan(&currentVersion)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "预约办理单不存在"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}

	if req.Version != currentVersion {
		c.JSON(http.StatusConflict, gin.H{"error": ErrCodeConcurrency + ": 数据已被其他人修改，请刷新后重试", "current_version": currentVersion})
		return
	}

	var updates []string
	var args []interface{}

	if req.TicketNumber != nil {
		updates = append(updates, "ticket_number = ?")
		args = append(args, *req.TicketNumber)
	}
	if req.Priority != nil {
		updates = append(updates, "priority = ?")
		args = append(args, *req.Priority)
	}
	if req.ResponsiblePerson != nil {
		updates = append(updates, "responsible_person = ?")
		args = append(args, *req.ResponsiblePerson)
	}
	if req.CurrentHandler != nil {
		updates = append(updates, "current_handler = ?")
		args = append(args, *req.CurrentHandler)
	}
	if req.CurrentHandlerRole != nil {
		updates = append(updates, "current_handler_role = ?")
		args = append(args, *req.CurrentHandlerRole)
	}
	if req.WindowNumber != nil {
		updates = append(updates, "window_number = ?")
		args = append(args, *req.WindowNumber)
	}
	if req.Deadline != nil {
		updates = append(updates, "deadline = ?")
		args = append(args, *req.Deadline)
	}
	if req.ExceptionTags != nil {
		updates = append(updates, "exception_tags = ?")
		args = append(args, *req.ExceptionTags)
	}
	if req.Attachments != nil {
		updates = append(updates, "attachments = ?")
		args = append(args, *req.Attachments)
	}
	if req.ProcessingResult != nil {
		updates = append(updates, "processing_result = ?")
		args = append(args, *req.ProcessingResult)
	}
	if req.ReturnReason != nil {
		updates = append(updates, "return_reason = ?")
		args = append(args, *req.ReturnReason)
	}
	if req.AuditRemarks != nil {
		updates = append(updates, "audit_remarks = ?")
		args = append(args, *req.AuditRemarks)
	}
	if req.MissingEvidenceReason != nil {
		updates = append(updates, "missing_evidence_reason = ?")
		args = append(args, *req.MissingEvidenceReason)
	}

	if len(updates) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "没有需要更新的字段"})
		return
	}

	updates = append(updates, "version = version + 1", "updated_at = ?")
	args = append(args, time.Now(), id)

	query := "UPDATE appointment_forms SET " + strings.Join(updates, ", ") + " WHERE id = ? AND version = ?"
	args = append(args, req.Version)

	result, err := database.DB.Exec(query, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新失败: " + err.Error()})
		return
	}

	rowsAffected, _ := result.RowsAffected()
	if rowsAffected == 0 {
		c.JSON(http.StatusConflict, gin.H{"error": ErrCodeConcurrency + ": 数据已被其他人修改，请刷新后重试"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "更新成功"})
}

func DeleteForm(c *gin.Context) {
	_, _, role := getCurrentUser(c)

	if role != RoleWindowClerk && role != RoleHallManager {
		c.JSON(http.StatusForbidden, gin.H{"error": ErrCodePermission + ": 仅窗口受理员或大厅负责人可删除预约办理单"})
		return
	}

	id := c.Param("id")

	result, err := database.DB.Exec("DELETE FROM appointment_forms WHERE id = ?", id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "删除失败"})
		return
	}

	rowsAffected, _ := result.RowsAffected()
	if rowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "预约办理单不存在"})
		return
	}

	database.DB.Exec("DELETE FROM audit_trails WHERE form_id = ?", id)

	c.JSON(http.StatusOK, gin.H{"message": "删除成功"})
}

func UpdateStatus(c *gin.Context) {
	_, username, role := getCurrentUser(c)

	id := c.Param("id")

	var req models.StatusTransitionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
		return
	}

	var f models.AppointmentForm
	err := database.DB.QueryRow(`
		SELECT id, status, version, deadline, current_handler, current_handler_role,
			responsible_person, created_by, processing_result, missing_evidence_reason,
			audit_remarks, exception_tags
		FROM appointment_forms WHERE id = ?`, id,
	).Scan(&f.ID, &f.Status, &f.Version, &f.Deadline, &f.CurrentHandler, &f.CurrentHandlerRole,
		&f.ResponsiblePerson, &f.CreatedBy, &f.ProcessingResult, &f.MissingEvidenceReason,
		&f.AuditRemarks, &f.ExceptionTags)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "预约办理单不存在"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}

	if req.Version != f.Version {
		c.JSON(http.StatusConflict, gin.H{"error": ErrCodeConcurrency + ": 数据已被其他人修改，请刷新后重试", "current_version": f.Version})
		return
	}

	if !canTransition(role, f.Status, req.ToStatus) {
		c.JSON(http.StatusForbidden, gin.H{"error": ErrCodePermission + ": 当前角色不允许此操作"})
		return
	}

	if f.Status == StatusPendingSign && req.ToStatus == StatusExceptionReturn {
		if req.ReturnReason == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": ErrCodeMissingMaterial + ": 退回时必须填写退回原因"})
			return
		}
	}

	if isOverdue(f.Deadline) && req.ToStatus == StatusSigned {
		c.JSON(http.StatusBadRequest, gin.H{"error": ErrCodeOverdue + ": 已逾期，无法签收"})
		return
	}

	validTransition := false
	var action string

	switch {
	case f.Status == StatusPendingSign && req.ToStatus == StatusSigned:
		validTransition = true
		action = "签收"
	case f.Status == StatusPendingSign && req.ToStatus == StatusExceptionReturn:
		validTransition = true
		action = "退回"
	case f.Status == StatusExceptionReturn && req.ToStatus == StatusPendingSign:
		validTransition = true
		action = "重新提交"
	case f.Status == StatusSigned && req.ToStatus == StatusConfirmed:
		validTransition = true
		action = "确认"
	}

	if !validTransition {
		c.JSON(http.StatusBadRequest, gin.H{"error": ErrCodeInvalidStatus + fmt.Sprintf(": 不允许从 %s 转换到 %s", f.Status, req.ToStatus)})
		return
	}

	nextHandler := f.CurrentHandler
	nextHandlerRole := f.CurrentHandlerRole
	processingResult := f.ProcessingResult
	nextAuditRemarks := f.AuditRemarks
	nextMissingEvidence := f.MissingEvidenceReason
	nextExceptionTags := f.ExceptionTags
	nextReturnReason := f.ReturnReason
	var trailRemarks string

	switch req.ToStatus {
	case StatusSigned:
		nextHandler = username
		nextHandlerRole = role
		processingResult = "已签收，待确认"
		if req.AuditRemarks != "" {
			nextAuditRemarks = req.AuditRemarks
		}
		trailRemarks = req.AuditRemarks
	case StatusExceptionReturn:
		nextHandler = f.CreatedBy
		nextHandlerRole = RoleWindowClerk
		processingResult = "已退回: " + req.ReturnReason
		nextReturnReason = req.ReturnReason
		if nextExceptionTags == "" || nextExceptionTags == "[]" {
			nextExceptionTags = `["缺材料"]`
		}
		if req.AuditRemarks != "" {
			nextAuditRemarks = req.AuditRemarks
		}
		trailRemarks = req.ReturnReason
	case StatusPendingSign:
		nextHandler = "审批科员办理池"
		nextHandlerRole = RoleApprovalOfficer
		processingResult = "已重新提交，待审批科员签收"
		if req.MissingEvidenceReason != "" {
			nextMissingEvidence = req.MissingEvidenceReason
		}
		if req.AuditRemarks != "" {
			nextAuditRemarks = req.AuditRemarks
		}
		trailRemarks = req.AuditRemarks
	case StatusConfirmed:
		nextHandler = username
		nextHandlerRole = role
		processingResult = "已确认完成"
		if req.AuditRemarks != "" {
			nextAuditRemarks = req.AuditRemarks
		}
		trailRemarks = req.AuditRemarks
	}

	tx, err := database.DB.Begin()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "事务启动失败"})
		return
	}
	defer tx.Rollback()

	result, err := tx.Exec(`
		UPDATE appointment_forms
		SET status = ?, current_handler = ?, current_handler_role = ?,
			return_reason = ?, processing_result = ?, audit_remarks = ?,
			missing_evidence_reason = ?, exception_tags = ?,
			version = version + 1, updated_at = ?
		WHERE id = ? AND version = ?`,
		req.ToStatus, nextHandler, nextHandlerRole,
		nextReturnReason, processingResult, nextAuditRemarks,
		nextMissingEvidence, nextExceptionTags,
		time.Now(), id, req.Version,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "状态更新失败: " + err.Error()})
		return
	}

	rowsAffected, _ := result.RowsAffected()
	if rowsAffected == 0 {
		c.JSON(http.StatusConflict, gin.H{"error": ErrCodeConcurrency + ": 数据已被其他人修改，请刷新后重试"})
		return
	}

	_, err = tx.Exec(`
		INSERT INTO audit_trails (id, form_id, action, from_status, to_status, operator, operator_role, remarks, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		uuid.New().String(), id, action, f.Status, req.ToStatus,
		username, role, trailRemarks, time.Now(),
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "审计轨迹写入失败"})
		return
	}

	if err := tx.Commit(); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "事务提交失败"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": action + "成功"})
}
