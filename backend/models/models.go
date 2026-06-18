package models

import (
	"time"
)

type UserRole string

const (
	RoleCustomerService UserRole = "customer_service"
	RoleDispatcher      UserRole = "dispatcher"
	RoleOperations      UserRole = "operations"
)

type User struct {
	ID       uint     `gorm:"primaryKey" json:"id"`
	Username string   `gorm:"uniqueIndex;not null" json:"username"`
	Password string   `gorm:"not null" json:"-"`
	Name     string   `gorm:"not null" json:"name"`
	Role     UserRole `gorm:"not null" json:"role"`
}

type ReviewStatus string

const (
	StatusPending  ReviewStatus = "待审核"
	StatusApproved ReviewStatus = "审核通过"
	StatusSynced   ReviewStatus = "已同步"
)

type ReviewException string

const (
	ExceptionNone        ReviewException = "正常"
	ExceptionMissingDocs ReviewException = "缺材料"
	ExceptionOverdue     ReviewException = "逾期"
	ExceptionReturned    ReviewException = "退回补正"
	ExceptionConflict    ReviewException = "状态冲突"
)

type DriverReview struct {
	ID              uint            `gorm:"primaryKey" json:"id"`
	ReviewNo        string          `gorm:"uniqueIndex;not null" json:"review_no"`
	DriverID        string          `gorm:"not null;index" json:"driver_id"`
	DriverName      string          `gorm:"not null" json:"driver_name"`
	Phone           string          `json:"phone"`
	IDCardNo        string          `json:"id_card_no"`
	VehiclePlate    string          `json:"vehicle_plate"`
	Status          ReviewStatus    `gorm:"not null;index" json:"status"`
	Exception       ReviewException `gorm:"default:正常" json:"exception"`
	LicenseStatus   string          `gorm:"default:未核验" json:"license_status"`
	DispatchLimit   string          `gorm:"default:未核验" json:"dispatch_limit"`
	CurrentHandler  string          `json:"current_handler"`
	SubmittedAt     *time.Time      `json:"submitted_at"`
	VerifiedAt      *time.Time      `json:"verified_at"`
	ArchivedAt      *time.Time      `json:"archived_at"`
	DueDate         time.Time       `gorm:"not null" json:"due_date"`
	IsOverdue       bool            `gorm:"default:false;index" json:"is_overdue"`
	IsNearDue       bool            `gorm:"default:false;index" json:"is_near_due"`
	CreatedBy       string          `json:"created_by"`
	CreatedAt       time.Time       `json:"created_at"`
	UpdatedAt       time.Time       `json:"updated_at"`
	Corrections     []Correction    `gorm:"foreignKey:ReviewID" json:"corrections,omitempty"`
	Evidence        []Evidence      `gorm:"foreignKey:ReviewID" json:"evidence,omitempty"`
	StatusHistory   []StatusHistory `gorm:"foreignKey:ReviewID" json:"status_history,omitempty"`
	ExceptionReason string          `json:"exception_reason"`
}

type Correction struct {
	ID          uint       `gorm:"primaryKey" json:"id"`
	ReviewID    uint       `gorm:"not null;index" json:"review_id"`
	Content     string     `gorm:"not null" json:"content"`
	CorrectedBy string     `json:"corrected_by"`
	IsResolved  bool       `gorm:"default:false" json:"is_resolved"`
	ResolvedAt  *time.Time `json:"resolved_at"`
	Remark      string     `json:"remark"`
	CreatedAt   time.Time  `json:"created_at"`
}

type Evidence struct {
	ID           uint      `gorm:"primaryKey" json:"id"`
	ReviewID     uint      `gorm:"not null;index" json:"review_id"`
	EvidenceType string    `gorm:"not null" json:"evidence_type"`
	FileName     string    `json:"file_name"`
	UploadedBy   string    `json:"uploaded_by"`
	Remark       string    `json:"remark"`
	CreatedAt    time.Time `json:"created_at"`
}

type StatusHistory struct {
	ID         uint         `gorm:"primaryKey" json:"id"`
	ReviewID   uint         `gorm:"not null;index" json:"review_id"`
	FromStatus ReviewStatus `json:"from_status"`
	ToStatus   ReviewStatus `gorm:"not null" json:"to_status"`
	Operator   string       `json:"operator"`
	Remark     string       `json:"remark"`
	CreatedAt  time.Time    `json:"created_at"`
}
