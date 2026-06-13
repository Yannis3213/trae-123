package middleware

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/cors"
	"github.com/golang-jwt/jwt/v5"
	"water-workorder/internal/config"
	"water-workorder/internal/models"
)

type contextKey string

const UserContextKey contextKey = "user"

func CORS() func(http.Handler) http.Handler {
	return cors.Handler(cors.Options{
		AllowedOrigins:   []string{config.AppConfig.FrontendURL, "http://localhost:3104"},
		AllowedMethods:   []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-CSRF-Token"},
		ExposedHeaders:   []string{"Link"},
		AllowCredentials: true,
		MaxAge:           300,
	})
}

func Auth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		authHeader := r.Header.Get("Authorization")
		if authHeader == "" {
			http.Error(w, "未提供认证令牌", http.StatusUnauthorized)
			return
		}

		parts := strings.Split(authHeader, " ")
		if len(parts) != 2 || parts[0] != "Bearer" {
			http.Error(w, "认证令牌格式无效", http.StatusUnauthorized)
			return
		}

		tokenStr := parts[1]
		claims := &jwt.MapClaims{}

		token, err := jwt.ParseWithClaims(tokenStr, claims, func(token *jwt.Token) (interface{}, error) {
			return []byte(config.AppConfig.JWTSecret), nil
		})

		if err != nil || !token.Valid {
			http.Error(w, "认证令牌无效或已过期", http.StatusUnauthorized)
			return
		}

		exp, ok := (*claims)["exp"].(float64)
		if ok && time.Unix(int64(exp), 0).Before(time.Now()) {
			http.Error(w, "认证令牌已过期", http.StatusUnauthorized)
			return
		}

		user := models.User{
			ID:       (*claims)["id"].(string),
			Username: (*claims)["username"].(string),
			Name:     (*claims)["name"].(string),
			Role:     models.Role((*claims)["role"].(string)),
			RoleName: (*claims)["roleName"].(string),
		}

		ctx := context.WithValue(r.Context(), UserContextKey, &user)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func RequireRole(roles ...models.Role) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			user, ok := r.Context().Value(UserContextKey).(*models.User)
			if !ok {
				http.Error(w, "用户未认证", http.StatusUnauthorized)
				return
			}

			for _, role := range roles {
				if user.Role == role {
					next.ServeHTTP(w, r)
					return
				}
			}

			http.Error(w, "权限不足，无法执行此操作", http.StatusForbidden)
		})
	}
}

func GetCurrentUser(ctx context.Context) *models.User {
	user, _ := ctx.Value(UserContextKey).(*models.User)
	return user
}

func JSONResponse(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(data)
}

func ErrorResponse(w http.ResponseWriter, status int, message string, code string) {
	JSONResponse(w, status, map[string]interface{}{
		"error": message,
		"code":  code,
	})
}
