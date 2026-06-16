package middleware

import (
	"backend/database"
	"backend/models"
	"encoding/base64"
	"strings"

	"github.com/gofiber/fiber/v2"
)

func AuthRequired() fiber.Handler {
	return func(c *fiber.Ctx) error {
		path := c.Path()
		if path == "/api/login" || path == "/api/seed" {
			return c.Next()
		}
		if c.Method() == "OPTIONS" {
			return c.Next()
		}

		authHeader := c.Get("Authorization")
		if authHeader == "" {
			return c.Status(401).JSON(fiber.Map{"error": "缺少认证信息"})
		}

		if !strings.HasPrefix(authHeader, "Bearer ") {
			return c.Status(401).JSON(fiber.Map{"error": "认证格式错误"})
		}

		token := strings.TrimPrefix(authHeader, "Bearer ")
		decoded, err := base64.StdEncoding.DecodeString(token)
		if err != nil {
			return c.Status(401).JSON(fiber.Map{"error": "无效的令牌"})
		}

		username := string(decoded)

		var user models.User
		row := database.DB.QueryRow(
			"SELECT id, username, display_name, password, role FROM users WHERE username = ?",
			username,
		)
		err = row.Scan(&user.ID, &user.Username, &user.DisplayName, &user.Password, &user.Role)
		if err != nil {
			return c.Status(401).JSON(fiber.Map{"error": "用户不存在"})
		}

		c.Locals("user", user)
		return c.Next()
	}
}
