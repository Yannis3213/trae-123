package models

import (
	"time"

	"gorm.io/gorm"
)

type ExceptionType string

const (
	ExceptionDuplicateSubmit  ExceptionType = "duplicate_submit"
	ExceptionCrossRole        ExceptionType = "cross_role"
	ExceptionStatusConflict   ExceptionType = "status_conflict"
	ExceptionVersionMismatch  ExceptionType = "version_mismatch"
	ExceptionMissingEvidence  ExceptionType = "missing_evidence"
	ExceptionPermissionDenied ExceptionType = "permission_denied"
	ExceptionDataConflict     ExceptionType = "data_conflict"
	ExceptionOverwriteRequest ExceptionType = "overwrite_request"
)

type ExceptionLog struct {
	ID            uint          `gorm:"primaryKey" json:"id"`
	RevisionID    uint          `gorm:"index" json:"revision_id,omitempty"`
	BatchNo       string        `gorm:"size:50;index" json:"batch_no,omitempty"`
	ExceptionType ExceptionType `gorm:"size:30;not null" json:"exception_type"`
	Operator      string        `gorm:"size:50" json:"operator,omitempty"`
	RequestPath   string        `gorm:"size:200" json:"request_path,omitempty"`
	RequestMethod string        `gorm:"size:10" json:"request_method,omitempty"`
	Detail        string        `gorm:"type:text" json:"detail,omitempty"`
	Evidence      string        `gorm:"type:text" json:"evidence,omitempty"`
	IPAddress     string        `gorm:"size:50" json:"ip_address,omitempty"`
	Resolved      bool          `gorm:"default:false" json:"resolved"`
	ResolvedBy    string        `gorm:"size:50" json:"resolved_by,omitempty"`
	ResolvedAt    *time.Time    `json:"resolved_at,omitempty"`

	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}
