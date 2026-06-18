package handlers

import (
	"net/http"
	"strconv"
	"time"
	"trae-123/server/config"
	"trae-123/server/pkg/database"
	"trae-123/server/pkg/middleware"
	"trae-123/server/pkg/models"

	"github.com/gin-gonic/gin"
)

type OrderListQuery struct {
	Page        int    `form:"page,default=1"`
	PageSize    int    `form:"page_size,default=10"`
	Status      string `form:"status"`
	RecordType  string `form:"record_type"`
	WarningLevel string `form:"warning_level"`
	Keyword     string `form:"keyword"`
}

type OrderListResponse struct {
	Total int64               `json:"total"`
	List  []models.DeviationOrder `json:"list"`
}

func GetOrderList(c *gin.Context) {
	var query OrderListQuery
	if err := c.ShouldBindQuery(&query); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误"})
		return
	}

	user := middleware.GetCurrentUser(c)

	db := database.DB.Model(&models.DeviationOrder{})

	if user.Role != config.RoleRiskManager {
		db = db.Where("responsible_id = ?", user.UserID)
	}

	if query.Status != "" {
		db = db.Where("status = ?", query.Status)
	}
	if query.RecordType != "" {
		db = db.Where("record_type = ?", query.RecordType)
	}
	if query.WarningLevel != "" {
		db = db.Where("warning_level = ?", query.WarningLevel)
	}
	if query.Keyword != "" {
		db = db.Where("order_no LIKE ? OR title LIKE ? OR customer_name LIKE ?",
			"%"+query.Keyword+"%", "%"+query.Keyword+"%", "%"+query.Keyword+"%")
	}

	var total int64
	db.Count(&total)

	var orders []models.DeviationOrder
	offset := (query.Page - 1) * query.PageSize
	db.Order("created_at DESC").Offset(offset).Limit(query.PageSize).Find(&orders)

	c.JSON(http.StatusOK, OrderListResponse{
		Total: total,
		List:  orders,
	})
}

func GetOrderDetail(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID格式错误"})
		return
	}

	user := middleware.GetCurrentUser(c)

	var order models.DeviationOrder
	if err := database.DB.First(&order, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "订单不存在"})
		return
	}

	if user.Role != config.RoleRiskManager && order.ResponsibleID != user.UserID {
		c.JSON(http.StatusForbidden, gin.H{"error": "无权限查看该订单"})
		return
	}

	c.JSON(http.StatusOK, order)
}

type UpdateStatusRequest struct {
	Status            string `json:"status" binding:"required"`
	ProcessingOpinion string `json:"processing_opinion"`
	AuditRemark       string `json:"audit_remark"`
	FailureReason     string `json:"failure_reason"`
}

func validateStatusTransition(from, to, role string) bool {
	validTransitions := map[string]map[string][]string{
		config.StatusPending: {
			config.StatusAccepted: {config.RoleTradingSpecialist, config.RoleRiskManager},
		},
		config.StatusAccepted: {
			config.StatusApproved: {config.RoleRiskManager},
		},
	}

	if transitions, ok := validTransitions[from]; ok {
		if allowedRoles, ok := transitions[to]; ok {
			for _, r := range allowedRoles {
				if r == role {
					return true
				}
			}
		}
	}
	return false
}

