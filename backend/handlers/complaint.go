package handlers

import (
	"encoding/json"
	"hotel-complaint-system/middleware"
	"hotel-complaint-system/models"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type ComplaintHandler struct {
	db *gorm.DB
}

func NewComplaintHandler(db *gorm.DB) *ComplaintHandler {
	return &ComplaintHandler{db: db}
}

func (h *ComplaintHandler) enrichComplaint(c *gin.Context, complaint *models.Complaint) {
	_, _, userRole := middleware.GetCurrentUser(c)
	complaint.CurrentRole = middleware.DetermineCurrentRole(complaint)
	complaint.RequiredActions = middleware.DetermineRequiredActions(complaint, userRole)

	if !complaint.RemedyDeadline.IsZero() && time.Now().After(complaint.RemedyDeadline) {
		if complaint.RemedyCompletedAt == nil {
			complaint.IsOverdue = true
		}
	}
}

func (h *ComplaintHandler) createLedger(complaint *models.Complaint, actionType, fromStatus, toStatus, fromPhase, toPhase, remark, exType, exReason string, operatorID uint, operatorName, operatorRole string) error {
	ledger := models.ComplaintLedger{
		ComplaintID:     complaint.ID,
		ComplaintNo:     complaint.ComplaintNo,
		BatchNo:         complaint.BatchNo,
		Source:          complaint.Source,
		ActionType:      actionType,
		FromStatus:      fromStatus,
		ToStatus:        toStatus,
		FromPhase:       fromPhase,
		ToPhase:         toPhase,
		OperatorID:      operatorID,
		OperatorName:    operatorName,
		OperatorRole:    operatorRole,
		Remark:          remark,
		ExceptionType:   exType,
		ExceptionReason: exReason,
	}
	return h.db.Create(&ledger).Error
}

func (h *ComplaintHandler) List(c *gin.Context) {
	_, _, role := middleware.GetCurrentUser(c)
	status := c.Query("status")
	hasException := c.Query("has_exception")
	batchNo := c.Query("batch_no")

	query := h.db.Preload("Registrar").Preload("Auditor").Preload("Reviewer").Order("created_at DESC")

	if status != "" {
		query = query.Where("status = ?", status)
	}
	if hasException != "" {
		ex, _ := strconv.ParseBool(hasException)
		query = query.Where("has_exception = ?", ex)
	}
	if batchNo != "" {
		query = query.Where("batch_no = ?", batchNo)
	}

	var complaints []models.Complaint
	if err := query.Find(&complaints).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}

	for i := range complaints {
		h.enrichComplaint(c, &complaints[i])
	}

	c.JSON(http.StatusOK, gin.H{
		"data":         complaints,
		"current_role": role,
	})
}

func (h *ComplaintHandler) Get(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))

	var complaint models.Complaint
	if err := h.db.Preload("Registrar").Preload("Auditor").Preload("Reviewer").First(&complaint, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "投诉处理单不存在"})
		return
	}

	h.enrichComplaint(c, &complaint)

	var attachments []models.Attachment
	h.db.Where("complaint_id = ?", id).Find(&attachments)

	var ledgers []models.ComplaintLedger
	h.db.Where("complaint_id = ?", id).Order("created_at ASC").Find(&ledgers)

	c.JSON(http.StatusOK, gin.H{
		"complaint":   complaint,
		"attachments": attachments,
		"ledgers":     ledgers,
	})
}

func (h *ComplaintHandler) Sign(c *gin.Context) {
	userID, userName, userRole := middleware.GetCurrentUser(c)
	id, _ := strconv.Atoi(c.Param("id"))

	if !middleware.CheckRolePermission(userRole, models.RoleRegistrar) {
		c.JSON(http.StatusForbidden, gin.H{"error": "权限不足，仅投诉处理登记员可签收"})
		return
	}

	var complaint models.Complaint
	if err := h.db.First(&complaint, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "投诉处理单不存在"})
		return
	}

	if complaint.Status != models.StatusPendingSign {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":         "状态冲突",
			"exception_type": models.ExceptionTypeStatusConflict,
			"current_status": complaint.Status,
		})
		return
	}

	nextStatus, valid := middleware.ValidateStatusTransition(complaint.Status, "sign")
	if !valid {
		c.JSON(http.StatusBadRequest, gin.H{"error": "状态变更不合法"})
		return
	}

	fromStatus := complaint.Status
	complaint.Status = nextStatus
	complaint.RegistrarID = &userID
	complaint.UpdatedAt = time.Now()

	if err := h.db.Save(&complaint).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "签收失败"})
		return
	}

	h.createLedger(&complaint, "sign", fromStatus, nextStatus, complaint.CurrentPhase, complaint.CurrentPhase,
		"登记员签收完成", "", "", userID, userName, userRole)

	h.enrichComplaint(c, &complaint)
	c.JSON(http.StatusOK, gin.H{"message": "签收成功", "complaint": complaint})
}

