package handlers

import (
	"follow-up-system/internal/database"
	"net/http"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type CreateFollowUpRequest struct {
	PatientName     string    `json:"patient_name"`
	PatientIDCard   string    `json:"patient_id_card"`
	PatientPhone    string    `json:"patient_phone"`
	VisitDate       time.Time `json:"visit_date"`
	Department      string    `json:"department"`
	DoctorName      string    `json:"doctor_name"`
	Diagnosis       string    `json:"diagnosis"`
	Prescription    string    `json:"prescription"`
	FollowUpContent string    `json:"follow_up_content"`
	CreatedBy       string    `json:"created_by"`
	CreatedByName   string    `json:"created_by_name"`
}

type UpdateStatusRequest struct {
	Status         string    `json:"status"`
	Handler        string    `json:"handler"`
	HandlerName    string    `json:"handler_name"`
	Remark         string    `json:"remark"`
	FollowUpResult string    `json:"follow_up_result"`
	RejectReason   string    `json:"reject_reason"`
	EvidenceReason string    `json:"evidence_reason"`
	Operator       string    `json:"operator"`
	OperatorName   string    `json:"operator_name"`
	Version        int       `json:"version"`
}

type BatchUpdateRequest struct {
	Ids          []string `json:"ids"`
	Status       string   `json:"status"`
	Handler      string   `json:"handler"`
	HandlerName  string   `json:"handler_name"`
	Remark       string   `json:"remark"`
	Operator     string   `json:"operator"`
	OperatorName string   `json:"operator_name"`
}

func GetFollowUpRecords(c *fiber.Ctx) error {
	status := c.Query("status")
	handler := c.Query("handler")
	patientName := c.Query("patient_name")
	page, _ := strconv.Atoi(c.Query("page", "1"))
	pageSize, _ := strconv.Atoi(c.Query("page_size", "10"))

	var records []database.FollowUpRecord
	var total int64

	query := database.DB.Model(&database.FollowUpRecord{})

	if status != "" {
		query = query.Where("status = ?", status)
	}
	if handler != "" {
		query = query.Where("current_handler = ?", handler)
	}
	if patientName != "" {
		query = query.Where("patient_name LIKE ?", "%"+patientName+"%")
	}

	query.Count(&total)

	offset := (page - 1) * pageSize
	result := query.Offset(offset).Limit(pageSize).Order("created_at DESC").Find(&records)
	if result.Error != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"error": result.Error.Error(),
		})
	}

	return c.JSON(fiber.Map{
		"data":  records,
		"total": total,
		"page":  page,
		"size":  pageSize,
	})
}

func GetFollowUpDetail(c *fiber.Ctx) error {
	id := c.Params("id")

	var record database.FollowUpRecord
	result := database.DB.Where("id = ?", id).First(&record)
	if result.Error != nil {
		return c.Status(http.StatusNotFound).JSON(fiber.Map{
			"error": "记录不存在",
		})
	}

	var appointment database.Appointment
	database.DB.Where("follow_up_id = ?", id).Order("created_at DESC").First(&appointment)

	var triage database.Triage
	database.DB.Where("follow_up_id = ?", id).Order("created_at DESC").First(&triage)

	var evidences []database.FollowUpEvidence
	database.DB.Where("follow_up_id = ?", id).Order("created_at DESC").Find(&evidences)

	var auditLogs []database.AuditLog
	database.DB.Where("follow_up_id = ?", id).Order("created_at DESC").Find(&auditLogs)

	var appeal database.Appeal
	database.DB.Where("follow_up_id = ?", id).Order("created_at DESC").First(&appeal)

	return c.JSON(fiber.Map{
		"record":      record,
		"appointment": appointment,
		"triage":      triage,
		"evidences":   evidences,
		"audit_logs":  auditLogs,
		"appeal":      appeal,
	})
}

func CreateFollowUpRecord(c *fiber.Ctx) error {
	var req CreateFollowUpRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"error": "请求参数错误",
		})
	}

	record := database.FollowUpRecord{
		ID:                uuid.New().String(),
		PatientName:        req.PatientName,
		PatientIDCard:      req.PatientIDCard,
		PatientPhone:     req.PatientPhone,
		VisitDate:         req.VisitDate,
		Department:       req.Department,
		DoctorName:       req.DoctorName,
		Diagnosis:        req.Diagnosis,
		Prescription:     req.Prescription,
		Status:           database.StatusPending,
		CurrentHandler:   "user-doctor-001",
		CurrentHandlerName: "王医生",
		Version:          1,
		CreatedBy:        req.CreatedBy,
		CreatedByName:    req.CreatedByName,
		ExpectedFollowUpDate: time.Now().AddDate(0, 0, 7),
		FollowUpContent:  req.FollowUpContent,
		EvidenceMissing: false,
	}

	err := database.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&record).Error; err != nil {
			return err
		}

		auditLog := database.AuditLog{
			ID:           uuid.New().String(),
			FollowUpID:  record.ID,
			Action:       "create",
			NewStatus:    record.Status,
			Operator:     req.CreatedBy,
			OperatorName: req.CreatedByName,
			Remark:       "创建随访记录",
			CreatedAt:    time.Now(),
		}
		if err := tx.Create(&auditLog).Error; err != nil {
			return err
		}

		return nil
	})

	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"error": err.Error(),
		})
	}

	return c.JSON(record)
}

