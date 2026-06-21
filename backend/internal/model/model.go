package model

import "time"

type Role string

const (
	RoleRegistrar    Role = "registrar"
	RoleReviewer     Role = "reviewer"
	RoleArchivist    Role = "archivist"
)

type BorrowRecordStatus string

const (
	StatusPendingRegistration BorrowRecordStatus = "pending_registration"
	StatusRegistered          BorrowRecordStatus = "registered"
	StatusPendingCorrection   BorrowRecordStatus = "pending_correction"
	StatusUnderReview         BorrowRecordStatus = "under_review"
	StatusReviewed            BorrowRecordStatus = "reviewed"
	StatusPendingRecheck      BorrowRecordStatus = "pending_recheck"
	StatusArchived            BorrowRecordStatus = "archived"
	StatusRejected            BorrowRecordStatus = "rejected"
)

type ActionType string

const (
	ActionRegister      ActionType = "register"
	ActionRequestCorrect ActionType = "request_correct"
	ActionCorrect       ActionType = "correct"
	ActionProcess       ActionType = "process"
	ActionRecheck       ActionType = "recheck"
	ActionArchive       ActionType = "archive"
	ActionReject        ActionType = "reject"
)

type User struct {
	ID       string `json:"id"`
	Username string `json:"username"`
	Password string `json:"-"`
	Role     Role   `json:"role"`
	Name     string `json:"name"`
}

type BorrowRecord struct {
	ID                    string              `json:"id"`
	ReaderCardNo          string              `json:"reader_card_no"`
	ReaderName            string              `json:"reader_name"`
	BookISBN              string              `json:"book_isbn"`
	BookTitle             string              `json:"book_title"`
	BorrowDate            string              `json:"borrow_date"`
	DueDate               string              `json:"due_date"`
	ReturnDate            *string             `json:"return_date"`
	OverdueDays           *int                `json:"overdue_days"`
	OverdueFee            *float64            `json:"overdue_fee"`
	OverdueFeePaidProof   string              `json:"overdue_fee_paid_proof"`
	Status                BorrowRecordStatus  `json:"status"`
	RegistrarID           *string             `json:"registrar_id"`
	RegistrarName         *string             `json:"registrar_name"`
	ReviewerID            *string             `json:"reviewer_id"`
	ReviewerName          *string             `json:"reviewer_name"`
	ArchivistID           *string             `json:"archivist_id"`
	ArchivistName         *string             `json:"archivist_name"`
	Remark                string              `json:"remark"`
	InfoIncomplete        bool                `json:"info_incomplete"`
	InfoMissingFields     []string            `json:"info_missing_fields"`
	CreatedAt             time.Time           `json:"created_at"`
	UpdatedAt             time.Time           `json:"updated_at"`
	HistoricalRecordID    *string             `json:"historical_record_id"`
	IsDuplicateBlocked    bool                `json:"is_duplicate_blocked"`
	BlockReason           string              `json:"block_reason"`
	LatestEvidence        string              `json:"latest_evidence"`
	LatestExceptionReason string              `json:"latest_exception_reason"`
}

type BorrowAuditTrail struct {
	ID                    string              `json:"id"`
	BorrowRecordID        string              `json:"borrow_record_id"`
	ActionType            ActionType          `json:"action_type"`
	OperatorID            string              `json:"operator_id"`
	OperatorName          string              `json:"operator_name"`
	OperatorRole          Role                `json:"operator_role"`
	FromStatus            BorrowRecordStatus  `json:"from_status"`
	ToStatus              BorrowRecordStatus  `json:"to_status"`
	Evidence              string              `json:"evidence"`
	ExceptionReason       string              `json:"exception_reason"`
	Remark                string              `json:"remark"`
	Timestamp             time.Time           `json:"timestamp"`
	MissingFieldsSnapshot []string            `json:"missing_fields_snapshot,omitempty"`
}

type BorrowEvidence struct {
	ID              string    `json:"id"`
	BorrowRecordID  string    `json:"borrow_record_id"`
	AuditTrailID    string    `json:"audit_trail_id"`
	FileName        string    `json:"file_name"`
	FileType        string    `json:"file_type"`
	FileData        string    `json:"file_data"`
	UploadedAt      time.Time `json:"uploaded_at"`
}

type BorrowStats struct {
	Total               int64 `json:"total"`
	PendingRegistration int64 `json:"pending_registration"`
	Registered          int64 `json:"registered"`
	PendingCorrection   int64 `json:"pending_correction"`
	UnderReview         int64 `json:"under_review"`
	Reviewed            int64 `json:"reviewed"`
	PendingRecheck      int64 `json:"pending_recheck"`
	Archived            int64 `json:"archived"`
	Rejected            int64 `json:"rejected"`
	InfoIncomplete      int64 `json:"info_incomplete"`
	DuplicateBlocked    int64 `json:"duplicate_blocked"`
}

type ActionRequest struct {
	BorrowRecordID  string   `json:"borrow_record_id"`
	Evidence        string   `json:"evidence"`
	ExceptionReason string   `json:"exception_reason"`
	Remark          string   `json:"remark"`
	EvidenceFiles   []string `json:"evidence_files"`
	MissingFields   []string `json:"missing_fields"`
	UpdateData      map[string]interface{} `json:"update_data"`
}
