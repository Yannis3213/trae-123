package handlers

import (
	"database/sql"
	"encoding/base64"
	"fmt"
	"math/rand"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"gov-complaint/internal/database"
	"gov-complaint/internal/models"
)

func generateToken(userID int64, role models.UserRole) string {
	r := rand.New(rand.NewSource(time.Now().UnixNano()))
	prefix := base64.RawURLEncoding.EncodeToString([]byte(fmt.Sprintf("uid=%d", userID)))
	return fmt.Sprintf("%s.%s.%d", prefix, uuid.New().String()[:16], r.Int63n(1000000))
}

func parseUserIDFromToken(token string) (int64, bool) {
	parts := strings.Split(token, ".")
	if len(parts) < 2 {
		return 0, false
	}
	decoded, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return 0, false
	}
	s := string(decoded)
	if !strings.HasPrefix(s, "uid=") {
		return 0, false
	}
	var uid int64
	_, err = fmt.Sscanf(s[4:], "%d", &uid)
	if err != nil || uid <= 0 {
		return 0, false
	}
	return uid, true
}

type currentUserKey struct{}

func GetCurrentUser(c *gin.Context) *models.User {
	v, ok := c.Get("current_user")
	if !ok {
		return nil
	}
	u, _ := v.(*models.User)
	return u
}

func Login(c *gin.Context) {
	var req models.LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请输入用户名和密码"})
		return
	}
	user, err := database.Authenticate(req.Username, req.Password)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}
	token := generateToken(user.ID, user.Role)
	c.JSON(http.StatusOK, models.LoginResponse{Token: token, User: user})
}

func GetComplaintList(c *gin.Context) {
	var q models.ComplaintListQuery
	if err := c.ShouldBindQuery(&q); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误"})
		return
	}
	if q.Page < 1 {
		q.Page = 1
	}
	if q.PageSize < 1 || q.PageSize > 100 {
		q.PageSize = 20
	}
	offset := (q.Page - 1) * q.PageSize

	where := []string{"1=1"}
	args := []interface{}{}

	if q.BusinessLine != "" {
		where = append(where, "business_line = ?")
		args = append(args, string(q.BusinessLine))
	}
	if q.Status != "" {
		where = append(where, "status = ?")
		args = append(args, string(q.Status))
	}
	if q.Department != "" {
		where = append(where, "department = ?")
		args = append(args, q.Department)
	}
	if q.Keyword != "" {
		kw := "%" + q.Keyword + "%"
		where = append(where, "(complaint_no LIKE ? OR title LIKE ? OR complainant_name LIKE ? OR content LIKE ?)")
		args = append(args, kw, kw, kw, kw)
	}
	if q.IsException != nil {
		if *q.IsException {
			where = append(where, "(status = ? OR is_overdue = 1 OR is_duplicate = 1)")
			args = append(args, string(models.StatusException))
		} else {
			where = append(where, "status != ? AND is_overdue = 0 AND is_duplicate = 0")
			args = append(args, string(models.StatusException))
		}
	}

	whereSQL := strings.Join(where, " AND ")

	var total int64
	if err := database.DB.QueryRow(
		"SELECT COUNT(*) FROM complaints WHERE "+whereSQL, args...,
	).Scan(&total); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询总数失败"})
		return
	}

	orderArgs := []interface{}{
		string(models.StatusException),
		string(models.StatusPendingConfirm),
		string(models.StatusRechecked),
		q.PageSize,
		offset,
	}
	queryArgs := append(append([]interface{}{}, args...), orderArgs...)
	rows, err := database.DB.Query(`
		SELECT id, complaint_no, title, business_line, status, complainant_name, complainant_phone,
			source, batch_no, department, assignee, deadline, is_overdue, is_duplicate,
			current_handler, created_at, updated_at
		FROM complaints WHERE `+whereSQL+` ORDER BY
			CASE status
				WHEN ? THEN 1
				WHEN ? THEN 2
				WHEN ? THEN 3
				ELSE 4
			END, is_overdue DESC, created_at DESC
		LIMIT ? OFFSET ?
	`, queryArgs...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败: " + err.Error()})
		return
	}
	defer rows.Close()

	list := make([]models.Complaint, 0, q.PageSize)
	for rows.Next() {
		var item models.Complaint
		var assignee, batchNo, curHandler sql.NullString
		var deadline, createdAt, updatedAt string
		err := rows.Scan(
			&item.ID, &item.ComplaintNo, &item.Title, &item.BusinessLine, &item.Status,
			&item.ComplainantName, &item.ComplainantPhone,
			&item.Source, &batchNo, &item.Department, &assignee, &deadline,
			&item.IsOverdue, &item.IsDuplicate, &curHandler,
			&createdAt, &updatedAt,
		)
		if err != nil {
			continue
		}
		item.BatchNo = batchNo.String
		item.Assignee = assignee.String
		item.CurrentHandler = curHandler.String
		item.Deadline, _ = time.Parse("2006-01-02 15:04:05-07:00", deadline)
		if item.Deadline.IsZero() {
			item.Deadline, _ = time.Parse("2006-01-02T15:04:05Z", deadline)
		}
		if item.Deadline.IsZero() {
			item.Deadline, _ = time.Parse("2006-01-02 15:04:05", deadline)
		}
		item.CreatedAt, _ = time.Parse("2006-01-02 15:04:05-07:00", createdAt)
		if item.CreatedAt.IsZero() {
			item.CreatedAt, _ = time.Parse("2006-01-02 15:04:05", createdAt)
		}
		item.UpdatedAt, _ = time.Parse("2006-01-02 15:04:05-07:00", updatedAt)
		if item.UpdatedAt.IsZero() {
			item.UpdatedAt, _ = time.Parse("2006-01-02 15:04:05", updatedAt)
		}
		list = append(list, item)
	}

	c.JSON(http.StatusOK, models.ComplaintListResponse{Total: total, List: list})
}

