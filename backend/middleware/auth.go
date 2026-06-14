package middleware

import (
	"strconv"

	"backend/database"
	"backend/models"

	"github.com/gofiber/fiber/v2"
)

func AuthRequired() fiber.Handler {
	return func(c *fiber.Ctx) error {
		authHeader := c.Get("Authorization")
		if authHeader == "" {
			return c.Status(fiber.StatusUnauthorized).JSON(models.ErrorResponse{
				Error: "未提供认证信息",
				Code:  "UNAUTHORIZED",
			})
		}

		if len(authHeader) < 7 || authHeader[:7] != "Bearer " {
			return c.Status(fiber.StatusUnauthorized).JSON(models.ErrorResponse{
				Error: "认证格式错误",
				Code:  "UNAUTHORIZED",
			})
		}

		token := authHeader[7:]
		userID, err := strconv.ParseInt(token, 10, 64)
		if err != nil {
			return c.Status(fiber.StatusUnauthorized).JSON(models.ErrorResponse{
				Error: "无效的认证令牌",
				Code:  "UNAUTHORIZED",
			})
		}

		var user models.User
		err = database.DB.QueryRow(
			"SELECT id, username, display_name, role, created_at FROM users WHERE id = ?",
			userID,
		).Scan(&user.ID, &user.Username, &user.DisplayName, &user.Role, &user.CreatedAt)
		if err != nil {
			return c.Status(fiber.StatusUnauthorized).JSON(models.ErrorResponse{
				Error: "用户不存在",
				Code:  "UNAUTHORIZED",
			})
		}

		c.Locals("userID", user.ID)
		c.Locals("username", user.Username)
		c.Locals("displayName", user.DisplayName)
		c.Locals("userRole", user.Role)
		c.Locals("user", user)

		return c.Next()
	}
}
