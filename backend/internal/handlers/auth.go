package handlers

import (
	"net/http"
	"os"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"xfjyz-inspection/internal/auth"
	"xfjyz-inspection/internal/middleware"
	"xfjyz-inspection/internal/models"
	"xfjyz-inspection/internal/utils"
)

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

func LoginHandler(w http.ResponseWriter, r *http.Request) {
	var req LoginRequest
	if err := utils.ParseJSON(r, &req); err != nil {
		utils.ErrorResponse(w, http.StatusBadRequest, "请求参数错误")
		return
	}

	if req.Username == "" || req.Password == "" {
		utils.ErrorResponse(w, http.StatusBadRequest, "用户名和密码不能为空")
		return
	}

	user, token, err := auth.Login(req.Username, req.Password)
	if err != nil {
		utils.ErrorResponse(w, http.StatusUnauthorized, err.Error())
		return
	}

	utils.SuccessResponse(w, map[string]interface{}{
		"user":  user,
		"token": token,
	})
}

func CurrentUserHandler(w http.ResponseWriter, r *http.Request) {
	user := middleware.GetUserFromContext(r.Context())
	if user == nil {
		utils.ErrorResponse(w, http.StatusUnauthorized, "用户信息未找到")
		return
	}
	utils.SuccessResponse(w, user)
}

func SwitchRoleHandler(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Username string `json:"username"`
	}
	if err := utils.ParseJSON(r, &req); err != nil {
		utils.ErrorResponse(w, http.StatusBadRequest, "请求参数错误")
		return
	}

	user, err := auth.GetUserByUsername(req.Username)
	if err != nil {
		utils.ErrorResponse(w, http.StatusNotFound, "用户不存在")
		return
	}

	secret := os.Getenv("JWT_SECRET")
	if secret == "" {
		secret = "xfjyz-inspection-secret-key-2024"
	}

	claims := auth.Claims{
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
	tokenStr, _ := token.SignedString([]byte(secret))

	utils.SuccessResponse(w, map[string]interface{}{
		"user":  user,
		"token": tokenStr,
	})
}
