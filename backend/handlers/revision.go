package handlers

import (
	"fmt"
	"knowledge-revision/middleware"
	"knowledge-revision/models"
	"knowledge-revision/utils"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
)

type CreateRevisionRequest struct {
	Title       string `json:"title" binding:"required"`
	Category    string `json:"category"`
	Description string `json:"description"`
	Priority    string `json:"priority"`
}

type UpdateStatusRequest struct {
	Version  int    `json:"version" binding:"required"`
	Opinion  string `json:"opinion"`
	Evidence string `json:"evidence"`
	Content  string `json:"content"`
	Handler  string `json:"handler"`
}

type SupplementRequest struct {
	Version  int    `json:"version" binding:"required"`
	Opinion  string `json:"opinion"`
	Evidence string `json:"evidence"`
	Content  string `json:"content"`
	Field    string `json:"field"`
}

type ListQuery struct {
	Status   string `form:"status"`
	Group    string `form:"group"`
	Category string `form:"category"`
	Keyword  string `form:"keyword"`
	Page     int    `form:"page,default=1"`
	PageSize int    `form:"page_size,default=20"`
}

func GetRevisionList(c *gin.Context) {
	var query ListQuery
	if err := c.ShouldBindQuery(&query); err != nil {
		utils.Error(c, 400, "参数错误: "+err.Error())
		return
	}

	db := utils.GetDB()
	var revisions []models.KnowledgeRevision
	var total int64

	queryDB := db.Model(&models.KnowledgeRevision{})

	if query.Status != "" {
		queryDB = queryDB.Where("status = ?", query.Status)
	}

	if query.Group == "pending" {
		queryDB = queryDB.Where("status IN ?", []models.RevisionStatus{
			models.StatusPendingDispatch,
			models.StatusFeedbackPending,
			models.StatusRevisionPending,
			models.StatusConfirmPending,
		})
	} else if query.Group == "processing" {
		queryDB = queryDB.Where("status IN ?", []models.RevisionStatus{
			models.StatusFeedbackDone,
			models.StatusRevisionDone,
			models.StatusReturned,
			models.StatusOverdue,
		})
	} else if query.Group == "closed" {
		queryDB = queryDB.Where("status = ?", models.StatusClosed)
	}

	if query.Category != "" {
		queryDB = queryDB.Where("category = ?", query.Category)
	}

	if query.Keyword != "" {
		keyword := "%" + query.Keyword + "%"
		queryDB = queryDB.Where("title LIKE ? OR revision_no LIKE ? OR description LIKE ?", keyword, keyword, keyword)
	}

	queryDB.Count(&total)

	offset := (query.Page - 1) * query.PageSize
	queryDB.Order("created_at DESC").Offset(offset).Limit(query.PageSize).Find(&revisions)

	var stats map[string]int64
	var pendingCount, processingCount, closedCount int64
	db.Model(&models.KnowledgeRevision{}).Where("status IN ?", []models.RevisionStatus{
		models.StatusPendingDispatch,
		models.StatusFeedbackPending,
		models.StatusRevisionPending,
		models.StatusConfirmPending,
	}).Count(&pendingCount)
	db.Model(&models.KnowledgeRevision{}).Where("status IN ?", []models.RevisionStatus{
		models.StatusFeedbackDone,
		models.StatusRevisionDone,
		models.StatusReturned,
		models.StatusOverdue,
	}).Count(&processingCount)
	db.Model(&models.KnowledgeRevision{}).Where("status = ?", models.StatusClosed).Count(&closedCount)

	stats = map[string]int64{
		"pending":    pendingCount,
		"processing": processingCount,
		"closed":     closedCount,
		"total":      total,
	}

	utils.Success(c, gin.H{
		"list":     revisions,
		"total":    total,
		"page":     query.Page,
		"pageSize": query.PageSize,
		"stats":    stats,
	})
}

