package handlers

import (
	"github.com/labstack/echo/v4"
	"invoice-system/database"
	"invoice-system/middleware"
	"invoice-system/models"
	"invoice-system/utils"
)

func GetCurrentUserInfo(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return utils.Unauthorized(c, "请先登录")
	}

	var dbUser models.User
	err := database.DB.QueryRow(`
		SELECT id, username, name, role FROM users WHERE username = ?
	`, user.Username).Scan(&dbUser.ID, &dbUser.Username, &dbUser.Name, &dbUser.Role)

	if err != nil {
		return utils.Success(c, user)
	}

	return utils.Success(c, dbUser)
}

func GetUserList(c echo.Context) error {
	rows, err := database.DB.Query(`
		SELECT id, username, name, role FROM users ORDER BY id ASC
	`)
	if err != nil {
		return utils.Error(c, 500, "查询失败")
	}
	defer rows.Close()

	var users []models.User
	for rows.Next() {
		var u models.User
		err := rows.Scan(&u.ID, &u.Username, &u.Name, &u.Role)
		if err != nil {
			continue
		}
		users = append(users, u)
	}

	if users == nil {
		users = []models.User{}
	}

	return utils.Success(c, users)
}

func Login(c echo.Context) error {
	var req struct {
		Username string `json:"username"`
	}
	if err := c.Bind(&req); err != nil {
		return utils.BadRequest(c, "参数错误")
	}

	if req.Username == "" {
		return utils.BadRequest(c, "用户名不能为空")
	}

	var user models.User
	err := database.DB.QueryRow(`
		SELECT id, username, name, role FROM users WHERE username = ?
	`, req.Username).Scan(&user.ID, &user.Username, &user.Name, &user.Role)

	if err != nil {
		return utils.NotFound(c, "用户不存在")
	}

	return utils.Success(c, map[string]interface{}{
		"user": user,
		"token": "demo-token-" + user.Username,
	})
}
