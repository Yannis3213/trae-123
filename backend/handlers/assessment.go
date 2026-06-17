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

const (
	ErrCodeNotFound           = "NOT_FOUND"
	ErrCodePermission         = "PERMISSION_DENIED"
	ErrCodeInvalidStatus      = "INVALID_STATUS"
	ErrCodeOverdueBlocked     = "OVERDUE_BLOCKED"
	ErrCodeLackSuggestion     = "LACK_SUGGESTION"
	ErrCodeLackScore          = "LACK_SCORE"
	ErrCodeLackMaterial       = "LACK_MATERIAL"
	ErrCodeAlreadyProcessed   = "ALREADY_PROCESSED"
	ErrCodeAlreadyReviewed    = "ALREADY_REVIEWED"
	ErrCodeCannotReturn       = "CANNOT_RETURN"
	ErrCodeInvalidAction      = "INVALID_ACTION"
	ErrCodeCorrectionRequired = "CORRECTION_NOTE_REQUIRED"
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
	IDs            []uint  `json:"ids" binding:"required"`
	Action         string  `json:"action" binding:"required"`
	Remark         string  `json:"remark"`
	Score          float64 `json:"score"`
	Suggestion     string  `json:"suggestion"`
	AbnormalReason string  `json:"abnormal_reason"`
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
		AssessmentID:   assessment.ID,
		Action:         "创建测评记录",
		OperatorID:     userID.(uint),
		OperatorName:   userName.(string),
		OperatorRole:   string(c.GetString("role")),
		Remark:         "教务老师创建测评记录",
		FromStatus:     "",
		ToStatus:       string(models.StatusNormal) + "/" + string(models.GroupToSign),
		Score:          assessment.Score,
		Suggestion:     assessment.Suggestion,
		AbnormalReason: assessment.AbnormalReason,
		CorrectionNote: assessment.CorrectionNote,
		CreatedAt:      time.Now(),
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
		c.JSON(http.StatusNotFound, gin.H{"error": "记录不存在", "error_code": ErrCodeNotFound})
		return
	}

	var req UpdateAssessmentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error(), "error_code": "INVALID_PARAM"})
		return
	}

	fromStatus := assessment.Status
	fromSignStatus := assessment.SignStatus

	isCorrection := false
	if userRole == string(models.RoleTeacher) || userRole == string(models.RoleAdmin) {
		if assessment.Status == models.StatusReturned || assessment.Status == models.StatusLackMaterial {
			isCorrection = true
			if req.CorrectionNote == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"error":      "补正必须填写补正说明",
					"error_code": ErrCodeCorrectionRequired,
				})
				return
			}
			assessment.CorrectionNote = req.CorrectionNote
			assessment.Status = models.StatusNormal
			assessment.SignStatus = models.GroupToSign
			assessment.AbnormalReason = ""
		} else if assessment.Status == models.StatusOverdue {
			c.JSON(http.StatusBadRequest, gin.H{
				"error":      "逾期单据不能直接补正，请先联系班主任取消逾期标记",
				"error_code": ErrCodeOverdueBlocked,
			})
			return
		} else if assessment.Status == models.StatusCompleted || assessment.SignStatus == models.GroupSigned {
			c.JSON(http.StatusBadRequest, gin.H{
				"error":      "已处理/已复核的记录不能编辑",
				"error_code": ErrCodeAlreadyProcessed,
			})
			return
		}
	}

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

	if err := utils.DB.Save(&assessment).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "保存失败"})
		return
	}

	action := "更新测评记录"
	remark := ""
	if isCorrection {
		action = "教务补正测评记录"
		remark = "补正说明: " + req.CorrectionNote
	}

	track := models.ProcessTrack{
		AssessmentID:   assessment.ID,
		Action:         action,
		OperatorID:     userID.(uint),
		OperatorName:   userName.(string),
		OperatorRole:   userRole,
		Remark:         remark,
		FromStatus:     string(fromStatus) + "/" + string(fromSignStatus),
		ToStatus:       string(assessment.Status) + "/" + string(assessment.SignStatus),
		Score:          assessment.Score,
		Suggestion:     assessment.Suggestion,
		AbnormalReason: assessment.AbnormalReason,
		CorrectionNote: assessment.CorrectionNote,
		CreatedAt:      time.Now(),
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
		c.JSON(http.StatusNotFound, gin.H{"error": "记录不存在", "error_code": ErrCodeNotFound})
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
				c.JSON(http.StatusBadRequest, gin.H{
					"error":      "逾期单据不能直接处理，请先联系教务老师补正",
					"error_code": ErrCodeOverdueBlocked,
				})
				return
			}
			if assessment.Status == models.StatusCompleted {
				c.JSON(http.StatusBadRequest, gin.H{
					"error":      "已处理的记录无需重复处理",
					"error_code": ErrCodeAlreadyProcessed,
				})
				return
			}
			if assessment.SignStatus == models.GroupSigned {
				c.JSON(http.StatusBadRequest, gin.H{
					"error":      "已复核签收的记录不能再处理",
					"error_code": ErrCodeAlreadyReviewed,
				})
				return
			}

			scoreUpdated := req.Score > 0 && assessment.Score != req.Score
			suggestionUpdated := req.Suggestion != "" && assessment.Suggestion != req.Suggestion

			if scoreUpdated {
				assessment.Score = req.Score
			}
			if suggestionUpdated {
				assessment.Suggestion = req.Suggestion
			}
			if scoreUpdated || suggestionUpdated {
				utils.DB.Save(&assessment)
				updateRemark := ""
				if scoreUpdated {
					updateRemark += fmt.Sprintf("补录成绩%.1f分；", req.Score)
				}
				if suggestionUpdated {
					updateRemark += "补录学习建议；"
				}
				createTrack(assessment.ID, "补录成绩/建议",
					userID.(uint), userName.(string), userRole,
					updateRemark,
					assessment.Status, assessment.SignStatus,
					assessment.Status, assessment.SignStatus,
					assessment.Score, assessment.Suggestion,
					assessment.AbnormalReason, assessment.CorrectionNote)
			}

			if assessment.Score <= 0 {
				c.JSON(http.StatusBadRequest, gin.H{
					"error":      "成绩未录入，不能处理通过",
					"error_code": ErrCodeLackScore,
				})
				return
			}
			if assessment.Suggestion == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"error":      "学习建议不能为空",
					"error_code": ErrCodeLackSuggestion,
				})
				return
			}
			assessment.Status = models.StatusCompleted
			assessment.SignStatus = models.GroupToSign
			assessment.HandlerID = userID.(uint)
			assessment.HandlerName = userName.(string)
			now := time.Now()
			assessment.HandledAt = &now

		} else if userRole == string(models.RolePrincipal) {
			if assessment.Status != models.StatusCompleted {
				c.JSON(http.StatusBadRequest, gin.H{
					"error":      "只有班主任已完成的记录才能复核",
					"error_code": ErrCodeInvalidStatus,
				})
				return
			}
			if assessment.SignStatus == models.GroupSigned {
				c.JSON(http.StatusBadRequest, gin.H{
					"error":      "已复核的记录无需重复复核",
					"error_code": ErrCodeAlreadyReviewed,
				})
				return
			}
			assessment.SignStatus = models.GroupSigned
			assessment.ReviewerID = userID.(uint)
			assessment.ReviewerName = userName.(string)
			now := time.Now()
			assessment.ReviewedAt = &now
		} else {
			c.JSON(http.StatusForbidden, gin.H{
				"error":      "当前角色无审批权限",
				"error_code": ErrCodePermission,
			})
			return
		}

	case "return":
		if userRole == string(models.RoleHomeroom) {
			if assessment.Status == models.StatusCompleted || assessment.Status == models.StatusReturned {
				c.JSON(http.StatusBadRequest, gin.H{
					"error":      "已处理/已退回的记录不能再次退回",
					"error_code": ErrCodeCannotReturn,
				})
				return
			}
			if assessment.SignStatus == models.GroupSigned {
				c.JSON(http.StatusBadRequest, gin.H{
					"error":      "已复核签收的记录不能退回",
					"error_code": ErrCodeCannotReturn,
				})
				return
			}
			if req.AbnormalReason == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"error":      "退回必须填写异常原因",
					"error_code": "REASON_REQUIRED",
				})
				return
			}
			assessment.Status = models.StatusReturned
			assessment.SignStatus = models.GroupAbnormal
			assessment.AbnormalReason = req.AbnormalReason
			assessment.HandlerID = userID.(uint)
			assessment.HandlerName = userName.(string)
		} else if userRole == string(models.RolePrincipal) {
			if assessment.SignStatus != models.GroupToSign || assessment.Status != models.StatusCompleted {
				c.JSON(http.StatusBadRequest, gin.H{
					"error":      "只能退回班主任已处理待复核的记录",
					"error_code": ErrCodeCannotReturn,
				})
				return
			}
			if req.AbnormalReason == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"error":      "退回必须填写异常原因",
					"error_code": "REASON_REQUIRED",
				})
				return
			}
			assessment.SignStatus = models.GroupAbnormal
			assessment.Status = models.StatusReturned
			assessment.AbnormalReason = req.AbnormalReason
		} else {
			c.JSON(http.StatusForbidden, gin.H{
				"error":      "当前角色无退回权限",
				"error_code": ErrCodePermission,
			})
			return
		}

	case "mark_lack":
		if userRole != string(models.RoleHomeroom) && userRole != string(models.RoleAdmin) {
			c.JSON(http.StatusForbidden, gin.H{
				"error":      "仅班主任可标记缺料",
				"error_code": ErrCodePermission,
			})
			return
		}
		if assessment.SignStatus == models.GroupSigned {
			c.JSON(http.StatusBadRequest, gin.H{
				"error":      "已复核签收的记录不能标记缺料",
				"error_code": ErrCodeCannotReturn,
			})
			return
		}
		if req.AbnormalReason == "" {
			req.AbnormalReason = "缺少必要附件或资料"
		}
		assessment.Status = models.StatusLackMaterial
		assessment.SignStatus = models.GroupAbnormal
		assessment.AbnormalReason = req.AbnormalReason
		assessment.HandlerID = userID.(uint)
		assessment.HandlerName = userName.(string)

	case "mark_overdue":
		if userRole != string(models.RoleHomeroom) && userRole != string(models.RoleAdmin) {
			c.JSON(http.StatusForbidden, gin.H{
				"error":      "仅班主任可标记逾期",
				"error_code": ErrCodePermission,
			})
			return
		}
		if assessment.SignStatus == models.GroupSigned {
			c.JSON(http.StatusBadRequest, gin.H{
				"error":      "已复核签收的记录不能标记逾期",
				"error_code": ErrCodeCannotReturn,
			})
			return
		}
		if assessment.Status == models.StatusCompleted {
			c.JSON(http.StatusBadRequest, gin.H{
				"error":      "已处理的记录不能标记逾期",
				"error_code": ErrCodeCannotReturn,
			})
			return
		}
		if req.AbnormalReason == "" {
			req.AbnormalReason = "超过处理截止日期未完成办理"
		}
		assessment.Status = models.StatusOverdue
		assessment.SignStatus = models.GroupAbnormal
		assessment.AbnormalReason = req.AbnormalReason
		assessment.HandlerID = userID.(uint)
		assessment.HandlerName = userName.(string)

	default:
		c.JSON(http.StatusBadRequest, gin.H{
			"error":      fmt.Sprintf("不支持的动作: %s", req.Action),
			"error_code": ErrCodeInvalidAction,
		})
		return
	}

	if err := utils.DB.Save(&assessment).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "保存失败: " + err.Error()})
		return
	}

	actionName := getActionName(req.Action, userRole)
	remark := req.Remark
	if req.AbnormalReason != "" {
		if remark != "" {
			remark += " | "
		}
		remark += "异常原因: " + req.AbnormalReason
	}
	track := models.ProcessTrack{
		AssessmentID:   assessment.ID,
		Action:         actionName,
		OperatorID:     userID.(uint),
		OperatorName:   userName.(string),
		OperatorRole:   userRole,
		Remark:         remark,
		FromStatus:     string(fromStatus) + "/" + string(fromSignStatus),
		ToStatus:       string(assessment.Status) + "/" + string(assessment.SignStatus),
		Score:          assessment.Score,
		Suggestion:     assessment.Suggestion,
		AbnormalReason: assessment.AbnormalReason,
		CorrectionNote: assessment.CorrectionNote,
		CreatedAt:      time.Now(),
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
		c.JSON(http.StatusBadRequest, gin.H{"error": "请选择要处理的记录", "error_code": "EMPTY_BATCH"})
		return
	}

	results := make([]models.BatchResult, 0, len(req.IDs))

	for _, id := range req.IDs {
		result := models.BatchResult{
			ID:         id,
			Success:    false,
			FromStatus: "",
		}

		var assessment models.Assessment
		if err := utils.DB.First(&assessment, id).Error; err != nil {
			result.ErrorCode = ErrCodeNotFound
			result.Message = "记录不存在"
			result.Detail = "ID=" + fmt.Sprintf("%d", id) + " 的测评记录在数据库中找不到"
			results = append(results, result)
			continue
		}

		result.StudentName = assessment.StudentName
		result.StudentID = assessment.StudentID
		result.Assessment = assessment.AssessmentName
		result.FromStatus = string(assessment.Status) + "/" + string(assessment.SignStatus)

		fromStatus := assessment.Status
		fromSignStatus := assessment.SignStatus

		switch req.Action {
		case "approve":
			if userRole == string(models.RoleHomeroom) {
				if assessment.Status == models.StatusOverdue {
					result.ErrorCode = ErrCodeOverdueBlocked
					result.Message = "逾期单据不能批量放行"
					result.Detail = "请先联系教务老师补正后再处理"
					results = append(results, result)
					continue
				}
				if assessment.Status == models.StatusCompleted {
					result.ErrorCode = ErrCodeAlreadyProcessed
					result.Message = "已处理的记录无需重复处理"
					results = append(results, result)
					continue
				}
				if assessment.SignStatus == models.GroupSigned {
					result.ErrorCode = ErrCodeAlreadyReviewed
					result.Message = "已复核签收的记录不能再处理"
					results = append(results, result)
					continue
				}

				scoreUpdated := req.Score > 0 && assessment.Score != req.Score
				suggestionUpdated := req.Suggestion != "" && assessment.Suggestion != req.Suggestion

				if scoreUpdated {
					assessment.Score = req.Score
				}
				if suggestionUpdated {
					assessment.Suggestion = req.Suggestion
				}
				if scoreUpdated || suggestionUpdated {
					utils.DB.Save(&assessment)
					updateRemark := ""
					if scoreUpdated {
						updateRemark += fmt.Sprintf("批量补录成绩%.1f分；", req.Score)
					}
					if suggestionUpdated {
						updateRemark += "批量补录学习建议；"
					}
					createTrack(assessment.ID, "批量补录成绩/建议",
						userID.(uint), userName.(string), userRole,
						updateRemark,
						assessment.Status, assessment.SignStatus,
						assessment.Status, assessment.SignStatus,
						assessment.Score, assessment.Suggestion,
						assessment.AbnormalReason, assessment.CorrectionNote)
				}

				if assessment.Score <= 0 {
					result.ErrorCode = ErrCodeLackScore
					result.Message = "成绩未录入，不能处理通过"
					result.Detail = "请先录入测评成绩"
					results = append(results, result)
					continue
				}
				if assessment.Suggestion == "" {
					result.ErrorCode = ErrCodeLackSuggestion
					result.Message = "学习建议不能为空"
					result.Detail = "班主任处理前需要填写学习建议"
					results = append(results, result)
					continue
				}
				assessment.Status = models.StatusCompleted
				assessment.SignStatus = models.GroupToSign
				assessment.HandlerID = userID.(uint)
				assessment.HandlerName = userName.(string)
				now := time.Now()
				assessment.HandledAt = &now
				result.ToStatus = string(assessment.Status) + "/" + string(assessment.SignStatus)
				result.Success = true
				result.Message = "处理成功，成绩与建议完整"
			} else if userRole == string(models.RolePrincipal) {
				if assessment.Status != models.StatusCompleted {
					result.ErrorCode = ErrCodeInvalidStatus
					result.Message = "只有班主任已完成的记录才能复核"
					result.Detail = "当前状态=" + string(assessment.Status)
					results = append(results, result)
					continue
				}
				if assessment.SignStatus == models.GroupSigned {
					result.ErrorCode = ErrCodeAlreadyReviewed
					result.Message = "已复核的记录无需重复复核"
					results = append(results, result)
					continue
				}
				assessment.SignStatus = models.GroupSigned
				assessment.ReviewerID = userID.(uint)
				assessment.ReviewerName = userName.(string)
				now := time.Now()
				assessment.ReviewedAt = &now
				result.ToStatus = string(assessment.Status) + "/" + string(assessment.SignStatus)
				result.Success = true
				result.Message = "复核成功，已归档签收"
			} else {
				result.ErrorCode = ErrCodePermission
				result.Message = "当前角色无审批权限"
			}

		case "return":
			if userRole == string(models.RoleHomeroom) {
				if assessment.Status == models.StatusCompleted || assessment.Status == models.StatusReturned {
					result.ErrorCode = ErrCodeCannotReturn
					result.Message = "已处理/已退回的记录不能再次退回"
					results = append(results, result)
					continue
				}
				if assessment.SignStatus == models.GroupSigned {
					result.ErrorCode = ErrCodeCannotReturn
					result.Message = "已复核签收的记录不能退回"
					results = append(results, result)
					continue
				}
				if req.Remark == "" {
					req.Remark = "批量退回：资料不完整"
				}
				assessment.Status = models.StatusReturned
				assessment.SignStatus = models.GroupAbnormal
				if req.AbnormalReason != "" {
					assessment.AbnormalReason = req.AbnormalReason
				} else {
					assessment.AbnormalReason = req.Remark
				}
				assessment.HandlerID = userID.(uint)
				assessment.HandlerName = userName.(string)
				result.AbnormalReason = assessment.AbnormalReason
				result.ToStatus = string(assessment.Status) + "/" + string(assessment.SignStatus)
				result.Success = true
				result.Message = "退回成功，已通知教务老师补正"
			} else if userRole == string(models.RolePrincipal) {
				if assessment.SignStatus != models.GroupToSign || assessment.Status != models.StatusCompleted {
					result.ErrorCode = ErrCodeCannotReturn
					result.Message = "只能退回班主任已处理待复核的记录"
					results = append(results, result)
					continue
				}
				if req.Remark == "" {
					req.Remark = "批量复核退回：需要再次核对"
				}
				assessment.SignStatus = models.GroupAbnormal
				assessment.Status = models.StatusReturned
				if req.AbnormalReason != "" {
					assessment.AbnormalReason = req.AbnormalReason
				} else {
					assessment.AbnormalReason = req.Remark
				}
				result.AbnormalReason = assessment.AbnormalReason
				result.ToStatus = string(assessment.Status) + "/" + string(assessment.SignStatus)
				result.Success = true
				result.Message = "复核退回成功"
			} else {
				result.ErrorCode = ErrCodePermission
				result.Message = "当前角色无退回权限"
			}

		default:
			result.ErrorCode = ErrCodeInvalidAction
			result.Message = fmt.Sprintf("不支持的动作: %s", req.Action)
		}

		if result.Success {
			if err := utils.DB.Save(&assessment).Error; err != nil {
				result.Success = false
				result.ErrorCode = "DB_SAVE_ERROR"
				result.Message = "保存失败"
				result.Detail = err.Error()
			} else {
				actionName := getActionName(req.Action, userRole)
				remark := req.Remark
				if req.Action == "return" && req.AbnormalReason != "" {
					if remark != "" {
						remark += " | "
					}
					remark += "异常原因: " + req.AbnormalReason
				}
				track := models.ProcessTrack{
					AssessmentID:   assessment.ID,
					Action:         actionName + "(批量)",
					OperatorID:     userID.(uint),
					OperatorName:   userName.(string),
					OperatorRole:   userRole,
					Remark:         remark,
					FromStatus:     string(fromStatus) + "/" + string(fromSignStatus),
					ToStatus:       string(assessment.Status) + "/" + string(assessment.SignStatus),
					Score:          assessment.Score,
					Suggestion:     assessment.Suggestion,
					AbnormalReason: assessment.AbnormalReason,
					CorrectionNote: assessment.CorrectionNote,
					CreatedAt:      time.Now(),
				}
				utils.DB.Create(&track)
			}
		}

		results = append(results, result)
	}

	successCount := 0
	failCount := 0
	for _, r := range results {
		if r.Success {
			successCount++
		} else {
			failCount++
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"results":       results,
		"total":         len(results),
		"success_count": successCount,
		"fail_count":    failCount,
		"action":        req.Action,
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

func createTrack(assessmentID uint, action string, operatorID uint, operatorName string, operatorRole string,
	remark string, fromStatus models.AssessmentStatus, fromSignStatus models.AssessmentGroup,
	toStatus models.AssessmentStatus, toSignStatus models.AssessmentGroup,
	score float64, suggestion string, abnormalReason string, correctionNote string) {
	track := models.ProcessTrack{
		AssessmentID:   assessmentID,
		Action:         action,
		OperatorID:     operatorID,
		OperatorName:   operatorName,
		OperatorRole:   operatorRole,
		Remark:         remark,
		FromStatus:     string(fromStatus) + "/" + string(fromSignStatus),
		ToStatus:       string(toStatus) + "/" + string(toSignStatus),
		Score:          score,
		Suggestion:     suggestion,
		AbnormalReason: abnormalReason,
		CorrectionNote: correctionNote,
	}
	utils.DB.Create(&track)
}
