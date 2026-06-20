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
	Status         string `json:"status" validate:"required"`
	Handler        string `json:"handler"`
	HandlerName    string `json:"handler_name"`
	Remark         string `json:"remark"`
	FollowUpResult string `json:"follow_up_result"`
	RejectReason   string `json:"reject_reason"`
	EvidenceReason string `json:"evidence_reason"`
	OverdueReason  string `json:"overdue_reason"`
	Operator       string `json:"operator" validate:"required"`
	OperatorName   string `json:"operator_name" validate:"required"`
	OperatorRole   string `json:"operator_role" validate:"required"`
	Version        int    `json:"version" validate:"required,min=1"`
}

type BatchUpdateRequest struct {
	Ids          []string               `json:"ids" validate:"required,min=1"`
	Status       string                 `json:"status" validate:"required"`
	Handler      string                 `json:"handler"`
	HandlerName  string                 `json:"handler_name"`
	Remark       string                 `json:"remark"`
	OverdueReason string                `json:"overdue_reason"`
	Operator     string                 `json:"operator" validate:"required"`
	OperatorName string                 `json:"operator_name" validate:"required"`
	OperatorRole string                 `json:"operator_role" validate:"required"`
	Versions     map[string]int         `json:"versions"`
}

var validTransitions = map[string][]string{
	database.StatusPending:         {database.StatusAccepted, database.StatusReturned, database.StatusEvidenceMissing, database.StatusOverdue},
	database.StatusAccepted:        {database.StatusReviewing, database.StatusReturned, database.StatusEvidenceMissing, database.StatusOverdue},
	database.StatusReviewing:       {database.StatusCompleted, database.StatusReturned, database.StatusAccepted},
	database.StatusEvidenceMissing: {database.StatusAccepted, database.StatusPending},
	database.StatusOverdue:         {database.StatusAccepted, database.StatusReviewing, database.StatusCompleted},
	database.StatusReturned:        {database.StatusAccepted, database.StatusPending},
}

var roleActionPermissions = map[string][]string{
	database.RoleGuide:    {"return_to_pending", "resubmit", "mark_pending"},
	database.RoleDoctor:   {"accept", "mark_evidence_missing", "mark_overdue", "return_from_accepted", "submit_for_review"},
	database.RoleDirector: {"complete", "review_accept", "return_from_reviewing"},
}

func canTransition(fromStatus, toStatus string) bool {
	valid, exists := validTransitions[fromStatus]
	if !exists {
		return false
	}
	for _, s := range valid {
		if s == toStatus {
			return true
		}
	}
	return false
}

func getNextHandlerAndName(toStatus string, operatorRole string, operatorId string, operatorName string) (string, string) {
	switch toStatus {
	case database.StatusCompleted:
		return "", ""
	case database.StatusEvidenceMissing, database.StatusReturned:
		return "user-guide-001", "李导诊"
	case database.StatusReviewing:
		return "user-director-001", "张主任"
	case database.StatusPending, database.StatusAccepted, database.StatusOverdue:
		if operatorRole == database.RoleGuide {
			return "user-doctor-001", "王医生"
		}
		return operatorId, operatorName
	default:
		return operatorId, operatorName
	}
}

