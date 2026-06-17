package handlers

import (
	"database/sql"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"pr-team-system/internal/database"
	"pr-team-system/internal/middleware"
	"pr-team-system/internal/models"
)

func buildFormQuery() (string, []interface{}) {
	return `SELECT f.id, f.form_no, f.clue_id, COALESCE(c.title, ''), f.judgment_id, f.title,
		f.risk_level, f.responsible_person, f.deadline, f.disposal_status, f.disposal_plan,
		COALESCE(f.disposal_result, ''), COALESCE(f.evidence_links, ''), COALESCE(f.abnormal_reason, ''), f.is_month_end_queue,
		f.registered_by, COALESCE(ru.real_name, ''), f.registered_at,
		COALESCE(f.processed_by, 0), COALESCE(pu.real_name, ''), COALESCE(f.processed_at, f.registered_at),
		COALESCE(f.reviewed_by, 0), COALESCE(rvu.real_name, ''), COALESCE(f.reviewed_at, f.registered_at), COALESCE(f.archived_at, f.registered_at), f.created_at
		FROM disposal_forms f
		LEFT JOIN sentiment_clues c ON f.clue_id = c.id
		LEFT JOIN users ru ON f.registered_by = ru.id
		LEFT JOIN users pu ON f.processed_by = pu.id
		LEFT JOIN users rvu ON f.reviewed_by = rvu.id WHERE 1=1`, nil
}

func scanFormRow(rows *sql.Rows) (models.DisposalForm, error) {
	var f models.DisposalForm
	err := rows.Scan(&f.ID, &f.FormNo, &f.ClueID, &f.ClueTitle, &f.JudgmentID, &f.Title,
		&f.RiskLevel, &f.ResponsiblePerson, &f.Deadline, &f.DisposalStatus, &f.DisposalPlan,
		&f.DisposalResult, &f.EvidenceLinks, &f.AbnormalReason, &f.IsMonthEndQueue,
		&f.RegisteredBy, &f.RegisteredByName, &f.RegisteredAt,
		&f.ProcessedBy, &f.ProcessedByName, &f.ProcessedAt,
		&f.ReviewedBy, &f.ReviewedByName, &f.ReviewedAt, &f.ArchivedAt, &f.CreatedAt)
	return f, err
}

func ListDisposalForms(c *gin.Context) {
	status := c.Query("status")
	riskLevel := c.Query("risk_level")
	queueOnly := c.Query("month_end")

	baseQuery, _ := buildFormQuery()
	args := []interface{}{}
	where := ""

	if status != "" {
		where += " AND f.disposal_status = ?"
		args = append(args, status)
	}
	if riskLevel != "" {
		where += " AND f.risk_level = ?"
		args = append(args, riskLevel)
	}
	if queueOnly == "1" {
		where += " AND f.is_month_end_queue = 1"
	}

	query := baseQuery + where + " ORDER BY f.created_at DESC"
	rows, err := database.DB.Query(query, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败: " + err.Error()})
		return
	}
	defer rows.Close()

	var list []models.DisposalForm
	for rows.Next() {
		f, err := scanFormRow(rows)
		if err != nil {
			log.Printf("SCAN ERROR: %v", err)
			continue
		}
		list = append(list, f)
	}
	c.JSON(http.StatusOK, gin.H{"data": ifNil(list), "total": len(list)})
}

