package handlers

import (
	"database/sql"
	"log"
	"net/http"
	"strconv"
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
		COALESCE(remark, ''), created_at
		FROM audit_trails WHERE form_id = ? OR (related_type = 'form' AND related_id = ?)
		ORDER BY created_at DESC`, f.ID, f.ID)
	if trailRows != nil {
		defer trailRows.Close()
		for trailRows.Next() {
			var t models.AuditTrail
			trailRows.Scan(&t.ID, &t.FormID, &t.RelatedType, &t.RelatedID, &t.Operation, &t.OldValue, &t.NewValue,
				&t.StatusFrom, &t.StatusTo, &t.OperatorID, &t.OperatorName, &t.OperatorRole, &t.Remark, &t.CreatedAt)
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
	attRows, _ := database.DB.Query(`SELECT a.id, a.form_id, COALESCE(a.related_type, 'form'), COALESCE(a.related_id, 0),
		a.file_name, COALESCE(a.file_path, ''), COALESCE(a.file_size, 0), COALESCE(a.file_type, ''),
		COALESCE(a.uploaded_by, 0), COALESCE(u.real_name, ''), a.created_at
		FROM attachments a LEFT JOIN users u ON a.uploaded_by = u.id
		WHERE a.form_id = ? ORDER BY a.created_at DESC`, f.ID)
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
		"form":               f,
		"clue":               clue,
		"judgment":           judgment,
		"audit_trails":       ifNil(trails),
		"processing_records": ifNil(records),
		"abnormal_reasons":   ifNil(abnormals),
		"audit_remarks":      ifNil(remarks),
		"attachments":        ifNil(attachments),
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

func logFormAudit(formID int64, relatedType string, relatedID int, operation, fromStatus, toStatus, oldVal, newVal string, user *middleware.UserContext, remark string) {
	database.DB.Exec(`INSERT INTO audit_trails
		(form_id, related_type, related_id, operation, old_value, new_value, status_from, status_to, operator_id, operator_name, operator_role, remark)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		formID, relatedType, relatedID, operation, oldVal, newVal, fromStatus, toStatus,
		user.UserID, user.RealName, user.Role, remark)
}

func logProcessingRecord(formID int64, action, detail, fromStatus, toStatus string, user *middleware.UserContext) {
	database.DB.Exec(`INSERT INTO processing_records
		(form_id, action, action_detail, processed_by, from_status, to_status)
		VALUES (?, ?, ?, ?, ?, ?)`,
		formID, action, detail, user.UserID, fromStatus, toStatus)
}

