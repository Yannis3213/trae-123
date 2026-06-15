package handlers

import (
	"adjustment-system/database"
	"adjustment-system/models"
	"adjustment-system/utils"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func GetAttachments(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "请求参数错误：无效的订单ID")
		return
	}

	var attachments []models.Attachment
	database.DB.Where("order_id = ?", id).Order("id DESC").Find(&attachments)

	utils.Success(c, attachments)
}

func UploadAttachment(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "请求参数错误：无效的订单ID")
		return
	}

	var order models.AdjustmentOrder
	result := database.DB.First(&order, id)
	if result.Error != nil {
		utils.Error(c, utils.ErrCodeNotFound, "资源不存在：订单不存在")
		return
	}

	file, header, err := c.Request.FormFile("file")
	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "请求参数错误：请选择要上传的文件")
		return
	}
	defer file.Close()

	evidenceType := c.PostForm("evidence_type")
	if evidenceType == "" {
		evidenceType = "other"
	}

	uploadDir := "./uploads"
	if err := os.MkdirAll(uploadDir, 0755); err != nil {
		utils.Error(c, utils.ErrCodeInternal, "服务器内部错误：创建上传目录失败")
		return
	}

	fileExt := filepath.Ext(header.Filename)
	fileName := fmt.Sprintf("%s%s", uuid.New().String(), fileExt)
	filePath := filepath.Join(uploadDir, fileName)

	out, err := os.Create(filePath)
	if err != nil {
		utils.Error(c, utils.ErrCodeInternal, "服务器内部错误：保存文件失败")
		return
	}
	defer out.Close()

	if _, err := io.Copy(out, file); err != nil {
		utils.Error(c, utils.ErrCodeInternal, "服务器内部错误：保存文件失败")
		return
	}

	fileType := strings.TrimPrefix(fileExt, ".")

	username, _ := c.Get("username")
	role, _ := c.Get("role")

	tx := database.DB.Begin()
	if tx.Error != nil {
		utils.Error(c, utils.ErrCodeInternal, "服务器内部错误：启动事务失败")
		return
	}

	attachment := models.Attachment{
		OrderID:      uint(id),
		FileName:     header.Filename,
		FileType:     fileType,
		FileURL:      "/uploads/" + fileName,
		UploadedBy:   username.(string),
		UploadedAt:   time.Now(),
		EvidenceType: evidenceType,
	}

	if err := tx.Create(&attachment).Error; err != nil {
		tx.Rollback()
		utils.Error(c, utils.ErrCodeInternal, "服务器内部错误：上传附件失败")
		return
	}

	auditLog := models.AuditLog{
		OrderID:      uint(id),
		Action:       "上传附件",
		Operator:     username.(string),
		OperatorRole: role.(string),
		Detail:       "上传附件: " + header.Filename + "，证据类型: " + evidenceType,
		IP:           c.ClientIP(),
		CreatedAt:    time.Now(),
	}
	if err := tx.Create(&auditLog).Error; err != nil {
		tx.Rollback()
		utils.Error(c, utils.ErrCodeInternal, "服务器内部错误：记录审计日志失败")
		return
	}

	if err := tx.Commit().Error; err != nil {
		tx.Rollback()
		utils.Error(c, utils.ErrCodeInternal, "服务器内部错误：提交事务失败")
		return
	}

	utils.Success(c, attachment)
}

func DeleteAttachment(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "请求参数错误：无效的附件ID")
		return
	}

	var attachment models.Attachment
	result := database.DB.First(&attachment, id)
	if result.Error != nil {
		utils.Error(c, utils.ErrCodeNotFound, "资源不存在：附件不存在")
		return
	}

	username, _ := c.Get("username")
	role, _ := c.Get("role")

	if attachment.UploadedBy != username.(string) {
		utils.Error(c, utils.ErrCodePermission, "权限异常：无权删除此附件")
		return
	}

	tx := database.DB.Begin()
	if tx.Error != nil {
		utils.Error(c, utils.ErrCodeInternal, "服务器内部错误：启动事务失败")
		return
	}

	if err := tx.Delete(&attachment).Error; err != nil {
		tx.Rollback()
		utils.Error(c, utils.ErrCodeInternal, "服务器内部错误：删除附件失败")
		return
	}

	auditLog := models.AuditLog{
		OrderID:      attachment.OrderID,
		Action:       "删除附件",
		Operator:     username.(string),
		OperatorRole: role.(string),
		Detail:       "删除附件: " + attachment.FileName,
		IP:           c.ClientIP(),
		CreatedAt:    time.Now(),
	}
	if err := tx.Create(&auditLog).Error; err != nil {
		tx.Rollback()
		utils.Error(c, utils.ErrCodeInternal, "服务器内部错误：记录审计日志失败")
		return
	}

	if err := tx.Commit().Error; err != nil {
		tx.Rollback()
		utils.Error(c, utils.ErrCodeInternal, "服务器内部错误：提交事务失败")
		return
	}

	utils.Success(c, nil)
}