func GetDisposalForm(c *gin.Context) {
	id := c.Param("id")
	baseQuery, _ := buildFormQuery()
	var f models.DisposalForm
	err := database.DB.QueryRow(baseQuery+" AND f.id = ?", id).Scan(
		&f.ID, &f.FormNo, &f.ClueID, &f.ClueTitle, &f.JudgmentID, &f.Title,
		&f.RiskLevel, &f.ResponsiblePerson, &f.Deadline, &f.DisposalStatus, &f.DisposalPlan,
		&f.DisposalResult, &f.EvidenceLinks, &f.AbnormalReason, &f.IsMonthEndQueue,
		&f.RegisteredBy, &f.RegisteredByName, &f.RegisteredAt,
		&f.ProcessedBy, &f.ProcessedByName, &f.ProcessedAt,
		&f.ReviewedBy, &f.ReviewedByName, &f.ReviewedAt, &f.ArchivedAt, &f.CreatedAt)

	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "舆情处置单不存在"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败: " + err.Error()})
		return
	}

	var clue models.SentimentClue
	if f.ClueID > 0 {
		database.DB.QueryRow(`SELECT id, clue_no, title, source_platform, source_url, summary, clue_status, 
			reported_at FROM sentiment_clues WHERE id = ?`, f.ClueID).Scan(
			&clue.ID, &clue.ClueNo, &clue.Title, &clue.SourcePlatform, &clue.SourceURL,
			&clue.Summary, &clue.ClueStatus, &clue.ReportedAt)
	}

	var judgment models.RiskJudgment
	if f.JudgmentID > 0 {
		database.DB.QueryRow(`SELECT id, judgment_no, risk_level, involved_department, impact_scope, 
			judgment_opinion, judgment_status, judged_at FROM risk_judgments WHERE id = ?`, f.JudgmentID).Scan(
			&judgment.ID, &judgment.JudgmentNo, &judgment.RiskLevel, &judgment.InvolvedDepartment,
			&judgment.ImpactScope, &judgment.JudgmentOpinion, &judgment.JudgmentStatus, &judgment.JudgedAt)
	}

	var trails []models.AuditTrail
	trailRows, _ := database.DB.Query(`SELECT id, form_id, related_type, related_id, operation,
		COALESCE(old_value, ''), COALESCE(new_value, ''),
		COALESCE(status_from, ''), COALESCE(status_to, ''),
		COALESCE(operator_id, 0), COALESCE(operator_name, ''), COALESCE(operator_role, ''),
		COALESCE(remark, ''), COALESCE(source_page, 'list'), created_at
		FROM audit_trails WHERE form_id = ? OR (related_type = 'form' AND related_id = ?)
		ORDER BY created_at DESC`, f.ID, f.ID)
	if trailRows != nil {
		defer trailRows.Close()
		for trailRows.Next() {
			var t models.AuditTrail
			trailRows.Scan(&t.ID, &t.FormID, &t.RelatedType, &t.RelatedID, &t.Operation, &t.OldValue, &t.NewValue,
				&t.StatusFrom, &t.StatusTo, &t.OperatorID, &t.OperatorName, &t.OperatorRole, &t.Remark, &t.SourcePage, &t.CreatedAt)
			trails = append(trails, t)
		}
	}

	var records []models.ProcessingRecord
	recRows, _ := database.DB.Query(`SELECT r.id, r.form_id, COALESCE(r.action, ''), COALESCE(r.action_detail, ''),
		COALESCE(r.processed_by, 0), COALESCE(u.real_name, ''), r.processed_at,
		COALESCE(r.from_status, ''), COALESCE(r.to_status, '')
		FROM processing_records r LEFT JOIN users u ON r.processed_by = u.id
		WHERE r.form_id = ? ORDER BY r.processed_at DESC`, f.ID)
	if recRows != nil {
		defer recRows.Close()
		for recRows.Next() {
			var r models.ProcessingRecord
			recRows.Scan(&r.ID, &r.FormID, &r.Action, &r.ActionDetail, &r.ProcessedBy,
				&r.ProcessedByName, &r.ProcessedAt, &r.FromStatus, &r.ToStatus)
			records = append(records, r)
		}
	}

	var abnormals []models.AbnormalReasonRecord
	abnRows, _ := database.DB.Query(`SELECT a.id, a.form_id, COALESCE(a.reason_type, ''), COALESCE(a.reason_detail, ''),
		COALESCE(a.reported_by, 0), COALESCE(u.real_name, ''), a.reported_at,
		COALESCE(a.resolution, ''), COALESCE(a.resolved_at, a.reported_at)
		FROM abnormal_reasons a LEFT JOIN users u ON a.reported_by = u.id
		WHERE a.form_id = ? ORDER BY a.reported_at DESC`, f.ID)
	if abnRows != nil {
		defer abnRows.Close()
		for abnRows.Next() {
			var a models.AbnormalReasonRecord
			abnRows.Scan(&a.ID, &a.FormID, &a.ReasonType, &a.ReasonDetail, &a.ReportedBy,
				&a.ReportedByName, &a.ReportedAt, &a.Resolution, &a.ResolvedAt)
			abnormals = append(abnormals, a)
		}
	}

	var remarks []models.AuditRemark
	rmkRows, _ := database.DB.Query(`SELECT r.id, r.form_id, r.remark, COALESCE(r.remarked_by, 0),
		COALESCE(u.real_name, ''), r.remarked_at
		FROM audit_remarks r LEFT JOIN users u ON r.remarked_by = u.id
		WHERE r.form_id = ? ORDER BY r.remarked_at DESC`, f.ID)
	if rmkRows != nil {
		defer rmkRows.Close()
		for rmkRows.Next() {
			var r models.AuditRemark
			rmkRows.Scan(&r.ID, &r.FormID, &r.Remark, &r.RemarkedBy,
				&r.RemarkedByName, &r.RemarkedAt)
			remarks = append(remarks, r)
		}
	}

	var attachments []models.Attachment
	clueIDVal := f.ClueID
	judgmentIDVal := f.JudgmentID
	attRows, _ := database.DB.Query(`SELECT a.id, COALESCE(a.form_id, 0), COALESCE(a.related_type, 'form'), COALESCE(a.related_id, 0),
		a.file_name, COALESCE(a.file_path, ''), COALESCE(a.file_size, 0), COALESCE(a.file_type, ''),
		COALESCE(a.uploaded_by, 0), COALESCE(u.real_name, ''), a.created_at
		FROM attachments a LEFT JOIN users u ON a.uploaded_by = u.id
		WHERE a.form_id = ? 
		   OR (a.related_type = 'clue' AND a.related_id = ?)
		   OR (a.related_type = 'judgment' AND a.related_id = ?)
		ORDER BY a.created_at DESC`, f.ID, clueIDVal, judgmentIDVal)
	if attRows != nil {
		defer attRows.Close()
		for attRows.Next() {
			var a models.Attachment
			attRows.Scan(&a.ID, &a.FormID, &a.RelatedType, &a.RelatedID, &a.FileName, &a.FilePath,
				&a.FileSize, &a.FileType, &a.UploadedBy, &a.UploadedByName, &a.CreatedAt)
			attachments = append(attachments, a)
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"data": gin.H{
			"form":               f,
			"clue":               clue,
			"judgment":           judgment,
			"audit_trails":       ifNil(trails),
			"processing_records": ifNil(records),
			"abnormal_reasons":   ifNil(abnormals),
			"audit_remarks":      ifNil(remarks),
			"attachments":        ifNil(attachments),
		},
	})
}

