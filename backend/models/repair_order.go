package models

import "time"

type User struct {
	ID          int64  `json:"id"`
	Username    string `json:"username"`
	Password    string `json:"-"`
	Role        string `json:"role"`
	DisplayName string `json:"display_name"`
}

type RepairOrder struct {
	ID                  int64     `json:"id"`
	OrderNo             string    `json:"order_no"`
	ReporterName        string    `json:"reporter_name"`
	ReporterPhone       string    `json:"reporter_phone"`
	ReporterAddress     string    `json:"reporter_address"`
	ReportTime          string    `json:"report_time"`
	Urgency             string    `json:"urgency"`
	Description         string    `json:"description"`
	Source              string    `json:"source"`
	ImportBatchID       string    `json:"import_batch_id"`
	Status              string    `json:"status"`
	AssignedAgentID     int64     `json:"assigned_agent_id"`
	AssignedSupervisorID int64    `json:"assigned_supervisor_id"`
	ConfirmedManagerID  int64     `json:"confirmed_manager_id"`
	DispatchTime        string    `json:"dispatch_time"`
	ProcessTime         string    `json:"process_time"`
	CallbackTime        string    `json:"callback_time"`
	CorrectionReason    string    `json:"correction_reason"`
	ExceptionReason     string    `json:"exception_reason"`
	IsOverdue           int       `json:"is_overdue"`
	EvidenceMissing     int       `json:"evidence_missing"`
	Version             int       `json:"version"`
	CreatedAt           time.Time `json:"created_at"`
	UpdatedAt           time.Time `json:"updated_at"`
	WorkflowNode        string    `json:"workflow_node"`
	CanCallback         bool      `json:"can_callback"`
	CanConfirm          bool      `json:"can_confirm"`
}

const (
	NodePendingDispatch = "pending_dispatch"
	NodeDispatched      = "dispatched"
	NodeApproved        = "approved"
	NodeCallbackAvail   = "callback_available"
	NodeCallbackDone    = "callback_done"
	NodeSynced          = "synced"
	NodeConflict        = "conflict"
)

type RepairOrderResponse struct {
	RepairOrder
	Diffs   []ImportDiff         `json:"diffs,omitempty"`
	History []RepairOrderHistory `json:"history,omitempty"`
}

type RepairOrderHistory struct {
	ID          int64     `json:"id"`
	OrderID     int64     `json:"order_id"`
	FromStatus  string    `json:"from_status"`
	ToStatus    string    `json:"to_status"`
	OperatorID  int64     `json:"operator_id"`
	OperatorRole string   `json:"operator_role"`
	Action      string    `json:"action"`
	Reason      string    `json:"reason"`
	CreatedAt   time.Time `json:"created_at"`
}

type ImportDiff struct {
	ID          int64     `json:"id"`
	OrderID     int64     `json:"order_id"`
	FieldName   string    `json:"field_name"`
	OnlineValue string    `json:"online_value"`
	ImportValue string    `json:"import_value"`
	CreatedAt   time.Time `json:"created_at"`
}

type Notification struct {
	ID        int64     `json:"id"`
	UserID    int64     `json:"user_id"`
	OrderID   int64     `json:"order_id"`
	Type      string    `json:"type"`
	Message   string    `json:"message"`
	IsRead    int       `json:"is_read"`
	CreatedAt time.Time `json:"created_at"`
}

type APIResponse struct {
	Code    int         `json:"code"`
	Message string      `json:"message"`
	Data    interface{} `json:"data,omitempty"`
}

type APIError struct {
	Code      int    `json:"code"`
	Message   string `json:"message"`
	ErrorCode string `json:"error_code,omitempty"`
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
	OrderNo         string `json:"order_no"`
	ReporterName    string `json:"reporter_name"`
	ReporterPhone   string `json:"reporter_phone"`
	ReporterAddress string `json:"reporter_address"`
	ReportTime      string `json:"report_time"`
	Urgency         string `json:"urgency"`
	Description     string `json:"description"`
	Source          string `json:"source"`
	ImportBatchID   string `json:"import_batch_id"`
}

type UpdateOrderRequest struct {
	ReporterName    string `json:"reporter_name"`
	ReporterPhone   string `json:"reporter_phone"`
	ReporterAddress string `json:"reporter_address"`
	ReportTime      string `json:"report_time"`
	Urgency         string `json:"urgency"`
	Description     string `json:"description"`
	Version         int    `json:"version"`
}

type ReviewRequest struct {
	Action           string `json:"action"`
	CorrectionReason string `json:"correction_reason"`
	Version          int    `json:"version"`
}

type CorrectRequest struct {
	ReporterName    string `json:"reporter_name"`
	ReporterPhone   string `json:"reporter_phone"`
	ReporterAddress string `json:"reporter_address"`
	ReportTime      string `json:"report_time"`
	Urgency         string `json:"urgency"`
	Description     string `json:"description"`
	Version         int    `json:"version"`
}

type OrderListResponse struct {
	Orders []RepairOrder `json:"orders"`
	Total  int           `json:"total"`
	Page   int           `json:"page"`
	Size   int           `json:"size"`
}

type DispatchRequest struct {
	DispatchNote string `json:"dispatch_note"`
	Version      int    `json:"version"`
}

type CallbackRequest struct {
	CallbackResult string `json:"callback_result"`
	Version        int    `json:"version"`
}

type StatsResponse struct {
	ByStatus        map[string]int `json:"by_status"`
	ByUrgency       map[string]int `json:"by_urgency"`
	OverdueCount    int            `json:"overdue_count"`
	EvidenceMissing int            `json:"evidence_missing"`
	Total           int            `json:"total"`
}
