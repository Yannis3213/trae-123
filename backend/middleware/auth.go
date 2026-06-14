package middleware

import (
	"settlement-system/models"
	"strings"

	"github.com/gofiber/fiber/v2"
)

type UserContext struct {
	UserID   uint
	UserName string
	Role     string
	RealName string
}

func AuthMiddleware() fiber.Handler {
	return func(c *fiber.Ctx) error {
		role := c.Get("X-Role")
		userID := c.Get("X-User-Id")
		userName := c.Get("X-User-Name")

		if role == "" || userID == "" {
			return c.Status(401).JSON(fiber.Map{
				"success": false,
				"message": "未授权访问，请先登录",
			})
		}

		ctx := &UserContext{
			Role:     role,
			UserName: userName,
		}

		if uid := parseUint(userID); uid > 0 {
			ctx.UserID = uid
		}

		c.Locals("user", ctx)
		return c.Next()
	}
}

func RoleMiddleware(allowedRoles ...string) fiber.Handler {
	return func(c *fiber.Ctx) error {
		user := c.Locals("user").(*UserContext)
		if user == nil {
			return c.Status(401).JSON(fiber.Map{
				"success": false,
				"message": "未授权访问",
			})
		}

		roleMatched := false
		for _, role := range allowedRoles {
			if user.Role == role {
				roleMatched = true
				break
			}
		}

		if !roleMatched {
			return c.Status(403).JSON(fiber.Map{
				"success": false,
				"message": "权限不足，当前角色无法执行此操作",
			})
		}

		return c.Next()
	}
}

func GetUser(c *fiber.Ctx) *UserContext {
	user, ok := c.Locals("user").(*UserContext)
	if !ok {
		return &UserContext{}
	}
	return user
}

func parseUint(s string) uint {
	var result uint
	for _, ch := range s {
		if ch >= '0' && ch <= '9' {
			result = result*10 + uint(ch-'0')
		}
	}
	return result
}

func RoleName(role string) string {
	switch role {
	case models.RoleRegistrar:
		return "团长结算登记员"
	case models.RoleAuditor:
		return "团长结算审核主管"
	case models.RoleReviewer:
		return "社区团购平台复核负责人"
	default:
		return "未知角色"
	}
}

func NodeName(node string) string {
	switch node {
	case "registration":
		return "登记"
	case "verification":
		return "核验"
	case "review":
		return "复核"
	case "archive":
		return "归档"
	default:
		return node
	}
}

func StatusClass(status string) string {
	status = strings.TrimSpace(status)
	switch status {
	case models.StatusPending:
		return "warning"
	case models.StatusApproved:
		return "success"
	case models.StatusSynced:
		return "info"
	case models.StatusReturned:
		return "danger"
	default:
		return "default"
	}
}
