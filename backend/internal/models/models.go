package models

import "time"

type Role string

const (
	RoleClerk    Role = "clerk"
	RoleSupervisor Role = "supervisor"
	RoleStationChief Role = "station_chief"
)

type User struct {
	ID       string `json:"id"`
	Username string `json:"username"`
	Password string `json:"-"`
	Name     string `json:"name"`
	Role     Role   `json:"role"`
	Station  string `json:"station"`
}

type InspectionStatus string

const (
	StatusPending    InspectionStatus = "pending"
	StatusAccepted   InspectionStatus = "accepted"
	StatusPassed     InspectionStatus = "passed"
)

type InspectionOrder struct {
	ID             string           `json:"id"`
	OrderNo        string           `json:"order_no"`
	Station        string           `json:"station"`
	EquipmentName  string           `json:"equipment_name"`
	EquipmentModel string           `json:"equipment_model"`
	InspectionDate string           `json:"inspection_date"`
	Inspector      string           `json:"inspector"`
	Status         InspectionStatus `json:"status"`
	CurrentHandler string           `json:"current_handler"`
	LastHandler    string           `json:"last_handler"`
	LastOpinion    string           `json:"last_opinion"`
	Version        int              `json:"version"`
	CreatedAt      time.Time        `json:"created_at"`
	UpdatedAt      time.Time        `json:"updated_at"`
	DueDate        string           `json:"due_date"`
	IsOverdue      bool             `json:"is_overdue"`
	ImportBatchNo  string           `json:"import_batch_no"`
	ImportSource   string           `json:"import_source"`
}

type InspectionRecord struct {
	ID           string    `json:"id"`
	OrderID      string    `json:"order_id"`
	CheckItems   string    `json:"check_items"`
	CheckResult  string    `json:"check_result"`
	Evidence     string    `json:"evidence"`
	Remark       string    `json:"remark"`
	Completed    bool      `json:"completed"`
	CreatedAt    time.Time `json:"created_at"`
}

type LossRecord struct {
	ID           string    `json:"id"`
	OrderID      string    `json:"order_id"`
	LossItems    string    `json:"loss_items"`
	LossReason   string    `json:"loss_reason"`
	Evidence     string    `json:"evidence"`
	Remark       string    `json:"remark"`
	Completed    bool      `json:"completed"`
	CreatedAt    time.Time `json:"created_at"`
}

type SupplementConfirm struct {
	ID            string    `json:"id"`
	OrderID       string    `json:"order_id"`
	ConfirmItems  string    `json:"confirm_items"`
	ConfirmResult string    `json:"confirm_result"`
	Evidence      string    `json:"evidence"`
	Remark        string    `json:"remark"`
	Completed     bool      `json:"completed"`
	CreatedAt     time.Time `json:"created_at"`
}

type Attachment struct {
	ID        string    `json:"id"`
	OrderID   string    `json:"order_id"`
	FileName  string    `json:"file_name"`
	FileType  string    `json:"file_type"`
	FileURL   string    `json:"file_url"`
	UploadBy  string    `json:"upload_by"`
	Module    string    `json:"module"`
	CreatedAt time.Time `json:"created_at"`
}

type ProcessingRecord struct {
	ID          string           `json:"id"`
	OrderID     string           `json:"order_id"`
	Handler     string           `json:"handler"`
	HandlerRole Role             `json:"handler_role"`
	Action      string           `json:"action"`
	FromStatus  InspectionStatus `json:"from_status"`
	ToStatus    InspectionStatus `json:"to_status"`
	Opinion     string           `json:"opinion"`
	Evidence    string           `json:"evidence"`
	CreatedAt   time.Time        `json:"created_at"`
}

type AuditNote struct {
	ID        string    `json:"id"`
	OrderID   string    `json:"order_id"`
	Content   string    `json:"content"`
	CreatedBy string    `json:"created_by"`
	CreatedAt time.Time `json:"created_at"`
}

type ExceptionReason struct {
	ID        string    `json:"id"`
	OrderID   string    `json:"order_id"`
	Reason    string    `json:"reason"`
	Module    string    `json:"module"`
	CreatedBy string    `json:"created_by"`
	CreatedAt time.Time `json:"created_at"`
}

type ProcessRequest struct {
	OrderID     string `json:"order_id"`
	Version     int    `json:"version"`
	Opinion     string `json:"opinion"`
	Evidence    string `json:"evidence"`
	Action      string `json:"action"`
}

type BatchProcessResult struct {
	OrderID  string           `json:"order_id"`
	OrderNo  string           `json:"order_no"`
	Status   InspectionStatus `json:"status"`
	Version  int              `json:"version"`
	Success  bool             `json:"success"`
	Message  string           `json:"message"`
}

type ImportBatch struct {
	BatchNo    string    `json:"batch_no"`
	Source     string    `json:"source"`
	TotalCount int       `json:"total_count"`
	SuccessCount int     `json:"success_count"`
	FailCount  int       `json:"fail_count"`
	CreatedBy  string    `json:"created_by"`
	CreatedAt  time.Time `json:"created_at"`
}

type ImportRecord struct {
	BatchNo      string `json:"batch_no"`
	OrderNo      string `json:"order_no"`
	Success      bool   `json:"success"`
	Message      string `json:"message"`
	IsDuplicate  bool   `json:"is_duplicate"`
	HasConflict  bool   `json:"has_conflict"`
}
