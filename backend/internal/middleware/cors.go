package middleware

import (
	"net/http"
	"strings"

	"github.com/labstack/echo/v4"
	echomiddleware "github.com/labstack/echo/v4/middleware"
)

func CORS(frontendURL string) echo.MiddlewareFunc {
	return echomiddleware.CORSWithConfig(echomiddleware.CORSConfig{
		AllowOrigins: []string{frontendURL},
		AllowMethods: []string{
			http.MethodGet,
			http.MethodPost,
			http.MethodPut,
			http.MethodDelete,
			http.MethodOptions,
			http.MethodPatch,
		},
		AllowHeaders: []string{
			echo.HeaderOrigin,
			echo.HeaderContentType,
			echo.HeaderAccept,
			echo.HeaderAuthorization,
			"X-Role",
			"X-User-Id",
			"X-User-Name",
			"X-Version",
		},
		ExposeHeaders: []string{
			"X-Total-Count",
			"X-Version",
		},
		AllowCredentials: true,
		MaxAge:           86400,
	})
}

func RoleContext() echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			role := c.Request().Header.Get("X-Role")
			userID := c.Request().Header.Get("X-User-Id")
			userName := c.Request().Header.Get("X-User-Name")

			if role == "" {
				role = "personnel"
			}
			if userID == "" {
				userID = "system"
			}
			if userName == "" {
				userName = "系统用户"
			}

			c.Set("role", strings.ToLower(role))
			c.Set("userID", userID)
			c.Set("userName", userName)

			return next(c)
		}
	}
}

func Logger() echo.MiddlewareFunc {
	return echomiddleware.LoggerWithConfig(echomiddleware.LoggerConfig{
		Format: "${time_rfc3339} ${status} ${method} ${uri} ${remote_ip} ${latency_human}\n",
	})
}

func Recover() echo.MiddlewareFunc {
	return echomiddleware.Recover()
}
