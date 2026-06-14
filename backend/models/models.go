package models

import (
	"time"

	"gorm.io/gorm"
)

const (
	RoleRegistrar = "registrar"
	RoleAuditor   = "auditor"
	RoleReviewer  = "reviewer"

	StatusPending  = "待审核"
	StatusApproved = "审核通过"
	StatusSynced   = "已同步"
	StatusReturned = "已退回"

	WarningNormal  = "normal"
	WarningNearDue = "neardue"
	WarningOverdue = "overdue"
)

type SettlementOrder struct {
	ID            uint           `gorm:"primaryKey" json:"id"`
	OrderNo       string         `gorm:"uniqueIndex;size:64" json:"orderNo"`
	LeaderID      uint           `json:"leaderId"`
	LeaderName    string         `gorm:"size:64" json:"leaderName"`
	LeaderPhone   string         `gorm:"size:32" json:"leaderPhone"`
	CommunityName string         `gorm:"size:128" json:"communityName"`
	City          string         `gorm:"size:32" json:"city"`
	Period        string         `gorm:"size:32" json:"period"`
	TotalAmount   float64        `json:"totalAmount"`
	Commission    float64        `json:"commission"`
	Status        string         `gorm:"size:32;index" json:"status"`
	CurrentNode   string         `gorm:"size:32" json:"currentNode"`
	HandlerID     uint           `json:"handlerId"`
	HandlerName   string         `gorm:"size:64" json:"handlerName"`
	RegistrarID   uint           `json:"registrarId"`
	RegistrarName string         `gorm:"size:64" json:"registrarName"`
	AuditorID     uint           `json:"auditorId"`
	AuditorName   string         `gorm:"size:64" json:"auditorName"`
	ReviewerID    uint           `json:"reviewerId"`
	ReviewerName  string         `gorm:"size:64" json:"reviewerName"`
	DueDate       time.Time      `json:"dueDate"`
	WarningLevel  string         `gorm:"size:16" json:"warningLevel"`
	Version       int            `gorm:"default:1" json:"version"`
	AuditTime     *time.Time     `json:"auditTime"`
	ReviewTime    *time.Time     `json:"reviewTime"`
	SyncTime      *time.Time     `json:"syncTime"`
	Remark        string         `gorm:"size:512" json:"remark"`
	CreatedAt     time.Time      `json:"createdAt"`
	UpdatedAt     time.Time      `json:"updatedAt"`
	DeletedAt     gorm.DeletedAt `gorm:"index" json:"-"`

	Attachments      []Attachment      `gorm:"foreignKey:OrderID" json:"attachments,omitempty"`
	ProcessRecords   []ProcessRecord   `gorm:"foreignKey:OrderID" json:"processRecords,omitempty"`
	AuditNotes       []AuditNote       `gorm:"foreignKey:OrderID" json:"auditNotes,omitempty"`
	ExceptionReasons []ExceptionReason `gorm:"foreignKey:OrderID" json:"exceptionReasons,omitempty"`
}

type GroupLeader struct {
	ID            uint           `gorm:"primaryKey" json:"id"`
	LeaderName    string         `gorm:"size:64" json:"leaderName"`
	LeaderPhone   string         `gorm:"size:32;uniqueIndex" json:"leaderPhone"`
	CommunityName string         `gorm:"size:128" json:"communityName"`
	City          string         `gorm:"size:32" json:"city"`
	Status        string         `gorm:"size:16;default:active" json:"status"`
	CreatedAt     time.Time      `json:"createdAt"`
	UpdatedAt     time.Time      `json:"updatedAt"`
	DeletedAt     gorm.DeletedAt `gorm:"index" json:"-"`
}

type Attachment struct {
	ID         uint           `gorm:"primaryKey" json:"id"`
	OrderID    uint           `gorm:"index" json:"orderId"`
	FileName   string         `gorm:"size:255" json:"fileName"`
	FileType   string         `gorm:"size:32" json:"fileType"`
	FileSize   int64          `json:"fileSize"`
	FileURL    string         `gorm:"size:512" json:"fileUrl"`
	Category   string         `gorm:"size:32" json:"category"`
	UploaderID uint           `json:"uploaderId"`
	Uploader   string         `gorm:"size:64" json:"uploader"`
	CreatedAt  time.Time      `json:"createdAt"`
	DeletedAt  gorm.DeletedAt `gorm:"index" json:"-"`
}

type ProcessRecord struct {
	ID           uint      `gorm:"primaryKey" json:"id"`
	OrderID      uint      `gorm:"index" json:"orderId"`
	Node         string    `gorm:"size:32" json:"node"`
	Action       string    `gorm:"size:32" json:"action"`
	FromStatus   string    `gorm:"size:32" json:"fromStatus"`
	ToStatus     string    `gorm:"size:32" json:"toStatus"`
	OperatorID   uint      `json:"operatorId"`
	Operator     string    `gorm:"size:64" json:"operator"`
	OperatorRole string    `gorm:"size:32" json:"operatorRole"`
	Remark       string    `gorm:"size:512" json:"remark"`
	CreatedAt    time.Time `json:"createdAt"`
}

type AuditNote struct {
	ID         uint      `gorm:"primaryKey" json:"id"`
	OrderID    uint      `gorm:"index" json:"orderId"`
	NoteType   string    `gorm:"size:32" json:"noteType"`
	Content    string    `gorm:"size:1024" json:"content"`
	OperatorID uint      `json:"operatorId"`
	Operator   string    `gorm:"size:64" json:"operator"`
	CreatedAt  time.Time `json:"createdAt"`
}

type ExceptionReason struct {
	ID            uint       `gorm:"primaryKey" json:"id"`
	OrderID       uint       `gorm:"index" json:"orderId"`
	ReasonType    string     `gorm:"size:32" json:"reasonType"`
	Reason        string     `gorm:"size:512" json:"reason"`
	Node          string     `gorm:"size:32" json:"node"`
	OperatorID    uint       `json:"operatorId"`
	Operator      string     `gorm:"size:64" json:"operator"`
	IsResolved    bool       `gorm:"default:false" json:"isResolved"`
	ResolvedAt    *time.Time `json:"resolvedAt"`
	ResolveRemark string     `gorm:"size:512" json:"resolveRemark"`
	CreatedAt     time.Time  `json:"createdAt"`
}

type User struct {
	ID       uint   `gorm:"primaryKey" json:"id"`
	Username string `gorm:"size:64;uniqueIndex" json:"username"`
	RealName string `gorm:"size:64" json:"realName"`
	Role     string `gorm:"size:32;index" json:"role"`
	Phone    string `gorm:"size:32" json:"phone"`
	City     string `gorm:"size:32" json:"city"`
}

func Migrate(db *gorm.DB) {
	db.AutoMigrate(
		&GroupLeader{},
		&SettlementOrder{},
		&Attachment{},
		&ProcessRecord{},
		&AuditNote{},
		&ExceptionReason{},
		&User{},
	)
}
