package handlers

import (
	"fmt"
	"net/http"
	"strconv"
	"time"
	"trae-123/server/config"
	"trae-123/server/pkg/database"
	"trae-123/server/pkg/middleware"
	"trae-123/server/pkg/models"

	"github.com/gin-gonic/gin"
)

type QueueItem struct {
	models.DeviationOrder
	IsOverdue bool `json:"is_overdue"`
}

func GetDashboardQueue(c *gin.Context) {
	user := middleware.GetCurrentUser(c)

	db := database.DB.Model(&models.DeviationOrder{})

	if user.Role != config.RoleRiskManager {
		db = db.Where("responsible_id = ?", user.UserID)
	}

	var orders []models.DeviationOrder
	db.Where("status != ?", config.StatusApproved).
		Order("due_date ASC, warning_level DESC, created_at DESC").
		Limit(10).
		Find(&orders)

	queueItems := make([]QueueItem, len(orders))
	now := time.Now()
	for i, order := range orders {
		queueItems[i] = QueueItem{
			DeviationOrder: order,
			IsOverdue:      order.DueDate.Before(now) && order.Status != config.StatusApproved,
		}
	}

	c.JSON(http.StatusOK, queueItems)
}

func GetWarnings(c *gin.Context) {
	user := middleware.GetCurrentUser(c)
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "10"))
	level := c.Query("level")
	orderID, _ := strconv.ParseInt(c.Query("order_id"), 10, 64)

	db := database.DB.Model(&models.DeviationWarning{})
	if level != "" {
		db = db.Where("level = ?", level)
	}
	if orderID > 0 {
		db = db.Where("order_id = ?", orderID)
	}

	if user.Role != config.RoleRiskManager {
		if orderID > 0 {
			var order models.DeviationOrder
			if err := database.DB.First(&order, orderID).Error; err == nil {
				if order.ResponsibleID != user.UserID {
					c.JSON(http.StatusForbidden, gin.H{"error": "无权限查看该订单的预警信息"})
					return
				}
			}
		} else {
			subQuery := database.DB.Model(&models.DeviationOrder{}).
				Select("id").
				Where("responsible_id = ?", user.UserID)
			db = db.Where("order_id IN (?)", subQuery)
		}
	}

	var total int64
	db.Count(&total)

	var warnings []models.DeviationWarning
	offset := (page - 1) * pageSize
	db.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&warnings)

	c.JSON(http.StatusOK, gin.H{
		"total": total,
		"list":  warnings,
	})
}

func GetWarningDetail(c *gin.Context) {
	user := middleware.GetCurrentUser(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "预警ID格式错误"})
		return
	}

	reqOrderIDStr := c.Query("order_id")
	if reqOrderIDStr == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": fmt.Sprintf("缺少订单上下文参数 order_id。%s如需查看预警详情，请从订单详情页的\"相关证据\"入口进入，或在风控经理授权下访问。",
				roleBasedHint(user.Role)),
		})
		return
	}
	reqOrderID, err := strconv.ParseInt(reqOrderIDStr, 10, 64)
	if err != nil || reqOrderID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": fmt.Sprintf("订单上下文 order_id 参数非法（%s）。%s",
				reqOrderIDStr, roleBasedHint(user.Role)),
		})
		return
	}

	var warning models.DeviationWarning
	if err := database.DB.First(&warning, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "预警记录不存在或已被移除"})
		return
	}

	if warning.OrderID != reqOrderID {
		c.JSON(http.StatusForbidden, gin.H{
			"error": fmt.Sprintf("该预警不属于当前订单（ID=%d），归属不匹配。%s",
				reqOrderID, roleBasedHint(user.Role)),
		})
		return
	}

	if user.Role != config.RoleRiskManager {
		var order models.DeviationOrder
		if err := database.DB.First(&order, warning.OrderID).Error; err != nil {
			c.JSON(http.StatusForbidden, gin.H{"error": "预警关联订单不存在，无权限访问"})
			return
		}
		if order.ResponsibleID != user.UserID {
			c.JSON(http.StatusForbidden, gin.H{
				"error": fmt.Sprintf("您不是该预警所属订单（%s）的责任人，无权限查看。%s",
					order.OrderNo, roleBasedHint(user.Role, order.ResponsibleName)),
			})
			return
		}
	}

	c.JSON(http.StatusOK, warning)
}

