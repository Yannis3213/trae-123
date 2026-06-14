package handlers

import (
	"backend/database"
	"backend/models"
	"fmt"
	"strconv"

	"github.com/gofiber/fiber/v2"
)

func GetAuditLogs(c *fiber.Ctx) error {
	formID, err := parsePathInt64(c, "formId")
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: "无效的表单ID",
			Code:  "BAD_REQUEST",
		})
	}

	rows, err := database.DB.Query(
		"SELECT id, form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason, created_at FROM audit_logs WHERE form_id = ? ORDER BY created_at DESC",
		formID,
	)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "查询审计日志失败",
			Code:  "INTERNAL_ERROR",
		})
	}
	defer rows.Close()

	logs := []models.AuditLog{}
	for rows.Next() {
		var al models.AuditLog
		err := rows.Scan(
			&al.ID, &al.FormID, &al.Action, &al.BeforeStatus, &al.AfterStatus,
			&al.OperatorID, &al.OperatorName, &al.OperatorRole, &al.Detail,
			&al.FailureReason, &al.CreatedAt,
		)
		if err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
				Error: "数据解析失败",
				Code:  "INTERNAL_ERROR",
			})
		}
		logs = append(logs, al)
	}

	return c.JSON(fiber.Map{
		"logs": logs,
	})
}

func parsePathInt64(c *fiber.Ctx, key string) (int64, error) {
	s := c.Params(key)
	if s == "" {
		return 0, fmt.Errorf("missing param: %s", key)
	}
	n, err := strconv.ParseInt(s, 10, 64)
	if err != nil {
		return 0, err
	}
	return n, nil
}
