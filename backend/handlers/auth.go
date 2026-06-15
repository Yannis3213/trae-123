package handlers

import (
	"net/http"
	"repair-quote-system/config"
	"repair-quote-system/database"
	"repair-quote-system/middleware"
	"repair-quote-system/models"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/labstack/echo/v4"
	"golang.org/x/crypto/bcrypt"
)

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string      `json:"token"`
	User  models.User `json:"user"`
}

type AuthClaims = middleware.UserClaims

type Response struct {
	Code    int         `json:"code"`
	Message string      `json:"message"`
	Data    interface{} `json:"data"`
}

func successResponse(c echo.Context, data interface{}) error {
	return c.JSON(http.StatusOK, Response{
		Code:    0,
		Message: "success",
		Data:    data,
	})
}

func errorResponse(c echo.Context, code int, message string) error {
	return c.JSON(http.StatusOK, Response{
		Code:    code,
		Message: message,
		Data:    nil,
	})
}

func getCurrentUserID(c echo.Context) (uint, error) {
	userID, ok := c.Get("user_id").(uint)
	if !ok {
		return 0, echo.NewHTTPError(http.StatusUnauthorized, "unauthorized")
	}
	return userID, nil
}

func Login(c echo.Context) error {
	var req LoginRequest
	if err := c.Bind(&req); err != nil {
		return errorResponse(c, http.StatusBadRequest, "invalid request body")
	}

	if req.Username == "" || req.Password == "" {
		return errorResponse(c, http.StatusBadRequest, "username and password are required")
	}

	var user models.User
	if err := database.DB.Where("username = ?", req.Username).First(&user).Error; err != nil {
		return errorResponse(c, http.StatusUnauthorized, "invalid username or password")
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(req.Password)); err != nil {
		return errorResponse(c, http.StatusUnauthorized, "invalid username or password")
	}

	claims := middleware.UserClaims{
		UserID:   user.ID,
		Username: user.Username,
		Role:     string(user.Role),
		Name:     user.Name,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(24 * time.Hour)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	tokenStr, err := token.SignedString([]byte(config.JWTSecret))
	if err != nil {
		return errorResponse(c, http.StatusInternalServerError, "failed to generate token")
	}

	return successResponse(c, LoginResponse{
		Token: tokenStr,
		User:  user,
	})
}

func GetMe(c echo.Context) error {
	userID, err := getCurrentUserID(c)
	if err != nil {
		return errorResponse(c, http.StatusUnauthorized, "unauthorized")
	}

	var user models.User
	if err := database.DB.First(&user, userID).Error; err != nil {
		return errorResponse(c, http.StatusNotFound, "user not found")
	}

	return successResponse(c, user)
}

func Logout(c echo.Context) error {
	return successResponse(c, map[string]string{"message": "logged out successfully"})
}
