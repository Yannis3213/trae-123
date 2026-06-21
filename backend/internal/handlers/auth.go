package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"

	"mediaplan-system/internal/database"
	"mediaplan-system/internal/middleware"
	"mediaplan-system/internal/models"

	"golang.org/x/crypto/bcrypt"
)

func Login(w http.ResponseWriter, r *http.Request) {
	var req models.LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "请求参数错误", http.StatusBadRequest)
		return
	}

	var user models.User
	var passwordHash string
	err := database.DB.QueryRow(
		"SELECT id, username, password, name, role FROM users WHERE username = ?",
		req.Username,
	).Scan(&user.ID, &user.Username, &passwordHash, &user.Name, &user.Role)

	if err == sql.ErrNoRows {
		http.Error(w, "用户名或密码错误", http.StatusUnauthorized)
		return
	}
	if err != nil {
		http.Error(w, "数据库错误", http.StatusInternalServerError)
		return
	}

	err = bcrypt.CompareHashAndPassword([]byte(passwordHash), []byte(req.Password))
	if err != nil {
		http.Error(w, "用户名或密码错误", http.StatusUnauthorized)
		return
	}

	token, err := middleware.GenerateToken(user.ID, user.Username, user.Role, user.Name)
	if err != nil {
		http.Error(w, "生成token失败", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(models.LoginResponse{
		Token: token,
		User:  &user,
	})
}

func GetCurrentUser(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetCurrentUser(r)
	if user == nil {
		http.Error(w, "未授权", http.StatusUnauthorized)
		return
	}

	var dbUser models.User
	err := database.DB.QueryRow(
		"SELECT id, username, name, role FROM users WHERE id = ?",
		user.UserID,
	).Scan(&dbUser.ID, &dbUser.Username, &dbUser.Name, &dbUser.Role)

	if err != nil {
		http.Error(w, "用户不存在", http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(dbUser)
}

func ListUsers(w http.ResponseWriter, r *http.Request) {
	rows, err := database.DB.Query("SELECT id, username, name, role FROM users ORDER BY role, username")
	if err != nil {
		http.Error(w, "查询失败", http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	users := make([]models.User, 0)
	for rows.Next() {
		var u models.User
		if err := rows.Scan(&u.ID, &u.Username, &u.Name, &u.Role); err != nil {
			continue
		}
		users = append(users, u)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(users)
}
