package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type UserRole string

const (
	RoleRegistrationClerk UserRole = "registration_clerk"
	RoleAuditSupervisor   UserRole = "audit_supervisor"
	RoleVenueReviewer     UserRole = "venue_reviewer"
)

type RegistrationStatus string

const (
	StatusPendingDispatch RegistrationStatus = "pending_dispatch"
	StatusProcessing      RegistrationStatus = "processing"
	StatusClosed          RegistrationStatus = "closed"
)

type BusinessLine string

const (
	LineRegistration BusinessLine = "registration"
	LineVerification BusinessLine = "verification"
	LineArchiving    BusinessLine = "archiving"
)

type UrgencyGroup string

const (
	UrgencyNormal      UrgencyGroup = "normal"
	UrgencyApproaching UrgencyGroup = "approaching"
	UrgencyOverdue     UrgencyGroup = "overdue"
)

type EvidenceType string

const (
	EvidenceTeamAudit    EvidenceType = "team_audit"
	EvidenceSchedule     EvidenceType = "schedule"
	EvidenceRegistration EvidenceType = "registration"
	EvidenceCorrection   EvidenceType = "correction"
	EvidenceOther        EvidenceType = "other"
)

type BatchStatus string

const (
	BatchSuccess BatchStatus = "success"
	BatchPartial BatchStatus = "partial"
	BatchFailed  BatchStatus = "failed"
)

