package models

import (
	"time"

	"gorm.io/gorm"
)

type Role string

const (
	RoleAdmin    Role = "admin"
	RoleTeacher  Role = "teacher"
	RoleHomeroom Role = "homeroom"
	RolePrincipal Role = "principal"
)

type AssessmentStatus string

const (
	StatusPending       AssessmentStatus = "pending"
	StatusNormal        AssessmentStatus = "normal"
	StatusLackMaterial  AssessmentStatus = "lack_material"
	StatusOverdue       AssessmentStatus = "overdue"
	StatusReturned      AssessmentStatus = "returned"
	StatusCompleted     AssessmentStatus = "completed"
)

type AssessmentGroup string

const (
	GroupToSign   AssessmentGroup = "to_sign"
	GroupAbnormal AssessmentGroup = "abnormal"
	GroupSigned   AssessmentGroup = "signed"
)

type User struct {
	ID        uint           `gorm:"primaryKey" json:"id"`
	Username  string         `gorm:"uniqueIndex;size:50;not null" json:"username"`
	Password  string         `gorm:"size:255;not null" json:"-"`
	Name      string         `gorm:"size:50;not null" json:"name"`
	Role      Role           `gorm:"size:20;not null" json:"role"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

type Assessment struct {
	ID              uint             `gorm:"primaryKey" json:"id"`
	StudentName     string           `gorm:"size:50;not null" json:"student_name"`
	StudentID       string           `gorm:"size:30;not null" json:"student_id"`
	Grade           string           `gorm:"size:20;not null" json:"grade"`
	Subject         string           `gorm:"size:20;not null" json:"subject"`
	AssessmentName  string           `gorm:"size:100;not null" json:"assessment_name"`
	AssessmentDate  string           `gorm:"size:20;not null" json:"assessment_date"`
	DueDate         string           `gorm:"size:20;not null" json:"due_date"`
	Score           float64          `json:"score"`
	Suggestion      string           `gorm:"type:text" json:"suggestion"`
	Status          AssessmentStatus `gorm:"size:20;default:pending;not null" json:"status"`
	SignStatus      AssessmentGroup  `gorm:"size:20;default:to_sign;not null" json:"sign_status"`
	AbnormalReason  string           `gorm:"type:text" json:"abnormal_reason"`
	CorrectionNote  string           `gorm:"type:text" json:"correction_note"`
	CreatedBy       uint             `json:"created_by"`
	CreatorName     string           `gorm:"size:50" json:"creator_name"`
	HandlerID       uint             `json:"handler_id"`
	HandlerName     string           `gorm:"size:50" json:"handler_name"`
	ReviewerID      uint             `json:"reviewer_id"`
	ReviewerName    string           `gorm:"size:50" json:"reviewer_name"`
	HandledAt       *time.Time       `json:"handled_at"`
	ReviewedAt      *time.Time       `json:"reviewed_at"`
	CreatedAt       time.Time        `json:"created_at"`
	UpdatedAt       time.Time        `json:"updated_at"`
	DeletedAt       gorm.DeletedAt   `gorm:"index" json:"-"`
	Attachments     []Attachment     `gorm:"foreignKey:AssessmentID" json:"attachments,omitempty"`
	Tracks          []ProcessTrack   `gorm:"foreignKey:AssessmentID" json:"tracks,omitempty"`
}

type Attachment struct {
	ID           uint           `gorm:"primaryKey" json:"id"`
	AssessmentID uint           `json:"assessment_id"`
	Type         string         `gorm:"size:30;not null" json:"type"`
	FileName     string         `gorm:"size:255;not null" json:"file_name"`
	FileURL      string         `gorm:"size:500" json:"file_url"`
	UploadedBy   uint           `json:"uploaded_by"`
	UploaderName string         `gorm:"size:50" json:"uploader_name"`
	CreatedAt    time.Time      `json:"created_at"`
	DeletedAt    gorm.DeletedAt `gorm:"index" json:"-"`
}

type ProcessTrack struct {
	ID             uint           `gorm:"primaryKey" json:"id"`
	AssessmentID   uint           `json:"assessment_id"`
	Action         string         `gorm:"size:50;not null" json:"action"`
	OperatorID     uint           `json:"operator_id"`
	OperatorName   string         `gorm:"size:50" json:"operator_name"`
	OperatorRole   string         `gorm:"size:20" json:"operator_role"`
	Remark         string         `gorm:"type:text" json:"remark"`
	FromStatus     string         `gorm:"size:20" json:"from_status"`
	ToStatus       string         `gorm:"size:20" json:"to_status"`
	Score          float64        `json:"score,omitempty"`
	Suggestion     string         `gorm:"type:text" json:"suggestion,omitempty"`
	AbnormalReason string         `gorm:"type:text" json:"abnormal_reason,omitempty"`
	CorrectionNote string         `gorm:"type:text" json:"correction_note,omitempty"`
	CreatedAt      time.Time      `json:"created_at"`
}

type BatchResult struct {
	ID           uint   `json:"id"`
	StudentName  string `json:"student_name"`
	StudentID    string `json:"student_id"`
	Assessment   string `json:"assessment"`
	FromStatus   string `json:"from_status"`
	ToStatus     string `json:"to_status,omitempty"`
	Success      bool   `json:"success"`
	ErrorCode    string `json:"error_code,omitempty"`
	Message      string `json:"message"`
	Detail       string `json:"detail,omitempty"`
	AbnormalReason string `json:"abnormal_reason,omitempty"`
}
