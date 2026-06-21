package middleware

import (
	"strings"

	"github.com/gofiber/fiber/v2"
	"k12-service-order/internal/database"
	"k12-service-order/internal/models"
)

type UserContextKey string

const UserKey UserContextKey = "user"

func AuthMiddleware() fiber.Handler {
	return func(c *fiber.Ctx) error {
		authHeader := c.Get("Authorization")
		if authHeader == "" {
			return c.Status(401).JSON(fiber.Map{"error": "未授权访问"})
		}

		token := strings.TrimPrefix(authHeader, "Bearer ")
		if token == "" {
			return c.Status(401).JSON(fiber.Map{"error": "无效的令牌"})
		}

		user, err := getUserByToken(token)
		if err != nil {
			return c.Status(401).JSON(fiber.Map{"error": "无效的令牌"})
		}

		c.Locals(UserKey, user)
		return c.Next()
	}
}

func getUserByToken(token string) (*models.User, error) {
	var user models.User
	err := database.DB.QueryRow(
		"SELECT id, username, role, name, created_at FROM users WHERE username = ?",
		token,
	).Scan(&user.ID, &user.Username, &user.Role, &user.Name, &user.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &user, nil
}

func GetCurrentUser(c *fiber.Ctx) *models.User {
	user, ok := c.Locals(UserKey).(*models.User)
	if !ok {
		return nil
	}
	return user
}

func RoleMiddleware(allowedRoles ...string) fiber.Handler {
	return func(c *fiber.Ctx) error {
		user := GetCurrentUser(c)
		if user == nil {
			return c.Status(401).JSON(fiber.Map{"error": "未授权访问"})
		}

		for _, role := range allowedRoles {
			if user.Role == role {
				return c.Next()
			}
		}

		return c.Status(403).JSON(fiber.Map{"error": "权限不足"})
	}
}

func CORSMiddleware() fiber.Handler {
	return func(c *fiber.Ctx) error {
		c.Set("Access-Control-Allow-Origin", "http://localhost:3004")
		c.Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		c.Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		c.Set("Access-Control-Allow-Credentials", "true")

		if c.Method() == "OPTIONS" {
			return c.SendStatus(204)
		}

		return c.Next()
	}
}
