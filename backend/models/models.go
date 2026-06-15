package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type UserRole string

const (
	RoleRegistrar  UserRole = "registrar"
	RoleAuditor    UserRole = "auditor"
	RoleReviewer   UserRole = "reviewer"
	RoleCS         UserRole = "cs"
	RoleDispatcher UserRole = "dispatcher"
	RoleManager    UserRole = "manager"
)

type QuoteStatus string

const (
	StatusPendingReview QuoteStatus = "pending_review"
	StatusReturned      QuoteStatus = "returned"
	StatusAudited       QuoteStatus = "audited"
	StatusCompleted     QuoteStatus = "completed"
	StatusArchived      QuoteStatus = "archived"
)

type AttachmentType string

const (
	AttachmentQuoteConfirm AttachmentType = "quote_confirm"
	AttachmentPayment      AttachmentType = "payment"
	AttachmentInvoice      AttachmentType = "invoice"
	AttachmentWarranty     AttachmentType = "warranty"
	AttachmentOther        AttachmentType = "other"
)

type AbnormalType string

const (
	AbnormalMissingMaterial   AbnormalType = "missing_material"
	AbnormalOverdue           AbnormalType = "overdue"
	AbnormalStateConflict     AbnormalType = "state_conflict"
	AbnormalDuplicateSubmit   AbnormalType = "duplicate_submit"
	AbnormalVersionMismatch   AbnormalType = "version_mismatch"
	AbnormalEvidenceMissing   AbnormalType = "evidence_missing"
)

