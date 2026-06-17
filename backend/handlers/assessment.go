package handlers

import (
	"fmt"
	"k12-assessment/models"
	"k12-assessment/utils"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type CreateAssessmentRequest struct {
	StudentName    string  `json:"student_name" binding:"required"`
	StudentID      string  `json:"student_id" binding:"required"`
	Grade          string  `json:"grade" binding:"required"`
	Subject        string  `json:"subject" binding:"required"`
	AssessmentName string  `json:"assessment_name" binding:"required"`
	AssessmentDate string  `json:"assessment_date" binding:"required"`
	DueDate        string  `json:"due_date" binding:"required"`
	Score          float64 `json:"score"`
	Suggestion     string  `json:"suggestion"`
}

type UpdateAssessmentRequest struct {
	StudentName    string  `json:"student_name"`
	StudentID      string  `json:"student_id"`
	Grade          string  `json:"grade"`
	Subject        string  `json:"subject"`
	AssessmentName string  `json:"assessment_name"`
	AssessmentDate string  `json:"assessment_date"`
	DueDate        string  `json:"due_date"`
	Score          float64 `json:"score"`
	Suggestion     string  `json:"suggestion"`
	CorrectionNote string  `json:"correction_note"`
}

type HandleAssessmentRequest struct {
	Action         string  `json:"action" binding:"required"`
	Score          float64 `json:"score"`
	Suggestion     string  `json:"suggestion"`
	Remark         string  `json:"remark"`
	AbnormalReason string  `json:"abnormal_reason"`
}

type BatchHandleRequest struct {
	IDs    []uint `json:"ids" binding:"required"`
	Action string `json:"action" binding:"required"`
	Remark string `json:"remark"`
}

func GetAssessments(c *gin.Context) {
	signStatus := c.Query("sign_status")
	status := c.Query("status")
	grade := c.Query("grade")
	subject := c.Query("subject")
	keyword := c.Query("keyword")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "10"))

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 10
	}

	db := utils.DB.Model(&models.Assessment{})

	if signStatus != "" {
		db = db.Where("sign_status = ?", signStatus)
	}
	if status != "" {
		db = db.Where("status = ?", status)
	}
	if grade != "" {
		db = db.Where("grade = ?", grade)
	}
	if subject != "" {
		db = db.Where("subject = ?", subject)
	}
	if keyword != "" {
		db = db.Where("student_name LIKE ? OR student_id LIKE ? OR assessment_name LIKE ?",
			"%"+keyword+"%", "%"+keyword+"%", "%"+keyword+"%")
	}

	var total int64
	db.Count(&total)

	var assessments []models.Assessment
	offset := (page - 1) * pageSize
	db.Order("id DESC").Offset(offset).Limit(pageSize).Find(&assessments)

	c.JSON(http.StatusOK, gin.H{
		"items":     assessments,
		"total":     total,
		"page":      page,
		"page_size": pageSize,
	})
}

func GetAssessmentStats(c *gin.Context) {
	var toSignCount int64
	var abnormalCount int64
	var signedCount int64

	utils.DB.Model(&models.Assessment{}).Where("sign_status = ?", models.GroupToSign).Count(&toSignCount)
	utils.DB.Model(&models.Assessment{}).Where("sign_status = ?", models.GroupAbnormal).Count(&abnormalCount)
	utils.DB.Model(&models.Assessment{}).Where("sign_status = ?", models.GroupSigned).Count(&signedCount)

	var allCount int64
	utils.DB.Model(&models.Assessment{}).Count(&allCount)

	c.JSON(http.StatusOK, gin.H{
		"to_sign":  toSignCount,
		"abnormal": abnormalCount,
		"signed":   signedCount,
		"total":    allCount,
	})
}

