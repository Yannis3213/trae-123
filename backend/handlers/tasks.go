package handlers

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"insurance-backend/config"
	"insurance-backend/middleware"
	"insurance-backend/models"
)

type TaskHandler struct {
	db *gorm.DB
}

func NewTaskHandler(db *gorm.DB) *TaskHandler {
	return &TaskHandler{db: db}
}

type EvidenceItem struct {
	File     string `json:"file"`
	FilePath string `json:"file_path"`
	FileType string `json:"file_type"`
	Category string `json:"category"`
	Remark   string `json:"remark"`
	FileName string `json:"file_name"`
}

type CreateTaskReq struct {
	TaskNo               string     `json:"task_no" binding:"required"`
	CustomerName         string     `json:"customer_name" binding:"required"`
	IdCard               string     `json:"id_card"`
	Phone                string     `json:"phone"`
	InsuranceCompany     string     `json:"insurance_company"`
	PolicyNo             string     `json:"policy_no"`
	ProductName          string     `json:"product_name"`
	OriginalExpireDate   *time.Time `json:"original_expire_date"`
	RenewalDeadline      *time.Time `json:"renewal_deadline"`
	Priority             string     `json:"priority"`
	BatchNo              string     `json:"batch_no"`
	Source               string     `json:"source"`
	OfflineLedgerNo      string     `json:"offline_ledger_no"`
	RegistrationReminder string     `json:"registration_reminder"`
	QuoteConfirm         string     `json:"quote_confirm"`
	PolicyWriteback      string     `json:"policy_writeback"`
}

type SubmitTaskReq struct {
	AssignedTo uint           `json:"assigned_to" binding:"required"`
	Version    int            `json:"version"`
	Remark     string         `json:"remark"`
	Evidences  []EvidenceItem `json:"evidences"`
}

type VerifyTaskReq struct {
	Version         int            `json:"version"`
	Decision        string         `json:"decision" binding:"required"`
	Remark          string         `json:"remark"`
	ExceptionType   string         `json:"exception_type"`
	ExceptionReason string         `json:"exception_reason"`
	Evidences       []EvidenceItem `json:"evidences"`
}

type ArchiveTaskReq struct {
	Version   int            `json:"version"`
	Decision  string         `json:"decision" binding:"required"`
	AuditNote string         `json:"audit_note" binding:"required"`
	Remark    string         `json:"remark"`
	Evidences []EvidenceItem `json:"evidences"`
}

type ResubmitTaskReq struct {
	Version   int            `json:"version"`
	Remark    string         `json:"remark"`
	Evidences []EvidenceItem `json:"evidences"`
}

type AddNoteReq struct {
	Content string `json:"content" binding:"required"`
}

type AttachmentReq struct {
	FileName         string `json:"file_name" binding:"required"`
	FilePath         string `json:"file_path" binding:"required"`
	FileType         string `json:"file_type" binding:"required"`
	EvidenceCategory string `json:"evidence_category" binding:"required"`
}

type CreateBatchReq struct {
	BatchNo          string `json:"batch_no" binding:"required"`
	Source           string `json:"source" binding:"required"`
	FileName         string `json:"file_name"`
	TotalCount       int    `json:"total_count"`
	DifferenceDetail string `json:"difference_detail"`
}

type BatchItem struct {
	TaskID string          `json:"task_id"`
	Action string          `json:"action"`
	Data   json.RawMessage `json:"data"`
}

type BatchReq struct {
	Items []BatchItem `json:"items"`
}

type BatchResultItem struct {
	TaskID  string `json:"task_id"`
	TaskNo  string `json:"task_no"`
	Success bool   `json:"success"`
	Message string `json:"message"`
	Action  string `json:"action"`
}

func (h *TaskHandler) getClientInfo(c *gin.Context) (ip, ua string) {
	ip = c.ClientIP()
	ua = c.GetHeader("User-Agent")
	return
}

func (h *TaskHandler) createProcessingRecord(tx *gorm.DB, taskID string, userID uint, action, prevStatus, newStatus, remark string, version int, ip, ua string) error {
	rec := models.ProcessingRecord{
		TaskID:         taskID,
		UserID:         userID,
		Action:         action,
		PreviousStatus: prevStatus,
		NewStatus:      newStatus,
		Remark:         remark,
		VersionCheck:   version,
		IpAddress:      ip,
		UserAgent:      ua,
		CreatedAt:      time.Now(),
	}
	return tx.Create(&rec).Error
}

func (h *TaskHandler) createAttachments(tx *gorm.DB, taskID string, evidences []EvidenceItem, userID uint) error {
	now := time.Now()
	for _, ev := range evidences {
		fn := ev.FileName
		if fn == "" {
			fn = ev.File
		}
		fp := ev.FilePath
		if fp == "" {
			fp = ev.File
		}
		ft := ev.FileType
		if ft == "" {
			ft = "application/octet-stream"
		}
		att := models.Attachment{
			TaskID:           taskID,
			FileName:         fn,
			FilePath:         fp,
			FileType:         ft,
			EvidenceCategory: ev.Category,
			UploadedBy:       userID,
			UploadedAt:       now,
		}
		if err := tx.Create(&att).Error; err != nil {
			return err
		}
	}
	return nil
}

