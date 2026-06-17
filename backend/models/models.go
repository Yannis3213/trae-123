package models

import "time"

type User struct {
	ID          int    `json:"id"`
	Username    string `json:"username"`
	DisplayName string `json:"display_name"`
	Password    string `json:"-"`
	Role        string `json:"role"`
}

type ColdChainOrder struct {
	ID              int     `json:"id"`
	OrderNo         string  `json:"order_no"`
	DeliveryDate    string  `json:"delivery_date"`
	RouteName       string  `json:"route_name"`
	DriverName      string  `json:"driver_name"`
	VehicleNo       string  `json:"vehicle_no"`
	DepartureTemp   float64 `json:"departure_temp"`
	ArrivalTemp     float64 `json:"arrival_temp"`
	TemperatureOK   bool    `json:"temperature_ok"`
	StationName     string  `json:"station_name"`
	StationLeader   string  `json:"station_leader"`
	SignStatus      string  `json:"sign_status"`
	ExceptionType   string  `json:"exception_type"`
	ExceptionRemark string  `json:"exception_remark"`
	Status          string  `json:"status"`
	CurrentHandler  string  `json:"current_handler"`
	CurrentRole     string  `json:"current_role"`
	Version         int     `json:"version"`
	AuditRemark     string  `json:"audit_remark"`
	CreatedAt       string  `json:"created_at"`
	UpdatedAt       string  `json:"updated_at"`
}

type BatchImport struct {
	ID            int    `json:"id"`
	BatchNo       string `json:"batch_no"`
	TotalCount    int    `json:"total_count"`
	SuccessCount  int    `json:"success_count"`
	FailCount     int    `json:"fail_count"`
	NewCount      int    `json:"new_count"`
	OverrideCount int    `json:"override_count"`
	ConflictCount int    `json:"conflict_count"`
	Status        string `json:"status"`
	Operator      string `json:"operator"`
	CreatedAt     string `json:"created_at"`
}

type ImportDetail struct {
	ID           int    `json:"id"`
	BatchID      int    `json:"batch_id"`
	OrderNo      string `json:"order_no"`
	ImportType   string `json:"import_type"`
	Status       string `json:"status"`
	ErrorMessage string `json:"error_message"`
	RetryCount   int    `json:"retry_count"`
	OriginalData string `json:"original_data"`
	CreatedAt    string `json:"created_at"`
}

type RetryRecord struct {
	ID             int    `json:"id"`
	ImportDetailID int    `json:"import_detail_id"`
	BatchID        int    `json:"batch_id"`
	OrderNo        string `json:"order_no"`
	Result         string `json:"result"`
	ErrorMessage   string `json:"error_message"`
	ImportType     string `json:"import_type"`
	FromStatus     string `json:"from_status"`
	ToStatus       string `json:"to_status"`
	Operator       string `json:"operator"`
	OperatorRole   string `json:"operator_role"`
	OriginalData   string `json:"original_data"`
	AuditLogID     int    `json:"audit_log_id"`
	CreatedAt      string `json:"created_at"`
}

type AuditLog struct {
	ID            int    `json:"id"`
	OrderNo       string `json:"order_no"`
	Action        string `json:"action"`
	FromStatus    string `json:"from_status"`
	ToStatus      string `json:"to_status"`
	Operator      string `json:"operator"`
	OperatorRole  string `json:"operator_role"`
	Reason        string `json:"reason"`
	FailReason    string `json:"fail_reason"`
	Detail        string `json:"detail"`
	RetryRecordID int    `json:"retry_record_id"`
	CreatedAt     string `json:"created_at"`
}

type OrderWithAuditLogs struct {
	Order     ColdChainOrder `json:"order"`
	AuditLogs []AuditLog     `json:"audit_logs"`
}

type TraceEvent struct {
	EventSource string     `json:"event_source"`
	ID          int        `json:"id"`
	OrderNo     string     `json:"order_no"`
	Action      string     `json:"action"`
	ImportType  string     `json:"import_type,omitempty"`
	Result      string     `json:"result,omitempty"`
	FromStatus  string     `json:"from_status"`
	ToStatus    string     `json:"to_status"`
	Operator    string     `json:"operator"`
	OperatorRole string    `json:"operator_role"`
	Reason      string     `json:"reason,omitempty"`
	ErrorMessage string    `json:"error_message,omitempty"`
	FailReason  string     `json:"fail_reason,omitempty"`
	Detail      string     `json:"detail,omitempty"`
	OriginalData string    `json:"original_data,omitempty"`
	BatchID     int        `json:"batch_id,omitempty"`
	ImportDetailID int     `json:"import_detail_id,omitempty"`
	AuditLogID  int        `json:"audit_log_id,omitempty"`
	RetryRecordID int       `json:"retry_record_id,omitempty"`
	CreatedAt   string     `json:"created_at"`
}

type TraceTimeline struct {
	OrderNo   string       `json:"order_no"`
	BatchID   int          `json:"batch_id,omitempty"`
	BatchNo   string       `json:"batch_no,omitempty"`
	Total     int          `json:"total"`
	Events    []TraceEvent `json:"events"`
}

type PaginatedResult struct {
	List     interface{} `json:"list"`
	Total    int         `json:"total"`
	Page     int         `json:"page"`
	PageSize int         `json:"pageSize"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}

type StatusChangeRequest struct {
	ToStatus string `json:"to_status"`
	Reason   string `json:"reason"`
}

type BatchImportRequest struct {
	Orders       []ColdChainOrder `json:"orders"`
	Operator     string           `json:"operator"`
	OperatorRole string           `json:"operator_role"`
}

type RetryRequest struct {
	Operator     string `json:"operator"`
	OperatorRole string `json:"operator_role"`
}

type BatchImportResponse struct {
	Batch   BatchImport    `json:"batch"`
	Details []ImportDetail `json:"details"`
}

type RetryResponse struct {
	Result      string       `json:"result"`
	Detail      ImportDetail `json:"detail"`
	Batch       BatchImport  `json:"batch"`
	RetryRecord RetryRecord  `json:"retry_record"`
}

func FormatTime(t time.Time) string {
	return t.UTC().Format("2006-01-02T15:04:05Z")
}
