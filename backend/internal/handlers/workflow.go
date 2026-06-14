package handlers

import (
	"fmt"
	"instrument-maintenance/internal/database"
	"instrument-maintenance/internal/middleware"
	"instrument-maintenance/internal/models"
	"time"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type SubmitOrderRequest struct {
	Phase   models.MaintenancePhase `json:"phase"`
	Version int                     `json:"version"`
	Remark  string                  `json:"remark"`
}

func SubmitOrder(c *fiber.Ctx) error {
	userCtx := middleware.GetCurrentUser(c)
	id := c.Params("id")

	var req SubmitOrderRequest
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
		database.CreateAuditLog(id, userCtx.UserID, "submit_version_conflict",
			fmt.Sprintf("提交版本冲突: 期望 %d, 当前 %d", req.Version, order.Version),
			c.IP(), true, "version_conflict")
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{
			"error":           "Version conflict",
			"message":         "数据版本已过期，请刷新后重试",
			"current_version": order.Version,
		})
	}

	if order.Status == models.StatusClosed {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Invalid operation",
			"message": "已关闭的维护单不能提交",
		})
	}

	if order.Status == models.StatusPendingAssignment && userCtx.Role != string(models.RoleAdmin) {
		if userCtx.Role != string(models.RoleSampler) {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error":   "Forbidden",
				"message": "只有采样员可以接单并处理",
			})
		}
	}

	fromStatus := order.Status
	var toStatus models.OrderStatus
	var nextPhase models.MaintenancePhase
	var action string

	switch req.Phase {
	case models.PhaseInstrumentMaintenance:
		if order.CurrentPhase != models.PhaseInstrumentMaintenance && order.Status != models.StatusReturned {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error":   "Invalid phase",
				"message": "当前阶段不是仪器维护阶段",
			})
		}
		if userCtx.Role != string(models.RoleSampler) && userCtx.Role != string(models.RoleAdmin) {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error":   "Forbidden",
				"message": "只有采样员可以提交仪器维护阶段",
			})
		}

		var instr models.Instrument
		database.DB.First(&instr, "id = ?", order.InstrumentID)

		var attachCount int64
		database.DB.Model(&models.Attachment{}).
			Where("order_id = ? AND phase = ?", order.ID, models.PhaseInstrumentMaintenance).
			Count(&attachCount)
		if attachCount == 0 {
			database.CreateAuditLog(id, userCtx.UserID, "submit_missing_evidence",
				"仪器维护阶段缺少必需的维护记录附件", c.IP(), true, "missing_evidence")
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error":   "Missing evidence",
				"message": "请先上传维护记录附件",
			})
		}

		toStatus = models.StatusInProgress
		nextPhase = models.PhaseCalibrationVerify
		action = "submit_maintenance"

		supervisors := getUsersByRole(models.RoleInspectionSupervisor)
		var supervisorID *string
		if len(supervisors) > 0 {
			supervisorID = &supervisors[0].ID
		}

		database.DB.Model(&order).Updates(map[string]interface{}{
			"sampler_id":    userCtx.UserID,
			"supervisor_id": supervisorID,
			"assignee_id":   supervisorID,
			"version":       order.Version + 1,
		})

	case models.PhaseCalibrationVerify:
		if order.CurrentPhase != models.PhaseCalibrationVerify {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error":   "Invalid phase",
				"message": "当前阶段不是校准确认阶段",
			})
		}
		if userCtx.Role != string(models.RoleInspectionSupervisor) && userCtx.Role != string(models.RoleAdmin) {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error":   "Forbidden",
				"message": "只有检测主管可以提交校准确认阶段",
			})
		}
		if order.SupervisorID != nil && *order.SupervisorID != userCtx.UserID && userCtx.Role != string(models.RoleAdmin) {
			database.CreateAuditLog(id, userCtx.UserID, "submit_unauthorized",
				"非当前处理人尝试提交校准确认", c.IP(), true, "unauthorized_submit")
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error":   "Forbidden",
				"message": "您不是当前处理人，无权提交",
			})
		}

		var attachCount int64
		database.DB.Model(&models.Attachment{}).
			Where("order_id = ? AND phase = ?", order.ID, models.PhaseCalibrationVerify).
			Count(&attachCount)
		if attachCount == 0 {
			database.CreateAuditLog(id, userCtx.UserID, "submit_missing_evidence",
				"校准确认阶段缺少校准证书附件", c.IP(), true, "missing_evidence")
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error":   "Missing evidence",
				"message": "请先上传校准证书附件",
			})
		}

		toStatus = models.StatusUnderReview
		nextPhase = models.PhaseDecommissionRelease
		action = "submit_calibration"

		managers := getUsersByRole(models.RoleProjectManager)
		var managerID *string
		if len(managers) > 0 {
			managerID = &managers[0].ID
		}

		database.DB.Model(&order).Updates(map[string]interface{}{
			"manager_id":  managerID,
			"assignee_id": managerID,
			"version":     order.Version + 1,
		})

	case models.PhaseDecommissionRelease:
		if order.CurrentPhase != models.PhaseDecommissionRelease {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error":   "Invalid phase",
				"message": "当前阶段不是停用解除阶段",
			})
		}
		if userCtx.Role != string(models.RoleProjectManager) && userCtx.Role != string(models.RoleAdmin) {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error":   "Forbidden",
				"message": "只有项目负责人可以提交停用解除阶段",
			})
		}
		if order.ManagerID != nil && *order.ManagerID != userCtx.UserID && userCtx.Role != string(models.RoleAdmin) {
			database.CreateAuditLog(id, userCtx.UserID, "submit_unauthorized",
				"非当前处理人尝试提交停用解除", c.IP(), true, "unauthorized_submit")
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error":   "Forbidden",
				"message": "您不是当前处理人，无权提交",
			})
		}

		var attachCount int64
		database.DB.Model(&models.Attachment{}).
			Where("order_id = ? AND phase = ?", order.ID, models.PhaseDecommissionRelease).
			Count(&attachCount)
		if attachCount == 0 {
			database.CreateAuditLog(id, userCtx.UserID, "submit_missing_evidence",
				"停用解除阶段缺少最终验收证据", c.IP(), true, "missing_evidence")
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error":   "Missing evidence",
				"message": "请先上传最终验收证据附件",
			})
		}

		toStatus = models.StatusClosed
		nextPhase = models.PhaseDecommissionRelease
		action = "close_order"
		now := time.Now()

		database.DB.Model(&order).Updates(map[string]interface{}{
			"status":       toStatus,
			"current_phase": nextPhase,
			"completed_at": now,
			"version":      order.Version + 1,
		})

	default:
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Invalid phase",
			"message": "无效的阶段",
		})
	}

	if req.Phase != models.PhaseDecommissionRelease {
		database.DB.Model(&order).Updates(map[string]interface{}{
			"status":        toStatus,
			"current_phase": nextPhase,
		})
	}

	database.CreateProcessingRecord(order.ID, req.Phase, action, userCtx.UserID,
		fromStatus, toStatus, req.Remark)

	database.CreateAuditLog(order.ID, userCtx.UserID, action,
		fmt.Sprintf("提交阶段 %s，状态 %s -> %s，备注: %s", req.Phase, fromStatus, toStatus, req.Remark),
		c.IP(), false, "")

	var updatedOrder models.MaintenanceOrder
	database.DB.Preload("Instrument").Preload("Assignee").Preload("Sampler").
		Preload("Supervisor").Preload("Manager").First(&updatedOrder, "id = ?", id)

	return c.JSON(fiber.Map{
		"order": updatedOrder,
	})
}

