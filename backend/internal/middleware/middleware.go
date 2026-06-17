package middleware

import (
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

type contextKey string

const UserContextKey contextKey = "user"

type UserClaims struct {
	Username string `json:"username"`
	Role     string `json:"role"`
	Name     string `json:"name"`
}

func CORS() gin.HandlerFunc {
	origin := os.Getenv("CORS_ORIGIN")
	if origin == "" {
		origin = "http://localhost:3009"
	}

	return func(c *gin.Context) {
		c.Writer.Header().Set("Access-Control-Allow-Origin", origin)
		c.Writer.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		c.Writer.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		c.Writer.Header().Set("Access-Control-Allow-Credentials", "true")

		if c.Request.Method == "OPTIONS" {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}

		c.Next()
	}
}

func Logger() gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		path := c.Request.URL.Path
		method := c.Request.Method

		c.Next()

		latency := time.Since(start)
		statusCode := c.Writer.Status()
		clientIP := c.ClientIP()

		gin.DefaultWriter.Write([]byte(
			time.Now().Format("2006/01/02 - 15:04:05") + " | " +
				strconv.Itoa(statusCode) + " | " +
				latency.String() + " | " +
				clientIP + " | " +
				method + " | " +
				path + "\n",
		))
	}
}

func Auth() gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" {
			c.JSON(http.StatusUnauthorized, gin.H{
				"code":    40100,
				"message": "未授权，请先登录",
			})
			c.Abort()
			return
		}

		parts := strings.SplitN(authHeader, " ", 2)
		if !(len(parts) == 2 && parts[0] == "Bearer") {
			c.JSON(http.StatusUnauthorized, gin.H{
				"code":    40100,
				"message": "授权格式错误",
			})
			c.Abort()
			return
		}

		token := parts[1]
		claims, err := parseToken(token)
		if err != nil {
			c.JSON(http.StatusUnauthorized, gin.H{
				"code":    40100,
				"message": "无效的授权凭证",
			})
			c.Abort()
			return
		}

		c.Set(string(UserContextKey), claims)
		c.Next()
	}
}

func parseToken(token string) (*UserClaims, error) {
	parts := strings.Split(token, ":")
	if len(parts) != 3 {
		return nil, http.ErrNoCookie
	}
	return &UserClaims{
		Username: parts[0],
		Role:     parts[1],
		Name:     parts[2],
	}, nil
}

func GenerateToken(username, role, name string) string {
	return username + ":" + role + ":" + name
}

func GetCurrentUser(c *gin.Context) *UserClaims {
	user, exists := c.Get(string(UserContextKey))
	if !exists {
		return nil
	}
	claims, ok := user.(*UserClaims)
	if !ok {
		return nil
	}
	return claims
}