func hasEvidenceCategory(evidences []EvidenceItem, categories ...string) bool {
	for _, ev := range evidences {
		for _, cat := range categories {
			if ev.Category == cat {
				return true
			}
		}
	}
	return false
}

func (h *TaskHandler) versionConflict(c *gin.Context, currentVersion int) {
	c.JSON(http.StatusConflict, gin.H{
		"code":            409,
		"message":         "版本冲突",
		"current_version": currentVersion,
	})
}

func (h *TaskHandler) buildTaskListQuery(c *gin.Context) (*gorm.DB, int, int, error) {
	userID := middleware.GetUserID(c)
	role := middleware.GetUserRole(c)

	db := h.db.Model(&models.RenewalTask{}).
		Preload("Assignee").
		Preload("Handler").
		Preload("Creator")

	switch role {
	case config.RoleManager:
		db = db.Where("created_by = ? OR assigned_to = ?", userID, userID)
	case config.RoleUnderwriter:
		db = db.Where("current_handler = ? OR status = ?", userID, config.StatusPendingVerify)
	case config.RoleAuditor:
	default:
	}

	if status := c.Query("status"); status != "" {
		db = db.Where("status = ?", status)
	}
	if priority := c.Query("priority"); priority != "" {
		db = db.Where("priority = ?", priority)
	}
	if assignedTo := c.Query("assigned_to"); assignedTo != "" {
		if aid, err := strconv.Atoi(assignedTo); err == nil {
			db = db.Where("assigned_to = ?", aid)
		}
	}
	if dlBefore := c.Query("deadline_before"); dlBefore != "" {
		if t, err := time.Parse("2006-01-02", dlBefore); err == nil {
			db = db.Where("renewal_deadline <= ?", t)
		}
	}
	if dlAfter := c.Query("deadline_after"); dlAfter != "" {
		if t, err := time.Parse("2006-01-02", dlAfter); err == nil {
			db = db.Where("renewal_deadline >= ?", t)
		}
	}
	if keyword := c.Query("keyword"); keyword != "" {
		kw := "%" + keyword + "%"
		db = db.Where("task_no LIKE ? OR customer_name LIKE ? OR policy_no LIKE ? OR phone LIKE ?", kw, kw, kw, kw)
	}

	page := 1
	pageSize := 20
	if p := c.Query("page"); p != "" {
		if pi, err := strconv.Atoi(p); err == nil && pi > 0 {
			page = pi
		}
	}
	if ps := c.Query("page_size"); ps != "" {
		if psi, err := strconv.Atoi(ps); err == nil && psi > 0 && psi <= 200 {
			pageSize = psi
		}
	}

	return db, page, pageSize, nil
}

func (h *TaskHandler) ListTasks(c *gin.Context) {
	db, page, pageSize, err := h.buildTaskListQuery(c)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": err.Error(), "data": nil})
		return
	}

	var total int64
	if err := db.Count(&total).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "查询失败", "data": nil})
		return
	}

	var items []models.RenewalTask
	if err := db.Order("created_at DESC").Offset((page - 1) * pageSize).Limit(pageSize).Find(&items).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "查询失败", "data": nil})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"code":    0,
		"message": "成功",
		"data": gin.H{
			"total":     total,
			"page":      page,
			"page_size": pageSize,
			"items":     items,
		},
	})
}

func (h *TaskHandler) GetTaskStats(c *gin.Context) {
	userID := middleware.GetUserID(c)
	role := middleware.GetUserRole(c)

	statuses := []string{
		config.StatusDraft,
		config.StatusPendingVerify,
		config.StatusVerifying,
		config.StatusToCorrect,
		config.StatusPendingArchive,
		config.StatusArchived,
		config.StatusRejected,
	}

	statusCounts := make(map[string]int64)
	for _, s := range statuses {
		var cnt int64
		q := h.db.Model(&models.RenewalTask{}).Where("status = ?", s)
		if role == config.RoleManager {
			q = q.Where("created_by = ? OR assigned_to = ?", userID, userID)
		} else if role == config.RoleUnderwriter {
			q = q.Where("current_handler = ? OR status = ?", userID, config.StatusPendingVerify)
		}
		q.Count(&cnt)
		statusCounts[s] = cnt
	}

	myPending := int64(0)
	switch role {
	case config.RoleManager:
		h.db.Model(&models.RenewalTask{}).
			Where("created_by = ? AND status IN ?", userID, []string{config.StatusDraft, config.StatusToCorrect}).
			Count(&myPending)
	case config.RoleUnderwriter:
		h.db.Model(&models.RenewalTask{}).
			Where("current_handler = ? AND status IN ?", userID, []string{config.StatusPendingVerify, config.StatusVerifying}).
			Or("status = ? AND current_handler IS NULL", config.StatusPendingVerify).
			Count(&myPending)
	case config.RoleAuditor:
		h.db.Model(&models.RenewalTask{}).
			Where("status = ?", config.StatusPendingArchive).
			Count(&myPending)
	}

	rules := map[string]string{
		"registration": "客户经理登记续保提醒、报价确认、保单回写字段并提交",
		"verification": "核保专员核验证据，异常记录missing_evidence",
		"archive":      "业务负责人确认办结/驳回并加审计备注",
	}

	c.JSON(http.StatusOK, gin.H{
		"code":    0,
		"message": "成功",
		"data": gin.H{
			"status_counts": statusCounts,
			"my_pending":    myPending,
			"rules":         rules,
		},
	})
}

