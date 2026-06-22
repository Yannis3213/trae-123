package handlers

import (
	"freight-backend/config"
	"freight-backend/database"
	"freight-backend/models"
	"freight-backend/utils"
	"net/http"

	"github.com/gin-gonic/gin"
)

type AuthHandler struct {
	config *config.Config
}

func NewAuthHandler(cfg *config.Config) *AuthHandler {
	return &AuthHandler{config: cfg}
}

type LoginRequest struct {
	Username string `json:"username" binding:"required"`
	Password string `json:"password" binding:"required"`
}

type LoginResponse struct {
	Token    string `json:"token"`
	UserInfo UserInfo `json:"userInfo"`
}

type UserInfo struct {
	ID         uint   `json:"id"`
	Username   string `json:"username"`
	RealName   string `json:"realName"`
	Role       string `json:"role"`
	RoleName   string `json:"roleName"`
	Department string `json:"department"`
	Phone      string `json:"phone"`
}

func (h *AuthHandler) Login(c *gin.Context) {
	var req LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误"})
		return
	}

	var user models.User
	if err := database.DB.Where("username = ? AND is_active = ?", req.Username, true).First(&user).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "用户不存在或已停用"})
		return
	}

	if !utils.CheckPasswordHash(req.Password, user.Password) {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "密码错误"})
		return
	}

	token, err := utils.GenerateToken(&user, h.config.JWTSecret)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "生成令牌失败"})
		return
	}

	c.JSON(http.StatusOK, LoginResponse{
		Token: token,
		UserInfo: UserInfo{
			ID:         user.ID,
			Username:   user.Username,
			RealName:   user.RealName,
			Role:       string(user.Role),
			RoleName:   utils.GetRoleName(user.Role),
			Department: user.Department,
			Phone:      user.Phone,
		},
	})
}

func (h *AuthHandler) Me(c *gin.Context) {
	userId := c.GetUint("userId")
	var user models.User
	if err := database.DB.First(&user, userId).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "用户不存在"})
		return
	}

	c.JSON(http.StatusOK, UserInfo{
		ID:         user.ID,
		Username:   user.Username,
		RealName:   user.RealName,
		Role:       string(user.Role),
		RoleName:   utils.GetRoleName(user.Role),
		Department: user.Department,
		Phone:      user.Phone,
	})
}
