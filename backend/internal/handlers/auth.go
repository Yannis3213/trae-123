package handlers

import (
	"database/sql"
	"net/http"
	"park-investment-system/internal/database"
	"park-investment-system/internal/middleware"
	"park-investment-system/internal/models"

	"github.com/labstack/echo/v4"
	"golang.org/x/crypto/bcrypt"
)

func Login(c echo.Context) error {
	var req models.LoginRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "参数错误"})
	}

	var user models.User
	var hashedPassword string
	err := database.DB.QueryRow(`
		SELECT id, username, password, role, name 
		FROM users 
		WHERE username = ?
	`, req.Username).Scan(&user.ID, &user.Username, &hashedPassword, &user.Role, &user.Name)

	if err == sql.ErrNoRows {
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": "用户名或密码错误"})
	}
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "数据库错误"})
	}

	if err := bcrypt.CompareHashAndPassword([]byte(hashedPassword), []byte(req.Password)); err != nil {
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": "用户名或密码错误"})
	}

	token := middleware.GenerateToken(user.ID, user.Name, user.Role)

	return c.JSON(http.StatusOK, models.LoginResponse{
		Token: token,
		User:  user,
	})
}

func GetCurrentUser(c echo.Context) error {
	userID, _ := c.Get("userID").(string)
	userName, _ := c.Get("userName").(string)
	userRole, _ := c.Get("userRole").(string)

	return c.JSON(http.StatusOK, models.User{
		ID:       userID,
		Username: "",
		Role:     userRole,
		Name:     userName,
	})
}

func GetUsers(c echo.Context) error {
	rows, err := database.DB.Query(`
		SELECT id, username, role, name 
		FROM users 
		ORDER BY role, name
	`)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "查询失败"})
	}
	defer rows.Close()

	var users []models.User
	for rows.Next() {
		var u models.User
		if err := rows.Scan(&u.ID, &u.Username, &u.Role, &u.Name); err != nil {
			continue
		}
		users = append(users, u)
	}

	return c.JSON(http.StatusOK, users)
}

func GetCommissioners(c echo.Context) error {
	rows, err := database.DB.Query(`
		SELECT id, username, role, name 
		FROM users 
		WHERE role = ?
		ORDER BY name
	`, models.RoleCommissioner)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "查询失败"})
	}
	defer rows.Close()

	var users []models.User
	for rows.Next() {
		var u models.User
		if err := rows.Scan(&u.ID, &u.Username, &u.Role, &u.Name); err != nil {
			continue
		}
		users = append(users, u)
	}

	return c.JSON(http.StatusOK, users)
}
