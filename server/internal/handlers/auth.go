package handlers

import (
	"follow-up-system/internal/database"
	"net/http"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

func Login(c *fiber.Ctx) error {
	var req LoginRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"error": "请求参数错误",
		})
	}

	var user database.User
	result := database.DB.Where("username = ? AND password = ?", req.Username, req.Password).First(&user)
	if result.Error != nil {
		return c.Status(http.StatusUnauthorized).JSON(fiber.Map{
			"error": "用户名或密码错误",
		})
	}

	sessionID := uuid.New().String()

	return c.JSON(fiber.Map{
		"message":   "登录成功",
		"token":     sessionID,
		"user":      user,
		"sessionId": sessionID,
	})
}

func GetUsers(c *fiber.Ctx) error {
	var users []database.User
	result := database.DB.Find(&users)
	if result.Error != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"error": result.Error.Error(),
		})
	}
	return c.JSON(users)
}
