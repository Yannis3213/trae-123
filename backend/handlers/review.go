package handlers

import (
	"fmt"
	"time"

	"driver-review-system/database"
	"driver-review-system/models"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

func GetReviews(c *fiber.Ctx) error {
	status := c.Query("status")
	exception := c.Query("exception")
	driverKeyword := c.Query("driver_keyword")
	role := c.Query("role")

	var reviews []models.DriverReview
	query := database.DB.Preload("Corrections").Preload("Evidence").Preload("StatusHistory")

	if status != "" {
		query = query.Where("status = ?", status)
	}
	if exception != "" {
		query = query.Where("exception = ?", exception)
	}
	if driverKeyword != "" {
		query = query.Where("driver_name LIKE ? OR driver_id LIKE ? OR phone LIKE ? OR vehicle_plate LIKE ?",
			"%"+driverKeyword+"%", "%"+driverKeyword+"%", "%"+driverKeyword+"%", "%"+driverKeyword+"%")
	}
	if role == string(models.RoleCustomerService) {
		query = query.Where("current_handler LIKE ? OR created_by LIKE ?", "%客服%", "%客服%")
	} else if role == string(models.RoleDispatcher) {
		query = query.Where("current_handler LIKE ?", "%调度%")
	} else if role == string(models.RoleOperations) {
		query = query.Where("current_handler LIKE ? OR status IN ?", "%运营%", []models.ReviewStatus{models.StatusApproved, models.StatusSynced})
	}

	query.Order("created_at DESC").Find(&reviews)

	now := time.Now()
	for i := range reviews {
		due := reviews[i].DueDate
		reviews[i].IsOverdue = due.Before(now) && reviews[i].Status != models.StatusSynced
		diffHours := due.Sub(now).Hours()
		reviews[i].IsNearDue = !reviews[i].IsOverdue && diffHours > 0 && diffHours <= 72 && reviews[i].Status != models.StatusSynced
		database.DB.Save(&reviews[i])
	}

	return c.JSON(fiber.Map{
		"data": reviews,
	})
}

func GetReview(c *fiber.Ctx) error {
	id := c.Params("id")
	var review models.DriverReview
	if err := database.DB.Preload("Corrections").Preload("Evidence").Preload("StatusHistory").First(&review, id).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "审核单不存在"})
	}
	return c.JSON(review)
}

type CreateReviewRequest struct {
	DriverID     string `json:"driver_id"`
	DriverName   string `json:"driver_name"`
	Phone        string `json:"phone"`
	IDCardNo     string `json:"id_card_no"`
	VehiclePlate string `json:"vehicle_plate"`
	DueDate      string `json:"due_date"`
	CreatedBy    string `json:"created_by"`
	HandlerName  string `json:"handler_name"`
}

func CreateReview(c *fiber.Ctx) error {
	var req CreateReviewRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	dueDate, err := time.Parse("2006-01-02", req.DueDate)
	if err != nil {
		dueDate = time.Now().AddDate(0, 0, 7)
	}

	now := time.Now()
	reviewNo := fmt.Sprintf("DR%s%03d", now.Format("20060102"), uuid.New().ID()%1000)

	review := models.DriverReview{
		ReviewNo:       reviewNo,
		DriverID:       req.DriverID,
		DriverName:     req.DriverName,
		Phone:          req.Phone,
		IDCardNo:       req.IDCardNo,
		VehiclePlate:   req.VehiclePlate,
		Status:         models.StatusPending,
		Exception:      models.ExceptionNone,
		LicenseStatus:  "未核验",
		DispatchLimit:  "未核验",
		CurrentHandler: req.HandlerName,
		DueDate:        dueDate,
		CreatedBy:      req.CreatedBy,
		SubmittedAt:    &now,
	}

	if err := database.DB.Create(&review).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "创建失败"})
	}

	history := models.StatusHistory{
		ReviewID: review.ID,
		ToStatus: models.StatusPending,
		Operator: req.CreatedBy,
		Remark:   "提交审核单",
	}
	database.DB.Create(&history)

	return c.JSON(fiber.Map{
		"message": "创建成功",
		"data":    review,
	})
}

type UpdateStatusRequest struct {
	Status          string `json:"status"`
	Operator        string `json:"operator"`
	Remark          string `json:"remark"`
	LicenseStatus   string `json:"license_status"`
	DispatchLimit   string `json:"dispatch_limit"`
	NextHandler     string `json:"next_handler"`
	Exception       string `json:"exception"`
	ExceptionReason string `json:"exception_reason"`
}

