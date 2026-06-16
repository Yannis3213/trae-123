package handlers

import (
	"fmt"
	"net/http"
	"time"

	"backend/database"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type BatchRequest struct {
	Action  string   `json:"action" binding:"required"`
	IDs     []string `json:"ids" binding:"required,min=1"`
	Remarks string   `json:"remarks"`
}

type BatchResult struct {
	ID      string `json:"id"`
	Success bool   `json:"success"`
	Error   string `json:"error,omitempty"`
}

func BatchOperation(c *gin.Context) {
	var req BatchRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
		return
	}

	var toStatus string
	var action string

	switch req.Action {
	case "batch_sign":
		toStatus = "signed"
		action = "批量签收"
	case "batch_return":
		toStatus = "exception_return"
		action = "批量退回"
	case "batch_confirm":
		toStatus = "confirmed"
		action = "批量确认"
	default:
		c.JSON(http.StatusBadRequest, gin.H{"error": "不支持的操作类型: " + req.Action})
		return
	}

	username, _ := c.Get("username")
	role, _ := c.Get("role")

	var results []BatchResult

	for _, id := range req.IDs {
		var currentStatus string
		var currentVersion int
		err := database.DB.QueryRow(
			"SELECT status, version FROM appointment_forms WHERE id = ?", id,
		).Scan(&currentStatus, &currentVersion)
		if err != nil {
			results = append(results, BatchResult{ID: id, Success: false, Error: "预约办理单不存在"})
			continue
		}

		valid := false
		switch {
		case currentStatus == "pending_sign" && toStatus == "signed":
			valid = true
		case currentStatus == "pending_sign" && toStatus == "exception_return":
			valid = true
		case currentStatus == "signed" && toStatus == "confirmed":
			valid = true
		}

		if !valid {
			results = append(results, BatchResult{
				ID: id, Success: false,
				Error: fmt.Sprintf("当前状态 %s 不允许执行此操作", currentStatus),
			})
			continue
		}

		tx, err := database.DB.Begin()
		if err != nil {
			results = append(results, BatchResult{ID: id, Success: false, Error: "事务启动失败"})
			continue
		}

		result, err := tx.Exec(`
			UPDATE appointment_forms
			SET status = ?, return_reason = ?, version = version + 1, updated_at = ?
			WHERE id = ? AND version = ?`,
			toStatus, req.Remarks, time.Now(), id, currentVersion,
		)
		if err != nil {
			tx.Rollback()
			results = append(results, BatchResult{ID: id, Success: false, Error: "状态更新失败"})
			continue
		}

		rowsAffected, _ := result.RowsAffected()
		if rowsAffected == 0 {
			tx.Rollback()
			results = append(results, BatchResult{ID: id, Success: false, Error: "数据已被其他人修改"})
			continue
		}

		_, err = tx.Exec(`
			INSERT INTO audit_trails (id, form_id, action, from_status, to_status, operator, operator_role, remarks, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			uuid.New().String(), id, action, currentStatus, toStatus,
			username, role, req.Remarks, time.Now(),
		)
		if err != nil {
			tx.Rollback()
			results = append(results, BatchResult{ID: id, Success: false, Error: "审计轨迹写入失败"})
			continue
		}

		if err := tx.Commit(); err != nil {
			results = append(results, BatchResult{ID: id, Success: false, Error: "事务提交失败"})
			continue
		}

		results = append(results, BatchResult{ID: id, Success: true})
	}

	if results == nil {
		results = []BatchResult{}
	}

	c.JSON(http.StatusOK, gin.H{"results": results})
}
