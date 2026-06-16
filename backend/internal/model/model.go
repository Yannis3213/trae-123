package model

import "time"

type User struct {
	ID          int64  `json:"id"`
	Username    string `json:"username"`
	Password    string `json:"-"`
	Role        string `json:"role"`
	DisplayName string `json:"display_name"`
	CreatedAt   string `json:"created_at"`
}

type BatchOrder struct {
	ID                int64  `json:"id"`
	OrderNo           string `json:"order_no"`
	BatchNo           string `json:"batch_no"`
	MaterialName      string `json:"material_name"`
	MaterialSpec      string `json:"material_spec"`
	Quantity          string `json:"quantity"`
	Unit              string `json:"unit"`
	Status            string `json:"status"`
	ResponsiblePerson string `json:"responsible_person"`
	Deadline          string `json:"deadline"`
	ProcessingOpinion string `json:"processing_opinion"`
	AuditRemark       string `json:"audit_remark"`
	IsOverdue         bool   `json:"is_overdue"`
	CreatedBy         int64  `json:"created_by"`
	CreatedAt         string `json:"created_at"`
	UpdatedAt         string `json:"updated_at"`
}

type ProcessingRecord struct {
	ID           int64  `json:"id"`
	OrderID      int64  `json:"order_id"`
	Action       string `json:"action"`
	OperatorID   int64  `json:"operator_id"`
	OperatorName string `json:"operator_name"`
	Opinion      string `json:"opinion"`
	Remark       string `json:"remark"`
	CreatedAt    string `json:"created_at"`
}

type SampleArchive struct {
	ID              int64  `json:"id"`
	OrderID         int64  `json:"order_id"`
	SampleNo        string `json:"sample_no"`
	SampleName      string `json:"sample_name"`
	ArchiveLocation string `json:"archive_location"`
	ArchivedBy      int64  `json:"archived_by"`
	ArchivedAt      string `json:"archived_at"`
	Remark          string `json:"remark"`
}

type AuditTrail struct {
	ID              int64  `json:"id"`
	OrderID         int64  `json:"order_id"`
	Action          string `json:"action"`
	FromStatus      string `json:"from_status"`
	ToStatus        string `json:"to_status"`
	OperatorID      int64  `json:"operator_id"`
	OperatorName    string `json:"operator_name"`
	OperatorRole    string `json:"operator_role"`
	Detail          string `json:"detail"`
	ExceptionReason string `json:"exception_reason"`
	CreatedAt       string `json:"created_at"`
}

type Notification struct {
	ID             int64  `json:"id"`
	UserID         int64  `json:"user_id"`
	Title          string `json:"title"`
	Content        string `json:"content"`
	Type           string `json:"type"`
	RelatedOrderID int64  `json:"related_order_id"`
	IsRead         bool   `json:"is_read"`
	CreatedAt      string `json:"created_at"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}

type BatchOrderCreateRequest struct {
	BatchNo           string `json:"batch_no"`
	MaterialName      string `json:"material_name"`
	MaterialSpec      string `json:"material_spec"`
	Quantity          string `json:"quantity"`
	Unit              string `json:"unit"`
	ResponsiblePerson string `json:"responsible_person"`
	Deadline          string `json:"deadline"`
}

type BatchOrderUpdateRequest struct {
	BatchNo           string `json:"batch_no"`
	MaterialName      string `json:"material_name"`
	MaterialSpec      string `json:"material_spec"`
	Quantity          string `json:"quantity"`
	Unit              string `json:"unit"`
	ResponsiblePerson string `json:"responsible_person"`
	Deadline          string `json:"deadline"`
	ProcessingOpinion string `json:"processing_opinion"`
	AuditRemark       string `json:"audit_remark"`
}

type SupplementRequest struct {
	MaterialName string `json:"material_name"`
	MaterialSpec string `json:"material_spec"`
	Quantity     string `json:"quantity"`
	Unit         string `json:"unit"`
	AuditRemark  string `json:"audit_remark"`
}

type ReviewRequest struct {
	ProcessingOpinion string `json:"processing_opinion"`
	AuditRemark       string `json:"audit_remark"`
}

type ArchiveRequest struct {
	AuditRemark string `json:"audit_remark"`
}

type CorrectRequest struct {
	CorrectField    string `json:"correct_field"`
	CorrectValue    string `json:"correct_value"`
	ExceptionReason string `json:"exception_reason"`
}

type BatchActionRequest struct {
	OrderIDs          []int64 `json:"order_ids"`
	Action            string  `json:"action"`
	ResponsiblePerson string  `json:"responsible_person"`
	Deadline          string  `json:"deadline"`
	ProcessingOpinion string  `json:"processing_opinion"`
	AuditRemark       string  `json:"audit_remark"`
}

type StatsOverview struct {
	Total              int64 `json:"total"`
	DraftCount         int64 `json:"draft_count"`
	PendingReviewCount int64 `json:"pending_review_count"`
	ArchivedCount      int64 `json:"archived_count"`
	OverdueCount       int64 `json:"overdue_count"`
}

type StatusBreakdown struct {
	Status string `json:"status"`
	Count  int64  `json:"count"`
}

type MonthBreakdown struct {
	Month string `json:"month"`
	Count int64  `json:"count"`
}

type APIResponse struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data,omitempty"`
	Error   string      `json:"error,omitempty"`
}

type ContextKey string

const (
	ContextKeyUsername ContextKey = "username"
	ContextKeyRole     ContextKey = "role"
	ContextKeyUserID   ContextKey = "user_id"
)

func NowStr() string {
	return time.Now().Format("2006-01-02 15:04:05")
}

func TodayStr() string {
	return time.Now().Format("2006-01-02")
}
