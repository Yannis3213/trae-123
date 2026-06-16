package middleware

import (
	"context"
	"encoding/base64"
	"fmt"
	"net/http"
	"strings"

	"batch-order-system/internal/model"
)

func GenerateToken(username, role string) string {
	raw := fmt.Sprintf("%s:%s:%d", username, role, 0)
	return base64.StdEncoding.EncodeToString([]byte(raw))
}

func ParseToken(token string) (string, string, error) {
	data, err := base64.StdEncoding.DecodeString(token)
	if err != nil {
		return "", "", fmt.Errorf("invalid token: %w", err)
	}
	parts := strings.SplitN(string(data), ":", 3)
	if len(parts) < 2 {
		return "", "", fmt.Errorf("invalid token format")
	}
	return parts[0], parts[1], nil
}

func AuthMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		authHeader := r.Header.Get("Authorization")
		if authHeader == "" {
			http.Error(w, `{"success":false,"error":"missing authorization header"}`, http.StatusUnauthorized)
			return
		}

		tokenStr := strings.TrimPrefix(authHeader, "Bearer ")
		if tokenStr == authHeader {
			http.Error(w, `{"success":false,"error":"invalid authorization format"}`, http.StatusUnauthorized)
			return
		}

		username, role, err := ParseToken(tokenStr)
		if err != nil {
			http.Error(w, `{"success":false,"error":"invalid token"}`, http.StatusUnauthorized)
			return
		}

		ctx := context.WithValue(r.Context(), model.ContextKeyUsername, username)
		ctx = context.WithValue(ctx, model.ContextKeyRole, role)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func RequireRole(roles ...string) func(http.Handler) http.Handler {
	roleSet := make(map[string]bool, len(roles))
	for _, r := range roles {
		roleSet[r] = true
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			role, ok := r.Context().Value(model.ContextKeyRole).(string)
			if !ok || !roleSet[role] {
				http.Error(w, `{"success":false,"error":"insufficient permissions"}`, http.StatusForbidden)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