func GetRevisionDetail(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		utils.Error(c, 400, "无效的ID")
		return
	}

	db := utils.GetDB()
	var revision models.KnowledgeRevision
	if err := db.Where("id = ?", id).First(&revision).Error; err != nil {
		utils.Error(c, 404, "知识修订单不存在")
		return
	}

	var records []models.ProcessingRecord
	db.Where("revision_id = ?", id).Order("created_at DESC").Find(&records)

	var attachments []models.Attachment
	db.Where("revision_id = ?", id).Order("created_at DESC").Find(&attachments)

	var auditLogs []models.AuditLog
	db.Where("revision_id = ?", id).Order("created_at DESC").Find(&auditLogs)

	username, roleStr, _ := utils.GetCurrentUser(c)
	role := models.UserRole(roleStr)
	nextStatuses := utils.GetNextStatuses(revision.Status, role)

	var canOperate bool
	canOperate = len(nextStatuses) > 0

	isHandler := true
	if revision.CurrentHandler != "" {
		isHandler = revision.CurrentHandler == username
	}

	utils.Success(c, gin.H{
		"revision":    revision,
		"records":     records,
		"attachments": attachments,
		"auditLogs":   auditLogs,
		"nextStatuses": nextStatuses,
		"canOperate":  canOperate,
		"isHandler":   isHandler,
	})
}

func CreateRevision(c *gin.Context) {
	var req CreateRevisionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, 400, "参数错误: "+err.Error())
		return
	}

	username, roleStr, _ := utils.GetCurrentUser(c)
	role := models.UserRole(roleStr)

	if role != models.RoleQualitySupervisor {
		middleware.LogException(models.ExceptionPermissionDenied, c, "无权限创建知识修订单", "角色: "+string(role), nil, "")
		utils.Error(c, 403, "只有质检主管可以创建知识修订单")
		return
	}

	db := utils.GetDB()

	revision := models.KnowledgeRevision{
		RevisionNo:      utils.GenerateRevisionNo("KD"),
		Title:           req.Title,
		Category:        req.Category,
		Description:     req.Description,
		Status:          models.StatusPendingDispatch,
		Source:          models.SourceSingle,
		Version:         1,
		Priority:        req.Priority,
		LastOpinion:     "新登记，待派发",
		LastOperator:    username,
		LastOperateAt:   &time.Time{},
	}
	now := time.Now()
	revision.LastOperateAt = &now

	if err := db.Create(&revision).Error; err != nil {
		utils.Error(c, 500, "创建失败: "+err.Error())
		return
	}

	middleware.CreateProcessingRecord(
		revision.ID,
		models.ActionCreate,
		"",
		models.StatusPendingDispatch,
		username,
		"",
		"创建知识修订单",
		"",
		1,
		utils.GetClientIP(c),
	)

	middleware.LogAudit(models.AuditCreate, c, "创建知识修订单", fmt.Sprintf("创建单据: %s", revision.RevisionNo), &revision.ID, "", true, "")

	utils.Success(c, revision)
}

