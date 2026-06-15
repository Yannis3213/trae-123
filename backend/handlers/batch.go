package handlers

import (
	"fmt"
	"time"

	"backend/database"
	"backend/models"

	"github.com/gofiber/fiber/v2"
)

func BatchProcess(c *fiber.Ctx) error {
	var req models.BatchRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: "请求格式错误",
			Code:  "BAD_REQUEST",
		})
	}

	var formItems []models.BatchFormItem
	if len(req.Forms) > 0 {
		formItems = req.Forms
	} else {
		for _, id := range req.FormIDs {
			formItems = append(formItems, models.BatchFormItem{FormID: id, Version: 0})
		}
	}

	if len(formItems) == 0 {
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: "未选择见证取样单",
			Code:  "BAD_REQUEST",
		})
	}

	userID := c.Locals("userID").(int64)
	userRole := c.Locals("userRole").(string)
	userName := c.Locals("displayName").(string)

	results := []models.BatchResultItem{}
	successCount := 0
	failCount := 0

	for _, item := range formItems {
		result := processSingleForm(item.FormID, item.Version, req.Action, userID, userRole, userName, req.Opinion, req.ReturnReason)
		results = append(results, result)
		if result.Success {
			successCount++
		} else {
			failCount++
		}
	}

	return c.JSON(models.BatchProcessResponse{
		Results:      results,
		Total:        len(formItems),
		SuccessCount: successCount,
		FailCount:    failCount,
	})
}

func processSingleForm(formID int64, version int, action string, userID int64, userRole, userName, opinion, returnReason string) models.BatchResultItem {
	result := models.BatchResultItem{
		FormID: formID,
	}

	var form models.WitnessSamplingForm
	var currentHandlerRole string
	err := database.DB.QueryRow(
		"SELECT id, form_no, status, version, deadline, current_handler_role, current_handler_id FROM witness_sampling_forms WHERE id = ?", formID,
	).Scan(&form.ID, &form.FormNo, &form.Status, &form.Version, &form.Deadline, &currentHandlerRole, &form.CurrentHandlerID)
	if err != nil {
		result.Reason = "见证取样单不存在"
		return result
	}

	result.FormNo = form.FormNo

	if version > 0 && form.Version != version {
		createAuditLog(formID, action, form.Status, form.Status, userID, userName, userRole, "", "数据版本不匹配，请刷新后重试")
		result.Reason = "数据版本不匹配，请刷新后重试"
		return result
	}

	today := time.Now()
	deadlineTime, err := time.Parse("2006-01-02", form.Deadline)
	if err == nil && deadlineTime.Before(time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, today.Location())) {
		createAuditLog(formID, action, form.Status, form.Status, userID, userName, userRole, "", "逾期见证取样单需逐条处理")
		result.Reason = "逾期见证取样单需逐条处理"
		return result
	}

	if form.CurrentHandlerID != 0 && form.CurrentHandlerID != userID {
		createAuditLog(formID, action, form.Status, form.Status, userID, userName, userRole, "", "当前处理人不是您，无法执行此操作")
		result.Reason = "当前处理人不是您，无法执行此操作"
		return result
	}

	if action == "submit" {
		validationErrors := validateEvidence(formID)
		if len(validationErrors) > 0 {
			msg := ""
			for i, m := range validationErrors {
				if i > 0 {
					msg += "；"
				}
				msg += m
			}
			createAuditLog(formID, action, form.Status, form.Status, userID, userName, userRole, "", msg)
			result.Reason = msg
			return result
		}
	}

	var requiredRole string
	var expectedStatus string
	var afterStatus string
	var nextHandlerRole string
	var actionName string

	switch action {
	case "process":
		requiredRole = "supervisor"
		expectedStatus = "pending_supervisor"
		afterStatus = "pending_reviewer"
		nextHandlerRole = "reviewer"
		actionName = "process"
	case "review":
		requiredRole = "reviewer"
		expectedStatus = "pending_reviewer"
		afterStatus = "archived"
		nextHandlerRole = ""
		actionName = "review"
	case "return":
		if form.Status == "pending_supervisor" {
			requiredRole = "supervisor"
		} else if form.Status == "pending_reviewer" {
			requiredRole = "reviewer"
		} else {
			createAuditLog(formID, action, form.Status, form.Status, userID, userName, userRole, "", fmt.Sprintf("见证取样单当前状态不允许此操作，当前状态: %s", form.Status))
			result.Reason = fmt.Sprintf("见证取样单当前状态不允许此操作，当前状态: %s", form.Status)
			return result
		}
		expectedStatus = form.Status
		afterStatus = "returned"
		nextHandlerRole = "registrar"
		actionName = "return"
	default:
		result.Reason = "无效的操作类型"
		return result
	}

	if userRole != requiredRole {
		createAuditLog(formID, actionName, form.Status, form.Status, userID, userName, userRole, "", "当前角色无权执行此操作")
		result.Reason = "当前角色无权执行此操作"
		return result
	}

	if form.Status != expectedStatus {
		if action != "return" {
			createAuditLog(formID, actionName, form.Status, form.Status, userID, userName, userRole, "", fmt.Sprintf("见证取样单当前状态不允许此操作，当前状态: %s", form.Status))
			result.Reason = fmt.Sprintf("见证取样单当前状态不允许此操作，当前状态: %s", form.Status)
			return result
		}
	}

	beforeStatus := form.Status

	tx, err := database.DB.Begin()
	if err != nil {
		result.Reason = "数据库事务启动失败"
		return result
	}
	defer tx.Rollback()

	var nextHandlerID int64
	if action == "process" {
		nextHandlerID = getHandlerUserID("reviewer")
	} else if action == "review" {
		nextHandlerID = 0
	} else if action == "return" {
		nextHandlerID = getFormCreatorID(formID)
	}

	if action == "return" {
		_, err = tx.Exec(
			"UPDATE witness_sampling_forms SET status=?, current_handler_role=?, current_handler_id=?, return_reason=?, version=version+1, updated_at=CURRENT_TIMESTAMP WHERE id=?",
			afterStatus, nextHandlerRole, nextHandlerID, returnReason, formID,
		)
	} else {
		_, err = tx.Exec(
			"UPDATE witness_sampling_forms SET status=?, current_handler_role=?, current_handler_id=?, version=version+1, updated_at=CURRENT_TIMESTAMP WHERE id=?",
			afterStatus, nextHandlerRole, nextHandlerID, formID,
		)
	}
	if err != nil {
		result.Reason = "更新状态失败"
		return result
	}

	processingOpinion := opinion
	if action == "return" {
		processingOpinion = returnReason
	}
	_, err = tx.Exec(
		"INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		formID, actionName, beforeStatus, afterStatus, userID, userName, userRole, processingOpinion,
	)
	if err != nil {
		result.Reason = "创建处理记录失败"
		return result
	}

	if err = tx.Commit(); err != nil {
		result.Reason = "提交事务失败"
		return result
	}

	detail := ""
	switch action {
	case "process":
		detail = "审核通过"
	case "review":
		detail = "复核通过，已归档"
	case "return":
		detail = fmt.Sprintf("退回原因: %s", returnReason)
	}
	createAuditLog(formID, actionName, beforeStatus, afterStatus, userID, userName, userRole, detail, "")

	result.Success = true
	return result
}
