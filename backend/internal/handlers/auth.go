package handlers

import (
	"database/sql"
	"time"

	"github.com/gofiber/fiber/v2"
	"golang.org/x/crypto/bcrypt"
	"k12-service-order/internal/database"
	"k12-service-order/internal/middleware"
	"k12-service-order/internal/models"
)

func Login(c *fiber.Ctx) error {
	var req models.LoginRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	var user models.User
	var hashedPassword string
	err := database.DB.QueryRow(
		"SELECT id, username, password, role, name, created_at FROM users WHERE username = ?",
		req.Username,
	).Scan(&user.ID, &user.Username, &hashedPassword, &user.Role, &user.Name, &user.CreatedAt)

	if err == sql.ErrNoRows {
		return c.Status(401).JSON(fiber.Map{"error": "用户名或密码错误"})
	}
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "数据库错误"})
	}

	err = bcrypt.CompareHashAndPassword([]byte(hashedPassword), []byte(req.Password))
	if err != nil {
		return c.Status(401).JSON(fiber.Map{"error": "用户名或密码错误"})
	}

	token := user.Username

	return c.JSON(models.LoginResponse{
		Token: token,
		User:  &user,
	})
}

func GetCurrentUser(c *fiber.Ctx) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return c.Status(401).JSON(fiber.Map{"error": "未授权访问"})
	}
	return c.JSON(user)
}

func GetAllUsers(c *fiber.Ctx) error {
	rows, err := database.DB.Query("SELECT id, username, role, name, created_at FROM users ORDER BY id")
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "数据库错误"})
	}
	defer rows.Close()

	var users []models.User
	for rows.Next() {
		var u models.User
		err := rows.Scan(&u.ID, &u.Username, &u.Role, &u.Name, &u.CreatedAt)
		if err != nil {
			continue
		}
		users = append(users, u)
	}

	return c.JSON(users)
}

func GetUserInfoByID(id int64) (*models.User, error) {
	var user models.User
	err := database.DB.QueryRow(
		"SELECT id, username, role, name, created_at FROM users WHERE id = ?",
		id,
	).Scan(&user.ID, &user.Username, &user.Role, &user.Name, &user.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &user, nil
}

func Logout(c *fiber.Ctx) error {
	return c.JSON(fiber.Map{"message": "登出成功"})
}

func generateOrderNo() string {
	now := time.Now()
	return "SO" + now.Format("20060102") + "-" + time.Now().Format("150405")
}
