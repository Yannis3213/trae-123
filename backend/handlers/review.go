package handlers

import (
	"fmt"
	"time"

	"driver-review-system/database"
	"driver-review-system/models"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

func addAudit(reviewID uint, action models.AuditAction, detail, operator string,
	opRole models.UserRole, fromStatus, toStatus, fromHandler, toHandler,
	exceptionType, remark string) {
	database.DB.Create(&models.AuditLog{
		ReviewID:      reviewID,
		Action:        action,
		ActionDetail:  detail,
		Operator:      operator,
		OperatorRole:  opRole,
		FromStatus:    fromStatus,
		ToStatus:      toStatus,
		FromHandler:   fromHandler,
		ToHandler:     toHandler,
		ExceptionType: exceptionType,
		Remark:        remark,
		CreatedAt:     time.Now(),
	})
}

func updateReviewLastAction(review *models.DriverReview, action, operator string) {
	now := time.Now()
	review.LastAction = action
	review.LastOperator = operator
	review.LastActionAt = &now
	database.DB.Save(review)
}

func hasUnresolvedCorrections(reviewID uint) bool {
	var count int64
	database.DB.Model(&models.Correction{}).
		Where("review_id = ? AND is_resolved = ?", reviewID, false).
		Count(&count)
	return count > 0
}

func GetReviews(c *fiber.Ctx) error {
	status := c.Query("status")
	exception := c.Query("exception")
	driverKeyword := c.Query("driver_keyword")
	role := c.Query("role")
	handlerView := c.Query("handler_view")

	var reviews []models.DriverReview
	query := database.DB.Preload("Corrections").Preload("Evidence").Preload("StatusHistory").Preload("AuditLogs")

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
	if handlerView == "my" && role != "" {
		query = query.Where("current_role = ?", role)
	} else if role == string(models.RoleCustomerService) {
		query = query.Where("current_role = ? OR created_role = ?", models.RoleCustomerService, models.RoleCustomerService)
	} else if role == string(models.RoleDispatcher) {
		query = query.Where("current_role = ?", models.RoleDispatcher)
	} else if role == string(models.RoleOperations) {
		query = query.Where("current_role = ? OR status IN ?", models.RoleOperations, []models.ReviewStatus{models.StatusApproved, models.StatusSynced})
	}

	query.Order("is_overdue DESC, is_near_due DESC, created_at DESC").Find(&reviews)

	now := time.Now()
	for i := range reviews {
		due := reviews[i].DueDate
		reviews[i].IsOverdue = due.Before(now) && reviews[i].Status != models.StatusSynced
		diffHours := due.Sub(now).Hours()
		reviews[i].IsNearDue = !reviews[i].IsOverdue && diffHours > 0 && diffHours <= 72 && reviews[i].Status != models.StatusSynced
		database.DB.Model(&reviews[i]).Updates(map[string]interface{}{
			"is_overdue":  reviews[i].IsOverdue,
			"is_near_due": reviews[i].IsNearDue,
		})
	}

	return c.JSON(fiber.Map{
		"data": reviews,
	})
}

func GetReview(c *fiber.Ctx) error {
	id := c.Params("id")
	var review models.DriverReview
	if err := database.DB.Preload("Corrections").Preload("Evidence").Preload("StatusHistory").Preload("AuditLogs").First(&review, id).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "审核单不存在"})
	}

	now := time.Now()
	due := review.DueDate
	review.IsOverdue = due.Before(now) && review.Status != models.StatusSynced
	diffHours := due.Sub(now).Hours()
	review.IsNearDue = !review.IsOverdue && diffHours > 0 && diffHours <= 72 && review.Status != models.StatusSynced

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
	CreatedRole  string `json:"created_role"`
	HandlerName  string `json:"handler_name"`
	HandlerRole  string `json:"handler_role"`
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

	handlerRole := models.RoleDispatcher
	if req.HandlerRole != "" {
		handlerRole = models.UserRole(req.HandlerRole)
	}
	createdRole := models.RoleCustomerService
	if req.CreatedRole != "" {
		createdRole = models.UserRole(req.CreatedRole)
	}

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
		CurrentRole:    handlerRole,
		DueDate:        dueDate,
		CreatedBy:      req.CreatedBy,
		CreatedRole:    createdRole,
		SubmittedAt:    &now,
		LastAction:     "提交审核单",
		LastOperator:   req.CreatedBy,
		LastActionAt:   &now,
	}

	if err := database.DB.Create(&review).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "创建失败"})
	}

	history := models.StatusHistory{
		ReviewID:     review.ID,
		ToStatus:     models.StatusPending,
		Operator:     req.CreatedBy,
		OperatorRole: createdRole,
		Remark:       "提交审核单",
	}
	database.DB.Create(&history)

	addAudit(review.ID, models.AuditSubmit, "客服提交司机审核单", req.CreatedBy, createdRole,
		"", "待审核", "", req.HandlerName, "正常", "初次提交")

	return c.JSON(fiber.Map{
		"message": "创建成功",
		"data":    review,
	})
}

