package controller

import (
	"fresh-purchase-server/internal/model"
	"fresh-purchase-server/internal/service"

	"github.com/gin-gonic/gin"
)

type AuthController struct {
	authService *service.AuthService
}

func NewAuthController(authService *service.AuthService) *AuthController {
	return &AuthController{authService: authService}
}

func (ctrl *AuthController) Login(c *gin.Context) {
	var req model.LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, model.ApiResponse{Code: 400, Message: "用户名和密码不能为空"})
		return
	}

	result, err := ctrl.authService.Login(req.Username, req.Password)
	if err != nil {
		c.JSON(401, model.ApiResponse{Code: 401, Message: err.Error()})
		return
	}

	c.JSON(200, model.ApiResponse{Code: 200, Message: "登录成功", Data: result})
}