func (h *TaskHandler) canViewTask(c *gin.Context, task *models.RenewalTask) bool {
	userID := middleware.GetUserID(c)
	role := middleware.GetUserRole(c)
	switch role {
	case config.RoleManager:
		return task.CreatedBy == userID || (task.AssignedTo != nil && *task.AssignedTo == userID)
	case config.RoleUnderwriter:
		if task.CurrentHandler != nil && *task.CurrentHandler == userID {
			return true
		}
		return task.Status == config.StatusPendingVerify
	case config.RoleAuditor:
		return true
	}
	return false
}

func (h *TaskHandler) GetTaskByID(c *gin.Context) {
	id := c.Param("id")

	var task models.RenewalTask
	if err := h.db.Preload("Assignee").Preload("Handler").Preload("Creator").
		First(&task, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"code": 404, "message": "任务不存在", "data": nil})
		} else {
			c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "查询失败", "data": nil})
		}
		return
	}

	if !h.canViewTask(c, &task) {
		c.JSON(http.StatusForbidden, gin.H{"code": 403, "message": "无权查看该任务", "data": nil})
		return
	}

	var attachments []models.Attachment
	h.db.Preload("Uploader").Where("task_id = ?", id).Order("uploaded_at DESC").Find(&attachments)

	var records []models.ProcessingRecord
	h.db.Preload("User").Where("task_id = ?", id).Order("created_at DESC").Find(&records)

	var notes []models.AuditNote
	h.db.Preload("User").Where("task_id = ?", id).Order("created_at DESC").Find(&notes)

	var exceptions []models.ExceptionLog
	h.db.Preload("User").Where("task_id = ?", id).Order("created_at DESC").Find(&exceptions)

	c.JSON(http.StatusOK, gin.H{
		"code":    0,
		"message": "成功",
		"data": gin.H{
			"id":                   task.ID,
			"task_no":              task.TaskNo,
			"customer_name":        task.CustomerName,
			"id_card":              task.IdCard,
			"phone":                task.Phone,
			"insurance_company":    task.InsuranceCompany,
			"policy_no":            task.PolicyNo,
			"product_name":         task.ProductName,
			"original_expire_date": task.OriginalExpireDate,
			"renewal_deadline":     task.RenewalDeadline,
			"priority":             task.Priority,
			"status":               task.Status,
			"assigned_to":          task.AssignedTo,
			"assignee":             task.Assignee,
			"current_handler":      task.CurrentHandler,
			"handler":              task.Handler,
			"registration_reminder": task.RegistrationReminder,
			"quote_confirm":        task.QuoteConfirm,
			"policy_writeback":     task.PolicyWriteback,
			"version":              task.Version,
			"batch_no":             task.BatchNo,
			"source":               task.Source,
			"offline_ledger_no":    task.OfflineLedgerNo,
			"created_by":           task.CreatedBy,
			"creator":              task.Creator,
			"created_at":           task.CreatedAt,
			"updated_at":           task.UpdatedAt,
			"attachments":          attachments,
			"processing_records":   records,
			"audit_notes":          notes,
			"exception_logs":       exceptions,
		},
	})
}

func (h *TaskHandler) CreateTask(c *gin.Context) {
	if !middleware.IsManager(c) {
		c.JSON(http.StatusForbidden, gin.H{"code": 403, "message": "仅客户经理可创建任务", "data": nil})
		return
	}

	var req CreateTaskReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "请求参数错误", "data": nil})
		return
	}

	var existing int64
	h.db.Model(&models.RenewalTask{}).Where("task_no = ?", req.TaskNo).Count(&existing)
	if existing > 0 {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "任务编号已存在", "data": nil})
		return
	}

	userID := middleware.GetUserID(c)
	ip, ua := h.getClientInfo(c)

	priority := req.Priority
	if priority == "" {
		priority = config.PriorityMedium
	}

	task := models.RenewalTask{
		TaskNo:               req.TaskNo,
		CustomerName:         req.CustomerName,
		IdCard:               req.IdCard,
		Phone:                req.Phone,
		InsuranceCompany:     req.InsuranceCompany,
		PolicyNo:             req.PolicyNo,
		ProductName:          req.ProductName,
		OriginalExpireDate:   req.OriginalExpireDate,
		RenewalDeadline:      req.RenewalDeadline,
		Priority:             priority,
		Status:               config.StatusDraft,
		RegistrationReminder: req.RegistrationReminder,
		QuoteConfirm:         req.QuoteConfirm,
		PolicyWriteback:      req.PolicyWriteback,
		Version:              1,
		BatchNo:              req.BatchNo,
		Source:               req.Source,
		OfflineLedgerNo:      req.OfflineLedgerNo,
		CreatedBy:            userID,
		CreatedAt:            time.Now(),
		UpdatedAt:            time.Now(),
	}

	err := h.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&task).Error; err != nil {
			return err
		}
		return h.createProcessingRecord(tx, task.ID, userID, "create", "", config.StatusDraft, "创建任务", 1, ip, ua)
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "创建任务失败", "data": nil})
		return
	}

	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "创建成功", "data": task})
}