type UpdateStatusRequest struct {
	Status          string `json:"status"`
	Operator        string `json:"operator"`
	OperatorRole    string `json:"operator_role"`
	Remark          string `json:"remark"`
	LicenseStatus   string `json:"license_status"`
	DispatchLimit   string `json:"dispatch_limit"`
	NextHandler     string `json:"next_handler"`
	NextHandlerRole string `json:"next_handler_role"`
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

	opRole := models.UserRole(req.OperatorRole)

	validStatuses := map[string]bool{
		string(models.StatusPending):  true,
		string(models.StatusApproved): true,
		string(models.StatusSynced):   true,
	}

	oldStatus := review.Status
	oldHandler := review.CurrentHandler

	if req.Status != "" && validStatuses[req.Status] {
		if req.Status == string(models.StatusApproved) {
			if review.Status != models.StatusPending {
				return c.Status(400).JSON(fiber.Map{"error": "只有待审核状态才能核验通过"})
			}
			if opRole != models.RoleDispatcher {
				return c.Status(403).JSON(fiber.Map{"error": "只有调度主管才能执行核验通过"})
			}
			if review.CurrentRole != models.RoleDispatcher {
				return c.Status(400).JSON(fiber.Map{"error": "当前处理岗位不是调度主管，无法核验通过，请先完成补正并重新提交"})
			}
			if review.CurrentRole == models.RoleCustomerService {
				return c.Status(400).JSON(fiber.Map{"error": "审核单已退回客服补正，请先补正完成后重新提交"})
			}
			if hasUnresolvedCorrections(review.ID) {
				return c.Status(400).JSON(fiber.Map{"error": "存在未完成的补正项，请先完成所有补正后再核验通过"})
			}
		}
		if req.Status == string(models.StatusSynced) {
			if review.Status != models.StatusApproved {
				return c.Status(400).JSON(fiber.Map{"error": "只有审核通过状态才能归档同步"})
			}
			if opRole != models.RoleOperations {
				return c.Status(403).JSON(fiber.Map{"error": "只有运营经理才能执行归档同步"})
			}
			if review.CurrentRole != models.RoleOperations {
				return c.Status(400).JSON(fiber.Map{"error": "当前处理岗位不是运营经理，无法归档同步"})
			}
		}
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
	if req.NextHandlerRole != "" {
		review.CurrentRole = models.UserRole(req.NextHandlerRole)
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
		review.Exception = models.ExceptionNone
		review.ExceptionReason = ""
	case models.StatusSynced:
		review.VerifiedAt = &now
		review.ArchivedAt = &now
	}

	if err := database.DB.Save(&review).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "更新失败"})
	}

	if oldStatus != review.Status || req.Remark != "" {
		history := models.StatusHistory{
			ReviewID:     review.ID,
			FromStatus:   oldStatus,
			ToStatus:     review.Status,
			Operator:     req.Operator,
			OperatorRole: opRole,
			Remark:       req.Remark,
		}
		database.DB.Create(&history)

		auditAction := models.AuditVerify
		if review.Status == models.StatusApproved {
			auditAction = models.AuditApprove
		} else if review.Status == models.StatusSynced {
			auditAction = models.AuditArchive
		}

		detail := "更新审核单状态"
		if auditAction == models.AuditApprove {
			detail = "核验通过，流转运营经理"
		} else if auditAction == models.AuditArchive {
			detail = "复核完成，同步至派车系统"
		}

		addAudit(review.ID, auditAction, detail, req.Operator, opRole,
			string(oldStatus), string(review.Status), oldHandler, review.CurrentHandler,
			string(review.Exception), req.Remark)

		updateReviewLastAction(&review, string(auditAction), req.Operator)
	}

	return c.JSON(fiber.Map{
		"message": "状态更新成功",
		"data":    review,
	})
}

