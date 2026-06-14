package middleware

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strings"

	"after-sales-backend/db"
	"after-sales-backend/models"

	"github.com/labstack/echo/v4"
)

type contextKey string

const (
	UserContextKey contextKey = "user"
)

func AuthMiddleware(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c echo.Context) error {
		userID := c.Request().Header.Get("X-User-Id")
		userRole := c.Request().Header.Get("X-User-Role")
		userToken := c.Request().Header.Get("X-User-Token")

		if userID == "" || userRole == "" {
			return c.JSON(http.StatusUnauthorized, models.ErrorResponse(401, "未登录或缺少身份信息"))
		}

		var user models.User
		err := db.DB.QueryRow(
			"SELECT id, username, name, role, token FROM users WHERE id = ?",
			userID,
		).Scan(&user.ID, &user.Username, &user.Name, &user.Role, &user.Token)
		if err == sql.ErrNoRows {
			return c.JSON(http.StatusUnauthorized, models.ErrorResponse(401, "用户不存在"))
		}
		if err != nil {
			return c.JSON(http.StatusInternalServerError, models.ErrorResponse(500, "身份验证失败: "+err.Error()))
		}

		if userToken != "" && user.Token != userToken {
			return c.JSON(http.StatusUnauthorized, models.ErrorResponse(401, "Token 无效"))
		}

		if string(user.Role) != userRole {
			return c.JSON(http.StatusForbidden, models.ErrorResponse(403, "角色不匹配，可能存在越权操作"))
		}

		c.Set(string(UserContextKey), &user)
		return next(c)
	}
}

func GetCurrentUser(c echo.Context) *models.User {
	if u, ok := c.Get(string(UserContextKey)).(*models.User); ok {
		return u
	}
	return nil
}

func RoleRequired(roles ...models.Role) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			user := GetCurrentUser(c)
			if user == nil {
				return c.JSON(http.StatusUnauthorized, models.ErrorResponse(401, "未登录"))
			}
			for _, role := range roles {
				if user.Role == role {
					return next(c)
				}
			}
			roleNames := make([]string, len(roles))
			for i, r := range roles {
				roleNames[i] = string(r)
			}
			return c.JSON(http.StatusForbidden, models.ErrorResponse(
				403,
				"越权操作：当前角色 ["+string(user.Role)+"] 无权限执行此操作，需要角色: "+strings.Join(roleNames, ", "),
			))
		}
	}
}

func BindJSON(c echo.Context, v interface{}) error {
	defer c.Request().Body.Close()
	if err := json.NewDecoder(c.Request().Body).Decode(v); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "请求参数格式错误: "+err.Error())
	}
	return nil
}
