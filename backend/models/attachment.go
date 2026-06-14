package models

import (
	"time"

	"gorm.io/gorm"
)

type AttachmentType string

const (
	AttachFeedback AttachmentType = "feedback"
	AttachRevision AttachmentType = "revision"
	AttachConfirm  AttachmentType = "confirm"
	AttachGeneral  AttachmentType = "general"
)

type Attachment struct {
	ID           uint           `gorm:"primaryKey" json:"id"`
	RevisionID   uint           `gorm:"index;not null" json:"revision_id"`
	FileName     string         `gorm:"size:255;not null" json:"file_name"`
	FileSize     int64          `json:"file_size"`
	FileType     string         `gorm:"size:50" json:"file_type"`
	FileURL      string         `gorm:"size:500" json:"file_url"`
	AttachType   AttachmentType `gorm:"size:20" json:"attach_type"`
	UploadedBy   string         `gorm:"size:50" json:"uploaded_by"`
	UploadedAt   time.Time      `json:"uploaded_at"`
	ProcessingRecordID *uint    `gorm:"index" json:"processing_record_id,omitempty"`

	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}
