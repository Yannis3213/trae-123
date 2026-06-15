package handlers

import (
	"fmt"
	"instrument-maintenance/internal/database"
	"instrument-maintenance/internal/middleware"
	"instrument-maintenance/internal/models"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

func ListMaintenanceOrders(c *fiber.Ctx) error {
	userCtx := middleware.GetCurrentUser(c)

	status := c.Query("status")
	phase := c.Query("phase")
	priority := c.Query("priority")
	keyword := c.Query("keyword")
	instrumentID := c.Query("instrument_id")
	assigneeID := c.Query("assignee_id")
	source := c.Query("source")
	batchImportID := c.Query("batch_import_id")
	isOverdue := c.Query("is_overdue")
	page, _ := strconv.Atoi(c.Query("page", "1"))
	pageSize, _ := strconv.Atoi(c.Query("page_size", "20"))

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	query := database.DB.Model(&models.MaintenanceOrder{}).
		Preload("Instrument").
		Preload("Assignee").
		Preload("Sampler").
		Preload("Supervisor").
		Preload("Manager").
		Preload("BatchImport").
		Where("is_deleted = ?", false)

	if status != "" {
		query = query.Where("status = ?", status)
	}
	if phase != "" {
		query = query.Where("current_phase = ?", phase)
	}
	if priority != "" {
		query = query.Where("priority = ?", priority)
	}
	if keyword != "" {
		query = query.Where("order_no LIKE ? OR title LIKE ? OR description LIKE ?",
			"%"+keyword+"%", "%"+keyword+"%", "%"+keyword+"%")
	}
	if instrumentID != "" {
		query = query.Where("instrument_id = ?", instrumentID)
	}
	if assigneeID != "" {
		query = query.Where("assignee_id = ?", assigneeID)
	}
	if source != "" {
		query = query.Where("source = ?", source)
	}
	if batchImportID != "" {
		query = query.Where("batch_import_id = ?", batchImportID)
	}
	if isOverdue == "true" {
		query = query.Where("due_date IS NOT NULL AND due_date < ? AND status NOT IN (?)",
			time.Now(), models.StatusClosed)
	}

	if userCtx.Role == string(models.RoleSampler) {
		query = query.Where("sampler_id = ? OR status = ?", userCtx.UserID, models.StatusPendingAssignment)
	} else if userCtx.Role == string(models.RoleInspectionSupervisor) {
		query = query.Where("supervisor_id = ? OR status IN (?, ?)", 
			userCtx.UserID, models.StatusInProgress, models.StatusReturned)
	} else if userCtx.Role == string(models.RoleProjectManager) {
		query = query.Where("manager_id = ? OR status = ?", 
			userCtx.UserID, models.StatusUnderReview)
	}

	var total int64
	query.Count(&total)

	var orders []models.MaintenanceOrder
	offset := (page - 1) * pageSize
	result := query.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&orders)
	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": result.Error.Error(),
		})
	}

	return c.JSON(fiber.Map{
		"orders":    orders,
		"total":     total,
		"page":      page,
		"page_size": pageSize,
	})
}

func GetMaintenanceOrder(c *fiber.Ctx) error {
	id := c.Params("id")

	var order models.MaintenanceOrder
	result := database.DB.
		Preload("Instrument").
		Preload("Assignee").
		Preload("Sampler").
		Preload("Supervisor").
		Preload("Manager").
		Preload("BatchImport").
		Where("is_deleted = ?", false).
		First(&order, "id = ?", id)

	if result.Error != nil {
		if result.Error == gorm.ErrRecordNotFound {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
				"error":   "Not found",
				"message": "Maintenance order not found",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": result.Error.Error(),
		})
	}

	var attachments []models.Attachment
	database.DB.Where("order_id = ?", id).Find(&attachments)

	return c.JSON(fiber.Map{
		"order":       order,
		"attachments": attachments,
	})
}

type CreateOrderRequest struct {
	OrderNo      string    `json:"order_no"`
	InstrumentID string    `json:"instrument_id"`
	Title        string    `json:"title"`
	Description  string    `json:"description"`
	Priority     string    `json:"priority"`
	AssigneeID   string    `json:"assignee_id"`
	DueDate      *time.Time `json:"due_date"`
	Source       string    `json:"source"`
	SourceRefNo  string    `json:"source_ref_no"`
}