func UpdateFollowUpStatus(c *fiber.Ctx) error {
	id := c.Params("id")
	var req UpdateStatusRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"error": "请求参数错误",
		})
	}

	err := database.DB.Transaction(func(tx *gorm.DB) error {
		var record database.FollowUpRecord
		if err := tx.Where("id = ?", id).First(&record).Error; err != nil {
			return err
		}

		if record.Version != req.Version {
			return fiber.NewError(http.StatusConflict, "并发冲突：记录已被其他用户修改，请刷新后重试")
		}

		oldStatus := record.Status
		record.Status = req.Status
		record.CurrentHandler = req.Handler
		record.CurrentHandlerName = req.HandlerName
		record.Version = record.Version + 1
		record.UpdatedAt = time.Now()

		if req.FollowUpResult != "" {
			record.FollowUpResult = req.FollowUpResult
			now := time.Now()
			record.ActualFollowUpDate = &now
		}

		if req.RejectReason != "" {
			record.RejectReason = req.RejectReason
		}

		if req.EvidenceReason != "" {
			record.EvidenceMissing = true
			record.EvidenceReason = req.EvidenceReason
		} else if req.Status != database.StatusEvidenceMissing {
			record.EvidenceMissing = false
		}

		if req.Status == database.StatusOverdue {
			record.IsOverdue = true
		}

		if err := tx.Save(&record).Error; err != nil {
			return err
		}

		auditLog := database.AuditLog{
			ID:           uuid.New().String(),
			FollowUpID:  record.ID,
			Action:       "status_update",
			OldStatus:    oldStatus,
			NewStatus:    req.Status,
			Operator:     req.Operator,
			OperatorName: req.OperatorName,
			Remark:       req.Remark,
			CreatedAt:    time.Now(),
		}
		if err := tx.Create(&auditLog).Error; err != nil {
			return err
		}

		return nil
	})

	if err != nil {
		if e, ok := err.(*fiber.Error); ok {
			return c.Status(e.Code).JSON(fiber.Map{
				"error": e.Message,
			})
		}
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"error": err.Error(),
		})
	}

	var updatedRecord database.FollowUpRecord
	database.DB.Where("id = ?", id).First(&updatedRecord)

	return c.JSON(updatedRecord)
}

func BatchUpdateFollowUpStatus(c *fiber.Ctx) error {
	var req BatchUpdateRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"error": "请求参数错误",
		})
	}

	err := database.DB.Transaction(func(tx *gorm.DB) error {
		now := time.Now()

		for _, id := range req.Ids {
			var record database.FollowUpRecord
			if err := tx.Where("id = ?", id).First(&record).Error; err != nil {
				continue
			}

			oldStatus := record.Status
			record.Status = req.Status
			record.CurrentHandler = req.Handler
			record.CurrentHandlerName = req.HandlerName
			record.Version = record.Version + 1
			record.UpdatedAt = now

			if err := tx.Save(&record).Error; err != nil {
				return err
			}

			auditLog := database.AuditLog{
				ID:           uuid.New().String(),
				FollowUpID:  record.ID,
				Action:       "batch_update",
				OldStatus:    oldStatus,
				NewStatus:    req.Status,
				Operator:     req.Operator,
				OperatorName: req.OperatorName,
				Remark:       req.Remark,
				CreatedAt:    now,
			}
			if err := tx.Create(&auditLog).Error; err != nil {
				return err
			}
		}

		return nil
	})

	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"error": err.Error(),
		})
	}

	return c.JSON(fiber.Map{
		"message": "批量更新成功",
		"count":   len(req.Ids),
	})
}

func GetStatistics(c *fiber.Ctx) error {
	var total int64
	var pending int64
	var accepted int64
	var completed int64
	var overdue int64
	var evidenceMissing int64
	var returned int64

	database.DB.Model(&database.FollowUpRecord{}).Count(&total)
	database.DB.Model(&database.FollowUpRecord{}).Where("status = ?", database.StatusPending).Count(&pending)
	database.DB.Model(&database.FollowUpRecord{}).Where("status = ?", database.StatusAccepted).Count(&accepted)
	database.DB.Model(&database.FollowUpRecord{}).Where("status = ?", database.StatusCompleted).Count(&completed)
	database.DB.Model(&database.FollowUpRecord{}).Where("status = ?", database.StatusOverdue).Count(&overdue)
	database.DB.Model(&database.FollowUpRecord{}).Where("status = ?", database.StatusEvidenceMissing).Count(&evidenceMissing)
	database.DB.Model(&database.FollowUpRecord{}).Where("status = ?", database.StatusReturned).Count(&returned)

	return c.JSON(fiber.Map{
		"total":            total,
		"pending":          pending,
		"accepted":         accepted,
		"completed":        completed,
		"overdue":          overdue,
		"evidence_missing": evidenceMissing,
		"returned":         returned,
	})
}

func GetPendingList(c *fiber.Ctx) error {
	handler := c.Query("handler")

	var records []database.FollowUpRecord
	query := database.DB.Where("status IN ?", []string{
		database.StatusPending,
		database.StatusEvidenceMissing,
		database.StatusOverdue,
		database.StatusReturned,
	})

	if handler != "" {
		query = query.Where("current_handler = ?", handler)
	}

	result := query.Order("created_at DESC").Find(&records)
	if result.Error != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"error": result.Error.Error(),
		})
	}

	return c.JSON(records)
}