func (h *TaskHandler) SubmitTask(c *gin.Context) {
	if !middleware.IsManager(c) {
		c.JSON(http.StatusForbidden, gin.H{"code": 403, "message": "仅客户经理可提交任务", "data": nil})
		return
	}

	id := c.Param("id")
	var req SubmitTaskReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "请求参数错误", "data": nil})
		return
	}

	userID := middleware.GetUserID(c)
	ip, ua := h.getClientInfo(c)

	err := h.db.Transaction(func(tx *gorm.DB) error {
		var task models.RenewalTask
		if err := tx.First(&task, "id = ?", id).Error; err != nil {
			return err
		}

		if task.Version != req.Version {
			return gorm.ErrInvalidTransaction
		}

		if task.CreatedBy != userID {
			return errors.New("forbidden")
		}
		if task.Status != config.StatusDraft && task.Status != config.StatusToCorrect {
			return errors.New("invalid_status")
		}

		var assignee models.User
		if err := tx.First(&assignee, req.AssignedTo).Error; err != nil {
			return errors.New("assignee_not_found")
		}
		if assignee.Role != config.RoleUnderwriter {
			return errors.New("assignee_not_underwriter")
		}

		if !hasEvidenceCategory(req.Evidences, config.EvidSubmit) {
			return errors.New("missing_submit_evidence")
		}

		oldStatus := task.Status
		task.Status = config.StatusPendingVerify
		task.AssignedTo = &req.AssignedTo
		task.CurrentHandler = &req.AssignedTo
		task.Version++
		task.UpdatedAt = time.Now()

		if err := tx.Save(&task).Error; err != nil {
			return err
		}
		if err := h.createAttachments(tx, task.ID, req.Evidences, userID); err != nil {
			return err
		}
		remark := req.Remark
		if remark == "" {
			remark = "提交任务进入核保"
		}
		return h.createProcessingRecord(tx, task.ID, userID, "submit", oldStatus, config.StatusPendingVerify, remark, req.Version, ip, ua)
	})

	if err != nil {
		switch err.Error() {
		case "forbidden":
			c.JSON(http.StatusForbidden, gin.H{"code": 403, "message": "无权提交该任务", "data": nil})
		case "invalid_status":
			c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "当前状态不允许提交", "data": nil})
		case "assignee_not_found":
			c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "指定处理人不存在", "data": nil})
		case "assignee_not_underwriter":
			c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "处理人必须是核保专员", "data": nil})
		case "missing_submit_evidence":
			c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "缺少提交证据", "data": nil})
		default:
			if errors.Is(err, gorm.ErrInvalidTransaction) {
				var t models.RenewalTask
				h.db.Select("version").First(&t, "id = ?", id)
				h.versionConflict(c, t.Version)
				return
			}
			c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "提交失败", "data": nil})
		}
		return
	}

	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "提交成功", "data": nil})
}

func (h *TaskHandler) VerifyTask(c *gin.Context) {
	if !middleware.IsUnderwriter(c) {
		c.JSON(http.StatusForbidden, gin.H{"code": 403, "message": "仅核保专员可核验", "data": nil})
		return
	}

	id := c.Param("id")
	var req VerifyTaskReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "请求参数错误", "data": nil})
		return
	}
	req.Decision = strings.ToLower(req.Decision)
	if req.Decision != "pass" && req.Decision != "reject" {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "decision 必须是 pass 或 reject", "data": nil})
		return
	}

	userID := middleware.GetUserID(c)
	ip, ua := h.getClientInfo(c)

	err := h.db.Transaction(func(tx *gorm.DB) error {
		var task models.RenewalTask
		if err := tx.First(&task, "id = ?", id).Error; err != nil {
			return err
		}

		if task.Version != req.Version {
			return gorm.ErrInvalidTransaction
		}

		if task.Status != config.StatusPendingVerify && task.Status != config.StatusVerifying {
			return errors.New("invalid_status")
		}
		if task.CurrentHandler == nil || *task.CurrentHandler != userID {
			return errors.New("not_handler")
		}

		if req.Decision == "reject" {
			if req.ExceptionType == "" || req.ExceptionReason == "" {
				return errors.New("missing_exception")
			}
		}
		if !hasEvidenceCategory(req.Evidences, config.EvidVerify) {
			return errors.New("missing_verify_evidence")
		}

		oldStatus := task.Status
		if req.Decision == "pass" {
			task.Status = config.StatusPendingArchive
		} else {
			task.Status = config.StatusToCorrect
			task.CurrentHandler = &task.CreatedBy
		}
		task.Version++
		task.UpdatedAt = time.Now()

		if err := tx.Save(&task).Error; err != nil {
			return err
		}
		if err := h.createAttachments(tx, task.ID, req.Evidences, userID); err != nil {
			return err
		}

		if req.Decision == "reject" {
			exc := models.ExceptionLog{
				TaskID:          task.ID,
				UserID:          userID,
				ExceptionType:   req.ExceptionType,
				ExceptionReason: req.ExceptionReason,
				Evidence:        req.Remark,
				Handled:         false,
				CreatedAt:       time.Now(),
			}
			if err := tx.Create(&exc).Error; err != nil {
				return err
			}
		}

		action := "verify_pass"
		remark := req.Remark
		if req.Decision == "reject" {
			action = "verify_reject"
			if remark == "" {
				remark = req.ExceptionReason
			}
		} else if remark == "" {
			remark = "核验通过，进入归档"
		}
		newStatus := task.Status
		return h.createProcessingRecord(tx, task.ID, userID, action, oldStatus, newStatus, remark, req.Version, ip, ua)
	})

	if err != nil {
		switch err.Error() {
		case "invalid_status":
			c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "当前状态不允许核验", "data": nil})
		case "not_handler":
			c.JSON(http.StatusForbidden, gin.H{"code": 403, "message": "当前处理人不是你", "data": nil})
		case "missing_exception":
			c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "驳回需填写异常类型与原因", "data": nil})
		case "missing_verify_evidence":
			c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "缺少核验证据", "data": nil})
		default:
			if errors.Is(err, gorm.ErrInvalidTransaction) {
				var t models.RenewalTask
				h.db.Select("version").First(&t, "id = ?", id)
				h.versionConflict(c, t.Version)
				return
			}
			c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "核验失败", "data": nil})
		}
		return
	}

	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "核验完成", "data": nil})
}

