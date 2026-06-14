package handlers

import (
	"net/http"

	"github.com/labstack/echo/v4"
	"github.com/google/uuid"
	"hr-transfer-system/internal/models"
)

func newUUID() string {
	return uuid.New().String()
}

func successResponse(c echo.Context, data interface{}) error {
	return c.JSON(http.StatusOK, models.ApiResponse{
		Code:    0,
		Message: "success",
		Data:    data,
	})
}

func errorResponse(c echo.Context, code int, message string) error {
	return c.JSON(code, models.ApiResponse{
		Code:    code,
		Message: message,
	})
}

func getCurrentRole(c echo.Context) string {
	role, ok := c.Get("role").(string)
	if !ok {
		return models.RolePersonnel
	}
	return role
}

func getCurrentUserID(c echo.Context) string {
	userID, ok := c.Get("userID").(string)
	if !ok {
		return "system"
	}
	return userID
}

func getCurrentUserName(c echo.Context) string {
	userName, ok := c.Get("userName").(string)
	if !ok {
		return "系统用户"
	}
	return userName
}

func getRoleHandler(role string) string {
	switch role {
	case models.RolePersonnel:
		return "人事专员"
	case models.RoleCompensation:
		return "薪酬主管"
	case models.RoleHRBP:
		return "HRBP负责人"
	default:
		return "未知角色"
	}
}

func getStatusText(status string) string {
	switch status {
	case models.StatusPending:
		return "待审核"
	case models.StatusApproved:
		return "审核通过"
	case models.StatusSynced:
		return "已同步"
	case models.StatusReturned:
		return "已退回"
	default:
		return status
	}
}

func canProcess(role string, status string) bool {
	switch role {
	case models.RolePersonnel:
		return status == models.StatusPending || status == models.StatusReturned
	case models.RoleCompensation:
		return status == models.StatusApproved
	case models.RoleHRBP:
		return status == models.StatusApproved
	default:
		return false
	}
}

func getNextStatus(role string, currentStatus string) string {
	if currentStatus == models.StatusReturned && role == models.RolePersonnel {
		return models.StatusApproved
	}
	if currentStatus == models.StatusReturned {
		return models.StatusPending
	}
	switch role {
	case models.RolePersonnel:
		return models.StatusApproved
	case models.RoleCompensation:
		return models.StatusApproved
	case models.RoleHRBP:
		return models.StatusSynced
	default:
		return currentStatus
	}
}

func isBudgetCheckStep(role string, currentStatus string) bool {
	return role == models.RoleCompensation && currentStatus == models.StatusApproved
}

func isFinalSyncStep(role string, currentStatus string) bool {
	return role == models.RoleHRBP && currentStatus == models.StatusApproved
}

func getNextHandler(role string, currentStatus string) string {
	if currentStatus == models.StatusReturned && role == models.RolePersonnel {
		return models.RoleCompensation
	}
	if currentStatus == models.StatusReturned {
		return models.RolePersonnel
	}
	switch role {
	case models.RolePersonnel:
		return models.RoleCompensation
	case models.RoleCompensation:
		return models.RoleHRBP
	case models.RoleHRBP:
		return ""
	default:
		return ""
	}
}

func getStatusDisplayName(status string) string {
	switch status {
	case models.StatusPending:
		return "待审核"
	case models.StatusApproved:
		return "审核通过"
	case models.StatusSynced:
		return "已同步"
	case models.StatusReturned:
		return "已退回"
	default:
		return status
	}
}
