package handlers

import (
	"instrument-maintenance/internal/database"
	"instrument-maintenance/internal/middleware"
	"instrument-maintenance/internal/models"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type LoginRequest struct {
	Username string `json:"username"`
}

func Login(c *fiber.Ctx) error {
	var req LoginRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error":   "Invalid request",
			"message": "Failed to parse request body",
		})
	}

	var user models.User
	result := database.DB.Where("username = ?", req.Username).First(&user)
	if result.Error != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error":   "Invalid credentials",
			"message": "User not found",
		})
	}

	return c.JSON(fiber.Map{
		"user": user,
		"token": user.ID,
	})
}

func GetCurrentUser(c *fiber.Ctx) error {
	userCtx := middleware.GetCurrentUser(c)
	if userCtx == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}

	var user models.User
	result := database.DB.First(&user, "id = ?", userCtx.UserID)
	if result.Error != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "User not found",
		})
	}

	return c.JSON(fiber.Map{
		"user": user,
	})
}

func ListUsers(c *fiber.Ctx) error {
	var users []models.User
	role := c.Query("role")

	query := database.DB
	if role != "" {
		query = query.Where("role = ?", role)
	}

	result := query.Find(&users)
	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": result.Error.Error(),
		})
	}

	return c.JSON(fiber.Map{
		"users": users,
		"total": len(users),
	})
}

func ListInstruments(c *fiber.Ctx) error {
	var instruments []models.Instrument
	status := c.Query("status")
	keyword := c.Query("keyword")

	query := database.DB
	if status != "" {
		query = query.Where("status = ?", status)
	}
	if keyword != "" {
		query = query.Where("name LIKE ? OR instrument_no LIKE ?", "%"+keyword+"%", "%"+keyword+"%")
	}

	result := query.Find(&instruments)
	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": result.Error.Error(),
		})
	}

	return c.JSON(fiber.Map{
		"instruments": instruments,
		"total":       len(instruments),
	})
}

func ListBatchImports(c *fiber.Ctx) error {
	var batchImports []models.BatchImport
	query := database.DB.Preload("Importer").Order("created_at DESC")

	result := query.Find(&batchImports)
	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": result.Error.Error(),
		})
	}

	return c.JSON(fiber.Map{
		"batch_imports": batchImports,
		"total":         len(batchImports),
	})
}

func GetStats(c *fiber.Ctx) error {
	var totalCount int64
	var pendingCount int64
	var inProgressCount int64
	var underReviewCount int64
	var closedCount int64
	var returnedCount int64

	db := database.DB.Model(&models.MaintenanceOrder{}).Where("is_deleted = ?", false)

	db.Count(&totalCount)
	db.Where("status = ?", models.StatusPendingAssignment).Count(&pendingCount)
	db.Where("status = ?", models.StatusInProgress).Count(&inProgressCount)
	db.Where("status = ?", models.StatusUnderReview).Count(&underReviewCount)
	db.Where("status = ?", models.StatusClosed).Count(&closedCount)
	db.Where("status = ?", models.StatusReturned).Count(&returnedCount)

	var overdueCount int64
	database.DB.Raw(`
		SELECT COUNT(*) FROM maintenance_orders 
		WHERE is_deleted = 0 
		AND status NOT IN ('closed')
		AND due_date IS NOT NULL 
		AND due_date < datetime('now')
	`).Scan(&overdueCount)

	return c.JSON(fiber.Map{
		"total":         totalCount,
		"pending":       pendingCount,
		"in_progress":   inProgressCount,
		"under_review":  underReviewCount,
		"closed":        closedCount,
		"returned":      returnedCount,
		"overdue":       overdueCount,
	})
}