func (h *TaskHandler) ArchiveTask(c *gin.Context) {
	if !middleware.IsAuditor(c) {
		c.JSON(http.StatusForbidden, gin.H{"code": 403, "message": "仅审计可归档", "data": nil})
		return
	}

	id := c.Param("id")
	var req ArchiveTaskReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "请求参数错误", "data": nil})
		return
	}
	req.Decision = strings.ToLower(req.Decision)
	if req.Decision != "approve" && req.Decision != "reject" {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "decision 必须是 approve 或 reject", "data": nil})
		return
	}

	userID := middleware.GetUserID(c)
	ip, ua := h.getClientInfo(c)

	err := h.db.Transaction(func(tx *gorm.DB) error {
		var task models.RenewalTask
		if err := tx.First(&task, "id = ?", id).Error; err != nil {
			return err
		}

		if task.Version != req.Version {
			return gorm.ErrInvalidTransaction
		}

		if task.Status != config.StatusPendingArchive {
			return errors.New("invalid_status")
		}
		if !hasEvidenceCategory(req.Evidences, config.EvidArchive) {
			return errors.New("missing_archive_evidence")
		}

		oldStatus := task.Status
		if req.Decision == "approve" {
			task.Status = config.StatusArchived
		} else {
			task.Status = config.StatusRejected
		}
		task.Version++
		task.UpdatedAt = time.Now()

		if err := tx.Save(&task).Error; err != nil {
			return err
		}
		if err := h.createAttachments(tx, task.ID, req.Evidences, userID); err != nil {
			return err
		}

		note := models.AuditNote{
			TaskID:         task.ID,
			UserID:         userID,
			Note:           req.AuditNote,
			StatusSnapshot: config.StatusPendingArchive,
			CreatedAt:      time.Now(),
		}
		if err := tx.Create(&note).Error; err != nil {
			return err
		}

		if req.Decision == "reject" {
			exc := models.ExceptionLog{
				TaskID:          task.ID,
				UserID:          userID,
				ExceptionType:   config.ExcConflict,
				ExceptionReason: req.AuditNote,
				Evidence:        req.Remark,
				Handled:         false,
				CreatedAt:       time.Now(),
			}
			if err := tx.Create(&exc).Error; err != nil {
				return err
			}
		}

		action := "archive_approve"
		remark := req.Remark
		if req.Decision == "reject" {
			action = "archive_reject"
			if remark == "" {
				remark = req.AuditNote
			}
		} else if remark == "" {
			remark = "归档完成"
		}
		return h.createProcessingRecord(tx, task.ID, userID, action, oldStatus, task.Status, remark, req.Version, ip, ua)
	})

	if err != nil {
		switch err.Error() {
		case "invalid_status":
			c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "当前状态不允许归档操作", "data": nil})
		case "missing_archive_evidence":
			c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "缺少归档证据", "data": nil})
		default:
			if errors.Is(err, gorm.ErrInvalidTransaction) {
				var t models.RenewalTask
				h.db.Select("version").First(&t, "id = ?", id)
				h.versionConflict(c, t.Version)
				return
			}
			c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "归档操作失败", "data": nil})
		}
		return
	}

	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "归档操作完成", "data": nil})
}

