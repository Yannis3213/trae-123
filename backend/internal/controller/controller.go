package controller

import (
	"account-review-system/internal/dto"
	"account-review-system/internal/middleware"
	"account-review-system/internal/service"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func response(c *gin.Context, code int, message string, data interface{}) {
	c.JSON(http.StatusOK, dto.Response{
		Code:    code,
		Message: message,
		Data:    data,
	})
}

func handleError(c *gin.Context, err error) {
	if se, ok := err.(*service.ServiceError); ok {
		response(c, int(se.Code), se.Message, nil)
		return
	}
	response(c, int(service.CodeServerError), "服务器内部错误", nil)
}

type AuthController struct {
	authService *service.AuthService
}

func NewAuthController(db *gorm.DB) *AuthController {
	return &AuthController{
		authService: service.NewAuthService(db),
	}
}

func (ctrl *AuthController) Login(c *gin.Context) {
	var req dto.LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response(c, int(service.CodeBadRequest), "请求参数错误", nil)
		return
	}

	user, err := ctrl.authService.Login(req.Username, req.Password)
	if err != nil {
		handleError(c, err)
		return
	}

	token := middleware.GenerateToken(user.Username, user.Role, user.Name)

	response(c, 0, "登录成功", dto.LoginResponse{
		Token: token,
		User: dto.UserInfo{
			Username: user.Username,
			Name:     user.Name,
			Role:     user.Role,
		},
	})
}

type ReviewController struct {
	reviewService *service.ReviewService
}

func NewReviewController(db *gorm.DB) *ReviewController {
	return &ReviewController{
		reviewService: service.NewReviewService(db),
	}
}

func (ctrl *ReviewController) List(c *gin.Context) {
	var query dto.ReviewQuery
	if err := c.ShouldBindQuery(&query); err != nil {
		response(c, int(service.CodeBadRequest), "请求参数错误", nil)
		return
	}

	user := middleware.GetCurrentUser(c)
	if user == nil {
		response(c, int(service.CodeUnauthorized), "未授权", nil)
		return
	}

	result, err := ctrl.reviewService.List(&query, user.Username, user.Role)
	if err != nil {
		handleError(c, err)
		return
	}

	response(c, 0, "操作成功", result)
}

func (ctrl *ReviewController) GetDetail(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.Atoi(idStr)
	if err != nil {
		response(c, int(service.CodeBadRequest), "无效的ID", nil)
		return
	}

	user := middleware.GetCurrentUser(c)
	if user == nil {
		response(c, int(service.CodeUnauthorized), "未授权", nil)
		return
	}

	result, err := ctrl.reviewService.GetDetail(id, user.Username, user.Role)
	if err != nil {
		handleError(c, err)
		return
	}

	response(c, 0, "操作成功", result)
}

func (ctrl *ReviewController) Create(c *gin.Context) {
	var req dto.CreateReviewRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response(c, int(service.CodeBadRequest), "请求参数错误", nil)
		return
	}

	user := middleware.GetCurrentUser(c)
	if user == nil {
		response(c, int(service.CodeUnauthorized), "未授权", nil)
		return
	}

	id, err := ctrl.reviewService.Create(&req, user.Username, user.Role)
	if err != nil {
		handleError(c, err)
		return
	}

	response(c, 0, "创建成功", gin.H{"id": id})
}

func (ctrl *ReviewController) UpdateStatus(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.Atoi(idStr)
	if err != nil {
		response(c, int(service.CodeBadRequest), "无效的ID", nil)
		return
	}

	var req dto.UpdateStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response(c, int(service.CodeBadRequest), "请求参数错误", nil)
		return
	}

	user := middleware.GetCurrentUser(c)
	if user == nil {
		response(c, int(service.CodeUnauthorized), "未授权", nil)
		return
	}

	err = ctrl.reviewService.UpdateStatus(id, &req, user.Username, user.Role)
	if err != nil {
		handleError(c, err)
		return
	}

	msg := "操作成功"
	if req.TargetStatus == "closed" {
		msg = "开户复核单已顺利办结"
	} else if req.TargetStatus == "rejected" {
		msg = "已退回补正"
	}

	response(c, 0, msg, gin.H{"status": req.TargetStatus})
}

func (ctrl *ReviewController) SaveMaterials(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.Atoi(idStr)
	if err != nil {
		response(c, int(service.CodeBadRequest), "无效的ID", nil)
		return
	}

	var req dto.SaveMaterialsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response(c, int(service.CodeBadRequest), "请求参数错误", nil)
		return
	}

	user := middleware.GetCurrentUser(c)
	if user == nil {
		response(c, int(service.CodeUnauthorized), "未授权", nil)
		return
	}

	err = ctrl.reviewService.SaveMaterials(id, &req, user.Username, user.Role)
	if err != nil {
		handleError(c, err)
		return
	}

	response(c, 0, "保存成功", gin.H{"success": true})
}

