package handlers

import (
	"adjustment-system/config"
	"adjustment-system/database"
	"adjustment-system/models"
	"adjustment-system/utils"
	"time"

	"github.com/gin-gonic/gin"
)

func GetDashboardStats(c *gin.Context) {
	var stats models.DashboardStats

	database.DB.Model(&models.AdjustmentOrder{}).Count(&stats.TotalCount)
	database.DB.Model(&models.AdjustmentOrder{}).Where("status = ?", config.StatusDraft).Count(&stats.DraftCount)
	database.DB.Model(&models.AdjustmentOrder{}).Where("status = ?", config.StatusSubmitted).Count(&stats.SubmittedCount)
	database.DB.Model(&models.AdjustmentOrder{}).Where("status = ?", config.StatusReviewing).Count(&stats.ReviewingCount)
	database.DB.Model(&models.AdjustmentOrder{}).Where("status = ?", config.StatusReturned).Count(&stats.ReturnedCount)
	database.DB.Model(&models.AdjustmentOrder{}).Where("status = ?", config.StatusRechecking).Count(&stats.RecheckingCount)
	database.DB.Model(&models.AdjustmentOrder{}).Where("status = ?", config.StatusArchived).Count(&stats.ArchivedCount)

	now := time.Now()
	var overdueCount int64
	database.DB.Model(&models.AdjustmentOrder{}).
		Where("deadline_at < ? AND status NOT IN ?", now, []string{config.StatusArchived, config.StatusDraft}).
		Count(&overdueCount)
	stats.OverdueCount = overdueCount

	utils.Success(c, stats)
}
