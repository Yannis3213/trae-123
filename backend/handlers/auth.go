package handlers

import (
	"backend/middleware"
	"backend/models"
	"backend/utils"
	"encoding/json"
	"net/http"
)

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string      `json:"token"`
	User  *models.User `json:"user"`
}

func Login(w http.ResponseWriter, r *http.Request) {
	var req LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
		return
	}

	var user models.User
	err := models.DB.QueryRow(`
		SELECT id, username, password, name, role, station, phone
		FROM users WHERE username = ?
	`, req.Username).Scan(&user.ID, &user.Username, &user.Password, &user.Name, &user.Role, &user.Station, &user.Phone)
	if err != nil {
		http.Error(w, `{"error":"invalid username or password"}`, http.StatusUnauthorized)
		return
	}

	if user.Password != req.Password {
		http.Error(w, `{"error":"invalid username or password"}`, http.StatusUnauthorized)
		return
	}

	token, err := utils.GenerateToken(&user)
	if err != nil {
		http.Error(w, `{"error":"failed to generate token"}`, http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(LoginResponse{
		Token: token,
		User:  &user,
	})
}

func GetCurrentUser(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.GetUserIDFromContext(r.Context())
	if !ok {
		http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
		return
	}

	var user models.User
	err := models.DB.QueryRow(`
		SELECT id, username, name, role, station, phone
		FROM users WHERE id = ?
	`, userID).Scan(&user.ID, &user.Username, &user.Name, &user.Role, &user.Station, &user.Phone)
	if err != nil {
		http.Error(w, `{"error":"user not found"}`, http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(user)
}

func ListRoles(w http.ResponseWriter, r *http.Request) {
	roles := []map[string]interface{}{
		{"key": "station_attendant", "name": "站点值班员", "description": "负责登记计费变更单"},
		{"key": "maintenance_engineer", "name": "运维工程师", "description": "负责核验计费变更单"},
		{"key": "operation_manager", "name": "运营经理", "description": "负责复核归档"},
		{"key": "auditor", "name": "审计员", "description": "负责审计查看"},
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(roles)
}

func ListUsers(w http.ResponseWriter, r *http.Request) {
	role := r.URL.Query().Get("role")

	query := `SELECT id, username, name, role, station, phone FROM users WHERE 1=1`
	var args []interface{}

	if role != "" {
		query += " AND role = ?"
		args = append(args, role)
	}

	rows, err := models.DB.Query(query, args...)
	if err != nil {
		http.Error(w, `{"error":"failed to query users"}`, http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	var users []models.User
	for rows.Next() {
		var u models.User
		err := rows.Scan(&u.ID, &u.Username, &u.Name, &u.Role, &u.Station, &u.Phone)
		if err != nil {
			continue
		}
		users = append(users, u)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(users)
}
