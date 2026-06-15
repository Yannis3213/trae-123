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
		utils.Error(c, utils.ErrCodeBadRequest, "无效的订单ID")
		return
	}

	var attachments []models.Attachment
	database.DB.Where("order_id = ?", id).Order("id DESC").Find(&attachments)

	utils.Success(c, attachments)
}

func UploadAttachment(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "无效的订单ID")
		return
	}

	var order models.AdjustmentOrder
	result := database.DB.First(&order, id)
	if result.Error != nil {
		utils.Error(c, utils.ErrCodeNotFound, "订单不存在")
		return
	}

	file, header, err := c.Request.FormFile("file")
	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "请选择要上传的文件")
		return
	}
	defer file.Close()

	evidenceType := c.PostForm("evidence_type")
	if evidenceType == "" {
		evidenceType = "other"
	}

	uploadDir := "./uploads"
	if err := os.MkdirAll(uploadDir, 0755); err != nil {
		utils.Error(c, utils.ErrCodeInternal, "创建上传目录失败")
		return
	}

	fileExt := filepath.Ext(header.Filename)
	fileName := fmt.Sprintf("%s%s", uuid.New().String(), fileExt)
	filePath := filepath.Join(uploadDir, fileName)

	out, err := os.Create(filePath)
	if err != nil {
		utils.Error(c, utils.ErrCodeInternal, "保存文件失败")
		return
	}
	defer out.Close()

	if _, err := io.Copy(out, file); err != nil {
		utils.Error(c, utils.ErrCodeInternal, "保存文件失败")
		return
	}

	fileType := strings.TrimPrefix(fileExt, ".")

	username, _ := c.Get("username")
	role, _ := c.Get("role")

	attachment := models.Attachment{
		OrderID:      uint(id),
		FileName:     header.Filename,
		FileType:     fileType,
		FileURL:      "/uploads/" + fileName,
		UploadedBy:   username.(string),
		UploadedAt:   time.Now(),
		EvidenceType: evidenceType,
	}

	if err := database.DB.Create(&attachment).Error; err != nil {
		utils.Error(c, utils.ErrCodeInternal, "上传附件失败")
		return
	}

	auditLog := models.AuditLog{
		OrderID:      uint(id),
		Action:       "上传附件",
		Operator:     username.(string),
		OperatorRole: role.(string),
		Detail:       "上传附件: " + header.Filename,
		IP:           c.ClientIP(),
		CreatedAt:    time.Now(),
	}
	database.DB.Create(&auditLog)

	utils.Success(c, attachment)
}

func DeleteAttachment(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "无效的附件ID")
		return
	}

	var attachment models.Attachment
	result := database.DB.First(&attachment, id)
	if result.Error != nil {
		utils.Error(c, utils.ErrCodeNotFound, "附件不存在")
		return
	}

	username, _ := c.Get("username")

	if attachment.UploadedBy != username.(string) {
		utils.Error(c, utils.ErrCodePermission, "无权删除此附件")
		return
	}

	if err := database.DB.Delete(&attachment).Error; err != nil {
		utils.Error(c, utils.ErrCodeInternal, "删除附件失败")
		return
	}

	utils.Success(c, nil)
}
