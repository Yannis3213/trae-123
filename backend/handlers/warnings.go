package handlers

import (
	"database/sql"
	"net/http"
	"time"

	"gas-application-system/db"
	"gas-application-system/models"

	"github.com/labstack/echo/v4"
)

func GetWarnings(c echo.Context) error {
	claims := c.Get("claims").(*models.Claims)

	query := "SELECT a.id, a.applicant_name, a.applicant_phone, a.address, a.gas_type, a.status, a.current_handler_id, a.version, a.deadline, a.created_at, a.updated_at FROM applications a WHERE a.deadline IS NOT NULL AND a.status NOT IN ('closed')"
	args := []interface{}{}

	switch claims.Role {
	case "customer_service":
		query += " AND a.status IN ('pending_dispatch', 'returned')"
	case "safety_supervisor":
		query += " AND (a.status IN ('pending_dispatch', 'processing', 'returned', 'overdue') OR a.current_handler_id = ?)"
		args = append(args, claims.UserID)
	case "operations_manager":
	default:
	}

	query += " ORDER BY a.deadline ASC"

	rows, err := db.DB.Query(query, args...)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	defer rows.Close()

	now := time.Now()
	warnings := []models.WarningItem{}

	for rows.Next() {
		var app models.Application
		var handlerID sql.NullInt64
		var deadline, createdAt, updatedAt sql.NullString
		if err := rows.Scan(&app.ID, &app.ApplicantName, &app.ApplicantPhone, &app.Address, &app.GasType, &app.Status, &handlerID, &app.Version, &deadline, &createdAt, &updatedAt); err != nil {
			continue
		}
		if handlerID.Valid {
			hid := int(handlerID.Int64)
			app.CurrentHandlerID = &hid
		}
		app.Deadline = parseNullableTime(deadline)
		app.CreatedAt = parseNullableTime(createdAt)
		app.UpdatedAt = parseNullableTime(updatedAt)

		if app.Deadline == nil {
			continue
		}

		daysRemaining := int(app.Deadline.Sub(now).Hours() / 24)

		var level string
		switch {
		case daysRemaining < 0:
			level = "overdue"
		case daysRemaining <= 7:
			level = "approaching"
		default:
			level = "normal"
		}

		handlerName := ""
		if app.CurrentHandlerID != nil {
			db.DB.QueryRow("SELECT display_name FROM users WHERE id = ?", *app.CurrentHandlerID).Scan(&handlerName)
		}

		warnings = append(warnings, models.WarningItem{
			Application:   app,
			WarningLevel:  level,
			DaysRemaining: daysRemaining,
			HandlerName:   handlerName,
		})
	}

	return c.JSON(http.StatusOK, warnings)
}
