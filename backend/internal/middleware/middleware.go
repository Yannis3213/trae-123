package middleware

import (
	"net/http"
	"strings"

	"github.com/labstack/echo/v4"

	"library-trace/internal/auth"
	"library-trace/internal/model"
)

type ContextKey string

const UserClaimsKey ContextKey = "user_claims"

func AuthMiddleware() echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			authHeader := c.Request().Header.Get("Authorization")
			if authHeader == "" {
				return c.JSON(http.StatusUnauthorized, map[string]string{"error": "缺少授权凭证"})
			}
			parts := strings.Split(authHeader, " ")
			if len(parts) != 2 || parts[0] != "Bearer" {
				return c.JSON(http.StatusUnauthorized, map[string]string{"error": "授权凭证格式错误"})
			}
			claims, err := auth.ParseToken(parts[1])
			if err != nil {
				return c.JSON(http.StatusUnauthorized, map[string]string{"error": "授权凭证无效或已过期"})
			}
			c.Set(string(UserClaimsKey), claims)
			return next(c)
		}
	}
}

func RoleMiddleware(allowedRoles ...model.Role) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			claims, ok := c.Get(string(UserClaimsKey)).(*auth.Claims)
			if !ok {
				return c.JSON(http.StatusUnauthorized, map[string]string{"error": "用户未认证"})
			}
			for _, r := range allowedRoles {
				if claims.Role == r {
					return next(c)
				}
			}
			return c.JSON(http.StatusForbidden, map[string]string{"error": "当前身份无权限执行此操作"})
		}
	}
}

func GetClaims(c echo.Context) *auth.Claims {
	claims, _ := c.Get(string(UserClaimsKey)).(*auth.Claims)
	return claims
}
