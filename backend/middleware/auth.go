package middleware

import (
	"database/sql"

	"property-service/db"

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
		"list:audit":          true,
		"transition:dispatch": true,
		"view_detail":         true,
		"batch_audit":         true,
	},
	"物业服务中心复核负责人": {
		"list:review":     true,
		"transition:file": true,
		"view_detail":     true,
		"batch_review":    true,
	},
	"客服管家": {
		"list:steward": true,
		"supplement":   true,
		"edit_wo":      true,
		"view_detail":  true,
	},
	"维修主管": {
		"list:repair":          true,
		"transition:process":   true,
		"view_detail":          true,
		"transition:abnormal":  true,
	},
	"项目经理": {
		"list:manager":        true,
		"transition:complete": true,
		"view_detail":         true,
	},
}

type WorkOrderScope struct {
	ID            string
	Status        string
	DisplayStatus string
	Stage         string
	CreatedBy     string
	AssignedTo    string
}

func (s *WorkOrderScope) CanAccess(userID, role string) bool {
	switch role {
	case "报修登记员":
		return s.CreatedBy == userID
	case "报修审核主管":
		return s.Status == "业主报修" || s.Status == "待确认"
	case "物业服务中心复核负责人":
		return s.Status == "完工回访" || s.Status == "已复查" || s.Status == "已归档"
	case "客服管家":
		return s.Stage == "业主报修" || s.Stage == "维修派单"
	case "维修主管":
		return s.AssignedTo == userID
	case "项目经理":
		return s.Status == "完工回访" || s.Status == "已复查" || s.Status == "已归档"
	}
	return false
}

func CanAccessWorkOrder(userID, role, workOrderID string) (*WorkOrderScope, bool, error) {
	var s WorkOrderScope
	err := db.DB.QueryRow(`SELECT id, status, display_status, stage, created_by, assigned_to
		FROM work_orders WHERE id = ?`, workOrderID).Scan(&s.ID, &s.Status, &s.DisplayStatus, &s.Stage, &s.CreatedBy, &s.AssignedTo)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, false, nil
		}
		return nil, false, err
	}
	return &s, s.CanAccess(userID, role), nil
}

func RequireWorkOrderScope(paramName string) fiber.Handler {
	return func(c *fiber.Ctx) error {
		userID, _, role := CurrentUser(c)
		woID := c.Params(paramName)
		if woID == "" {
			woID = c.Query("work_order_id")
		}
		if woID == "" {
			return c.Status(400).JSON(fiber.Map{"error": "缺少工单ID"})
		}
		scope, found, err := CanAccessWorkOrder(userID, role, woID)
		if err != nil {
			return c.Status(500).JSON(fiber.Map{"error": err.Error()})
		}
		if !found {
			return c.Status(404).JSON(fiber.Map{"error": "工单不存在"})
		}
		if scope == nil || !scope.CanAccess(userID, role) {
			return c.Status(403).JSON(fiber.Map{"error": "越权：当前角色无权查看或办理该工单"})
		}
		c.Locals("woScope", scope)
		return c.Next()
	}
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
