package handlers

import (
	"adjustment-system/database"
	"adjustment-system/models"
	"adjustment-system/utils"
	"net/http"

	"github.com/gin-gonic/gin"
)

func Login(c *gin.Context) {
	var req models.LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "请求参数错误")
		return
	}

	var user models.User
	result := database.DB.Where("username = ?", req.Username).First(&user)
	if result.Error != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "用户名或密码错误")
		return
	}

	if !utils.CheckPasswordHash(req.Password, user.Password) {
		utils.Error(c, utils.ErrCodeBadRequest, "用户名或密码错误")
		return
	}

	token, err := utils.GenerateToken(&user)
	if err != nil {
		utils.Error(c, utils.ErrCodeInternal, "生成令牌失败")
		return
	}

	utils.Success(c, models.LoginResponse{
		Token: token,
		User:  user,
	})
}