type ReturnRequest struct {
	Reason string `json:"reason" binding:"required"`
}

func (h *ComplaintHandler) Return(c *gin.Context) {
	userID, userName, userRole := middleware.GetCurrentUser(c)
	id, _ := strconv.Atoi(c.Param("id"))

	if !middleware.CheckRolePermission(userRole, models.RoleAuditor) {
		c.JSON(http.StatusForbidden, gin.H{"error": "权限不足，仅投诉处理审核主管可退回补正"})
		return
	}

	var req ReturnRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请填写退回原因"})
		return
	}

	var complaint models.Complaint
	if err := h.db.First(&complaint, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "投诉处理单不存在"})
		return
	}

	if complaint.Status != models.StatusSigned || complaint.CurrentPhase != models.PhaseComplaint {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":          "状态冲突，仅投诉阶段签收完成的单据可退回补正",
			"exception_type": models.ExceptionTypeStatusConflict,
			"current_status": complaint.Status,
			"current_phase":  complaint.CurrentPhase,
		})
		return
	}

	nextStatus, valid := middleware.ValidateStatusTransition(complaint.Status, "return")
	if !valid {
		c.JSON(http.StatusBadRequest, gin.H{"error": "状态变更不合法"})
		return
	}

	fromStatus := complaint.Status
	complaint.Status = nextStatus
	complaint.HasException = true
	complaint.ExceptionType = models.ExceptionTypeReturned
	complaint.ExceptionReason = req.Reason
	complaint.UpdatedAt = time.Now()

	if err := h.db.Save(&complaint).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "退回补正失败"})
		return
	}

	h.createLedger(&complaint, "return", fromStatus, nextStatus, complaint.CurrentPhase, complaint.CurrentPhase,
		"审核主管退回补正", models.ExceptionTypeReturned, req.Reason, userID, userName, userRole)

	h.enrichComplaint(c, &complaint)
	c.JSON(http.StatusOK, gin.H{"message": "已退回补正", "complaint": complaint})
}

type HandleRequest struct {
	RemedyContent string `json:"remedy_content" binding:"required"`
}

func (h *ComplaintHandler) Handle(c *gin.Context) {
	userID, userName, userRole := middleware.GetCurrentUser(c)
	id, _ := strconv.Atoi(c.Param("id"))

	if !middleware.CheckRolePermission(userRole, models.RoleAuditor) {
		c.JSON(http.StatusForbidden, gin.H{"error": "权限不足，仅投诉处理审核主管可办理"})
		return
	}

	var req HandleRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请填写补救措施内容"})
		return
	}

	var complaint models.Complaint
	if err := h.db.First(&complaint, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "投诉处理单不存在"})
		return
	}

	if complaint.Status != models.StatusSigned {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":          "状态冲突",
			"exception_type": models.ExceptionTypeStatusConflict,
			"current_status": complaint.Status,
		})
		return
	}

	if complaint.CurrentPhase != models.PhaseComplaint && complaint.CurrentPhase != models.PhaseRemedy {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":         "当前阶段不可办理补救措施",
			"current_phase": complaint.CurrentPhase,
		})
		return
	}

	if complaint.CurrentPhase == models.PhaseComplaint {
		if ok, reason := middleware.CheckRequiredAttachments(h.db, complaint.ID, models.PhaseComplaint); !ok {
			complaint.Status = models.StatusExceptionBack
			complaint.HasException = true
			complaint.ExceptionType = models.ExceptionTypeMissingMaterial
			complaint.ExceptionReason = reason
			h.db.Save(&complaint)
			h.createLedger(&complaint, "exception", complaint.Status, models.StatusExceptionBack,
				complaint.CurrentPhase, complaint.CurrentPhase,
				"拦截异常：材料缺失", models.ExceptionTypeMissingMaterial, reason,
				userID, userName, userRole)
			c.JSON(http.StatusBadRequest, gin.H{
				"error":            reason,
				"exception_type":   models.ExceptionTypeMissingMaterial,
				"complaint_status": complaint.Status,
			})
			return
		}
	}

	if !complaint.RemedyDeadline.IsZero() && time.Now().After(complaint.RemedyDeadline) {
		complaint.IsOverdue = true
		complaint.HasException = true
		complaint.ExceptionType = models.ExceptionTypeTimeout
		complaint.ExceptionReason = "补救措施办理超时，已超过补救截止日期"
		h.db.Save(&complaint)
		h.createLedger(&complaint, "timeout", complaint.Status, complaint.Status,
			complaint.CurrentPhase, complaint.CurrentPhase,
			"拦截异常：补救措施超时", models.ExceptionTypeTimeout, complaint.ExceptionReason,
			userID, userName, userRole)
	}

	fromStatus := complaint.Status
	fromPhase := complaint.CurrentPhase
	now := time.Now()
	complaint.RemedyContent = req.RemedyContent
	complaint.RemedyCompletedAt = &now
	complaint.AuditorID = &userID
	complaint.CurrentPhase = models.PhaseRemedy
	complaint.UpdatedAt = now

	if err := h.db.Save(&complaint).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "办理失败"})
		return
	}

	h.createLedger(&complaint, "handle", fromStatus, complaint.Status, fromPhase, complaint.CurrentPhase,
		"审核主管办理补救措施完成", "", "", userID, userName, userRole)

	h.enrichComplaint(c, &complaint)
	c.JSON(http.StatusOK, gin.H{"message": "办理成功", "complaint": complaint})
}

