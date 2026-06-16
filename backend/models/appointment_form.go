package models

import "time"

type AppointmentForm struct {
	ID                    string    `json:"id"`
	TicketNumber          string    `json:"ticket_number"`
	Status                string    `json:"status"`
	Priority              string    `json:"priority"`
	ResponsiblePerson     string    `json:"responsible_person"`
	CurrentHandler        string    `json:"current_handler"`
	CurrentHandlerRole    string    `json:"current_handler_role"`
	WindowNumber          string    `json:"window_number"`
	Deadline              time.Time `json:"deadline"`
	ExceptionTags         string    `json:"exception_tags"`
	Attachments           string    `json:"attachments"`
	ProcessingResult      string    `json:"processing_result"`
	ReturnReason          string    `json:"return_reason"`
	AuditRemarks          string    `json:"audit_remarks"`
	MissingEvidenceReason string    `json:"missing_evidence_reason"`
	Version               int       `json:"version"`
	CreatedBy             string    `json:"created_by"`
	CreatedAt             time.Time `json:"created_at"`
	UpdatedAt             time.Time `json:"updated_at"`
}

type CreateFormRequest struct {
	TicketNumber          string `json:"ticket_number" binding:"required"`
	Priority              string `json:"priority" binding:"required,oneof=high medium low"`
	ResponsiblePerson     string `json:"responsible_person" binding:"required"`
	CurrentHandler        string `json:"current_handler"`
	CurrentHandlerRole    string `json:"current_handler_role" binding:"omitempty,oneof=window_clerk approval_officer hall_manager"`
	WindowNumber          string `json:"window_number" binding:"required"`
	Deadline              string `json:"deadline" binding:"required"`
	ExceptionTags         string `json:"exception_tags"`
	Attachments           string `json:"attachments"`
	ProcessingResult      string `json:"processing_result"`
	ReturnReason          string `json:"return_reason"`
	AuditRemarks          string `json:"audit_remarks"`
	MissingEvidenceReason string `json:"missing_evidence_reason"`
}

type UpdateFormRequest struct {
	TicketNumber          *string `json:"ticket_number"`
	Priority              *string `json:"priority"`
	ResponsiblePerson     *string `json:"responsible_person"`
	CurrentHandler        *string `json:"current_handler"`
	CurrentHandlerRole    *string `json:"current_handler_role"`
	WindowNumber          *string `json:"window_number"`
	Deadline              *string `json:"deadline"`
	ExceptionTags         *string `json:"exception_tags"`
	Attachments           *string `json:"attachments"`
	ProcessingResult      *string `json:"processing_result"`
	ReturnReason          *string `json:"return_reason"`
	AuditRemarks          *string `json:"audit_remarks"`
	MissingEvidenceReason *string `json:"missing_evidence_reason"`
	Version               int     `json:"version" binding:"required"`
}

type StatusTransitionRequest struct {
	ToStatus              string `json:"to_status" binding:"required"`
	ReturnReason          string `json:"return_reason"`
	AuditRemarks          string `json:"audit_remarks"`
	MissingEvidenceReason string `json:"missing_evidence_reason"`
	Version               int    `json:"version" binding:"required"`
}
