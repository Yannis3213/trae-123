package handlers

import (
	"fmt"
	"sports-registration/database"
	"sports-registration/middleware"
	"sports-registration/models"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

type CreateRegistrationRequest struct {
	EventName     string `json:"event_name"`
	TeamName      string `json:"team_name"`
	ContactPerson string `json:"contact_person"`
	ContactPhone  string `json:"contact_phone"`
	Venue         string `json:"venue"`
	EventDate     string `json:"event_date"`
	DueDate       string `json:"due_date"`
	Remark        string `json:"remark"`
}

type UpdateStatusRequest struct {
	Action           string `json:"action"`
	Remark           string `json:"remark"`
	CorrectionReason string `json:"correction_reason"`
}

type ListQuery struct {
	Line    string `query:"line"`
	Status  string `query:"status"`
	Urgency string `query:"urgency"`
}

func parseDate(dateStr string) *time.Time {
	if dateStr == "" {
		return nil
	}
	t, err := time.Parse("2006-01-02", dateStr)
	if err != nil {
		return nil
	}
	return &t
}

func generateRegistrationNo() string {
	now := time.Now()
	return fmt.Sprintf("BM%s%06d", now.Format("200601"), time.Now().UnixNano()%1000000)
}

func addAuditLog(regID uuid.UUID, action string, fromStatus models.RegistrationStatus,
	toStatus models.RegistrationStatus, fromLine models.BusinessLine, toLine models.BusinessLine,
	operatorID string, operatorName string, operatorRole models.UserRole, remark string) {

	log := models.AuditLog{
		ID:             uuid.New(),
		RegistrationID: regID,
		Action:         action,
		FromStatus:     fromStatus,
		ToStatus:       toStatus,
		FromLine:       fromLine,
		ToLine:         toLine,
		OperatorID:     uuid.MustParse(operatorID),
		OperatorName:   operatorName,
		OperatorRole:   operatorRole,
		Remark:         remark,
		CreatedAt:      time.Now(),
	}
	database.DB.Create(&log)
}

func CreateRegistration(c *fiber.Ctx) error {
	userID, _, _, userName := middleware.GetCurrentUser(c)

	var req CreateRegistrationRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "请求参数错误",
		})
	}

	reg := models.Registration{
		ID:                uuid.New(),
		RegistrationNo:    generateRegistrationNo(),
		EventName:         req.EventName,
		TeamName:          req.TeamName,
		ContactPerson:     req.ContactPerson,
		ContactPhone:      req.ContactPhone,
		Venue:             req.Venue,
		EventDate:         parseDate(req.EventDate),
		Status:            models.StatusPendingDispatch,
		CurrentLine:       models.LineRegistration,
		TeamAuditPassed:   false,
		SchedulePublished: false,
		HasCorrection:     false,
		Remark:            req.Remark,
		DueDate:           parseDate(req.DueDate),
		CreatedBy:         uuid.MustParse(userID),
		CreatedByName:     userName,
		CreatedAt:         time.Now(),
		UpdatedAt:         time.Now(),
	}

	result := database.DB.Create(&reg)
	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "创建报名单失败",
		})
	}

	addAuditLog(reg.ID, "创建报名单", "", models.StatusPendingDispatch, "", models.LineRegistration,
		userID, userName, models.RoleRegistrationClerk, "")

	return c.Status(fiber.StatusCreated).JSON(reg)
}

func GetRegistrations(c *fiber.Ctx) error {
	var query ListQuery
	c.QueryParser(&query)

	db := database.DB.Model(&models.Registration{})

	if query.Line != "" {
		db = db.Where("current_line = ?", query.Line)
	}
	if query.Status != "" {
		db = db.Where("status = ?", query.Status)
	}

	var registrations []models.Registration
	result := db.Order("created_at desc").Find(&registrations)
	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "查询报名单失败",
		})
	}

	type RegistrationWithUrgency struct {
		models.Registration
		UrgencyGroup models.UrgencyGroup `json:"urgency_group"`
	}

	resultWithUrgency := make([]RegistrationWithUrgency, len(registrations))
	for i, reg := range registrations {
		resultWithUrgency[i] = RegistrationWithUrgency{
			Registration: reg,
			UrgencyGroup: reg.GetUrgencyGroup(),
		}
	}

	return c.JSON(fiber.Map{
		"data":  resultWithUrgency,
		"total": len(resultWithUrgency),
	})
}

func GetRegistration(c *fiber.Ctx) error {
	id := c.Params("id")

	var reg models.Registration
	result := database.DB.First(&reg, "id = ?", id)
	if result.Error != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "报名单不存在",
		})
	}

	var auditLogs []models.AuditLog
	database.DB.Where("registration_id = ?", id).Order("created_at desc").Find(&auditLogs)

	var corrections []models.CorrectionRecord
	database.DB.Where("registration_id = ?", id).Order("created_at desc").Find(&corrections)

	return c.JSON(fiber.Map{
		"registration":  reg,
		"urgency_group": reg.GetUrgencyGroup(),
		"audit_logs":    auditLogs,
		"corrections":   corrections,
	})
}

