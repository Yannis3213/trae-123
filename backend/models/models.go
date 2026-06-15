package models

import (
	"time"
)

type UserRole string

const (
	RoleAdvisor    UserRole = "advisor"    // 理财顾问
	RoleCompliance UserRole = "compliance" // 合规专员
	RoleManager    UserRole = "manager"    // 营业部经理
)

type OrderStatus string

const (
	StatusPendingSupplement OrderStatus = "pending_supplement" // 待补正
	StatusUnderReview       OrderStatus = "under_review"       // 复核中
	StatusCompleted         OrderStatus = "completed"          // 办结
)

type WarningLevel string

const (
	WarningNormal      WarningLevel = "normal"      // 正常
	WarningApproaching WarningLevel = "approaching" // 临期
	WarningOverdue     WarningLevel = "overdue"     // 逾期
)

type User struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	Username  string    `gorm:"uniqueIndex;size:50" json:"username"`
	Password  string    `gorm:"size:100" json:"-"`
	Name      string    `gorm:"size:50" json:"name"`
	Role      UserRole  `gorm:"size:20" json:"role"`
	CreatedAt time.Time `json:"created_at"`
}

type ServiceNode string

const (
	NodeAdvisory ServiceNode = "advisory" // 投顾服务
	NodeFollowup ServiceNode = "followup" // 回访确认
	NodeArchive  ServiceNode = "archive"  // 留痕归档
)

type InvestmentAdvisoryOrder struct {
	ID                  uint        `gorm:"primaryKey" json:"id"`
	OrderNo             string      `gorm:"uniqueIndex;size:50" json:"order_no"`
	CustomerName        string      `gorm:"size:100" json:"customer_name"`
	CustomerAccount     string      `gorm:"size:50" json:"customer_account"`
	ProductName         string      `gorm:"size:200" json:"product_name"`
	ServiceType         string      `gorm:"size:50" json:"service_type"`
	ServiceNode         ServiceNode `gorm:"size:20;default:advisory" json:"service_node"`
	Status              OrderStatus `gorm:"size:30;index" json:"status"`
	CurrentHandler      string      `gorm:"size:50;index" json:"current_handler"`
	Advisor             string      `gorm:"size:50" json:"advisor"`
	Compliance          string      `gorm:"size:50" json:"compliance"`
	Manager             string      `gorm:"size:50" json:"manager"`
	Version             int         `gorm:"default:1" json:"version"`
	DueDate             time.Time   `gorm:"index" json:"due_date"`
	IsOverdue           bool        `gorm:"default:false;index" json:"is_overdue"`
	HasRequiredEvidence bool        `gorm:"default:false" json:"has_required_evidence"`
	Remark              string      `gorm:"size:500" json:"remark"`
	FollowupStatus      string      `gorm:"size:20;default:pending" json:"followup_status"`
	FollowupTime        *time.Time  `json:"followup_time"`
	FollowupOperator    string      `gorm:"size:50" json:"followup_operator"`
	FollowupResult      string      `gorm:"size:500" json:"followup_result"`
	ArchiveStatus       string      `gorm:"size:20;default:pending" json:"archive_status"`
	ArchiveTime         *time.Time  `json:"archive_time"`
	ArchiveOperator     string      `gorm:"size:50" json:"archive_operator"`
	ArchiveRemark       string      `gorm:"size:500" json:"archive_remark"`
	CreatedAt           time.Time   `json:"created_at"`
	UpdatedAt           time.Time   `json:"updated_at"`
}

type Attachment struct {
	ID         uint      `gorm:"primaryKey" json:"id"`
	OrderID    uint      `gorm:"index" json:"order_id"`
	FileName   string    `gorm:"size:200" json:"file_name"`
	FileType   string    `gorm:"size:50" json:"file_type"`
	FileSize   int64     `json:"file_size"`
	IsEvidence bool      `gorm:"default:false;index" json:"is_evidence"`
	UploadedBy string    `gorm:"size:50" json:"uploaded_by"`
	CreatedAt  time.Time `json:"created_at"`
}