func validateActionPermission(role string, fromStatus string, toStatus string) bool {
	action := ""
	switch {
	case toStatus == database.StatusAccepted && (fromStatus == database.StatusPending || fromStatus == database.StatusEvidenceMissing || fromStatus == database.StatusReturned || fromStatus == database.StatusOverdue):
		action = "accept"
	case toStatus == database.StatusReviewing && fromStatus == database.StatusAccepted:
		action = "submit_for_review"
	case toStatus == database.StatusReviewing && fromStatus == database.StatusOverdue:
		action = "submit_for_review"
	case toStatus == database.StatusCompleted && fromStatus == database.StatusReviewing:
		action = "complete"
	case toStatus == database.StatusCompleted && fromStatus == database.StatusOverdue:
		action = "complete"
	case toStatus == database.StatusAccepted && fromStatus == database.StatusReviewing:
		action = "review_accept"
	case toStatus == database.StatusReturned && fromStatus == database.StatusAccepted:
		action = "return_from_accepted"
	case toStatus == database.StatusReturned && fromStatus == database.StatusReviewing:
		action = "return_from_reviewing"
	case toStatus == database.StatusEvidenceMissing:
		action = "mark_evidence_missing"
	case toStatus == database.StatusOverdue:
		action = "mark_overdue"
	case fromStatus == database.StatusReturned && toStatus == database.StatusPending:
		action = "return_to_pending"
	case fromStatus == database.StatusEvidenceMissing && toStatus == database.StatusPending:
		action = "resubmit"
	}

	if action == "" {
		return true
	}

	permissions, exists := roleActionPermissions[role]
	if !exists {
		return false
	}
	for _, p := range permissions {
		if p == action {
			return true
		}
	}
	return false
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

	if req.Version < 1 {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"error": "版本号必须大于0",
		})
	}
	if req.Operator == "" || req.OperatorName == "" || req.OperatorRole == "" {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"error": "操作人信息不完整",
		})
	}

	err := database.DB.Transaction(func(tx *gorm.DB) error {
		var record database.FollowUpRecord
		if err := tx.Where("id = ?", id).First(&record).Error; err != nil {
			return fiber.NewError(http.StatusNotFound, "记录不存在")
		}

		if record.Version != req.Version {
			return fiber.NewError(http.StatusConflict, "并发冲突：记录已被其他用户修改，请刷新后重试")
		}

		if !canTransition(record.Status, req.Status) {
			return fiber.NewError(http.StatusBadRequest, "状态流转不合法：不允许从 "+record.Status+" 变更为 "+req.Status)
		}

		if !validateActionPermission(req.OperatorRole, record.Status, req.Status) {
			return fiber.NewError(http.StatusForbidden, "当前角色无权限执行此操作")
		}

		if req.Status == database.StatusOverdue && req.OverdueReason == "" {
			return fiber.NewError(http.StatusBadRequest, "标记逾期必须填写逾期原因")
		}

		if req.Status == database.StatusReturned && req.RejectReason == "" {
			return fiber.NewError(http.StatusBadRequest, "退回操作必须填写退回原因")
		}
		if req.Status == database.StatusEvidenceMissing && req.EvidenceReason == "" {
			return fiber.NewError(http.StatusBadRequest, "标记缺证据必须填写原因")
		}

		oldStatus := record.Status
		record.Status = req.Status

		handler, handlerName := getNextHandlerAndName(req.Status, req.OperatorRole, req.Operator, req.OperatorName)
		if req.Handler != "" {
			record.CurrentHandler = req.Handler
			record.CurrentHandlerName = req.HandlerName
		} else {
			record.CurrentHandler = handler
			record.CurrentHandlerName = handlerName
		}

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
			if req.OverdueReason != "" {
				record.OverdueReason = req.OverdueReason
			}
		} else if req.Status != database.StatusOverdue {
			record.IsOverdue = false
		}

		if err := tx.Save(&record).Error; err != nil {
			return err
		}

		auditRemark := req.Remark
		if auditRemark == "" {
			auditRemark = "状态变更：" + oldStatus + " → " + req.Status
		}
		auditLog := database.AuditLog{
			ID:           uuid.New().String(),
			FollowUpID:  record.ID,
			Action:       "status_update",
			OldStatus:    oldStatus,
			NewStatus:    req.Status,
			Operator:     req.Operator,
			OperatorName: req.OperatorName,
			Remark:       auditRemark,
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

	if len(req.Ids) == 0 {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"error": "请选择要操作的记录",
		})
	}
	if req.Operator == "" || req.OperatorName == "" || req.OperatorRole == "" {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"error": "操作人信息不完整",
		})
	}

	successCount := 0
	failResults := make([]map[string]string, 0)

	err := database.DB.Transaction(func(tx *gorm.DB) error {
		now := time.Now()

		for _, id := range req.Ids {
			var record database.FollowUpRecord
			if err := tx.Where("id = ?", id).First(&record).Error; err != nil {
				failResults = append(failResults, map[string]string{
					"id":    id,
					"error": "记录不存在",
				})
				continue
			}

			if req.Versions != nil {
				if expectedVersion, exists := req.Versions[id]; exists {
					if record.Version != expectedVersion {
						failResults = append(failResults, map[string]string{
							"id":    id,
							"error": "并发冲突，请刷新后重试",
						})
						continue
					}
				}
			}

			if !canTransition(record.Status, req.Status) {
				failResults = append(failResults, map[string]string{
					"id":    id,
					"error": "状态流转不合法",
				})
				continue
			}

			if !validateActionPermission(req.OperatorRole, record.Status, req.Status) {
				failResults = append(failResults, map[string]string{
					"id":    id,
					"error": "无权限执行此操作",
				})
				continue
			}

			oldStatus := record.Status
			record.Status = req.Status

			handler, handlerName := getNextHandlerAndName(req.Status, req.OperatorRole, req.Operator, req.OperatorName)
			if req.Handler != "" {
				record.CurrentHandler = req.Handler
				record.CurrentHandlerName = req.HandlerName
			} else {
				record.CurrentHandler = handler
				record.CurrentHandlerName = handlerName
			}

			record.Version = record.Version + 1
			record.UpdatedAt = now

			if req.Status == database.StatusOverdue {
				record.IsOverdue = true
				if req.OverdueReason != "" {
					record.OverdueReason = req.OverdueReason
				}
			} else if req.Status != database.StatusOverdue {
				record.IsOverdue = false
			}
			if req.Status == database.StatusEvidenceMissing {
				record.EvidenceMissing = true
			} else if req.Status != database.StatusEvidenceMissing {
				record.EvidenceMissing = false
			}

			if err := tx.Save(&record).Error; err != nil {
				failResults = append(failResults, map[string]string{
					"id":    id,
					"error": err.Error(),
				})
				continue
			}

			auditRemark := req.Remark
			if auditRemark == "" {
				auditRemark = "批量状态变更：" + oldStatus + " → " + req.Status
			}
			auditLog := database.AuditLog{
				ID:           uuid.New().String(),
				FollowUpID:  record.ID,
				Action:       "batch_update",
				OldStatus:    oldStatus,
				NewStatus:    req.Status,
				Operator:     req.Operator,
				OperatorName: req.OperatorName,
				Remark:       auditRemark,
				CreatedAt:    now,
			}
			if err := tx.Create(&auditLog).Error; err != nil {
				return err
			}

			successCount++
		}

		return nil
	})

	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{
			"error": err.Error(),
		})
	}

	return c.JSON(fiber.Map{
		"message":     "批量操作完成",
		"success":     successCount,
		"total":       len(req.Ids),
		"fail_results": failResults,
	})
}