func ifNil[T any](s []T) []T {
	if s == nil {
		return []T{}
	}
	return s
}

func CreateDisposalForm(c *gin.Context) {
	var req models.CreateDisposalRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误: " + err.Error()})
		return
	}

	user := middleware.GetUser(c)
	formNo := generateFormNo()

	result, err := database.DB.Exec(`INSERT INTO disposal_forms
		(form_no, clue_id, judgment_id, title, risk_level, responsible_person, deadline,
		 disposal_status, disposal_plan, is_month_end_queue, registered_by)
		VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)`,
		formNo, req.ClueID, req.JudgmentID, req.Title, req.RiskLevel,
		req.ResponsiblePerson, req.Deadline, req.DisposalPlan, req.IsMonthEndQueue, user.UserID)

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建失败: " + err.Error()})
		return
	}
	id, _ := result.LastInsertId()

	database.DB.Exec(`INSERT INTO audit_trails
		(form_id, related_type, related_id, operation, new_value, operator_id, operator_name, operator_role, remark)
		VALUES (?, 'form', ?, '创建处置单', ?, ?, ?, ?, '登记创建')`,
		id, id, formNo, user.UserID, user.RealName, user.Role)

	c.JSON(http.StatusOK, gin.H{"id": id, "form_no": formNo})
}

