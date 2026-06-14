package models

import "time"

const (
	RoleRegistrant = "器械追溯登记员"
	RoleAuditor    = "器械追溯审核主管"
	RoleReviewer   = "口腔连锁门诊复核负责人"
)

const (
	StatusDraft         = "待提交"
	StatusSubmitted     = "待核验"
	StatusReturned      = "已退回"
	StatusResubmitted   = "重新提交待核验"
	StatusAuditedPass   = "核验通过"
	StatusAuditedFail   = "核验不通过"
	StatusReviewed      = "复核通过"
	StatusRejected      = "复核退回"
	StatusArchived      = "已归档"
)

type User struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	Username  string    `gorm:"uniqueIndex;size:50;not null" json:"username"`
	Password  string    `gorm:"size:255;not null" json:"-"`
	RealName  string    `gorm:"size:50;not null" json:"realName"`
	Role      string    `gorm:"size:50;not null" json:"role"`
	CreatedAt time.Time `json:"createdAt"`
}

type TraceabilityOrder struct {
	ID                  uint      `gorm:"primaryKey" json:"id"`
	OrderNo             string    `gorm:"uniqueIndex;size:50;not null" json:"orderNo"`
	PatientName         string    `gorm:"size:50;not null" json:"patientName"`
	PatientID           string    `gorm:"size:50;not null" json:"patientID"`
	DeviceName          string    `gorm:"size:100;not null" json:"deviceName"`
	DeviceBatchNo       string    `gorm:"size:50;not null" json:"deviceBatchNo"`
	DeviceType          string    `gorm:"size:50;not null" json:"deviceType"`
	UsageDate           time.Time `json:"usageDate"`
	MaterialList        string    `gorm:"type:text" json:"materialList"`
	EvidenceURL         string    `gorm:"size:500" json:"evidenceURL"`
	Quantity            int       `gorm:"not null;default:1" json:"quantity"`
	ClinicName          string    `gorm:"size:100;not null" json:"clinicName"`
	Status              string    `gorm:"size:30;not null" json:"status"`
	RegistrantID        uint      `gorm:"not null" json:"registrantID"`
	RegistrantName      string    `gorm:"size:50;not null" json:"registrantName"`
	CurrentHandlerID    uint      `json:"currentHandlerID"`
	CurrentHandlerRole  string    `gorm:"size:50" json:"currentHandlerRole"`
	ReturnReason        string    `gorm:"type:text" json:"returnReason"`
	CorrectionReason    string    `gorm:"type:text" json:"correctionReason"`
	AbnormalReason      string    `gorm:"type:text" json:"abnormalReason"`
	AuditRemark         string    `gorm:"type:text" json:"auditRemark"`
	Version             int       `gorm:"not null;default:1" json:"version"`
	DueDate             time.Time `json:"dueDate"`
	CreatedAt           time.Time `json:"createdAt"`
	UpdatedAt           time.Time `json:"updatedAt"`
}

type Attachment struct {
	ID           uint      `gorm:"primaryKey" json:"id"`
	OrderID      uint      `gorm:"not null;index" json:"orderID"`
	FileName     string    `gorm:"size:255;not null" json:"fileName"`
	FileURL      string    `gorm:"size:500;not null" json:"fileURL"`
	UploaderID   uint      `gorm:"not null" json:"uploaderID"`
	UploaderName string    `gorm:"size:50;not null" json:"uploaderName"`
	CreatedAt    time.Time `json:"createdAt"`
	Type         string    `gorm:"size:30;not null" json:"type"`
}

type ProcessRecord struct {
	ID             uint      `gorm:"primaryKey" json:"id"`
	OrderID        uint      `gorm:"not null;index" json:"orderID"`
	HandlerID      uint      `gorm:"not null" json:"handlerID"`
	HandlerName    string    `gorm:"size:50;not null" json:"handlerName"`
	HandlerRole    string    `gorm:"size:50;not null" json:"handlerRole"`
	Action         string    `gorm:"size:30;not null" json:"action"`
	Remark         string    `gorm:"type:text" json:"remark"`
	ReturnReason   string    `gorm:"type:text" json:"returnReason"`
	EvidenceURL    string    `gorm:"size:500" json:"evidenceURL"`
	PreviousStatus string    `gorm:"size:30" json:"previousStatus"`
	CurrentStatus  string    `gorm:"size:30;not null" json:"currentStatus"`
	CreatedAt      time.Time `json:"createdAt"`
}

type AuditLog struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	OrderID   uint      `gorm:"not null;index" json:"orderID"`
	UserID    uint      `gorm:"not null" json:"userID"`
	UserName  string    `gorm:"size:50;not null" json:"userName"`
	Action    string    `gorm:"size:50;not null" json:"action"`
	Detail    string    `gorm:"type:text" json:"detail"`
	IPAddress string    `gorm:"size:50" json:"ipAddress"`
	CreatedAt time.Time `json:"createdAt"`
}

type AbnormalRecord struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	OrderID   uint      `gorm:"not null;index" json:"orderID"`
	Type      string    `gorm:"size:30;not null" json:"type"`
	Reason    string    `gorm:"type:text;not null" json:"reason"`
	CreatedAt time.Time `json:"createdAt"`
}