func GetStatistics(c *fiber.Ctx) error {
	var total int64
	var pending int64
	var accepted int64
	var reviewing int64
	var completed int64
	var overdue int64
	var evidenceMissing int64
	var returned int64

	database.DB.Model(&database.FollowUpRecord{}).Count(&total)
	database.DB.Model(&database.FollowUpRecord{}).Where("status = ?", database.StatusPending).Count(&pending)
	database.DB.Model(&database.FollowUpRecord{}).Where("status = ?", database.StatusAccepted).Count(&accepted)
	database.DB.Model(&database.FollowUpRecord{}).Where("status = ?", database.StatusReviewing).Count(&reviewing)
	database.DB.Model(&database.FollowUpRecord{}).Where("status = ?", database.StatusCompleted).Count(&completed)
	database.DB.Model(&database.FollowUpRecord{}).Where("status = ?", database.StatusOverdue).Count(&overdue)
	database.DB.Model(&database.FollowUpRecord{}).Where("status = ?", database.StatusEvidenceMissing).Count(&evidenceMissing)
	database.DB.Model(&database.FollowUpRecord{}).Where("status = ?", database.StatusReturned).Count(&returned)

	return c.JSON(fiber.Map{
		"total":            total,
		"pending":          pending,
		"accepted":         accepted,
		"reviewing":        reviewing,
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
		database.StatusAccepted,
		database.StatusReviewing,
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

type SummaryItem struct {
	ID            string `json:"id"`
	FollowUpID    string `json:"follow_up_id"`
	PatientName   string `json:"patient_name"`
	Type          string `json:"type"`
	Title         string `json:"title"`
	Status        string `json:"status"`
	CreatedAt     string `json:"created_at"`
	Description   string `json:"description"`
}

func GetDashboardSummary(c *fiber.Ctx) error {
	var appointments []database.Appointment
	database.DB.Order("created_at DESC").Limit(5).Find(&appointments)

	var triages []database.Triage
	database.DB.Order("created_at DESC").Limit(5).Find(&triages)

	var evidences []database.FollowUpEvidence
	database.DB.Order("created_at DESC").Limit(5).Find(&evidences)

	appointmentItems := make([]SummaryItem, 0, len(appointments))
	for _, a := range appointments {
		appointmentItems = append(appointmentItems, SummaryItem{
			ID:          a.ID,
			FollowUpID:  a.FollowUpID,
			PatientName: a.PatientName,
			Type:        "appointment",
			Title:       a.Department + "预约",
			Status:      a.Status,
			CreatedAt:   a.CreatedAt.Format("2006-01-02 15:04"),
			Description: a.Remark,
		})
	}

	triageItems := make([]SummaryItem, 0, len(triages))
	for _, t := range triages {
		triageItems = append(triageItems, SummaryItem{
			ID:          t.ID,
			FollowUpID:  t.FollowUpID,
			PatientName: t.PatientName,
			Type:        "triage",
			Title:       t.Department + "分诊",
			Status:      "已完成",
			CreatedAt:   t.CreatedAt.Format("2006-01-02 15:04"),
			Description: t.Symptoms,
		})
	}

	evidenceTypeMap := map[string]string{
		"call_recording":    "通话录音",
		"laboratory_report": "化验报告",
		"image_report":      "影像报告",
		"visit_record":      "就诊记录",
	}
	evidenceItems := make([]SummaryItem, 0, len(evidences))
	for _, e := range evidences {
		typeName, exists := evidenceTypeMap[e.EvidenceType]
		if !exists {
			typeName = e.EvidenceType
		}
		evidenceItems = append(evidenceItems, SummaryItem{
			ID:          e.ID,
			FollowUpID:  e.FollowUpID,
			PatientName: "",
			Type:        "evidence",
			Title:       typeName,
			Status:      "已上传",
			CreatedAt:   e.CreatedAt.Format("2006-01-02 15:04"),
			Description: e.Description,
		})
	}

	return c.JSON(fiber.Map{
		"appointments": appointmentItems,
		"triages":      triageItems,
		"evidences":    evidenceItems,
	})
}