func UpdateOrderStatus(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID格式错误"})
		return
	}

	var req UpdateStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误"})
		return
	}

	user := middleware.GetCurrentUser(c)

	tx := database.DB.Begin()
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
		}
	}()

	var order models.DeviationOrder
	if err := tx.First(&order, id).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusNotFound, gin.H{"error": "订单不存在"})
		return
	}

	if order.ResponsibleID != user.UserID && user.Role != config.RoleRiskManager {
		tx.Rollback()
		c.JSON(http.StatusForbidden, gin.H{"error": "无权限操作此订单"})
		return
	}

	if req.Status != order.Status {
		if !validateStatusTransition(order.Status, req.Status, user.Role) {
			tx.Rollback()
			c.JSON(http.StatusBadRequest, gin.H{"error": "无效的状态转换或权限不足"})
			return
		}

		trajectory := models.ProcessingTrajectory{
			OrderID:      order.ID,
			OperatorID:   user.UserID,
			OperatorName: user.Name,
			Action:       getActionName(order.Status, req.Status),
			FromStatus:   order.Status,
			ToStatus:     req.Status,
			Remark:       req.ProcessingOpinion,
			OperatedAt:   time.Now(),
		}
		if err := tx.Create(&trajectory).Error; err != nil {
			tx.Rollback()
			c.JSON(http.StatusInternalServerError, gin.H{"error": "创建处理轨迹失败"})
			return
		}

		order.Status = req.Status
	}

	if req.ProcessingOpinion != "" {
		order.ProcessingOpinion = req.ProcessingOpinion
	}
	if req.AuditRemark != "" {
		order.AuditRemark = req.AuditRemark
	}
	if req.FailureReason != "" {
		order.FailureReason = req.FailureReason
	}
	order.UpdatedAt = time.Now()

	if err := tx.Save(&order).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新订单失败"})
		return
	}

	tx.Commit()
	c.JSON(http.StatusOK, order)
}

func getActionName(from, to string) string {
	actions := map[string]string{
		config.StatusPending + "->" + config.StatusAccepted:  "接单",
		config.StatusAccepted + "->" + config.StatusApproved: "验收通过",
	}
	if action, ok := actions[from+"->"+to]; ok {
		return action
	}
	return "状态更新"
}

func GetOrderAttachments(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID格式错误"})
		return
	}

	user := middleware.GetCurrentUser(c)

	var order models.DeviationOrder
	if err := database.DB.First(&order, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "订单不存在"})
		return
	}

	if user.Role != config.RoleRiskManager && order.ResponsibleID != user.UserID {
		c.JSON(http.StatusForbidden, gin.H{"error": "无权限查看该订单附件"})
		return
	}

	var attachments []models.DeviationAttachment
	database.DB.Where("order_id = ?", id).Order("uploaded_at DESC").Find(&attachments)

	c.JSON(http.StatusOK, attachments)
}

func GetOrderTrajectories(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID格式错误"})
		return
	}

	user := middleware.GetCurrentUser(c)

	var order models.DeviationOrder
	if err := database.DB.First(&order, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "订单不存在"})
		return
	}

	if user.Role != config.RoleRiskManager && order.ResponsibleID != user.UserID {
		c.JSON(http.StatusForbidden, gin.H{"error": "无权限查看该订单处理轨迹"})
		return
	}

	var trajectories []models.ProcessingTrajectory
	database.DB.Where("order_id = ?", id).Order("operated_at ASC").Find(&trajectories)

	c.JSON(http.StatusOK, trajectories)
}

func GetOrderStatistics(c *gin.Context) {
	user := middleware.GetCurrentUser(c)

	type StatusCount struct {
		Status string `json:"status"`
		Count  int64  `json:"count"`
	}

	db := database.DB.Model(&models.DeviationOrder{})
	if user.Role != config.RoleRiskManager {
		db = db.Where("responsible_id = ?", user.UserID)
	}

	var results []StatusCount
	db.Select("status, COUNT(*) as count").Group("status").Scan(&results)

	stats := make(map[string]int64)
	for _, r := range results {
		stats[r.Status] = r.Count
	}

	type RecordTypeCount struct {
		RecordType string `json:"record_type"`
		Count      int64  `json:"count"`
	}

	var typeResults []RecordTypeCount
	db.Select("record_type, COUNT(*) as count").Group("record_type").Scan(&typeResults)

	typeStats := make(map[string]int64)
	for _, r := range typeResults {
		typeStats[r.RecordType] = r.Count
	}

	c.JSON(http.StatusOK, gin.H{
		"status_stats":      stats,
		"record_type_stats": typeStats,
	})
}
