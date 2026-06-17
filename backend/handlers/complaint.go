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
	return h.createLedgerWithData(complaint, actionType, fromStatus, toStatus, fromPhase, toPhase, remark, exType, exReason, operatorID, operatorName, operatorRole, "", "")
}

func (h *ComplaintHandler) recordExceptionAndStop(complaint *models.Complaint, exType, exReason, actionType string, userID uint, userName, userRole string) {
	fromStatus := complaint.Status
	fromPhase := complaint.CurrentPhase
	complaint.Status = models.StatusExceptionBack
	complaint.HasException = true
	complaint.ExceptionType = exType
	complaint.ExceptionReason = exReason
	complaint.UpdatedAt = time.Now()
	h.db.Save(complaint)
	h.createLedger(complaint, actionType, fromStatus, models.StatusExceptionBack, fromPhase, fromPhase,
		"拦截异常，停回异常回传队列（原状态："+fromStatus+"，原阶段："+fromPhase+"）", exType, exReason,
		userID, userName, userRole)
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
		reason := "状态冲突：当前状态为「" + complaint.Status + "」，仅「待签收」状态可执行签收"
		h.recordExceptionAndStop(&complaint, models.ExceptionTypeStatusConflict, reason, "sign",
			userID, userName, userRole)
		c.JSON(http.StatusBadRequest, gin.H{
			"error":            reason,
			"exception_type":   models.ExceptionTypeStatusConflict,
			"complaint_status": complaint.Status,
			"exception_reason": reason,
		})
		return
	}

	nextStatus, valid := middleware.ValidateStatusTransition(complaint.Status, "sign")
	if !valid {
		c.JSON(http.StatusBadRequest, gin.H{"error": "状态变更不合法"})
		return
	}

	originalData, _ := json.Marshal(map[string]interface{}{
		"status":       complaint.Status,
		"registrar_id": complaint.RegistrarID,
	})

	fromStatus := complaint.Status
	now := time.Now()
	complaint.Status = nextStatus
	complaint.RegistrarID = &userID
	complaint.UpdatedAt = now

	if err := h.db.Save(&complaint).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "签收失败"})
		return
	}

	diffData, _ := json.Marshal(map[string]interface{}{
		"from_status":  fromStatus,
		"to_status":    nextStatus,
		"registrar_id": userID,
		"signed_at":    now.Format(time.RFC3339),
	})

	h.createLedgerWithData(&complaint, "sign", fromStatus, nextStatus, complaint.CurrentPhase, complaint.CurrentPhase,
		"登记员签收完成", "", "", userID, userName, userRole, string(originalData), string(diffData))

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
		reason := "状态冲突：当前状态「" + complaint.Status + "」/阶段「" + complaint.CurrentPhase + "」，仅投诉阶段签收完成的单据可退回补正"
		h.recordExceptionAndStop(&complaint, models.ExceptionTypeStatusConflict, reason, "return",
			userID, userName, userRole)
		c.JSON(http.StatusBadRequest, gin.H{
			"error":            reason,
			"exception_type":   models.ExceptionTypeStatusConflict,
			"complaint_status": complaint.Status,
			"exception_reason": reason,
		})
		return
	}

	nextStatus, valid := middleware.ValidateStatusTransition(complaint.Status, "return")
	if !valid {
		c.JSON(http.StatusBadRequest, gin.H{"error": "状态变更不合法"})
		return
	}

	originalData, _ := json.Marshal(map[string]interface{}{
		"status":           complaint.Status,
		"has_exception":    complaint.HasException,
		"exception_type":   complaint.ExceptionType,
		"exception_reason": complaint.ExceptionReason,
	})

	fromStatus := complaint.Status
	now := time.Now()
	complaint.Status = nextStatus
	complaint.HasException = true
	complaint.ExceptionType = models.ExceptionTypeReturned
	complaint.ExceptionReason = req.Reason
	complaint.UpdatedAt = now

	if err := h.db.Save(&complaint).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "退回补正失败"})
		return
	}

	diffData, _ := json.Marshal(map[string]interface{}{
		"from_status":      fromStatus,
		"to_status":        nextStatus,
		"exception_type":   models.ExceptionTypeReturned,
		"exception_reason": req.Reason,
		"returned_at":      now.Format(time.RFC3339),
	})

	h.createLedgerWithData(&complaint, "return", fromStatus, nextStatus, complaint.CurrentPhase, complaint.CurrentPhase,
		"审核主管退回补正", models.ExceptionTypeReturned, req.Reason, userID, userName, userRole, string(originalData), string(diffData))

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
		reason := "状态冲突：当前状态为「" + complaint.Status + "」，仅「签收完成」状态可办理补救措施"
		h.recordExceptionAndStop(&complaint, models.ExceptionTypeStatusConflict, reason, "handle",
			userID, userName, userRole)
		c.JSON(http.StatusBadRequest, gin.H{
			"error":            reason,
			"exception_type":   models.ExceptionTypeStatusConflict,
			"complaint_status": complaint.Status,
			"exception_reason": reason,
		})
		return
	}

	if complaint.CurrentPhase != models.PhaseComplaint && complaint.CurrentPhase != models.PhaseRemedy {
		reason := "阶段冲突：当前阶段为「" + complaint.CurrentPhase + "」，仅住客投诉/补救措施阶段可办理补救"
		h.recordExceptionAndStop(&complaint, models.ExceptionTypeStatusConflict, reason, "handle",
			userID, userName, userRole)
		c.JSON(http.StatusBadRequest, gin.H{
			"error":            reason,
			"exception_type":   models.ExceptionTypeStatusConflict,
			"complaint_status": complaint.Status,
			"exception_reason": reason,
		})
		return
	}

	if complaint.CurrentPhase == models.PhaseComplaint {
		if ok, reason := middleware.CheckRequiredAttachments(h.db, complaint.ID, models.PhaseComplaint); !ok {
			h.recordExceptionAndStop(&complaint, models.ExceptionTypeMissingMaterial, reason, "handle",
				userID, userName, userRole)
			c.JSON(http.StatusBadRequest, gin.H{
				"error":            reason,
				"exception_type":   models.ExceptionTypeMissingMaterial,
				"complaint_status": complaint.Status,
				"exception_reason": reason,
			})
			return
		}
	}

	if !complaint.RemedyDeadline.IsZero() && time.Now().After(complaint.RemedyDeadline) {
		reason := "补救措施办理超时，已超过补救截止日期（" + complaint.RemedyDeadline.Format("2006-01-02 15:04") + "），系统拦截并停回异常回传队列"
		h.recordExceptionAndStop(&complaint, models.ExceptionTypeTimeout, reason, "handle",
			userID, userName, userRole)
		complaint.IsOverdue = true
		h.db.Save(&complaint)
		c.JSON(http.StatusBadRequest, gin.H{
			"error":            reason,
			"exception_type":   models.ExceptionTypeTimeout,
			"complaint_status": complaint.Status,
			"exception_reason": reason,
			"is_overdue":       true,
		})
		return
	}

	originalData, _ := json.Marshal(map[string]interface{}{
		"remedy_content": complaint.RemedyContent,
		"current_phase":  complaint.CurrentPhase,
	})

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

	diffData, _ := json.Marshal(map[string]interface{}{
		"remedy_content":        req.RemedyContent,
		"remedy_completed_at":   now.Format(time.RFC3339),
		"from_phase":            fromPhase,
		"to_phase":              models.PhaseRemedy,
	})

	h.createLedgerWithData(&complaint, "handle", fromStatus, complaint.Status, fromPhase, complaint.CurrentPhase,
		"审核主管办理补救措施完成", "", "", userID, userName, userRole, string(originalData), string(diffData))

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
		reason := "状态冲突：当前状态为「" + complaint.Status + "」，仅「签收完成」状态可进行经理复盘"
		h.recordExceptionAndStop(&complaint, models.ExceptionTypeStatusConflict, reason, "review",
			userID, userName, userRole)
		c.JSON(http.StatusBadRequest, gin.H{
			"error":            reason,
			"exception_type":   models.ExceptionTypeStatusConflict,
			"complaint_status": complaint.Status,
			"exception_reason": reason,
		})
		return
	}

	if complaint.CurrentPhase != models.PhaseRemedy && complaint.CurrentPhase != models.PhaseReview {
		reason := "阶段冲突：当前阶段为「" + complaint.CurrentPhase + "」，仅补救措施/经理复盘阶段可进行经理复盘"
		h.recordExceptionAndStop(&complaint, models.ExceptionTypeStatusConflict, reason, "review",
			userID, userName, userRole)
		c.JSON(http.StatusBadRequest, gin.H{
			"error":            reason,
			"exception_type":   models.ExceptionTypeStatusConflict,
			"complaint_status": complaint.Status,
			"exception_reason": reason,
		})
		return
	}

	if ok, reason := middleware.CheckRequiredAttachments(h.db, complaint.ID, models.PhaseRemedy); !ok {
		h.recordExceptionAndStop(&complaint, models.ExceptionTypeMissingMaterial, reason, "review",
			userID, userName, userRole)
		c.JSON(http.StatusBadRequest, gin.H{
			"error":            reason,
			"exception_type":   models.ExceptionTypeMissingMaterial,
			"complaint_status": complaint.Status,
			"exception_reason": reason,
		})
		return
	}

	originalData, _ := json.Marshal(map[string]interface{}{
		"manager_review": complaint.ManagerReview,
		"current_phase":  complaint.CurrentPhase,
	})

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

	diffData, _ := json.Marshal(map[string]interface{}{
		"manager_review":       req.ManagerReview,
		"review_completed_at":  now.Format(time.RFC3339),
		"from_phase":           fromPhase,
		"to_phase":             models.PhaseReview,
	})

	h.createLedgerWithData(&complaint, "review", fromStatus, complaint.Status, fromPhase, complaint.CurrentPhase,
		"集团复核负责人完成经理复盘", "", "", userID, userName, userRole, string(originalData), string(diffData))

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
		reason := "状态/阶段冲突：当前状态「" + complaint.Status + "」/阶段「" + complaint.CurrentPhase + "」，仅经理复盘阶段且签收完成的单据可归档"
		h.recordExceptionAndStop(&complaint, models.ExceptionTypeStatusConflict, reason, "archive",
			userID, userName, userRole)
		c.JSON(http.StatusBadRequest, gin.H{
			"error":            reason,
			"exception_type":   models.ExceptionTypeStatusConflict,
			"complaint_status": complaint.Status,
			"exception_reason": reason,
		})
		return
	}

	if ok, reason := middleware.CheckRequiredAttachments(h.db, complaint.ID, models.PhaseReview); !ok {
		h.recordExceptionAndStop(&complaint, models.ExceptionTypeMissingMaterial, reason, "archive",
			userID, userName, userRole)
		c.JSON(http.StatusBadRequest, gin.H{
			"error":            reason,
			"exception_type":   models.ExceptionTypeMissingMaterial,
			"complaint_status": complaint.Status,
			"exception_reason": reason,
		})
		return
	}

	if complaint.HasException && complaint.ExceptionType != "" {
		reason := "存在未处理异常（" + complaint.ExceptionType + "：" + complaint.ExceptionReason + "），需先补正后再归档"
		h.recordExceptionAndStop(&complaint, complaint.ExceptionType, reason, "archive",
			userID, userName, userRole)
		c.JSON(http.StatusBadRequest, gin.H{
			"error":            reason,
			"exception_type":   complaint.ExceptionType,
			"exception_reason": complaint.ExceptionReason,
			"complaint_status": complaint.Status,
		})
		return
	}

	originalData, _ := json.Marshal(map[string]interface{}{
		"manager_review": complaint.ManagerReview,
		"current_phase":  complaint.CurrentPhase,
	})

	fromStatus := complaint.Status
	fromPhase := complaint.CurrentPhase
	now := time.Now()
	complaint.ArchiveCompletedAt = &now
	complaint.UpdatedAt = now

	if err := h.db.Save(&complaint).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "归档失败"})
		return
	}

	diffData, _ := json.Marshal(map[string]interface{}{
		"archive_completed_at": now.Format(time.RFC3339),
	})

	h.createLedgerWithData(&complaint, "archive", fromStatus, complaint.Status, fromPhase, complaint.CurrentPhase,
		"投诉处理单归档完成", "", "", userID, userName, userRole, string(originalData), string(diffData))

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