type ReviewRequest struct {
	ManagerReview string `json:"manager_review" binding:"required"`
}

func (h *ComplaintHandler) Review(c *gin.Context) {
	userID, userName, userRole := middleware.GetCurrentUser(c)
	id, _ := strconv.Atoi(c.Param("id"))

	if !middleware.CheckRolePermission(userRole, models.RoleReviewer) {
		c.JSON(http.StatusForbidden, gin.H{"error": "权限不足，仅酒店集团复核负责人可复核"})
		return
	}

	var req ReviewRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请填写经理复盘内容"})
		return
	}

	var complaint models.Complaint
	if err := h.db.First(&complaint, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "投诉处理单不存在"})
		return
	}

	if complaint.Status != models.StatusSigned {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":          "状态冲突",
			"exception_type": models.ExceptionTypeStatusConflict,
			"current_status": complaint.Status,
		})
		return
	}

	if complaint.CurrentPhase != models.PhaseRemedy && complaint.CurrentPhase != models.PhaseReview {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":         "当前阶段不可进行经理复盘",
			"current_phase": complaint.CurrentPhase,
		})
		return
	}

	if ok, reason := middleware.CheckRequiredAttachments(h.db, complaint.ID, models.PhaseRemedy); !ok {
		complaint.Status = models.StatusExceptionBack
		complaint.HasException = true
		complaint.ExceptionType = models.ExceptionTypeMissingMaterial
		complaint.ExceptionReason = reason
		h.db.Save(&complaint)
		h.createLedger(&complaint, "exception", complaint.Status, models.StatusExceptionBack,
			complaint.CurrentPhase, complaint.CurrentPhase,
			"拦截异常：补救材料缺失", models.ExceptionTypeMissingMaterial, reason,
			userID, userName, userRole)
		c.JSON(http.StatusBadRequest, gin.H{
			"error":            reason,
			"exception_type":   models.ExceptionTypeMissingMaterial,
			"complaint_status": complaint.Status,
		})
		return
	}

	fromStatus := complaint.Status
	fromPhase := complaint.CurrentPhase
	now := time.Now()
	complaint.ManagerReview = req.ManagerReview
	complaint.ReviewCompletedAt = &now
	complaint.ReviewerID = &userID
	complaint.CurrentPhase = models.PhaseReview
	complaint.UpdatedAt = now

	if err := h.db.Save(&complaint).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "复核失败"})
		return
	}

	h.createLedger(&complaint, "review", fromStatus, complaint.Status, fromPhase, complaint.CurrentPhase,
		"集团复核负责人完成经理复盘", "", "", userID, userName, userRole)

	h.enrichComplaint(c, &complaint)
	c.JSON(http.StatusOK, gin.H{"message": "复核成功", "complaint": complaint})
}

func (h *ComplaintHandler) Archive(c *gin.Context) {
	userID, userName, userRole := middleware.GetCurrentUser(c)
	id, _ := strconv.Atoi(c.Param("id"))

	if !middleware.CheckRolePermission(userRole, models.RoleReviewer) {
		c.JSON(http.StatusForbidden, gin.H{"error": "权限不足，仅酒店集团复核负责人可归档"})
		return
	}

	var complaint models.Complaint
	if err := h.db.First(&complaint, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "投诉处理单不存在"})
		return
	}

	if complaint.Status != models.StatusSigned || complaint.CurrentPhase != models.PhaseReview {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":          "状态冲突",
			"exception_type": models.ExceptionTypeStatusConflict,
			"current_status": complaint.Status,
			"current_phase":  complaint.CurrentPhase,
		})
		return
	}

	if ok, reason := middleware.CheckRequiredAttachments(h.db, complaint.ID, models.PhaseReview); !ok {
		complaint.Status = models.StatusExceptionBack
		complaint.HasException = true
		complaint.ExceptionType = models.ExceptionTypeMissingMaterial
		complaint.ExceptionReason = reason
		h.db.Save(&complaint)
		h.createLedger(&complaint, "exception", complaint.Status, models.StatusExceptionBack,
			complaint.CurrentPhase, complaint.CurrentPhase,
			"拦截异常：复盘材料缺失", models.ExceptionTypeMissingMaterial, reason,
			userID, userName, userRole)
		c.JSON(http.StatusBadRequest, gin.H{
			"error":            reason,
			"exception_type":   models.ExceptionTypeMissingMaterial,
			"complaint_status": complaint.Status,
		})
		return
	}

	if complaint.HasException && complaint.ExceptionType != "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":            "存在未处理异常，无法归档",
			"exception_type":   complaint.ExceptionType,
			"exception_reason": complaint.ExceptionReason,
			"complaint_status": complaint.Status,
		})
		return
	}

	fromStatus := complaint.Status
	fromPhase := complaint.CurrentPhase
	now := time.Now()
	complaint.ArchiveCompletedAt = &now
	complaint.UpdatedAt = now

	if err := h.db.Save(&complaint).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "归档失败"})
		return
	}

	h.createLedger(&complaint, "archive", fromStatus, complaint.Status, fromPhase, complaint.CurrentPhase,
		"投诉处理单归档完成", "", "", userID, userName, userRole)

	h.enrichComplaint(c, &complaint)
	c.JSON(http.StatusOK, gin.H{"message": "归档成功", "complaint": complaint})
}

