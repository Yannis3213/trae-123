package models

import "time"

type User struct {
	ID         uint      `gorm:"primaryKey" json:"id"`
	Username   string    `gorm:"size:50;uniqueIndex" json:"username"`
	Password   string    `gorm:"size:255" json:"-"`
	Role       string    `gorm:"size:50" json:"role"`
	Name       string    `gorm:"size:100" json:"name"`
	Department string   `gorm:"size:100" json:"department"`
	CreatedAt  time.Time `json:"created_at"`
}

type AdjustmentOrder struct {
	ID             uint      `gorm:"primaryKey" json:"id"`
	OrderNo        string    `gorm:"size:50;uniqueIndex" json:"order_no"`
	Title          string    `gorm:"size:200" json:"title"`
	Description    string    `gorm:"type:text" json:"description"`
	SKU            string    `gorm:"size:100" json:"sku"`
	Quantity       int       `json:"quantity"`
	Reason         string    `gorm:"type:text" json:"reason"`
	SourceType     string    `gorm:"size:50" json:"source_type"`
	BatchNo        string    `gorm:"size:100" json:"batch_no"`
	OfflineLedger  string    `gorm:"size:200" json:"offline_ledger"`
	Status         string    `gorm:"size:50;index" json:"status"`
	CurrentHandler string   `gorm:"size:50" json:"current_handler"`
	CreatedBy      string    `gorm:"size:50" json:"created_by"`
	Version        int       `gorm:"default:1" json:"version"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
	DeadlineAt     *time.Time `json:"deadline_at"`
	SubmittedAt    *time.Time `json:"submitted_at"`
	ReviewedAt     *time.Time `json:"reviewed_at"`
	ArchivedAt     *time.Time `json:"archived_at"`
}

type Attachment struct {
	ID           uint      `gorm:"primaryKey" json:"id"`
	OrderID      uint      `gorm:"index" json:"order_id"`
	FileName     string    `gorm:"size:255" json:"file_name"`
	FileType     string    `gorm:"size:50" json:"file_type"`
	FileURL      string    `gorm:"size:500" json:"file_url"`
	UploadedBy   string    `gorm:"size:50" json:"uploaded_by"`
	UploadedAt   time.Time `json:"uploaded_at"`
	EvidenceType string    `gorm:"size:50" json:"evidence_type"`
}

type ProcessingRecord struct {
	ID            uint      `gorm:"primaryKey" json:"id"`
	OrderID       uint      `gorm:"index" json:"order_id"`
	Action        string    `gorm:"size:50" json:"action"`
	FromStatus    string    `gorm:"size:50" json:"from_status"`
	ToStatus      string    `gorm:"size:50" json:"to_status"`
	Operator      string    `gorm:"size:50" json:"operator"`
	OperatorRole  string    `gorm:"size:50" json:"operator_role"`
	Remark        string    `gorm:"type:text" json:"remark"`
	CreatedAt     time.Time `json:"created_at"`
}

type AuditLog struct {
	ID           uint      `gorm:"primaryKey" json:"id"`
	OrderID      uint      `gorm:"index" json:"order_id"`
	Action       string    `gorm:"size:100" json:"action"`
	Operator     string    `gorm:"size:50" json:"operator"`
	OperatorRole string    `gorm:"size:50" json:"operator_role"`
	Detail       string    `gorm:"type:text" json:"detail"`
	IP           string    `gorm:"size:50" json:"ip"`
	CreatedAt    time.Time `json:"created_at"`
}

type ExceptionReason struct {
	ID         uint      `gorm:"primaryKey" json:"id"`
	OrderID    uint      `gorm:"index" json:"order_id"`
	Type       string    `gorm:"size:50" json:"type"`
	Reason     string    `gorm:"type:text" json:"reason"`
	Detail     string    `gorm:"type:text" json:"detail"`
	RaisedBy   string    `gorm:"size:50" json:"raised_by"`
	RaisedAt   time.Time `json:"raised_at"`
	ResolvedAt *time.Time `json:"resolved_at"`
}

type ImportBatch struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	BatchNo     string    `gorm:"size:50;uniqueIndex" json:"batch_no"`
	FileName    string    `gorm:"size:255" json:"file_name"`
	TotalCount  int       `json:"total_count"`
	SuccessCount int      `json:"success_count"`
	FailCount    int      `json:"fail_count"`
	ImportedBy  string    `gorm:"size:50" json:"imported_by"`
	ImportedAt  time.Time `json:"imported_at"`
	Source      string    `gorm:"size:100" json:"source"`
}

type ImportResult struct {
	ID            uint   `gorm:"primaryKey" json:"id"`
	BatchNo       string `gorm:"size:50;index" json:"batch_no"`
	RowIndex      int    `json:"row_index"`
	OrderID       uint   `gorm:"index" json:"order_id"`
	OrderNo       string `gorm:"size:50" json:"order_no"`
	Title         string `gorm:"size:200" json:"title"`
	SKU           string `gorm:"size:100" json:"sku"`
	Quantity      int    `json:"quantity"`
	Reason        string `gorm:"type:text" json:"reason"`
	SourceType    string `gorm:"size:50" json:"source_type"`
	ItemBatchNo   string `gorm:"size:100" json:"item_batch_no"`
	OfflineLedger string `gorm:"size:200" json:"offline_ledger"`
	Description   string `gorm:"type:text" json:"description"`
	Success       bool   `json:"success"`
	Message       string `gorm:"type:text" json:"message"`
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
	Title         string `json:"title" binding:"required"`
	Description   string `json:"description"`
	SKU           string `json:"sku" binding:"required"`
	Quantity      int    `json:"quantity" binding:"required,ne=0"`
	Reason        string `json:"reason"`
	SourceType    string `json:"source_type"`
	BatchNo       string `json:"batch_no"`
	OfflineLedger string `json:"offline_ledger"`
}

type UpdateOrderRequest struct {
	Title         string `json:"title"`
	Description   string `json:"description"`
	SKU           string `json:"sku"`
	Quantity      int    `json:"quantity"`
	Reason        string `json:"reason"`
	SourceType    string `json:"source_type"`
	BatchNo       string `json:"batch_no"`
	OfflineLedger string `json:"offline_ledger"`
	Version       int    `json:"version" binding:"required"`
}

type ReviewRequest struct {
	Version int    `json:"version" binding:"required"`
	Remark  string `json:"remark"`
}

type ReturnRequest struct {
	Version      int    `json:"version" binding:"required"`
	ReasonType  string `json:"reason_type" binding:"required"`
	Reason       string `json:"reason" binding:"required"`
	Detail       string `json:"detail"`
}

type BatchImportItem struct {
	OrderNo       string `json:"order_no"`
	Title         string `json:"title"`
	SKU           string `json:"sku"`
	Quantity      int    `json:"quantity"`
	Reason        string `json:"reason"`
	SourceType    string `json:"source_type"`
	BatchNo       string `json:"batch_no"`
	OfflineLedger string `json:"offline_ledger"`
	Description   string `json:"description"`
}

type BatchImportRequest struct {
	FileName string              `json:"file_name"`
	Source string              `json:"source"`
	Items  []BatchImportItem `json:"items" binding:"required,min=1"`
}

type BatchProcessItem struct {
	ID         uint   `json:"id" binding:"required"`
	Version    int    `json:"version" binding:"required"`
	Action     string `json:"action" binding:"required"`
	Remark     string `json:"remark"`
	ReasonType string `json:"reason_type"`
	Reason     string `json:"reason"`
	Detail     string `json:"detail"`
}

type BatchProcessRequest struct {
	Items []BatchProcessItem `json:"items" binding:"required,min=1"`
}

type BatchProcessResult struct {
	ID      uint   `json:"id"`
	Success bool   `json:"success"`
	Message string `json:"message"`
}

type UploadAttachmentRequest struct {
	FileName     string `json:"file_name" binding:"required"`
	FileType     string `json:"file_type"`
	FileURL      string `json:"file_url" binding:"required"`
	EvidenceType string `json:"evidence_type"`
}

type DashboardStats struct {
	TotalCount        int64 `json:"total_count"`
	DraftCount      int64 `json:"draft_count"`
	SubmittedCount  int64 `json:"submitted_count"`
	ReviewingCount  int64 `json:"reviewing_count"`
	ReturnedCount   int64 `json:"returned_count"`
	RecheckingCount int64 `json:"rechecking_count"`
	ArchivedCount   int64 `json:"archived_count"`
	OverdueCount    int64 `json:"overdue_count"`
}