func (ctrl *ReviewController) SaveImages(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.Atoi(idStr)
	if err != nil {
		response(c, int(service.CodeBadRequest), "无效的ID", nil)
		return
	}

	var req dto.SaveImagesRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response(c, int(service.CodeBadRequest), "请求参数错误", nil)
		return
	}

	user := middleware.GetCurrentUser(c)
	if user == nil {
		response(c, int(service.CodeUnauthorized), "未授权", nil)
		return
	}

	err = ctrl.reviewService.SaveImages(id, &req, user.Username, user.Role)
	if err != nil {
		handleError(c, err)
		return
	}

	response(c, 0, "保存成功", gin.H{"success": true})
}

func (ctrl *ReviewController) SaveArchive(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.Atoi(idStr)
	if err != nil {
		response(c, int(service.CodeBadRequest), "无效的ID", nil)
		return
	}

	var req dto.SaveArchiveRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response(c, int(service.CodeBadRequest), "请求参数错误", nil)
		return
	}

	user := middleware.GetCurrentUser(c)
	if user == nil {
		response(c, int(service.CodeUnauthorized), "未授权", nil)
		return
	}

	err = ctrl.reviewService.SaveArchive(id, &req, user.Username, user.Role)
	if err != nil {
		handleError(c, err)
		return
	}

	response(c, 0, "保存成功", gin.H{"success": true})
}

func (ctrl *ReviewController) GetAuditLogs(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.Atoi(idStr)
	if err != nil {
		response(c, int(service.CodeBadRequest), "无效的ID", nil)
		return
	}

	user := middleware.GetCurrentUser(c)
	if user == nil {
		response(c, int(service.CodeUnauthorized), "未授权", nil)
		return
	}

	logs, err := ctrl.reviewService.GetAuditLogs(id, user.Username, user.Role)
	if err != nil {
		handleError(c, err)
		return
	}

	response(c, 0, "操作成功", logs)
}

type BatchController struct {
	batchService *service.BatchService
}

func NewBatchController(db *gorm.DB) *BatchController {
	return &BatchController{
		batchService: service.NewBatchService(db),
	}
}

func (ctrl *BatchController) Import(c *gin.Context) {
	file, header, err := c.Request.FormFile("file")
	if err != nil {
		response(c, int(service.CodeBadRequest), "请选择要导入的CSV文件", nil)
		return
	}
	defer file.Close()

	user := middleware.GetCurrentUser(c)
	if user == nil {
		response(c, int(service.CodeUnauthorized), "未授权", nil)
		return
	}

	result, err := ctrl.batchService.Import(file, header.Filename, user.Username, user.Role)
	if err != nil {
		handleError(c, err)
		return
	}

	response(c, 0, "导入完成", result)
}

func (ctrl *BatchController) GetResult(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.Atoi(idStr)
	if err != nil {
		response(c, int(service.CodeBadRequest), "无效的ID", nil)
		return
	}

	user := middleware.GetCurrentUser(c)
	if user == nil {
		response(c, int(service.CodeUnauthorized), "未授权", nil)
		return
	}

	result, err := ctrl.batchService.GetResult(id, user.Username, user.Role)
	if err != nil {
		handleError(c, err)
		return
	}

	response(c, 0, "操作成功", result)
}

type AuditController struct {
	auditService *service.AuditService
}

func NewAuditController(db *gorm.DB) *AuditController {
	return &AuditController{
		auditService: service.NewAuditService(db),
	}
}

func (ctrl *AuditController) GetStats(c *gin.Context) {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		response(c, int(service.CodeUnauthorized), "未授权", nil)
		return
	}

	stats, err := ctrl.auditService.GetStats(user.Username, user.Role)
	if err != nil {
		handleError(c, err)
		return
	}

	response(c, 0, "操作成功", stats)
}

func (ctrl *AuditController) GetLogs(c *gin.Context) {
	var query dto.AuditLogQuery
	if err := c.ShouldBindQuery(&query); err != nil {
		response(c, int(service.CodeBadRequest), "请求参数错误", nil)
		return
	}

	user := middleware.GetCurrentUser(c)
	if user == nil {
		response(c, int(service.CodeUnauthorized), "未授权", nil)
		return
	}

	logs, err := ctrl.auditService.GetLogs(&query, user.Username, user.Role)
	if err != nil {
		handleError(c, err)
		return
	}

	response(c, 0, "操作成功", logs)
}
