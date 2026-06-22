package models

import (
	"time"
)

type Role string

const (
	RoleCustomerService Role = "customer_service"
	RoleDispatcher      Role = "dispatcher"
	RoleOperationsMgr   Role = "operations_manager"
)

type OrderStatus string

const (
	StatusDraft      OrderStatus = "草稿"
	StatusPending    OrderStatus = "待复核"
	StatusArchived   OrderStatus = "已归档"
)

type User struct {
	ID           uint      `gorm:"primaryKey" json:"id"`
	Username     string    `gorm:"uniqueIndex;size:64;not null" json:"username"`
	Password     string    `gorm:"size:256;not null" json:"-"`
	RealName     string    `gorm:"size:64;not null" json:"realName"`
	Role         Role      `gorm:"size:32;not null" json:"role"`
	Department   string    `gorm:"size:64" json:"department"`
	Phone        string    `gorm:"size:32" json:"phone"`
	IsActive     bool      `gorm:"default:true" json:"isActive"`
	CreatedAt    time.Time `json:"createdAt"`
	UpdatedAt    time.Time `json:"updatedAt"`
}

type ShippingOrder struct {
	ID              uint        `gorm:"primaryKey" json:"id"`
	OrderNo         string      `gorm:"uniqueIndex;size:32;not null" json:"orderNo"`
	Version         int         `gorm:"default:1;not null" json:"version"`
	CurrentStatus   OrderStatus `gorm:"size:16;not null" json:"currentStatus"`
	CurrentHandler  string      `gorm:"size:64" json:"currentHandler"`
	AuditRemark     string      `gorm:"size:512" json:"auditRemark"`
	IsSupplement    bool        `gorm:"default:false" json:"isSupplement"`
	OriginalOrderID *uint       `gorm:"index" json:"originalOrderId,omitempty"`
	OrderDate       string      `gorm:"size:16" json:"orderDate"`
	CustomerName    string      `gorm:"size:128" json:"customerName"`
	CustomerContact string      `gorm:"size:32" json:"customerContact"`
	CustomerPhone   string      `gorm:"size:32" json:"customerPhone"`
	GoodsName       string      `gorm:"size:128" json:"goodsName"`
	GoodsWeight     string      `gorm:"size:32" json:"goodsWeight"`
	GoodsVolume     string      `gorm:"size:32" json:"goodsVolume"`
	GoodsQuantity   int         `gorm:"default:0" json:"goodsQuantity"`
	ShipFrom        string      `gorm:"size:256" json:"shipFrom"`
	ShipTo          string      `gorm:"size:256" json:"shipTo"`
	PlanShipDate    string      `gorm:"size:16" json:"planShipDate"`
	PlanArriveDate  string      `gorm:"size:16" json:"planArriveDate"`
	FreightFee      string      `gorm:"size:32" json:"freightFee"`
	PaymentMethod   string      `gorm:"size:32" json:"paymentMethod"`
	DelegateRemark  string      `gorm:"size:512" json:"delegateRemark"`
	VehiclePlate    string      `gorm:"size:32" json:"vehiclePlate"`
	DriverName      string      `gorm:"size:64" json:"driverName"`
	DriverPhone     string      `gorm:"size:32" json:"driverPhone"`
	VehicleType     string      `gorm:"size:64" json:"vehicleType"`
	LoadWeight      string      `gorm:"size:32" json:"loadWeight"`
	DispatchDate    string      `gorm:"size:16" json:"dispatchDate"`
	DispatchRemark  string      `gorm:"size:512" json:"dispatchRemark"`
	ActualShipDate  string      `gorm:"size:16" json:"actualShipDate"`
	ActualArriveDate string     `gorm:"size:16" json:"actualArriveDate"`
	SignDate        string      `gorm:"size:16" json:"signDate"`
	SignPerson      string      `gorm:"size:64" json:"signPerson"`
	SignPhone       string      `gorm:"size:32" json:"signPhone"`
	SignStatus      string      `gorm:"size:32" json:"signStatus"`
	SignImage       string      `gorm:"size:256" json:"signImage"`
	SignRemark      string      `gorm:"size:512" json:"signRemark"`
	ReceiptNo       string      `gorm:"size:64" json:"receiptNo"`
	ReceiptStatus   string      `gorm:"size:32" json:"receiptStatus"`
	CreatedBy       string      `gorm:"size:64;not null" json:"createdBy"`
	CreatedByName   string      `gorm:"size:64" json:"createdByName"`
	CreatedAt       time.Time   `json:"createdAt"`
	UpdatedAt       time.Time   `json:"updatedAt"`
}

type AuditLog struct {
	ID            uint        `gorm:"primaryKey" json:"id"`
	OrderID       uint        `gorm:"index;not null" json:"orderId"`
	OrderNo       string      `gorm:"size:32;not null" json:"orderNo"`
	OperatorID    uint        `gorm:"not null" json:"operatorId"`
	OperatorName  string      `gorm:"size:64;not null" json:"operatorName"`
	OperatorRole  Role        `gorm:"size:32;not null" json:"operatorRole"`
	Action        string      `gorm:"size:64;not null" json:"action"`
	PrevStatus    OrderStatus `gorm:"size:16" json:"prevStatus"`
	CurrStatus    OrderStatus `gorm:"size:16" json:"currStatus"`
	PrevHandler   string      `gorm:"size:64" json:"prevHandler"`
	CurrHandler   string      `gorm:"size:64" json:"currHandler"`
	PrevVersion   int         `gorm:"default:0" json:"prevVersion"`
	CurrVersion   int         `gorm:"default:0" json:"currVersion"`
	FailureReason string      `gorm:"size:512" json:"failureReason"`
	AuditRemark   string      `gorm:"size:512" json:"auditRemark"`
	FieldChanges  string      `gorm:"type:text" json:"fieldChanges"`
	Timestamp     time.Time   `gorm:"index;not null" json:"timestamp"`
}

type BatchResult struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	BatchNo     string    `gorm:"uniqueIndex;size:32;not null" json:"batchNo"`
	OperatorID  uint      `gorm:"not null" json:"operatorId"`
	OperatorName string   `gorm:"size:64;not null" json:"operatorName"`
	TotalCount  int       `gorm:"default:0" json:"totalCount"`
	SuccessCount int      `gorm:"default:0" json:"successCount"`
	FailCount   int       `gorm:"default:0" json:"failCount"`
	ActionType  string    `gorm:"size:64;not null" json:"actionType"`
	CreatedAt   time.Time `json:"createdAt"`
}

type BatchDetail struct {
	ID           uint      `gorm:"primaryKey" json:"id"`
	BatchID      uint      `gorm:"index;not null" json:"batchId"`
	OrderID      uint      `gorm:"index;not null" json:"orderId"`
	OrderNo      string    `gorm:"size:32;not null" json:"orderNo"`
	Success      bool      `gorm:"default:false" json:"success"`
	FailureReason string    `gorm:"size:512" json:"failureReason"`
	CreatedAt    time.Time `json:"createdAt"`
}
