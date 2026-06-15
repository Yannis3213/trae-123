package models

import "time"

type Role string

const (
	RoleReimbursementSpecialist Role = "reimbursement_specialist"
	RoleExpenseAccountant       Role = "expense_accountant"
	RoleFinanceManager          Role = "finance_manager"
)

type InvoiceStatus string

const (
	StatusPendingReview    InvoiceStatus = "pending_review"
	StatusReviewPassed     InvoiceStatus = "review_passed"
	StatusSynced           InvoiceStatus = "synced"
	StatusReturned         InvoiceStatus = "returned"
	StatusMaterialsMissing InvoiceStatus = "materials_missing"
)

type Priority string

const (
	PriorityHigh   Priority = "high"
	PriorityMedium Priority = "medium"
	PriorityLow    Priority = "low"
)

type User struct {
	ID       int    `json:"id"`
	Username string `json:"username"`
	Name     string `json:"name"`
	Role     Role   `json:"role"`
}

type Invoice struct {
	ID               int            `json:"id"`
	InvoiceNo        string         `json:"invoice_no"`
	SupplierName     string         `json:"supplier_name"`
	Amount           float64        `json:"amount"`
	InvoiceDate      string         `json:"invoice_date"`
	Status           InvoiceStatus  `json:"status"`
	Priority         Priority       `json:"priority"`
	CurrentHandler   string         `json:"current_handler"`
	ResponsiblePerson string        `json:"responsible_person"`
	DueDate          string         `json:"due_date"`
	ExceptionTags    []string       `json:"exception_tags"`
	TaxAmount        float64        `json:"tax_amount"`
	TotalAmount      float64        `json:"total_amount"`
	VerificationResult string       `json:"verification_result"`
	EntryConfirmation string        `json:"entry_confirmation"`
	Version          int            `json:"version"`
	CreatedAt        time.Time      `json:"created_at"`
	UpdatedAt        time.Time      `json:"updated_at"`
}

type Attachment struct {
	ID         int       `json:"id"`
	InvoiceID  int       `json:"invoice_id"`
	FileName   string    `json:"file_name"`
	FileType   string    `json:"file_type"`
	FileSize   int64     `json:"file_size"`
	UploadedBy string    `json:"uploaded_by"`
	UploadedAt time.Time `json:"uploaded_at"`
}

type ProcessingRecord struct {
	ID            int       `json:"id"`
	InvoiceID     int       `json:"invoice_id"`
	Action        string    `json:"action"`
	Operator      string    `json:"operator"`
	OperatorRole  string    `json:"operator_role"`
	FromStatus    string    `json:"from_status"`
	ToStatus      string    `json:"to_status"`
	Result        string    `json:"result"`
	ReturnReason  string    `json:"return_reason"`
	AuditRemark   string    `json:"audit_remark"`
	Version       int       `json:"version"`
	CreatedAt     time.Time `json:"created_at"`
}

type AuditRemark struct {
	ID         int       `json:"id"`
	InvoiceID  int       `json:"invoice_id"`
	Remark     string    `json:"remark"`
	Operator   string    `json:"operator"`
	OperatorRole string    `json:"operator_role"`
	CreatedAt  time.Time `json:"created_at"`
}

type ExceptionLog struct {
	ID          int       `json:"id"`
	InvoiceID   int       `json:"invoice_id"`
	ExceptionType string    `json:"exception_type"`
	Description string    `json:"description"`
	Evidence    string    `json:"evidence"`
	ReportedBy  string    `json:"reported_by"`
	CreatedAt   time.Time `json:"created_at"`
	Resolved    bool      `json:"resolved"`
	ResolvedAt  time.Time `json:"resolved_at"`
}

type BatchResult struct {
	InvoiceID      int    `json:"invoice_id"`
	InvoiceNo      string `json:"invoice_no"`
	Success        bool   `json:"success"`
	Message        string `json:"message"`
	NewStatus      string `json:"new_status,omitempty"`
	NewVersion     int    `json:"new_version,omitempty"`
	NewHandler     string `json:"new_handler,omitempty"`
	ExceptionLogID int64  `json:"exception_log_id,omitempty"`
	FailureType    string `json:"failure_type,omitempty"`
	SubmittedVersion int  `json:"submitted_version,omitempty"`
	ServerVersion  int    `json:"server_version,omitempty"`
}

type InvoiceListResponse struct {
	Total    int       `json:"total"`
	Page     int       `json:"page"`
	PageSize int       `json:"page_size"`
	List     []Invoice `json:"list"`
}

type DueWarningGroup struct {
	Normal   []Invoice `json:"normal"`
	Approaching []Invoice `json:"approaching"`
	Overdue  []Invoice `json:"overdue"`
}