func GetComplaintDetail(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的ID"})
		return
	}

	var comp models.Complaint
	var assignee, replyContent, batchNo, parentNo, diffInfo, curHandler, remark sql.NullString
	var deadline, createdAt, updatedAt string
	err = database.DB.QueryRow(`
		SELECT id, complaint_no, title, content, business_line, status,
			complainant_name, complainant_phone, complainant_address, source,
			batch_id, batch_no, department, assignee, reply_content, deadline,
			is_overdue, is_duplicate, parent_complaint_no, diff_info,
			current_handler, remark, created_at, updated_at
		FROM complaints WHERE id = ?
	`, id).Scan(
		&comp.ID, &comp.ComplaintNo, &comp.Title, &comp.Content, &comp.BusinessLine, &comp.Status,
		&comp.ComplainantName, &comp.ComplainantPhone, &comp.ComplainantAddress, &comp.Source,
		&comp.BatchID, &batchNo, &comp.Department, &assignee, &replyContent, &deadline,
		&comp.IsOverdue, &comp.IsDuplicate, &parentNo, &diffInfo,
		&curHandler, &remark, &createdAt, &updatedAt,
	)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "投诉单不存在"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}

	comp.BatchNo = batchNo.String
	comp.Assignee = assignee.String
	comp.ReplyContent = replyContent.String
	comp.ParentComplaintNo = parentNo.String
	comp.DiffInfo = diffInfo.String
	comp.CurrentHandler = curHandler.String
	comp.Remark = remark.String
	comp.Deadline, _ = time.Parse("2006-01-02 15:04:05-07:00", deadline)
	if comp.Deadline.IsZero() {
		comp.Deadline, _ = time.Parse("2006-01-02 15:04:05", deadline)
	}
	comp.CreatedAt, _ = time.Parse("2006-01-02 15:04:05-07:00", createdAt)
	if comp.CreatedAt.IsZero() {
		comp.CreatedAt, _ = time.Parse("2006-01-02 15:04:05", createdAt)
	}
	comp.UpdatedAt, _ = time.Parse("2006-01-02 15:04:05-07:00", updatedAt)
	if comp.UpdatedAt.IsZero() {
		comp.UpdatedAt, _ = time.Parse("2006-01-02 15:04:05", updatedAt)
	}

	atts, _ := listAttachments(id)
	if atts == nil {
		atts = []models.Attachment{}
	}
	records, _ := listProcessRecords(id)
	if records == nil {
		records = []models.ProcessRecord{}
	}
	audits, _ := listAuditRemarks(id)
	if audits == nil {
		audits = []models.AuditRemark{}
	}
	exceptions, _ := listExceptionReasons(id)
	if exceptions == nil {
		exceptions = []models.ExceptionReason{}
	}

	c.JSON(http.StatusOK, gin.H{
		"complaint":       comp,
		"attachments":     atts,
		"process_records": records,
		"audit_remarks":   audits,
		"exception_reasons": exceptions,
	})
}

