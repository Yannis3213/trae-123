package middleware

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"insurance-backend/config"
)

func GetUserRole(c *gin.Context) string {
	role, _ := c.Get("role")
	if roleStr, ok := role.(string); ok {
		return roleStr
	}
	return ""
}

func GetUserID(c *gin.Context) uint {
	uid, _ := c.Get("user_id")
	if uidUint, ok := uid.(uint); ok {
		return uidUint
	}
	return 0
}

func IsManager(c *gin.Context) bool {
	return GetUserRole(c) == config.RoleManager
}

func IsUnderwriter(c *gin.Context) bool {
	return GetUserRole(c) == config.RoleUnderwriter
}

func IsAuditor(c *gin.Context) bool {
	return GetUserRole(c) == config.RoleAuditor
}

func RequireRole(roles ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		userRole := GetUserRole(c)
		for _, r := range roles {
			if userRole == r {
				c.Next()
				return
			}
		}
		c.JSON(http.StatusForbidden, gin.H{"code": 403, "message": "权限不足", "data": nil})
		c.Abort()
	}
}
