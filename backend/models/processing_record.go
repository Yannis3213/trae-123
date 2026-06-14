package models

import (
	"time"

	"gorm.io/gorm"
)

type ProcessingAction string

const (
	ActionCreate       ProcessingAction = "create"
	ActionDispatch     ProcessingAction = "dispatch"
	ActionFeedbackSubmit ProcessingAction = "feedback_submit"
	ActionFeedbackSupplement ProcessingAction = "feedback_supplement"
	ActionRevisionSubmit ProcessingAction = "revision_submit"
	ActionRevisionSupplement ProcessingAction = "revision_supplement"
	ActionConfirm      ProcessingAction = "confirm"
	ActionReturn       ProcessingAction = "return"
	ActionClose        ProcessingAction = "close"
	ActionReopen       ProcessingAction = "reopen"
	ActionBatchImport  ProcessingAction = "batch_import"
	ActionBatchUpdate  ProcessingAction = "batch_update"
	ActionUpdateSupplement ProcessingAction = "update_supplement"
)

type ProcessingRecord struct {
	ID          uint             `gorm:"primaryKey" json:"id"`
	RevisionID  uint             `gorm:"index;not null" json:"revision_id"`
	Action      ProcessingAction `gorm:"size:30;not null" json:"action"`
	FromStatus  RevisionStatus   `gorm:"size:30" json:"from_status,omitempty"`
	ToStatus    RevisionStatus   `gorm:"size:30" json:"to_status,omitempty"`
	Operator    string           `gorm:"size:50;not null" json:"operator"`
	OperatorName string          `gorm:"size:50" json:"operator_name"`
	Opinion     string           `gorm:"type:text" json:"opinion,omitempty"`
	Evidence    string           `gorm:"type:text" json:"evidence,omitempty"`
	Version     int              `json:"version"`
	IPAddress   string           `gorm:"size:50" json:"ip_address,omitempty"`
	Remark      string           `gorm:"type:text" json:"remark,omitempty"`

	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}
