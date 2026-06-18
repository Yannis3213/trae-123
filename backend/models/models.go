package models

import (
	"database/sql"
	"time"
)

const (
	RoleRegistrar   = "registrar"
	RoleSupervisor  = "supervisor"
	RoleReviewer    = "reviewer"
)

const (
	StatusRegistered    = "registered"
	StatusPendingCheck  = "pending_check"
	StatusChecking      = "checking"
	StatusChecked       = "checked"
	StatusPendingReview = "pending_review"
	StatusArchived      = "archived"
	StatusReturned      = "returned"
	StatusShortage      = "shortage"
	StatusOverdue       = "overdue"
	StatusConflict      = "conflict"
)

const (
	DataTypeSmooth   = "smooth"
	DataTypeShortage = "shortage"
	DataTypeOverdue  = "overdue"
	DataTypeReturned = "returned"
	DataTypeConflict = "conflict"
)

const (
	GroupNormal    = "normal"
	GroupExpiring  = "expiring"
	GroupOverdue   = "overdue"
)

const (
	ActionCreate           = "create"
	ActionUpdate           = "update"
	ActionSubmit           = "submit"
	ActionStartCheck       = "start_check"
	ActionPassCheck        = "pass_check"
	ActionReturnCorrection = "return_correction"
	ActionMarkShortage     = "mark_shortage"
	ActionMarkOverdue      = "mark_overdue"
	ActionSubmitReview     = "submit_review"
	ActionPassReview       = "pass_review"
	ActionMarkConflict     = "mark_conflict"
	ActionHandleCorrection = "handle_correction"
	ActionResolveException = "resolve_exception"
	ActionUploadEvidence   = "upload_evidence"
)

type Models struct {
	DB *sql.DB
}

func NewModels(db *sql.DB) Models {
	return Models{
		DB: db,
	}
}

type User struct {
	ID       int64  `json:"id"`
	Username string `json:"username"`
	Password string `json:"password,omitempty"`
	Role     string `json:"role"`
	Name     string `json:"name"`
}

type OutsourcingOrder struct {
	ID             int64     `json:"id"`
	OrderNo        string    `json:"order_no"`
	StyleName      string    `json:"style_name"`
	Quantity       int       `json:"quantity"`
	UnitPrice      float64   `json:"unit_price"`
	TotalAmount    float64   `json:"total_amount"`
	Supplier       string    `json:"supplier"`
	DeliveryDate   time.Time `json:"delivery_date"`
	Status         string    `json:"status"`
	DataType       string    `json:"data_type"`
	RegistrarID    int64     `json:"registrar_id"`
	RegistrarName  string    `json:"registrar_name"`
	SupervisorID   *int64    `json:"supervisor_id,omitempty"`
	SupervisorName string    `json:"supervisor_name,omitempty"`
	ReviewerID     *int64    `json:"reviewer_id,omitempty"`
	ReviewerName   string    `json:"reviewer_name,omitempty"`
	RegisteredAt   time.Time `json:"registered_at"`
	CheckedAt      *time.Time `json:"checked_at,omitempty"`
	ReviewedAt     *time.Time `json:"reviewed_at,omitempty"`
	Deadline       time.Time `json:"deadline"`
	CurrentGroup   string    `json:"current_group"`
	Remark         string    `json:"remark"`
}

type OrderEvidence struct {
	ID          int64     `json:"id"`
	OrderID     int64     `json:"order_id"`
	UploaderID  int64     `json:"uploader_id"`
	UploaderName string   `json:"uploader_name"`
	Type        string    `json:"type"`
	FileName    string    `json:"file_name"`
	FileUrl     string    `json:"file_url"`
	Description string    `json:"description"`
	UploadedAt  time.Time `json:"uploaded_at"`
}

type OrderException struct {
	ID            int64     `json:"id"`
	OrderID       int64     `json:"order_id"`
	HandlerID     int64     `json:"handler_id"`
	HandlerName   string    `json:"handler_name"`
	ExceptionType string    `json:"exception_type"`
	Description   string    `json:"description"`
	Resolved      bool      `json:"resolved"`
	ResolvedAt    *time.Time `json:"resolved_at,omitempty"`
	CreatedAt     time.Time `json:"created_at"`
}

type AuditLog struct {
	ID            int64      `json:"id"`
	OrderID       int64      `json:"order_id"`
	OperatorID    int64      `json:"operator_id"`
	OperatorName  string     `json:"operator_name"`
	OperatorRole  string     `json:"operator_role"`
	Action        string     `json:"action"`
	OldStatus     *string    `json:"old_status"`
	NewStatus     *string    `json:"new_status"`
	Remark        string     `json:"remark"`
	CreatedAt     time.Time  `json:"created_at"`
}

type OrderCorrection struct {
	ID            int64     `json:"id"`
	OrderID       int64     `json:"order_id"`
	ProposerID    int64     `json:"proposer_id"`
	ProposerName  string    `json:"proposer_name"`
	CorrectionType string   `json:"correction_type"`
	Content       string    `json:"content"`
	Status        string    `json:"status"`
	HandlerID     *int64    `json:"handler_id,omitempty"`
	HandlerName   string    `json:"handler_name,omitempty"`
	HandleRemark  string    `json:"handle_remark,omitempty"`
	CreatedAt     time.Time `json:"created_at"`
	HandledAt     *time.Time `json:"handled_at,omitempty"`
}

type Statistics struct {
	Total          int `json:"total"`
	Registered     int `json:"registered"`
	PendingCheck   int `json:"pending_check"`
	Checking       int `json:"checking"`
	Checked        int `json:"checked"`
	PendingReview  int `json:"pending_review"`
	Archived       int `json:"archived"`
	Returned       int `json:"returned"`
	Shortage       int `json:"shortage"`
	Overdue        int `json:"overdue"`
	Conflict       int `json:"conflict"`
	NormalGroup    int `json:"normal_group"`
	ExpiringGroup  int `json:"expiring_group"`
	OverdueGroup   int `json:"overdue_group"`
}

type ApiResponse struct {
	Code    int         `json:"code"`
	Message string      `json:"message"`
	Data    interface{} `json:"data,omitempty"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}

type CreateOrderRequest struct {
	OrderNo      string    `json:"order_no"`
	StyleName    string    `json:"style_name"`
	Quantity     int       `json:"quantity"`
	UnitPrice    float64   `json:"unit_price"`
	Supplier     string    `json:"supplier"`
	DeliveryDate time.Time `json:"delivery_date"`
	Deadline     time.Time `json:"deadline"`
	DataType     string    `json:"data_type"`
	Remark       string    `json:"remark"`
}

type UpdateOrderRequest struct {
	StyleName    string    `json:"style_name"`
	Quantity     int       `json:"quantity"`
	UnitPrice    float64   `json:"unit_price"`
	Supplier     string    `json:"supplier"`
	DeliveryDate time.Time `json:"delivery_date"`
	Deadline     time.Time `json:"deadline"`
	Remark       string    `json:"remark"`
}

type HandleOrderRequest struct {
	Action     string `json:"action"`
	Remark     string `json:"remark"`
	EvidenceIds []int64 `json:"evidence_ids"`
}

type BatchHandleRequest struct {
	Ids        []int64 `json:"ids"`
	Action     string  `json:"action"`
	Remark     string  `json:"remark"`
}

type BatchResult struct {
	SuccessIds []int64 `json:"success_ids"`
	FailedIds  []int64 `json:"failed_ids"`
	FailReasons map[int64]string `json:"fail_reasons"`
}