func ProcessDisposalForm(c *gin.Context) {
	var req models.ProcessDisposalRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误: " + err.Error()})
		return
	}

	user := middleware.GetUser(c)
	var oldStatus string
	err := database.DB.QueryRow("SELECT disposal_status FROM disposal_forms WHERE id = ?", req.FormID).Scan(&oldStatus)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "处置单不存在"})
		return
	}

	newStatus := oldStatus
	var errMsg string

	switch req.Action {
	case "submit":
		if oldStatus != "draft" {
			errMsg = "只有草稿状态可以提交"
			break
		}
		newStatus = "submitted"
		_, err = database.DB.Exec("UPDATE disposal_forms SET disposal_status = ?, registered_at = CURRENT_TIMESTAMP WHERE id = ?", newStatus, req.FormID)

	case "supplement":
		if user.Role != "registrar" {
			errMsg = "只有登记员可以补正"
			break
		}
		if oldStatus != "supplementing" {
			errMsg = "只有补正中状态可以补正"
			break
		}
		newStatus = "submitted"
		_, err = database.DB.Exec("UPDATE disposal_forms SET disposal_plan = ?, disposal_status = ? WHERE id = ?",
			req.DisposalResult, newStatus, req.FormID)

	case "process":
		if user.Role != "auditor" {
			errMsg = "只有审核主管可以办理"
			break
		}
		if oldStatus != "submitted" {
			errMsg = "只有已提交状态可以办理"
			break
		}
		newStatus = "processing"
		_, err = database.DB.Exec("UPDATE disposal_forms SET disposal_status = ?, processed_by = ?, processed_at = CURRENT_TIMESTAMP WHERE id = ?",
			newStatus, user.UserID, req.FormID)

	case "request_supplement":
		if user.Role != "auditor" {
			errMsg = "只有审核主管可以要求补正"
			break
		}
		if oldStatus != "processing" {
			errMsg = "只有办理中状态可以要求补正"
			break
		}
		newStatus = "supplementing"
		if req.AbnormalReason != "" {
			_, err = database.DB.Exec("UPDATE disposal_forms SET disposal_status = ?, abnormal_reason = ? WHERE id = ?",
				newStatus, req.AbnormalReason, req.FormID)
		} else {
			_, err = database.DB.Exec("UPDATE disposal_forms SET disposal_status = ? WHERE id = ?", newStatus, req.FormID)
		}

	case "abnormal":
		if user.Role != "auditor" {
			errMsg = "只有审核主管可以标记异常"
			break
		}
		if oldStatus != "processing" && oldStatus != "submitted" {
			errMsg = "无法标记异常"
			break
		}
		newStatus = "abnormal"
		_, err = database.DB.Exec("UPDATE disposal_forms SET disposal_status = ?, abnormal_reason = ? WHERE id = ?",
			newStatus, req.AbnormalReason, req.FormID)
		if req.ReasonType != "" && req.ReasonDetail != "" {
			database.DB.Exec(`INSERT INTO abnormal_reasons (form_id, reason_type, reason_detail, reported_by)
				VALUES (?, ?, ?, ?)`, req.FormID, req.ReasonType, req.ReasonDetail, user.UserID)
		}

	case "complete":
		if user.Role != "auditor" {
			errMsg = "只有审核主管可以完成办理"
			break
		}
		if oldStatus != "processing" {
			errMsg = "只有办理中状态可以完成"
			break
		}
		newStatus = "completed"
		_, err = database.DB.Exec("UPDATE disposal_forms SET disposal_status = ?, disposal_result = ?, evidence_links = ?, processed_at = CURRENT_TIMESTAMP WHERE id = ?",
			newStatus, req.DisposalResult, req.EvidenceLinks, req.FormID)

	case "review":
		if user.Role != "reviewer" {
			errMsg = "只有复核负责人可以复核"
			break
		}
		if oldStatus != "completed" {
			errMsg = "只有已完成状态可以复核"
			break
		}
		newStatus = "archived"
		_, err = database.DB.Exec("UPDATE disposal_forms SET disposal_status = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP, archived_at = CURRENT_TIMESTAMP WHERE id = ?",
			newStatus, user.UserID, req.FormID)

	default:
		errMsg = "未知操作: " + req.Action
	}

	if errMsg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": errMsg})
		return
	}

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "处理失败: " + err.Error()})
		return
	}

	logFormAudit(int64(req.FormID), "form", req.FormID, req.Action, oldStatus, newStatus, oldStatus, newStatus, user, req.Remark)
	logProcessingRecord(int64(req.FormID), req.Action, req.Remark, oldStatus, newStatus, user)

	if req.Remark != "" {
		database.DB.Exec(`INSERT INTO audit_remarks (form_id, remark, remarked_by) VALUES (?, ?, ?)`,
			req.FormID, req.Remark, user.UserID)
	}

	c.JSON(http.StatusOK, gin.H{"message": "处理成功", "new_status": newStatus})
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

	user := middleware.GetUser(c)
	successCount := 0
	failList := []map[string]interface{}{}

	for _, fid := range req.FormIDs {
		var oldStatus string
		database.DB.QueryRow("SELECT disposal_status FROM disposal_forms WHERE id = ?", fid).Scan(&oldStatus)
		if oldStatus == "" {
			failList = append(failList, map[string]interface{}{"id": fid, "error": "不存在"})
			continue
		}

		newStatus := oldStatus
		canProcess := true

		switch req.Action {
		case "batch_archive":
			if user.Role != "reviewer" {
				canProcess = false
			}
			if oldStatus == "completed" {
				newStatus = "archived"
			} else if oldStatus != "archived" {
				canProcess = false
			}
		case "batch_process":
			if user.Role != "auditor" {
				canProcess = false
			}
			if oldStatus == "submitted" {
				newStatus = "processing"
			}
		case "batch_submit":
			if user.Role != "registrar" {
				canProcess = false
			}
			if oldStatus == "draft" {
				newStatus = "submitted"
			}
		case "mark_month_end":
			if oldStatus != "" {
				database.DB.Exec("UPDATE disposal_forms SET is_month_end_queue = 1 WHERE id = ?", fid)
				successCount++
				continue
			}
		}

		if !canProcess || newStatus == oldStatus {
			failList = append(failList, map[string]interface{}{"id": fid, "current_status": oldStatus, "error": "状态不允许或权限不足"})
			continue
		}

		var err error
		if req.Action == "batch_archive" {
			_, err = database.DB.Exec("UPDATE disposal_forms SET disposal_status = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP, archived_at = CURRENT_TIMESTAMP WHERE id = ?",
				newStatus, user.UserID, fid)
		} else if req.Action == "batch_process" {
			_, err = database.DB.Exec("UPDATE disposal_forms SET disposal_status = ?, processed_by = ?, processed_at = CURRENT_TIMESTAMP WHERE id = ?",
				newStatus, user.UserID, fid)
		} else {
			_, err = database.DB.Exec("UPDATE disposal_forms SET disposal_status = ? WHERE id = ?", newStatus, fid)
		}

		if err != nil {
			failList = append(failList, map[string]interface{}{"id": fid, "error": err.Error()})
		} else {
			successCount++
			logFormAudit(int64(fid), "form", fid, req.Action, oldStatus, newStatus, oldStatus, newStatus, user, req.Remark)
			logProcessingRecord(int64(fid), req.Action, req.Remark, oldStatus, newStatus, user)
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"success":      successCount,
		"failed":       len(failList),
		"fail_details": failList,
		"action":       req.Action,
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
		COALESCE(remark, ''), created_at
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
			&t.StatusFrom, &t.StatusTo, &t.OperatorID, &t.OperatorName, &t.OperatorRole, &t.Remark, &t.CreatedAt)
		list = append(list, t)
	}
	c.JSON(http.StatusOK, gin.H{"data": ifNil(list), "total": len(list)})
}
