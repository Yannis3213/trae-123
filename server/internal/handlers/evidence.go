package handlers

import (
	"follow-up-system/internal/database"
	"net/http"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

type UploadEvidenceRequest struct {
	FollowUpID   string `json:"follow_up_id"`
	EvidenceType string `json:"evidence_type"`
	EvidenceURL  string `json:"evidence_url"`
	Description  string `json:"description"`
	UploadedBy   string `json:"uploaded_by"`
	UploadedByName string `json:"uploaded_by_name"`
}

func GetEvidences(c *fiber.Ctx) error {
	followUpID := c.Query("follow_up_id")

	var evidences []database.FollowUpEvidence
	query := database.DB.Model(&database.FollowUpEvidence{})

	if followUpID != "" {
		query = query.Where("follow_up_id = ?", followUpID)
	}

	result := query.Order("created_at DESC").Find(&evidences)
	if result.Error != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"error": result.Error.Error(),
		})
	}

	return c.JSON(evidences)
}

func UploadEvidence(c *fiber.Ctx) error {
	var req UploadEvidenceRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"error": "请求参数错误",
		})
	}

	evidence := database.FollowUpEvidence{
		ID:             uuid.New().String(),
		FollowUpID:     req.FollowUpID,
		EvidenceType:   req.EvidenceType,
		EvidenceURL:    req.EvidenceURL,
		Description:  req.Description,
		UploadedBy:    req.UploadedBy,
		UploadedByName: req.UploadedByName,
		CreatedAt:    time.Now(),
	}

	if err := database.DB.Create(&evidence).Error; err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"error": err.Error(),
		})
	}

	return c.JSON(evidence)
}