func listAttachments(complaintID int64) ([]models.Attachment, error) {
	rows, err := database.DB.Query(`
		SELECT id, complaint_id, file_name, file_type, file_size, uploaded_by, created_at
		FROM attachments WHERE complaint_id = ? ORDER BY created_at DESC
	`, complaintID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var list []models.Attachment
	for rows.Next() {
		var a models.Attachment
		var createdAt string
		rows.Scan(&a.ID, &a.ComplaintID, &a.FileName, &a.FileType, &a.FileSize, &a.UploadedBy, &createdAt)
		a.CreatedAt, _ = time.Parse("2006-01-02 15:04:05", createdAt)
		list = append(list, a)
	}
	return list, nil
}

func listProcessRecords(complaintID int64) ([]models.ProcessRecord, error) {
	rows, err := database.DB.Query(`
		SELECT id, complaint_id, business_line, action, from_status, to_status, operator, operator_role, remark, created_at
		FROM process_records WHERE complaint_id = ? ORDER BY created_at ASC, id ASC
	`, complaintID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var list []models.ProcessRecord
	for rows.Next() {
		var r models.ProcessRecord
		var fromStatus, remark sql.NullString
		var createdAt string
		rows.Scan(&r.ID, &r.ComplaintID, &r.BusinessLine, &r.Action, &fromStatus, &r.ToStatus,
			&r.Operator, &r.OperatorRole, &remark, &createdAt)
		r.FromStatus = models.ComplaintStatus(fromStatus.String)
		r.Remark = remark.String
		r.CreatedAt, _ = time.Parse("2006-01-02 15:04:05", createdAt)
		list = append(list, r)
	}
	return list, nil
}

func listAuditRemarks(complaintID int64) ([]models.AuditRemark, error) {
	rows, err := database.DB.Query(`
		SELECT id, complaint_id, audit_status, audit_content, auditor, auditor_role, is_key_track, created_at
		FROM audit_remarks WHERE complaint_id = ? ORDER BY created_at ASC, id ASC
	`, complaintID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var list []models.AuditRemark
	for rows.Next() {
		var a models.AuditRemark
		var ktInt int
		var createdAt string
		rows.Scan(&a.ID, &a.ComplaintID, &a.AuditStatus, &a.AuditContent, &a.Auditor, &a.AuditorRole, &ktInt, &createdAt)
		a.IsKeyTrack = ktInt == 1
		a.CreatedAt, _ = time.Parse("2006-01-02 15:04:05", createdAt)
		list = append(list, a)
	}
	return list, nil
}

func listExceptionReasons(complaintID int64) ([]models.ExceptionReason, error) {
	rows, err := database.DB.Query(`
		SELECT id, complaint_id, exception_type, description, detected_by, is_resolved, resolution_note, resolved_by, resolved_at, created_at
		FROM exception_reasons WHERE complaint_id = ? ORDER BY created_at DESC, id DESC
	`, complaintID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var list []models.ExceptionReason
	for rows.Next() {
		var e models.ExceptionReason
		var resInt int
		var resNote, resBy, resAt sql.NullString
		var createdAt string
		rows.Scan(&e.ID, &e.ComplaintID, &e.ExceptionType, &e.Description, &e.DetectedBy, &resInt, &resNote, &resBy, &resAt, &createdAt)
		e.IsResolved = resInt == 1
		e.ResolutionNote = resNote.String
		e.ResolvedBy = resBy.String
		if resAt.Valid && resAt.String != "" {
			t, _ := time.Parse("2006-01-02 15:04:05", resAt.String)
			e.ResolvedAt = &t
		}
		e.CreatedAt, _ = time.Parse("2006-01-02 15:04:05", createdAt)
		list = append(list, e)
	}
	return list, nil
}

type transitionRule struct {
	FromStatus   models.ComplaintStatus
	ToStatus     models.ComplaintStatus
	Roles        []models.UserRole
	DefaultAction string
	Description   string
	IsKeyTrack    bool
	AutoException *models.ExceptionType
	ResolveException bool
}

var TransitionRules = []transitionRule{
	// 窗口受理员动作
	{models.StatusPendingConfirm, models.StatusProcessing, []models.UserRole{models.RoleWindowClerk, models.RoleApprovalClerk},
		"受理确认", "窗口受理员核验材料齐全，受理并转交审批科员", false, nil, false},
	{models.StatusPendingConfirm, models.StatusException, []models.UserRole{models.RoleWindowClerk, models.RoleApprovalClerk},
		"登记异常", "窗口受理员检查发现材料缺失/异常，标记异常", true, nil, false},
	{models.StatusProcessing, models.StatusPendingConfirm, []models.UserRole{models.RoleWindowClerk},
		"退回待确认", "材料不全退回窗口补充", false, nil, false},
	{models.StatusException, models.StatusPendingConfirm, []models.UserRole{models.RoleWindowClerk},
		"退回补正后重新受理", "补齐证据材料后重新进入受理环节", false, nil, false},

	// 审批科员动作
	{models.StatusProcessing, models.StatusTransferred, []models.UserRole{models.RoleApprovalClerk, models.RoleHallLeader},
		"科室转办", "指派具体承办科室办理", false, nil, false},
	{models.StatusTransferred, models.StatusProcessing, []models.UserRole{models.RoleApprovalClerk},
		"退回重办", "承办科室退回重审", false, nil, false},
	{models.StatusTransferred, models.StatusReplied, []models.UserRole{models.RoleApprovalClerk, models.RoleHallLeader},
		"回复销项办理", "承办部门反馈办理结果", false, nil, false},
	{models.StatusProcessing, models.StatusException, []models.UserRole{models.RoleApprovalClerk, models.RoleHallLeader},
		"标记异常", "办理过程中发现异常/逾期", true, nil, false},
	{models.StatusTransferred, models.StatusException, []models.UserRole{models.RoleApprovalClerk, models.RoleHallLeader},
		"标记异常", "转办后发现异常问题", true, nil, false},
	{models.StatusReplied, models.StatusException, []models.UserRole{models.RoleApprovalClerk, models.RoleHallLeader},
		"标记异常", "回复质量不合格，退回整改", true, nil, false},
	{models.StatusException, models.StatusProcessing, []models.UserRole{models.RoleApprovalClerk},
		"异常整改完成", "问题整改后返回办理环节", false, nil, true},
	{models.StatusRechecked, models.StatusReplied, []models.UserRole{models.RoleApprovalClerk, models.RoleHallLeader},
		"复查后转回复", "复查通过后进入回复销项环节", false, nil, false},
	{models.StatusPendingConfirm, models.StatusTransferred, []models.UserRole{models.RoleApprovalClerk},
		"直接转办", "材料完整直接转科室办理", false, nil, false},

	// 大厅负责人动作
	{models.StatusException, models.StatusRechecked, []models.UserRole{models.RoleHallLeader},
		"复查通过", "大厅负责人复核整改结果，复查通过", true, nil, true},
	{models.StatusRechecked, models.StatusException, []models.UserRole{models.RoleHallLeader},
		"复查不通过", "复查发现问题，返回异常整改", true, nil, false},
	{models.StatusReplied, models.StatusClosed, []models.UserRole{models.RoleHallLeader},
		"审核收口销项", "大厅负责人审核通过，办结归档", false, nil, false},
	{models.StatusRechecked, models.StatusClosed, []models.UserRole{models.RoleHallLeader},
		"复查收口销项", "复查通过后直接办结", false, nil, false},
	{models.StatusClosed, models.StatusReplied, []models.UserRole{models.RoleHallLeader},
		"撤销售项", "发现问题撤回销项，重新办理", false, nil, false},
}

func CanTransition(from models.ComplaintStatus, to models.ComplaintStatus, role models.UserRole) (bool, *transitionRule) {
	for _, r := range TransitionRules {
		if r.FromStatus == from && r.ToStatus == to {
			for _, allowedRole := range r.Roles {
				if allowedRole == role {
					return true, &r
				}
			}
		}
	}
	return false, nil
}

func GetAvailableTransitions(from models.ComplaintStatus, role models.UserRole) []transitionRule {
	var result []transitionRule
	for _, r := range TransitionRules {
		if r.FromStatus == from {
			for _, allowedRole := range r.Roles {
				if allowedRole == role {
					result = append(result, r)
					break
				}
			}
		}
	}
	return result
}

func roleName(role models.UserRole) string {
	switch role {
	case models.RoleWindowClerk:
		return "窗口受理员"
	case models.RoleApprovalClerk:
		return "审批科员"
	case models.RoleHallLeader:
		return "大厅负责人"
	default:
		return string(role)
	}
}

func UpdateComplaintStatus(c *gin.Context) {
	u := GetCurrentUser(c)
	if u == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未登录或登录已过期"})
		return
	}

	idStr := c.Param("id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的ID"})
		return
	}

	var req models.StatusUpdateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误: " + err.Error()})
		return
	}

	req.Operator = u.RealName
	req.OperatorRole = string(u.Role)
	role := u.Role

	can, rule := CanTransition(req.FromStatus, req.TargetStatus, role)
	if !can {
		c.JSON(http.StatusForbidden, gin.H{
			"error":   "无权执行该状态流转",
			"detail": fmt.Sprintf("当前状态「%s」不可由「%s」角色流转至「%s」", req.FromStatus, roleName(role), req.TargetStatus),
		})
		return
	}

	tx, err := database.DB.Begin()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "事务开启失败"})
		return
	}
	defer tx.Rollback()

	var curStatus models.ComplaintStatus
	var curLine models.BusinessLine
	var compNo string
	var curIsOverdue int
	var curIsDup int
	err = tx.QueryRow("SELECT status, business_line, complaint_no, is_overdue, is_duplicate FROM complaints WHERE id = ?", id).
		Scan(&curStatus, &curLine, &compNo, &curIsOverdue, &curIsDup)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "投诉单不存在"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}

	if curStatus != req.FromStatus {
		c.JSON(http.StatusConflict, gin.H{
			"error":          "状态冲突",
			"detail":         fmt.Sprintf("当前状态已变更为「%s」，请刷新页面后重试", curStatus),
			"current_status": curStatus,
		})
		return
	}

	var nextHandler string
	switch role {
	case models.RoleWindowClerk:
		nextHandler = "李刚"
	case models.RoleApprovalClerk:
		nextHandler = "王建国"
	case models.RoleHallLeader:
		nextHandler = req.Operator
	default:
		nextHandler = req.Operator
	}

	_, err = tx.Exec(`
		UPDATE complaints SET status = ?, current_handler = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
	`, req.TargetStatus, nextHandler, id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "状态更新失败"})
		return
	}

	action := req.Action
	if action == "" {
		action = rule.DefaultAction
	}
	_, err = tx.Exec(`
		INSERT INTO process_records (complaint_id, business_line, action, from_status, to_status, operator, operator_role, remark)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`, id, curLine, action, curStatus, req.TargetStatus, req.Operator, req.OperatorRole, req.Remark)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "处理记录插入失败"})
		return
	}

	if req.TargetStatus == models.StatusException ||
		req.TargetStatus == models.StatusPendingConfirm ||
		req.TargetStatus == models.StatusRechecked {
		auditContent := req.Remark
		if auditContent == "" {
			auditContent = fmt.Sprintf("%s(%s)执行「%s」：状态由 %s → %s。%s",
				req.Operator, roleName(role), action, curStatus, req.TargetStatus, rule.Description)
		}
		ktInt := 0
		if rule.IsKeyTrack || req.TargetStatus == models.StatusException {
			ktInt = 1
		}
		_, err = tx.Exec(`
			INSERT INTO audit_remarks (complaint_id, audit_status, audit_content, auditor, auditor_role, is_key_track)
			VALUES (?, ?, ?, ?, ?, ?)
		`, id, req.TargetStatus, auditContent, req.Operator, roleName(role), ktInt)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "审计备注插入失败"})
			return
		}
	}

	if req.TargetStatus == models.StatusException && req.ExceptionType != "" {
		exDesc := req.ExceptionDesc
		if exDesc == "" {
			exDesc = fmt.Sprintf("由%s操作触发异常，动作：%s。%s", req.Operator, action, rule.Description)
		}
		_, err = tx.Exec(`
			INSERT INTO exception_reasons (complaint_id, exception_type, description, detected_by, is_resolved)
			VALUES (?, ?, ?, ?, 0)
		`, id, req.ExceptionType, exDesc, req.Operator)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "异常原因插入失败"})
			return
		}
	}

	if rule.ResolveException {
		_, err = tx.Exec(`
			UPDATE exception_reasons
			SET is_resolved = 1, resolution_note = ?, resolved_by = ?, resolved_at = CURRENT_TIMESTAMP
			WHERE complaint_id = ? AND is_resolved = 0
		`, req.Remark, req.Operator, id)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "异常原因更新失败"})
			return
		}
	}

	if err = tx.Commit(); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "事务提交失败"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success":       true,
		"complaint_no":  compNo,
		"previous_status": curStatus,
		"current_status":  req.TargetStatus,
		"action":         action,
		"next_handler":   nextHandler,
		"message":       fmt.Sprintf("投诉单%s已由%s通过「%s」流转至%s", compNo, curStatus, action, req.TargetStatus),
	})
}

