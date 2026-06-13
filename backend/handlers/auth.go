package handlers

import (
	"net/http"
	"traceability-backend/config"
	"traceability-backend/middleware"
	"traceability-backend/models"
	"traceability-backend/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

var db *gorm.DB

func SetDB(database *gorm.DB) {
	db = database
}

func Login(c *gin.Context) {
	var req struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "请求参数错误")
		return
	}

	var user models.User
	if err := db.Where("username = ?", req.Username).First(&user).Error; err != nil {
		utils.Fail(c, http.StatusUnauthorized, "用户名或密码错误")
		return
	}

	if !utils.CheckPasswordHash(req.Password, user.Password) {
		utils.Fail(c, http.StatusUnauthorized, "用户名或密码错误")
		return
	}

	cfg := config.LoadConfig()
	token, err := utils.GenerateToken(&user, cfg.JWTSecret)
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "生成Token失败")
		return
	}

	utils.Success(c, gin.H{
		"token": token,
		"user": gin.H{
			"id":       user.ID,
			"username": user.Username,
			"realName": user.RealName,
			"role":     user.Role,
		},
	})
}

func GetMe(c *gin.Context) {
	userID, _, _, _ := middleware.GetCurrentUser(c)

	var user models.User
	if err := db.First(&user, userID).Error; err != nil {
		utils.Fail(c, http.StatusNotFound, "用户不存在")
		return
	}

	utils.Success(c, gin.H{
		"id":       user.ID,
		"username": user.Username,
		"realName": user.RealName,
		"role":     user.Role,
		"createdAt": user.CreatedAt,
	})
}

func ListUsers(c *gin.Context) {
	var users []models.User
	if err := db.Find(&users).Error; err != nil {
		utils.Fail(c, http.StatusInternalServerError, "查询用户列表失败")
		return
	}

	utils.Success(c, users)
}


