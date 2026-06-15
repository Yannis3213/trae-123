package handlers

import (
	"database/sql"
	"net/http"

	"gas-application-system/db"
	"gas-application-system/models"

	"github.com/labstack/echo/v4"
)

func GetExceptions(c echo.Context) error {
	claims := c.Get("claims").(*models.Claims)

	query := "SELECT e.id, e.application_id, e.type, e.reason, e.operator_id, e.created_at FROM exception_logs e WHERE 1=1"
	args := []interface{}{}

	switch claims.Role {
	case "customer_service":
		query += " AND e.type IN ('returned', 'missing_materials')"
	case "safety_supervisor":
		query += " AND e.type IN ('overdue', 'returned', 'missing_materials')"
	case "operations_manager":
	default:
	}

	query += " ORDER BY e.created_at DESC"

	rows, err := db.DB.Query(query, args...)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	defer rows.Close()

	exceptions := []models.ExceptionLog{}
	for rows.Next() {
		var ex models.ExceptionLog
		var createdAt sql.NullString
		if err := rows.Scan(&ex.ID, &ex.ApplicationID, &ex.Type, &ex.Reason, &ex.OperatorID, &createdAt); err != nil {
			continue
		}
		ex.CreatedAt = parseNullableTime(createdAt)
		exceptions = append(exceptions, ex)
	}

	return c.JSON(http.StatusOK, exceptions)
}