func GetAvailableTransitionsAPI(c *gin.Context) {
	u := GetCurrentUser(c)
	if u == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未登录或登录已过期"})
		return
	}

	idStr := c.Param("id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的ID"})
		return
	}

	var curStatus models.ComplaintStatus
	var compNo string
	err = database.DB.QueryRow("SELECT status, complaint_no FROM complaints WHERE id = ?", id).
		Scan(&curStatus, &compNo)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "投诉单不存在"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}

	rules := GetAvailableTransitions(curStatus, u.Role)
	result := make([]gin.H, 0, len(rules))
	for _, r := range rules {
		result = append(result, gin.H{
			"from_status":         r.FromStatus,
			"to_status":           r.ToStatus,
			"action":              r.DefaultAction,
			"description":         r.Description,
			"is_key_track":        r.IsKeyTrack,
			"needs_exception_type": r.ToStatus == models.StatusException,
		})
	}

	c.JSON(http.StatusOK, gin.H{
		"complaint_id":   id,
		"complaint_no":   compNo,
		"current_status": curStatus,
		"role":           u.Role,
		"role_name":      u.RoleName,
		"user_real_name": u.RealName,
		"conflict_hint":  fmt.Sprintf("当前投诉单状态为「%s」，若与页面显示不一致请刷新后重试", curStatus),
		"transitions":    result,
	})
}