func GetAssessmentDetail(c *gin.Context) {
	id := c.Param("id")

	var assessment models.Assessment
	if err := utils.DB.Preload("Attachments").Preload("Tracks", func(db *gorm.DB) *gorm.DB {
		return db.Order("created_at ASC")
	}).First(&assessment, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Assessment not found"})
		return
	}

	c.JSON(http.StatusOK, assessment)
}

func CreateAssessment(c *gin.Context) {
	userID, _ := c.Get("user_id")
	userName, _ := c.Get("name")

	var req CreateAssessmentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	assessment := models.Assessment{
		StudentName:    req.StudentName,
		StudentID:      req.StudentID,
		Grade:          req.Grade,
		Subject:        req.Subject,
		AssessmentName: req.AssessmentName,
		AssessmentDate: req.AssessmentDate,
		DueDate:        req.DueDate,
		Score:          req.Score,
		Suggestion:     req.Suggestion,
		Status:         models.StatusNormal,
		SignStatus:     models.GroupToSign,
		CreatedBy:      userID.(uint),
		CreatorName:    userName.(string),
	}

	if err := utils.DB.Create(&assessment).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create assessment"})
		return
	}

	track := models.ProcessTrack{
		AssessmentID: assessment.ID,
		Action:       "创建测评记录",
		OperatorID:   userID.(uint),
		OperatorName: userName.(string),
		OperatorRole: string(c.GetString("role")),
		Remark:       "教务老师创建测评记录",
		FromStatus:   "",
		ToStatus:     string(models.StatusNormal),
		CreatedAt:    time.Now(),
	}
	utils.DB.Create(&track)

	c.JSON(http.StatusOK, assessment)
}

func UpdateAssessment(c *gin.Context) {
	userID, _ := c.Get("user_id")
	userName, _ := c.Get("name")
	userRole := c.GetString("role")

	id := c.Param("id")

	var assessment models.Assessment
	if err := utils.DB.First(&assessment, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Assessment not found"})
		return
	}

	var req UpdateAssessmentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	fromStatus := assessment.Status

	if req.StudentName != "" {
		assessment.StudentName = req.StudentName
	}
	if req.StudentID != "" {
		assessment.StudentID = req.StudentID
	}
	if req.Grade != "" {
		assessment.Grade = req.Grade
	}
	if req.Subject != "" {
		assessment.Subject = req.Subject
	}
	if req.AssessmentName != "" {
		assessment.AssessmentName = req.AssessmentName
	}
	if req.AssessmentDate != "" {
		assessment.AssessmentDate = req.AssessmentDate
	}
	if req.DueDate != "" {
		assessment.DueDate = req.DueDate
	}
	if req.Score > 0 {
		assessment.Score = req.Score
	}
	if req.Suggestion != "" {
		assessment.Suggestion = req.Suggestion
	}

	if userRole == string(models.RoleTeacher) && assessment.Status == models.StatusReturned {
		assessment.Status = models.StatusNormal
		assessment.SignStatus = models.GroupToSign
		assessment.CorrectionNote = req.CorrectionNote
	}

	if err := utils.DB.Save(&assessment).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update assessment"})
		return
	}

	action := "补正测评记录"
	if userRole != string(models.RoleTeacher) {
		action = "更新测评记录"
	}

	track := models.ProcessTrack{
		AssessmentID: assessment.ID,
		Action:       action,
		OperatorID:   userID.(uint),
		OperatorName: userName.(string),
		OperatorRole: userRole,
		Remark:       req.CorrectionNote,
		FromStatus:   string(fromStatus),
		ToStatus:     string(assessment.Status),
		CreatedAt:    time.Now(),
	}
	utils.DB.Create(&track)

	c.JSON(http.StatusOK, assessment)
}

