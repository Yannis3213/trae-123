package middleware

import (
	"github.com/gofiber/fiber/v2"
)

var RolePermissions = map[string]map[string]bool{
	"报修登记员": {
		"list:own":     true,
		"create":       true,
		"edit_wo":      true,
		"view_detail":  true,
	},
	"报修审核主管": {
		"list:audit":         true,
		"transition:dispatch": true,
		"view_detail":        true,
		"batch_audit":        true,
	},
	"物业服务中心复核负责人": {
		"list:review":       true,
		"transition:file":   true,
		"view_detail":       true,
		"batch_review":      true,
	},
	"客服管家": {
		"list:steward":  true,
		"supplement":    true,
		"edit_wo":       true,
		"view_detail":   true,
	},
	"维修主管": {
		"list:repair":          true,
		"transition:process":   true,
		"view_detail":          true,
		"transition:abnormal":  true,
	},
	"项目经理": {
		"list:manager":         true,
		"transition:complete":  true,
		"view_detail":          true,
	},
}

func AuthRequired() fiber.Handler {
	return func(c *fiber.Ctx) error {
		authHeader := c.Get("X-User-ID")
		if authHeader == "" {
			return c.Status(401).JSON(fiber.Map{"error": "未登录"})
		}
		c.Locals("userID", authHeader)
		c.Locals("userRole", c.Get("X-User-Role"))
		c.Locals("userName", c.Get("X-User-Name"))
		return c.Next()
	}
}

func CurrentUser(c *fiber.Ctx) (id, name, role string) {
	id, _ = c.Locals("userID").(string)
	name, _ = c.Locals("userName").(string)
	role, _ = c.Locals("userRole").(string)
	return
}

func HasPermission(role string, action string) bool {
	perms, ok := RolePermissions[role]
	if !ok {
		return false
	}
	return perms[action]
}

func RequirePermission(action string) fiber.Handler {
	return func(c *fiber.Ctx) error {
		_, _, role := CurrentUser(c)
		if !HasPermission(role, action) {
			return c.Status(403).JSON(fiber.Map{"error": "越权操作：当前角色无权执行该操作"})
		}
		return c.Next()
	}
}