type ProcessRecord struct {
	ID           uint        `gorm:"primaryKey" json:"id"`
	OrderID      uint        `gorm:"index" json:"order_id"`
	FromStatus   OrderStatus `gorm:"size:30" json:"from_status"`
	ToStatus     OrderStatus `gorm:"size:30" json:"to_status"`
	Action       string      `gorm:"size:50" json:"action"`
	Operator     string      `gorm:"size:50" json:"operator"`
	OperatorRole UserRole    `gorm:"size:20" json:"operator_role"`
	Remark       string      `gorm:"size:500" json:"remark"`
	IsSupplement bool        `gorm:"default:false" json:"is_supplement"`
	IsReturn     bool        `gorm:"default:false" json:"is_return"`
	CreatedAt    time.Time   `json:"created_at"`
}

type AuditNote struct {
	ID            uint      `gorm:"primaryKey" json:"id"`
	OrderID       uint      `gorm:"index" json:"order_id"`
	ExceptionType string    `gorm:"size:50" json:"exception_type"`
	Operator      string    `gorm:"size:50" json:"operator"`
	OperatorRole  UserRole  `gorm:"size:20" json:"operator_role"`
	Content       string    `gorm:"size:1000" json:"content"`
	Version       int       `json:"version"`
	CreatedAt     time.Time `json:"created_at"`
}

type ExceptionReason struct {
	ID         uint       `gorm:"primaryKey" json:"id"`
	OrderID    uint       `gorm:"index" json:"order_id"`
	ReasonType string     `gorm:"size:50" json:"reason_type"`
	Reason     string     `gorm:"size:500" json:"reason"`
	ReportedBy string     `gorm:"size:50" json:"reported_by"`
	IsResolved bool       `gorm:"default:false" json:"is_resolved"`
	ResolvedAt *time.Time `json:"resolved_at"`
	CreatedAt  time.Time  `json:"created_at"`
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
	CustomerName    string    `json:"customer_name" binding:"required"`
	CustomerAccount string    `json:"customer_account" binding:"required"`
	ProductName     string    `json:"product_name" binding:"required"`
	ServiceType     string    `json:"service_type" binding:"required"`
	DueDate         time.Time `json:"due_date" binding:"required"`
	Remark          string    `json:"remark"`
}

type ProcessOrderRequest struct {
	OrderID     uint   `json:"order_id" binding:"required"`
	Version     int    `json:"version" binding:"required"`
	Action      string `json:"action" binding:"required"`
	Remark      string `json:"remark"`
	HasEvidence *bool  `json:"has_evidence"`
}

type BatchProcessRequest struct {
	OrderIDs []uint `json:"order_ids" binding:"required"`
	Action   string `json:"action" binding:"required"`
	Remark   string `json:"remark"`
}

type BatchResult struct {
	OrderID uint   `json:"order_id"`
	Success bool   `json:"success"`
	Message string `json:"message"`
}

type OrderListQuery struct {
	Status   OrderStatus  `form:"status"`
	Role     UserRole     `form:"role"`
	Keyword  string       `form:"keyword"`
	Page     int          `form:"page,default=1"`
	PageSize int          `form:"page_size,default=20"`
	Warning  WarningLevel `form:"warning"`
}

type ProcessRecordQuery struct {
	Action   string   `form:"action"`
	Role     UserRole `form:"role"`
	OrderID  uint     `form:"order_id"`
	Page     int      `form:"page,default=1"`
	PageSize int      `form:"page_size,default=20"`
}

type NodeProcessRequest struct {
	OrderID uint        `json:"order_id" binding:"required"`
	Node    ServiceNode `json:"node" binding:"required"`
	Version int         `json:"version" binding:"required"`
	Remark  string      `json:"remark"`
	Result  string      `json:"result" binding:"required"`
}

type PaginatedResponse struct {
	List     interface{} `json:"list"`
	Total    int64       `json:"total"`
	Page     int         `json:"page"`
	PageSize int         `json:"page_size"`
}

type StatisticsResponse struct {
	PendingSupplement int64 `json:"pending_supplement"`
	UnderReview       int64 `json:"under_review"`
	Completed         int64 `json:"completed"`
	Overdue           int64 `json:"overdue"`
	Approaching       int64 `json:"approaching"`
	Normal            int64 `json:"normal"`
}
