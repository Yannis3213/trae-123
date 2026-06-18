package config

import "time"

const (
	ServerPort     = ":8004"
	DatabasePath   = "./data/deviation.db"
	JWTSecret      = "deviation-processing-secret-2026"
	TokenExpire    = 24 * time.Hour
	FrontendURL    = "http://localhost:3004"
)

var CORSWhitelist = []string{
	"http://localhost:3004",
	"http://127.0.0.1:3004",
}

const (
	RoleTradingSpecialist = "trading_specialist"
	RoleRiskManager       = "risk_manager"
	RoleAccountManager    = "account_manager"
)

const (
	StatusPending   = "待接单"
	StatusAccepted  = "已接单"
	StatusApproved  = "验收通过"
)

const (
	RecordTypeNormal        = "正常"
	RecordTypeMissing       = "缺材料"
	RecordTypeOverdue       = "逾期"
	RecordTypeReturned      = "退回补正"
	RecordTypeStatusConflict = "状态冲突"
)

const (
	WarningLevelHigh   = "高"
	WarningLevelMedium = "中"
	WarningLevelLow    = "低"
)