func DispatchRevision(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		utils.Error(c, 400, "无效的ID")
		return
	}

	var req UpdateStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, 400, "参数错误: "+err.Error())
		return
	}

	db := utils.GetDB()
	var revision models.KnowledgeRevision
	if err := db.Where("id = ?", id).First(&revision).Error; err != nil {
		utils.Error(c, 404, "知识修订单不存在")
		return
	}

	username, roleStr, _ := utils.GetCurrentUser(c)
	role := models.UserRole(roleStr)

	if revision.Version != req.Version {
		middleware.LogException(models.ExceptionVersionMismatch, c,
			fmt.Sprintf("版本号不匹配，提交版本: %d, 当前版本: %d", req.Version, revision.Version),
			"旧版本提交", &revision.ID, "")
		utils.Error(c, 409, fmt.Sprintf("版本冲突，当前版本为 %d，请刷新后重试", revision.Version))
		return
	}

	if req.Handler == "" {
		utils.Error(c, 400, "请指定处理人")
		return
	}

	var targetStatus models.RevisionStatus
	switch revision.Status {
	case models.StatusPendingDispatch:
		targetStatus = models.StatusFeedbackPending
	case models.StatusFeedbackDone:
		targetStatus = models.StatusRevisionPending
	case models.StatusRevisionDone:
		targetStatus = models.StatusConfirmPending
	default:
		middleware.LogException(models.ExceptionStatusConflict, c,
			fmt.Sprintf("状态冲突，当前状态 %s 不允许派发", revision.Status),
			fmt.Sprintf("当前状态: %s", revision.Status), &revision.ID, "")
		utils.Error(c, 400, fmt.Sprintf("当前状态 %s 不允许派发", utils.GetStatusName(revision.Status)))
		return
	}

	canTransition, _ := utils.CanTransition(revision.Status, targetStatus, role)
	if !canTransition {
		middleware.LogException(models.ExceptionCrossRole, c,
			fmt.Sprintf("角色 %s 无权在状态 %s 执行派发操作", role, revision.Status),
			"角色权限不足", &revision.ID, "")
		utils.Error(c, 403, "权限不足，无权执行该操作")
		return
	}

	if req.Handler == "" {
		middleware.LogException(models.ExceptionMissingEvidence, c,
			"派发缺少处理人", "处理人为空", &revision.ID, "")
		utils.Error(c, 400, "请指定处理人")
		return
	}

	var handlerUser models.User
	if err := db.Where("username = ?", req.Handler).First(&handlerUser).Error; err != nil {
		utils.Error(c, 400, "指定的处理人不存在")
		return
	}

	if middleware.CheckDuplicateSubmission(revision.ID, models.ActionDispatch, username, revision.Version) {
		middleware.LogException(models.ExceptionDuplicateSubmit, c,
			fmt.Sprintf("用户 %s 重复派发，单据版本: %d", username, revision.Version),
			"重复提交", &revision.ID, "")
		utils.Error(c, 409, "请勿重复提交")
		return
	}

	oldStatus := revision.Status
	newVersion := revision.Version + 1

	updates := map[string]interface{}{
		"status":          targetStatus,
		"current_handler": req.Handler,
		"version":         newVersion,
		"last_operator":   username,
		"last_opinion":    req.Opinion,
		"last_operate_at": time.Now(),
	}

	if err := db.Model(&revision).Updates(updates).Error; err != nil {
		utils.Error(c, 500, "更新失败: "+err.Error())
		return
	}

	middleware.CreateProcessingRecord(
		revision.ID,
		models.ActionDispatch,
		oldStatus,
		targetStatus,
		username,
		"",
		req.Opinion,
		"",
		newVersion,
		utils.GetClientIP(c),
	)

	middleware.LogAudit(models.AuditStatus, c, "派发知识修订单",
		fmt.Sprintf("从 %s 变更为 %s，处理人: %s", utils.GetStatusName(oldStatus), utils.GetStatusName(targetStatus), req.Handler),
		&revision.ID, "", true, "")

	db.Where("id = ?", id).First(&revision)
	utils.Success(c, revision)
}