func logFormAudit(formID int64, relatedType string, relatedID int, operation, fromStatus, toStatus, oldVal, newVal string, user *middleware.UserContext, remark string, sourcePage ...string) {
	sp := "list"
	if len(sourcePage) > 0 && sourcePage[0] != "" {
		sp = sourcePage[0]
	}
	database.DB.Exec(`INSERT INTO audit_trails
		(form_id, related_type, related_id, operation, old_value, new_value, status_from, status_to, operator_id, operator_name, operator_role, remark, source_page)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		formID, relatedType, relatedID, operation, oldVal, newVal, fromStatus, toStatus,
		user.UserID, user.RealName, user.Role, remark, sp)
}

func logProcessingRecord(formID int64, action, detail, fromStatus, toStatus string, user *middleware.UserContext) {
	database.DB.Exec(`INSERT INTO processing_records
		(form_id, action, action_detail, processed_by, from_status, to_status)
		VALUES (?, ?, ?, ?, ?, ?)`,
		formID, action, detail, user.UserID, fromStatus, toStatus)
}

func handleFormError(c *gin.Context, httpStatus int, formID int, action, oldStatus, newStatus, failReason, auditRemark, sourcePage string, user *middleware.UserContext) {
	ruleLabel := ""
	if r, ok := actionRules[action]; ok {
		ruleLabel = r.Label
	}
	c.JSON(httpStatus, gin.H{
		"status":        "failed",
		"form_id":       formID,
		"new_status":    newStatus,
		"old_status":    oldStatus,
		"action":        action,
		"label":         ruleLabel,
		"source_page":   sourcePage,
		"fail_reason":   failReason,
		"audit_remark":  auditRemark,
		"operator_name": user.RealName,
		"operator_role": user.Role,
		"message":       failReason,
	})
}

var actionRules = map[string]struct {
	AllowedRoles []string
	AllowedFrom  []string
	ToStatus     string
	Label        string
}{
	"submit":             {AllowedRoles: []string{"registrar"}, AllowedFrom: []string{"draft"}, ToStatus: "submitted", Label: "提交处置单"},
	"supplement":         {AllowedRoles: []string{"registrar"}, AllowedFrom: []string{"supplementing"}, ToStatus: "submitted", Label: "补正后重新提交"},
	"process":            {AllowedRoles: []string{"auditor"}, AllowedFrom: []string{"submitted"}, ToStatus: "processing", Label: "开始办理"},
	"request_supplement": {AllowedRoles: []string{"auditor"}, AllowedFrom: []string{"processing"}, ToStatus: "supplementing", Label: "退回补正"},
	"abnormal":           {AllowedRoles: []string{"auditor"}, AllowedFrom: []string{"submitted", "processing"}, ToStatus: "abnormal", Label: "标记异常"},
	"complete":           {AllowedRoles: []string{"auditor"}, AllowedFrom: []string{"processing"}, ToStatus: "completed", Label: "完成办理"},
	"review":             {AllowedRoles: []string{"reviewer"}, AllowedFrom: []string{"completed"}, ToStatus: "archived", Label: "复核归档"},
}

var batchActionRules = map[string]struct {
	AllowedRoles []string
	AllowedFrom  []string
	ToStatus     string
	BaseAction   string
}{
	"batch_submit":   {AllowedRoles: []string{"registrar"}, AllowedFrom: []string{"draft"}, ToStatus: "submitted", BaseAction: "submit"},
	"batch_process":  {AllowedRoles: []string{"auditor"}, AllowedFrom: []string{"submitted"}, ToStatus: "processing", BaseAction: "process"},
	"batch_archive":  {AllowedRoles: []string{"reviewer"}, AllowedFrom: []string{"completed"}, ToStatus: "archived", BaseAction: "review"},
	"mark_month_end": {AllowedRoles: []string{"registrar", "auditor", "reviewer"}, AllowedFrom: nil, ToStatus: "", BaseAction: ""},
}

func checkRole(role string, allowed []string) bool {
	for _, r := range allowed {
		if r == role {
			return true
		}
	}
	return false
}

func containsStr(s string, list []string) bool {
	if list == nil {
		return true
	}
	for _, x := range list {
		if x == s {
			return true
		}
	}
	return false
}

func ProcessDisposalForm(c *gin.Context) {
	var req models.ProcessDisposalRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误: " + err.Error()})
		return
	}

	user := middleware.GetUser(c)

	if req.Action == "" {
		handleFormError(c, http.StatusBadRequest, req.FormID, "", "", "", "办理动作不能为空，请选择具体操作", req.Remark, req.SourcePage, user)
		return
	}

	rule, ok := actionRules[req.Action]
	if !ok {
		handleFormError(c, http.StatusBadRequest, req.FormID, req.Action, "", "", "未知操作类型: "+req.Action, req.Remark, req.SourcePage, user)
		return
	}

	var oldStatus string
	err := database.DB.QueryRow("SELECT disposal_status FROM disposal_forms WHERE id = ?", req.FormID).Scan(&oldStatus)
	if err != nil || oldStatus == "" {
		handleFormError(c, http.StatusNotFound, req.FormID, req.Action, "", "", "舆情处置单不存在", req.Remark, req.SourcePage, user)
		return
	}

	if !checkRole(user.Role, rule.AllowedRoles) {
		handleFormError(c, http.StatusForbidden, req.FormID, req.Action, oldStatus, oldStatus, "权限不足：该操作需要角色 "+strings.Join(rule.AllowedRoles, "/"), req.Remark, req.SourcePage, user)
		return
	}
	if !containsStr(oldStatus, rule.AllowedFrom) {
		handleFormError(c, http.StatusBadRequest, req.FormID, req.Action, oldStatus, oldStatus, fmt.Sprintf("当前状态「%s」不允许执行「%s」操作", oldStatus, rule.Label), req.Remark, req.SourcePage, user)
		return
	}

	newStatus := rule.ToStatus
	var execErr error

	switch req.Action {
	case "submit":
		_, execErr = database.DB.Exec("UPDATE disposal_forms SET disposal_status = ?, registered_at = CURRENT_TIMESTAMP WHERE id = ?", newStatus, req.FormID)

	case "supplement":
		if req.DisposalResult == "" {
			handleFormError(c, http.StatusBadRequest, req.FormID, req.Action, oldStatus, oldStatus, "请填写补正内容", req.Remark, req.SourcePage, user)
			return
		}
		_, execErr = database.DB.Exec("UPDATE disposal_forms SET disposal_plan = ?, disposal_status = ? WHERE id = ?",
			req.DisposalResult, newStatus, req.FormID)

	case "process":
		_, execErr = database.DB.Exec("UPDATE disposal_forms SET disposal_status = ?, processed_by = ?, processed_at = CURRENT_TIMESTAMP WHERE id = ?",
			newStatus, user.UserID, req.FormID)

	case "request_supplement":
		if req.Remark == "" {
			handleFormError(c, http.StatusBadRequest, req.FormID, req.Action, oldStatus, oldStatus, "请填写补正要求备注", req.Remark, req.SourcePage, user)
			return
		}
		abnVal := req.Remark
		if req.AbnormalReason != "" {
			abnVal = req.AbnormalReason
		}
		_, execErr = database.DB.Exec("UPDATE disposal_forms SET disposal_status = ?, abnormal_reason = ? WHERE id = ?",
			newStatus, abnVal, req.FormID)

	case "abnormal":
		if req.ReasonDetail == "" || req.ReasonType == "" {
			handleFormError(c, http.StatusBadRequest, req.FormID, req.Action, oldStatus, oldStatus, "请选择异常类型并填写异常详情", req.Remark, req.SourcePage, user)
			return
		}
		_, execErr = database.DB.Exec("UPDATE disposal_forms SET disposal_status = ?, abnormal_reason = ? WHERE id = ?",
			newStatus, req.AbnormalReason, req.FormID)
		if execErr == nil {
			database.DB.Exec(`INSERT INTO abnormal_reasons (form_id, reason_type, reason_detail, reported_by)
				VALUES (?, ?, ?, ?)`, req.FormID, req.ReasonType, req.ReasonDetail, user.UserID)
		}

	case "complete":
		if req.DisposalResult == "" {
			handleFormError(c, http.StatusBadRequest, req.FormID, req.Action, oldStatus, oldStatus, "请填写处置结果", req.Remark, req.SourcePage, user)
			return
		}
		_, execErr = database.DB.Exec("UPDATE disposal_forms SET disposal_status = ?, disposal_result = ?, evidence_links = ?, processed_at = CURRENT_TIMESTAMP WHERE id = ?",
			newStatus, req.DisposalResult, req.EvidenceLinks, req.FormID)

	case "review":
		_, execErr = database.DB.Exec("UPDATE disposal_forms SET disposal_status = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP, archived_at = CURRENT_TIMESTAMP WHERE id = ?",
			newStatus, user.UserID, req.FormID)
	}

	if execErr != nil {
		handleFormError(c, http.StatusInternalServerError, req.FormID, req.Action, oldStatus, oldStatus, "处理失败: "+execErr.Error(), req.Remark, req.SourcePage, user)
		return
	}

	formID64 := int64(req.FormID)
	logFormAudit(formID64, "form", req.FormID, req.Action, oldStatus, newStatus, oldStatus, newStatus, user, req.Remark, req.SourcePage)
	logProcessingRecord(formID64, req.Action, req.Remark, oldStatus, newStatus, user)

	var remarkID int64
	if req.Remark != "" {
		res, _ := database.DB.Exec(`INSERT INTO audit_remarks (form_id, remark, remarked_by) VALUES (?, ?, ?)`,
			req.FormID, req.Remark, user.UserID)
		remarkID, _ = res.LastInsertId()
	}

	c.JSON(http.StatusOK, gin.H{
		"status":          "success",
		"form_id":         req.FormID,
		"new_status":      newStatus,
		"old_status":      oldStatus,
		"action":          req.Action,
		"label":           rule.Label,
		"source_page":     req.SourcePage,
		"fail_reason":     nil,
		"audit_remark":    req.Remark,
		"audit_remark_id": remarkID,
		"operator_name":   user.RealName,
		"operator_role":   user.Role,
		"message":         "处理成功",
	})
}

func BatchProcessForms(c *gin.Context) {
	var req models.BatchOperationRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误"})
		return
	}
	if len(req.FormIDs) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请选择处置单"})
		return
	}

	rule, ok := batchActionRules[req.Action]
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"error": "未知批量操作: " + req.Action})
		return
	}

	user := middleware.GetUser(c)
	if !checkRole(user.Role, rule.AllowedRoles) {
		c.JSON(http.StatusForbidden, gin.H{"error": "权限不足：该批量操作需要角色 " + strings.Join(rule.AllowedRoles, "/")})
		return
	}

	successCount := 0
	results := make([]map[string]interface{}, 0)

	for _, fid := range req.FormIDs {
		var oldStatus string
		database.DB.QueryRow("SELECT disposal_status FROM disposal_forms WHERE id = ?", fid).Scan(&oldStatus)
		if oldStatus == "" {
			results = append(results, map[string]interface{}{
				"form_id":     fid,
				"status":      "failed",
				"new_status":  "",
				"old_status":  "",
				"fail_reason": "处置单不存在",
			})
			continue
		}

		if req.Action == "mark_month_end" {
			database.DB.Exec("UPDATE disposal_forms SET is_month_end_queue = 1 WHERE id = ?", fid)
			formID64 := int64(fid)
			logFormAudit(formID64, "form", fid, "mark_month_end", oldStatus, oldStatus, "", "1", user, req.Remark, req.SourcePage)
			logProcessingRecord(formID64, "mark_month_end", req.Remark, oldStatus, oldStatus, user)
			successCount++
			results = append(results, map[string]interface{}{
				"form_id":     fid,
				"status":      "success",
				"new_status":  oldStatus,
				"old_status":  oldStatus,
				"fail_reason": nil,
				"label":       "加入月底队列",
			})
			continue
		}

		newStatus := rule.ToStatus
		if !containsStr(oldStatus, rule.AllowedFrom) {
			results = append(results, map[string]interface{}{
				"form_id":     fid,
				"status":      "failed",
				"new_status":  oldStatus,
				"old_status":  oldStatus,
				"fail_reason": fmt.Sprintf("当前状态「%s」不允许执行此操作", oldStatus),
			})
			continue
		}

		var err error
		switch req.Action {
		case "batch_archive":
			_, err = database.DB.Exec("UPDATE disposal_forms SET disposal_status = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP, archived_at = CURRENT_TIMESTAMP WHERE id = ?",
				newStatus, user.UserID, fid)
		case "batch_process":
			_, err = database.DB.Exec("UPDATE disposal_forms SET disposal_status = ?, processed_by = ?, processed_at = CURRENT_TIMESTAMP WHERE id = ?",
				newStatus, user.UserID, fid)
		case "batch_submit":
			_, err = database.DB.Exec("UPDATE disposal_forms SET disposal_status = ?, registered_at = CURRENT_TIMESTAMP WHERE id = ?",
				newStatus, fid)
		}

		if err != nil {
			results = append(results, map[string]interface{}{
				"form_id":     fid,
				"status":      "failed",
				"new_status":  oldStatus,
				"old_status":  oldStatus,
				"fail_reason": err.Error(),
			})
			continue
		}

		formID64 := int64(fid)
		logFormAudit(formID64, "form", fid, req.Action, oldStatus, newStatus, oldStatus, newStatus, user, req.Remark, req.SourcePage)
		logProcessingRecord(formID64, req.Action, req.Remark, oldStatus, newStatus, user)
		if req.Remark != "" {
			database.DB.Exec(`INSERT INTO audit_remarks (form_id, remark, remarked_by) VALUES (?, ?, ?)`,
				fid, req.Remark, user.UserID)
		}
		successCount++
		results = append(results, map[string]interface{}{
			"form_id":      fid,
			"status":       "success",
			"new_status":   newStatus,
			"old_status":   oldStatus,
			"fail_reason":  nil,
			"audit_remark": req.Remark,
		})
	}

	failedCount := 0
	for _, r := range results {
		if r["status"] == "failed" {
			failedCount++
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"status":        "ok",
		"action":        req.Action,
		"source_page":   req.SourcePage,
		"success_count": successCount,
		"failed_count":  failedCount,
		"results":       results,
		"operator_name": user.RealName,
		"operator_role": user.Role,
	})
}

func GetStats(c *gin.Context) {
	var s models.StatsResponse
	rows := [][2]interface{}{
		{"SELECT COUNT(*) FROM disposal_forms", &s.TotalForms},
		{"SELECT COUNT(*) FROM disposal_forms WHERE disposal_status = 'draft'", &s.DraftCount},
		{"SELECT COUNT(*) FROM disposal_forms WHERE disposal_status = 'submitted'", &s.SubmittedCount},
		{"SELECT COUNT(*) FROM disposal_forms WHERE disposal_status = 'processing'", &s.ProcessingCount},
		{"SELECT COUNT(*) FROM disposal_forms WHERE disposal_status = 'completed'", &s.CompletedCount},
		{"SELECT COUNT(*) FROM disposal_forms WHERE disposal_status = 'archived'", &s.ArchivedCount},
		{"SELECT COUNT(*) FROM disposal_forms WHERE disposal_status = 'abnormal'", &s.AbnormalCount},
		{"SELECT COUNT(*) FROM disposal_forms WHERE risk_level IN ('high')", &s.HighRiskCount},
		{"SELECT COUNT(*) FROM disposal_forms WHERE risk_level IN ('critical')", &s.CriticalRiskCount},
		{"SELECT COUNT(*) FROM disposal_forms WHERE is_month_end_queue = 1", &s.MonthEndQueueCount},
		{"SELECT COUNT(*) FROM disposal_forms WHERE deadline < CURRENT_TIMESTAMP AND disposal_status NOT IN ('archived', 'completed')", &s.OverdueCount},
	}
	for _, r := range rows {
		database.DB.QueryRow(r[0].(string)).Scan(r[1])
	}
	c.JSON(http.StatusOK, s)
}

func GetMonthEndQueue(c *gin.Context) {
	person := c.Query("person")
	risk := c.Query("risk_level")

	query := `SELECT id, form_no, title, risk_level, responsible_person, deadline, disposal_status
		FROM disposal_forms WHERE is_month_end_queue = 1`
	args := []interface{}{}
	if person != "" {
		query += " AND responsible_person LIKE ?"
		args = append(args, "%"+person+"%")
	}
	if risk != "" {
		query += " AND risk_level = ?"
		args = append(args, risk)
	}
	query += " ORDER BY deadline ASC"

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}
	defer rows.Close()

	var list []models.MonthEndQueueItem
	now := time.Now()
	for rows.Next() {
		var item models.MonthEndQueueItem
		var deadlineStr string
		rows.Scan(&item.FormID, &item.FormNo, &item.Title, &item.RiskLevel,
			&item.ResponsiblePerson, &deadlineStr, &item.DisposalStatus)
		item.Deadline = deadlineStr

		dl, parseErr := time.Parse("2006-01-02 15:04:05", deadlineStr)
		if parseErr != nil {
			dl, _ = time.Parse(time.RFC3339, deadlineStr)
		}
		if !dl.IsZero() {
			diff := dl.Sub(now)
			item.DaysRemaining = int(diff.Hours() / 24)
			item.IsOverdue = diff < 0
		}

		list = append(list, item)
	}
	c.JSON(http.StatusOK, gin.H{"data": ifNil(list), "total": len(list)})
}

func AddAttachment(c *gin.Context) {
	formID, _ := strconv.Atoi(c.PostForm("form_id"))
	fileName := c.PostForm("file_name")
	fileType := c.PostForm("file_type")
	relatedType := c.PostForm("related_type")
	relatedID, _ := strconv.Atoi(c.PostForm("related_id"))
	if relatedType == "" {
		relatedType = "form"
	}
	if relatedID == 0 {
		relatedID = formID
	}

	user := middleware.GetUser(c)
	if formID == 0 || fileName == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数不完整"})
		return
	}

	res, err := database.DB.Exec(`INSERT INTO attachments
		(form_id, related_type, related_id, file_name, file_path, file_size, file_type, uploaded_by)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		formID, relatedType, relatedID, fileName, "/uploads/"+fileName, 0, fileType, user.UserID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建失败: " + err.Error()})
		return
	}
	id, _ := res.LastInsertId()
	c.JSON(http.StatusOK, gin.H{"id": id})
}

