package middleware

import (
	"context"
	"net/http"
	"strings"
	"time"

	"trae-123-inspection/internal/models"

	"github.com/golang-jwt/jwt/v5"
	"github.com/labstack/echo/v4"
)

var JWTSecret = []byte("inspection-secret-key-2026")

type JWTCustomClaims struct {
	UserID   int    `json:"user_id"`
	Username string `json:"username"`
	Role     string `json:"role"`
	RealName string `json:"real_name"`
	jwt.RegisteredClaims
}

type UserContext struct {
	UserID   int    `json:"user_id"`
	Username string `json:"username"`
	Role     string `json:"role"`
	RealName string `json:"real_name"`
}

func GenerateToken(user *models.User) (string, error) {
	claims := JWTCustomClaims{
		UserID:   user.ID,
		Username: user.Username,
		Role:     user.Role,
		RealName: user.RealName,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(24 * time.Hour)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
			Issuer:    "inspection-system",
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString(JWTSecret)
}

func AuthMiddleware() echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			authHeader := c.Request().Header.Get("Authorization")
			if authHeader == "" {
				return c.JSON(http.StatusUnauthorized, models.ErrorResponse{
					Code:    "AUTH_REQUIRED",
					Message: "未提供认证令牌",
				})
			}

			parts := strings.Split(authHeader, " ")
			if len(parts) != 2 || parts[0] != "Bearer" {
				return c.JSON(http.StatusUnauthorized, models.ErrorResponse{
					Code:    "INVALID_AUTH_FORMAT",
					Message: "认证格式错误，应为 Bearer {token}",
				})
			}

			tokenStr := parts[1]
			claims := &JWTCustomClaims{}
			token, err := jwt.ParseWithClaims(tokenStr, claims, func(token *jwt.Token) (interface{}, error) {
				return JWTSecret, nil
			})

			if err != nil || !token.Valid {
				return c.JSON(http.StatusUnauthorized, models.ErrorResponse{
					Code:    "INVALID_TOKEN",
					Message: "无效的认证令牌",
				})
			}

			userCtx := &UserContext{
				UserID:   claims.UserID,
				Username: claims.Username,
				Role:     claims.Role,
				RealName: claims.RealName,
			}

			c.Set("user", userCtx)

			ctx := context.WithValue(c.Request().Context(), "user", userCtx)
			c.SetRequest(c.Request().WithContext(ctx))

			return next(c)
		}
	}
}

func GetUser(c echo.Context) *UserContext {
	user, ok := c.Get("user").(*UserContext)
	if !ok {
		return nil
	}
	return user
}

func RoleMiddleware(allowedRoles ...string) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			user := GetUser(c)
			if user == nil {
				return c.JSON(http.StatusUnauthorized, models.ErrorResponse{
					Code:    "AUTH_REQUIRED",
					Message: "请先登录",
				})
			}

			for _, role := range allowedRoles {
				if user.Role == role {
					return next(c)
				}
			}

			return c.JSON(http.StatusForbidden, models.ErrorResponse{
				Code:    "PERMISSION_DENIED",
				Message: "权限不足，无法执行此操作",
				Details: "需要角色: " + strings.Join(allowedRoles, ", "),
			})
		}
	}
}

func CORSMiddleware() echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			c.Response().Header().Set("Access-Control-Allow-Origin", "http://localhost:3009")
			c.Response().Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
			c.Response().Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
			c.Response().Header().Set("Access-Control-Allow-Credentials", "true")

			if c.Request().Method == "OPTIONS" {
				return c.NoContent(http.StatusNoContent)
			}

			return next(c)
		}
	}
}