func HandleAssessment(c *gin.Context) {
	userID, _ := c.Get("user_id")
	userName, _ := c.Get("name")
	userRole := c.GetString("role")

	id := c.Param("id")

	var assessment models.Assessment
	if err := utils.DB.First(&assessment, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Assessment not found"})
		return
	}

	var req HandleAssessmentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	fromStatus := assessment.Status
	fromSignStatus := assessment.SignStatus

	switch req.Action {
	case "approve":
		if userRole == string(models.RoleHomeroom) {
			if assessment.Status == models.StatusOverdue {
				c.JSON(http.StatusBadRequest, gin.H{"error": "逾期单据不能直接处理，请先联系教务老师"})
				return
			}
			if assessment.Suggestion == "" {
				c.JSON(http.StatusBadRequest, gin.H{"error": "学习建议不能为空"})
				return
			}
			assessment.Status = models.StatusCompleted
			assessment.HandlerID = userID.(uint)
			assessment.HandlerName = userName.(string)
			now := time.Now()
			assessment.HandledAt = &now
		} else if userRole == string(models.RolePrincipal) {
			if assessment.Status != models.StatusCompleted {
				c.JSON(http.StatusBadRequest, gin.H{"error": "只有已完成的记录才能复核"})
				return
			}
			assessment.SignStatus = models.GroupSigned
			assessment.ReviewerID = userID.(uint)
			assessment.ReviewerName = userName.(string)
			now := time.Now()
			assessment.ReviewedAt = &now
		}

	case "return":
		if userRole == string(models.RoleHomeroom) {
			assessment.Status = models.StatusReturned
			assessment.SignStatus = models.GroupAbnormal
			assessment.AbnormalReason = req.AbnormalReason
			assessment.HandlerID = userID.(uint)
			assessment.HandlerName = userName.(string)
		} else if userRole == string(models.RolePrincipal) {
			assessment.SignStatus = models.GroupAbnormal
			assessment.AbnormalReason = req.AbnormalReason
		}

	case "mark_lack":
		assessment.Status = models.StatusLackMaterial
		assessment.SignStatus = models.GroupAbnormal
		assessment.AbnormalReason = req.AbnormalReason

	case "mark_overdue":
		assessment.Status = models.StatusOverdue
		assessment.SignStatus = models.GroupAbnormal
		assessment.AbnormalReason = req.AbnormalReason

	default:
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid action"})
		return
	}

	if err := utils.DB.Save(&assessment).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to handle assessment"})
		return
	}

	actionName := getActionName(req.Action, userRole)
	track := models.ProcessTrack{
		AssessmentID: assessment.ID,
		Action:       actionName,
		OperatorID:   userID.(uint),
		OperatorName: userName.(string),
		OperatorRole: userRole,
		Remark:       req.Remark + " " + req.AbnormalReason,
		FromStatus:   string(fromStatus) + "/" + string(fromSignStatus),
		ToStatus:     string(assessment.Status) + "/" + string(assessment.SignStatus),
		CreatedAt:    time.Now(),
	}
	utils.DB.Create(&track)

	c.JSON(http.StatusOK, assessment)
}

func getActionName(action, role string) string {
	switch action {
	case "approve":
		if role == string(models.RoleHomeroom) {
			return "班主任审核通过"
		} else if role == string(models.RolePrincipal) {
			return "校长复核通过"
		}
	case "return":
		if role == string(models.RoleHomeroom) {
			return "班主任退回"
		} else if role == string(models.RolePrincipal) {
			return "校长退回"
		}
	case "mark_lack":
		return "标记缺料"
	case "mark_overdue":
		return "标记逾期"
	}
	return "处理"
}