func SubmitFeedback(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		utils.Error(c, 400, "无效的ID")
		return
	}

	var req UpdateStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, 400, "参数错误: "+err.Error())
		return
	}

	db := utils.GetDB()
	var revision models.KnowledgeRevision
	if err := db.Where("id = ?", id).First(&revision).Error; err != nil {
		utils.Error(c, 404, "知识修订单不存在")
		return
	}

	username, roleStr, _ := utils.GetCurrentUser(c)
	role := models.UserRole(roleStr)

	if revision.Version != req.Version {
		middleware.LogException(models.ExceptionVersionMismatch, c,
			fmt.Sprintf("版本号不匹配，提交版本: %d, 当前版本: %d", req.Version, revision.Version),
			"旧版本提交", &revision.ID, "")
		utils.Error(c, 409, fmt.Sprintf("版本冲突，当前版本为 %d，请刷新后重试", revision.Version))
		return
	}

	var targetStatus models.RevisionStatus
	var action models.ProcessingAction

	if revision.Status == models.StatusReturned {
		targetStatus = models.StatusFeedbackPending
		action = models.ActionFeedbackSupplement
	} else {
		targetStatus = models.StatusFeedbackDone
		action = models.ActionFeedbackSubmit
	}

	canTransition, _ := utils.CanTransition(revision.Status, targetStatus, role)
	if !canTransition {
		middleware.LogException(models.ExceptionCrossRole, c,
			fmt.Sprintf("角色 %s 无权在状态 %s 提交反馈", role, revision.Status),
			"角色权限不足", &revision.ID, "")
		utils.Error(c, 403, "权限不足，无权执行该操作")
		return
	}

	if revision.CurrentHandler != "" && revision.CurrentHandler != username {
		middleware.LogException(models.ExceptionPermissionDenied, c,
			fmt.Sprintf("用户 %s 不是当前处理人，当前处理人: %s", username, revision.CurrentHandler),
			"非当前处理人", &revision.ID, "")
		utils.Error(c, 403, "您不是该单据的当前处理人")
		return
	}

	if req.Content == "" && req.Evidence == "" {
		middleware.LogException(models.ExceptionMissingEvidence, c,
			"提交反馈缺少内容和证据", "反馈内容和证据均为空", &revision.ID, "")
		utils.Error(c, 400, "请提供反馈内容或证据材料")
		return
	}

	if req.Evidence == "" {
		middleware.LogException(models.ExceptionMissingEvidence, c,
			"提交反馈缺少证据", "证据材料为空", &revision.ID, "")
		utils.Error(c, 400, "请提供证据材料")
		return
	}

	if middleware.CheckDuplicateSubmission(revision.ID, action, username, revision.Version) {
		middleware.LogException(models.ExceptionDuplicateSubmit, c,
			fmt.Sprintf("用户 %s 重复提交反馈，单据版本: %d", username, revision.Version),
			"重复提交", &revision.ID, "")
		utils.Error(c, 409, "请勿重复提交")
		return
	}

	oldStatus := revision.Status
	newVersion := revision.Version + 1
	now := time.Now()

	updates := map[string]interface{}{
		"status":            targetStatus,
		"version":           newVersion,
		"feedback_content":  req.Content,
		"feedback_by":       username,
		"feedback_at":       now,
		"feedback_evidence": req.Evidence,
		"last_operator":     username,
		"last_opinion":      req.Opinion,
		"last_operate_at":   now,
		"exception_reason":  "",
	}

	if err := db.Model(&revision).Updates(updates).Error; err != nil {
		utils.Error(c, 500, "更新失败: "+err.Error())
		return
	}

	middleware.CreateProcessingRecord(
		revision.ID,
		action,
		oldStatus,
		targetStatus,
		username,
		"",
		req.Opinion,
		req.Evidence,
		newVersion,
		utils.GetClientIP(c),
	)

	middleware.LogAudit(models.AuditStatus, c, "提交知识库反馈",
		fmt.Sprintf("从 %s 变更为 %s", utils.GetStatusName(oldStatus), utils.GetStatusName(targetStatus)),
		&revision.ID, "", true, "")

	db.Where("id = ?", id).First(&revision)
	utils.Success(c, revision)
}

