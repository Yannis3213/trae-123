package handlers

import (
	"k12-assessment/models"
	"k12-assessment/utils"
	"net/http"

	"github.com/gin-gonic/gin"
)

type CreateAttachmentRequest struct {
	Type     string `json:"type" binding:"required"`
	FileName string `json:"file_name" binding:"required"`
	FileURL  string `json:"file_url"`
}

func GetAttachments(c *gin.Context) {
	assessmentID := c.Param("assessment_id")

	var attachments []models.Attachment
	utils.DB.Where("assessment_id = ?", assessmentID).Find(&attachments)

	c.JSON(http.StatusOK, attachments)
}

func CreateAttachment(c *gin.Context) {
	userID, _ := c.Get("user_id")
	userName, _ := c.Get("name")
	assessmentID := c.Param("assessment_id")

	var req CreateAttachmentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	attachment := models.Attachment{
		AssessmentID: parseUint(assessmentID),
		Type:         req.Type,
		FileName:     req.FileName,
		FileURL:      req.FileURL,
		UploadedBy:   userID.(uint),
		UploaderName: userName.(string),
	}

	if err := utils.DB.Create(&attachment).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create attachment"})
		return
	}

	c.JSON(http.StatusOK, attachment)
}

func DeleteAttachment(c *gin.Context) {
	id := c.Param("id")

	var attachment models.Attachment
	if err := utils.DB.First(&attachment, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Attachment not found"})
		return
	}

	utils.DB.Delete(&attachment)
	c.JSON(http.StatusOK, gin.H{"message": "Deleted successfully"})
}

func parseUint(s string) uint {
	var result uint
	for _, c := range s {
		if c >= '0' && c <= '9' {
			result = result*10 + uint(c-'0')
		}
	}
	return result
}
