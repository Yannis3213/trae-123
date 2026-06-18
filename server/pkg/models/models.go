package models

import "time"

type User struct {
	ID        int64     `json:"id" gorm:"primaryKey"`
	Username  string    `json:"username" gorm:"uniqueIndex;size:50;not null"`
	Password  string    `json:"-" gorm:"size:255;not null"`
	Name      string    `json:"name" gorm:"size:50;not null"`
	Role      string    `json:"role" gorm:"size:30;not null"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

type DeviationOrder struct {
	ID              int64     `json:"id" gorm:"primaryKey"`
	OrderNo         string    `json:"order_no" gorm:"uniqueIndex;size:50;not null"`
	Title           string    `json:"title" gorm:"size:200;not null"`
	CustomerName    string    `json:"customer_name" gorm:"size:100;not null"`
	DeviationAmount float64   `json:"deviation_amount"`
	DeviationRate   float64   `json:"deviation_rate"`
	RecordType      string    `json:"record_type" gorm:"size:20;not null"`
	Status          string    `json:"status" gorm:"size:20;not null"`
	WarningLevel    string    `json:"warning_level" gorm:"size:10;not null"`
	ResponsibleID   int64     `json:"responsible_id"`
	ResponsibleName string    `json:"responsible_name" gorm:"size:50"`
	DueDate         time.Time `json:"due_date"`
	ProcessingOpinion string  `json:"processing_opinion" gorm:"type:text"`
	AuditRemark     string    `json:"audit_remark" gorm:"type:text"`
	FailureReason   string    `json:"failure_reason" gorm:"type:text"`
	BatchID         *int64    `json:"batch_id"`
	CreatedAt       time.Time `json:"created_at"`
	UpdatedAt       time.Time `json:"updated_at"`
}

type DeviationAttachment struct {
	ID         int64     `json:"id" gorm:"primaryKey"`
	OrderID    int64     `json:"order_id" gorm:"index;not null"`
	FileName   string    `json:"file_name" gorm:"size:255;not null"`
	FileType   string    `json:"file_type" gorm:"size:50"`
	FileSize   int64     `json:"file_size"`
	FileURL    string    `json:"file_url" gorm:"size:500"`
	UploaderID int64     `json:"uploader_id"`
	UploadedAt time.Time `json:"uploaded_at"`
}

type ProcessingTrajectory struct {
	ID            int64     `json:"id" gorm:"primaryKey"`
	OrderID       int64     `json:"order_id" gorm:"index;not null"`
	OperatorID    int64     `json:"operator_id"`
	OperatorName  string    `json:"operator_name" gorm:"size:50"`
	Action        string    `json:"action" gorm:"size:50;not null"`
	FromStatus    string    `json:"from_status" gorm:"size:20"`
	ToStatus      string    `json:"to_status" gorm:"size:20"`
	Remark        string    `json:"remark" gorm:"type:text"`
	OperatedAt    time.Time `json:"operated_at"`
}

type BatchOperation struct {
	ID            int64     `json:"id" gorm:"primaryKey"`
	BatchNo       string    `json:"batch_no" gorm:"uniqueIndex;size:50;not null"`
	OperatorID    int64     `json:"operator_id"`
	OperatorName  string    `json:"operator_name" gorm:"size:50"`
	Action        string    `json:"action" gorm:"size:50;not null"`
	TotalCount    int       `json:"total_count"`
	SuccessCount  int       `json:"success_count"`
	FailCount     int       `json:"fail_count"`
	CreatedAt     time.Time `json:"created_at"`
}

type BatchResult struct {
	ID            int64     `json:"id" gorm:"primaryKey"`
	BatchID       int64     `json:"batch_id" gorm:"index;not null"`
	OrderID       int64     `json:"order_id" gorm:"index;not null"`
	OrderNo       string    `json:"order_no" gorm:"size:50"`
	Success       bool      `json:"success"`
	ErrorMessage  string    `json:"error_message" gorm:"type:text"`
	ProcessedAt   time.Time `json:"processed_at"`
}

type DeviationWarning struct {
	ID          int64     `json:"id" gorm:"primaryKey"`
	OrderID     int64     `json:"order_id" gorm:"index"`
	WarningType string    `json:"warning_type" gorm:"size:50;not null"`
	Content     string    `json:"content" gorm:"type:text;not null"`
	Level       string    `json:"level" gorm:"size:10;not null"`
	EvidenceURL string    `json:"evidence_url" gorm:"size:500"`
	CreatedAt   time.Time `json:"created_at"`
}

type ElectricityReview struct {
	ID            int64     `json:"id" gorm:"primaryKey"`
	OrderID       int64     `json:"order_id" gorm:"index"`
	CustomerName  string    `json:"customer_name" gorm:"size:100;not null"`
	ReviewMonth   string    `json:"review_month" gorm:"size:20;not null"`
	ActualUsage   float64   `json:"actual_usage"`
	ForecastUsage float64   `json:"forecast_usage"`
	Deviation     float64   `json:"deviation"`
	Analysis      string    `json:"analysis" gorm:"type:text"`
	EvidenceURL   string    `json:"evidence_url" gorm:"size:500"`
	CreatedAt     time.Time `json:"created_at"`
}

type CompensationConfirmation struct {
	ID              int64     `json:"id" gorm:"primaryKey"`
	OrderID         int64     `json:"order_id" gorm:"index"`
	CustomerName    string    `json:"customer_name" gorm:"size:100;not null"`
	CompensationAmount float64 `json:"compensation_amount"`
	ConfirmationStatus string `json:"confirmation_status" gorm:"size:20"`
	EvidenceURL     string    `json:"evidence_url" gorm:"size:500"`
	ConfirmedAt     *time.Time `json:"confirmed_at"`
	CreatedAt       time.Time `json:"created_at"`
}

type ExceptionLog struct {
	ID          int64     `json:"id" gorm:"primaryKey"`
	OrderID     int64     `json:"order_id" gorm:"index"`
	LogType     string    `json:"log_type" gorm:"size:50;not null"`
	Content     string    `json:"content" gorm:"type:text;not null"`
	OperatorID  int64     `json:"operator_id"`
	CreatedAt   time.Time `json:"created_at"`
}
