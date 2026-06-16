package handlers

import (
	"crypto/rand"
	"encoding/hex"
	"net/http"

	"github.com/labstack/echo/v4"

	"coldchain-inspection/db"
	"coldchain-inspection/models"
)

func genID() string {
	b := make([]byte, 8)
	rand.Read(b)
	return hex.EncodeToString(b)
}

func userIDFromContext(c echo.Context) string {
	return c.Request().Header.Get("X-User-ID")
}

func userRoleFromContext(c echo.Context) string {
	return c.Request().Header.Get("X-User-Role")
}

func Login(c echo.Context) error {
	var req models.LoginRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, models.ApiError{Type: "材料", Message: "请求格式错误"})
	}

	var user models.User
	var pass string
	err := db.DB.QueryRow(`SELECT id, username, password, role, name, COALESCE(store,''), COALESCE(region,'') FROM users WHERE username=?`, req.Username).
		Scan(&user.ID, &user.Username, &pass, &user.Role, &user.Name, &user.Store, &user.Region)
	if err != nil {
		return c.JSON(http.StatusUnauthorized, models.ApiError{Type: "权限", Message: "用户名或密码错误"})
	}
	if pass != req.Password {
		return c.JSON(http.StatusUnauthorized, models.ApiError{Type: "权限", Message: "用户名或密码错误"})
	}

	token := "token_" + user.ID + "_" + genID()
	return c.JSON(http.StatusOK, models.LoginResponse{User: user, Token: token})
}

func ListUsers(c echo.Context) error {
	role := c.QueryParam("role")
	rows, err := db.DB.Query(`SELECT id, username, role, name, COALESCE(store,''), COALESCE(region,'') FROM users WHERE (?='' OR role=?) ORDER BY name`, role, role)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ApiError{Type: "状态", Message: err.Error()})
	}
	defer rows.Close()

	users := []models.User{}
	for rows.Next() {
		var u models.User
		rows.Scan(&u.ID, &u.Username, &u.Role, &u.Name, &u.Store, &u.Region)
		users = append(users, u)
	}
	return c.JSON(http.StatusOK, users)
}
