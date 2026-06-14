package models

import (
	"database/sql"
	"time"
)

var DB *sql.DB

func SetDB(database *sql.DB) {
	DB = database
}

type Role string

const (
	RoleStationAttendant Role = "station_attendant"
	RoleMaintenanceEng   Role = "maintenance_engineer"
	RoleOperationManager Role = "operation_manager"
	RoleAuditor          Role = "auditor"
)

type BillingStatus string

const (
	StatusPending     BillingStatus = "pending"
	StatusToVerify    BillingStatus = "to_verify"
	StatusVerifying   BillingStatus = "verifying"
	StatusVerifyFail  BillingStatus = "verify_fail"
	StatusVerified    BillingStatus = "verified"
	StatusToReview    BillingStatus = "to_review"
	StatusReviewFail  BillingStatus = "review_fail"
	StatusCompleted   BillingStatus = "completed"
	StatusReturned    BillingStatus = "returned"
	StatusExpired     BillingStatus = "expired"
)

type User struct {
	ID       string `json:"id"`
	Username string `json:"username"`
	Password string `json:"-"`
	Name     string `json:"name"`
	Role     Role   `json:"role"`
	Station  string `json:"station,omitempty"`
	Phone    string `json:"phone,omitempty"`
}

type BillingChange struct {
	ID                  string        `json:"id"`
	OrderNo             string        `json:"order_no"`
	StationName         string        `json:"station_name"`
	ChargerNo           string        `json:"charger_no"`
	ChangeType          string        `json:"change_type"`
	OldRate             float64       `json:"old_rate"`
	NewRate             float64       `json:"new_rate"`
	EffectiveDate       string        `json:"effective_date"`
	Reason              string        `json:"reason"`
	Status              BillingStatus `json:"status"`
	CurrentHandler      string        `json:"current_handler"`
	CurrentHandlerName  string        `json:"current_handler_name,omitempty"`
	CurrentHandlerRole  Role          `json:"current_handler_role"`
	CreatedBy           string        `json:"created_by"`
	CreatedByName       string        `json:"created_by_name,omitempty"`
	CreatedAt           time.Time     `json:"created_at"`
	UpdatedAt           time.Time     `json:"updated_at"`
	VerifyDeadline      time.Time     `json:"verify_deadline"`
	ReviewDeadline      time.Time     `json:"review_deadline"`
	Version             int           `json:"version"`
	IsExpired           bool          `json:"is_expired"`
	IsOverdue           bool          `json:"is_overdue"`
	ExpirationWarning   string        `json:"expiration_warning,omitempty"`
	ExceptionReason     string        `json:"exception_reason,omitempty"`
	ExceptionCode       string        `json:"exception_code,omitempty"`
	Remarks             string        `json:"remarks,omitempty"`
}

type Attachment struct {
	ID                  string    `json:"id"`
	BillingChangeID     string    `json:"billing_change_id"`
	FileName            string    `json:"file_name"`
	FileType            string    `json:"file_type"`
	FileSize            int64     `json:"file_size"`
	EvidenceType        string    `json:"evidence_type"`
	EvidenceTypeDisplay string    `json:"evidence_type_display,omitempty"`
	UploadedBy          string    `json:"uploaded_by"`
	UploadedByName      string    `json:"uploaded_by_name,omitempty"`
	UploadedAt          time.Time `json:"uploaded_at"`
	Description         string    `json:"description"`
}

type ProcessingRecord struct {
	ID               string        `json:"id"`
	BillingChangeID  string        `json:"billing_change_id"`
	Action           string        `json:"action"`
	FromStatus       BillingStatus `json:"from_status"`
	ToStatus         BillingStatus `json:"to_status"`
	Operator         string        `json:"operator"`
	OperatorName     string        `json:"operator_name,omitempty"`
	OperatorRole     Role          `json:"operator_role"`
	ProcessedAt      time.Time     `json:"processed_at"`
	Comments         string        `json:"comments"`
	Version          int           `json:"version"`
	ProcessingTime   int           `json:"processing_time_seconds"`
}

type AuditTrail struct {
	ID               string        `json:"id"`
	BillingChangeID  string        `json:"billing_change_id"`
	Action           string        `json:"action"`
	Status           BillingStatus `json:"status"`
	Operator         string        `json:"operator"`
	OperatorName     string        `json:"operator_name,omitempty"`
	OperatorRole     Role          `json:"operator_role"`
	OperatedAt       time.Time     `json:"operated_at"`
	Remarks          string        `json:"remarks"`
	IpAddress        string        `json:"ip_address,omitempty"`
}

type ExceptionReason struct {
	ID               string        `json:"id"`
	BillingChangeID  string        `json:"billing_change_id"`
	ExceptionType    string        `json:"exception_type"`
	ExceptionCode    string        `json:"exception_code"`
	Description      string        `json:"description"`
	Status           BillingStatus `json:"status"`
	ReportedBy       string        `json:"reported_by"`
	ReportedByName   string        `json:"reported_by_name,omitempty"`
	ReportedAt       time.Time     `json:"reported_at"`
	Resolution       string        `json:"resolution"`
	ResolvedAt       *time.Time    `json:"resolved_at,omitempty"`
	IsResolved       bool          `json:"is_resolved"`
}

type BatchResult struct {
	ID        string `json:"id"`
	OrderNo   string `json:"order_no"`
	Success   bool   `json:"success"`
	Message   string `json:"message"`
	ErrorCode string `json:"error_code,omitempty"`
}
