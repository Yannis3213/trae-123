package utils

import (
	"fmt"
	"settlement-system/models"
	"sync/atomic"
	"time"
)

var orderCounter uint64

func GenerateOrderNo(period string) string {
	now := time.Now()
	counter := atomic.AddUint64(&orderCounter, 1)
	return fmt.Sprintf("JS%s%04d%02d%02d%06d%04d",
		period,
		now.Year(), now.Month(), now.Day(),
		now.Unix()%1000000,
		counter%10000)
}

func CalculateWarningLevel(dueDate time.Time) string {
	now := time.Now()
	diff := dueDate.Sub(now)
	days := diff.Hours() / 24

	if days < 0 {
		return models.WarningOverdue
	} else if days <= 3 {
		return models.WarningNearDue
	}
	return models.WarningNormal
}

func UpdateWarningLevels() error {
	var orders []models.SettlementOrder
	DB.Where("status != ?", models.StatusSynced).Find(&orders)

	for _, order := range orders {
		newLevel := CalculateWarningLevel(order.DueDate)
		if newLevel != order.WarningLevel {
			DB.Model(&order).Update("warning_level", newLevel)
		}
	}
	return nil
}

type ValidationContext struct {
	Role         string
	UserID       uint
	UserName     string
	Order        *models.SettlementOrder
	Version      int
	ExpectNode   string
	ExpectStatus []string
	CheckHandler bool
	CheckOverdue bool
	CheckVersion bool
}

type ValidationResult struct {
	Pass    bool
	Code    int
	Message string
	Type    string
}

var (
	ValidateTypeVersion    = "version_conflict"
	ValidateTypeHandler    = "handler_mismatch"
	ValidateTypeNode       = "node_mismatch"
	ValidateTypeStatus     = "status_mismatch"
	ValidateTypeOverdue    = "overdue_blocked"
	ValidateTypeEvidence   = "evidence_missing"
	ValidateTypePermission = "permission_denied"
)

func ValidateOrderAccess(ctx ValidationContext) ValidationResult {
	if ctx.Order == nil {
		return ValidationResult{Pass: false, Code: 404, Message: "结算单不存在", Type: ValidateTypePermission}
	}

	if ctx.CheckVersion {
		if ctx.Version <= 0 {
			return ValidationResult{
				Pass:    false,
				Code:    400,
				Message: "版本号缺失或无效，所有写操作必须携带当前结算单版本号",
				Type:    ValidateTypeVersion,
			}
		}
		if ctx.Order.Version != ctx.Version {
			return ValidationResult{
				Pass:    false,
				Code:    409,
				Message: fmt.Sprintf("版本冲突：当前版本 v%d，请求版本 v%d，数据可能已被他人修改", ctx.Order.Version, ctx.Version),
				Type:    ValidateTypeVersion,
			}
		}
	} else if ctx.Version > 0 && ctx.Order.Version != ctx.Version {
		return ValidationResult{
			Pass:    false,
			Code:    409,
			Message: fmt.Sprintf("版本冲突：当前版本 v%d，请求版本 v%d，数据可能已被他人修改", ctx.Order.Version, ctx.Version),
			Type:    ValidateTypeVersion,
		}
	}

	if ctx.ExpectNode != "" && ctx.Order.CurrentNode != ctx.ExpectNode {
		return ValidationResult{
			Pass:    false,
			Code:    400,
			Message: fmt.Sprintf("节点不匹配：当前在「%s」环节，需要在「%s」环节操作", NodeName(ctx.Order.CurrentNode), NodeName(ctx.ExpectNode)),
			Type:    ValidateTypeNode,
		}
	}

	if len(ctx.ExpectStatus) > 0 {
		found := false
		for _, s := range ctx.ExpectStatus {
			if ctx.Order.Status == s {
				found = true
				break
			}
		}
		if !found {
			return ValidationResult{
				Pass:    false,
				Code:    400,
				Message: fmt.Sprintf("状态不匹配：当前状态为「%s」，需要在状态 %v 下操作", ctx.Order.Status, ctx.ExpectStatus),
				Type:    ValidateTypeStatus,
			}
		}
	}

	if ctx.CheckHandler && ctx.Order.HandlerID != ctx.UserID {
		return ValidationResult{
			Pass:    false,
			Code:    403,
			Message: fmt.Sprintf("非当前处理人，无权办理此结算单（当前处理人：%s，ID=%d）", ctx.Order.HandlerName, ctx.Order.HandlerID),
			Type:    ValidateTypeHandler,
		}
	}

	if ctx.CheckOverdue {
		wl := CalculateWarningLevel(ctx.Order.DueDate)
		if wl == models.WarningOverdue {
			days := int(time.Until(ctx.Order.DueDate).Hours()/24) * -1
			return ValidationResult{
				Pass:    false,
				Code:    400,
				Message: fmt.Sprintf("订单已逾期%d天，请先到详情页处理逾期原因后再推进", days),
				Type:    ValidateTypeOverdue,
			}
		}
	}

	return ValidationResult{Pass: true}
}

func NodeName(node string) string {
	names := map[string]string{
		"registration": "登记",
		"verification": "核验",
		"review":       "复核",
		"archive":      "归档",
	}
	if n, ok := names[node]; ok {
		return n
	}
	return node
}

func RoleName(role string) string {
	names := map[string]string{
		"registrar": "登记员",
		"auditor":   "审核主管",
		"reviewer":  "复核负责人",
	}
	if n, ok := names[role]; ok {
		return n
	}
	return role
}
