package utils

import (
	"fmt"
	"strconv"
	"strings"
	"time"
	"traceability-backend/models"

	"gorm.io/gorm"
)

func GenerateOrderNo(db *gorm.DB) (string, error) {
	now := time.Now()
	yearMonth := now.Format("200601")
	prefix := fmt.Sprintf("QXZS-%s-", yearMonth)

	var maxOrder models.TraceabilityOrder
	result := db.Where("order_no LIKE ?", prefix+"%").
		Order("order_no DESC").
		First(&maxOrder)

	var seq int
	if result.Error == gorm.ErrRecordNotFound {
		seq = 1
	} else if result.Error != nil {
		return "", result.Error
	} else {
		parts := strings.Split(maxOrder.OrderNo, "-")
		if len(parts) >= 3 {
			seqStr := parts[len(parts)-1]
			seq, _ = strconv.Atoi(seqStr)
			seq++
		} else {
			seq = 1
		}
	}

	return fmt.Sprintf("%s%03d", prefix, seq), nil
}

func GenerateDueDate(usageDate time.Time) time.Time {
	return usageDate.AddDate(0, 0, 7)
}

func GenerateDueDateDefault() time.Time {
	return time.Now().AddDate(0, 0, 7)
}