type ReturnOrderRequest struct {
	Phase        models.MaintenancePhase `json:"phase"`
	ReturnReason string                  `json:"return_reason"`
	Version      int                     `json:"version"`
}

func ReturnOrder(c *fiber.Ctx) error {
	userCtx := middleware.GetCurrentUser(c)
	id := c.Params("id")

	var req ReturnOrderRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Invalid request",
			"message": "Failed to parse request body",
		})
	}

	if req.ReturnReason == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Validation error",
			"message": "退回原因不能为空",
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
		database.CreateAuditLog(id, userCtx.UserID, "return_version_conflict",
			fmt.Sprintf("退回版本冲突: 期望 %d, 当前 %d", req.Version, order.Version),
			c.IP(), true, "version_conflict")
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{
			"error":           "Version conflict",
			"message":         "数据版本已过期，请刷新后重试",
			"current_version": order.Version,
		})
	}

	if order.Status == models.StatusClosed {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Invalid operation",
			"message": "已关闭的维护单不能退回",
		})
	}
	if order.Status == models.StatusReturned {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Invalid operation",
			"message": "维护单已处于退回状态",
		})
	}

	canReturn := false
	if userCtx.Role == string(models.RoleAdmin) {
		canReturn = true
	} else if userCtx.Role == string(models.RoleInspectionSupervisor) &&
		order.CurrentPhase == models.PhaseCalibrationVerify &&
		order.Status == models.StatusInProgress {
		canReturn = true
	} else if userCtx.Role == string(models.RoleProjectManager) &&
		order.CurrentPhase == models.PhaseDecommissionRelease &&
		order.Status == models.StatusUnderReview {
		canReturn = true
	}

	if !canReturn {
		database.CreateAuditLog(id, userCtx.UserID, "return_unauthorized",
			fmt.Sprintf("无权退回维护单，当前角色: %s, 当前阶段: %s", userCtx.Role, order.CurrentPhase),
			c.IP(), true, "unauthorized_return")
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
			"error":   "Forbidden",
			"message": "您无权退回此维护单",
		})
	}

	fromStatus := order.Status
	returnedFrom := order.CurrentPhase
	var returnToPhase models.MaintenancePhase

	switch req.Phase {
	case models.PhaseInstrumentMaintenance:
		returnToPhase = models.PhaseInstrumentMaintenance
	case models.PhaseCalibrationVerify:
		returnToPhase = models.PhaseCalibrationVerify
	default:
		returnToPhase = models.PhaseInstrumentMaintenance
	}

	var assigneeID *string
	if returnToPhase == models.PhaseInstrumentMaintenance && order.SamplerID != nil {
		assigneeID = order.SamplerID
	} else if returnToPhase == models.PhaseCalibrationVerify && order.SupervisorID != nil {
		assigneeID = order.SupervisorID
	}

	database.DB.Model(&order).Updates(map[string]interface{}{
		"status":        models.StatusReturned,
		"current_phase": returnToPhase,
		"assignee_id":   assigneeID,
		"return_reason": req.ReturnReason,
		"returned_from": returnedFrom,
		"version":       order.Version + 1,
	})

	database.CreateProcessingRecord(order.ID, returnedFrom, "return", userCtx.UserID,
		fromStatus, models.StatusReturned, req.ReturnReason)

	database.CreateAuditLog(order.ID, userCtx.UserID, "return_order",
		fmt.Sprintf("退回维护单，从 %s 退回至 %s，原因: %s", returnedFrom, returnToPhase, req.ReturnReason),
		c.IP(), false, "")

	var updatedOrder models.MaintenanceOrder
	database.DB.Preload("Instrument").Preload("Assignee").Preload("Sampler").
		Preload("Supervisor").Preload("Manager").First(&updatedOrder, "id = ?", id)

	return c.JSON(fiber.Map{
		"order": updatedOrder,
	})
}

func getUsersByRole(role models.UserRole) []models.User {
	var users []models.User
	database.DB.Where("role = ?", role).Find(&users)
	return users
}
