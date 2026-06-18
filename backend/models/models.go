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
	Role     UserRole `gorm:"not null;index" json:"role"`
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

type AuditAction string

const (
	AuditSubmit      AuditAction = "提交审核单"
	AuditVerify      AuditAction = "过程核验"
	AuditApprove     AuditAction = "核验通过"
	AuditReturn      AuditAction = "退回补正"
	AuditCorrection  AuditAction = "补正处理"
	AuditResubmit    AuditAction = "重新提交"
	AuditArchive     AuditAction = "复核归档"
	AuditAddEvidence AuditAction = "补充证据"
	AuditException   AuditAction = "异常标记"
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
	Exception       ReviewException `gorm:"default:正常;index" json:"exception"`
	LicenseStatus   string          `gorm:"default:未核验" json:"license_status"`
	DispatchLimit   string          `gorm:"default:未核验" json:"dispatch_limit"`
	CurrentHandler  string          `gorm:"index" json:"current_handler"`
	CurrentRole     UserRole        `gorm:"default:dispatcher;index" json:"current_role"`
	SubmittedAt     *time.Time      `json:"submitted_at"`
	VerifiedAt      *time.Time      `json:"verified_at"`
	ArchivedAt      *time.Time      `json:"archived_at"`
	DueDate         time.Time       `gorm:"not null;index" json:"due_date"`
	IsOverdue       bool            `gorm:"default:false;index" json:"is_overdue"`
	IsNearDue       bool            `gorm:"default:false;index" json:"is_near_due"`
	CreatedBy       string          `json:"created_by"`
	CreatedRole     UserRole        `json:"created_role"`
	CreatedAt       time.Time       `json:"created_at"`
	UpdatedAt       time.Time       `json:"updated_at"`
	Corrections     []Correction    `gorm:"foreignKey:ReviewID" json:"corrections,omitempty"`
	Evidence        []Evidence      `gorm:"foreignKey:ReviewID" json:"evidence,omitempty"`
	StatusHistory   []StatusHistory `gorm:"foreignKey:ReviewID" json:"status_history,omitempty"`
	AuditLogs       []AuditLog      `gorm:"foreignKey:ReviewID" json:"audit_logs,omitempty"`
	ExceptionReason string          `json:"exception_reason"`
	LastAction      string          `json:"last_action"`
	LastOperator    string          `json:"last_operator"`
	LastActionAt    *time.Time      `json:"last_action_at"`
}

type Correction struct {
	ID            uint       `gorm:"primaryKey" json:"id"`
	ReviewID      uint       `gorm:"not null;index" json:"review_id"`
	Content       string     `gorm:"not null" json:"content"`
	ExceptionType string     `gorm:"default:退回补正" json:"exception_type"`
	InitiatedBy   string     `json:"initiated_by"`
	InitiatedRole UserRole   `json:"initiated_role"`
	ReturnTo      string     `json:"return_to"`
	ReturnRole    UserRole   `json:"return_role"`
	IsResolved    bool       `gorm:"default:false;index" json:"is_resolved"`
	ResolvedBy    string     `json:"resolved_by"`
	ResolvedAt    *time.Time `json:"resolved_at"`
	ResolveRemark string     `json:"resolve_remark"`
	Remark        string     `json:"remark"`
	CreatedAt     time.Time  `json:"created_at"`
}

type Evidence struct {
	ID           uint      `gorm:"primaryKey" json:"id"`
	ReviewID     uint      `gorm:"not null;index" json:"review_id"`
	EvidenceType string    `gorm:"not null" json:"evidence_type"`
	FileName     string    `json:"file_name"`
	UploadedBy   string    `json:"uploaded_by"`
	UploadedRole UserRole  `json:"uploaded_role"`
	Remark       string    `json:"remark"`
	CreatedAt    time.Time `json:"created_at"`
}

type StatusHistory struct {
	ID           uint         `gorm:"primaryKey" json:"id"`
	ReviewID     uint         `gorm:"not null;index" json:"review_id"`
	FromStatus   ReviewStatus `json:"from_status"`
	ToStatus     ReviewStatus `gorm:"not null" json:"to_status"`
	Operator     string       `json:"operator"`
	OperatorRole UserRole     `json:"operator_role"`
	Remark       string       `json:"remark"`
	CreatedAt    time.Time    `json:"created_at"`
}

type AuditLog struct {
	ID            uint        `gorm:"primaryKey" json:"id"`
	ReviewID      uint        `gorm:"not null;index" json:"review_id"`
	Action        AuditAction `gorm:"not null;index" json:"action"`
	ActionDetail  string      `json:"action_detail"`
	Operator      string      `json:"operator"`
	OperatorRole  UserRole    `json:"operator_role"`
	FromStatus    string      `json:"from_status"`
	ToStatus      string      `json:"to_status"`
	FromHandler   string      `json:"from_handler"`
	ToHandler     string      `json:"to_handler"`
	ExceptionType string      `json:"exception_type"`
	Remark        string      `json:"remark"`
	CreatedAt     time.Time   `json:"created_at"`
}
