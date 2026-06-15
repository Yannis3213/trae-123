package middleware

import (
	"net/http"
	"net/url"
	"strings"

	"github.com/labstack/echo/v4"
	"invoice-system/models"
	"invoice-system/utils"
)

type UserContext struct {
	echo.Context
	User *models.User
}

func AuthMiddleware() echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			if c.Request().Method == http.MethodOptions {
				return next(c)
			}

			username := c.Request().Header.Get("X-User-Username")
			role := c.Request().Header.Get("X-User-Role")
			name := c.Request().Header.Get("X-User-Name")

			if decoded, err := url.QueryUnescape(username); err == nil {
				username = decoded
			}
			if decoded, err := url.QueryUnescape(name); err == nil {
				name = decoded
			}

			if username == "" || role == "" {
				return utils.Unauthorized(c, "未授权，请先登录")
			}

			user := &models.User{
				Username: username,
				Name:     name,
				Role:     models.Role(role),
			}

			c.Set("user", user)
			return next(c)
		}
	}
}

func RoleMiddleware(allowedRoles ...models.Role) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			if c.Request().Method == http.MethodOptions {
				return next(c)
			}

			user, ok := c.Get("user").(*models.User)
			if !ok || user == nil {
				return utils.Unauthorized(c, "未授权，请先登录")
			}

			hasRole := false
			for _, role := range allowedRoles {
				if user.Role == role {
					hasRole = true
					break
				}
			}

			if !hasRole {
				return utils.Forbidden(c, "权限不足，无法执行此操作")
			}

			return next(c)
		}
	}
}

func GetCurrentUser(c echo.Context) *models.User {
	user, ok := c.Get("user").(*models.User)
	if !ok {
		return nil
	}
	return user
}

func GetRoleDisplayName(role models.Role) string {
	switch role {
	case models.RoleReimbursementSpecialist:
		return "报销专员"
	case models.RoleExpenseAccountant:
		return "费用会计"
	case models.RoleFinanceManager:
		return "财务经理"
	default:
		return string(role)
	}
}

func GetStatusDisplayName(status models.InvoiceStatus) string {
	switch status {
	case models.StatusPendingReview:
		return "待审核"
	case models.StatusReviewPassed:
		return "审核通过"
	case models.StatusSynced:
		return "已同步"
	case models.StatusReturned:
		return "退回补正"
	case models.StatusMaterialsMissing:
		return "缺材料"
	default:
		return string(status)
	}
}

func CanTransitionStatus(currentStatus models.InvoiceStatus, targetStatus models.InvoiceStatus, role models.Role) (bool, string) {
	switch currentStatus {
	case models.StatusPendingReview:
		if targetStatus == models.StatusReviewPassed && role == models.RoleExpenseAccountant {
			return true, ""
		}
		if targetStatus == models.StatusReturned && role == models.RoleExpenseAccountant {
			return true, ""
		}
		if targetStatus == models.StatusMaterialsMissing && role == models.RoleExpenseAccountant {
			return true, ""
		}
	case models.StatusReviewPassed:
		if targetStatus == models.StatusSynced && role == models.RoleFinanceManager {
			return true, ""
		}
		if targetStatus == models.StatusReturned && role == models.RoleFinanceManager {
			return true, "财务经理可退回补正"
		}
	case models.StatusMaterialsMissing:
		if targetStatus == models.StatusPendingReview && role == models.RoleReimbursementSpecialist {
			return true, "报销专员补录后可提交审核"
		}
	case models.StatusReturned:
		if targetStatus == models.StatusPendingReview && role == models.RoleReimbursementSpecialist {
			return true, "报销专员补正后可重新提交审核"
		}
	}

	return false, "状态流转不合法或角色无权限"
}

func IsValidTransitionAllowed(currentStatus models.InvoiceStatus, role models.Role, action string) bool {
	switch action {
	case "review":
		return currentStatus == models.StatusPendingReview && role == models.RoleExpenseAccountant
	case "archive":
		return currentStatus == models.StatusReviewPassed && role == models.RoleFinanceManager
	case "return":
		if role == models.RoleExpenseAccountant {
			return currentStatus == models.StatusPendingReview || currentStatus == models.StatusMaterialsMissing
		}
		if role == models.RoleFinanceManager {
			return currentStatus == models.StatusReviewPassed
		}
		return false
	case "resubmit":
		if role == models.RoleReimbursementSpecialist {
			return currentStatus == models.StatusReturned || currentStatus == models.StatusMaterialsMissing
		}
		return false
	case "supplement":
		if role == models.RoleReimbursementSpecialist {
			return currentStatus == models.StatusReturned || currentStatus == models.StatusMaterialsMissing
		}
		return false
	}
	return false
}

func GetNextHandler(currentStatus models.InvoiceStatus, currentHandler string, responsiblePerson string) string {
	switch currentStatus {
	case models.StatusPendingReview:
		return "feiwu_lisi"
	case models.StatusReviewPassed:
		return "caiwu_wangwu"
	case models.StatusReturned, models.StatusMaterialsMissing:
		return responsiblePerson
	case models.StatusSynced:
		return ""
	default:
		return currentHandler
	}
}

func CleanRole(role string) string {
	role = strings.TrimSpace(role)
	role = strings.ToLower(role)
	return role
}
