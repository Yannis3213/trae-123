package handlers

import (
	"net/http"
	"time"

	"backend/database"
	"backend/models"

	"github.com/gin-gonic/gin"
)

type ExpiryWarning struct {
	models.AppointmentForm
	ExpiryStatus          string `json:"expiry_status"`
	ResponsiblePersonInfo string `json:"responsible_person_info"`
}

func GetExpiryWarnings(c *gin.Context) {
	rows, err := database.DB.Query(`
		SELECT f.id, f.ticket_number, f.status, f.priority, f.responsible_person,
			f.current_handler, f.current_handler_role, f.window_number,
			f.deadline, f.exception_tags, f.attachments, f.processing_result,
			f.return_reason, f.audit_remarks, f.missing_evidence_reason,
			f.version, f.created_by, f.created_at, f.updated_at
		FROM appointment_forms f
		WHERE f.status IN ('pending_sign', 'signed')
		ORDER BY f.deadline ASC`,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}
	defer rows.Close()

	now := time.Now()
	var warnings []ExpiryWarning

	for rows.Next() {
		var f models.AppointmentForm
		err := rows.Scan(
			&f.ID, &f.TicketNumber, &f.Status, &f.Priority, &f.ResponsiblePerson,
			&f.CurrentHandler, &f.CurrentHandlerRole, &f.WindowNumber,
			&f.Deadline, &f.ExceptionTags, &f.Attachments, &f.ProcessingResult,
			&f.ReturnReason, &f.AuditRemarks, &f.MissingEvidenceReason,
			&f.Version, &f.CreatedBy, &f.CreatedAt, &f.UpdatedAt,
		)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "数据解析失败"})
			return
		}

		var expiryStatus string
		if f.Deadline.Before(now) {
			expiryStatus = "overdue"
		} else if f.Deadline.Before(now.Add(24 * time.Hour)) {
			expiryStatus = "approaching"
		} else {
			expiryStatus = "normal"
		}

		warnings = append(warnings, ExpiryWarning{
			AppointmentForm:       f,
			ExpiryStatus:          expiryStatus,
			ResponsiblePersonInfo: f.ResponsiblePerson,
		})
	}

	if warnings == nil {
		warnings = []ExpiryWarning{}
	}

	c.JSON(http.StatusOK, gin.H{"data": warnings})
}
