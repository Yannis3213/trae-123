package middleware

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
)

func RequireRole(roles ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		userRole, exists := c.Get("role")
		if !exists {
			c.JSON(http.StatusForbidden, gin.H{
				"code":    403,
				"message": "权限不足，需要角色: " + strings.Join(roles, ","),
			})
			c.Abort()
			return
		}

		roleStr, ok := userRole.(string)
		if !ok {
			c.JSON(http.StatusForbidden, gin.H{
				"code":    403,
				"message": "权限不足，需要角色: " + strings.Join(roles, ","),
			})
			c.Abort()
			return
		}

		hasRole := false
		for _, r := range roles {
			if r == roleStr {
				hasRole = true
				break
			}
		}

		if !hasRole {
			c.JSON(http.StatusForbidden, gin.H{
				"code":    403,
				"message": "权限不足，需要角色: " + strings.Join(roles, ","),
			})
			c.Abort()
			return
		}

		c.Next()
	}
}

func GetCurrentUser(c *gin.Context) (userID int, username, role, realName string) {
	if uid, exists := c.Get("userID"); exists {
		switch v := uid.(type) {
		case int:
			userID = v
		case uint:
			userID = int(v)
		case float64:
			userID = int(v)
		case string:
			if parsed, err := strconv.Atoi(v); err == nil {
				userID = parsed
			}
		}
	}

	if uname, exists := c.Get("username"); exists {
		if s, ok := uname.(string); ok {
			username = s
		}
	}

	if r, exists := c.Get("role"); exists {
		if s, ok := r.(string); ok {
			role = s
		}
	}

	if rname, exists := c.Get("realName"); exists {
		if s, ok := rname.(string); ok {
			realName = s
		}
	}

	return
}
