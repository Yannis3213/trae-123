package handlers

import (
	"backend/database"
	"backend/models"
	"encoding/base64"

	"github.com/gofiber/fiber/v2"
)

func Login(c *fiber.Ctx) error {
	var req models.LoginRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	if req.Username == "" || req.Password == "" {
		return c.Status(400).JSON(fiber.Map{"error": "用户名和密码不能为空"})
	}

	var user models.User
	row := database.DB.QueryRow(
		"SELECT id, username, display_name, password, role FROM users WHERE username = ?",
		req.Username,
	)
	err := row.Scan(&user.ID, &user.Username, &user.DisplayName, &user.Password, &user.Role)
	if err != nil {
		return c.Status(401).JSON(fiber.Map{"error": "用户名或密码错误"})
	}

	if user.Password != req.Password {
		return c.Status(401).JSON(fiber.Map{"error": "用户名或密码错误"})
	}

	token := base64.StdEncoding.EncodeToString([]byte(user.Username))

	return c.JSON(models.LoginResponse{
		Token: token,
		User:  user,
	})
}

func GetMe(c *fiber.Ctx) error {
	user := c.Locals("user").(models.User)
	return c.JSON(user)
}