type AddAttachmentRequest struct {
	FileName string `json:"file_name" binding:"required"`
	FileType string `json:"file_type"`
	Phase    string `json:"phase" binding:"required,oneof=complaint remedy review"`
	FileSize int64  `json:"file_size"`
}

func (h *ComplaintHandler) AddAttachment(c *gin.Context) {
	userID, userName, userRole := middleware.GetCurrentUser(c)
	id, _ := strconv.Atoi(c.Param("id"))

	var req AddAttachmentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请填写文件名和所属阶段"})
		return
	}

	allowedPhases := map[string][]string{
		models.RoleRegistrar: {models.PhaseComplaint},
		models.RoleAuditor:   {models.PhaseComplaint, models.PhaseRemedy},
		models.RoleReviewer:  {models.PhaseRemedy, models.PhaseReview},
	}

	allowed, ok := allowedPhases[userRole]
	if !ok {
		c.JSON(http.StatusForbidden, gin.H{"error": "权限不足"})
		return
	}
	phaseAllowed := false
	for _, p := range allowed {
		if p == req.Phase {
			phaseAllowed = true
			break
		}
	}
	if !phaseAllowed {
		c.JSON(http.StatusForbidden, gin.H{
			"error": "当前角色不可上传「" + req.Phase + "」阶段附件",
		})
		return
	}

	var complaint models.Complaint
	if err := h.db.First(&complaint, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "投诉处理单不存在"})
		return
	}

	if complaint.Status == models.StatusPendingSign {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请先签收投诉处理单后再补充附件"})
		return
	}

	now := time.Now()
	attachment := models.Attachment{
		ComplaintID: uint(id),
		FileName:    req.FileName,
		FileType:    req.FileType,
		Phase:       req.Phase,
		UploadedBy:  userID,
		FileSize:    req.FileSize,
		CreatedAt:   now,
	}

	if err := h.db.Create(&attachment).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "附件登记失败"})
		return
	}

	originalData, _ := json.Marshal(map[string]interface{}{
		"phase":         req.Phase,
		"existing_count": 0,
	})
	diffData, _ := json.Marshal(map[string]interface{}{
		"phase":        req.Phase,
		"file_name":    req.FileName,
		"file_type":    req.FileType,
		"file_size":    req.FileSize,
		"uploaded_by":  userName,
		"uploaded_at":  now.Format(time.RFC3339),
	})

	phaseMap := map[string]string{
		models.PhaseComplaint: "住客投诉",
		models.PhaseRemedy:    "补救措施",
		models.PhaseReview:    "经理复盘",
	}
	remark := "补充「" + phaseMap[req.Phase] + "」阶段附件：" + req.FileName

	h.createLedgerWithData(&complaint, "add_attachment", complaint.Status, complaint.Status,
		complaint.CurrentPhase, complaint.CurrentPhase,
		remark, "", "", userID, userName, userRole, string(originalData), string(diffData))

	var attachments []models.Attachment
	h.db.Where("complaint_id = ?", id).Find(&attachments)

	c.JSON(http.StatusOK, gin.H{
		"message":     "附件登记成功",
		"attachment":  attachment,
		"attachments": attachments,
	})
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