func SubmitRevision(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		utils.Error(c, 400, "无效的ID")
		return
	}

	var req UpdateStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, 400, "参数错误: "+err.Error())
		return
	}

	db := utils.GetDB()
	var revision models.KnowledgeRevision
	if err := db.Where("id = ?", id).First(&revision).Error; err != nil {
		utils.Error(c, 404, "知识修订单不存在")
		return
	}

	username, roleStr, _ := utils.GetCurrentUser(c)
	role := models.UserRole(roleStr)

	if revision.Version != req.Version {
		middleware.LogException(models.ExceptionVersionMismatch, c,
			fmt.Sprintf("版本号不匹配，提交版本: %d, 当前版本: %d", req.Version, revision.Version),
			"旧版本提交", &revision.ID, "")
		utils.Error(c, 409, fmt.Sprintf("版本冲突，当前版本为 %d，请刷新后重试", revision.Version))
		return
	}

	var targetStatus models.RevisionStatus
	var action models.ProcessingAction

	if revision.Status == models.StatusReturned {
		targetStatus = models.StatusRevisionPending
		action = models.ActionRevisionSupplement
	} else {
		targetStatus = models.StatusRevisionDone
		action = models.ActionRevisionSubmit
	}

	canTransition, _ := utils.CanTransition(revision.Status, targetStatus, role)
	if !canTransition {
		middleware.LogException(models.ExceptionCrossRole, c,
			fmt.Sprintf("角色 %s 无权在状态 %s 提交修订", role, revision.Status),
			"角色权限不足", &revision.ID, "")
		utils.Error(c, 403, "权限不足，无权执行该操作")
		return
	}

	if revision.CurrentHandler != "" && revision.CurrentHandler != username {
		if role != models.RoleQualitySupervisor {
			middleware.LogException(models.ExceptionPermissionDenied, c,
				fmt.Sprintf("用户 %s 不是当前处理人", username),
				"非当前处理人", &revision.ID, "")
			utils.Error(c, 403, "您不是该单据的当前处理人")
			return
		}
	}

	if req.Content == "" {
		middleware.LogException(models.ExceptionMissingEvidence, c,
			"提交修订缺少内容", "修订内容为空", &revision.ID, "")
		utils.Error(c, 400, "请提供修订内容")
		return
	}

	if req.Evidence == "" {
		middleware.LogException(models.ExceptionMissingEvidence, c,
			"提交修订缺少证据", "证据材料为空", &revision.ID, "")
		utils.Error(c, 400, "请提供证据材料")
		return
	}

	if middleware.CheckDuplicateSubmission(revision.ID, action, username, revision.Version) {
		middleware.LogException(models.ExceptionDuplicateSubmit, c,
			fmt.Sprintf("用户 %s 重复提交修订，单据版本: %d", username, revision.Version),
			"重复提交", &revision.ID, "")
		utils.Error(c, 409, "请勿重复提交")
		return
	}

	oldStatus := revision.Status
	newVersion := revision.Version + 1
	now := time.Now()

	updates := map[string]interface{}{
		"status":            targetStatus,
		"version":           newVersion,
		"revision_content":  req.Content,
		"revision_by":       username,
		"revision_at":       now,
		"revision_evidence": req.Evidence,
		"last_operator":     username,
		"last_opinion":      req.Opinion,
		"last_operate_at":   now,
		"exception_reason":  "",
	}

	if err := db.Model(&revision).Updates(updates).Error; err != nil {
		utils.Error(c, 500, "更新失败: "+err.Error())
		return
	}

	middleware.CreateProcessingRecord(
		revision.ID,
		action,
		oldStatus,
		targetStatus,
		username,
		"",
		req.Opinion,
		req.Evidence,
		newVersion,
		utils.GetClientIP(c),
	)

	middleware.LogAudit(models.AuditStatus, c, "提交内容修订",
		fmt.Sprintf("从 %s 变更为 %s", utils.GetStatusName(oldStatus), utils.GetStatusName(targetStatus)),
		&revision.ID, "", true, "")

	db.Where("id = ?", id).First(&revision)
	utils.Success(c, revision)
}

