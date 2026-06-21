package models

import "time"

type Role string

const (
	RoleRegistrar  Role = "报修登记员"
	RoleAuditor    Role = "报修审核主管"
	RoleReviewer   Role = "物业服务中心复核负责人"
	RoleSteward    Role = "客服管家"
	RoleSupervisor Role = "维修主管"
	RoleManager    Role = "项目经理"
)

type User struct {
	ID       string `json:"id"`
	Username string `json:"username"`
	Password string `json:"password,omitempty"`
	Name     string `json:"name"`
	Role     Role   `json:"role"`
}

type WorkOrderStatus string

const (
	StatusPending     WorkOrderStatus = "待确认"
	StatusAbnormal    WorkOrderStatus = "异常"
	StatusRechecked   WorkOrderStatus = "已复查"
	StatusReported    WorkOrderStatus = "业主报修"
	StatusDispatched  WorkOrderStatus = "维修派单"
	StatusCompleted   WorkOrderStatus = "完工回访"
	StatusFiled       WorkOrderStatus = "已归档"
)

type WorkOrder struct {
	ID              string          `json:"id"`
	OrderNo         string          `json:"order_no"`
	Title           string          `json:"title"`
	Description     string          `json:"description"`
	OwnerName       string          `json:"owner_name"`
	OwnerPhone      string          `json:"owner_phone"`
	Address         string          `json:"address"`
	RepairType      string          `json:"repair_type"`
	Status          WorkOrderStatus `json:"status"`
	DisplayStatus   WorkOrderStatus `json:"display_status"`
	CreatedBy       string          `json:"created_by"`
	CreatedByName   string          `json:"created_by_name"`
	CreatedAt       time.Time       `json:"created_at"`
	UpdatedAt       time.Time       `json:"updated_at"`
	Version         int             `json:"version"`
	Stage           string          `json:"stage"`
	AssignedTo      string          `json:"assigned_to,omitempty"`
	AssignedToName  string          `json:"assigned_to_name,omitempty"`
	ExceptionReason string          `json:"exception_reason,omitempty"`
}

type Attachment struct {
	ID          string    `json:"id"`
	WorkOrderID string    `json:"work_order_id"`
	FileName    string    `json:"file_name"`
	FileURL     string    `json:"file_url"`
	FileType    string    `json:"file_type"`
	Source      string    `json:"source"`
	UploadedBy  string    `json:"uploaded_by"`
	UploadedAt  time.Time `json:"uploaded_at"`
}

type ProcessingRecord struct {
	ID             string    `json:"id"`
	WorkOrderID    string    `json:"work_order_id"`
	Source         string    `json:"source"`
	Stage          string    `json:"stage"`
	Content        string    `json:"content"`
	SubmittedBy    string    `json:"submitted_by"`
	SubmittedByID  string    `json:"submitted_by_id"`
	SubmittedAt    time.Time `json:"submitted_at"`
	FieldName      string    `json:"field_name,omitempty"`
	OldValue       string    `json:"old_value,omitempty"`
	NewValue       string    `json:"new_value,omitempty"`
}

type AuditLog struct {
	ID             string          `json:"id"`
	WorkOrderID    string          `json:"work_order_id"`
	Action         string          `json:"action"`
	PreviousStatus WorkOrderStatus `json:"previous_status,omitempty"`
	NewStatus      WorkOrderStatus `json:"new_status,omitempty"`
	OperatorID     string          `json:"operator_id"`
	OperatorName   string          `json:"operator_name"`
	OperatorRole   Role            `json:"operator_role"`
	Remark         string          `json:"remark,omitempty"`
	FailureReason  string          `json:"failure_reason,omitempty"`
	CreatedAt      time.Time       `json:"created_at"`
}