func CreateMaintenanceOrder(c *fiber.Ctx) error {
	userCtx := middleware.GetCurrentUser(c)

	var req CreateOrderRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Invalid request",
			"message": "Failed to parse request body",
		})
	}

	if req.InstrumentID == "" || req.Title == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Validation error",
			"message": "仪器 ID 和标题为必填项",
		})
	}

	if len(req.Title) < 5 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Validation error",
			"message": "标题至少需要 5 个字符",
		})
	}

	var instrument models.Instrument
	if err := database.DB.Where("id = ? AND is_deleted = ?", req.InstrumentID, false).First(&instrument).Error; err != nil {
		database.CreateAuditLog("", userCtx.UserID, "create_order_invalid_instrument",
			fmt.Sprintf("尝试使用不存在的仪器ID: %s", req.InstrumentID), c.IP(), true, "instrument_not_found")
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Invalid instrument",
			"message": "指定的仪器不存在或已被删除",
		})
	}

	orderNo := req.OrderNo
	if orderNo == "" {
		now := time.Now()
		orderNo = fmt.Sprintf("MO-%s-%03d", now.Format("20060102"), time.Now().Unix()%1000)
	} else {
		var existingCount int64
		database.DB.Model(&models.MaintenanceOrder{}).Where("order_no = ? AND is_deleted = ?", orderNo, false).Count(&existingCount)
		if existingCount > 0 {
			database.CreateAuditLog("", userCtx.UserID, "create_order_duplicate",
				fmt.Sprintf("尝试创建重复单号: %s", orderNo), c.IP(), true, "duplicate_order_no")
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{
				"error":   "Duplicate order number",
				"message": "维护单编号已存在",
			})
		}
	}

	var samplerID *string
	if userCtx.Role == string(models.RoleSampler) {
		samplerID = &userCtx.UserID
	}

	var assigneeID *string
	if req.AssigneeID != "" {
		var assignee models.User
		if err := database.DB.Where("id = ? AND role = ? AND is_deleted = ?", req.AssigneeID, models.RoleSampler, false).First(&assignee).Error; err != nil {
			database.CreateAuditLog("", userCtx.UserID, "create_order_invalid_assignee",
				fmt.Sprintf("尝试指派不存在或非采样员角色的处理人: %s", req.AssigneeID), c.IP(), true, "invalid_assignee")
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error":   "Invalid assignee",
				"message": "指定的处理人不存在或不是采样员角色",
			})
		}
		assigneeID = &req.AssigneeID
	} else if samplerID != nil {
		assigneeID = samplerID
	} else {
		var availableSampler models.User
		if err := database.DB.Where("role = ? AND is_deleted = ?", models.RoleSampler, false).First(&availableSampler).Error; err == nil {
			assigneeID = &availableSampler.ID
		}
	}

	order := &models.MaintenanceOrder{
		OrderNo:       orderNo,
		InstrumentID:  req.InstrumentID,
		Title:         req.Title,
		Description:   req.Description,
		Status:        models.StatusPendingAssignment,
		CurrentPhase:  models.PhaseInstrumentMaintenance,
		Priority:      req.Priority,
		AssigneeID:    assigneeID,
		SamplerID:     samplerID,
		DueDate:       req.DueDate,
		Source:        req.Source,
		SourceRefNo:   req.SourceRefNo,
		Version:       1,
		BatchImportID: nil,
	}

	if order.Priority == "" {
		order.Priority = models.PriorityMedium
	}

	if order.Source == "" {
		order.Source = models.SourceManual
	}

	if assigneeID != nil {
		order.Status = models.StatusInProgress
	}

	result := database.DB.Create(order)
	if result.Error != nil {
		database.CreateAuditLog("", userCtx.UserID, "create_order_db_error",
			fmt.Sprintf("创建维护单数据库错误: %s", result.Error.Error()), c.IP(), true, "db_error")
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error":   "Database error",
			"message": "创建维护单失败，请重试",
		})
	}

	database.CreateAuditLog(order.ID, userCtx.UserID, "create_order",
		fmt.Sprintf("创建维护单 %s - 仪器[%s] 优先级[%s]", order.OrderNo, instrument.InstrumentNo, order.Priority), c.IP(), false, "")

	if assigneeID != nil {
		database.CreateProcessingRecord(order.ID, models.PhaseInstrumentMaintenance, "assign",
			userCtx.UserID, models.StatusPendingAssignment, models.StatusInProgress,
			fmt.Sprintf("派发至采样员，创建人: %s", userCtx.UserName))

		database.CreateAuditLog(order.ID, userCtx.UserID, "assign_on_create",
			fmt.Sprintf("创建时自动派发至处理人 ID: %s", *assigneeID), c.IP(), false, "")
	} else {
		database.CreateProcessingRecord(order.ID, models.PhaseInstrumentMaintenance, "create",
			userCtx.UserID, "", models.StatusPendingAssignment,
			"创建维护单，待派发采样员")
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"order":      order,
		"instrument": instrument,
	})
}

