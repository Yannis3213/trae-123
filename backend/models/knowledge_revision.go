package models

import (
	"time"

	"gorm.io/gorm"
)

type RevisionStatus string

const (
	StatusPendingDispatch  RevisionStatus = "pending_dispatch"
	StatusFeedbackPending  RevisionStatus = "feedback_pending"
	StatusFeedbackDone     RevisionStatus = "feedback_done"
	StatusRevisionPending  RevisionStatus = "revision_pending"
	StatusRevisionDone     RevisionStatus = "revision_done"
	StatusConfirmPending   RevisionStatus = "confirm_pending"
	StatusClosed           RevisionStatus = "closed"
	StatusReturned         RevisionStatus = "returned"
	StatusOverdue          RevisionStatus = "overdue"
)

type RevisionSource string

const (
	SourceSingle  RevisionSource = "single"
	SourceBatch   RevisionSource = "batch"
)

type KnowledgeRevision struct {
	ID              uint           `gorm:"primaryKey" json:"id"`
	RevisionNo      string         `gorm:"uniqueIndex;size:50;not null" json:"revision_no"`
	Title           string         `gorm:"size:200;not null" json:"title"`
	Category        string         `gorm:"size:50" json:"category"`
	Description     string         `gorm:"type:text" json:"description"`
	Status          RevisionStatus `gorm:"size:30;not null;index" json:"status"`
	Source          RevisionSource `gorm:"size:20;default:single" json:"source"`
	BatchNo         string         `gorm:"size:50;index" json:"batch_no,omitempty"`
	CurrentHandler  string         `gorm:"size:50" json:"current_handler"`
	Version         int            `gorm:"default:1" json:"version"`
	Priority        string         `gorm:"size:20;default:medium" json:"priority"`
	Deadline        *time.Time     `json:"deadline,omitempty"`
	IsOverdue       bool           `gorm:"default:false" json:"is_overdue"`
	FeedbackContent string         `gorm:"type:text" json:"feedback_content,omitempty"`
	FeedbackBy      string         `gorm:"size:50" json:"feedback_by,omitempty"`
	FeedbackAt      *time.Time     `json:"feedback_at,omitempty"`
	FeedbackEvidence string        `gorm:"type:text" json:"feedback_evidence,omitempty"`
	RevisionContent string         `gorm:"type:text" json:"revision_content,omitempty"`
	RevisionBy      string         `gorm:"size:50" json:"revision_by,omitempty"`
	RevisionAt      *time.Time     `json:"revision_at,omitempty"`
	RevisionEvidence string        `gorm:"type:text" json:"revision_evidence,omitempty"`
	ConfirmRemark   string         `gorm:"type:text" json:"confirm_remark,omitempty"`
	ConfirmBy       string         `gorm:"size:50" json:"confirm_by,omitempty"`
	ConfirmAt       *time.Time     `json:"confirm_at,omitempty"`
	LastOpinion     string         `gorm:"type:text" json:"last_opinion,omitempty"`
	LastOperator    string         `gorm:"size:50" json:"last_operator,omitempty"`
	LastOperateAt   *time.Time     `json:"last_operate_at,omitempty"`
	ExceptionReason string         `gorm:"type:text" json:"exception_reason,omitempty"`

	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

func (k *KnowledgeRevision) BeforeCreate(tx *gorm.DB) error {
	if k.Version == 0 {
		k.Version = 1
	}
	return nil
}