func UpdateRegistration(c *fiber.Ctx) error {
	id := c.Params("id")
	userID, _, userRole, userName := middleware.GetCurrentUser(c)

	var reg models.Registration
	result := database.DB.First(&reg, "id = ?", id)
	if result.Error != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "报名单不存在",
		})
	}

	var req UpdateStatusRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "请求参数错误",
		})
	}

	oldStatus := reg.Status
	oldLine := reg.CurrentLine
	action := req.Action

	switch action {
	case "dispatch":
		if userRole != models.RoleAuditSupervisor {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error": "只有审核主管可以派发",
			})
		}
		if reg.Status != models.StatusPendingDispatch {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error": "当前状态不支持派发",
			})
		}
		reg.Status = models.StatusProcessing
		reg.CurrentLine = models.LineVerification
		reg.CurrentHandlerID = uuid.MustParse(userID)
		reg.CurrentHandlerName = userName

	case "verify_team":
		if userRole != models.RoleAuditSupervisor {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error": "只有审核主管可以审核队伍",
			})
		}
		reg.TeamAuditPassed = true
		reg.HasCorrection = false
		reg.CorrectionReason = ""

	case "verify_schedule":
		if userRole != models.RoleAuditSupervisor {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error": "只有审核主管可以发布赛程",
			})
		}
		reg.SchedulePublished = true

	case "request_correction":
		if userRole != models.RoleRegistrationClerk {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error": "只有登记员可以发起补正",
			})
		}
		reg.HasCorrection = true
		reg.CorrectionReason = req.CorrectionReason
		reg.TeamAuditPassed = false

		correction := models.CorrectionRecord{
			ID:             uuid.New(),
			RegistrationID: reg.ID,
			Reason:         req.CorrectionReason,
			InitiatorID:    uuid.MustParse(userID),
			InitiatorName:  userName,
			IsResolved:     false,
			CreatedAt:      time.Now(),
			UpdatedAt:      time.Now(),
		}
		database.DB.Create(&correction)

	case "resolve_correction":
		if userRole != models.RoleAuditSupervisor {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error": "只有审核主管可以处理补正",
			})
		}
		reg.HasCorrection = false
		reg.CorrectionReason = ""
		reg.TeamAuditPassed = true

		var correction models.CorrectionRecord
		database.DB.Where("registration_id = ? AND is_resolved = ?", reg.ID, false).First(&correction)
		if correction.ID != uuid.Nil {
			now := time.Now()
			correction.IsResolved = true
			correction.ResolvedAt = &now
			correction.ResolutionNote = req.Remark
			database.DB.Save(&correction)
		}

	case "submit_for_review":
		if userRole != models.RoleAuditSupervisor {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error": "只有审核主管可以提交复核",
			})
		}
		if !reg.TeamAuditPassed || !reg.SchedulePublished {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error": "队伍审核和赛程发布未完成，不能提交复核",
			})
		}
		if reg.HasCorrection {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error": "存在未解决的补正，不能提交复核",
			})
		}
		reg.CurrentLine = models.LineArchiving

	case "archive":
		if userRole != models.RoleVenueReviewer {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error": "只有复核负责人可以归档",
			})
		}
		if reg.CurrentLine != models.LineArchiving {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error": "当前状态不支持归档",
			})
		}
		now := time.Now()
		reg.Status = models.StatusClosed
		reg.ClosedAt = &now

	default:
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "不支持的操作",
		})
	}

	reg.UpdatedAt = time.Now()
	database.DB.Save(&reg)

	addAuditLog(reg.ID, action, oldStatus, reg.Status, oldLine, reg.CurrentLine,
		userID, userName, userRole, req.Remark)

	return c.JSON(reg)
}

func GetStatistics(c *fiber.Ctx) error {
	var allRegs []models.Registration
	database.DB.Find(&allRegs)

	byLine := map[models.BusinessLine]models.Statistics{
		models.LineRegistration: {},
		models.LineVerification: {},
		models.LineArchiving:    {},
	}

	totalStats := models.Statistics{}

	for _, reg := range allRegs {
		lineStats := byLine[reg.CurrentLine]
		lineStats.Total++
		totalStats.Total++

		switch reg.Status {
		case models.StatusPendingDispatch:
			lineStats.PendingDispatch++
			totalStats.PendingDispatch++
		case models.StatusProcessing:
			lineStats.Processing++
			totalStats.Processing++
		case models.StatusClosed:
			lineStats.Closed++
			totalStats.Closed++
		}

		urgency := reg.GetUrgencyGroup()
		if urgency == models.UrgencyApproaching {
			lineStats.Approaching++
			totalStats.Approaching++
		} else if urgency == models.UrgencyOverdue {
			lineStats.Overdue++
			totalStats.Overdue++
		}

		if reg.HasCorrection {
			lineStats.NeedCorrection++
			totalStats.NeedCorrection++
		}

		byLine[reg.CurrentLine] = lineStats
	}

	return c.JSON(fiber.Map{
		"total": totalStats,
		"by_line": fiber.Map{
			"registration": byLine[models.LineRegistration],
			"verification": byLine[models.LineVerification],
			"archiving":    byLine[models.LineArchiving],
		},
	})
}