func BatchImport(c *gin.Context) {
	u := GetCurrentUser(c)
	if u == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "未登录或登录已过期"})
		return
	}

	var records []models.ImportRecord
	if err := c.ShouldBindJSON(&records); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "导入数据格式错误: " + err.Error()})
		return
	}
	if len(records) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "导入数据为空"})
		return
	}

	now := time.Now()
	batchNo := fmt.Sprintf("BATCH-%04d-%02d%02d-%03d", now.Year(), now.Month(), now.Day(), rand.Intn(900)+100)
	source := records[0].Source
	if source == "" {
		source = "手动批量导入"
	}

	importUserName := u.RealName
	importUserRole := string(u.Role)
	importUserRoleName := u.RoleName
	currentHandlerName := u.RealName
	if u.Role == models.RoleWindowClerk {
		currentHandlerName = u.RealName
	} else if u.Role == models.RoleApprovalClerk {
		currentHandlerName = u.RealName
	}

	tx, err := database.DB.Begin()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "开启事务失败"})
		return
	}
	defer tx.Rollback()

	res, err := tx.Exec(`
		INSERT INTO import_batches (batch_no, source, import_user, total_count, success_count, duplicate_count, diff_count, failed_count, remark)
		VALUES (?, ?, ?, ?, 0, 0, 0, 0, ?)
	`, batchNo, source, importUserName, len(records), fmt.Sprintf("API批量导入(%s)", importUserRoleName))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "批次创建失败"})
		return
	}
	batchID, _ := res.LastInsertId()

	result := models.ImportResult{
		BatchNo:    batchNo,
		Source:     source,
		TotalCount: len(records),
		Details:    make([]models.ImportDetail, 0, len(records)),
	}

	for _, r := range records {
		detail := models.ImportDetail{
			LineNo:      r.LineNo,
			ComplaintNo: r.ComplaintNo,
		}
		if r.ComplaintNo == "" || r.Title == "" || r.Content == "" {
			detail.Status = "失败"
			detail.Reason = "关键字段缺失（投诉编号/标题/内容不能为空）"
			result.FailedCount++
			result.Details = append(result.Details, detail)
			continue
		}

		var existingID int64
		var existingTitle, existingContent, existingStatus string
		err := tx.QueryRow(
			"SELECT id, title, content, status FROM complaints WHERE complaint_no = ?",
			r.ComplaintNo,
		).Scan(&existingID, &existingTitle, &existingContent, &existingStatus)

		if err == nil {
			detail.IsDuplicate = true

			hasDiff := false
			var diffParts []string
			if existingTitle != r.Title {
				hasDiff = true
				diffParts = append(diffParts, fmt.Sprintf("标题差异（原:%s 新:%s）", truncateStr(existingTitle, 15), truncateStr(r.Title, 15)))
			}
			if existingContent != r.Content {
				hasDiff = true
				diffParts = append(diffParts, "正文内容存在差异")
			}
			diffDesc := strings.Join(diffParts, "；")
			if hasDiff {
				result.DiffCount++
				detail.HasDiff = true
				detail.DiffDescription = diffDesc
				detail.Status = "差异"
				detail.Reason = "检测到重复但内容有差异，系统拦截，待人工判定是否合并"

				_, _ = tx.Exec(
					"UPDATE complaints SET diff_info = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
					diffDesc, existingID,
				)
			} else {
				result.DuplicateCount++
				detail.Status = "重复"
				detail.Reason = "完全重复，已拦截不重复入库"
			}
			result.Details = append(result.Details, detail)
			continue
		}

		daysLimit := r.DaysLimit
		if daysLimit <= 0 {
			daysLimit = 7
		}
		deadline := now.AddDate(0, 0, daysLimit)
		line := models.BusinessLine(r.BusinessLine)
		if line == "" {
			line = models.LinePublicComplaint
		}

		status := models.StatusPendingConfirm

		_, err = tx.Exec(`
			INSERT INTO complaints (
				complaint_no, title, content, business_line, status,
				complainant_name, complainant_phone, complainant_address, source,
				batch_id, batch_no, department, current_handler, deadline
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`,
			r.ComplaintNo, r.Title, r.Content, line, status,
			r.ComplainantName, r.ComplainantPhone, r.ComplainantAddress, source,
			batchID, batchNo, r.Department, currentHandlerName, deadline,
		)
		if err != nil {
			detail.Status = "失败"
			detail.Reason = "插入数据库失败: " + err.Error()
			result.FailedCount++
			result.Details = append(result.Details, detail)
			continue
		}

		var newID int64
		tx.QueryRow("SELECT last_insert_rowid()").Scan(&newID)

		_, _ = tx.Exec(`
			INSERT INTO process_records (complaint_id, business_line, action, from_status, to_status, operator, operator_role, remark)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		`, newID, line, "批量导入", "", status, importUserName, importUserRole,
			fmt.Sprintf("批次%s，第%d行，来源%s，导入人%s", batchNo, r.LineNo, source, importUserName))

		_, _ = tx.Exec(`
			INSERT INTO audit_remarks (complaint_id, audit_status, audit_content, auditor, auditor_role, is_key_track)
			VALUES (?, ?, ?, ?, ?, ?)
		`, newID, status, fmt.Sprintf("批量导入创建，来源%s，批次号%s，导入人%s(%s)，承诺%s天内办结。待窗口受理员核验身份与诉求真实性。",
			source, batchNo, importUserName, importUserRoleName, daysLimit),
			importUserName, importUserRoleName, 0)

		detail.Status = "成功"
		detail.Reason = "已入库，状态：待确认"
		result.SuccessCount++
		result.Details = append(result.Details, detail)
	}

	_, _ = tx.Exec(`
		UPDATE import_batches SET total_count = ?, success_count = ?, duplicate_count = ?, diff_count = ?, failed_count = ? WHERE id = ?
	`, result.TotalCount, result.SuccessCount, result.DuplicateCount, result.DiffCount, result.FailedCount, batchID)

	if err = tx.Commit(); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "提交事务失败: " + err.Error()})
		return
	}

	c.JSON(http.StatusOK, result)
}

