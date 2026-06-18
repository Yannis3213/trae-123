package middleware

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"central-kitchen-delivery/internal/database"
	"central-kitchen-delivery/internal/models"
)

type contextKey string

const UserContextKey contextKey = "user"

func generateSimpleToken(user *models.User) string {
	data, _ := json.Marshal(map[string]interface{}{
		"id":       user.ID,
		"username": user.Username,
		"exp":      time.Now().Add(24 * time.Hour).Unix(),
	})
	return string(data)
}

func parseToken(tokenStr string) (*models.User, error) {
	tokenStr = strings.TrimPrefix(tokenStr, "Bearer ")
	var claims struct {
		ID       string `json:"id"`
		Username string `json:"username"`
		Exp      int64  `json:"exp"`
	}
	if err := json.Unmarshal([]byte(tokenStr), &claims); err != nil {
		return nil, err
	}
	if time.Now().Unix() > claims.Exp {
		return nil, http.ErrNotSupported
	}
	return database.GetUserByUsername(claims.Username)
}

func GenerateToken(user *models.User) string {
	return generateSimpleToken(user)
}

func AuthMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		authHeader := r.Header.Get("Authorization")
		if authHeader == "" {
			http.Error(w, "未授权", http.StatusUnauthorized)
			return
		}
		user, err := parseToken(authHeader)
		if err != nil {
			http.Error(w, "无效的令牌", http.StatusUnauthorized)
			return
		}
		ctx := context.WithValue(r.Context(), UserContextKey, user)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func GetUserFromContext(ctx context.Context) *models.User {
	user, ok := ctx.Value(UserContextKey).(*models.User)
	if !ok {
		return nil
	}
	return user
}

func RoleMiddleware(allowedRoles ...models.Role) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			user := GetUserFromContext(r.Context())
			if user == nil {
				http.Error(w, "未授权", http.StatusUnauthorized)
				return
			}
			allowed := false
			for _, role := range allowedRoles {
				if user.Role == role {
					allowed = true
					break
				}
			}
			if !allowed {
				http.Error(w, "权限不足", http.StatusForbidden)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