func ConfirmRevision(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		utils.Error(c, 400, "无效的ID")
		return
	}

	var req UpdateStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, 400, "参数错误: "+err.Error())
		return
	}

	db := utils.GetDB()
	var revision models.KnowledgeRevision
	if err := db.Where("id = ?", id).First(&revision).Error; err != nil {
		utils.Error(c, 404, "知识修订单不存在")
		return
	}

	username, roleStr, _ := utils.GetCurrentUser(c)
	role := models.UserRole(roleStr)

	if revision.Version != req.Version {
		middleware.LogException(models.ExceptionVersionMismatch, c,
			fmt.Sprintf("版本号不匹配，提交版本: %d, 当前版本: %d", req.Version, revision.Version),
			"旧版本提交", &revision.ID, "")
		utils.Error(c, 409, fmt.Sprintf("版本冲突，当前版本为 %d，请刷新后重试", revision.Version))
		return
	}

	targetStatus := models.StatusClosed
	action := models.ActionConfirm

	canTransition, _ := utils.CanTransition(revision.Status, targetStatus, role)
	if !canTransition {
		middleware.LogException(models.ExceptionCrossRole, c,
			fmt.Sprintf("角色 %s 无权在状态 %s 执行确认发布", role, revision.Status),
			"角色权限不足", &revision.ID, "")
		utils.Error(c, 403, "权限不足，无权执行该操作")
		return
	}

	if middleware.CheckDuplicateSubmission(revision.ID, action, username, revision.Version) {
		middleware.LogException(models.ExceptionDuplicateSubmit, c,
			fmt.Sprintf("用户 %s 重复确认发布，单据版本: %d", username, revision.Version),
			"重复提交", &revision.ID, "")
		utils.Error(c, 409, "请勿重复提交")
		return
	}

	if revision.CurrentHandler != "" && revision.CurrentHandler != username {
		middleware.LogException(models.ExceptionPermissionDenied, c,
			fmt.Sprintf("用户 %s 不是当前处理人，无权发布确认，处理人: %s", username, revision.CurrentHandler),
			"非当前处理人", &revision.ID, "")
		utils.Error(c, 403, "您不是该单据的当前处理人")
		return
	}

	oldStatus := revision.Status
	newVersion := revision.Version + 1
	now := time.Now()

	updates := map[string]interface{}{
		"status":          targetStatus,
		"version":         newVersion,
		"confirm_remark":  req.Opinion,
		"confirm_by":      username,
		"confirm_at":      now,
		"current_handler": "",
		"last_operator":   username,
		"last_opinion":    "已发布归档",
		"last_operate_at": now,
	}

	if err := db.Model(&revision).Updates(updates).Error; err != nil {
		utils.Error(c, 500, "更新失败: "+err.Error())
		return
	}

	middleware.CreateProcessingRecord(
		revision.ID,
		action,
		oldStatus,
		targetStatus,
		username,
		"",
		req.Opinion,
		req.Evidence,
		newVersion,
		utils.GetClientIP(c),
	)

	middleware.LogAudit(models.AuditStatus, c, "确认发布",
		fmt.Sprintf("从 %s 变更为 %s", utils.GetStatusName(oldStatus), utils.GetStatusName(targetStatus)),
		&revision.ID, "", true, "")

	db.Where("id = ?", id).First(&revision)
	utils.Success(c, revision)
}