type CorrectRequest struct {
	ComplaintContent string `json:"complaint_content"`
	RemedyContent    string `json:"remedy_content"`
	Remark           string `json:"remark"`
}

func (h *ComplaintHandler) Correct(c *gin.Context) {
	userID, userName, userRole := middleware.GetCurrentUser(c)
	id, _ := strconv.Atoi(c.Param("id"))

	if !middleware.CheckRolePermission(userRole, models.RoleRegistrar) {
		c.JSON(http.StatusForbidden, gin.H{"error": "权限不足，仅投诉处理登记员可补正"})
		return
	}

	var req CorrectRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误"})
		return
	}

	var complaint models.Complaint
	if err := h.db.First(&complaint, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "投诉处理单不存在"})
		return
	}

	if complaint.Status != models.StatusExceptionBack {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":          "状态冲突，仅异常回传状态可补正",
			"exception_type": models.ExceptionTypeStatusConflict,
			"current_status": complaint.Status,
		})
		return
	}

	nextStatus, valid := middleware.ValidateStatusTransition(complaint.Status, "correct")
	if !valid {
		c.JSON(http.StatusBadRequest, gin.H{"error": "状态变更不合法"})
		return
	}

	originalData, _ := json.Marshal(map[string]interface{}{
		"complaint_content": complaint.ComplaintContent,
		"remedy_content":    complaint.RemedyContent,
	})

	fromStatus := complaint.Status
	if req.ComplaintContent != "" {
		complaint.ComplaintContent = req.ComplaintContent
	}
	if req.RemedyContent != "" {
		complaint.RemedyContent = req.RemedyContent
	}

	diffData, _ := json.Marshal(map[string]interface{}{
		"complaint_content": req.ComplaintContent,
		"remedy_content":    req.RemedyContent,
		"remark":            req.Remark,
	})

	complaint.Status = nextStatus
	complaint.HasException = false
	complaint.ExceptionType = ""
	complaint.ExceptionReason = ""
	complaint.UpdatedAt = time.Now()

	if err := h.db.Save(&complaint).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "补正失败"})
		return
	}

	remark := "登记员补正完成"
	if req.Remark != "" {
		remark = req.Remark
	}

	h.createLedgerWithData(&complaint, "correct", fromStatus, nextStatus, complaint.CurrentPhase, complaint.CurrentPhase,
		remark, "", "", userID, userName, userRole, string(originalData), string(diffData))

	h.enrichComplaint(c, &complaint)
	c.JSON(http.StatusOK, gin.H{"message": "补正成功", "complaint": complaint})
}

func (h *ComplaintHandler) createLedgerWithData(complaint *models.Complaint, actionType, fromStatus, toStatus, fromPhase, toPhase, remark, exType, exReason string, operatorID uint, operatorName, operatorRole, originalData, diffData string) error {
	ledger := models.ComplaintLedger{
		ComplaintID:     complaint.ID,
		ComplaintNo:     complaint.ComplaintNo,
		BatchNo:         complaint.BatchNo,
		Source:          complaint.Source,
		ActionType:      actionType,
		FromStatus:      fromStatus,
		ToStatus:        toStatus,
		FromPhase:       fromPhase,
		ToPhase:         toPhase,
		OperatorID:      operatorID,
		OperatorName:    operatorName,
		OperatorRole:    operatorRole,
		Remark:          remark,
		ExceptionType:   exType,
		ExceptionReason: exReason,
		OriginalData:    originalData,
		DiffData:        diffData,
	}
	return h.db.Create(&ledger).Error
}
