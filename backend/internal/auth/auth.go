package auth

import (
	"errors"
	"os"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"xfjyz-inspection/internal/database"
	"xfjyz-inspection/internal/models"
)

type Claims struct {
	UserID   string      `json:"user_id"`
	Username string      `json:"username"`
	Role     models.Role `json:"role"`
	Station  string      `json:"station"`
	Name     string      `json:"name"`
	jwt.RegisteredClaims
}

func Login(username, password string) (*models.User, string, error) {
	var user models.User
	var hashedPassword string
	err := database.DB.QueryRow(
		"SELECT id, username, password, name, role, station FROM users WHERE username = ?",
		username,
	).Scan(&user.ID, &user.Username, &hashedPassword, &user.Name, &user.Role, &user.Station)
	if err != nil {
		return nil, "", errors.New("用户名或密码错误")
	}

	if err = bcrypt.CompareHashAndPassword([]byte(hashedPassword), []byte(password)); err != nil {
		return nil, "", errors.New("用户名或密码错误")
	}

	secret := os.Getenv("JWT_SECRET")
	if secret == "" {
		secret = "xfjyz-inspection-secret-key-2024"
	}

	claims := Claims{
		UserID:   user.ID,
		Username: user.Username,
		Role:     user.Role,
		Station:  user.Station,
		Name:     user.Name,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(24 * time.Hour)),
			ID:        uuid.NewString(),
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	tokenStr, err := token.SignedString([]byte(secret))
	if err != nil {
		return nil, "", err
	}

	return &user, tokenStr, nil
}

func ParseToken(tokenStr string) (*Claims, error) {
	secret := os.Getenv("JWT_SECRET")
	if secret == "" {
		secret = "xfjyz-inspection-secret-key-2024"
	}

	token, err := jwt.ParseWithClaims(tokenStr, &Claims{}, func(token *jwt.Token) (interface{}, error) {
		return []byte(secret), nil
	})
	if err != nil {
		return nil, err
	}

	claims, ok := token.Claims.(*Claims)
	if !ok || !token.Valid {
		return nil, errors.New("无效的token")
	}

	return claims, nil
}

func GetUserByUsername(username string) (*models.User, error) {
	var user models.User
	err := database.DB.QueryRow(
		"SELECT id, username, name, role, station FROM users WHERE username = ?",
		username,
	).Scan(&user.ID, &user.Username, &user.Name, &user.Role, &user.Station)
	if err != nil {
		return nil, err
	}
	return &user, nil
}
