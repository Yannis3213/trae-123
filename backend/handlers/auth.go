package handlers

import (
	"backend/database"
	"backend/models"
	"strconv"

	"github.com/gofiber/fiber/v2"
)

func Login(c *fiber.Ctx) error {
	var req models.LoginRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: "请求格式错误",
			Code:  "BAD_REQUEST",
		})
	}

	if req.Username == "" {
		return c.Status(fiber.StatusBadRequest).JSON(models.ErrorResponse{
			Error: "用户名不能为空",
			Code:  "BAD_REQUEST",
		})
	}

	var user models.User
	err := database.DB.QueryRow(
		"SELECT id, username, display_name, role, created_at FROM users WHERE username = ?",
		req.Username,
	).Scan(&user.ID, &user.Username, &user.DisplayName, &user.Role, &user.CreatedAt)
	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(models.ErrorResponse{
			Error: "用户不存在",
			Code:  "USER_NOT_FOUND",
		})
	}

	token := int64ToStr(user.ID)

	return c.JSON(fiber.Map{
		"user":  user,
		"token": token,
	})
}

func GetMe(c *fiber.Ctx) error {
	user := c.Locals("user").(models.User)
	return c.JSON(fiber.Map{
		"user": user,
	})
}

func int64ToStr(n int64) string {
	return strconv.FormatInt(n, 10)
}
