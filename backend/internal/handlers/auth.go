package handlers

import (
	"database/sql"
	"net/http"

	"library-il-system/internal/db"
	"library-il-system/internal/middleware"
	"library-il-system/internal/models"

	"github.com/labstack/echo/v4"
	"golang.org/x/crypto/bcrypt"
)

func Login(c echo.Context) error {
	var req models.LoginRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "请求参数错误"})
	}

	var user models.User
	var passwordHash string
	err := db.GetDB().QueryRow(
		"SELECT id, username, name, role, dept, password_hash FROM users WHERE username = ?",
		req.Username,
	).Scan(&user.ID, &user.Username, &user.Name, &user.Role, &user.Dept, &passwordHash)

	if err == sql.ErrNoRows {
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": "用户名或密码错误"})
	}
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "服务器内部错误"})
	}

	if err := bcrypt.CompareHashAndPassword([]byte(passwordHash), []byte(req.Password)); err != nil {
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": "用户名或密码错误"})
	}

	token, err := middleware.GenerateToken(user.ID, user.Username, string(user.Role), user.Name)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "生成令牌失败"})
	}

	return c.JSON(http.StatusOK, models.LoginResponse{
		Token: token,
		User:  user,
	})
}

func GetCurrentUser(c echo.Context) error {
	user := models.User{
		ID:       middleware.GetUserID(c),
		Username: middleware.GetUsername(c),
		Name:     middleware.GetUserName(c),
		Role:     models.UserRole(middleware.GetUserRole(c)),
	}

	dept := ""
	db.GetDB().QueryRow("SELECT dept FROM users WHERE id = ?", user.ID).Scan(&dept)
	user.Dept = dept

	return c.JSON(http.StatusOK, user)
}

func ListUsers(c echo.Context) error {
	rows, err := db.GetDB().Query("SELECT id, username, name, role, dept FROM users ORDER BY id")
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "查询失败"})
	}
	defer rows.Close()

	users := []models.User{}
	for rows.Next() {
		var u models.User
		if err := rows.Scan(&u.ID, &u.Username, &u.Name, &u.Role, &u.Dept); err != nil {
			continue
		}
		users = append(users, u)
	}

	return c.JSON(http.StatusOK, users)
}