type User struct {
	ID        uuid.UUID `gorm:"type:text;primaryKey" json:"id"`
	Username  string    `gorm:"uniqueIndex;not null" json:"username"`
	Password  string    `gorm:"not null" json:"-"`
	Name      string    `json:"name"`
	Role      UserRole  `gorm:"index;not null" json:"role"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func (u *User) BeforeCreate(tx *gorm.DB) error {
	if u.ID == uuid.Nil {
		u.ID = uuid.New()
	}
	return nil
}

type Registration struct {
	ID                 uuid.UUID          `gorm:"type:text;primaryKey" json:"id"`
	RegistrationNo     string             `gorm:"uniqueIndex;not null" json:"registration_no"`
	EventName          string             `gorm:"not null" json:"event_name"`
	TeamName           string             `gorm:"not null" json:"team_name"`
	ContactPerson      string             `json:"contact_person"`
	ContactPhone       string             `json:"contact_phone"`
	EventDate          *time.Time         `json:"event_date"`
	Venue              string             `json:"venue"`
	Status             RegistrationStatus `gorm:"index;not null" json:"status"`
	CurrentLine        BusinessLine       `gorm:"index;not null" json:"current_line"`
	TeamAuditPassed    bool               `gorm:"default:false" json:"team_audit_passed"`
	SchedulePublished  bool               `gorm:"default:false" json:"schedule_published"`
	HasCorrection      bool               `gorm:"default:false" json:"has_correction"`
	CorrectionReason   string             `json:"correction_reason"`
	EvidenceFiles      string             `json:"evidence_files"`
	EvidenceCount      int                `gorm:"default:0" json:"evidence_count"`
	ExceptionReason    string             `json:"exception_reason"`
	HasException       bool               `gorm:"default:false" json:"has_exception"`
	BatchProcessed     bool               `gorm:"default:false" json:"batch_processed"`
	BatchOperationID   uuid.UUID          `gorm:"type:text" json:"batch_operation_id"`
	Remark             string             `json:"remark"`
	DueDate            *time.Time         `json:"due_date"`
	CreatedBy          uuid.UUID          `gorm:"type:text" json:"created_by"`
	CreatedByName      string             `json:"created_by_name"`
	CreatedAt          time.Time          `json:"created_at"`
	UpdatedAt          time.Time          `json:"updated_at"`
	ClosedAt           *time.Time         `json:"closed_at"`
	CurrentHandlerID   uuid.UUID          `gorm:"type:text" json:"current_handler_id"`
	CurrentHandlerName string             `json:"current_handler_name"`
	TeamAuditEvidence  string             `json:"team_audit_evidence"`
	ScheduleEvidence   string             `json:"schedule_evidence"`
	ArchivedEvidence   string             `json:"archived_evidence"`
}

func (r *Registration) BeforeCreate(tx *gorm.DB) error {
	if r.ID == uuid.Nil {
		r.ID = uuid.New()
	}
	return nil
}

func (r *Registration) GetUrgencyGroup() UrgencyGroup {
	if r.DueDate == nil || r.Status == StatusClosed {
		return UrgencyNormal
	}
	now := time.Now()
	if now.After(*r.DueDate) {
		return UrgencyOverdue
	}
	diff := r.DueDate.Sub(now)
	if diff < 3*24*time.Hour {
		return UrgencyApproaching
	}
	return UrgencyNormal
}

type EvidenceFile struct {
	ID             uuid.UUID    `gorm:"type:text;primaryKey" json:"id"`
	RegistrationID uuid.UUID    `gorm:"type:text;index;not null" json:"registration_id"`
	FileName       string       `gorm:"not null" json:"file_name"`
	FileURL        string       `gorm:"not null" json:"file_url"`
	FileSize       int64        `json:"file_size"`
	FileType       string       `json:"file_type"`
	EvidenceType   EvidenceType `gorm:"index;not null" json:"evidence_type"`
	Description    string       `json:"description"`
	UploaderID     uuid.UUID    `gorm:"type:text" json:"uploader_id"`
	UploaderName   string       `json:"uploader_name"`
	IsException    bool         `gorm:"default:false" json:"is_exception"`
	ExceptionNote  string       `json:"exception_note"`
	CreatedAt      time.Time    `json:"created_at"`
}

func (e *EvidenceFile) BeforeCreate(tx *gorm.DB) error {
	if e.ID == uuid.Nil {
		e.ID = uuid.New()
	}
	return nil
}

type BatchOperation struct {
	ID              uuid.UUID   `gorm:"type:text;primaryKey" json:"id"`
	BatchNo         string      `gorm:"uniqueIndex;not null" json:"batch_no"`
	Action          string      `gorm:"not null" json:"action"`
	TotalCount      int         `gorm:"not null" json:"total_count"`
	SuccessCount    int         `gorm:"default:0" json:"success_count"`
	FailCount       int         `gorm:"default:0" json:"fail_count"`
	Status          BatchStatus `gorm:"not null" json:"status"`
	OperatorID      uuid.UUID   `gorm:"type:text" json:"operator_id"`
	OperatorName    string      `json:"operator_name"`
	OperatorRole    UserRole    `json:"operator_role"`
	Remark          string      `json:"remark"`
	EvidenceFiles   string      `json:"evidence_files"`
	ExceptionReason string      `json:"exception_reason"`
	CreatedAt       time.Time   `json:"created_at"`
	FinishedAt      *time.Time  `json:"finished_at"`
}

func (b *BatchOperation) BeforeCreate(tx *gorm.DB) error {
	if b.ID == uuid.Nil {
		b.ID = uuid.New()
	}
	return nil
}

type BatchResult struct {
	ID               uuid.UUID `gorm:"type:text;primaryKey" json:"id"`
	BatchOperationID uuid.UUID `gorm:"type:text;index;not null" json:"batch_operation_id"`
	RegistrationID   uuid.UUID `gorm:"type:text;index;not null" json:"registration_id"`
	RegistrationNo   string    `json:"registration_no"`
	Success          bool      `gorm:"not null" json:"success"`
	ErrorMessage     string    `json:"error_message"`
	EvidenceFiles    string    `json:"evidence_files"`
	CreatedAt        time.Time `json:"created_at"`
}

func (b *BatchResult) BeforeCreate(tx *gorm.DB) error {
	if b.ID == uuid.Nil {
		b.ID = uuid.New()
	}
	return nil
}

type AuditLog struct {
	ID               uuid.UUID          `gorm:"type:text;primaryKey" json:"id"`
	RegistrationID   uuid.UUID          `gorm:"type:text;index;not null" json:"registration_id"`
	Action           string             `gorm:"not null" json:"action"`
	FromStatus       RegistrationStatus `json:"from_status"`
	ToStatus         RegistrationStatus `json:"to_status"`
	FromLine         BusinessLine       `json:"from_line"`
	ToLine           BusinessLine       `json:"to_line"`
	OperatorID       uuid.UUID          `gorm:"type:text" json:"operator_id"`
	OperatorName     string             `json:"operator_name"`
	OperatorRole     UserRole           `json:"operator_role"`
	Remark           string             `json:"remark"`
	EvidenceFiles    string             `json:"evidence_files"`
	ExceptionReason  string             `json:"exception_reason"`
	BatchOperationID uuid.UUID          `gorm:"type:text" json:"batch_operation_id"`
	CreatedAt        time.Time          `json:"created_at"`
}

func (a *AuditLog) BeforeCreate(tx *gorm.DB) error {
	if a.ID == uuid.Nil {
		a.ID = uuid.New()
	}
	return nil
}

type CorrectionRecord struct {
	ID              uuid.UUID  `gorm:"type:text;primaryKey" json:"id"`
	RegistrationID  uuid.UUID  `gorm:"type:text;index;not null" json:"registration_id"`
	Reason          string     `gorm:"not null" json:"reason"`
	InitiatorID     uuid.UUID  `gorm:"type:text" json:"initiator_id"`
	InitiatorName   string     `json:"initiator_name"`
	IsResolved      bool       `gorm:"default:false" json:"is_resolved"`
	ResolvedAt      *time.Time `json:"resolved_at"`
	ResolutionNote  string     `json:"resolution_note"`
	EvidenceFiles   string     `json:"evidence_files"`
	ExceptionReason string     `json:"exception_reason"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

func (c *CorrectionRecord) BeforeCreate(tx *gorm.DB) error {
	if c.ID == uuid.Nil {
		c.ID = uuid.New()
	}
	return nil
}

type Statistics struct {
	Total           int64 `json:"total"`
	PendingDispatch int64 `json:"pending_dispatch"`
	Processing      int64 `json:"processing"`
	Closed          int64 `json:"closed"`
	Approaching     int64 `json:"approaching"`
	Overdue         int64 `json:"overdue"`
	NeedCorrection  int64 `json:"need_correction"`
	WithEvidence    int64 `json:"with_evidence"`
	WithException   int64 `json:"with_exception"`
	BatchProcessed  int64 `json:"batch_processed"`
}

type StatisticsByLine struct {
	Registration Statistics `json:"registration"`
	Verification Statistics `json:"verification"`
	Archiving    Statistics `json:"archiving"`
}
