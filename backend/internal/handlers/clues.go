package handlers

import (
	"database/sql"
	"fmt"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"pr-team-system/internal/database"
	"pr-team-system/internal/middleware"
	"pr-team-system/internal/models"
)

func generateClueNo() string {
	var maxNo int
	database.DB.QueryRow("SELECT COALESCE(MAX(CAST(SUBSTR(clue_no, 12) AS INTEGER)), 0) FROM sentiment_clues WHERE clue_no LIKE 'CL-' || strftime('%Y-%m', 'now') || '-%'").Scan(&maxNo)
	now := time.Now()
	return fmt.Sprintf("CL-%04d-%02d-%03d", now.Year(), now.Month(), maxNo+1)
}

func generateJudgmentNo() string {
	var maxNo int
	database.DB.QueryRow("SELECT COALESCE(MAX(CAST(SUBSTR(judgment_no, 12) AS INTEGER)), 0) FROM risk_judgments WHERE judgment_no LIKE 'RJ-' || strftime('%Y-%m', 'now') || '-%'").Scan(&maxNo)
	now := time.Now()
	return fmt.Sprintf("RJ-%04d-%02d-%03d", now.Year(), now.Month(), maxNo+1)
}

func generateFormNo() string {
	var maxNo int
	database.DB.QueryRow("SELECT COALESCE(MAX(CAST(SUBSTR(form_no, 12) AS INTEGER)), 0) FROM disposal_forms WHERE form_no LIKE 'DF-' || strftime('%Y-%m', 'now') || '-%'").Scan(&maxNo)
	now := time.Now()
	return fmt.Sprintf("DF-%04d-%02d-%03d", now.Year(), now.Month(), maxNo+1)
}

func ListClues(c *gin.Context) {
	status := c.Query("status")
	query := `SELECT c.id, c.clue_no, c.title, c.source_platform, c.source_url, c.summary, 
		c.clue_status, c.reported_by, COALESCE(u.real_name, ''), c.reported_at, c.created_at 
		FROM sentiment_clues c LEFT JOIN users u ON c.reported_by = u.id WHERE 1=1`
	args := []interface{}{}

	if status != "" {
		query += " AND c.clue_status = ?"
		args = append(args, status)
	}
	query += " ORDER BY c.created_at DESC"

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败: " + err.Error()})
		return
	}
	defer rows.Close()

	var clues []models.SentimentClue
	for rows.Next() {
		var c models.SentimentClue
		rows.Scan(&c.ID, &c.ClueNo, &c.Title, &c.SourcePlatform, &c.SourceURL,
			&c.Summary, &c.ClueStatus, &c.ReportedBy, &c.ReportedByName, &c.ReportedAt, &c.CreatedAt)
		clues = append(clues, c)
	}

	c.JSON(http.StatusOK, gin.H{"data": ifNil(clues), "total": len(clues)})
}

