package handlers

import (
	"backend/database"
	"backend/models"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v2"
)

func ListAuditLogs(c *fiber.Ctx) error {
	orderNo := c.Query("orderNo")
	action := c.Query("action")
	operator := c.Query("operator")
	startDate := c.Query("startDate")
	endDate := c.Query("endDate")
	page, _ := strconv.Atoi(c.Query("page", "1"))
	pageSize, _ := strconv.Atoi(c.Query("pageSize", "10"))

	if page < 1 {
		page = 1
	}
	if pageSize < 1 {
		pageSize = 10
	}

	var conditions []string
	var args []interface{}

	if orderNo != "" {
		conditions = append(conditions, "order_no = ?")
		args = append(args, orderNo)
	}
	if action != "" {
		conditions = append(conditions, "action = ?")
		args = append(args, action)
	}
	if operator != "" {
		conditions = append(conditions, "operator = ?")
		args = append(args, operator)
	}
	if startDate != "" {
		conditions = append(conditions, "created_at >= ?")
		args = append(args, startDate)
	}
	if endDate != "" {
		conditions = append(conditions, "created_at <= ?")
		args = append(args, endDate)
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	var total int
	countQuery := "SELECT COUNT(*) FROM audit_logs " + whereClause
	err := database.DB.QueryRow(countQuery, args...).Scan(&total)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	offset := (page - 1) * pageSize
	query := "SELECT id, order_no, action, from_status, to_status, operator, operator_role, reason, fail_reason, detail, created_at FROM audit_logs " + whereClause + " ORDER BY id DESC LIMIT ? OFFSET ?"
	args = append(args, pageSize, offset)

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer rows.Close()

	var logs []models.AuditLog
	for rows.Next() {
		var l models.AuditLog
		err := rows.Scan(&l.ID, &l.OrderNo, &l.Action, &l.FromStatus, &l.ToStatus, &l.Operator, &l.OperatorRole, &l.Reason, &l.FailReason, &l.Detail, &l.CreatedAt)
		if err != nil {
			return c.Status(500).JSON(fiber.Map{"error": err.Error()})
		}
		logs = append(logs, l)
	}

	if logs == nil {
		logs = []models.AuditLog{}
	}

	return c.JSON(models.PaginatedResult{
		List:     logs,
		Total:    total,
		Page:     page,
		PageSize: pageSize,
	})
}
