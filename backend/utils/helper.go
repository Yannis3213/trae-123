package utils

import (
	"fmt"
	"time"

	"github.com/google/uuid"
)

func GenerateOrderNo() string {
	now := time.Now()
	return fmt.Sprintf("AO%s%06d", now.Format("20060102150405"), uuid.New().ID()%1000000)
}

func GenerateBatchNo() string {
	now := time.Now()
	return fmt.Sprintf("BATCH%s%06d", now.Format("20060102150405"), uuid.New().ID()%1000000)
}

func ContainsString(slice []string, item string) bool {
	for _, s := range slice {
		if s == item {
			return true
		}
	}
	return false
}

func IsOverdue(deadline *time.Time) bool {
	if deadline == nil {
		return false
	}
	return time.Now().After(*deadline)
}
