package handlers

import (
	"database/sql"
	"fmt"
	"net/http"

	"after-sales-backend/db"
	"after-sales-backend/models"

	"github.com/labstack/echo/v4"
)

func ListAuditNotes(c echo.Context) error {
	orderID := c.QueryParam("order_id")

	query := `SELECT id, order_id, note_type, content, operator_id, operator_name, operator_role, created_at
	 FROM audit_notes WHERE 1=1`
	args := []interface{}{}
	argIdx := 1

	if orderID != "" {
		query += fmt.Sprintf(" AND order_id = $%d", argIdx)
		args = append(args, orderID)
		argIdx++
	}

	query += " ORDER BY created_at DESC"

	rows, err := db.DB.Query(query, args...)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "查询失败"))
	}
	defer rows.Close()

	var notes []models.AuditNote
	for rows.Next() {
		var n models.AuditNote
		rows.Scan(&n.ID, &n.OrderID, &n.NoteType, &n.Content, &n.OperatorID, &n.OperatorName, &n.OperatorRole, &n.CreatedAt)
		notes = append(notes, n)
	}
	return c.JSON(http.StatusOK, models.SuccessResponse(notes))
}

func ListExceptions(c echo.Context) error {
	resolved := c.QueryParam("resolved")
	reasonCode := c.QueryParam("reason_code")

	query := `SELECT id, order_id, reason_code, description, detail, resolved, created_at, resolved_at
	 FROM exception_reasons WHERE 1=1`
	args := []interface{}{}
	argIdx := 1

	if resolved != "" {
		query += fmt.Sprintf(" AND resolved = $%d", argIdx)
		if resolved == "true" {
			args = append(args, 1)
		} else {
			args = append(args, 0)
		}
		argIdx++
	}
	if reasonCode != "" {
		query += fmt.Sprintf(" AND reason_code = $%d", argIdx)
		args = append(args, reasonCode)
	}

	query += " ORDER BY created_at DESC"

	rows, err := db.DB.Query(query, args...)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "查询失败: "+err.Error()))
	}
	defer rows.Close()

	var list []models.ExceptionReason
	for rows.Next() {
		var e models.ExceptionReason
		var resolvedAt sql.NullTime
		rows.Scan(&e.ID, &e.OrderID, &e.ReasonCode, &e.Description, &e.Detail, &e.Resolved, &e.CreatedAt, &resolvedAt)
		if resolvedAt.Valid {
			e.ResolvedAt = &resolvedAt.Time
		}
		list = append(list, e)
	}
	return c.JSON(http.StatusOK, models.SuccessResponse(list))
}

func GetProcessRecords(c echo.Context) error {
	orderID := c.Param("id")
	records := queryProcessRecords(orderID)
	return c.JSON(http.StatusOK, models.SuccessResponse(records))
}