func GetClue(c *gin.Context) {
	id := c.Param("id")
	var clue models.SentimentClue
	err := database.DB.QueryRow(`SELECT c.id, c.clue_no, c.title, c.source_platform, c.source_url, c.summary,
		c.clue_status, c.reported_by, COALESCE(u.real_name, ''), c.reported_at, c.created_at
		FROM sentiment_clues c LEFT JOIN users u ON c.reported_by = u.id WHERE c.id = ?`, id).Scan(
		&clue.ID, &clue.ClueNo, &clue.Title, &clue.SourcePlatform, &clue.SourceURL,
		&clue.Summary, &clue.ClueStatus, &clue.ReportedBy, &clue.ReportedByName, &clue.ReportedAt, &clue.CreatedAt)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "舆情线索不存在"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}

	var judgments []models.RiskJudgment
	rows, _ := database.DB.Query(`SELECT j.id, j.judgment_no, j.clue_id, j.risk_level, j.involved_department,
		j.impact_scope, j.judgment_opinion, j.judgment_status, j.judged_by, COALESCE(u.real_name, ''), j.judged_at, j.created_at
		FROM risk_judgments j LEFT JOIN users u ON j.judged_by = u.id WHERE j.clue_id = ? ORDER BY j.created_at DESC`, id)
	if rows != nil {
		defer rows.Close()
		for rows.Next() {
			var j models.RiskJudgment
			rows.Scan(&j.ID, &j.JudgmentNo, &j.ClueID, &j.RiskLevel, &j.InvolvedDepartment,
				&j.ImpactScope, &j.JudgmentOpinion, &j.JudgmentStatus, &j.JudgedBy, &j.JudgedByName, &j.JudgedAt, &j.CreatedAt)
			judgments = append(judgments, j)
		}
	}

	var forms []models.DisposalForm
	rows2, _ := database.DB.Query(`SELECT f.id, f.form_no, f.clue_id, f.judgment_id, f.title, f.risk_level, f.responsible_person,
		f.deadline, f.disposal_status, f.disposal_plan, f.disposal_result, f.evidence_links, f.abnormal_reason,
		f.is_month_end_queue, f.registered_by, COALESCE(ru.real_name, ''), f.registered_at,
		f.processed_by, COALESCE(pu.real_name, ''), f.processed_at,
		f.reviewed_by, COALESCE(rvu.real_name, ''), f.reviewed_at, f.archived_at, f.created_at
		FROM disposal_forms f
		LEFT JOIN users ru ON f.registered_by = ru.id
		LEFT JOIN users pu ON f.processed_by = pu.id
		LEFT JOIN users rvu ON f.reviewed_by = rvu.id
		WHERE f.clue_id = ? ORDER BY f.created_at DESC`, id)
	if rows2 != nil {
		defer rows2.Close()
		for rows2.Next() {
			var f models.DisposalForm
			rows2.Scan(&f.ID, &f.FormNo, &f.ClueID, &f.JudgmentID, &f.Title, &f.RiskLevel, &f.ResponsiblePerson,
				&f.Deadline, &f.DisposalStatus, &f.DisposalPlan, &f.DisposalResult, &f.EvidenceLinks, &f.AbnormalReason,
				&f.IsMonthEndQueue, &f.RegisteredBy, &f.RegisteredByName, &f.RegisteredAt,
				&f.ProcessedBy, &f.ProcessedByName, &f.ProcessedAt,
				&f.ReviewedBy, &f.ReviewedByName, &f.ReviewedAt, &f.ArchivedAt, &f.CreatedAt)
			forms = append(forms, f)
		}
	}

	var attachments []models.Attachment
	rows3, _ := database.DB.Query(`SELECT a.id, COALESCE(a.form_id, 0), COALESCE(a.related_type, 'clue'), COALESCE(a.related_id, 0), 
		a.file_name, COALESCE(a.file_path, ''), COALESCE(a.file_size, 0), COALESCE(a.file_type, ''),
		a.uploaded_by, COALESCE(u.real_name, ''), a.created_at
		FROM attachments a LEFT JOIN users u ON a.uploaded_by = u.id 
		WHERE a.related_type = 'clue' AND a.related_id = ? ORDER BY a.created_at DESC`, id)
	if rows3 != nil {
		defer rows3.Close()
		for rows3.Next() {
			var a models.Attachment
			rows3.Scan(&a.ID, &a.FormID, &a.RelatedType, &a.RelatedID,
				&a.FileName, &a.FilePath, &a.FileSize, &a.FileType,
				&a.UploadedBy, &a.UploadedByName, &a.CreatedAt)
			attachments = append(attachments, a)
		}
	}

	var trails []models.AuditTrail
	rows4, _ := database.DB.Query(`SELECT id, COALESCE(form_id,0), related_type, related_id, operation, COALESCE(status_from,''), COALESCE(status_to,''),
		operator_id, COALESCE(operator_name,''), COALESCE(operator_role,''), COALESCE(remark,''), COALESCE(source_page,'list'), created_at
		FROM audit_trails WHERE related_type = 'clue' AND related_id = ? ORDER BY created_at DESC`, id)
	if rows4 != nil {
		defer rows4.Close()
		for rows4.Next() {
			var t models.AuditTrail
			rows4.Scan(&t.ID, &t.FormID, &t.RelatedType, &t.RelatedID, &t.Operation, &t.StatusFrom, &t.StatusTo,
				&t.OperatorID, &t.OperatorName, &t.OperatorRole, &t.Remark, &t.SourcePage, &t.CreatedAt)
			trails = append(trails, t)
		}
	}

	c.JSON(http.StatusOK, gin.H{"clue": clue, "judgments": ifNil(judgments), "forms": ifNil(forms), "attachments": ifNil(attachments), "audit_trails": ifNil(trails)})
}

func CreateClue(c *gin.Context) {
	var req models.CreateClueRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误: " + err.Error()})
		return
	}

	user := middleware.GetUser(c)
	clueNo := generateClueNo()

	result, err := database.DB.Exec(`INSERT INTO sentiment_clues 
		(clue_no, title, source_platform, source_url, summary, clue_status, reported_by)
		VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
		clueNo, req.Title, req.SourcePlatform, req.SourceURL, req.Summary, user.UserID)

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建失败: " + err.Error()})
		return
	}
	id, _ := result.LastInsertId()

	c.JSON(http.StatusOK, gin.H{"id": id, "clue_no": clueNo})
}

func UpdateClueStatus(c *gin.Context) {
	id := c.Param("id")
	var body struct {
		Status string `json:"status" binding:"required"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误"})
		return
	}

	var oldStatus string
	database.DB.QueryRow("SELECT clue_status FROM sentiment_clues WHERE id = ?", id).Scan(&oldStatus)

	_, err := database.DB.Exec("UPDATE sentiment_clues SET clue_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
		body.Status, id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新失败"})
		return
	}

	user := middleware.GetUser(c)
	database.DB.Exec(`INSERT INTO audit_trails 
		(form_id, related_type, related_id, operation, status_from, status_to, operator_id, operator_name, operator_role, remark)
		VALUES (?, 'clue', ?, '线索状态变更', ?, ?, ?, ?, ?, '状态变更')`,
		0, id, oldStatus, body.Status, user.UserID, user.RealName, user.Role)

	c.JSON(http.StatusOK, gin.H{"message": "状态更新成功"})
}
