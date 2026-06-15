package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"

	"official-doc-system/internal/database"
	"official-doc-system/internal/middleware"
	"official-doc-system/internal/models"

	"golang.org/x/crypto/bcrypt"
)

type AuthHandler struct{}

func NewAuthHandler() *AuthHandler {
	return &AuthHandler{}
}

func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req models.LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "请求参数错误", http.StatusBadRequest)
		return
	}

	var user models.User
	err := database.DB.QueryRow(
		"SELECT id, username, password, name, role, created_at FROM users WHERE username = ?",
		req.Username,
	).Scan(&user.ID, &user.Username, &user.Password, &user.Name, &user.Role, &user.CreatedAt)

	if err == sql.ErrNoRows {
		http.Error(w, "用户名或密码错误", http.StatusUnauthorized)
		return
	}
	if err != nil {
		http.Error(w, "数据库错误", http.StatusInternalServerError)
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(req.Password)); err != nil {
		http.Error(w, "用户名或密码错误", http.StatusUnauthorized)
		return
	}

	token, err := middleware.GenerateToken(user.ID, user.Username, user.Name, string(user.Role))
	if err != nil {
		http.Error(w, "生成令牌失败", http.StatusInternalServerError)
		return
	}

	resp := models.LoginResponse{
		Token: token,
		User:  &user,
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(resp)
}

func (h *AuthHandler) Me(w http.ResponseWriter, r *http.Request) {
	claims := middleware.GetUserFromContext(r.Context())
	if claims == nil {
		http.Error(w, "未授权", http.StatusUnauthorized)
		return
	}

	user := &models.User{
		ID:       claims.UserID,
		Username: claims.Username,
		Name:     claims.Name,
		Role:     models.UserRole(claims.Role),
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(user)
}
