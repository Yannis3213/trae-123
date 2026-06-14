package handlers

import (
	"crypto/rand"
	"encoding/hex"
	"net/http"
	"time"

	"after-sales-backend/db"
	"after-sales-backend/models"

	"github.com/labstack/echo/v4"
)

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

func Login(c echo.Context) error {
	var req LoginRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse(400, "参数错误: "+err.Error()))
	}

	var user models.User
	err := db.DB.QueryRow(
		"SELECT id, username, password, name, role, token FROM users WHERE username = ?",
		req.Username,
	).Scan(&user.ID, &user.Username, &user.Password, &user.Name, &user.Role, &user.Token)

	if err != nil {
		return c.JSON(http.StatusUnauthorized, models.ErrorResponse(401, "用户名或密码错误"))
	}

	if user.Password != req.Password {
		return c.JSON(http.StatusUnauthorized, models.ErrorResponse(401, "用户名或密码错误"))
	}

	newToken := generateToken()
	_, _ = db.DB.Exec("UPDATE users SET token = ? WHERE id = ?", newToken, user.ID)
	user.Token = newToken

	return c.JSON(http.StatusOK, models.SuccessResponse(user))
}

func GetDemoUsers(c echo.Context) error {
	rows, err := db.DB.Query("SELECT id, username, name, role, token FROM users ORDER BY id")
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "查询失败: "+err.Error()))
	}
	defer rows.Close()

	var users []models.User
	for rows.Next() {
		var u models.User
		if err := rows.Scan(&u.ID, &u.Username, &u.Name, &u.Role, &u.Token); err != nil {
			continue
		}
		users = append(users, u)
	}
	return c.JSON(http.StatusOK, models.SuccessResponse(users))
}

func generateToken() string {
	b := make([]byte, 16)
	rand.Read(b)
	return "token_" + hex.EncodeToString(b) + "_" + time.Now().Format("20060102150405")
}