type AddCorrectionRequest struct {
	Content         string `json:"content"`
	ExceptionType   string `json:"exception_type"`
	InitiatedBy     string `json:"initiated_by"`
	InitiatedRole   string `json:"initiated_role"`
	ReturnTo        string `json:"return_to"`
	ReturnRole      string `json:"return_role"`
	Remark          string `json:"remark"`
	ExceptionReason string `json:"exception_reason"`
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

	if review.Status == models.StatusSynced {
		return c.Status(400).JSON(fiber.Map{"error": "已同步的单据无法退回补正"})
	}

	initiatedRole := models.UserRole(req.InitiatedRole)
	if initiatedRole != models.RoleDispatcher && initiatedRole != models.RoleOperations {
		return c.Status(403).JSON(fiber.Map{"error": "只有调度主管或运营经理才能发起退回补正"})
	}

	if initiatedRole == models.RoleDispatcher {
		if review.Status != models.StatusPending {
			return c.Status(400).JSON(fiber.Map{"error": "调度主管仅能对「待审核」状态的单据发起退回补正"})
		}
		if review.CurrentRole != models.RoleDispatcher {
			return c.Status(400).JSON(fiber.Map{"error": "当前处理岗位不是调度主管，无法发起退回补正"})
		}
	}
	if initiatedRole == models.RoleOperations {
		if review.Status != models.StatusApproved {
			return c.Status(400).JSON(fiber.Map{"error": "运营经理仅能对「审核通过」状态的单据发起退回补正"})
		}
		if review.CurrentRole != models.RoleOperations {
			return c.Status(400).JSON(fiber.Map{"error": "当前处理岗位不是运营经理，无法发起退回补正"})
		}
	}

	exceptionType := req.ExceptionType
	if exceptionType == "" {
		exceptionType = "退回补正"
	}

	correction := models.Correction{
		ReviewID:      review.ID,
		Content:       req.Content,
		ExceptionType: exceptionType,
		InitiatedBy:   req.InitiatedBy,
		InitiatedRole: initiatedRole,
		ReturnTo:      req.ReturnTo,
		ReturnRole:    models.UserRole(req.ReturnRole),
		Remark:        req.Remark,
	}

	if err := database.DB.Create(&correction).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "创建补正失败"})
	}

	oldStatus := review.Status
	oldHandler := review.CurrentHandler

	review.Exception = models.ReviewException(exceptionType)
	review.ExceptionReason = req.Content
	if req.ExceptionReason != "" {
		review.ExceptionReason = req.ExceptionReason
	}
	review.CurrentHandler = req.ReturnTo
	review.CurrentRole = models.UserRole(req.ReturnRole)

	if oldStatus == models.StatusApproved {
		review.Status = models.StatusPending
		review.LicenseStatus = "待复核"
		review.VerifiedAt = nil
	}

	database.DB.Save(&review)

	history := models.StatusHistory{
		ReviewID:     review.ID,
		FromStatus:   oldStatus,
		ToStatus:     review.Status,
		Operator:     req.InitiatedBy,
		OperatorRole: initiatedRole,
		Remark:       fmt.Sprintf("退回补正：%s", req.Content),
	}
	database.DB.Create(&history)

	detail := fmt.Sprintf("退回补正：%s", req.Content)
	if oldStatus == models.StatusApproved {
		detail = "复核阶段退回补正：" + req.Content
	}

	addAudit(review.ID, models.AuditReturn, detail,
		req.InitiatedBy, initiatedRole,
		string(oldStatus), string(review.Status),
		oldHandler, req.ReturnTo,
		exceptionType, req.Remark)

	actionName := "退回补正"
	if oldStatus == models.StatusApproved {
		actionName = "复核退回补正"
	}
	updateReviewLastAction(&review, actionName, req.InitiatedBy)

	return c.JSON(fiber.Map{
		"message": "补正已添加",
		"data":    correction,
	})
}

