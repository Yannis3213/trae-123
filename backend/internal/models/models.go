package models

import (
	"time"
	"gorm.io/gorm"
)

type UserRole string

const (
	RoleReimbursementStaff UserRole = "reimbursement_staff"
	RoleCostAccountant     UserRole = "cost_accountant"
	RoleFinanceManager     UserRole = "finance_manager"
)

type PaymentStatus string

const (
	StatusPendingAssignment PaymentStatus = "pending_assignment"
	StatusTransferred       PaymentStatus = "transferred"
	StatusRevisited         PaymentStatus = "revisited"
)

type ProcessStage string

const (
	StagePaymentApplication ProcessStage = "payment_application"
	StageContractMatching   ProcessStage = "contract_matching"
	StageBankWriteBack      ProcessStage = "bank_write_back"
)

type ActionType string

const (
	ActionRectify   ActionType = "rectify"
	ActionProcess   ActionType = "process"
	ActionReview    ActionType = "review"
	ActionAssign    ActionType = "assign"
	ActionTransfer  ActionType = "transfer"
	ActionRevisit   ActionType = "revisit"
	ActionReturn    ActionType = "return"
)

type ImportResultStatus string

const (
	ImportSuccess ImportResultStatus = "success"
	ImportFailed  ImportResultStatus = "failed"
	ImportPartial ImportResultStatus = "partial"
)

type User struct {
	ID        uint           `gorm:"primaryKey" json:"id"`
	Username  string         `gorm:"uniqueIndex;size:50;not null" json:"username"`
	Password  string         `gorm:"size:255;not null" json:"-"`
	Name      string         `gorm:"size:50;not null" json:"name"`
	Role      UserRole       `gorm:"size:30;not null" json:"role"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

type PaymentApplication struct {
	ID                      uint           `gorm:"primaryKey" json:"id"`
	ApplicationNo           string         `gorm:"uniqueIndex;size:50;not null" json:"application_no"`
	ApplicantName           string         `gorm:"size:50" json:"applicant_name"`
	ApplicantDepartment     string         `gorm:"size:100" json:"applicant_department"`
	PaymentAmount           float64        `gorm:"type:decimal(15,2);not null" json:"payment_amount"`
	PaymentReason           string         `gorm:"size:500" json:"payment_reason"`
	ContractNo              string         `gorm:"size:50" json:"contract_no"`
	ContractName            string         `gorm:"size:200" json:"contract_name"`
	BankAccount             string         `gorm:"size:50" json:"bank_account"`
	BankName                string         `gorm:"size:100" json:"bank_name"`
	PayeeName               string         `gorm:"size:100" json:"payee_name"`
	Status                  PaymentStatus  `gorm:"size:30;not null;index" json:"status"`
	CurrentStage            ProcessStage   `gorm:"size:30;not null" json:"current_stage"`
	HasVersionConflict      bool           `gorm:"default:false" json:"has_version_conflict"`
	VersionConflictMessage  string         `gorm:"size:500" json:"version_conflict_message"`
	EvidenceMissing         bool           `gorm:"default:false" json:"evidence_missing"`
	EvidenceMissingDesc     string         `gorm:"size:500" json:"evidence_missing_desc"`
	IsOverdue               bool           `gorm:"default:false" json:"is_overdue"`
	ExpectedDate            *time.Time     `json:"expected_date"`
	NeedRectify             bool           `gorm:"default:false" json:"need_rectify"`
	RectifyReason           string         `gorm:"size:500" json:"rectify_reason"`
	FailedReason            string         `gorm:"size:500" json:"failed_reason"`
	AssignedTo              *uint          `json:"assigned_to"`
	Assignee                *User          `gorm:"foreignKey:AssignedTo" json:"assignee,omitempty"`
	ImportBatchID           *uint          `json:"import_batch_id"`
	CreatedBy               uint           `json:"created_by"`
	CreatedAt               time.Time      `json:"created_at"`
	UpdatedAt               time.Time      `json:"updated_at"`
	DeletedAt               gorm.DeletedAt `gorm:"index" json:"-"`
	Attachments             []Attachment   `gorm:"foreignKey:PaymentID" json:"attachments"`
	AuditTrails             []AuditTrail   `gorm:"foreignKey:PaymentID" json:"audit_trails"`
}

type Attachment struct {
	ID        uint           `gorm:"primaryKey" json:"id"`
	PaymentID uint           `gorm:"not null;index" json:"payment_id"`
	FileName  string         `gorm:"size:255;not null" json:"file_name"`
	FileType  string         `gorm:"size:50" json:"file_type"`
	FileSize  int64          `json:"file_size"`
	FileURL   string         `gorm:"size:500" json:"file_url"`
	IsEvidence bool          `gorm:"default:false" json:"is_evidence"`
	UploadedBy uint          `json:"uploaded_by"`
	CreatedAt time.Time      `json:"created_at"`
}

type AuditTrail struct {
	ID          uint           `gorm:"primaryKey" json:"id"`
	PaymentID   uint           `gorm:"not null;index" json:"payment_id"`
	Action      ActionType     `gorm:"size:30;not null" json:"action"`
	Stage       ProcessStage   `gorm:"size:30" json:"stage"`
	FromStatus  PaymentStatus  `gorm:"size:30" json:"from_status"`
	ToStatus    PaymentStatus  `gorm:"size:30" json:"to_status"`
	OperatorID  uint           `json:"operator_id"`
	OperatorName string        `gorm:"size:50" json:"operator_name"`
	Remark      string         `gorm:"size:500" json:"remark"`
	RectifyContent string      `gorm:"size:1000" json:"rectify_content,omitempty"`
	CreatedAt   time.Time      `json:"created_at"`
}

type ImportBatch struct {
	ID              uint               `gorm:"primaryKey" json:"id"`
	BatchNo         string             `gorm:"uniqueIndex;size:50;not null" json:"batch_no"`
	FileName        string             `gorm:"size:255;not null" json:"file_name"`
	TotalCount      int                `gorm:"not null" json:"total_count"`
	SuccessCount    int                `gorm:"default:0" json:"success_count"`
	FailedCount     int                `gorm:"default:0" json:"failed_count"`
	Status          ImportResultStatus `gorm:"size:20;not null" json:"status"`
	ImportedBy      uint               `json:"imported_by"`
	ImportedByName  string             `gorm:"size:50" json:"imported_by_name"`
	ImportedAt      time.Time          `json:"imported_at"`
	Results         []ImportResult     `gorm:"foreignKey:BatchID" json:"results,omitempty"`
	CreatedAt       time.Time          `json:"created_at"`
}

type ImportResult struct {
	ID              uint               `gorm:"primaryKey" json:"id"`
	BatchID         uint               `gorm:"not null;index" json:"batch_id"`
	RowIndex        int                `json:"row_index"`
	ApplicationNo   string             `gorm:"size:50" json:"application_no"`
	Status          ImportResultStatus `gorm:"size:20;not null" json:"status"`
	FailedReason    string             `gorm:"size:500" json:"failed_reason"`
	PaymentID       *uint              `json:"payment_id"`
	Payment         *PaymentApplication `gorm:"foreignKey:PaymentID" json:"payment,omitempty"`
	CreatedAt       time.Time          `json:"created_at"`
}
