package middleware

import (
	"net/http"
	"net/url"
	"strings"

	"github.com/labstack/echo/v4"
)

type contextKey string

const UserKey contextKey = "user"

func RoleAuth(allowedRoles ...string) echo.MiddlewareFunc {
	roleSet := make(map[string]bool)
	for _, r := range allowedRoles {
		roleSet[r] = true
	}
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			role := c.Request().Header.Get("X-User-Role")
			if role == "" {
				return c.JSON(http.StatusUnauthorized, map[string]string{"error": "缺少用户角色信息"})
			}
			if !roleSet[role] {
				return c.JSON(http.StatusForbidden, map[string]string{"error": "越权操作：当前角色无此权限"})
			}
			c.Set("userRole", role)
			userID := c.Request().Header.Get("X-User-ID")
			if userID != "" {
				c.Set("userID", userID)
			}
			userName := c.Request().Header.Get("X-User-Name")
			if userName != "" {
				c.Set("userName", userName)
			}
			return next(c)
		}
	}
}

func CORSWithPort(origin string) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			req := c.Request()
			resp := c.Response()

			if req.Method == http.MethodOptions {
				resp.Header().Set("Access-Control-Allow-Origin", origin)
				resp.Header().Set("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,PATCH,OPTIONS")
				resp.Header().Set("Access-Control-Allow-Headers", "Content-Type,X-User-ID,X-User-Role,X-User-Name,Authorization")
				resp.Header().Set("Access-Control-Max-Age", "86400")
				resp.Header().Set("Access-Control-Allow-Credentials", "true")
				return c.NoContent(http.StatusNoContent)
			}

			resp.Header().Set("Access-Control-Allow-Origin", origin)
			resp.Header().Set("Access-Control-Allow-Headers", "Content-Type,X-User-ID,X-User-Role,X-User-Name,Authorization")
			resp.Header().Set("Access-Control-Allow-Credentials", "true")

			return next(c)
		}
	}
}

func ExtractUser(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c echo.Context) error {
		userIDStr := c.Request().Header.Get("X-User-ID")
		userRole := c.Request().Header.Get("X-User-Role")
		userName := c.Request().Header.Get("X-User-Name")

		if decoded, err := url.QueryUnescape(userName); err == nil {
			userName = decoded
		}

		if userIDStr != "" {
			c.Set("userID", userIDStr)
		}
		if userRole != "" {
			c.Set("userRole", userRole)
		}
		if userName != "" {
			c.Set("userName", userName)
		}
		return next(c)
	}
}

func GetUserIDs(c echo.Context) (string, string, string) {
	userID, _ := c.Get("userID").(string)
	userRole, _ := c.Get("userRole").(string)
	userName, _ := c.Get("userName").(string)
	return userID, userRole, userName
}

func NormalizeRole(role string) string {
	r := strings.TrimSpace(strings.ToLower(role))
	switch r {
	case "specialist":
		return "specialist"
	case "supervisor":
		return "supervisor"
	case "director":
		return "director"
	default:
		return ""
	}
}
