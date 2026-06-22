package model

import "time"

type User struct {
	ID           int64     `json:"id"`
	Username     string    `json:"username"`
	PasswordHash string    `json:"-"`
	Role         string    `json:"role"`
	DisplayName  string    `json:"display_name"`
	CreatedAt    time.Time `json:"created_at"`
}

type PurchaseOrder struct {
	ID              int64     `json:"id"`
	OrderNo         string    `json:"order_no"`
	SupplierName    string    `json:"supplier_name"`
	Amount          float64   `json:"amount"`
	Status          string    `json:"status"`
	CreatedBy       int64     `json:"created_by"`
	CreatedByName   string    `json:"created_by_name"`
	StatusLabel     string    `json:"status_label"`
	IsDemo          bool      `json:"is_demo"`
	FailureType     string    `json:"failure_type,omitempty"`
	FailureSummary  string    `json:"failure_summary,omitempty"`
	CreatedAt       time.Time `json:"created_at"`
	UpdatedAt       time.Time `json:"updated_at"`
}

type OrderItem struct {
	ID         int64   `json:"id"`
	OrderID    int64   `json:"order_id"`
	RecordID   int64   `json:"record_id"`
	ProductName string `json:"product_name"`
	Quantity   float64 `json:"quantity"`
	Unit       string  `json:"unit"`
	UnitPrice  float64 `json:"unit_price"`
}

type OrderRecord struct {
	ID              int64       `json:"id"`
	OrderID         int64       `json:"order_id"`
	RecordType      string      `json:"record_type"`
	Source          string      `json:"source"`
	SubmittedBy     int64       `json:"submitted_by"`
	SubmittedByName string      `json:"submitted_by_name"`
	SubmittedAt     time.Time   `json:"submitted_at"`
	Content         string      `json:"content"`
	Items           []OrderItem `json:"items"`
}

type OrderTrace struct {
	ID           int64     `json:"id"`
	OrderID      int64     `json:"order_id"`
	Action       string    `json:"action"`
	OperatorID   int64     `json:"operator_id"`
	OperatorName string    `json:"operator_name"`
	OperatorRole string    `json:"operator_role"`
	OperatedAt   time.Time `json:"operated_at"`
	Detail       string    `json:"detail"`
}

type FailureRecord struct {
	ID           int64     `json:"id"`
	OrderID      int64     `json:"order_id"`
	TraceID      int64     `json:"trace_id"`
	FailureType  string    `json:"failure_type"`
	Description  string    `json:"description"`
	OccurredAt   time.Time `json:"occurred_at"`
	Resolved     bool      `json:"resolved"`
}

type EvidenceSummary struct {
	ID             int64     `json:"id"`
	OrderID        int64     `json:"order_id"`
	EvidenceType   string    `json:"evidence_type"`
	Summary        string    `json:"summary"`
	CreatedBy      int64     `json:"created_by"`
	CreatedByName  string    `json:"created_by_name"`
	AttachmentIDs  []int64   `json:"attachment_ids"`
	CreatedAt      time.Time `json:"created_at"`
}

type Attachment struct {
	ID         int64     `json:"id"`
	OrderID    int64     `json:"order_id"`
	EvidenceID int64     `json:"evidence_id"`
	FileName   string    `json:"file_name"`
	FilePath   string    `json:"file_path"`
	FileType   string    `json:"file_type"`
	UploadedBy int64     `json:"uploaded_by"`
	UploadedAt time.Time `json:"uploaded_at"`
}

type LoginRequest struct {
	Username string `json:"username" binding:"required"`
	Password string `json:"password" binding:"required"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}

type CreateOrderRequest struct {
	SupplierName string           `json:"supplier_name" binding:"required"`
	Items        []CreateOrderItem `json:"items" binding:"required,min=1"`
}

type CreateOrderItem struct {
	ProductName string  `json:"product_name" binding:"required"`
	Quantity    float64 `json:"quantity" binding:"required,gt=0"`
	Unit        string  `json:"unit" binding:"required"`
	UnitPrice   float64 `json:"unit_price" binding:"required,gt=0"`
}

type ActionRequest struct {
	Action      string `json:"action" binding:"required"`
	Detail      string `json:"detail"`
	FailureType string `json:"failure_type"`
	Description string `json:"description"`
	Items       []CreateOrderItem `json:"items"`
}

type BatchActionRequest struct {
	OrderIDs []int64 `json:"order_ids" binding:"required,min=1"`
	Action   string  `json:"action" binding:"required"`
	Detail   string  `json:"detail"`
}

type OrderListQuery struct {
	Status       string `form:"status"`
	Supplier     string `form:"supplier"`
	DateFrom     string `form:"date_from"`
	DateTo       string `form:"date_to"`
	CreatedBy    int64  `form:"created_by"`
	SupplierName string `form:"supplier_name"`
	StartDate    string `form:"start_date"`
	EndDate      string `form:"end_date"`
	FailureType  string `form:"failure_type"`
	Page         int    `form:"page,default=1"`
	PageSize     int    `form:"page_size,default=10"`
}

type OrderListResponse struct {
	Total int64           `json:"total"`
	Page  int             `json:"page"`
	Size  int             `json:"size"`
	Items []PurchaseOrder `json:"items"`
}

type OrderDetailResponse struct {
	Order       PurchaseOrder     `json:"order"`
	Records     []OrderRecord     `json:"records"`
	Traces      []OrderTrace      `json:"traces"`
	Failures    []FailureRecord   `json:"failures"`
	Evidences   []EvidenceSummary `json:"evidences"`
	Attachments []Attachment      `json:"attachments"`
}

type StatisticsResponse struct {
	Total         int64            `json:"total"`
	PendingVerify int64            `json:"pending_verify"`
	VerifyFailed  int64            `json:"verify_failed"`
	VerifyPassed  int64            `json:"verify_passed"`
	Reviewed      int64            `json:"reviewed"`
	Archived      int64            `json:"archived"`
	FailureRate   float64          `json:"failure_rate"`
	StatusCounts  map[string]int64 `json:"status_counts"`
	TotalAmount   float64          `json:"total_amount"`
}

type DemoExampleResponse struct {
	ID           int64   `json:"id"`
	OrderNo      string  `json:"order_no"`
	FailureType  string  `json:"failure_type"`
	Description  string  `json:"description"`
	Status       string  `json:"status"`
	SupplierName string  `json:"supplier_name"`
	Amount       float64 `json:"amount"`
	IsDemo       bool    `json:"is_demo"`
}

type ApiResponse struct {
	Code    int         `json:"code"`
	Message string      `json:"message"`
	Data    interface{} `json:"data,omitempty"`
}
