package models

import (
	"time"

	"github.com/golang-jwt/jwt/v5"
)

type Role string

const (
	RoleRegistrar       Role = "registrar"
	RoleAuditor         Role = "auditor"
	RoleReviewDirector  Role = "review_director"
)

type ApplicationStatus string

const (
	StatusDraft       ApplicationStatus = "draft"
	StatusPendingReview ApplicationStatus = "pending_review"
	StatusArchived    ApplicationStatus = "archived"
)

type ApplicationType string

const (
	TypeNormal      ApplicationType = "normal"
	TypeMissingDocs ApplicationType = "missing_docs"
	TypeOverdue     ApplicationType = "overdue"
	TypeCorrection  ApplicationType = "correction"
	TypeConflict    ApplicationType = "conflict"
)

type WarningLevel string

const (
	WarningLevelLow    WarningLevel = "low"
	WarningLevelMedium WarningLevel = "medium"
	WarningLevelHigh   WarningLevel = "high"
)

type BusinessLine string

const (
	LineRegistration BusinessLine = "registration"
	LineVerification BusinessLine = "verification"
	LineReview       BusinessLine = "review"
)

type User struct {
	ID        int64     `json:"id"`
	Username  string    `json:"username"`
	Password  string    `json:"-"`
	Name      string    `json:"name"`
	Role      Role      `json:"role"`
	Department string   `json:"department"`
	CreatedAt time.Time `json:"created_at"`
}

type VisitApplication struct {
	ID                int64             `json:"id"`
	ApplicationNo     string            `json:"application_no"`
	ElderName         string            `json:"elder_name"`
	ElderRoomNo       string            `json:"elder_room_no"`
	VisitorName       string            `json:"visitor_name"`
	VisitorRelation   string            `json:"visitor_relation"`
	VisitorPhone      string            `json:"visitor_phone"`
	VisitDate         string            `json:"visit_date"`
	VisitTimeSlot     string            `json:"visit_time_slot"`
	Status            ApplicationStatus `json:"status"`
	ApplicationType   ApplicationType   `json:"application_type"`
	BusinessLine      BusinessLine      `json:"business_line"`
	Evidence          string            `json:"evidence"`
	ExceptionReason   string            `json:"exception_reason"`
	CorrectionNote    string            `json:"correction_note"`
	HandledCompleted  bool              `json:"handled_completed"`
	HandledAt         *string           `json:"handled_at,omitempty"`
	CreatedBy         int64             `json:"created_by"`
	CreatedByName     string            `json:"created_by_name"`
	HandlerID         *int64            `json:"handler_id,omitempty"`
	HandlerName       string            `json:"handler_name,omitempty"`
	ReviewerID        *int64            `json:"reviewer_id,omitempty"`
	ReviewerName      string            `json:"reviewer_name,omitempty"`
	DueDate           string            `json:"due_date"`
	WarningLevel      WarningLevel      `json:"warning_level"`
	CreatedAt         time.Time         `json:"created_at"`
	UpdatedAt         time.Time         `json:"updated_at"`
}

type OperationLog struct {
	ID             int64             `json:"id"`
	ApplicationID  int64             `json:"application_id"`
	OperatorID     int64             `json:"operator_id"`
	OperatorName   string            `json:"operator_name"`
	OperatorRole   Role              `json:"operator_role"`
	Action         string            `json:"action"`
	OldStatus      ApplicationStatus `json:"old_status"`
	NewStatus      ApplicationStatus `json:"new_status"`
	Remark         string            `json:"remark"`
	BusinessLine   BusinessLine      `json:"business_line"`
	CreatedAt      time.Time         `json:"created_at"`
}

type MonthlyQueueItem struct {
	ID                int64             `json:"id"`
	ApplicationID     int64             `json:"application_id"`
	ApplicationNo     string            `json:"application_no"`
	ElderName         string            `json:"elder_name"`
	Status            ApplicationStatus `json:"status"`
	ResponsiblePerson string            `json:"responsible_person"`
	ResponsibleRole   Role              `json:"responsible_role"`
	DueDate           string            `json:"due_date"`
	WarningLevel      WarningLevel      `json:"warning_level"`
	ApplicationType   ApplicationType   `json:"application_type"`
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
	UserID   int64  `json:"user_id"`
	Username string `json:"username"`
	Role     Role   `json:"role"`
	jwt.RegisteredClaims
}

type ApplicationFilter struct {
	Status []ApplicationStatus `json:"status"`
}

type UpdateStatusRequest struct {
	Status         ApplicationStatus `json:"status"`
	Remark         string            `json:"remark"`
	CorrectionNote string            `json:"correction_note"`
	Evidence       string            `json:"evidence"`
	ExceptionReason string           `json:"exception_reason"`
	Handled        *bool             `json:"handled"`
}

type Statistics struct {
	Total          int64 `json:"total"`
	Draft          int64 `json:"draft"`
	PendingReview  int64 `json:"pending_review"`
	PendingHandle  int64 `json:"pending_handle"`
	PendingArchive int64 `json:"pending_archive"`
	Archived       int64 `json:"archived"`
}

type UpdateStatusResponse struct {
	Application VisitApplication `json:"application"`
	Statistics  Statistics       `json:"statistics"`
	Logs        []OperationLog   `json:"logs"`
	LatestLog   OperationLog     `json:"latest_log"`
}