func (h *TaskHandler) ResubmitTask(c *gin.Context) {
	if !middleware.IsManager(c) {
		c.JSON(http.StatusForbidden, gin.H{"code": 403, "message": "仅客户经理可重新提交", "data": nil})
		return
	}

	id := c.Param("id")
	var req ResubmitTaskReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "请求参数错误", "data": nil})
		return
	}

	userID := middleware.GetUserID(c)
	ip, ua := h.getClientInfo(c)

	err := h.db.Transaction(func(tx *gorm.DB) error {
		var task models.RenewalTask
		if err := tx.First(&task, "id = ?", id).Error; err != nil {
			return err
		}

		if task.Version != req.Version {
			return gorm.ErrInvalidTransaction
		}

		if task.Status != config.StatusToCorrect {
			return errors.New("invalid_status")
		}
		if task.CreatedBy != userID {
			return errors.New("forbidden")
		}
		if !hasEvidenceCategory(req.Evidences, config.EvidResubmit, config.EvidCorrect) {
			return errors.New("missing_correct_evidence")
		}

		oldStatus := task.Status
		task.Status = config.StatusPendingVerify
		if task.AssignedTo != nil {
			task.CurrentHandler = task.AssignedTo
		}
		task.Version++
		task.UpdatedAt = time.Now()

		if err := tx.Save(&task).Error; err != nil {
			return err
		}
		if err := h.createAttachments(tx, task.ID, req.Evidences, userID); err != nil {
			return err
		}

		tx.Model(&models.ExceptionLog{}).
			Where("task_id = ? AND handled = ?", task.ID, false).
			Update("handled", true)

		remark := req.Remark
		if remark == "" {
			remark = "补正后重新提交"
		}
		return h.createProcessingRecord(tx, task.ID, userID, "resubmit", oldStatus, config.StatusPendingVerify, remark, req.Version, ip, ua)
	})

	if err != nil {
		switch err.Error() {
		case "invalid_status":
			c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "当前状态不允许重新提交", "data": nil})
		case "forbidden":
			c.JSON(http.StatusForbidden, gin.H{"code": 403, "message": "无权操作该任务", "data": nil})
		case "missing_correct_evidence":
			c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "缺少补正/重提证据", "data": nil})
		default:
			if errors.Is(err, gorm.ErrInvalidTransaction) {
				var t models.RenewalTask
				h.db.Select("version").First(&t, "id = ?", id)
				h.versionConflict(c, t.Version)
				return
			}
			c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "重新提交失败", "data": nil})
		}
		return
	}

	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "重新提交成功", "data": nil})
}