type User struct {
	ID        uint           `gorm:"primaryKey" json:"id"`
	Username  string         `gorm:"size:50;uniqueIndex;not null" json:"username"`
	Password  string         `gorm:"size:255;not null" json:"-"`
	Role      UserRole       `gorm:"size:20;not null;index" json:"role"`
	Name      string         `gorm:"size:50;not null" json:"name"`
	CreatedAt time.Time      `json:"created_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

type RepairQuote struct {
	ID                uuid.UUID      `gorm:"type:uuid;primaryKey" json:"id"`
	QuoteNo           string         `gorm:"size:50;uniqueIndex;not null" json:"quote_no"`
	CustomerName      string         `gorm:"size:100;not null;index" json:"customer_name"`
	Phone             string         `gorm:"size:20;index" json:"phone"`
	DeviceType        string         `gorm:"size:50" json:"device_type"`
	DeviceModel       string         `gorm:"size:100" json:"device_model"`
	FaultDesc         string         `gorm:"type:text" json:"fault_desc"`
	EstimatedAmount   float64        `gorm:"type:decimal(10,2)" json:"estimated_amount"`
	ActualAmount      *float64       `gorm:"type:decimal(10,2)" json:"actual_amount"`
	Status            QuoteStatus    `gorm:"size:30;not null;index" json:"status"`
	Version           int            `gorm:"not null;default:1" json:"version"`
	CreatedBy         uint           `gorm:"not null;index" json:"created_by"`
	CurrentHandler    *uint          `gorm:"index" json:"current_handler"`
	IsOverdue         bool           `gorm:"default:false;index" json:"is_overdue"`
	EvidenceChecked   bool           `gorm:"default:false" json:"evidence_checked"`
	ImportBatchNo     *string        `gorm:"size:50;index" json:"import_batch_no"`
	OfflineLedgerNo   *string        `gorm:"size:50;index" json:"offline_ledger_no"`
	DataSource        string         `gorm:"size:20;default:online" json:"data_source"`
	HasOnlineConflict bool           `gorm:"default:false" json:"has_online_conflict"`
	NeedSupplement    bool           `gorm:"default:false" json:"need_supplement"`
	CreatedAt         time.Time      `json:"created_at"`
	UpdatedAt         time.Time      `json:"updated_at"`
	DeadlineAt        *time.Time     `json:"deadline_at"`
	DeletedAt         gorm.DeletedAt `gorm:"index" json:"-"`

	Creator          *User              `gorm:"foreignKey:CreatedBy" json:"creator,omitempty"`
	Handler          *User              `gorm:"foreignKey:CurrentHandler" json:"handler,omitempty"`
	Attachments      []QuoteAttachment  `gorm:"foreignKey:QuoteID" json:"attachments,omitempty"`
	ProcessingRecords []ProcessingRecord `gorm:"foreignKey:QuoteID" json:"processing_records,omitempty"`
	AuditNotes       []AuditNote        `gorm:"foreignKey:QuoteID" json:"audit_notes,omitempty"`
	AbnormalReasons  []AbnormalReason   `gorm:"foreignKey:QuoteID" json:"abnormal_reasons,omitempty"`
	ImportBatch      *ImportBatch       `gorm:"foreignKey:ImportBatchNo;references:BatchNo" json:"import_batch,omitempty"`
}

type QuoteAttachment struct {
	ID         uint           `gorm:"primaryKey" json:"id"`
	QuoteID    uuid.UUID      `gorm:"type:uuid;not null;index" json:"quote_id"`
	Type       AttachmentType `gorm:"size:30;not null" json:"type"`
	FileName   string         `gorm:"size:255;not null" json:"file_name"`
	FilePath   string         `gorm:"size:500;not null" json:"file_path"`
	FileSize   int64          `json:"file_size"`
	UploadedBy uint           `gorm:"not null;index" json:"uploaded_by"`
	UploadedAt time.Time      `json:"uploaded_at"`
	DeletedAt  gorm.DeletedAt `gorm:"index" json:"-"`

	Quote    *RepairQuote `gorm:"foreignKey:QuoteID" json:"-"`
	Uploader *User        `gorm:"foreignKey:UploadedBy" json:"uploader,omitempty"`
}

type ProcessingRecord struct {
	ID                    uint           `gorm:"primaryKey" json:"id"`
	QuoteID               uuid.UUID      `gorm:"type:uuid;not null;index" json:"quote_id"`
	OperatorID            uint           `gorm:"not null;index" json:"operator_id"`
	OperatorName          string         `gorm:"size:50;not null" json:"operator_name"`
	OperatorRole          UserRole       `gorm:"size:20;not null" json:"operator_role"`
	FromStatus            QuoteStatus    `gorm:"size:30" json:"from_status"`
	ToStatus              QuoteStatus    `gorm:"size:30;not null" json:"to_status"`
	Action                string         `gorm:"size:50;not null" json:"action"`
	Remark                string         `gorm:"type:text" json:"remark"`
	SupplementReason      string         `gorm:"type:text" json:"supplement_reason"`
	ReturnOpinion         string         `gorm:"type:text" json:"return_opinion"`
	PreviousHandlerResult string         `gorm:"type:text" json:"previous_handler_result"`
	EvidenceCheckResult   string         `gorm:"type:text" json:"evidence_check_result"`
	CreatedAt             time.Time      `json:"created_at"`
	DeletedAt             gorm.DeletedAt `gorm:"index" json:"-"`

	Quote    *RepairQuote `gorm:"foreignKey:QuoteID" json:"-"`
	Operator *User        `gorm:"foreignKey:OperatorID" json:"operator,omitempty"`
}

type AuditNote struct {
	ID           uint           `gorm:"primaryKey" json:"id"`
	QuoteID      uuid.UUID      `gorm:"type:uuid;not null;index" json:"quote_id"`
	OperatorID   uint           `gorm:"not null;index" json:"operator_id"`
	OperatorName string         `gorm:"size:50;not null" json:"operator_name"`
	Content      string         `gorm:"type:text;not null" json:"content"`
	CreatedAt    time.Time      `json:"created_at"`
	DeletedAt    gorm.DeletedAt `gorm:"index" json:"-"`

	Quote    *RepairQuote `gorm:"foreignKey:QuoteID" json:"-"`
	Operator *User        `gorm:"foreignKey:OperatorID" json:"operator,omitempty"`
}

type AbnormalReason struct {
	ID         uint           `gorm:"primaryKey" json:"id"`
	QuoteID    uuid.UUID      `gorm:"type:uuid;not null;index" json:"quote_id"`
	Type       AbnormalType   `gorm:"size:30;not null;index" json:"type"`
	Description string        `gorm:"type:text" json:"description"`
	Resolved   bool           `gorm:"default:false;index" json:"resolved"`
	ResolvedAt *time.Time     `json:"resolved_at"`
	CreatedAt  time.Time      `json:"created_at"`
	DeletedAt  gorm.DeletedAt `gorm:"index" json:"-"`

	Quote *RepairQuote `gorm:"foreignKey:QuoteID" json:"-"`
}

type ImportBatch struct {
	ID           uint           `gorm:"primaryKey" json:"id"`
	BatchNo      string         `gorm:"size:50;uniqueIndex;not null" json:"batch_no"`
	FileName     string         `gorm:"size:255;not null" json:"file_name"`
	TotalCount   int            `gorm:"not null;default:0" json:"total_count"`
	SuccessCount int            `gorm:"not null;default:0" json:"success_count"`
	FailCount    int            `gorm:"not null;default:0" json:"fail_count"`
	ImportedBy   uint           `gorm:"not null;index" json:"imported_by"`
	ImportedAt   time.Time      `json:"imported_at"`
	Source       string         `gorm:"size:20;default:manual" json:"source"`
	DeletedAt    gorm.DeletedAt `gorm:"index" json:"-"`

	Importer *User         `gorm:"foreignKey:ImportedBy" json:"importer,omitempty"`
	Quotes   []RepairQuote `gorm:"foreignKey:ImportBatchNo;references:BatchNo" json:"quotes,omitempty"`
}

type RolePermission struct {
	ID              uint           `gorm:"primaryKey" json:"id"`
	Role            UserRole       `gorm:"size:20;uniqueIndex;not null" json:"role"`
	CanView         bool           `gorm:"default:true" json:"can_view"`
	CanEdit         bool           `gorm:"default:false" json:"can_edit"`
	CanAudit        bool           `gorm:"default:false" json:"can_audit"`
	CanReview       bool           `gorm:"default:false" json:"can_review"`
	CanBatchProcess bool           `gorm:"default:false" json:"can_batch_process"`
	CanArchive      bool           `gorm:"default:false" json:"can_archive"`
	CreatedAt       time.Time      `json:"created_at"`
	UpdatedAt       time.Time      `json:"updated_at"`
	DeletedAt       gorm.DeletedAt `gorm:"index" json:"-"`
}
