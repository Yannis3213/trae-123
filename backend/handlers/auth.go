package handlers

import (
	"crypto/sha256"
	"fmt"
	"net/http"

	"gas-application-system/db"
	"gas-application-system/middleware"
	"gas-application-system/models"

	"github.com/labstack/echo/v4"
)

func Login(c echo.Context) error {
	var req models.LoginRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求格式错误"})
	}
	if req.Username == "" || req.Password == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "用户名和密码不能为空"})
	}

	h := sha256.Sum256([]byte(req.Password))
	passwordHash := fmt.Sprintf("%x", h)

	var user models.User
	err := db.DB.QueryRow(
		"SELECT id, username, password_hash, role, display_name FROM users WHERE username = ?",
		req.Username,
	).Scan(&user.ID, &user.Username, &user.PasswordHash, &user.Role, &user.DisplayName)
	if err != nil {
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": "用户名或密码错误"})
	}
	if user.PasswordHash != passwordHash {
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": "用户名或密码错误"})
	}

	token, err := middleware.GenerateToken(models.Claims{
		Username: user.Username,
		Role:     user.Role,
		UserID:   user.ID,
	})
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "生成令牌失败"})
	}

	return c.JSON(http.StatusOK, models.LoginResponse{
		Token: token,
		User:  user,
	})
}
