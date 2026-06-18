package models

import "time"

type Role string

const (
	RoleProductionManager Role = "production_manager"
	RoleQualitySupervisor Role = "quality_supervisor"
	RoleSchedulerClerk    Role = "scheduler_clerk"
)

type DeliveryStatus string

const (
	StatusPending    DeliveryStatus = "待核验"
	StatusFailed     DeliveryStatus = "核验失败"
	StatusCompleted  DeliveryStatus = "核验完成"
)

type Priority string

const (
	PriorityHigh   Priority = "高"
	PriorityMedium Priority = "中"
	PriorityLow    Priority = "低"
)

type ImportResultType string

const (
	ImportNew      ImportResultType = "新增"
	ImportOverwrite ImportResultType = "覆盖"
	ImportConflict ImportResultType = "冲突"
)

type BatchFailureType string

const (
	FailureMissingEvidence BatchFailureType = "缺证据"
	FailureUnauthorized    BatchFailureType = "越权"
	FailureOldVersion      BatchFailureType = "旧版本"
	FailureStatusConflict  BatchFailureType = "状态冲突"
)

type User struct {
	ID        string    `json:"id"`
	Username  string    `json:"username"`
	Password  string    `json:"-"`
	RealName  string    `json:"realName"`
	Role      Role      `json:"role"`
	CreatedAt time.Time `json:"createdAt"`
}

type Attachment struct {
	ID           string    `json:"id"`
	DeliveryID   string    `json:"deliveryId"`
	FileName     string    `json:"fileName"`
	FileType     string    `json:"fileType"`
	FileURL      string    `json:"fileUrl"`
	UploadedBy   string    `json:"uploadedBy"`
	UploadedAt   time.Time `json:"uploadedAt"`
	Category     string    `json:"category"`
}

type DeliveryOrder struct {
	ID              string         `json:"id"`
	OrderNo         string         `json:"orderNo"`
	StoreName       string         `json:"storeName"`
	DeliveryDate    time.Time      `json:"deliveryDate"`
	TotalAmount     float64        `json:"totalAmount"`
	Status          DeliveryStatus `json:"status"`
	ResponsiblePerson string       `json:"responsiblePerson"`
	Priority        Priority       `json:"priority"`
	Deadline        time.Time      `json:"deadline"`
	CurrentHandler  string         `json:"currentHandler"`
	ExceptionTags   []string       `json:"exceptionTags"`
	LoadingDetail   string         `json:"loadingDetail"`
	SignDetail      string         `json:"signDetail"`
	DifferenceNote  string         `json:"differenceNote"`
	Result          string         `json:"result"`
	ReturnReason    string         `json:"returnReason"`
	AuditRemark     string         `json:"auditRemark"`
	Version         int            `json:"version"`
	CreatedAt       time.Time      `json:"createdAt"`
	UpdatedAt       time.Time      `json:"updatedAt"`
}

type AuditTrail struct {
	ID           string       `json:"id"`
	DeliveryID   string       `json:"deliveryId"`
	Action       string       `json:"action"`
	OldStatus    string       `json:"oldStatus"`
	NewStatus    string       `json:"newStatus"`
	OperatorID   string       `json:"operatorId"`
	OperatorName string       `json:"operatorName"`
	OperatorRole Role         `json:"operatorRole"`
	Remark       string       `json:"remark"`
	CreatedAt    time.Time    `json:"createdAt"`
}

type ImportRecord struct {
	ID             string           `json:"id"`
	BatchNo        string           `json:"batchNo"`
	ImportedAt     time.Time        `json:"importedAt"`
	ImportedBy     string           `json:"importedBy"`
	TotalCount     int              `json:"totalCount"`
	SuccessCount   int              `json:"successCount"`
	FailureCount   int              `json:"failureCount"`
	RetryCount     int              `json:"retryCount"`
	FileName       string           `json:"fileName"`
}

type ImportDetail struct {
	ID               string           `json:"id"`
	ImportRecordID   string           `json:"importRecordId"`
	DeliveryID       string           `json:"deliveryId"`
	OrderNo          string           `json:"orderNo"`
	ResultType       ImportResultType `json:"resultType"`
	Success          bool             `json:"success"`
	ErrorMessage     string           `json:"errorMessage"`
	RowIndex         int              `json:"rowIndex"`
	ProcessedAt      time.Time        `json:"processedAt"`
	IsRetry          bool             `json:"isRetry"`
	OriginalDetailID string           `json:"originalDetailId"`
	RawRowData       string           `json:"rawRowData"`
}

type BatchProcessItem struct {
	DeliveryID    string `json:"deliveryId"`
	Version       int    `json:"version"`
}

type BatchProcessResult struct {
	DeliveryID    string           `json:"deliveryId"`
	OrderNo       string           `json:"orderNo"`
	Success       bool             `json:"success"`
	FailureType   BatchFailureType `json:"failureType,omitempty"`
	ErrorMessage  string           `json:"errorMessage,omitempty"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  *User  `json:"user"`
}

type StateTransitionRequest struct {
	TargetStatus DeliveryStatus `json:"targetStatus"`
	Remark       string         `json:"remark"`
	Result       string         `json:"result"`
	ReturnReason string         `json:"returnReason"`
	AuditRemark  string         `json:"auditRemark"`
}

type DeliveryOrderUpdate struct {
	ResponsiblePerson string   `json:"responsiblePerson"`
	Priority          Priority `json:"priority"`
	Deadline          string   `json:"deadline"`
	CurrentHandler    string   `json:"currentHandler"`
	ExceptionTags     []string `json:"exceptionTags"`
	LoadingDetail     string   `json:"loadingDetail"`
	SignDetail        string   `json:"signDetail"`
	DifferenceNote    string   `json:"differenceNote"`
}
