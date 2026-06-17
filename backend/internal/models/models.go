package models

import "time"

type UserRole string

const (
	RoleRegistrar  UserRole = "registrar"
	RoleSupervisor UserRole = "supervisor"
	RoleReviewer   UserRole = "reviewer"
)

type User struct {
	ID       int64    `json:"id"`
	Username string   `json:"username"`
	Name     string   `json:"name"`
	Role     UserRole `json:"role"`
	Dept     string   `json:"dept"`
}

type ApplicationStatus string

const (
	StatusPendingReceive ApplicationStatus = "pending_receive"
	StatusException      ApplicationStatus = "exception"
	StatusReceived       ApplicationStatus = "received"
)

type FlowPhase string

const (
	PhaseDraft      FlowPhase = "draft"
	PhaseCorrection FlowPhase = "correction"
	PhaseSubmitted  FlowPhase = "submitted"
	PhaseReviewed   FlowPhase = "reviewed"
	PhaseArchived   FlowPhase = "archived"
)

type Application struct {
	ID              int64  `json:"id"`
	ApplicationNo   string `json:"application_no"`
	Title           string `json:"title"`
	BorrowerLibrary string `json:"borrower_library"`
	LenderLibrary   string `json:"lender_library"`
	BookTitle       string `json:"book_title"`
	BookAuthor      string `json:"book_author"`
	ISBN            string `json:"isbn"`

	Status     ApplicationStatus `json:"status"`
	FlowPhase  FlowPhase         `json:"flow_phase"`
	IsArchived bool              `json:"is_archived"`

	ExceptionReason string `json:"exception_reason,omitempty"`
	CorrectionNote  string `json:"correction_note,omitempty"`
	ReviewNote      string `json:"review_note,omitempty"`

	CreatedBy      int64  `json:"created_by"`
	CreatedByName  string `json:"created_by_name"`
	SupervisorID   int64  `json:"supervisor_id,omitempty"`
	SupervisorName string `json:"supervisor_name,omitempty"`
	ReviewerID     int64  `json:"reviewer_id,omitempty"`
	ReviewerName   string `json:"reviewer_name,omitempty"`

	ExpectedReturnDate string `json:"expected_return_date"`
	ActualReturnDate   string `json:"actual_return_date,omitempty"`
	IsOverdue          bool   `json:"is_overdue"`
	IsMonthlyBatch     bool   `json:"is_monthly_batch"`

	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
	SubmittedAt *time.Time `json:"submitted_at,omitempty"`
	ApprovedAt  *time.Time `json:"approved_at,omitempty"`
	ReceivedAt  *time.Time `json:"received_at,omitempty"`
	ReviewedAt  *time.Time `json:"reviewed_at,omitempty"`
	ArchivedAt  *time.Time `json:"archived_at,omitempty"`
}

type ProcessRecord struct {
	ID            int64     `json:"id"`
	ApplicationID int64     `json:"application_id"`
	OperatorID    int64     `json:"operator_id"`
	OperatorName  string    `json:"operator_name"`
	Action        string    `json:"action"`
	FromStatus    string    `json:"from_status"`
	ToStatus      string    `json:"to_status"`
	FromPhase     string    `json:"from_phase"`
	ToPhase       string    `json:"to_phase"`
	Remark        string    `json:"remark,omitempty"`
	CreatedAt     time.Time `json:"created_at"`
}

type Attachment struct {
	ID             int64     `json:"id"`
	ApplicationID  int64     `json:"application_id"`
	FileName       string    `json:"file_name"`
	FileType       string    `json:"file_type"`
	FileSize       int64     `json:"file_size"`
	UploadedBy     int64     `json:"uploaded_by"`
	UploadedByName string    `json:"uploaded_by_name"`
	EvidenceType   string    `json:"evidence_type"`
	Description    string    `json:"description"`
	CreatedAt      time.Time `json:"created_at"`
}

type AuditNote struct {
	ID            int64     `json:"id"`
	ApplicationID int64     `json:"application_id"`
	OperatorID    int64     `json:"operator_id"`
	OperatorName  string    `json:"operator_name"`
	NoteType      string    `json:"note_type"`
	Content       string    `json:"content"`
	CreatedAt     time.Time `json:"created_at"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}

type CreateApplicationRequest struct {
	Title              string `json:"title"`
	BorrowerLibrary    string `json:"borrower_library"`
	LenderLibrary      string `json:"lender_library"`
	BookTitle          string `json:"book_title"`
	BookAuthor         string `json:"book_author"`
	ISBN               string `json:"isbn"`
	ExpectedReturnDate string `json:"expected_return_date"`
}

type UpdateApplicationRequest struct {
	Title              string `json:"title"`
	BorrowerLibrary    string `json:"borrower_library"`
	LenderLibrary      string `json:"lender_library"`
	BookTitle          string `json:"book_title"`
	BookAuthor         string `json:"book_author"`
	ISBN               string `json:"isbn"`
	ExpectedReturnDate string `json:"expected_return_date"`
	ExceptionReason    string `json:"exception_reason"`
}

type ActionRequest struct {
	Remark string `json:"remark"`
	Reason string `json:"reason"`
}

type UpdateExceptionRequest struct {
	ExceptionReason string `json:"exception_reason"`
}

type BatchProcessRequest struct {
	IDs          []int64 `json:"ids"`
	Action       string  `json:"action"`
	Remark       string  `json:"remark"`
	AllowOverdue bool    `json:"allow_overdue"`
}

type BatchProcessResult struct {
	Success []int64          `json:"success"`
	Failed  []int64          `json:"failed"`
	Reasons map[int64]string `json:"reasons"`
}
