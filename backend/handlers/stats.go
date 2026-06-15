package handlers

import (
	"net/http"

	"gas-application-system/db"
	"gas-application-system/models"

	"github.com/labstack/echo/v4"
)

func GetStats(c echo.Context) error {
	claims := c.Get("claims").(*models.Claims)

	query := "SELECT status, COUNT(*) as cnt FROM applications WHERE 1=1"
	handlerQuery := "SELECT u.display_name, COUNT(*) as cnt FROM applications a JOIN users u ON a.current_handler_id = u.id WHERE 1=1"
	args := []interface{}{}
	handlerArgs := []interface{}{}

	switch claims.Role {
	case "customer_service":
		query += " AND (status IN ('pending_dispatch', 'returned'))"
		handlerQuery += " AND a.status IN ('pending_dispatch', 'returned')"
	case "safety_supervisor":
		query += " AND (status IN ('pending_dispatch', 'processing', 'returned', 'overdue') OR current_handler_id = ?)"
		handlerQuery += " AND (a.status IN ('pending_dispatch', 'processing', 'returned', 'overdue') OR a.current_handler_id = ?)"
		args = append(args, claims.UserID)
		handlerArgs = append(handlerArgs, claims.UserID)
	case "operations_manager":
	default:
	}

	query += " GROUP BY status"
	handlerQuery += " GROUP BY u.display_name"

	statusCounts := map[string]int{}
	rows, err := db.DB.Query(query, args...)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	defer rows.Close()
	total := 0
	for rows.Next() {
		var status string
		var cnt int
		if err := rows.Scan(&status, &cnt); err == nil {
			statusCounts[status] = cnt
			total += cnt
		}
	}

	handlerCounts := map[string]int{}
	hRows, err := db.DB.Query(handlerQuery, handlerArgs...)
	if err == nil {
		defer hRows.Close()
		for hRows.Next() {
			var name string
			var cnt int
			if err := hRows.Scan(&name, &cnt); err == nil {
				handlerCounts[name] = cnt
			}
		}
	}

	correctionQuery := `
		SELECT COUNT(*)
		FROM processing_records pr
		JOIN applications a ON pr.application_id = a.id
		WHERE pr.result IN ('returned', 'missing_materials')
	`
	correctionArgs := []interface{}{}

	switch claims.Role {
	case "customer_service":
		correctionQuery += " AND a.status IN ('pending_dispatch', 'returned')"
	case "safety_supervisor":
		correctionQuery += " AND (a.status IN ('pending_dispatch', 'processing', 'returned', 'overdue') OR a.current_handler_id = ?)"
		correctionArgs = append(correctionArgs, claims.UserID)
	case "operations_manager":
	default:
	}

	totalCorrections := 0
	corrRow := db.DB.QueryRow(correctionQuery, correctionArgs...)
	_ = corrRow.Scan(&totalCorrections)

	return c.JSON(http.StatusOK, models.StatsResponse{
		StatusCounts:     statusCounts,
		HandlerCounts:    handlerCounts,
		Total:            total,
		TotalCorrections: totalCorrections,
	})
}
