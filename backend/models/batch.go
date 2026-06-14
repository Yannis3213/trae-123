package models

import (
	"time"

	"gorm.io/gorm"
)

type BatchStatus string

const (
	BatchPending   BatchStatus = "pending"
	BatchProcessing BatchStatus = "processing"
	BatchCompleted  BatchStatus = "completed"
	BatchPartial    BatchStatus = "partial_success"
	BatchFailed     BatchStatus = "failed"
)

type BatchImport struct {
	ID          uint        `gorm:"primaryKey" json:"id"`
	BatchNo     string      `gorm:"uniqueIndex;size:50;not null" json:"batch_no"`
	Source      string      `gorm:"size:50;not null" json:"source"`
	TotalCount  int         `gorm:"default:0" json:"total_count"`
	SuccessCount int        `gorm:"default:0" json:"success_count"`
	FailCount   int         `gorm:"default:0" json:"fail_count"`
	Status      BatchStatus `gorm:"size:20;default:pending" json:"status"`
	ImportedBy  string      `gorm:"size:50" json:"imported_by"`
	ImportedAt  *time.Time  `json:"imported_at,omitempty"`
	FileName    string      `gorm:"size:255" json:"file_name"`
	Remark      string      `gorm:"type:text" json:"remark,omitempty"`
	DiffSummary string      `gorm:"type:text" json:"diff_summary,omitempty"`

	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

type BatchImportItem struct {
	ID            uint      `gorm:"primaryKey" json:"id"`
	BatchID       uint      `gorm:"index;not null" json:"batch_id"`
	BatchNo       string    `gorm:"size:50;index" json:"batch_no"`
	LineNo        int       `json:"line_no"`
	RevisionNo    string    `gorm:"size:50;index" json:"revision_no"`
	Title         string    `gorm:"size:200" json:"title"`
	Category      string    `gorm:"size:50" json:"category"`
	Description   string    `gorm:"type:text" json:"description"`
	Status        string    `gorm:"size:30" json:"status"`
	Success       bool      `gorm:"default:false" json:"success"`
	FailReason    string    `gorm:"type:text" json:"fail_reason,omitempty"`
	IsDuplicate   bool      `gorm:"default:false" json:"is_duplicate"`
	IsConflict    bool      `gorm:"default:false" json:"is_conflict"`
	ConflictDetail string   `gorm:"type:text" json:"conflict_detail,omitempty"`
	RevisionID    *uint     `gorm:"index" json:"revision_id,omitempty"`
	Processed     bool      `gorm:"default:false" json:"processed"`
	Retried       bool      `gorm:"default:false" json:"retried"`
	RetryCount    int       `gorm:"default:0" json:"retry_count"`

	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

type BatchOperation struct {
	ID            uint           `gorm:"primaryKey" json:"id"`
	BatchNo       string         `gorm:"size:50;index;not null" json:"batch_no"`
	OperationType string         `gorm:"size:30;not null" json:"operation_type"`
	TargetStatus  RevisionStatus `gorm:"size:30" json:"target_status,omitempty"`
	TotalCount    int            `gorm:"default:0" json:"total_count"`
	SuccessCount  int            `gorm:"default:0" json:"success_count"`
	FailCount     int            `gorm:"default:0" json:"fail_count"`
	Operator      string         `gorm:"size:50" json:"operator"`
	OperatorName  string         `gorm:"size:50" json:"operator_name"`
	Remark        string         `gorm:"type:text" json:"remark,omitempty"`
	Status        BatchStatus    `gorm:"size:20" json:"status"`

	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

type BatchOperationItem struct {
	ID              uint   `gorm:"primaryKey" json:"id"`
	BatchOperationID uint  `gorm:"index;not null" json:"batch_operation_id"`
	RevisionID      uint   `gorm:"index;not null" json:"revision_id"`
	RevisionNo      string `gorm:"size:50" json:"revision_no"`
	Success         bool   `gorm:"default:false" json:"success"`
	FailReason      string `gorm:"type:text" json:"fail_reason,omitempty"`
	FromStatus      RevisionStatus `gorm:"size:30" json:"from_status,omitempty"`
	ToStatus        RevisionStatus `gorm:"size:30" json:"to_status,omitempty"`

	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}