func (h *TaskHandler) processSingleBatch(tx *gorm.DB, item BatchItem, userID uint, ip, ua string) BatchResultItem {
	var task models.RenewalTask
	result := BatchResultItem{TaskID: item.TaskID, Action: item.Action, Success: false}
	if err := tx.First(&task, "id = ?", item.TaskID).Error; err != nil {
		result.Message = "任务不存在"
		return result
	}
	result.TaskNo = task.TaskNo

	switch item.Action {
	case "submit":
		var req SubmitTaskReq
		if err := json.Unmarshal(item.Data, &req); err != nil {
			result.Message = "submit 参数错误"
			return result
		}
		if task.CreatedBy != userID {
			result.Message = "无权提交"
			return result
		}
		if task.Status != config.StatusDraft && task.Status != config.StatusToCorrect {
			result.Message = "状态不允许"
			return result
		}
		if task.Version != req.Version {
			result.Message = "版本冲突"
			return result
		}
		var assignee models.User
		if tx.First(&assignee, req.AssignedTo).Error != nil || assignee.Role != config.RoleUnderwriter {
			result.Message = "处理人无效"
			return result
		}
		if !hasEvidenceCategory(req.Evidences, config.EvidSubmit) {
			result.Message = "缺少提交证据"
			return result
		}
		oldStatus := task.Status
		task.Status = config.StatusPendingVerify
		task.AssignedTo = &req.AssignedTo
		task.CurrentHandler = &req.AssignedTo
		task.Version++
		task.UpdatedAt = time.Now()
		tx.Save(&task)
		h.createAttachments(tx, task.ID, req.Evidences, userID)
		remark := req.Remark
		if remark == "" {
			remark = "批量提交"
		}
		h.createProcessingRecord(tx, task.ID, userID, "submit", oldStatus, config.StatusPendingVerify, remark, req.Version, ip, ua)
		result.Success = true
		result.Message = "提交成功"

	case "verify_pass":
		var req VerifyTaskReq
		if err := json.Unmarshal(item.Data, &req); err != nil {
			result.Message = "verify 参数错误"
			return result
		}
		if task.Status != config.StatusPendingVerify && task.Status != config.StatusVerifying {
			result.Message = "状态不允许"
			return result
		}
		if task.CurrentHandler == nil || *task.CurrentHandler != userID {
			result.Message = "非处理人"
			return result
		}
		if task.Version != req.Version {
			result.Message = "版本冲突"
			return result
		}
		if !hasEvidenceCategory(req.Evidences, config.EvidVerify) {
			result.Message = "缺少核验证据"
			return result
		}
		oldStatus := task.Status
		task.Status = config.StatusPendingArchive
		task.Version++
		task.UpdatedAt = time.Now()
		tx.Save(&task)
		h.createAttachments(tx, task.ID, req.Evidences, userID)
		remark := req.Remark
		if remark == "" {
			remark = "批量核验通过"
		}
		h.createProcessingRecord(tx, task.ID, userID, "verify_pass", oldStatus, config.StatusPendingArchive, remark, req.Version, ip, ua)
		result.Success = true
		result.Message = "核验通过"

	case "verify_reject":
		var req VerifyTaskReq
		if err := json.Unmarshal(item.Data, &req); err != nil {
			result.Message = "verify 参数错误"
			return result
		}
		if task.Status != config.StatusPendingVerify && task.Status != config.StatusVerifying {
			result.Message = "状态不允许"
			return result
		}
		if task.CurrentHandler == nil || *task.CurrentHandler != userID {
			result.Message = "非处理人"
			return result
		}
		if task.Version != req.Version {
			result.Message = "版本冲突"
			return result
		}
		if req.ExceptionType == "" || req.ExceptionReason == "" {
			result.Message = "缺少异常信息"
			return result
		}
		if !hasEvidenceCategory(req.Evidences, config.EvidVerify) {
			result.Message = "缺少核验证据"
			return result
		}
		oldStatus := task.Status
		task.Status = config.StatusToCorrect
		task.CurrentHandler = &task.CreatedBy
		task.Version++
		task.UpdatedAt = time.Now()
		tx.Save(&task)
		h.createAttachments(tx, task.ID, req.Evidences, userID)
		exc := models.ExceptionLog{
			TaskID:          task.ID,
			UserID:          userID,
			ExceptionType:   req.ExceptionType,
			ExceptionReason: req.ExceptionReason,
			Evidence:        req.Remark,
			Handled:         false,
			CreatedAt:       time.Now(),
		}
		tx.Create(&exc)
		remark := req.Remark
		if remark == "" {
			remark = req.ExceptionReason
		}
		h.createProcessingRecord(tx, task.ID, userID, "verify_reject", oldStatus, config.StatusToCorrect, remark, req.Version, ip, ua)
		result.Success = true
		result.Message = "已驳回"

	case "archive_approve":
		var req ArchiveTaskReq
		if err := json.Unmarshal(item.Data, &req); err != nil {
			result.Message = "archive 参数错误"
			return result
		}
		if task.Status != config.StatusPendingArchive {
			result.Message = "状态不允许"
			return result
		}
		if task.Version != req.Version {
			result.Message = "版本冲突"
			return result
		}
		if req.AuditNote == "" {
			result.Message = "缺少审计备注"
			return result
		}
		if !hasEvidenceCategory(req.Evidences, config.EvidArchive) {
			result.Message = "缺少归档证据"
			return result
		}
		oldStatus := task.Status
		task.Status = config.StatusArchived
		task.Version++
		task.UpdatedAt = time.Now()
		tx.Save(&task)
		h.createAttachments(tx, task.ID, req.Evidences, userID)
		note := models.AuditNote{
			TaskID:         task.ID,
			UserID:         userID,
			Note:           req.AuditNote,
			StatusSnapshot: config.StatusPendingArchive,
			CreatedAt:      time.Now(),
		}
		tx.Create(&note)
		remark := req.Remark
		if remark == "" {
			remark = "批量归档通过"
		}
		h.createProcessingRecord(tx, task.ID, userID, "archive_approve", oldStatus, config.StatusArchived, remark, req.Version, ip, ua)
		result.Success = true
		result.Message = "已归档"

	case "archive_reject":
		var req ArchiveTaskReq
		if err := json.Unmarshal(item.Data, &req); err != nil {
			result.Message = "archive 参数错误"
			return result
		}
		if task.Status != config.StatusPendingArchive {
			result.Message = "状态不允许"
			return result
		}
		if task.Version != req.Version {
			result.Message = "版本冲突"
			return result
		}
		if req.AuditNote == "" {
			result.Message = "缺少审计备注"
			return result
		}
		if !hasEvidenceCategory(req.Evidences, config.EvidArchive) {
			result.Message = "缺少归档证据"
			return result
		}
		oldStatus := task.Status
		task.Status = config.StatusRejected
		task.Version++
		task.UpdatedAt = time.Now()
		tx.Save(&task)
		h.createAttachments(tx, task.ID, req.Evidences, userID)
		note := models.AuditNote{
			TaskID:         task.ID,
			UserID:         userID,
			Note:           req.AuditNote,
			StatusSnapshot: config.StatusPendingArchive,
			CreatedAt:      time.Now(),
		}
		tx.Create(&note)
		exc := models.ExceptionLog{
			TaskID:          task.ID,
			UserID:          userID,
			ExceptionType:   config.ExcConflict,
			ExceptionReason: req.AuditNote,
			Evidence:        req.Remark,
			Handled:         false,
			CreatedAt:       time.Now(),
		}
		tx.Create(&exc)
		remark := req.Remark
		if remark == "" {
			remark = req.AuditNote
		}
		h.createProcessingRecord(tx, task.ID, userID, "archive_reject", oldStatus, config.StatusRejected, remark, req.Version, ip, ua)
		result.Success = true
		result.Message = "已驳回归档"

	case "resubmit":
		var req ResubmitTaskReq
		if err := json.Unmarshal(item.Data, &req); err != nil {
			result.Message = "resubmit 参数错误"
			return result
		}
		if task.Status != config.StatusToCorrect {
			result.Message = "状态不允许"
			return result
		}
		if task.CreatedBy != userID {
			result.Message = "无权操作"
			return result
		}
		if task.Version != req.Version {
			result.Message = "版本冲突"
			return result
		}
		if !hasEvidenceCategory(req.Evidences, config.EvidResubmit, config.EvidCorrect) {
			result.Message = "缺少补正证据"
			return result
		}
		oldStatus := task.Status
		task.Status = config.StatusPendingVerify
		if task.AssignedTo != nil {
			task.CurrentHandler = task.AssignedTo
		}
		task.Version++
		task.UpdatedAt = time.Now()
		tx.Save(&task)
		h.createAttachments(tx, task.ID, req.Evidences, userID)
		tx.Model(&models.ExceptionLog{}).
			Where("task_id = ? AND handled = ?", task.ID, false).
			Update("handled", true)
		remark := req.Remark
		if remark == "" {
			remark = "批量重提"
		}
		h.createProcessingRecord(tx, task.ID, userID, "resubmit", oldStatus, config.StatusPendingVerify, remark, req.Version, ip, ua)
		result.Success = true
		result.Message = "重新提交成功"

	default:
		result.Message = "未知 action: " + item.Action
	}
	return result
}