func BatchHandleAssessments(c *gin.Context) {
	userID, _ := c.Get("user_id")
	userName, _ := c.Get("name")
	userRole := c.GetString("role")

	var req BatchHandleRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if len(req.IDs) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "No IDs provided"})
		return
	}

	results := make([]models.BatchResult, 0, len(req.IDs))

	for _, id := range req.IDs {
		result := models.BatchResult{ID: id, Success: false}

		var assessment models.Assessment
		if err := utils.DB.First(&assessment, id).Error; err != nil {
			result.Message = "记录不存在"
			results = append(results, result)
			continue
		}

		fromStatus := assessment.Status
		fromSignStatus := assessment.SignStatus

		switch req.Action {
		case "approve":
			if userRole == string(models.RoleHomeroom) {
				if assessment.Status == models.StatusOverdue {
					result.Message = "逾期单据不能批量放行"
					results = append(results, result)
					continue
				}
				if assessment.Suggestion == "" {
					result.Message = "学习建议不能为空"
					results = append(results, result)
					continue
				}
				if assessment.Status == models.StatusCompleted {
					result.Message = "已处理的记录无需重复处理"
					results = append(results, result)
					continue
				}
				assessment.Status = models.StatusCompleted
				assessment.HandlerID = userID.(uint)
				assessment.HandlerName = userName.(string)
				now := time.Now()
				assessment.HandledAt = &now
				result.Success = true
				result.Message = "处理成功"
			} else if userRole == string(models.RolePrincipal) {
				if assessment.Status != models.StatusCompleted {
					result.Message = "只有已完成的记录才能复核"
					results = append(results, result)
					continue
				}
				if assessment.SignStatus == models.GroupSigned {
					result.Message = "已复核的记录无需重复复核"
					results = append(results, result)
					continue
				}
				assessment.SignStatus = models.GroupSigned
				assessment.ReviewerID = userID.(uint)
				assessment.ReviewerName = userName.(string)
				now := time.Now()
				assessment.ReviewedAt = &now
				result.Success = true
				result.Message = "复核成功"
			} else {
				result.Message = "权限不足"
			}

		case "return":
			if userRole == string(models.RoleHomeroom) {
				if assessment.Status == models.StatusCompleted || assessment.Status == models.StatusReturned {
					result.Message = "当前状态不支持退回"
					results = append(results, result)
					continue
				}
				assessment.Status = models.StatusReturned
				assessment.SignStatus = models.GroupAbnormal
				assessment.AbnormalReason = req.Remark
				assessment.HandlerID = userID.(uint)
				assessment.HandlerName = userName.(string)
				result.Success = true
				result.Message = "退回成功"
			} else if userRole == string(models.RolePrincipal) {
				if assessment.SignStatus != models.GroupToSign {
					result.Message = "当前状态不支持退回"
					results = append(results, result)
					continue
				}
				assessment.SignStatus = models.GroupAbnormal
				assessment.AbnormalReason = req.Remark
				result.Success = true
				result.Message = "退回成功"
			} else {
				result.Message = "权限不足"
			}

		default:
			result.Message = fmt.Sprintf("不支持的动作: %s", req.Action)
		}

		if result.Success {
			if err := utils.DB.Save(&assessment).Error; err != nil {
				result.Success = false
				result.Message = "保存失败: " + err.Error()
			} else {
				actionName := getActionName(req.Action, userRole)
				track := models.ProcessTrack{
					AssessmentID: assessment.ID,
					Action:       actionName + "(批量)",
					OperatorID:   userID.(uint),
					OperatorName: userName.(string),
					OperatorRole: userRole,
					Remark:       req.Remark,
					FromStatus:   string(fromStatus) + "/" + string(fromSignStatus),
					ToStatus:     string(assessment.Status) + "/" + string(assessment.SignStatus),
					CreatedAt:    time.Now(),
				}
				utils.DB.Create(&track)
			}
		}

		results = append(results, result)
	}

	successCount := 0
	for _, r := range results {
		if r.Success {
			successCount++
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"results":       results,
		"total":         len(results),
		"success_count": successCount,
		"fail_count":    len(results) - successCount,
	})
}

func DeleteAssessment(c *gin.Context) {
	id := c.Param("id")

	var assessment models.Assessment
	if err := utils.DB.First(&assessment, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Assessment not found"})
		return
	}

	utils.DB.Delete(&assessment)
	c.JSON(http.StatusOK, gin.H{"message": "Deleted successfully"})
}