func GetAuditLogs(c *fiber.Ctx) error {
	regID := c.Query("registration_id")

	db := database.DB.Model(&models.AuditLog{})
	if regID != "" {
		db = db.Where("registration_id = ?", regID)
	}

	var logs []models.AuditLog
	db.Order("created_at desc").Limit(100).Find(&logs)

	return c.JSON(logs)
}

func BatchUpdateStatus(c *fiber.Ctx) error {
	userID, _, userRole, userName := middleware.GetCurrentUser(c)

	type BatchRequest struct {
		IDs    []string `json:"ids"`
		Action string   `json:"action"`
		Remark string   `json:"remark"`
	}

	var req BatchRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "请求参数错误",
		})
	}

	successCount := 0
	failCount := 0
	var errors []string

	for _, id := range req.IDs {
		var reg models.Registration
		result := database.DB.First(&reg, "id = ?", id)
		if result.Error != nil {
			failCount++
			errors = append(errors, fmt.Sprintf("%s: 报名单不存在", id))
			continue
		}

		oldStatus := reg.Status
		oldLine := reg.CurrentLine

		canProceed := true

		switch req.Action {
		case "dispatch":
			if userRole != models.RoleAuditSupervisor {
				return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
					"error": "只有审核主管可以批量派发",
				})
			}
			if reg.Status != models.StatusPendingDispatch {
				failCount++
				errors = append(errors, fmt.Sprintf("%s: 状态不支持派发", reg.RegistrationNo))
				canProceed = false
			} else {
				reg.Status = models.StatusProcessing
				reg.CurrentLine = models.LineVerification
				reg.CurrentHandlerID = uuid.MustParse(userID)
				reg.CurrentHandlerName = userName
			}

		case "archive":
			if userRole != models.RoleVenueReviewer {
				return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
					"error": "只有复核负责人可以批量归档",
				})
			}
			if reg.CurrentLine != models.LineArchiving {
				failCount++
				errors = append(errors, fmt.Sprintf("%s: 不在归档线", reg.RegistrationNo))
				canProceed = false
			} else {
				now := time.Now()
				reg.Status = models.StatusClosed
				reg.ClosedAt = &now
			}

		default:
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error": "不支持的批量操作",
			})
		}

		if canProceed {
			reg.UpdatedAt = time.Now()
			database.DB.Save(&reg)
			addAuditLog(reg.ID, req.Action+"(批量)", oldStatus, reg.Status, oldLine, reg.CurrentLine,
				userID, userName, userRole, req.Remark)
			successCount++
		}
	}

	return c.JSON(fiber.Map{
		"success_count": successCount,
		"fail_count":    failCount,
		"errors":        errors,
	})
}

func DeleteRegistration(c *fiber.Ctx) error {
	id := c.Params("id")
	_, _, userRole, _ := middleware.GetCurrentUser(c)

	if userRole != models.RoleRegistrationClerk && userRole != models.RoleVenueReviewer {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
			"error": "权限不足",
		})
	}

	result := database.DB.Delete(&models.Registration{}, "id = ?", id)
	if result.Error != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "删除失败",
		})
	}

	database.DB.Where("registration_id = ?", id).Delete(&models.AuditLog{})
	database.DB.Where("registration_id = ?", id).Delete(&models.CorrectionRecord{})

	return c.JSON(fiber.Map{
		"message": "删除成功",
	})
}

func GetRegistrationsByLine(c *fiber.Ctx) error {
	line := c.Params("line")
	urgency := c.Query("urgency")

	db := database.DB.Model(&models.Registration{}).Where("current_line = ?", line)

	if urgency != "" {
		now := time.Now()
		switch urgency {
		case "overdue":
			db = db.Where("due_date < ? AND status != ?", now, models.StatusClosed)
		case "approaching":
			threeDaysLater := now.AddDate(0, 0, 3)
			db = db.Where("due_date >= ? AND due_date < ? AND status != ?", now, threeDaysLater, models.StatusClosed)
		}
	}

	var registrations []models.Registration
	db.Order("created_at desc").Find(&registrations)

	result := make([]map[string]interface{}, len(registrations))
	for i, reg := range registrations {
		result[i] = map[string]interface{}{
			"id":                   reg.ID,
			"registration_no":      reg.RegistrationNo,
			"event_name":           reg.EventName,
			"team_name":            reg.TeamName,
			"status":               reg.Status,
			"current_line":         reg.CurrentLine,
			"has_correction":       reg.HasCorrection,
			"correction_reason":    reg.CorrectionReason,
			"urgency_group":        reg.GetUrgencyGroup(),
			"due_date":             reg.DueDate,
			"created_at":           reg.CreatedAt,
			"current_handler_name": reg.CurrentHandlerName,
		}
	}

	return c.JSON(fiber.Map{
		"data":  result,
		"total": len(result),
	})
}