func roleBasedHint(role string, names ...string) string {
	responsibleName := ""
	if len(names) > 0 {
		responsibleName = names[0]
	}
	switch role {
	case config.RoleRiskManager:
		return "您作为风控经理有权查看全部订单的证据，可在列表中使用正确的订单上下文重新进入。"
	case config.RoleTradingSpecialist:
		if responsibleName != "" {
			return fmt.Sprintf("如业务需要，请联系风控经理或订单责任人 %s。", responsibleName)
		}
		return "您作为交易专员仅可查看本人负责订单的证据，如需扩大权限请联系风控经理。"
	case config.RoleAccountManager:
		if responsibleName != "" {
			return fmt.Sprintf("如业务需要，请联系风控经理或订单责任人 %s。", responsibleName)
		}
		return "您作为客户经理仅可查看本人负责订单的证据，如需扩大权限请联系风控经理。"
	default:
		return "如需扩大访问范围，请联系风控经理。"
	}
}

func GetReviews(c *gin.Context) {
	user := middleware.GetCurrentUser(c)
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "10"))
	month := c.Query("month")
	orderID, _ := strconv.ParseInt(c.Query("order_id"), 10, 64)

	db := database.DB.Model(&models.ElectricityReview{})
	if month != "" {
		db = db.Where("review_month = ?", month)
	}
	if orderID > 0 {
		db = db.Where("order_id = ?", orderID)
	}

	if user.Role != config.RoleRiskManager {
		if orderID > 0 {
			var order models.DeviationOrder
			if err := database.DB.First(&order, orderID).Error; err == nil {
				if order.ResponsibleID != user.UserID {
					c.JSON(http.StatusForbidden, gin.H{"error": "无权限查看该订单的复盘记录"})
					return
				}
			}
		} else {
			subQuery := database.DB.Model(&models.DeviationOrder{}).
				Select("id").
				Where("responsible_id = ?", user.UserID)
			db = db.Where("order_id IN (?)", subQuery)
		}
	}

	var total int64
	db.Count(&total)

	var reviews []models.ElectricityReview
	offset := (page - 1) * pageSize
	db.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&reviews)

	c.JSON(http.StatusOK, gin.H{
		"total": total,
		"list":  reviews,
	})
}

func GetReviewDetail(c *gin.Context) {
	user := middleware.GetCurrentUser(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "复盘ID格式错误"})
		return
	}

	reqOrderIDStr := c.Query("order_id")
	if reqOrderIDStr == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": fmt.Sprintf("缺少订单上下文参数 order_id。%s如需查看复盘详情，请从订单详情页的\"相关证据\"入口进入，或在风控经理授权下访问。",
				roleBasedHint(user.Role)),
		})
		return
	}
	reqOrderID, err := strconv.ParseInt(reqOrderIDStr, 10, 64)
	if err != nil || reqOrderID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": fmt.Sprintf("订单上下文 order_id 参数非法（%s）。%s",
				reqOrderIDStr, roleBasedHint(user.Role)),
		})
		return
	}

	var review models.ElectricityReview
	if err := database.DB.First(&review, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "复盘记录不存在或已被移除"})
		return
	}

	if review.OrderID != reqOrderID {
		c.JSON(http.StatusForbidden, gin.H{
			"error": fmt.Sprintf("该复盘不属于当前订单（ID=%d），归属不匹配。%s",
				reqOrderID, roleBasedHint(user.Role)),
		})
		return
	}

	if user.Role != config.RoleRiskManager {
		var order models.DeviationOrder
		if err := database.DB.First(&order, review.OrderID).Error; err != nil {
			c.JSON(http.StatusForbidden, gin.H{"error": "复盘关联订单不存在，无权限访问"})
			return
		}
		if order.ResponsibleID != user.UserID {
			c.JSON(http.StatusForbidden, gin.H{
				"error": fmt.Sprintf("您不是该复盘所属订单（%s）的责任人，无权限查看。%s",
					order.OrderNo, roleBasedHint(user.Role, order.ResponsibleName)),
			})
			return
		}
	}

	c.JSON(http.StatusOK, review)
}

func GetCompensations(c *gin.Context) {
	user := middleware.GetCurrentUser(c)
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "10"))
	status := c.Query("status")
	orderID, _ := strconv.ParseInt(c.Query("order_id"), 10, 64)

	db := database.DB.Model(&models.CompensationConfirmation{})
	if status != "" {
		db = db.Where("confirmation_status = ?", status)
	}
	if orderID > 0 {
		db = db.Where("order_id = ?", orderID)
	}

	if user.Role != config.RoleRiskManager {
		if orderID > 0 {
			var order models.DeviationOrder
			if err := database.DB.First(&order, orderID).Error; err == nil {
				if order.ResponsibleID != user.UserID {
					c.JSON(http.StatusForbidden, gin.H{"error": "无权限查看该订单的补偿确认"})
					return
				}
			}
		} else {
			subQuery := database.DB.Model(&models.DeviationOrder{}).
				Select("id").
				Where("responsible_id = ?", user.UserID)
			db = db.Where("order_id IN (?)", subQuery)
		}
	}

	var total int64
	db.Count(&total)

	var compensations []models.CompensationConfirmation
	offset := (page - 1) * pageSize
	db.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&compensations)

	c.JSON(http.StatusOK, gin.H{
		"total": total,
		"list":  compensations,
	})
}

