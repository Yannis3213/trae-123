package service

import (
	"database/sql"
	"errors"

	"training-enrollment-backend/internal/database"
	"training-enrollment-backend/internal/model"
)

type AuthService struct{}

func NewAuthService() *AuthService {
	return &AuthService{}
}

func (s *AuthService) Login(username, password string) (*model.LoginResponse, error) {
	var user model.User
	query := `SELECT id, username, password, role, name, created_at FROM users WHERE username = ?`
	err := database.DB.QueryRow(query, username).Scan(
		&user.ID, &user.Username, &user.Password, &user.Role, &user.Name, &user.CreatedAt,
	)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, errors.New("用户名或密码错误")
		}
		return nil, err
	}

	if user.Password != password {
		return nil, errors.New("用户名或密码错误")
	}

	token := "token_" + user.Username + "_" + user.Role

	return &model.LoginResponse{
		Token: token,
		User:  user,
	}, nil
}

func (s *AuthService) GetUserByUsername(username string) (*model.User, error) {
	var user model.User
	query := `SELECT id, username, password, role, name, created_at FROM users WHERE username = ?`
	err := database.DB.QueryRow(query, username).Scan(
		&user.ID, &user.Username, &user.Password, &user.Role, &user.Name, &user.CreatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &user, nil
}