func ReturnRevision(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		utils.Error(c, 400, "无效的ID")
		return
	}

	var req UpdateStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, 400, "参数错误: "+err.Error())
		return
	}

	db := utils.GetDB()
	var revision models.KnowledgeRevision
	if err := db.Where("id = ?", id).First(&revision).Error; err != nil {
		utils.Error(c, 404, "知识修订单不存在")
		return
	}

	username, roleStr, _ := utils.GetCurrentUser(c)
	role := models.UserRole(roleStr)

	if revision.Version != req.Version {
		middleware.LogException(models.ExceptionVersionMismatch, c,
			fmt.Sprintf("版本号不匹配，提交版本: %d, 当前版本: %d", req.Version, revision.Version),
			"旧版本提交", &revision.ID, "")
		utils.Error(c, 409, fmt.Sprintf("版本冲突，当前版本为 %d，请刷新后重试", revision.Version))
		return
	}

	targetStatus := models.StatusReturned

	canTransition, _ := utils.CanTransition(revision.Status, targetStatus, role)
	if !canTransition {
		middleware.LogException(models.ExceptionCrossRole, c,
			fmt.Sprintf("角色 %s 无权在状态 %s 执行退回", role, revision.Status),
			"角色权限不足", &revision.ID, "")
		utils.Error(c, 403, "权限不足，无权执行该操作")
		return
	}

	if req.Opinion == "" {
		middleware.LogException(models.ExceptionMissingEvidence, c,
			"退回操作缺少原因", "退回原因为空", &revision.ID, "")
		utils.Error(c, 400, "请填写退回原因")
		return
	}

	if req.Evidence == "" {
		middleware.LogException(models.ExceptionMissingEvidence, c,
			"退回操作缺少证据", "证据为空", &revision.ID, "")
		utils.Error(c, 400, "退回操作需要提供证据")
		return
	}

	if middleware.CheckDuplicateSubmission(revision.ID, models.ActionReturn, username, revision.Version) {
		middleware.LogException(models.ExceptionDuplicateSubmit, c,
			fmt.Sprintf("用户 %s 重复执行退回操作，单据版本: %d", username, revision.Version),
			"重复提交", &revision.ID, "")
		utils.Error(c, 409, "请勿重复提交")
		return
	}

	oldStatus := revision.Status
	newVersion := revision.Version + 1
	now := time.Now()

	updates := map[string]interface{}{
		"status":           targetStatus,
		"version":          newVersion,
		"last_operator":    username,
		"last_opinion":     req.Opinion,
		"last_operate_at":  now,
		"exception_reason": req.Opinion,
	}

	if err := db.Model(&revision).Updates(updates).Error; err != nil {
		utils.Error(c, 500, "更新失败: "+err.Error())
		return
	}

	middleware.CreateProcessingRecord(
		revision.ID,
		models.ActionReturn,
		oldStatus,
		targetStatus,
		username,
		"",
		req.Opinion,
		req.Evidence,
		newVersion,
		utils.GetClientIP(c),
	)

	middleware.LogAudit(models.AuditStatus, c, "退回补正",
		fmt.Sprintf("从 %s 变更为 %s，原因: %s", utils.GetStatusName(oldStatus), utils.GetStatusName(targetStatus), req.Opinion),
		&revision.ID, "", true, "")

	db.Where("id = ?", id).First(&revision)
	utils.Success(c, revision)
}