func UpdateReviewStatus(c *fiber.Ctx) error {
	id := c.Params("id")
	var req UpdateStatusRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	var review models.DriverReview
	if err := database.DB.First(&review, id).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "审核单不存在"})
	}

	oldStatus := review.Status

	validStatuses := map[string]bool{
		string(models.StatusPending):  true,
		string(models.StatusApproved): true,
		string(models.StatusSynced):   true,
	}

	if req.Status != "" && validStatuses[req.Status] {
		review.Status = models.ReviewStatus(req.Status)
	}

	if req.LicenseStatus != "" {
		review.LicenseStatus = req.LicenseStatus
	}
	if req.DispatchLimit != "" {
		review.DispatchLimit = req.DispatchLimit
	}
	if req.NextHandler != "" {
		review.CurrentHandler = req.NextHandler
	}
	if req.Exception != "" {
		review.Exception = models.ReviewException(req.Exception)
	}
	if req.ExceptionReason != "" {
		review.ExceptionReason = req.ExceptionReason
	}

	now := time.Now()
	switch review.Status {
	case models.StatusApproved:
		review.VerifiedAt = &now
	case models.StatusSynced:
		review.VerifiedAt = &now
		review.ArchivedAt = &now
	}

	if err := database.DB.Save(&review).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "更新失败"})
	}

	if oldStatus != review.Status || req.Remark != "" {
		history := models.StatusHistory{
			ReviewID:   review.ID,
			FromStatus: oldStatus,
			ToStatus:   review.Status,
			Operator:   req.Operator,
			Remark:     req.Remark,
		}
		database.DB.Create(&history)
	}

	return c.JSON(fiber.Map{
		"message": "状态更新成功",
		"data":    review,
	})
}

type AddCorrectionRequest struct {
	Content     string `json:"content"`
	CorrectedBy string `json:"corrected_by"`
	Remark      string `json:"remark"`
}

func AddCorrection(c *fiber.Ctx) error {
	id := c.Params("id")
	var req AddCorrectionRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	var review models.DriverReview
	if err := database.DB.First(&review, id).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "审核单不存在"})
	}

	correction := models.Correction{
		ReviewID:    review.ID,
		Content:     req.Content,
		CorrectedBy: req.CorrectedBy,
		Remark:      req.Remark,
	}

	if err := database.DB.Create(&correction).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "创建补正失败"})
	}

	review.Exception = models.ExceptionReturned
	review.ExceptionReason = req.Content
	review.CurrentHandler = req.CorrectedBy
	database.DB.Save(&review)

	return c.JSON(fiber.Map{
		"message": "补正已添加",
		"data":    correction,
	})
}

type ResolveCorrectionRequest struct {
	Remark string `json:"remark"`
}

func ResolveCorrection(c *fiber.Ctx) error {
	id := c.Params("correctionId")
	var req ResolveCorrectionRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	var correction models.Correction
	if err := database.DB.First(&correction, id).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "补正记录不存在"})
	}

	now := time.Now()
	correction.IsResolved = true
	correction.ResolvedAt = &now
	correction.Remark = req.Remark

	if err := database.DB.Save(&correction).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "解决补正失败"})
	}

	return c.JSON(fiber.Map{
		"message": "补正已解决",
		"data":    correction,
	})
}

type AddEvidenceRequest struct {
	EvidenceType string `json:"evidence_type"`
	FileName     string `json:"file_name"`
	UploadedBy   string `json:"uploaded_by"`
	Remark       string `json:"remark"`
}

func AddEvidence(c *fiber.Ctx) error {
	id := c.Params("id")
	var req AddEvidenceRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	var review models.DriverReview
	if err := database.DB.First(&review, id).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "审核单不存在"})
	}

	evidence := models.Evidence{
		ReviewID:     review.ID,
		EvidenceType: req.EvidenceType,
		FileName:     req.FileName,
		UploadedBy:   req.UploadedBy,
		Remark:       req.Remark,
	}

	if err := database.DB.Create(&evidence).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "添加证据失败"})
	}

	return c.JSON(fiber.Map{
		"message": "证据已添加",
		"data":    evidence,
	})
}

func GetStats(c *fiber.Ctx) error {
	var total int64
	var pending int64
	var approved int64
	var synced int64
	var overdue int64
	var nearDue int64
	var missingDocs int64
	var returned int64

	database.DB.Model(&models.DriverReview{}).Count(&total)
	database.DB.Model(&models.DriverReview{}).Where("status = ?", models.StatusPending).Count(&pending)
	database.DB.Model(&models.DriverReview{}).Where("status = ?", models.StatusApproved).Count(&approved)
	database.DB.Model(&models.DriverReview{}).Where("status = ?", models.StatusSynced).Count(&synced)
	database.DB.Model(&models.DriverReview{}).Where("is_overdue = ?", true).Count(&overdue)
	database.DB.Model(&models.DriverReview{}).Where("is_near_due = ?", true).Count(&nearDue)
	database.DB.Model(&models.DriverReview{}).Where("exception = ?", models.ExceptionMissingDocs).Count(&missingDocs)
	database.DB.Model(&models.DriverReview{}).Where("exception = ?", models.ExceptionReturned).Count(&returned)

	return c.JSON(fiber.Map{
		"total":        total,
		"pending":      pending,
		"approved":     approved,
		"synced":       synced,
		"overdue":      overdue,
		"near_due":     nearDue,
		"missing_docs": missingDocs,
		"returned":     returned,
	})
}
