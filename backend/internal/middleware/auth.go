package middleware

import (
	"github.com/gofiber/fiber/v2"
)

type UserContext struct {
	UserID   string
	Username string
	Role     string
	Name     string
}

func AuthMiddleware() fiber.Handler {
	return func(c *fiber.Ctx) error {
		userID := c.Get("X-User-ID")
		username := c.Get("X-User-Name")
		role := c.Get("X-User-Role")

		if userID == "" {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "Unauthorized",
				"message": "Missing user headers",
			})
		}

		c.Locals("user", &UserContext{
			UserID:   userID,
			Username: username,
			Role:     role,
			Name:     username,
		})

		return c.Next()
	}
}

func GetCurrentUser(c *fiber.Ctx) *UserContext {
	user, ok := c.Locals("user").(*UserContext)
	if !ok {
		return nil
	}
	return user
}

func RequireRole(roles ...string) fiber.Handler {
	return func(c *fiber.Ctx) error {
		user := GetCurrentUser(c)
		if user == nil {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "Unauthorized",
			})
		}

		for _, role := range roles {
			if user.Role == role {
				return c.Next()
			}
		}

		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
			"error": "Forbidden",
			"message": "Insufficient permissions",
		})
	}
}