func GetBatchList(c *gin.Context) {
	rows, err := database.DB.Query(`
		SELECT id, batch_no, source, import_user, total_count, success_count, duplicate_count, diff_count, failed_count, remark, created_at
		FROM import_batches ORDER BY created_at DESC LIMIT 50
	`)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询批次失败"})
		return
	}
	defer rows.Close()

	list := make([]models.ImportBatch, 0)
	for rows.Next() {
		var b models.ImportBatch
		var remark sql.NullString
		var createdAt string
		rows.Scan(&b.ID, &b.BatchNo, &b.Source, &b.ImportUser, &b.TotalCount,
			&b.SuccessCount, &b.DuplicateCount, &b.DiffCount, &b.FailedCount, &remark, &createdAt)
		b.Remark = remark.String
		b.CreatedAt, _ = time.Parse("2006-01-02 15:04:05", createdAt)
		list = append(list, b)
	}
	c.JSON(http.StatusOK, list)
}

func GetStats(c *gin.Context) {
	var total, pendingConfirm, exception, rechecked, overdue, duplicate int64

	database.DB.QueryRow("SELECT COUNT(*) FROM complaints").Scan(&total)
	database.DB.QueryRow("SELECT COUNT(*) FROM complaints WHERE status = ?", string(models.StatusPendingConfirm)).Scan(&pendingConfirm)
	database.DB.QueryRow("SELECT COUNT(*) FROM complaints WHERE status = ?", string(models.StatusException)).Scan(&exception)
	database.DB.QueryRow("SELECT COUNT(*) FROM complaints WHERE status = ?", string(models.StatusRechecked)).Scan(&rechecked)
	database.DB.QueryRow("SELECT COUNT(*) FROM complaints WHERE is_overdue = 1").Scan(&overdue)
	database.DB.QueryRow("SELECT COUNT(*) FROM complaints WHERE is_duplicate = 1").Scan(&duplicate)

	stats := gin.H{
		"total":           total,
		"pending_confirm": pendingConfirm,
		"exception":       exception,
		"rechecked":       rechecked,
		"overdue":         overdue,
		"duplicate":       duplicate,
	}

	byLine := []gin.H{}
	rows, _ := database.DB.Query(`
		SELECT business_line, COUNT(*) as cnt,
			SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as pending,
			SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as exception
		FROM complaints GROUP BY business_line ORDER BY cnt DESC
	`, string(models.StatusPendingConfirm), string(models.StatusException))
	for rows != nil && rows.Next() {
		var line string
		var cnt, pending, exception int64
		rows.Scan(&line, &cnt, &pending, &exception)
		byLine = append(byLine, gin.H{
			"business_line": line,
			"total":         cnt,
			"pending":       pending,
			"exception":     exception,
		})
	}
	if rows != nil {
		rows.Close()
	}
	stats["by_business_line"] = byLine

	byDept := []gin.H{}
	rows2, _ := database.DB.Query(`
		SELECT department, COUNT(*) as cnt,
			SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as pending,
			SUM(CASE WHEN status = ? OR is_overdue = 1 THEN 1 ELSE 0 END) as exception
		FROM complaints GROUP BY department ORDER BY cnt DESC LIMIT 10
	`, string(models.StatusPendingConfirm), string(models.StatusException))
	for rows2 != nil && rows2.Next() {
		var dept string
		var cnt, pending, exception int64
		rows2.Scan(&dept, &cnt, &pending, &exception)
		byDept = append(byDept, gin.H{
			"department": dept,
			"total":      cnt,
			"pending":    pending,
			"exception":  exception,
		})
	}
	if rows2 != nil {
		rows2.Close()
	}
	stats["by_department"] = byDept

	c.JSON(http.StatusOK, stats)
}

