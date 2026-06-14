package models

import "time"

type Role string

const (
	RoleRegistrar Role = "registrar"
	RoleAuditor   Role = "auditor"
	RoleReviewer  Role = "reviewer"
	RoleAdmin     Role = "admin"
)

type OrderStatus string

const (
	StatusPendingAccept OrderStatus = "pending_accept"
	StatusAccepted      OrderStatus = "accepted"
	StatusProcessing    OrderStatus = "processing"
	StatusPendingReview OrderStatus = "pending_review"
	StatusReviewPassed  OrderStatus = "review_passed"
	StatusArchived      OrderStatus = "archived"
	StatusReturned      OrderStatus = "returned"
	StatusRejected      OrderStatus = "rejected"
	StatusOverdue       OrderStatus = "overdue"
)

type User struct {
	ID       string `json:"id"`
	Username string `json:"username"`
	Password string `json:"-"`
	Name     string `json:"name"`
	Role     Role   `json:"role"`
	Token    string `json:"token"`
}

type AfterSalesOrder struct {
	ID              string      `json:"id"`
	OrderNo         string      `json:"order_no"`
	LiveStreamID    string      `json:"live_stream_id"`
	ProductID       string      `json:"product_id"`
	ProductName     string      `json:"product_name"`
	BuyerID         string      `json:"buyer_id"`
	BuyerName       string      `json:"buyer_name"`
	RefundAmount    float64     `json:"refund_amount"`
	Reason          string      `json:"reason"`
	Status          OrderStatus `json:"status"`
	CurrentHandler  Role        `json:"current_handler"`
	Version         int         `json:"version"`
	IsOverdue       bool        `json:"is_overdue"`
	DeadlineAt      time.Time   `json:"deadline_at"`
	CreatedBy       string      `json:"created_by"`
	CreatedAt       time.Time   `json:"created_at"`
	UpdatedAt       time.Time   `json:"updated_at"`
	ImportBatchID   *string     `json:"import_batch_id,omitempty"`
}

type Attachment struct {
	ID         string    `json:"id"`
	OrderID    string    `json:"order_id"`
	FileName   string    `json:"file_name"`
	FileType   string    `json:"file_type"`
	FileURL    string    `json:"file_url"`
	UploadedBy string    `json:"uploaded_by"`
	UploadedAt time.Time `json:"uploaded_at"`
}

type ProcessRecord struct {
	ID                string      `json:"id"`
	OrderID           string      `json:"order_id"`
	Action            string      `json:"action"`
	FromStatus        OrderStatus `json:"from_status"`
	ToStatus          OrderStatus `json:"to_status"`
	OperatorID        string      `json:"operator_id"`
	OperatorName      string      `json:"operator_name"`
	OperatorRole      Role        `json:"operator_role"`
	EvidenceRequired  []string    `json:"evidence_required"`
	EvidenceProvided  []string    `json:"evidence_provided"`
	Remark            string      `json:"remark"`
	Version           int         `json:"version"`
	CreatedAt         time.Time   `json:"created_at"`
}

type AuditNoteType string

const (
	AuditNoteException  AuditNoteType = "exception"
	AuditNoteComment    AuditNoteType = "comment"
	AuditNoteCorrection AuditNoteType = "correction"
)

type AuditNote struct {
	ID           string        `json:"id"`
	OrderID      string        `json:"order_id"`
	NoteType     AuditNoteType `json:"note_type"`
	Content      string        `json:"content"`
	OperatorID   string        `json:"operator_id"`
	OperatorName string        `json:"operator_name"`
	OperatorRole string        `json:"operator_role"`
	CreatedAt    time.Time     `json:"created_at"`
}

type ExceptionReasonCode string

const (
	ExMissingEvidence ExceptionReasonCode = "missing_evidence"
	ExStatusConflict  ExceptionReasonCode = "status_conflict"
	ExOverdue         ExceptionReasonCode = "overdue"
	ExUnauthorized    ExceptionReasonCode = "unauthorized"
	ExDuplicate       ExceptionReasonCode = "duplicate"
	ExDataConflict    ExceptionReasonCode = "data_conflict"
)

type ExceptionReason struct {
	ID          string              `json:"id"`
	OrderID     string              `json:"order_id"`
	ReasonCode  ExceptionReasonCode `json:"reason_code"`
	Description string              `json:"description"`
	Detail      string              `json:"detail"`
	Resolved    bool                `json:"resolved"`
	CreatedAt   time.Time           `json:"created_at"`
	ResolvedAt  *time.Time          `json:"resolved_at,omitempty"`
}

type ImportBatch struct {
	ID              string    `json:"id"`
	BatchNo         string    `json:"batch_no"`
	Source          string    `json:"source"`
	FileName        string    `json:"file_name"`
	TotalCount      int       `json:"total_count"`
	SuccessCount    int       `json:"success_count"`
	FailedCount     int       `json:"failed_count"`
	ImportedBy      string    `json:"imported_by"`
	ImportedAt      time.Time `json:"imported_at"`
	RetrySourceID   string    `json:"retry_source_id,omitempty"`
	Remark          string    `json:"remark"`
}

type ImportResult struct {
	OrderNo          string  `json:"order_no"`
	RowNum           int     `json:"row_num"`
	Success          bool    `json:"success"`
	ErrorCode        *string `json:"error_code,omitempty"`
	Message          *string `json:"message,omitempty"`
	RetryBatchID     string  `json:"retry_batch_id,omitempty"`
	OriginalResultID string  `json:"original_result_id,omitempty"`
	OriginalError    string  `json:"original_error,omitempty"`
}

type BatchProcessResult struct {
	OrderID          string  `json:"order_id"`
	OrderNo          string  `json:"order_no"`
	Success          bool    `json:"success"`
	ErrorCode        *string `json:"error_code,omitempty"`
	Message          *string `json:"message,omitempty"`
	OriginalError    string  `json:"original_error,omitempty"`
}

type ApiResponse struct {
	Code    int         `json:"code"`
	Message string      `json:"message"`
	Data    interface{} `json:"data"`
}

func SuccessResponse(data interface{}) ApiResponse {
	return ApiResponse{Code: 0, Message: "success", Data: data}
}

func ErrorResponse(code int, message string) ApiResponse {
	return ApiResponse{Code: code, Message: message, Data: nil}
}
