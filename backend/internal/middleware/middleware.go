package middleware

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/go-chi/cors"
)

func SetupCORS() func(http.Handler) http.Handler {
	return cors.Handler(cors.Options{
		AllowedOrigins: []string{
			"http://localhost:3004",
			"http://127.0.0.1:3004",
		},
		AllowedMethods: []string{
			"GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH",
		},
		AllowedHeaders: []string{
			"Accept", "Authorization", "Content-Type", "X-CSRF-Token",
			"X-User-ID", "X-User-Role",
		},
		ExposedHeaders: []string{"Link"},
		AllowCredentials: false,
		MaxAge: 300,
	})
}

type AuthContext struct {
	UserID   string
	Username string
	Role     string
	RealName string
}

const (
	HeaderUserID   = "X-User-ID"
	HeaderUserRole = "X-User-Role"
	HeaderUsername = "X-Username"
	HeaderRealName = "X-Real-Name"
)

func GetAuthContext(r *http.Request) *AuthContext {
	return &AuthContext{
		UserID:   r.Header.Get(HeaderUserID),
		Role:     r.Header.Get(HeaderUserRole),
		Username: r.Header.Get(HeaderUsername),
		RealName: r.Header.Get(HeaderRealName),
	}
}

func RequireRole(roles ...string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			ctx := GetAuthContext(r)
			if ctx.UserID == "" || ctx.Role == "" {
				writeError(w, http.StatusUnauthorized, "未登录")
				return
			}
			allowed := false
			for _, role := range roles {
				if strings.EqualFold(role, ctx.Role) {
					allowed = true
					break
				}
			}
			if !allowed {
				writeError(w, http.StatusForbidden, "无权限执行该操作")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func writeError(w http.ResponseWriter, code int, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(map[string]interface{}{"error": msg, "code": code})
}

func JSONResponse(w http.ResponseWriter, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(data)
}

func ReadJSON(r *http.Request, v interface{}) error {
	defer r.Body.Close()
	return json.NewDecoder(r.Body).Decode(v)
}
