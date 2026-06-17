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
	Remark             string             `json:"remark"`
	DueDate            *time.Time         `json:"due_date"`
	CreatedBy          uuid.UUID          `gorm:"type:text" json:"created_by"`
	CreatedByName      string             `json:"created_by_name"`
	CreatedAt          time.Time          `json:"created_at"`
	UpdatedAt          time.Time          `json:"updated_at"`
	ClosedAt           *time.Time         `json:"closed_at"`
	CurrentHandlerID   uuid.UUID          `gorm:"type:text" json:"current_handler_id"`
	CurrentHandlerName string             `json:"current_handler_name"`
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

type AuditLog struct {
	ID             uuid.UUID          `gorm:"type:text;primaryKey" json:"id"`
	RegistrationID uuid.UUID          `gorm:"type:text;index;not null" json:"registration_id"`
	Action         string             `gorm:"not null" json:"action"`
	FromStatus     RegistrationStatus `json:"from_status"`
	ToStatus       RegistrationStatus `json:"to_status"`
	FromLine       BusinessLine       `json:"from_line"`
	ToLine         BusinessLine       `json:"to_line"`
	OperatorID     uuid.UUID          `gorm:"type:text" json:"operator_id"`
	OperatorName   string             `json:"operator_name"`
	OperatorRole   UserRole           `json:"operator_role"`
	Remark         string             `json:"remark"`
	CreatedAt      time.Time          `json:"created_at"`
}

func (a *AuditLog) BeforeCreate(tx *gorm.DB) error {
	if a.ID == uuid.Nil {
		a.ID = uuid.New()
	}
	return nil
}

type CorrectionRecord struct {
	ID             uuid.UUID  `gorm:"type:text;primaryKey" json:"id"`
	RegistrationID uuid.UUID  `gorm:"type:text;index;not null" json:"registration_id"`
	Reason         string     `gorm:"not null" json:"reason"`
	InitiatorID    uuid.UUID  `gorm:"type:text" json:"initiator_id"`
	InitiatorName  string     `json:"initiator_name"`
	IsResolved     bool       `gorm:"default:false" json:"is_resolved"`
	ResolvedAt     *time.Time `json:"resolved_at"`
	ResolutionNote string     `json:"resolution_note"`
	CreatedAt      time.Time  `json:"created_at"`
	UpdatedAt      time.Time  `json:"updated_at"`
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
}

type StatisticsByLine struct {
	Registration Statistics `json:"registration"`
	Verification Statistics `json:"verification"`
	Archiving    Statistics `json:"archiving"`
}