func UpdateMaintenanceOrder(c *fiber.Ctx) error {
	userCtx := middleware.GetCurrentUser(c)
	id := c.Params("id")

	var req struct {
		Title       string     `json:"title"`
		Description string     `json:"description"`
		Priority    string     `json:"priority"`
		AssigneeID  string     `json:"assignee_id"`
		DueDate     *time.Time `json:"due_date"`
		Version     int        `json:"version"`
	}
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Invalid request",
			"message": "Failed to parse request body",
		})
	}

	var order models.MaintenanceOrder
	result := database.DB.First(&order, "id = ? AND is_deleted = ?", id, false)
	if result.Error != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Order not found",
		})
	}

	if req.Version > 0 && req.Version != order.Version {
		database.CreateAuditLog(id, userCtx.UserID, "version_conflict",
			fmt.Sprintf("版本冲突: 期望版本 %d, 当前版本 %d", req.Version, order.Version), c.IP(), true, "version_conflict")
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{
			"error":       "Version conflict",
			"message":     "数据版本已过期，请刷新后重试",
			"current_version": order.Version,
		})
	}

	if order.Status == models.StatusClosed {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Invalid operation",
			"message": "已关闭的维护单不能修改",
		})
	}

	canEdit := false
	if userCtx.Role == string(models.RoleAdmin) {
		canEdit = true
	} else if userCtx.Role == string(models.RoleSampler) && order.CurrentPhase == models.PhaseInstrumentMaintenance {
		canEdit = true
	} else if userCtx.Role == string(models.RoleInspectionSupervisor) && order.CurrentPhase == models.PhaseCalibrationVerify {
		canEdit = true
	} else if userCtx.Role == string(models.RoleProjectManager) && order.CurrentPhase == models.PhaseDecommissionRelease {
		canEdit = true
	}

	if !canEdit {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
			"error":   "Forbidden",
			"message": "您无权修改此维护单",
		})
	}

	updates := make(map[string]interface{})
	if req.Title != "" {
		updates["title"] = req.Title
	}
	if req.Description != "" {
		updates["description"] = req.Description
	}
	if req.Priority != "" {
		updates["priority"] = req.Priority
	}
	if req.DueDate != nil {
		updates["due_date"] = req.DueDate
	}
	updates["version"] = order.Version + 1

	result = database.DB.Model(&order).Updates(updates)
	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": result.Error.Error(),
		})
	}

	database.CreateAuditLog(id, userCtx.UserID, "update_order",
		fmt.Sprintf("更新维护单信息，版本 %d -> %d", order.Version, order.Version+1), c.IP(), false, "")

	return c.JSON(fiber.Map{
		"order": order,
	})
}

func DeleteMaintenanceOrder(c *fiber.Ctx) error {
	userCtx := middleware.GetCurrentUser(c)
	id := c.Params("id")

	var order models.MaintenanceOrder
	result := database.DB.First(&order, "id = ? AND is_deleted = ?", id, false)
	if result.Error != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Order not found",
		})
	}

	if userCtx.Role != string(models.RoleAdmin) {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
			"error":   "Forbidden",
			"message": "只有管理员可以删除维护单",
		})
	}

	order.IsDeleted = true
	order.Version++
	database.DB.Save(&order)

	database.CreateAuditLog(id, userCtx.UserID, "delete_order",
		"删除维护单（软删除）", c.IP(), false, "")

	return c.JSON(fiber.Map{
		"success": true,
		"message": "维护单已删除",
	})
}

func GetAuditLogs(c *fiber.Ctx) error {
	orderID := c.Params("id")

	var logs []models.AuditLog
	result := database.DB.Preload("User").
		Where("order_id = ?", orderID).
		Order("created_at DESC").
		Find(&logs)

	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": result.Error.Error(),
		})
	}

	return c.JSON(fiber.Map{
		"audit_logs": logs,
		"total":      len(logs),
	})
}

func GetProcessingRecords(c *fiber.Ctx) error {
	orderID := c.Params("id")

	var records []models.ProcessingRecord
	result := database.DB.Preload("Operator").
		Where("order_id = ?", orderID).
		Order("created_at ASC").
		Find(&records)

	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": result.Error.Error(),
		})
	}

	return c.JSON(fiber.Map{
		"processing_records": records,
		"total":              len(records),
	})
}

