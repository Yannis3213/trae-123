package models

import (
	"time"

	"gorm.io/gorm"
)

type AuditType string

const (
	AuditCreate   AuditType = "create"
	AuditUpdate   AuditType = "update"
	AuditStatus   AuditType = "status_change"
	AuditDelete   AuditType = "delete"
	AuditLogin    AuditType = "login"
	AuditBatch    AuditType = "batch"
	AuditException AuditType = "exception"
)

type AuditLog struct {
	ID           uint         `gorm:"primaryKey" json:"id"`
	RevisionID   uint         `gorm:"index" json:"revision_id,omitempty"`
	BatchNo      string       `gorm:"size:50;index" json:"batch_no,omitempty"`
	AuditType    AuditType    `gorm:"size:30;not null" json:"audit_type"`
	Operator     string       `gorm:"size:50;not null" json:"operator"`
	OperatorName string       `gorm:"size:50" json:"operator_name"`
	Action       string       `gorm:"size:100;not null" json:"action"`
	Detail       string       `gorm:"type:text" json:"detail,omitempty"`
	IPAddress    string       `gorm:"size:50" json:"ip_address,omitempty"`
	Success      bool         `gorm:"default:true" json:"success"`
	FailReason   string       `gorm:"type:text" json:"fail_reason,omitempty"`

	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}