func ListAuditTrails(c *gin.Context) {
	formID := c.Query("form_id")
	query := `SELECT id, form_id, related_type, related_id, operation,
		COALESCE(old_value, ''), COALESCE(new_value, ''),
		COALESCE(status_from, ''), COALESCE(status_to, ''),
		COALESCE(operator_id, 0), COALESCE(operator_name, ''), COALESCE(operator_role, ''),
		COALESCE(remark, ''), COALESCE(source_page, 'list'), created_at
		FROM audit_trails WHERE 1=1`
	args := []interface{}{}
	if formID != "" {
		query += " AND form_id = ?"
		args = append(args, formID)
	}
	query += " ORDER BY created_at DESC LIMIT 500"

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}
	defer rows.Close()

	var list []models.AuditTrail
	for rows.Next() {
		var t models.AuditTrail
		rows.Scan(&t.ID, &t.FormID, &t.RelatedType, &t.RelatedID, &t.Operation, &t.OldValue, &t.NewValue,
			&t.StatusFrom, &t.StatusTo, &t.OperatorID, &t.OperatorName, &t.OperatorRole, &t.Remark, &t.SourcePage, &t.CreatedAt)
		list = append(list, t)
	}
	c.JSON(http.StatusOK, gin.H{"data": ifNil(list), "total": len(list)})
}