func SupplementField(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		utils.Error(c, 400, "无效的ID")
		return
	}

	var req SupplementRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, 400, "参数错误: "+err.Error())
		return
	}

	db := utils.GetDB()
	var revision models.KnowledgeRevision
	if err := db.Where("id = ?", id).First(&revision).Error; err != nil {
		utils.Error(c, 404, "知识修订单不存在")
		return
	}

	username, roleStr, _ := utils.GetCurrentUser(c)
	role := models.UserRole(roleStr)

	if revision.Version != req.Version {
		middleware.LogException(models.ExceptionVersionMismatch, c,
			fmt.Sprintf("版本号不匹配，提交版本: %d, 当前版本: %d", req.Version, revision.Version),
			"旧版本提交", &revision.ID, "")
		utils.Error(c, 409, fmt.Sprintf("版本冲突，当前版本为 %d，请刷新后重试", revision.Version))
		return
	}

	canEdit := false
	if role == models.RoleQualitySupervisor {
		canEdit = true
	} else if role == models.RoleCustomerService && req.Field == "feedback" {
		canEdit = true
	}

	if !canEdit {
		middleware.LogException(models.ExceptionPermissionDenied, c,
			fmt.Sprintf("角色 %s 无权补正字段 %s", role, req.Field),
			"角色权限不足", &revision.ID, "")
		utils.Error(c, 403, "权限不足")
		return
	}

	if revision.CurrentHandler != "" && revision.CurrentHandler != username {
		middleware.LogException(models.ExceptionPermissionDenied, c,
			fmt.Sprintf("用户 %s 不是当前处理人，无权补正", username),
			"非当前处理人", &revision.ID, "")
		utils.Error(c, 403, "您不是该单据的当前处理人")
		return
	}

	if req.Content == "" && req.Evidence == "" {
		middleware.LogException(models.ExceptionMissingEvidence, c,
			"缺项补正未提供内容或证据", "content+evidence 均为空", &revision.ID, "")
		utils.Error(c, 400, "请提供补正的内容或证据")
		return
	}

	if middleware.CheckDuplicateSubmission(revision.ID, models.ActionUpdateSupplement, username, revision.Version) {
		middleware.LogException(models.ExceptionDuplicateSubmit, c,
			fmt.Sprintf("用户 %s 重复补正，版本: %d", username, revision.Version),
			"重复提交", &revision.ID, "")
		utils.Error(c, 409, "请勿重复提交")
		return
	}

	newVersion := revision.Version + 1
	now := time.Now()
	oldStatus := revision.Status

	updates := map[string]interface{}{
		"version":          newVersion,
		"last_operator":    username,
		"last_opinion":     "补正: " + req.Opinion,
		"last_operate_at":  now,
		"exception_reason": "",
	}

	if req.Field == "feedback" {
		if req.Content != "" {
			updates["feedback_content"] = req.Content
		}
		if req.Evidence != "" {
			updates["feedback_evidence"] = req.Evidence
		}
	} else if req.Field == "revision" {
		if req.Content != "" {
			updates["revision_content"] = req.Content
		}
		if req.Evidence != "" {
			updates["revision_evidence"] = req.Evidence
		}
	} else if req.Field == "basic" {
		if req.Content != "" {
			updates["description"] = req.Content
		}
	}

	if err := db.Model(&revision).Updates(updates).Error; err != nil {
		utils.Error(c, 500, "更新失败: "+err.Error())
		return
	}

	middleware.CreateProcessingRecord(
		revision.ID,
		models.ActionUpdateSupplement,
		oldStatus,
		oldStatus,
		username,
		"",
		"缺项补正: "+req.Opinion,
		req.Evidence,
		newVersion,
		utils.GetClientIP(c),
	)

	middleware.LogAudit(models.AuditUpdate, c, "缺项补正",
		fmt.Sprintf("补正字段: %s, 意见: %s", req.Field, req.Opinion),
		&revision.ID, "", true, "")

	db.Where("id = ?", id).First(&revision)
	utils.Success(c, revision)
}

func GetProcessingRecords(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		utils.Error(c, 400, "无效的ID")
		return
	}

	db := utils.GetDB()
	var records []models.ProcessingRecord
	if err := db.Where("revision_id = ?", id).Order("created_at DESC").Find(&records).Error; err != nil {
		utils.Error(c, 500, "查询失败")
		return
	}

	utils.Success(c, records)
}

func GetAuditLogs(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		utils.Error(c, 400, "无效的ID")
		return
	}

	db := utils.GetDB()
	var logs []models.AuditLog
	if err := db.Where("revision_id = ?", id).Order("created_at DESC").Find(&logs).Error; err != nil {
		utils.Error(c, 500, "查询失败")
		return
	}

	utils.Success(c, logs)
}

func GetExceptionLogs(c *gin.Context) {
	db := utils.GetDB()
	var logs []models.ExceptionLog
	db.Order("created_at DESC").Limit(50).Find(&logs)
	utils.Success(c, logs)
}
