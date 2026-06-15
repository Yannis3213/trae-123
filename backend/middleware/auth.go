package middleware

import (
	"net/http"
	"strings"

	"gas-application-system/models"

	"github.com/golang-jwt/jwt/v5"
	"github.com/labstack/echo/v4"
)

var jwtSecret = []byte("gas-system-secret-2024")

func GenerateToken(claims models.Claims) (string, error) {
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"username": claims.Username,
		"role":     claims.Role,
		"user_id":  claims.UserID,
	})
	return token.SignedString(jwtSecret)
}

func ParseToken(tokenStr string) (*models.Claims, error) {
	token, err := jwt.Parse(tokenStr, func(token *jwt.Token) (interface{}, error) {
		return jwtSecret, nil
	})
	if err != nil || !token.Valid {
		return nil, err
	}
	claims := token.Claims.(jwt.MapClaims)
	return &models.Claims{
		Username: claims["username"].(string),
		Role:     claims["role"].(string),
		UserID:   int(claims["user_id"].(float64)),
	}, nil
}

func Auth() echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			authHeader := c.Request().Header.Get("Authorization")
			if authHeader == "" {
				return c.JSON(http.StatusUnauthorized, map[string]string{"error": "缺少认证信息"})
			}
			parts := strings.SplitN(authHeader, " ", 2)
			if len(parts) != 2 || parts[0] != "Bearer" {
				return c.JSON(http.StatusUnauthorized, map[string]string{"error": "认证格式错误"})
			}
			claims, err := ParseToken(parts[1])
			if err != nil {
				return c.JSON(http.StatusUnauthorized, map[string]string{"error": "无效的令牌"})
			}
			c.Set("claims", claims)
			return next(c)
		}
	}
}

func RoleAuth(allowedRoles ...string) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			claims, ok := c.Get("claims").(*models.Claims)
			if !ok {
				return c.JSON(http.StatusUnauthorized, map[string]string{"error": "未认证"})
			}
			for _, role := range allowedRoles {
				if claims.Role == role {
					return next(c)
				}
			}
			return c.JSON(http.StatusForbidden, map[string]string{"error": "权限不足"})
		}
	}
}
