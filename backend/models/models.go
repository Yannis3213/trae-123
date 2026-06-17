package models

import (
	"time"
)

const (
	RoleRegistrar    = "registrar"
	RoleAuditor      = "auditor"
	RoleReviewer     = "reviewer"

	StatusPendingSign   = "pending_sign"
	StatusExceptionBack = "exception_back"
	StatusSigned        = "signed"

	PhaseComplaint = "complaint"
	PhaseRemedy    = "remedy"
	PhaseReview    = "review"

	ExceptionTypeMissingMaterial = "missing_material"
	ExceptionTypeTimeout         = "timeout"
	ExceptionTypeReturned        = "returned"
	ExceptionTypeStatusConflict  = "status_conflict"
	ExceptionTypeDuplicate       = "duplicate"
	ExceptionTypeDataDiff        = "data_diff"
)

type User struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	Username  string    `gorm:"uniqueIndex;size:50;not null" json:"username"`
	Password  string    `gorm:"size:255;not null" json:"-"`
	Name      string    `gorm:"size:50;not null" json:"name"`
	Role      string    `gorm:"size:20;not null;index" json:"role"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

type Complaint struct {
	ID                 uint      `gorm:"primaryKey" json:"id"`
	ComplaintNo        string    `gorm:"uniqueIndex;size:50;not null" json:"complaint_no"`
	BatchNo            string    `gorm:"size:50;index" json:"batch_no"`
	Source             string    `gorm:"size:50;not null" json:"source"`
	GuestName          string    `gorm:"size:100" json:"guest_name"`
	RoomNo             string    `gorm:"size:20" json:"room_no"`
	HotelName          string    `gorm:"size:100" json:"hotel_name"`
	ComplaintContent   string    `gorm:"type:text" json:"complaint_content"`
	ComplaintTime      time.Time `json:"complaint_time"`
	CurrentPhase       string    `gorm:"size:20;default:complaint" json:"current_phase"`
	Status             string    `gorm:"size:30;default:pending_sign;index" json:"status"`
	HasException       bool      `gorm:"default:false;index" json:"has_exception"`
	ExceptionType      string    `gorm:"size:30" json:"exception_type"`
	ExceptionReason    string    `gorm:"type:text" json:"exception_reason"`
	IsOverdue          bool      `gorm:"default:false;index" json:"is_overdue"`
	RemedyDeadline     time.Time `json:"remedy_deadline"`
	RemedyContent      string    `gorm:"type:text" json:"remedy_content"`
	RemedyCompletedAt  *time.Time `json:"remedy_completed_at"`
	ManagerReview      string    `gorm:"type:text" json:"manager_review"`
	ReviewCompletedAt  *time.Time `json:"review_completed_at"`
	ArchiveCompletedAt *time.Time `json:"archive_completed_at"`
	RegistrarID        *uint     `json:"registrar_id"`
	AuditorID          *uint     `json:"auditor_id"`
	ReviewerID         *uint     `json:"reviewer_id"`
	Registrar          *User     `gorm:"foreignKey:RegistrarID" json:"registrar,omitempty"`
	Auditor            *User     `gorm:"foreignKey:AuditorID" json:"auditor,omitempty"`
	Reviewer           *User     `gorm:"foreignKey:ReviewerID" json:"reviewer,omitempty"`
	CurrentRole        string    `gorm:"-" json:"current_role"`
	RequiredActions    []string  `gorm:"-" json:"required_actions"`
	CreatedAt          time.Time `json:"created_at"`
	UpdatedAt          time.Time `json:"updated_at"`
}

type Attachment struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	ComplaintID uint      `gorm:"index;not null" json:"complaint_id"`
	FileName    string    `gorm:"size:255;not null" json:"file_name"`
	FileType    string    `gorm:"size:50" json:"file_type"`
	Phase       string    `gorm:"size:20;not null" json:"phase"`
	UploadedBy  uint      `json:"uploaded_by"`
	FileSize    int64     `json:"file_size"`
	CreatedAt   time.Time `json:"created_at"`
}

type ComplaintLedger struct {
	ID              uint      `gorm:"primaryKey" json:"id"`
	ComplaintID     uint      `gorm:"index;not null" json:"complaint_id"`
	ComplaintNo     string    `gorm:"size:50;index" json:"complaint_no"`
	BatchNo         string    `gorm:"size:50;index" json:"batch_no"`
	Source          string    `gorm:"size:50" json:"source"`
	ActionType      string    `gorm:"size:30;not null" json:"action_type"`
	FromStatus      string    `gorm:"size:30" json:"from_status"`
	ToStatus        string    `gorm:"size:30" json:"to_status"`
	FromPhase       string    `gorm:"size:20" json:"from_phase"`
	ToPhase         string    `gorm:"size:20" json:"to_phase"`
	OperatorID      uint      `json:"operator_id"`
	OperatorName    string    `gorm:"size:50" json:"operator_name"`
	OperatorRole    string    `gorm:"size:20" json:"operator_role"`
	Remark          string    `gorm:"type:text" json:"remark"`
	ExceptionType   string    `gorm:"size:30" json:"exception_type"`
	ExceptionReason string    `gorm:"type:text" json:"exception_reason"`
	OriginalData    string    `gorm:"type:text" json:"original_data"`
	DiffData        string    `gorm:"type:text" json:"diff_data"`
	DuplicateOf     string    `gorm:"size:50" json:"duplicate_of"`
	CreatedAt       time.Time `json:"created_at"`
}

type ImportBatch struct {
	ID            uint      `gorm:"primaryKey" json:"id"`
	BatchNo       string    `gorm:"uniqueIndex;size:50;not null" json:"batch_no"`
	Source        string    `gorm:"size:50" json:"source"`
	FileName      string    `gorm:"size:255" json:"file_name"`
	TotalCount    int       `gorm:"default:0" json:"total_count"`
	SuccessCount  int       `gorm:"default:0" json:"success_count"`
	ExceptionCount int      `gorm:"default:0" json:"exception_count"`
	DuplicateCount int      `gorm:"default:0" json:"duplicate_count"`
	DiffCount     int       `gorm:"default:0" json:"diff_count"`
	ImportedBy    uint      `json:"imported_by"`
	ImportedByName string   `gorm:"size:50" json:"imported_by_name"`
	Status        string    `gorm:"size:20;default:processing" json:"status"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

type ImportRecord struct {
	ID            uint      `gorm:"primaryKey" json:"id"`
	BatchID       uint      `gorm:"index;not null" json:"batch_id"`
	BatchNo       string    `gorm:"size:50;index" json:"batch_no"`
	ComplaintID   uint      `gorm:"index" json:"complaint_id"`
	ComplaintNo   string    `gorm:"size:50;index" json:"complaint_no"`
	RowIndex      int       `json:"row_index"`
	IsSuccess     bool      `gorm:"default:false" json:"is_success"`
	IsException   bool      `gorm:"default:false" json:"is_exception"`
	IsDuplicate   bool      `gorm:"default:false" json:"is_duplicate"`
	IsDiff        bool      `gorm:"default:false" json:"is_diff"`
	DuplicateOf   string    `gorm:"size:50" json:"duplicate_of"`
	ExceptionType string    `gorm:"size:30" json:"exception_type"`
	ExceptionReason string  `gorm:"type:text" json:"exception_reason"`
	OriginalData  string    `gorm:"type:text" json:"original_data"`
	DiffData      string    `gorm:"type:text" json:"diff_data"`
	CreatedAt     time.Time `json:"created_at"`
}
