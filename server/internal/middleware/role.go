package middleware

import (
	"net/http"

	"fresh-purchase-server/internal/model"

	"github.com/gin-gonic/gin"
)

func RoleMiddleware(allowedRoles ...string) gin.HandlerFunc {
	roleSet := make(map[string]bool, len(allowedRoles))
	for _, r := range allowedRoles {
		roleSet[r] = true
	}

	return func(c *gin.Context) {
		role, exists := c.Get("role")
		if !exists {
			c.JSON(http.StatusUnauthorized, model.ApiResponse{
				Code:    401,
				Message: "未认证",
			})
			c.Abort()
			return
		}

		roleStr, ok := role.(string)
		if !ok || !roleSet[roleStr] {
			c.JSON(http.StatusForbidden, model.ApiResponse{
				Code:    403,
				Message: "权限不足",
			})
			c.Abort()
			return
		}

		c.Next()
	}
}
