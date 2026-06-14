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
