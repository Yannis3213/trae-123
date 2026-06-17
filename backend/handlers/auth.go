package handlers

import (
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"net/http"

	"gas-repair-backend/middleware"
	"gas-repair-backend/models"
)

type AuthHandler struct {
	DB *sql.DB
}

func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req models.LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, 400, "请求参数错误")
		return
	}

	if req.Username == "" || req.Password == "" {
		writeError(w, 400, "用户名和密码不能为空")
		return
	}

	var user models.User
	err := h.DB.QueryRow(
		"SELECT id, username, password, role, display_name FROM users WHERE username = ?",
		req.Username,
	).Scan(&user.ID, &user.Username, &user.Password, &user.Role, &user.DisplayName)
	if err != nil {
		writeError(w, 401, "用户名或密码错误")
		return
	}

	if user.Password != req.Password {
		writeError(w, 401, "用户名或密码错误")
		return
	}

	token := base64.StdEncoding.EncodeToString([]byte(user.Username + ":" + user.Password))

	writeSuccess(w, models.LoginResponse{
		Token: token,
		User:  user,
	})
}

func (h *AuthHandler) Me(w http.ResponseWriter, r *http.Request) {
	user, err := middleware.GetUserFromContext(r)
	if err != nil {
		writeError(w, 401, "未认证")
		return
	}

	writeSuccess(w, user)
}

func writeSuccess(w http.ResponseWriter, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(models.APIResponse{Code: 0, Message: "success", Data: data})
}

func writeError(w http.ResponseWriter, code int, message string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(models.APIError{Code: code, Message: message})
}

func writeErrorWithCode(w http.ResponseWriter, httpCode int, code int, message string, errorCode string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(httpCode)
	json.NewEncoder(w).Encode(models.APIError{Code: code, Message: message, ErrorCode: errorCode})
}
