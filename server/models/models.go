package models

import "time"

type ServiceOrder struct {
	ID              int64     `json:"id"`
	OrderNo         string    `json:"order_no"`
	MachineName     string    `json:"machine_name"`
	MachineNo       string    `json:"machine_no"`
	ReserveDate     string    `json:"reserve_date"`
	WorkType        string    `json:"work_type"`
	WorkArea        string    `json:"work_area"`
	OperatorName    string    `json:"operator_name"`
	ResponsibleName string    `json:"responsible_name"`
	Priority        string    `json:"priority"`
	Deadline        string    `json:"deadline"`
	Status          string    `json:"status"`
	Scene           string    `json:"scene"`
	FeeAmount       float64   `json:"fee_amount"`
	FeeStatus       string    `json:"fee_status"`
	WorkConfirmed   bool      `json:"work_confirmed"`
	WorkConfirmAt   *string   `json:"work_confirm_at"`
	EvidencePath    string    `json:"evidence_path"`
	AnomalyReason   string    `json:"anomaly_reason"`
	AuditRemark     string    `json:"audit_remark"`
	CreatedAt       time.Time `json:"created_at"`
	UpdatedAt       time.Time `json:"updated_at"`
}

type ImportRecord struct {
	ID          int64     `json:"id"`
	BatchNo     string    `json:"batch_no"`
	OrderNo     string    `json:"order_no"`
	Action      string    `json:"action"`
	Result      string    `json:"result"`
	Detail      string    `json:"detail"`
	RawPayload  string    `json:"raw_payload"`
	RetryStatus string    `json:"retry_status"`
	RetryCount  int       `json:"retry_count"`
	LastRetryAt *string   `json:"last_retry_at"`
	AuditRemark string    `json:"audit_remark"`
	CreatedAt   time.Time `json:"created_at"`
}

type OperationLog struct {
	ID        int64     `json:"id"`
	OrderID   int64     `json:"order_id"`
	OrderNo   string    `json:"order_no"`
	Operator  string    `json:"operator"`
	Role      string    `json:"role"`
	Action    string    `json:"action"`
	FromStatus string  `json:"from_status"`
	ToStatus   string   `json:"to_status"`
	Remark    string    `json:"remark"`
	CreatedAt time.Time `json:"created_at"`
}

type StatSummary struct {
	Total          int `json:"total"`
	PendingSign    int `json:"pending_sign"`
	AnomalyReturn  int `json:"anomaly_return"`
	SignCompleted  int `json:"sign_completed"`
	Overdue        int `json:"overdue"`
}

type ImportRequest struct {
	Orders []ServiceOrderInput `json:"orders"`
	Mode   string              `json:"mode"`
}

type ServiceOrderInput struct {
	OrderNo         string  `json:"order_no"`
	MachineName     string  `json:"machine_name"`
	MachineNo       string  `json:"machine_no"`
	ReserveDate     string  `json:"reserve_date"`
	WorkType        string  `json:"work_type"`
	WorkArea        string  `json:"work_area"`
	OperatorName    string  `json:"operator_name"`
	ResponsibleName string  `json:"responsible_name"`
	Priority        string  `json:"priority"`
	Deadline        string  `json:"deadline"`
	Scene           string  `json:"scene"`
	FeeAmount       float64 `json:"fee_amount"`
	FeeStatus       string  `json:"fee_status"`
	EvidencePath    string  `json:"evidence_path"`
	AnomalyReason   string  `json:"anomaly_reason"`
	AuditRemark     string  `json:"audit_remark"`
}

type StatusTransition struct {
	OrderID       int64  `json:"order_id"`
	ToStatus      string `json:"to_status"`
	AnomalyReason string `json:"anomaly_reason,omitempty"`
	AuditRemark   string `json:"audit_remark,omitempty"`
	Operator      string `json:"operator"`
}

type VerifyUpdate struct {
	OrderID       int64   `json:"order_id"`
	Operator      string  `json:"operator"`
	EvidencePath  string  `json:"evidence_path"`
	AnomalyReason string  `json:"anomaly_reason"`
	AuditRemark   string  `json:"audit_remark"`
}

type FeeSettle struct {
	OrderID    int64   `json:"order_id"`
	FeeAmount  float64 `json:"fee_amount"`
	FeeStatus  string  `json:"fee_status"`
	Operator   string  `json:"operator"`
	AuditRemark string `json:"audit_remark"`
}

type OrderFilter struct {
	ResponsibleName string `query:"responsible_name"`
	Priority        string `query:"priority"`
	Deadline        string `query:"deadline"`
	Status          string `query:"status"`
	Page            int    `query:"page"`
	PageSize        int    `query:"page_size"`
}
