package middleware

import (
	"adjustment-system/utils"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
)

func AuthMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" {
			utils.ErrorWithStatus(c, http.StatusUnauthorized, utils.ErrCodeUnauthorized, "未提供认证令牌")
			c.Abort()
			return
		}

		parts := strings.SplitN(authHeader, " ", 2)
		if !(len(parts) == 2 && parts[0] == "Bearer") {
			utils.ErrorWithStatus(c, http.StatusUnauthorized, utils.ErrCodeUnauthorized, "认证令牌格式错误")
			c.Abort()
			return
		}

		claims, err := utils.ParseToken(parts[1])
		if err != nil {
			utils.ErrorWithStatus(c, http.StatusUnauthorized, utils.ErrCodeUnauthorized, "无效的认证令牌")
			c.Abort()
			return
		}

		c.Set("user_id", claims.UserID)
		c.Set("username", claims.Username)
		c.Set("role", claims.Role)
		c.Next()
	}
}

func RoleMiddleware(allowedRoles ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		role, exists := c.Get("role")
		if !exists {
			utils.ErrorWithStatus(c, http.StatusUnauthorized, utils.ErrCodeUnauthorized, "未授权")
			c.Abort()
			return
		}

		roleStr, ok := role.(string)
		if !ok {
			utils.ErrorWithStatus(c, http.StatusForbidden, utils.ErrCodeForbidden, "角色信息错误")
			c.Abort()
			return
		}

		allowed := false
		for _, r := range allowedRoles {
			if r == roleStr {
				allowed = true
				break
			}
		}

		if !allowed {
			utils.ErrorWithStatus(c, http.StatusForbidden, utils.ErrCodePermission, "无权限执行此操作")
			c.Abort()
			return
		}

		c.Next()
	}
}
