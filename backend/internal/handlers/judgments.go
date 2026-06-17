package handlers

import (
	"database/sql"
	"net/http"

	"github.com/gin-gonic/gin"

	"pr-team-system/internal/database"
	"pr-team-system/internal/middleware"
	"pr-team-system/internal/models"
)

func ListJudgments(c *gin.Context) {
	status := c.Query("status")
	query := `SELECT j.id, j.judgment_no, j.clue_id, c.title, j.risk_level, j.involved_department,
		j.impact_scope, j.judgment_opinion, j.judgment_status, j.judged_by, COALESCE(u.real_name, ''), j.judged_at, j.created_at
		FROM risk_judgments j 
		LEFT JOIN sentiment_clues c ON j.clue_id = c.id
		LEFT JOIN users u ON j.judged_by = u.id WHERE 1=1`
	args := []interface{}{}
	if status != "" {
		query += " AND j.judgment_status = ?"
		args = append(args, status)
	}
	query += " ORDER BY j.created_at DESC"

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败: " + err.Error()})
		return
	}
	defer rows.Close()

	var list []models.RiskJudgment
	for rows.Next() {
		var j models.RiskJudgment
		rows.Scan(&j.ID, &j.JudgmentNo, &j.ClueID, &j.ClueTitle, &j.RiskLevel, &j.InvolvedDepartment,
			&j.ImpactScope, &j.JudgmentOpinion, &j.JudgmentStatus, &j.JudgedBy, &j.JudgedByName, &j.JudgedAt, &j.CreatedAt)
		list = append(list, j)
	}

	c.JSON(http.StatusOK, gin.H{"data": ifNil(list), "total": len(list)})
}

func GetJudgment(c *gin.Context) {
	id := c.Param("id")
	var j models.RiskJudgment
	err := database.DB.QueryRow(`SELECT j.id, j.judgment_no, j.clue_id, c.title, j.risk_level, j.involved_department,
		j.impact_scope, j.judgment_opinion, j.judgment_status, j.judged_by, COALESCE(u.real_name, ''), j.judged_at, j.created_at
		FROM risk_judgments j 
		LEFT JOIN sentiment_clues c ON j.clue_id = c.id
		LEFT JOIN users u ON j.judged_by = u.id WHERE j.id = ?`, id).Scan(
		&j.ID, &j.JudgmentNo, &j.ClueID, &j.ClueTitle, &j.RiskLevel, &j.InvolvedDepartment,
		&j.ImpactScope, &j.JudgmentOpinion, &j.JudgmentStatus, &j.JudgedBy, &j.JudgedByName, &j.JudgedAt, &j.CreatedAt)

	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "研判分级不存在"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}
	c.JSON(http.StatusOK, j)
}

func CreateJudgment(c *gin.Context) {
	var req models.CreateJudgmentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误: " + err.Error()})
		return
	}

	user := middleware.GetUser(c)
	judgmentNo := generateJudgmentNo()

	result, err := database.DB.Exec(`INSERT INTO risk_judgments
		(judgment_no, clue_id, risk_level, involved_department, impact_scope, judgment_opinion, judgment_status, judged_by, judged_at)
		VALUES (?, ?, ?, ?, ?, ?, 'confirmed', ?, CURRENT_TIMESTAMP)`,
		judgmentNo, req.ClueID, req.RiskLevel, req.InvolvedDepartment, req.ImpactScope, req.JudgmentOpinion, user.UserID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建失败: " + err.Error()})
		return
	}
	id, _ := result.LastInsertId()

	var clueID, formID int64
	formID = 0
	database.DB.QueryRow("SELECT clue_id FROM risk_judgments WHERE id = ?", id).Scan(&clueID)

	database.DB.Exec(`INSERT INTO audit_trails
		(form_id, related_type, related_id, operation, old_value, new_value, operator_id, operator_name, operator_role, remark)
		VALUES (?, 'judgment', ?, '创建研判分级', ?, ?, ?, ?, ?, '风险等级: ' || ?)`,
		formID, id, "", req.RiskLevel, user.UserID, user.RealName, user.Role, req.RiskLevel)

	c.JSON(http.StatusOK, gin.H{"id": id, "judgment_no": judgmentNo})
}

func UpdateJudgmentStatus(c *gin.Context) {
	id := c.Param("id")
	var body struct {
		Status string `json:"status" binding:"required"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误"})
		return
	}

	var oldStatus string
	database.DB.QueryRow("SELECT judgment_status FROM risk_judgments WHERE id = ?", id).Scan(&oldStatus)

	_, err := database.DB.Exec("UPDATE risk_judgments SET judgment_status = ? WHERE id = ?", body.Status, id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新失败"})
		return
	}

	user := middleware.GetUser(c)
	var clueID int64
	database.DB.QueryRow("SELECT clue_id FROM risk_judgments WHERE id = ?", id).Scan(&clueID)

	database.DB.Exec(`INSERT INTO audit_trails
		(form_id, related_type, related_id, operation, status_from, status_to, operator_id, operator_name, operator_role, remark)
		VALUES (?, 'judgment', ?, '研判状态变更', ?, ?, ?, ?, ?, '研判状态')`,
		0, id, oldStatus, body.Status, user.UserID, user.RealName, user.Role)

	c.JSON(http.StatusOK, gin.H{"message": "更新成功"})
}
