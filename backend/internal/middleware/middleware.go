package middleware

import (
	"net/http"
	"strings"
	"time"

	"github.com/labstack/echo/v4"
	emw "github.com/labstack/echo/v4/middleware"
)

func CORS() echo.MiddlewareFunc {
	return emw.CORSWithConfig(emw.CORSConfig{
		AllowOrigins: []string{
			"http://localhost:3008",
			"http://127.0.0.1:3008",
		},
		AllowMethods: []string{
			http.MethodGet,
			http.MethodPost,
			http.MethodPut,
			http.MethodPatch,
			http.MethodDelete,
			http.MethodOptions,
		},
		AllowHeaders: []string{
			echo.HeaderOrigin,
			echo.HeaderContentType,
			echo.HeaderAccept,
			echo.HeaderAuthorization,
			"X-Requested-With",
		},
		AllowCredentials: true,
		MaxAge:           86400,
	})
}

func Logger() echo.MiddlewareFunc {
	return emw.LoggerWithConfig(emw.LoggerConfig{
		Format: `[${time_rfc3339}] ${status} ${method} ${path} ${latency_human}` + "\n",
	})
}

func Recover() echo.MiddlewareFunc {
	return emw.Recover()
}

func AuthMiddleware() echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			auth := c.Request().Header.Get("Authorization")
			if auth == "" {
				return c.JSON(http.StatusUnauthorized, map[string]string{"error": "未提供认证令牌"})
			}

			parts := strings.Split(auth, " ")
			if len(parts) != 2 || parts[0] != "Bearer" {
				return c.JSON(http.StatusUnauthorized, map[string]string{"error": "认证格式错误"})
			}

			token := parts[1]
			userID, userName, userRole, ok := validateToken(token)
			if !ok {
				return c.JSON(http.StatusUnauthorized, map[string]string{"error": "认证令牌无效"})
			}

			c.Set("userID", userID)
			c.Set("userName", userName)
			c.Set("userRole", userRole)

			return next(c)
		}
	}
}

var tokens = make(map[string]tokenInfo)

type tokenInfo struct {
	UserID   string
	UserName string
	UserRole string
	Expires  time.Time
}

func GenerateToken(userID, userName, userRole string) string {
	token := "token_" + userID + "_" + time.Now().Format("20060102150405")
	tokens[token] = tokenInfo{
		UserID:   userID,
		UserName: userName,
		UserRole: userRole,
		Expires:  time.Now().Add(24 * time.Hour),
	}
	return token
}

func validateToken(token string) (string, string, string, bool) {
	info, ok := tokens[token]
	if !ok {
		return "", "", "", false
	}
	if time.Now().After(info.Expires) {
		delete(tokens, token)
		return "", "", "", false
	}
	return info.UserID, info.UserName, info.UserRole, true
}

func RoleMiddleware(allowedRoles ...string) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			userRole, ok := c.Get("userRole").(string)
			if !ok {
				return c.JSON(http.StatusForbidden, map[string]string{"error": "无法获取用户角色"})
			}

			for _, role := range allowedRoles {
				if userRole == role {
					return next(c)
				}
			}

			return c.JSON(http.StatusForbidden, map[string]string{"error": "权限不足"})
		}
	}
}