type ResolveCorrectionRequest struct {
	Remark       string `json:"remark"`
	ResolvedBy   string `json:"resolved_by"`
	ResolvedRole string `json:"resolved_role"`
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

	var review models.DriverReview
	if err := database.DB.First(&review, correction.ReviewID).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "审核单不存在"})
	}

	resolvedRole := models.UserRole(req.ResolvedRole)
	if resolvedRole != models.RoleCustomerService {
		return c.Status(403).JSON(fiber.Map{"error": "只有客服专员才能处理补正"})
	}

	if review.CurrentRole != models.RoleCustomerService {
		return c.Status(400).JSON(fiber.Map{"error": "当前处理岗位不是客服专员，无法处理补正"})
	}

	now := time.Now()
	correction.IsResolved = true
	correction.ResolvedAt = &now
	correction.ResolvedBy = req.ResolvedBy
	correction.ResolveRemark = req.Remark

	if err := database.DB.Save(&correction).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "解决补正失败"})
	}

	addAudit(review.ID, models.AuditCorrection, fmt.Sprintf("补正处理：%s", req.Remark),
		req.ResolvedBy, resolvedRole,
		string(review.Status), string(review.Status),
		review.CurrentHandler, review.CurrentHandler,
		correction.ExceptionType, req.Remark)

	updateReviewLastAction(&review, "补正完成", req.ResolvedBy)

	return c.JSON(fiber.Map{
		"message": "补正已解决",
		"data":    correction,
	})
}

type ResubmitRequest struct {
	Operator        string `json:"operator"`
	OperatorRole    string `json:"operator_role"`
	NextHandler     string `json:"next_handler"`
	NextHandlerRole string `json:"next_handler_role"`
	Remark          string `json:"remark"`
}

func ResubmitReview(c *fiber.Ctx) error {
	id := c.Params("id")
	var req ResubmitRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	var review models.DriverReview
	if err := database.DB.First(&review, id).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "审核单不存在"})
	}

	opRole := models.UserRole(req.OperatorRole)
	if opRole != models.RoleCustomerService {
		return c.Status(403).JSON(fiber.Map{"error": "只有客服专员才能重新提交"})
	}

	if review.CurrentRole != models.RoleCustomerService {
		return c.Status(400).JSON(fiber.Map{"error": "当前处理岗位不是客服专员，无法重新提交"})
	}

	if review.Exception != models.ExceptionReturned && review.Exception != models.ExceptionMissingDocs && review.Exception != models.ExceptionConflict {
		return c.Status(400).JSON(fiber.Map{"error": "只有退回补正、缺材料或状态冲突状态才能重新提交"})
	}

	if hasUnresolvedCorrections(review.ID) {
		return c.Status(400).JSON(fiber.Map{"error": "存在未完成的补正项，请先完成所有补正后再重新提交"})
	}

	oldHandler := review.CurrentHandler
	oldException := review.Exception

	review.CurrentHandler = req.NextHandler
	review.CurrentRole = models.UserRole(req.NextHandlerRole)
	review.Exception = models.ExceptionNone
	review.ExceptionReason = ""
	review.LicenseStatus = "待复核"

	if err := database.DB.Save(&review).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "重新提交失败"})
	}

	history := models.StatusHistory{
		ReviewID:     review.ID,
		FromStatus:   review.Status,
		ToStatus:     review.Status,
		Operator:     req.Operator,
		OperatorRole: opRole,
		Remark:       "重新提交审核（补正完成）",
	}
	database.DB.Create(&history)

	addAudit(review.ID, models.AuditResubmit, "补正完成，重新提交审核",
		req.Operator, opRole,
		string(review.Status), string(review.Status),
		oldHandler, req.NextHandler,
		string(oldException), req.Remark)

	updateReviewLastAction(&review, "重新提交", req.Operator)

	return c.JSON(fiber.Map{
		"message": "重新提交成功",
		"data":    review,
	})
}

type AddEvidenceRequest struct {
	EvidenceType string `json:"evidence_type"`
	FileName     string `json:"file_name"`
	UploadedBy   string `json:"uploaded_by"`
	UploadedRole string `json:"uploaded_role"`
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
		UploadedRole: models.UserRole(req.UploadedRole),
		Remark:       req.Remark,
	}

	if err := database.DB.Create(&evidence).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "添加证据失败"})
	}

	addAudit(review.ID, models.AuditAddEvidence, fmt.Sprintf("补充%s证据", req.EvidenceType),
		req.UploadedBy, models.UserRole(req.UploadedRole),
		string(review.Status), string(review.Status),
		review.CurrentHandler, review.CurrentHandler,
		string(review.Exception), req.Remark)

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
