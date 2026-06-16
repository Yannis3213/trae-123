package handlers

import (
	"fmt"
	"net/http"
	"time"

	"backend/database"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type BatchRequest struct {
	Action  string   `json:"action" binding:"required"`
	IDs     []string `json:"ids" binding:"required,min=1"`
	Remarks string   `json:"remarks"`
}

type BatchResult struct {
	ID      string `json:"id"`
	Success bool   `json:"success"`
	Error   string `json:"error,omitempty"`
}

var actionToStatus = map[string]string{
	"batch_sign":    StatusSigned,
	"batch_return":  StatusExceptionReturn,
	"batch_confirm": StatusConfirmed,
}

var actionToName = map[string]string{
	"batch_sign":    "批量签收",
	"batch_return":  "批量退回",
	"batch_confirm": "批量确认",
}

func BatchOperation(c *gin.Context) {
	_, username, role := getCurrentUser(c)

	var req BatchRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": ErrCodeMissingMaterial + ": 请求参数错误: " + err.Error()})
		return
	}

	toStatus, ok := actionToStatus[req.Action]
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"error": ErrCodeInvalidStatus + ": 不支持的操作类型: " + req.Action})
		return
	}

	action := actionToName[req.Action]

	if req.Action == "batch_return" && req.Remarks == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": ErrCodeMissingMaterial + ": 批量退回必须填写退回原因"})
		return
	}

	var results []BatchResult

	for _, id := range req.IDs {
		var currentStatus string
		var currentVersion int
		var deadline time.Time
		var createdBy string
		var currentHandler string
		var currentHandlerRole string
		var exceptionTags string
		var processingResult string
		var auditRemarks string
		var missingEvidenceReason string
		var returnReason string

		err := database.DB.QueryRow(
			`SELECT status, version, deadline, created_by, current_handler, current_handler_role,
			 	exception_tags, processing_result, audit_remarks, missing_evidence_reason, return_reason
			 FROM appointment_forms WHERE id = ?`, id,
		).Scan(&currentStatus, &currentVersion, &deadline, &createdBy, &currentHandler, &currentHandlerRole,
			&exceptionTags, &processingResult, &auditRemarks, &missingEvidenceReason, &returnReason)
		if err != nil {
			results = append(results, BatchResult{
				ID: id, Success: false,
				Error: ErrCodeMissingMaterial + ": 预约办理单不存在",
			})
			continue
		}

		if !canTransition(role, currentStatus, toStatus) {
			results = append(results, BatchResult{
				ID: id, Success: false,
				Error: ErrCodePermission + fmt.Sprintf(": 当前角色%s不允许此操作", ROLE_LABELS[role]),
			})
			continue
		}

		validTransition := false
		switch {
		case currentStatus == StatusPendingSign && toStatus == StatusSigned:
			validTransition = true
		case currentStatus == StatusPendingSign && toStatus == StatusExceptionReturn:
			validTransition = true
		case currentStatus == StatusSigned && toStatus == StatusConfirmed:
			validTransition = true
		}

		if !validTransition {
			results = append(results, BatchResult{
				ID: id, Success: false,
				Error: ErrCodeReturned + fmt.Sprintf(": 当前状态%s不允许执行%s操作",
					STATUS_LABELS[currentStatus], action),
			})
			continue
		}

		if isOverdue(deadline) && toStatus == StatusSigned {
			results = append(results, BatchResult{
				ID: id, Success: false,
				Error: ErrCodeOverdue + ": 已逾期，无法签收",
			})
			continue
		}

		nextHandler := currentHandler
		nextHandlerRole := currentHandlerRole
		nextProcessingResult := processingResult
		nextAuditRemarks := auditRemarks
		nextMissingEvidence := missingEvidenceReason
		nextExceptionTags := exceptionTags
		nextReturnReason := returnReason
		var trailRemarks string

		switch toStatus {
		case StatusSigned:
			nextHandler = username
			nextHandlerRole = role
			nextProcessingResult = "已签收，待确认"
			if req.Remarks != "" {
				nextAuditRemarks = req.Remarks
			}
			trailRemarks = req.Remarks
		case StatusExceptionReturn:
			nextHandler = createdBy
			nextHandlerRole = RoleWindowClerk
			nextProcessingResult = "已退回: " + req.Remarks
			nextReturnReason = req.Remarks
			if nextExceptionTags == "" || nextExceptionTags == "[]" {
				nextExceptionTags = `["缺材料"]`
			}
			if req.Remarks != "" {
				nextAuditRemarks = req.Remarks
			}
			trailRemarks = req.Remarks
		case StatusConfirmed:
			nextHandler = username
			nextHandlerRole = role
			nextProcessingResult = "已确认完成"
			if req.Remarks != "" {
				nextAuditRemarks = req.Remarks
			}
			trailRemarks = req.Remarks
		}

		tx, err := database.DB.Begin()
		if err != nil {
			results = append(results, BatchResult{
				ID: id, Success: false,
				Error: ErrCodeMissingMaterial + ": 事务启动失败",
			})
			continue
		}

		result, err := tx.Exec(`
			UPDATE appointment_forms
			SET status = ?, current_handler = ?, current_handler_role = ?,
				return_reason = ?, processing_result = ?, audit_remarks = ?,
				missing_evidence_reason = ?, exception_tags = ?,
				version = version + 1, updated_at = ?
			WHERE id = ? AND version = ?`,
			toStatus, nextHandler, nextHandlerRole,
			nextReturnReason, nextProcessingResult, nextAuditRemarks,
			nextMissingEvidence, nextExceptionTags,
			time.Now(), id, currentVersion,
		)
		if err != nil {
			tx.Rollback()
			results = append(results, BatchResult{
				ID: id, Success: false,
				Error: ErrCodeMissingMaterial + ": 状态更新失败: " + err.Error(),
			})
			continue
		}

		rowsAffected, _ := result.RowsAffected()
		if rowsAffected == 0 {
			tx.Rollback()
			results = append(results, BatchResult{
				ID: id, Success: false,
				Error: ErrCodeConcurrency + ": 数据已被其他人修改，请刷新后重试",
			})
			continue
		}

		_, err = tx.Exec(`
			INSERT INTO audit_trails (id, form_id, action, from_status, to_status, operator, operator_role, remarks, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			uuid.New().String(), id, action, currentStatus, toStatus,
			username, role, trailRemarks, time.Now(),
		)
		if err != nil {
			tx.Rollback()
			results = append(results, BatchResult{
				ID: id, Success: false,
				Error: ErrCodeMissingMaterial + ": 审计轨迹写入失败",
			})
			continue
		}

		if err := tx.Commit(); err != nil {
			results = append(results, BatchResult{
				ID: id, Success: false,
				Error: ErrCodeMissingMaterial + ": 事务提交失败",
			})
			continue
		}

		results = append(results, BatchResult{ID: id, Success: true})
	}

	if results == nil {
		results = []BatchResult{}
	}

	c.JSON(http.StatusOK, gin.H{"results": results})
}

var ROLE_LABELS = map[string]string{
	RoleWindowClerk:     "窗口受理员",
	RoleApprovalOfficer: "审批科员",
	RoleHallManager:     "大厅负责人",
}

var STATUS_LABELS = map[string]string{
	StatusPendingSign:     "待签收",
	StatusSigned:          "签收完成",
	StatusConfirmed:       "已确认",
	StatusExceptionReturn: "异常回传",
}