func truncateStr(s string, n int) string {
	runes := []rune(s)
	if len(runes) <= n {
		return s
	}
	return string(runes[:n]) + "..."
}

func GetDepartments(c *gin.Context) {
	rows, err := database.DB.Query("SELECT DISTINCT department FROM complaints ORDER BY department")
	if err != nil {
		c.JSON(http.StatusOK, []string{})
		return
	}
	defer rows.Close()
	list := make([]string, 0)
	for rows.Next() {
		var d string
		rows.Scan(&d)
		list = append(list, d)
	}
	c.JSON(http.StatusOK, list)
}

func AuthMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		if c.Request.URL.Path == "/api/login" {
			c.Next()
			return
		}
		auth := c.GetHeader("Authorization")
		if auth == "" || !strings.HasPrefix(auth, "Bearer ") {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "未登录或登录已过期"})
			c.Abort()
			return
		}
		token := strings.TrimPrefix(auth, "Bearer ")
		uid, ok := parseUserIDFromToken(token)
		if !ok {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "登录凭证无效"})
			c.Abort()
			return
		}
		var u models.User
		err := database.DB.QueryRow(
			"SELECT id, username, real_name, role, role_name, created_at FROM users WHERE id = ?",
			uid,
		).Scan(&u.ID, &u.Username, &u.RealName, &u.Role, &u.RoleName, &u.CreatedAt)
		if err != nil {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "登录用户不存在"})
			c.Abort()
			return
		}
		c.Set("current_user", &u)
		c.Next()
	}
}
