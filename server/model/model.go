package model

import "time"

type User struct {
	ID        int       `json:"id"`
	Username  string    `json:"username"`
	Password  string    `json:"-"`
	Role      string    `json:"role"`
	Name      string    `json:"name"`
	CreatedAt time.Time `json:"created_at"`
}

type EnterpriseServiceOrder struct {
	ID             int       `json:"id"`
	OrderNo        string    `json:"order_no"`
	EnterpriseName string    `json:"enterprise_name"`
	ServiceType    string    `json:"service_type"`
	Description    string    `json:"description"`
	Status         string    `json:"status"`
	Priority       string    `json:"priority"`
	AssigneeID     *int      `json:"assignee_id"`
	AssigneeName   string    `json:"assignee_name,omitempty"`
	EvidenceFiles  string    `json:"evidence_files"`
	ExceptionReason string   `json:"exception_reason"`
	Version        int       `json:"version"`
	CreatedBy      int       `json:"created_by"`
	CreatorName    string    `json:"creator_name,omitempty"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

type OrderAuditTrail struct {
	ID           int       `json:"id"`
	OrderID      int       `json:"order_id"`
	Action       string    `json:"action"`
	FromStatus   string    `json:"from_status"`
	ToStatus     string    `json:"to_status"`
	OperatorID   int       `json:"operator_id"`
	OperatorName string    `json:"operator_name"`
	Reason       string    `json:"reason"`
	CreatedAt    time.Time `json:"created_at"`
}

type BatchImport struct {
	ID           int       `json:"id"`
	BatchNo      string    `json:"batch_no"`
	Source       string    `json:"source"`
	TotalCount   int       `json:"total_count"`
	SuccessCount int       `json:"success_count"`
	FailCount    int       `json:"fail_count"`
	Status       string    `json:"status"`
	ImportedBy   int       `json:"imported_by"`
	ImporterName string    `json:"importer_name,omitempty"`
	CreatedAt    time.Time `json:"created_at"`
}

type BatchImportDetail struct {
	ID                int       `json:"id"`
	BatchID           int       `json:"batch_id"`
	RowIndex          int       `json:"row_index"`
	EnterpriseName    string    `json:"enterprise_name"`
	ServiceType       string    `json:"service_type"`
	Result            string    `json:"result"`
	FailReason        string    `json:"fail_reason"`
	OrderID           *int      `json:"order_id"`
	CreatedAt         time.Time `json:"created_at"`
	Source            string    `json:"source,omitempty"`
	DiffDescription   string    `json:"diff_description,omitempty"`
	DuplicateOrderID  *int      `json:"duplicate_order_id,omitempty"`
	DuplicateOrderNo  string    `json:"duplicate_order_no,omitempty"`
}

type OfflineLedger struct {
	ID                int       `json:"id"`
	OrderID           int       `json:"order_id"`
	BatchNo           string    `json:"batch_no"`
	Source            string    `json:"source"`
	OriginalContent   string    `json:"original_content"`
	DiffDescription   string    `json:"diff_description"`
	IsDuplicate       bool      `json:"is_duplicate"`
	DuplicateOrderID  *int      `json:"duplicate_order_id"`
	CreatedAt         time.Time `json:"created_at"`
}

type OrderListQuery struct {
	Status    string `query:"status"`
	Role      string `query:"role"`
	UserID    int    `query:"user_id"`
	Keyword   string `query:"keyword"`
	Page      int    `query:"page"`
	PageSize  int    `query:"page_size"`
}

type BatchImportRequest struct {
	Source   string              `json:"source"`
	Records  []BatchImportRecord `json:"records"`
}

type BatchImportRecord struct {
	EnterpriseName string `json:"enterprise_name"`
	ServiceType    string `json:"service_type"`
	Description    string `json:"description"`
	Priority       string `json:"priority"`
}

type StatusTransitionRequest struct {
	TargetStatus  string  `json:"target_status"`
	Reason        string  `json:"reason"`
	Version       int     `json:"version"`
	EvidenceFiles *string `json:"evidence_files"`
}