func (h *TaskHandler) BatchProcess(c *gin.Context) {
	var req BatchReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "请求参数错误", "data": nil})
		return
	}

	userID := middleware.GetUserID(c)
	role := middleware.GetUserRole(c)
	ip, ua := h.getClientInfo(c)

	results := make([]BatchResultItem, 0, len(req.Items))
	for _, item := range req.Items {
		allowed := false
		switch item.Action {
		case "submit", "resubmit":
			allowed = role == config.RoleManager
		case "verify_pass", "verify_reject":
			allowed = role == config.RoleUnderwriter
		case "archive_approve", "archive_reject":
			allowed = role == config.RoleAuditor
		}
		if !allowed {
			results = append(results, BatchResultItem{
				TaskID:  item.TaskID,
				Action:  item.Action,
				Success: false,
				Message: "无权执行该动作",
			})
			continue
		}

		var r BatchResultItem
		h.db.Transaction(func(tx *gorm.DB) error {
			r = h.processSingleBatch(tx, item, userID, ip, ua)
			return nil
		})
		results = append(results, r)
	}

	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "批量处理完成", "data": results})
}

func (h *TaskHandler) AddNote(c *gin.Context) {
	if !middleware.IsAuditor(c) {
		c.JSON(http.StatusForbidden, gin.H{"code": 403, "message": "仅审计可添加备注", "data": nil})
		return
	}

	id := c.Param("id")
	var req AddNoteReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "请求参数错误", "data": nil})
		return
	}

	var task models.RenewalTask
	if err := h.db.First(&task, "id = ?", id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"code": 404, "message": "任务不存在", "data": nil})
		return
	}

	userID := middleware.GetUserID(c)
	note := models.AuditNote{
		TaskID:         id,
		UserID:         userID,
		Note:           req.Content,
		StatusSnapshot: task.Status,
		CreatedAt:      time.Now(),
	}
	if err := h.db.Create(&note).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "添加失败", "data": nil})
		return
	}

	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "添加成功", "data": note})
}

func (h *TaskHandler) AddAttachment(c *gin.Context) {
	id := c.Param("id")
	var req AttachmentReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "请求参数错误", "data": nil})
		return
	}

	var task models.RenewalTask
	if err := h.db.First(&task, "id = ?", id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"code": 404, "message": "任务不存在", "data": nil})
		return
	}

	userID := middleware.GetUserID(c)
	att := models.Attachment{
		TaskID:           id,
		FileName:         req.FileName,
		FilePath:         req.FilePath,
		FileType:         req.FileType,
		EvidenceCategory: req.EvidenceCategory,
		UploadedBy:       userID,
		UploadedAt:       time.Now(),
	}
	if err := h.db.Create(&att).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "上传失败", "data": nil})
		return
	}

	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "上传成功", "data": att})
}

func (h *TaskHandler) CreateBatch(c *gin.Context) {
	if !middleware.IsManager(c) && !middleware.IsAuditor(c) {
		c.JSON(http.StatusForbidden, gin.H{"code": 403, "message": "无权限创建批次", "data": nil})
		return
	}

	var req CreateBatchReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "请求参数错误", "data": nil})
		return
	}

	var existing int64
	h.db.Model(&models.BatchImport{}).Where("batch_no = ?", req.BatchNo).Count(&existing)
	if existing > 0 {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "批次号重复", "data": nil})
		return
	}

	userID := middleware.GetUserID(c)
	batch := models.BatchImport{
		BatchNo:          req.BatchNo,
		FileName:         req.FileName,
		Source:           req.Source,
		TotalCount:       req.TotalCount,
		SuccessCount:     0,
		FailCount:        0,
		DifferenceDetail: req.DifferenceDetail,
		ImportedBy:       userID,
		ImportedAt:       time.Now(),
	}
	if err := h.db.Create(&batch).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "创建批次失败", "data": nil})
		return
	}

	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "创建成功", "data": batch})
}

func (h *TaskHandler) ListBatches(c *gin.Context) {
	var batches []models.BatchImport
	h.db.Preload("Importer").Order("imported_at DESC").Find(&batches)
	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "成功", "data": batches})
}
