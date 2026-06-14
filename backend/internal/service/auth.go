package service

import (
	"database/sql"

	"trae-123-inspection/internal/database"
	"trae-123-inspection/internal/middleware"
	"trae-123-inspection/internal/models"

	"golang.org/x/crypto/bcrypt"
)

func Login(req *models.LoginRequest) (*models.LoginResponse, error) {
	var user models.User
	err := database.DB.QueryRow(`
		SELECT id, username, password_hash, real_name, role, department, created_at, updated_at
		FROM users WHERE username = ?
	`, req.Username).Scan(
		&user.ID, &user.Username, &user.PasswordHash, &user.RealName,
		&user.Role, &user.Department, &user.CreatedAt, &user.UpdatedAt,
	)

	if err == sql.ErrNoRows {
		return nil, NewError("INVALID_CREDENTIALS", "用户名或密码错误", "")
	}
	if err != nil {
		return nil, err
	}

	err = bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password))
	if err != nil {
		return nil, NewError("INVALID_CREDENTIALS", "用户名或密码错误", "")
	}

	token, err := middleware.GenerateToken(&user)
	if err != nil {
		return nil, err
	}

	return &models.LoginResponse{
		Token: token,
		User:  user,
	}, nil
}

func GetCurrentUser(user *middleware.UserContext) (*models.User, error) {
	var dbUser models.User
	err := database.DB.QueryRow(`
		SELECT id, username, password_hash, real_name, role, department, created_at, updated_at
		FROM users WHERE username = ?
	`, user.Username).Scan(
		&dbUser.ID, &dbUser.Username, &dbUser.PasswordHash, &dbUser.RealName,
		&dbUser.Role, &dbUser.Department, &dbUser.CreatedAt, &dbUser.UpdatedAt,
	)

	if err != nil {
		return nil, err
	}

	return &dbUser, nil
}