func ListAttachments(c *fiber.Ctx) error {
	orderID := c.Params("id")

	var attachments []models.Attachment
	result := database.DB.Preload("Uploader").
		Where("order_id = ?", orderID).
		Order("created_at DESC").
		Find(&attachments)

	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": result.Error.Error(),
		})
	}

	return c.JSON(fiber.Map{
		"attachments": attachments,
		"total":       len(attachments),
	})
}

type CreateAttachmentRequest struct {
	FileName string                     `json:"file_name"`
	FileType string                     `json:"file_type"`
	Phase    models.MaintenancePhase    `json:"phase"`
	FileSize int64                      `json:"file_size"`
}

func CreateAttachment(c *fiber.Ctx) error {
	userCtx := middleware.GetCurrentUser(c)
	orderID := c.Params("id")

	var req CreateAttachmentRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Invalid request",
			"message": "Failed to parse request body",
		})
	}

	var order models.MaintenanceOrder
	result := database.DB.First(&order, "id = ? AND is_deleted = ?", orderID, false)
	if result.Error != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Order not found",
		})
	}

	if order.Status == models.StatusClosed {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Invalid operation",
			"message": "已关闭的维护单不能上传附件",
		})
	}

	canUpload := false
	if userCtx.Role == string(models.RoleAdmin) {
		canUpload = true
	} else if userCtx.Role == string(models.RoleSampler) &&
		req.Phase == models.PhaseInstrumentMaintenance &&
		(order.CurrentPhase == models.PhaseInstrumentMaintenance || order.Status == models.StatusReturned) {
		canUpload = true
	} else if userCtx.Role == string(models.RoleInspectionSupervisor) &&
		req.Phase == models.PhaseCalibrationVerify &&
		order.CurrentPhase == models.PhaseCalibrationVerify {
		canUpload = true
	} else if userCtx.Role == string(models.RoleProjectManager) &&
		req.Phase == models.PhaseDecommissionRelease &&
		order.CurrentPhase == models.PhaseDecommissionRelease {
		canUpload = true
	}

	if !canUpload {
		database.CreateAuditLog(orderID, userCtx.UserID, "upload_attachment_unauthorized",
			fmt.Sprintf("无权在阶段 %s 上传附件", req.Phase), c.IP(), true, "unauthorized_upload")
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
			"error":   "Forbidden",
			"message": "您无权在此阶段上传附件",
		})
	}

	if req.FileName == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Validation error",
			"message": "文件名不能为空",
		})
	}

	if req.Phase == "" {
		req.Phase = order.CurrentPhase
	}

	fileURL := fmt.Sprintf("/attachments/%s/%s", orderID, req.FileName)

	attachment := &models.Attachment{
		OrderID:    orderID,
		FileName:   req.FileName,
		FileType:   req.FileType,
		FileSize:   req.FileSize,
		FileURL:    fileURL,
		Phase:      req.Phase,
		UploadedBy: userCtx.UserID,
	}

	result = database.DB.Create(attachment)
	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": result.Error.Error(),
		})
	}

	database.CreateAuditLog(orderID, userCtx.UserID, "upload_attachment",
		fmt.Sprintf("上传附件: %s (阶段: %s)", req.FileName, req.Phase), c.IP(), false, "")

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"attachment": attachment,
	})
}

func DeleteAttachment(c *fiber.Ctx) error {
	userCtx := middleware.GetCurrentUser(c)
	orderID := c.Params("id")
	attachmentID := c.Params("attachment_id")

	var attachment models.Attachment
	result := database.DB.First(&attachment, "id = ? AND order_id = ?", attachmentID, orderID)
	if result.Error != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "Attachment not found",
		})
	}

	var order models.MaintenanceOrder
	database.DB.First(&order, "id = ? AND is_deleted = ?", orderID, false)

	if order.Status == models.StatusClosed {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Invalid operation",
			"message": "已关闭的维护单不能删除附件",
		})
	}

	canDelete := false
	if userCtx.Role == string(models.RoleAdmin) {
		canDelete = true
	} else if attachment.UploadedBy == userCtx.UserID {
		canDelete = true
	}

	if !canDelete {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
			"error":   "Forbidden",
			"message": "您无权删除此附件",
		})
	}

	database.DB.Delete(&attachment)

	database.CreateAuditLog(orderID, userCtx.UserID, "delete_attachment",
		fmt.Sprintf("删除附件: %s", attachment.FileName), c.IP(), false, "")

	return c.JSON(fiber.Map{
		"success": true,
		"message": "附件已删除",
	})
}
