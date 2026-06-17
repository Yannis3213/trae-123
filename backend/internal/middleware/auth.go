package middleware

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
)

var jwtSecret = []byte("pr-team-system-secret-key-2025")

type Claims struct {
	UserID   int    `json:"user_id"`
	Username string `json:"username"`
	RealName string `json:"real_name"`
	Role     string `json:"role"`
	jwt.RegisteredClaims
}

type UserContext struct {
	UserID   int
	Username string
	RealName string
	Role     string
}

func GenerateToken(userID int, username, realName, role string) (string, error) {
	claims := Claims{
		UserID:   userID,
		Username: username,
		RealName: realName,
		Role:     role,
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString(jwtSecret)
}

func AuthMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "未提供认证令牌"})
			c.Abort()
			return
		}

		parts := strings.Split(authHeader, " ")
		if len(parts) != 2 || parts[0] != "Bearer" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "认证格式错误"})
			c.Abort()
			return
		}

		tokenStr := parts[1]
		claims := &Claims{}
		token, err := jwt.ParseWithClaims(tokenStr, claims, func(token *jwt.Token) (interface{}, error) {
			return jwtSecret, nil
		})

		if err != nil || !token.Valid {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "认证令牌无效或已过期"})
			c.Abort()
			return
		}

		c.Set("user", &UserContext{
			UserID:   claims.UserID,
			Username: claims.Username,
			RealName: claims.RealName,
			Role:     claims.Role,
		})
		c.Next()
	}
}

func RoleMiddleware(allowedRoles ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		user, exists := c.Get("user")
		if !exists {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "用户未认证"})
			c.Abort()
			return
		}
		uc := user.(*UserContext)

		for _, role := range allowedRoles {
			if uc.Role == role {
				c.Next()
				return
			}
		}
		c.JSON(http.StatusForbidden, gin.H{"error": "权限不足，需要角色: " + strings.Join(allowedRoles, "/")})
		c.Abort()
	}
}

func GetUser(c *gin.Context) *UserContext {
	user, exists := c.Get("user")
	if !exists {
		return nil
	}
	return user.(*UserContext)
}
