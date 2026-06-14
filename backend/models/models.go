package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type User struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	Username  string    `gorm:"uniqueIndex;size:50;not null" json:"username"`
	Password  string    `gorm:"size:255;not null" json:"-"`
	FullName  string    `gorm:"size:100;not null" json:"fullname"`
	Role      string    `gorm:"size:20;not null" json:"role"`
	CreatedAt time.Time `json:"created_at"`
}

type RenewalTask struct {
	ID                   string         `gorm:"primaryKey;size:36" json:"id"`
	TaskNo               string         `gorm:"uniqueIndex;size:50;not null" json:"task_no"`
	CustomerName         string         `gorm:"size:100;not null" json:"customer_name"`
	IdCard               string         `gorm:"size:50" json:"id_card"`
	Phone                string         `gorm:"size:30" json:"phone"`
	InsuranceCompany     string         `gorm:"size:100" json:"insurance_company"`
	PolicyNo             string         `gorm:"size:50" json:"policy_no"`
	ProductName          string         `gorm:"size:100" json:"product_name"`
	OriginalExpireDate   *time.Time     `json:"original_expire_date"`
	RenewalDeadline      *time.Time     `json:"renewal_deadline"`
	Priority             string         `gorm:"size:20;default:medium" json:"priority"`
	Status               string         `gorm:"size:30;not null;default:draft" json:"status"`
	AssignedTo           *uint          `gorm:"index" json:"assigned_to"`
	Assignee             *User          `gorm:"foreignKey:AssignedTo" json:"assignee,omitempty"`
	CurrentHandler       *uint          `gorm:"index" json:"current_handler"`
	Handler              *User          `gorm:"foreignKey:CurrentHandler" json:"handler,omitempty"`
	RegistrationReminder string         `gorm:"type:text" json:"registration_reminder"`
	QuoteConfirm         string         `gorm:"type:text" json:"quote_confirm"`
	PolicyWriteback      string         `gorm:"type:text" json:"policy_writeback"`
	Version              int            `gorm:"default:1;not null" json:"version"`
	BatchNo              string         `gorm:"size:50;index" json:"batch_no"`
	Source               string         `gorm:"size:100" json:"source"`
	OfflineLedgerNo      string         `gorm:"size:100" json:"offline_ledger_no"`
	CreatedBy            uint           `gorm:"not null" json:"created_by"`
	Creator              *User          `gorm:"foreignKey:CreatedBy" json:"creator,omitempty"`
	CreatedAt            time.Time      `json:"created_at"`
	UpdatedAt            time.Time      `json:"updated_at"`
}

func (t *RenewalTask) BeforeCreate(tx *gorm.DB) error {
	if t.ID == "" {
		t.ID = uuid.NewString()
	}
	return nil
}

type Attachment struct {
	ID               uint      `gorm:"primaryKey" json:"id"`
	TaskID           string    `gorm:"size:36;not null;index" json:"task_id"`
	FileName         string    `gorm:"size:200;not null" json:"file_name"`
	FilePath         string    `gorm:"size:500;not null" json:"file_path"`
	FileType         string    `gorm:"size:50" json:"file_type"`
	EvidenceCategory string    `gorm:"size:30;index" json:"evidence_category"`
	UploadedBy       uint      `gorm:"not null" json:"uploaded_by"`
	Uploader         *User     `gorm:"foreignKey:UploadedBy" json:"uploader,omitempty"`
	UploadedAt       time.Time `json:"uploaded_at"`
}

type ProcessingRecord struct {
	ID             uint      `gorm:"primaryKey" json:"id"`
	TaskID         string    `gorm:"size:36;not null;index" json:"task_id"`
	UserID         uint      `gorm:"not null" json:"user_id"`
	User           *User     `gorm:"foreignKey:UserID" json:"user,omitempty"`
	Action         string    `gorm:"size:50;not null" json:"action"`
	PreviousStatus string    `gorm:"size:30" json:"previous_status"`
	NewStatus      string    `gorm:"size:30;not null" json:"new_status"`
	Remark         string    `gorm:"type:text" json:"remark"`
	VersionCheck   int       `json:"version_check"`
	IpAddress      string    `gorm:"size:50" json:"ip_address"`
	UserAgent      string    `gorm:"size:500" json:"user_agent"`
	CreatedAt      time.Time `json:"created_at"`
}

type AuditNote struct {
	ID             uint      `gorm:"primaryKey" json:"id"`
	TaskID         string    `gorm:"size:36;not null;index" json:"task_id"`
	UserID         uint      `gorm:"not null" json:"user_id"`
	User           *User     `gorm:"foreignKey:UserID" json:"user,omitempty"`
	Note           string    `gorm:"type:text;not null" json:"note"`
	StatusSnapshot string    `gorm:"size:30" json:"status_snapshot"`
	CreatedAt      time.Time `json:"created_at"`
}

type ExceptionLog struct {
	ID              uint      `gorm:"primaryKey" json:"id"`
	TaskID          string    `gorm:"size:36;not null;index" json:"task_id"`
	UserID          uint      `gorm:"not null" json:"user_id"`
	User            *User     `gorm:"foreignKey:UserID" json:"user,omitempty"`
	ExceptionType   string    `gorm:"size:50;not null" json:"exception_type"`
	ExceptionReason string    `gorm:"type:text;not null" json:"exception_reason"`
	Evidence        string    `gorm:"type:text" json:"evidence"`
	Handled         bool      `gorm:"default:false" json:"handled"`
	CreatedAt       time.Time `json:"created_at"`
}

type BatchImport struct {
	ID               uint      `gorm:"primaryKey" json:"id"`
	BatchNo          string    `gorm:"uniqueIndex;size:50;not null" json:"batch_no"`
	FileName         string    `gorm:"size:200" json:"file_name"`
	Source           string    `gorm:"size:100;not null" json:"source"`
	TotalCount       int       `gorm:"default:0" json:"total_count"`
	SuccessCount     int       `gorm:"default:0" json:"success_count"`
	FailCount        int       `gorm:"default:0" json:"fail_count"`
	DifferenceDetail string    `gorm:"type:text" json:"difference_detail"`
	ImportedBy       uint      `gorm:"not null" json:"imported_by"`
	Importer         *User     `gorm:"foreignKey:ImportedBy" json:"importer,omitempty"`
	ImportedAt       time.Time `json:"imported_at"`
}