func GetCompensationDetail(c *gin.Context) {
	user := middleware.GetCurrentUser(c)
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "补偿确认ID格式错误"})
		return
	}

	reqOrderIDStr := c.Query("order_id")
	if reqOrderIDStr == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": fmt.Sprintf("缺少订单上下文参数 order_id。%s如需查看补偿确认详情，请从订单详情页的\"相关证据\"入口进入，或在风控经理授权下访问。",
				roleBasedHint(user.Role)),
		})
		return
	}
	reqOrderID, err := strconv.ParseInt(reqOrderIDStr, 10, 64)
	if err != nil || reqOrderID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": fmt.Sprintf("订单上下文 order_id 参数非法（%s）。%s",
				reqOrderIDStr, roleBasedHint(user.Role)),
		})
		return
	}

	var compensation models.CompensationConfirmation
	if err := database.DB.First(&compensation, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "补偿确认不存在或已被移除"})
		return
	}

	if compensation.OrderID != reqOrderID {
		c.JSON(http.StatusForbidden, gin.H{
			"error": fmt.Sprintf("该补偿确认不属于当前订单（ID=%d），归属不匹配。%s",
				reqOrderID, roleBasedHint(user.Role)),
		})
		return
	}

	if user.Role != config.RoleRiskManager {
		var order models.DeviationOrder
		if err := database.DB.First(&order, compensation.OrderID).Error; err != nil {
			c.JSON(http.StatusForbidden, gin.H{"error": "补偿确认关联订单不存在，无权限访问"})
			return
		}
		if order.ResponsibleID != user.UserID {
			c.JSON(http.StatusForbidden, gin.H{
				"error": fmt.Sprintf("您不是该补偿确认所属订单（%s）的责任人，无权限查看。%s",
					order.OrderNo, roleBasedHint(user.Role, order.ResponsibleName)),
			})
			return
		}
	}

	c.JSON(http.StatusOK, compensation)
}

func VerifyQueueBeforeRefresh(c *gin.Context) {
	user := middleware.GetCurrentUser(c)

	db := database.DB.Model(&models.DeviationOrder{})
	if user.Role != config.RoleRiskManager {
		db = db.Where("responsible_id = ?", user.UserID)
	}

	var orders []models.DeviationOrder
	db.Where("status != ?", config.StatusApproved).Find(&orders)

	now := time.Now()
	issues := make([]map[string]interface{}, 0)

	for _, order := range orders {
		orderIssues := make([]string, 0)

		if order.ResponsibleID == 0 {
			orderIssues = append(orderIssues, "未指定责任人")
		}

		if order.DueDate.IsZero() {
			orderIssues = append(orderIssues, "未设置截止时间")
		} else if order.DueDate.Before(now) && order.Status != config.StatusApproved {
			orderIssues = append(orderIssues, "已逾期")
		}

		if order.ProcessingOpinion == "" && order.Status != config.StatusPending {
			orderIssues = append(orderIssues, "缺少处理意见")
		}

		if order.Status == config.StatusApproved && order.AuditRemark == "" {
			orderIssues = append(orderIssues, "缺少审计备注")
		}

		if len(orderIssues) > 0 {
			issues = append(issues, map[string]interface{}{
				"order_id":   order.ID,
				"order_no":   order.OrderNo,
				"title":      order.Title,
				"issues":     orderIssues,
				"record_type": order.RecordType,
			})
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"has_issues":   len(issues) > 0,
		"issue_count":  len(issues),
		"issue_detail": issues,
	})
}

func GetExceptionLogs(c *gin.Context) {
	user := middleware.GetCurrentUser(c)
	orderID, _ := strconv.ParseInt(c.Query("order_id"), 10, 64)
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))

	db := database.DB.Model(&models.ExceptionLog{})
	if orderID > 0 {
		db = db.Where("order_id = ?", orderID)
	}

	if user.Role != config.RoleRiskManager {
		if orderID > 0 {
			var order models.DeviationOrder
			if err := database.DB.First(&order, orderID).Error; err == nil {
				if order.ResponsibleID != user.UserID {
					c.JSON(http.StatusForbidden, gin.H{"error": "无权限查看该订单的异常日志"})
					return
				}
			}
		} else {
			subQuery := database.DB.Model(&models.DeviationOrder{}).
				Select("id").
				Where("responsible_id = ?", user.UserID)
			db = db.Where("order_id IN (?)", subQuery)
		}
	}

	var total int64
	db.Count(&total)

	var logs []models.ExceptionLog
	offset := (page - 1) * pageSize
	db.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&logs)

	c.JSON(http.StatusOK, gin.H{
		"total": total,
		"list":  logs,
	})
}
