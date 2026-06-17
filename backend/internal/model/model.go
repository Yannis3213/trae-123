package model

import (
	"time"
)

type User struct {
	ID        int       `gorm:"primaryKey" json:"id"`
	Username  string    `gorm:"unique;not null" json:"username"`
	Password  string    `gorm:"not null" json:"-"`
	Role      string    `gorm:"not null" json:"role"`
	Name      string    `gorm:"not null" json:"name"`
	CreatedAt time.Time `json:"createdAt"`
}

type AccountReview struct {
	ID                int       `gorm:"primaryKey" json:"id"`
	OrderNo           string    `gorm:"unique;not null" json:"orderNo"`
	CustomerName      string    `gorm:"not null" json:"customerName"`
	IDCard            string    `gorm:"not null" json:"idCard"`
	Priority          string    `gorm:"not null" json:"priority"`
	Status            string    `gorm:"not null;default:'pending'" json:"status"`
	Creator           string    `gorm:"not null" json:"creator"`
	CurrentHandler    string    `json:"currentHandler"`
	Deadline          time.Time `json:"deadline"`
	ResponsiblePerson string    `json:"responsiblePerson"`
	ExceptionTags     string    `gorm:"default:'[]'" json:"-"`
	ExceptionTagsArr  []string  `gorm:"-" json:"exceptionTags"`
	Version           int       `gorm:"not null;default:1" json:"version"`
	AuditRemark       string    `json:"auditRemark"`
	RejectReason      string    `json:"rejectReason"`
	ProcessingResult  string    `json:"processingResult"`
	ProcessingTime    *time.Time `json:"processingTime"`
	Processor         string    `json:"processor"`
	BatchID           int       `json:"batchId"`
	BatchNo           string    `json:"batchNo"`
	CreatedAt         time.Time `json:"createdAt"`
	UpdatedAt         time.Time `json:"updatedAt"`
}

type AccountMaterials struct {
	ID                 int       `gorm:"primaryKey" json:"id"`
	ReviewID           int       `gorm:"unique;not null" json:"reviewId"`
	IDCardFront        bool      `gorm:"default:false" json:"idCardFront"`
	IDCardBack         bool      `gorm:"default:false" json:"idCardBack"`
	BankCard           bool      `gorm:"default:false" json:"bankCard"`
	RiskAssessment     bool      `gorm:"default:false" json:"riskAssessment"`
	AccountApplication bool      `gorm:"default:false" json:"accountApplication"`
	CreatedAt          time.Time `json:"createdAt"`
	UpdatedAt          time.Time `json:"updatedAt"`
}

type ImageMaterials struct {
	ID                int       `gorm:"primaryKey" json:"id"`
	ReviewID          int       `gorm:"unique;not null" json:"reviewId"`
	SignaturePhoto    bool      `gorm:"default:false" json:"signaturePhoto"`
	ScenePhoto        bool      `gorm:"default:false" json:"scenePhoto"`
	IDCardHoldPhoto   bool      `gorm:"default:false" json:"idCardHoldPhoto"`
	BankCardHoldPhoto bool      `gorm:"default:false" json:"bankCardHoldPhoto"`
	CreatedAt         time.Time `json:"createdAt"`
	UpdatedAt         time.Time `json:"updatedAt"`
}

type ReviewArchive struct {
	ID            int       `gorm:"primaryKey" json:"id"`
	ReviewID      int       `gorm:"unique;not null" json:"reviewId"`
	ReviewOpinion string    `json:"reviewOpinion"`
	ArchiveStatus string    `gorm:"default:'pending'" json:"archiveStatus"`
	ArchiveNumber string    `json:"archiveNumber"`
	ArchiveLocation string  `json:"archiveLocation"`
	Reviewer      string    `json:"reviewer"`
	ReviewTime    *time.Time `json:"reviewTime"`
	CreatedAt     time.Time `json:"createdAt"`
	UpdatedAt     time.Time `json:"updatedAt"`
}

type Attachment struct {
	ID         int       `gorm:"primaryKey" json:"id"`
	ReviewID   int       `gorm:"not null" json:"reviewId"`
	Name       string    `gorm:"not null" json:"name"`
	Type       string    `gorm:"not null" json:"type"`
	Size       int64     `gorm:"default:0" json:"size"`
	UploadedBy string    `gorm:"not null" json:"uploadedBy"`
	UploadedAt time.Time `gorm:"not null" json:"uploadedAt"`
	URL        string    `gorm:"not null" json:"url"`
	Category   string    `gorm:"not null" json:"category"`
	CreatedAt  time.Time `json:"createdAt"`
}

type AuditLog struct {
	ID            int       `gorm:"primaryKey" json:"id"`
	ReviewID      int       `gorm:"not null" json:"reviewId"`
	Operator      string    `gorm:"not null" json:"operator"`
	OperatorRole  string    `json:"operatorRole"`
	Operation     string    `gorm:"not null" json:"operation"`
	OldStatus     string    `json:"oldStatus"`
	NewStatus     string    `json:"newStatus"`
	Remark        string    `json:"remark"`
	IPAddress     string    `json:"ipAddress"`
	CreatedAt     time.Time `json:"createdAt"`
}

type BatchImport struct {
	ID           int       `gorm:"primaryKey" json:"id"`
	BatchNo      string    `gorm:"unique;not null" json:"batchNo"`
	FileName     string    `gorm:"not null" json:"fileName"`
	TotalCount   int       `gorm:"default:0" json:"totalCount"`
	SuccessCount int       `gorm:"default:0" json:"successCount"`
	FailCount    int       `gorm:"default:0" json:"failCount"`
	Operator     string    `gorm:"not null" json:"operator"`
	Status       string    `gorm:"default:'completed'" json:"status"`
	FailDetails  string    `json:"-"`
	FailDetailsArr []FailDetail `gorm:"-" json:"failDetails"`
	CreatedAt    time.Time `json:"createdAt"`
}

type FailDetail struct {
	Row        int    `json:"row"`
	Content    string `json:"content"`
	Reason     string `json:"reason"`
	ErrorCode  int    `json:"errorCode"`
}
