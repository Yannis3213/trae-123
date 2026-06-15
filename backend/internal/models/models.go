package models

import "time"

type UserRole string

const (
	RoleClerk      UserRole = "clerk"
	RoleSupervisor UserRole = "supervisor"
	RoleReviewer   UserRole = "reviewer"
)

type User struct {
	ID        int64     `json:"id"`
	Username  string    `json:"username"`
	Password  string    `json:"-"`
	Name      string    `json:"name"`
	Role      UserRole  `json:"role"`
	CreatedAt time.Time `json:"created_at"`
}

type DocStatus string

const (
	StatusPending   DocStatus = "pending"
	StatusAccepted  DocStatus = "accepted"
	StatusVerified  DocStatus = "verified"
)

func (s DocStatus) Chinese() string {
	switch s {
	case StatusPending:
		return "待接单"
	case StatusAccepted:
		return "已接单"
	case StatusVerified:
		return "验收通过"
	default:
		return string(s)
	}
}

type OfficialDocument struct {
	ID              int64     `json:"id"`
	DocNo           string    `json:"doc_no"`
	Title           string    `json:"title"`
	DocType         string    `json:"doc_type"`
	Applicant       string    `json:"applicant"`
	PatentNo        string    `json:"patent_no"`
	Status          DocStatus `json:"status"`
	Priority        string    `json:"priority"`
	DueDate         time.Time `json:"due_date"`
	ImportBatchID   int64     `json:"import_batch_id"`
	ImportSource    string    `json:"import_source"`
	RegisteredBy    int64     `json:"registered_by"`
	RegisteredAt    time.Time `json:"registered_at"`
	AcceptedBy      int64     `json:"accepted_by"`
	AcceptedAt      time.Time `json:"accepted_at"`
	VerifiedBy      int64     `json:"verified_by"`
	VerifiedAt      time.Time `json:"verified_at"`
	ExceptionReason string    `json:"exception_reason"`
	IsOverdue       bool      `json:"is_overdue"`
	CorrectionCount int       `json:"correction_count"`
	Remark          string    `json:"remark"`
	CreatedAt       time.Time `json:"created_at"`
	UpdatedAt       time.Time `json:"updated_at"`
}

type DocEvidence struct {
	ID         int64     `json:"id"`
	DocID      int64     `json:"doc_id"`
	FileName   string    `json:"file_name"`
	FileType   string    `json:"file_type"`
	FileSize   int64     `json:"file_size"`
	UploadedBy int64     `json:"uploaded_by"`
	UploadedAt time.Time `json:"uploaded_at"`
}

type ImportBatch struct {
	ID           int64     `json:"id"`
	BatchNo      string    `json:"batch_no"`
	FileName     string    `json:"file_name"`
	TotalCount   int       `json:"total_count"`
	SuccessCount int       `json:"success_count"`
	FailCount    int       `json:"fail_count"`
	ImportedBy   int64     `json:"imported_by"`
	ImportedAt   time.Time `json:"imported_at"`
	Status       string    `json:"status"`
}

type ImportRecord struct {
	ID          int64  `json:"id"`
	BatchID     int64  `json:"batch_id"`
	RowNumber   int    `json:"row_number"`
	DocNo       string `json:"doc_no"`
	Title       string `json:"title"`
	Status      string `json:"status"`
	FailReason  string `json:"fail_reason"`
	IsDuplicate bool   `json:"is_duplicate"`
	DocID       int64  `json:"doc_id"`
}

type AuditLog struct {
	ID        int64     `json:"id"`
	DocID     int64     `json:"doc_id"`
	Action    string    `json:"action"`
	OldStatus string    `json:"old_status"`
	NewStatus string    `json:"new_status"`
	UserID    int64     `json:"user_id"`
	UserName  string    `json:"user_name"`
	UserRole  string    `json:"user_role"`
	Remark    string    `json:"remark"`
	CreatedAt time.Time `json:"created_at"`
}

type FieldDiff struct {
	ID         int64     `json:"id"`
	DocID      int64     `json:"doc_id"`
	Field      string    `json:"field"`
	FieldCN    string    `json:"field_cn"`
	OldValue   string    `json:"old_value"`
	NewValue   string    `json:"new_value"`
	Source     string    `json:"source"`
	DetectedAt time.Time `json:"detected_at"`
}

type ActionReceipt struct {
	ID          int64     `json:"id"`
	ReceiptNo   string    `json:"receipt_no"`
	DocID       int64     `json:"doc_id"`
	Action      string    `json:"action"`
	OldStatus   string    `json:"old_status"`
	NewStatus   string    `json:"new_status"`
	HandlerID   int64     `json:"handler_id"`
	HandlerName string    `json:"handler_name"`
	HandlerRole string    `json:"handler_role"`
	Summary     string    `json:"summary"`
	AuditLogID  int64     `json:"audit_log_id"`
	CreatedAt   time.Time `json:"created_at"`
}

type ActionResponse struct {
	Status     string              `json:"status"`
	Message    string              `json:"message"`
	OldStatus  string              `json:"old_status"`
	NewStatus  string              `json:"new_status"`
	Receipt    *ActionReceipt      `json:"receipt"`
	Document   *OfficialDocument   `json:"document"`
	Evidences  []*DocEvidence      `json:"evidences"`
	AuditLogs  []*AuditLog         `json:"audit_logs"`
	FieldDiffs []*FieldDiff        `json:"field_diffs"`
	Stats      *DocStats           `json:"stats"`
}

type CorrectionRequest struct {
	DocID  int64  `json:"doc_id"`
	Reason string `json:"reason"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  *User  `json:"user"`
}

type DocListResponse struct {
	List  []*OfficialDocument `json:"list"`
	Total int64               `json:"total"`
	Stats *DocStats           `json:"stats"`
}

type DocStats struct {
	PendingCount  int64 `json:"pending_count"`
	AcceptedCount int64 `json:"accepted_count"`
	VerifiedCount int64 `json:"verified_count"`
	OverdueCount  int64 `json:"overdue_count"`
}
