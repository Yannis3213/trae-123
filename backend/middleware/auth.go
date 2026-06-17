package middleware

import (
	"context"
	"database/sql"
	"encoding/base64"
	"net/http"
	"strings"

	"gas-repair-backend/models"
)

type contextKey string

const userContextKey contextKey = "user"

func Auth(db *sql.DB) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			authHeader := r.Header.Get("Authorization")
			if authHeader == "" {
				http.Error(w, `{"code":401,"message":"未提供认证信息"}`, http.StatusUnauthorized)
				return
			}

			token := strings.TrimPrefix(authHeader, "Bearer ")
			decoded, err := base64.StdEncoding.DecodeString(token)
			if err != nil {
				http.Error(w, `{"code":401,"message":"无效的认证令牌"}`, http.StatusUnauthorized)
				return
			}

			parts := strings.SplitN(string(decoded), ":", 2)
			if len(parts) != 2 {
				http.Error(w, `{"code":401,"message":"无效的认证令牌格式"}`, http.StatusUnauthorized)
				return
			}

			username, password := parts[0], parts[1]

			var user models.User
			err = db.QueryRow(
				"SELECT id, username, password, role, display_name FROM users WHERE username = ?",
				username,
			).Scan(&user.ID, &user.Username, &user.Password, &user.Role, &user.DisplayName)
			if err != nil {
				http.Error(w, `{"code":401,"message":"用户不存在"}`, http.StatusUnauthorized)
				return
			}

			if user.Password != password {
				http.Error(w, `{"code":401,"message":"密码错误"}`, http.StatusUnauthorized)
				return
			}

			ctx := context.WithValue(r.Context(), userContextKey, &user)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

func GetUserFromContext(r *http.Request) (*models.User, error) {
	user, ok := r.Context().Value(userContextKey).(*models.User)
	if !ok {
		return nil, http.ErrNoCookie
	}
	return user, nil
}
