package models

import "time"

type User struct {
	ID           int    `json:"id"`
	Username     string `json:"username"`
	PasswordHash string `json:"-"`
	Role         string `json:"role"`
	DisplayName  string `json:"display_name"`
}

type Application struct {
	ID                   int        `json:"id"`
	ApplicantName        string     `json:"applicant_name"`
	ApplicantPhone       string     `json:"applicant_phone"`
	Address              string     `json:"address"`
	GasType              string     `json:"gas_type"`
	Status               string     `json:"status"`
	CurrentHandlerID     *int       `json:"current_handler_id"`
	CurrentHandlerName   string     `json:"current_handler_name"`
	Version              int        `json:"version"`
	Deadline             *time.Time `json:"deadline"`
	CreatedAt            *time.Time `json:"created_at"`
	UpdatedAt            *time.Time `json:"updated_at"`
	CorrectionCount      int        `json:"correction_count"`
	LastCorrectionReason string     `json:"last_correction_reason"`
	LastCorrectionAt     *time.Time `json:"last_correction_at"`
	LastHandlerName      string     `json:"last_handler_name"`
}

type Attachment struct {
	ID            int        `json:"id"`
	ApplicationID int        `json:"application_id"`
	EvidenceType  string     `json:"evidence_type"`
	FileName      string     `json:"file_name"`
	Description   string     `json:"description"`
	UploadedAt    *time.Time `json:"uploaded_at"`
}

type ProcessingRecord struct {
	ID            int        `json:"id"`
	ApplicationID int        `json:"application_id"`
	HandlerID     int        `json:"handler_id"`
	Action        string     `json:"action"`
	Result        string     `json:"result"`
	Notes         string     `json:"notes"`
	Version       int        `json:"version"`
	CreatedAt     *time.Time `json:"created_at"`
}

type AuditNote struct {
	ID            int        `json:"id"`
	ApplicationID int        `json:"application_id"`
	OperatorID    int        `json:"operator_id"`
	Content       string     `json:"content"`
	CreatedAt     *time.Time `json:"created_at"`
}

type ExceptionLog struct {
	ID            int        `json:"id"`
	ApplicationID int        `json:"application_id"`
	Type          string     `json:"type"`
	Reason        string     `json:"reason"`
	OperatorID    int        `json:"operator_id"`
	CreatedAt     *time.Time `json:"created_at"`
}

type ApplicationDetail struct {
	Application       Application        `json:"application"`
	Attachments       []Attachment       `json:"attachments"`
	ProcessingRecords []ProcessingRecord `json:"processing_records"`
	AuditNotes        []AuditNote        `json:"audit_notes"`
	ExceptionLogs     []ExceptionLog     `json:"exception_logs"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}

type Claims struct {
	Username string `json:"username"`
	Role     string `json:"role"`
	UserID   int    `json:"user_id"`
}

type AddAttachmentRequest struct {
	EvidenceType string `json:"evidence_type"`
	FileName     string `json:"file_name"`
	Description  string `json:"description"`
}

type AddAuditNoteRequest struct {
	Content string `json:"content"`
}

type ProcessRequest struct {
	Action  string `json:"action"`
	Result  string `json:"result"`
	Notes   string `json:"notes"`
	Version int    `json:"version"`
}

type ReturnRequest struct {
	Notes   string `json:"notes"`
	Version int    `json:"version"`
}

type ResubmitRequest struct {
	Notes   string `json:"notes"`
	Version int    `json:"version"`
}

type BatchProcessItem struct {
	ApplicationID int    `json:"application_id"`
	Action        string `json:"action"`
	Result        string `json:"result"`
	Notes         string `json:"notes"`
	Version       int    `json:"version"`
}

type BatchProcessRequest struct {
	Items []BatchProcessItem `json:"items"`
}

type BatchProcessResult struct {
	ApplicationID int    `json:"application_id"`
	Success       bool   `json:"success"`
	ErrorMessage  string `json:"error_message,omitempty"`
}

type WarningItem struct {
	Application   Application `json:"application"`
	WarningLevel  string      `json:"warning_level"`
	DaysRemaining int         `json:"days_remaining"`
	HandlerName   string      `json:"handler_name"`
}

type StatsResponse struct {
	StatusCounts     map[string]int `json:"status_counts"`
	HandlerCounts    map[string]int `json:"handler_counts"`
	Total            int            `json:"total"`
	TotalCorrections int            `json:"total_corrections"`
}
