package handlers

import (
	"knowledge-revision/models"
	"knowledge-revision/utils"

	"github.com/gin-gonic/gin"
)

type LoginRequest struct {
	Username string `json:"username" binding:"required"`
	Password string `json:"password" binding:"required"`
}

type LoginResponse struct {
	Token string      `json:"token"`
	User  interface{} `json:"user"`
}

func Login(c *gin.Context) {
	var req LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, 400, "请求参数错误: "+err.Error())
		return
	}

	db := utils.GetDB()
	var user models.User
	if err := db.Where("username = ? AND status = ?", req.Username, "active").First(&user).Error; err != nil {
		utils.Error(c, 401, "用户名或密码错误")
		return
	}

	if user.Password != utils.HashPassword(req.Password) {
		utils.Error(c, 401, "用户名或密码错误")
		return
	}

	token, err := utils.GenerateToken(user.Username, string(user.Role), user.ID)
	if err != nil {
		utils.Error(c, 500, "生成令牌失败")
		return
	}

	utils.Success(c, LoginResponse{
		Token: token,
		User: map[string]interface{}{
			"id":       user.ID,
			"username": user.Username,
			"name":     user.Name,
			"role":     user.Role,
			"roleName": utils.GetRoleName(user.Role),
		},
	})
}

func GetCurrentUserInfo(c *gin.Context) {
	username, role, userID := utils.GetCurrentUser(c)

	db := utils.GetDB()
	var user models.User
	if err := db.Where("id = ?", userID).First(&user).Error; err != nil {
		utils.Error(c, 404, "用户不存在")
		return
	}

	utils.Success(c, map[string]interface{}{
		"id":       user.ID,
		"username": user.Username,
		"name":     user.Name,
		"role":     user.Role,
		"roleName": utils.GetRoleName(user.Role),
	})
}

func Logout(c *gin.Context) {
	utils.Success(c, nil)
}
