package handlers

import (
	"net/http"

	"trae-123-inspection/internal/middleware"
	"trae-123-inspection/internal/models"
	"trae-123-inspection/internal/service"

	"github.com/labstack/echo/v4"
)

type AuthHandler struct{}

func NewAuthHandler() *AuthHandler {
	return &AuthHandler{}
}

func (h *AuthHandler) Login(c echo.Context) error {
	var req models.LoginRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse{
			Code:    "INVALID_REQUEST",
			Message: "请求参数错误",
		})
	}

	if req.Username == "" || req.Password == "" {
		return c.JSON(http.StatusBadRequest, models.ErrorResponse{
			Code:    "MISSING_PARAMS",
			Message: "用户名和密码不能为空",
		})
	}

	resp, err := service.Login(&req)
	if err != nil {
		if e, ok := err.(*service.ErrorWithCode); ok {
			return c.JSON(http.StatusUnauthorized, models.ErrorResponse{
				Code:    e.Code,
				Message: e.Message,
				Details: e.Details,
			})
		}
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse{
			Code:    "LOGIN_FAILED",
			Message: "登录失败",
		})
	}

	return c.JSON(http.StatusOK, resp)
}

func (h *AuthHandler) Me(c echo.Context) error {
	user := middleware.GetUser(c)
	if user == nil {
		return c.JSON(http.StatusUnauthorized, models.ErrorResponse{
			Code:    "AUTH_REQUIRED",
			Message: "请先登录",
		})
	}

	dbUser, err := service.GetCurrentUser(user)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, models.ErrorResponse{
			Code:    "USER_NOT_FOUND",
			Message: "用户不存在",
		})
	}

	return c.JSON(http.StatusOK, dbUser)
}
