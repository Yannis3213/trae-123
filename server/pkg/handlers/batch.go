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
	"gorm.io/gorm"
)

type BatchOperationRequest struct {
	OrderIDs          []int64 `json:"order_ids" binding:"required"`
	Action            string  `json:"action" binding:"required"`
	TargetStatus      string  `json:"target_status"`
	ProcessingOpinion string  `json:"processing_opinion"`
	AuditRemark       string  `json:"audit_remark"`
}

type BatchOperationResponse struct {
	BatchID      int64  `json:"batch_id"`
	BatchNo      string `json:"batch_no"`
	TotalCount   int    `json:"total_count"`
	SuccessCount int    `json:"success_count"`
	FailCount    int    `json:"fail_count"`
}

func BatchProcessOrders(c *gin.Context) {
	var req BatchOperationRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误"})
		return
	}

	user := middleware.GetCurrentUser(c)

	if len(req.OrderIDs) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请选择要处理的订单"})
		return
	}

	if req.Action != "accept" && req.Action != "approve" && req.Action != "feedback" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "无效的操作类型"})
		return
	}

	if req.Action == "accept" && user.Role != config.RoleTradingSpecialist && user.Role != config.RoleRiskManager {
		c.JSON(http.StatusForbidden, gin.H{"error": "无权限执行接单操作"})
		return
	}

	if req.Action == "approve" && user.Role != config.RoleRiskManager {
		c.JSON(http.StatusForbidden, gin.H{"error": "仅风控经理可执行验收通过操作"})
		return
	}

	tx := database.DB.Begin()
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
		}
	}()

	batchNo := fmt.Sprintf("BATCH-%s-%04d", time.Now().Format("20060102150405"), time.Now().Unix()%10000)
	batchOp := models.BatchOperation{
		BatchNo:      batchNo,
		OperatorID:   user.UserID,
		OperatorName: user.Name,
		Action:       getActionDisplayName(req.Action),
		TotalCount:   len(req.OrderIDs),
		CreatedAt:    time.Now(),
	}

	if err := tx.Create(&batchOp).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建批量操作记录失败"})
		return
	}

	successCount := 0
	failCount := 0

	for _, orderID := range req.OrderIDs {
		success := true
		errorMsg := ""

		var order models.DeviationOrder
		if err := tx.First(&order, orderID).Error; err != nil {
			success = false
			errorMsg = "订单不存在"
		} else if order.ResponsibleID != user.UserID && user.Role != config.RoleRiskManager {
			success = false
			errorMsg = "无权限操作此订单"
		} else {
			batchID := batchOp.ID
			order.BatchID = &batchID

			targetStatus := ""
			actionName := ""

			switch req.Action {
			case "accept":
				if order.Status != config.StatusPending {
					success = false
					errorMsg = "订单状态不是待接单"
				} else {
					targetStatus = config.StatusAccepted
					actionName = "批量接单"
				}
			case "approve":
				if order.Status != config.StatusAccepted {
					success = false
					errorMsg = "订单状态不是已接单"
				} else {
					targetStatus = config.StatusApproved
					actionName = "批量验收通过"
				}
			case "feedback":
				if req.ProcessingOpinion == "" {
					success = false
					errorMsg = "请填写处理意见"
				} else {
					actionName = "批量反馈"
					order.ProcessingOpinion = req.ProcessingOpinion
				}
			}

			if success && (targetStatus != "" || req.Action == "feedback") {
				fromStatus := order.Status
				toStatus := targetStatus
				if req.Action == "feedback" {
					toStatus = order.Status
				}

				trajectory := models.ProcessingTrajectory{
					OrderID:      order.ID,
					OperatorID:   user.UserID,
					OperatorName: user.Name,
					Action:       actionName,
					FromStatus:   fromStatus,
					ToStatus:     toStatus,
					Remark:       req.ProcessingOpinion + "（批次号：" + batchOp.BatchNo + "）",
					OperatedAt:   time.Now(),
				}
				if err := tx.Create(&trajectory).Error; err != nil {
					success = false
					errorMsg = "创建处理轨迹失败: " + err.Error()
				} else if targetStatus != "" {
					order.Status = targetStatus
				}
			}

			if success && req.AuditRemark != "" {
				order.AuditRemark = req.AuditRemark
			}

			if !success && errorMsg != "" {
				if order.FailureReason != "" {
					order.FailureReason = order.FailureReason + "\n\n" + "批量操作失败（批次：" + batchOp.BatchNo + "）：" + errorMsg
				} else {
					order.FailureReason = "批量操作失败（批次：" + batchOp.BatchNo + "）：" + errorMsg
				}
			}

			if success {
				order.UpdatedAt = time.Now()
			} else {
				order.UpdatedAt = time.Now()
			}
			if err := tx.Save(&order).Error; err != nil {
				success = false
				errorMsg = "更新订单失败: " + err.Error()
			}
		}

		batchResult := models.BatchResult{
			BatchID:      batchOp.ID,
			OrderID:      orderID,
			OrderNo:      getOrderNo(tx, orderID),
			Success:      success,
			ErrorMessage: errorMsg,
			ProcessedAt:  time.Now(),
		}
		tx.Create(&batchResult)

		if success {
			successCount++
		} else {
			failCount++
		}
	}

	batchOp.SuccessCount = successCount
	batchOp.FailCount = failCount
	tx.Save(&batchOp)

	tx.Commit()

	c.JSON(http.StatusOK, BatchOperationResponse{
		BatchID:      batchOp.ID,
		BatchNo:      batchOp.BatchNo,
		TotalCount:   batchOp.TotalCount,
		SuccessCount: successCount,
		FailCount:    failCount,
	})
}

func getActionDisplayName(action string) string {
	switch action {
	case "accept":
		return "批量接单"
	case "approve":
		return "批量验收通过"
	case "feedback":
		return "批量反馈"
	default:
		return action
	}
}

func getOrderNo(tx *gorm.DB, orderID int64) string {
	var order models.DeviationOrder
	if err := tx.First(&order, orderID).Error; err == nil {
		return order.OrderNo
	}
	return ""
}

func GetBatchList(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "10"))

	var total int64
	database.DB.Model(&models.BatchOperation{}).Count(&total)

	var batches []models.BatchOperation
	offset := (page - 1) * pageSize
	database.DB.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&batches)

	c.JSON(http.StatusOK, gin.H{
		"total": total,
		"list":  batches,
	})
}

func GetBatchDetail(c *gin.Context) {
	batchID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID格式错误"})
		return
	}

	var batch models.BatchOperation
	if err := database.DB.First(&batch, batchID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "批量操作不存在"})
		return
	}

	var results []models.BatchResult
	database.DB.Where("batch_id = ?", batchID).Find(&results)

	c.JSON(http.StatusOK, gin.H{
		"batch":   batch,
		"results": results,
	})
}
