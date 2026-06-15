package handlers

import (
	"fmt"
	"strconv"
	"time"

	"backend/database"
	"backend/models"

	"github.com/gofiber/fiber/v2"
)

func ExportCSV(c *fiber.Ctx) error {
	statusGroup := c.Query("status_group")
	status := c.Query("status")
	overdue := c.Query("overdue")
	search := c.Query("search")

	query := "SELECT id, form_no, project_name, sampling_location, sampling_date, material_name, material_spec, sample_quantity, sample_unit, deadline, status, current_handler_role, created_by, created_at, updated_at FROM witness_sampling_forms WHERE 1=1"
	args := []interface{}{}

	if statusGroup != "" {
		var statuses []string
		switch statusGroup {
		case "draft":
			statuses = []string{"draft", "returned"}
		case "pending":
			statuses = []string{"pending_supervisor", "pending_reviewer"}
		case "archived":
			statuses = []string{"archived"}
		}
		if len(statuses) > 0 {
			placeholders := ""
			for i, s := range statuses {
				if i > 0 {
					placeholders += ","
				}
				placeholders += "?"
				args = append(args, s)
			}
			query += " AND status IN (" + placeholders + ")"
		}
	} else if status != "" {
		query += " AND status = ?"
		args = append(args, status)
	}

	if search != "" {
		query += " AND (form_no LIKE ? OR project_name LIKE ?)"
		args = append(args, "%"+search+"%", "%"+search+"%")
	}

	if overdue != "" {
		today := time.Now().Format("2006-01-02")
		switch overdue {
		case "overdue":
			query += " AND deadline < ?"
			args = append(args, today)
		case "approaching":
			threeDaysLater := time.Now().Add(3 * 24 * time.Hour).Format("2006-01-02")
			query += " AND deadline >= ? AND deadline <= ?"
			args = append(args, today, threeDaysLater)
		case "normal":
			threeDaysLater := time.Now().Add(3 * 24 * time.Hour).Format("2006-01-02")
			query += " AND deadline > ?"
			args = append(args, threeDaysLater)
		}
	}

	userRole := c.Locals("userRole").(string)
	userID := c.Locals("userID").(int64)

	if userRole == "registrar" {
		query += " AND ((status IN ('draft','returned') AND (current_handler_role = 'registrar' AND current_handler_id = ?)) OR status = 'archived')"
		args = append(args, userID)
	} else if userRole == "supervisor" || userRole == "reviewer" {
		query += " AND ((current_handler_role = ? AND current_handler_id = ?) OR status = 'archived')"
		args = append(args, userRole, userID)
	}

	query += " ORDER BY updated_at DESC"

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(models.ErrorResponse{
			Error: "查询失败",
			Code:  "INTERNAL_ERROR",
		})
	}
	defer rows.Close()

	bom := []byte{0xEF, 0xBB, 0xBF}
	header := "见证取样单号,工程名称,取样部位,取样日期,材料名称,规格型号,样品数量,单位,截止日期,状态,当前处理角色,创建人,创建时间,更新时间,逾期状态\n"

	csv := string(bom) + header

	for rows.Next() {
		var id int64
		var formNo, projectName, samplingLocation, samplingDate, materialName, materialSpec, sampleQuantity, sampleUnit, deadline, formStatus, currentHandlerRole string
		var createdBy int64
		var createdAt, updatedAt string

		err := rows.Scan(&id, &formNo, &projectName, &samplingLocation, &samplingDate, &materialName, &materialSpec, &sampleQuantity, &sampleUnit, &deadline, &formStatus, &currentHandlerRole, &createdBy, &createdAt, &updatedAt)
		if err != nil {
			continue
		}

		overdueLevel := models.CalculateOverdueLevel(deadline)
		creatorName := getCreatorName(createdBy)

		csv += fmt.Sprintf("%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s\n",
			escapeCSV(formNo),
			escapeCSV(projectName),
			escapeCSV(samplingLocation),
			escapeCSV(samplingDate),
			escapeCSV(materialName),
			escapeCSV(materialSpec),
			escapeCSV(sampleQuantity),
			escapeCSV(sampleUnit),
			escapeCSV(deadline),
			escapeCSV(models.StatusDisplayName(formStatus)),
			escapeCSV(models.CurrentHandlerRoleDisplayName(currentHandlerRole)),
			escapeCSV(creatorName),
			escapeCSV(createdAt),
			escapeCSV(updatedAt),
			escapeCSV(models.OverdueLevelDisplayName(overdueLevel)),
		)
	}

	csv += fmt.Sprintf("数据时间: %s\n", time.Now().Format("2006-01-02 15:04:05"))

	c.Set("Content-Type", "text/csv; charset=utf-8")
	c.Set("Content-Disposition", "attachment; filename=witness_sampling_export.csv")

	return c.SendString(csv)
}

func getCreatorName(userID int64) string {
	var displayName string
	err := database.DB.QueryRow("SELECT display_name FROM users WHERE id = ?", userID).Scan(&displayName)
	if err != nil {
		return strconv.FormatInt(userID, 10)
	}
	return displayName
}

func escapeCSV(s string) string {
	if s == "" {
		return s
	}
	needsQuote := false
	for _, c := range s {
		if c == ',' || c == '"' || c == '\n' || c == '\r' {
			needsQuote = true
			break
		}
	}
	if !needsQuote {
		return s
	}
	result := `"`
	for _, c := range s {
		if c == '"' {
			result += `""`
		} else {
			result += string(c)
		}
	}
	result += `"`
	return result
}
