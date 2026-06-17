package handlers

import (
	"encoding/json"
	"fmt"
	"sports-registration/database"
	"sports-registration/middleware"
	"sports-registration/models"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

var statusLabels = map[string]string{
	"pending_dispatch": "待派发",
	"processing":       "处理中",
	"closed":           "已关闭",
}

var lineLabels = map[string]string{
	"registration": "赛事报名单登记",
	"verification": "过程核验",
	"archiving":    "复核归档",
}

type CreateRegistrationRequest struct {
	EventName       string            `json:"event_name"`
	TeamName        string            `json:"team_name"`
	ContactPerson   string            `json:"contact_person"`
	ContactPhone    string            `json:"contact_phone"`
	Venue           string            `json:"venue"`
	EventDate       string            `json:"event_date"`
	DueDate         string            `json:"due_date"`
	Remark          string            `json:"remark"`
	EvidenceFiles   []EvidenceFileDTO `json:"evidence_files"`
	ExceptionReason string            `json:"exception_reason"`
	HasException    bool              `json:"has_exception"`
}

type EvidenceFileDTO struct {
	FileName      string `json:"file_name"`
	FileURL       string `json:"file_url"`
	FileSize      int64  `json:"file_size"`
	FileType      string `json:"file_type"`
	EvidenceType  string `json:"evidence_type"`
	Description   string `json:"description"`
	IsException   bool   `json:"is_exception"`
	ExceptionNote string `json:"exception_note"`
}

type UpdateStatusRequest struct {
	Action           string            `json:"action"`
	Remark           string            `json:"remark"`
	CorrectionReason string            `json:"correction_reason"`
	EvidenceFiles    []EvidenceFileDTO `json:"evidence_files"`
	ExceptionReason  string            `json:"exception_reason"`
	HasException     bool              `json:"has_exception"`
}

type BatchRequest struct {
	IDs             []string          `json:"ids"`
	Action          string            `json:"action"`
	Remark          string            `json:"remark"`
	EvidenceFiles   []EvidenceFileDTO `json:"evidence_files"`
	ExceptionReason string            `json:"exception_reason"`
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

func generateBatchNo() string {
	now := time.Now()
	return fmt.Sprintf("PC%s%06d", now.Format("20060102"), time.Now().UnixNano()%1000000)
}

func evidenceFilesToJSON(files []EvidenceFileDTO) string {
	if len(files) == 0 {
		return ""
	}
	b, _ := json.Marshal(files)
	return string(b)
}

func addAuditLog(regID uuid.UUID, action string, fromStatus models.RegistrationStatus,
	toStatus models.RegistrationStatus, fromLine models.BusinessLine, toLine models.BusinessLine,
	operatorID string, operatorName string, operatorRole models.UserRole, remark string,
	evidenceFiles string, exceptionReason string, batchOpID uuid.UUID) {

	log := models.AuditLog{
		ID:               uuid.New(),
		RegistrationID:   regID,
		Action:           action,
		FromStatus:       fromStatus,
		ToStatus:         toStatus,
		FromLine:         fromLine,
		ToLine:           toLine,
		OperatorID:       uuid.MustParse(operatorID),
		OperatorName:     operatorName,
		OperatorRole:     operatorRole,
		Remark:           remark,
		EvidenceFiles:    evidenceFiles,
		ExceptionReason:  exceptionReason,
		BatchOperationID: batchOpID,
		CreatedAt:        time.Now(),
	}
	database.DB.Create(&log)
}

func createEvidenceFiles(regID uuid.UUID, files []EvidenceFileDTO, uploaderID, uploaderName string) {
	for _, f := range files {
		evType := models.EvidenceType(f.EvidenceType)
		if evType == "" {
			evType = models.EvidenceOther
		}
		ev := models.EvidenceFile{
			ID:             uuid.New(),
			RegistrationID: regID,
			FileName:       f.FileName,
			FileURL:        f.FileURL,
			FileSize:       f.FileSize,
			FileType:       f.FileType,
			EvidenceType:   evType,
			Description:    f.Description,
			UploaderID:     uuid.MustParse(uploaderID),
			UploaderName:   uploaderName,
			IsException:    f.IsException,
			ExceptionNote:  f.ExceptionNote,
			CreatedAt:      time.Now(),
		}
		database.DB.Create(&ev)
	}
}

func CreateRegistration(c *fiber.Ctx) error {
	userID, _, _, userName := middleware.GetCurrentUser(c)

	var req CreateRegistrationRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "请求参数错误",
		})
	}

	evJSON := evidenceFilesToJSON(req.EvidenceFiles)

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
		EvidenceFiles:     evJSON,
		EvidenceCount:     len(req.EvidenceFiles),
		ExceptionReason:   req.ExceptionReason,
		HasException:      req.HasException || req.ExceptionReason != "",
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

	if len(req.EvidenceFiles) > 0 {
		createEvidenceFiles(reg.ID, req.EvidenceFiles, userID, userName)
	}

	addAuditLog(reg.ID, "创建报名单", "", models.StatusPendingDispatch, "", models.LineRegistration,
		userID, userName, models.RoleRegistrationClerk, req.Remark, evJSON, req.ExceptionReason, uuid.Nil)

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

	// 收集所有 batch_operation_id
	batchOpIDSet := make(map[uuid.UUID]bool)
	batchResultMap := make(map[uuid.UUID][]models.BatchResult)
	regIDToBatchResult := make(map[uuid.UUID]models.BatchResult)
	regIDs := make([]uuid.UUID, len(registrations))
	for i, reg := range registrations {
		regIDs[i] = reg.ID
		if reg.BatchOperationID != uuid.Nil {
			batchOpIDSet[reg.BatchOperationID] = true
		}
	}

	// 查询所有关联的 BatchResult
	if len(regIDs) > 0 {
		var allBatchResults []models.BatchResult
		database.DB.Where("registration_id IN ?", regIDs).Find(&allBatchResults)
		for _, br := range allBatchResults {
			regIDToBatchResult[br.RegistrationID] = br
			batchOpIDSet[br.BatchOperationID] = true
			batchResultMap[br.BatchOperationID] = append(batchResultMap[br.BatchOperationID], br)
		}
	}

	// 查询 BatchOperation
	batchOpMap := make(map[uuid.UUID]models.BatchOperation)
	if len(batchOpIDSet) > 0 {
		batchOpIDs := make([]uuid.UUID, 0, len(batchOpIDSet))
		for id := range batchOpIDSet {
			batchOpIDs = append(batchOpIDs, id)
		}
		var batchOps []models.BatchOperation
		database.DB.Where("id IN ?", batchOpIDs).Find(&batchOps)
		for _, op := range batchOps {
			batchOpMap[op.ID] = op
		}
	}

	type RegistrationWithBatch struct {
		models.Registration
		UrgencyGroup models.UrgencyGroup `json:"urgency_group"`
		BatchInfo    *fiber.Map          `json:"batch_info"`
	}

	resultWithBatch := make([]RegistrationWithBatch, len(registrations))
	for i, reg := range registrations {
		var batchInfo *fiber.Map
		br, hasBR := regIDToBatchResult[reg.ID]
		if hasBR {
			if op, ok := batchOpMap[br.BatchOperationID]; ok {
				batchStatus := ""
				switch op.Status {
				case models.BatchSuccess:
					batchStatus = "成功"
				case models.BatchPartial:
					batchStatus = "部分成功"
				case models.BatchFailed:
					batchStatus = "失败"
				default:
					batchStatus = string(op.Status)
				}
				batchInfo = &fiber.Map{
					"batch_no":           op.BatchNo,
					"action":             op.Action,
					"batch_status":       op.Status,
					"batch_status_label": batchStatus,
					"success_count":      op.SuccessCount,
					"fail_count":         op.FailCount,
					"total_count":        op.TotalCount,
					"item_success":       br.Success,
					"error_message":      br.ErrorMessage,
					"exception_reason":   op.ExceptionReason,
					"remark":             op.Remark,
					"operator_name":      op.OperatorName,
					"created_at":         br.CreatedAt,
				}
			}
		}
		resultWithBatch[i] = RegistrationWithBatch{
			Registration: reg,
			UrgencyGroup: reg.GetUrgencyGroup(),
			BatchInfo:    batchInfo,
		}
	}

	return c.JSON(fiber.Map{
		"data":  resultWithBatch,
		"total": len(resultWithBatch),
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

	var evidenceFiles []models.EvidenceFile
	database.DB.Where("registration_id = ?", id).Order("created_at desc").Find(&evidenceFiles)

	var batchResults []models.BatchResult
	database.DB.Where("registration_id = ?", id).Order("created_at desc").Find(&batchResults)

	var batchOps []models.BatchOperation
	if len(batchResults) > 0 {
		batchOpIDs := make([]uuid.UUID, len(batchResults))
		for i, br := range batchResults {
			batchOpIDs[i] = br.BatchOperationID
		}
		database.DB.Where("id IN ?", batchOpIDs).Find(&batchOps)
	}

	return c.JSON(fiber.Map{
		"registration":   reg,
		"urgency_group":  reg.GetUrgencyGroup(),
		"audit_logs":     processAuditLogs(auditLogs),
		"corrections":    processCorrections(corrections),
		"evidence_files": evidenceFiles,
		"batch_results":  processBatchResults(batchResults, batchOps),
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
	evJSON := evidenceFilesToJSON(req.EvidenceFiles)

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
		if len(req.EvidenceFiles) > 0 {
			createEvidenceFiles(reg.ID, req.EvidenceFiles, userID, userName)
		}

	case "verify_team":
		if userRole != models.RoleAuditSupervisor {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error": "只有审核主管可以审核队伍",
			})
		}
		reg.TeamAuditPassed = true
		reg.HasCorrection = false
		reg.CorrectionReason = ""
		if len(req.EvidenceFiles) > 0 {
			reg.TeamAuditEvidence = evJSON
			reg.EvidenceCount += len(req.EvidenceFiles)
			reg.EvidenceFiles = mergeEvidenceJSON(reg.EvidenceFiles, evJSON)
			createEvidenceFiles(reg.ID, req.EvidenceFiles, userID, userName)
		}

	case "verify_schedule":
		if userRole != models.RoleAuditSupervisor {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error": "只有审核主管可以发布赛程",
			})
		}
		reg.SchedulePublished = true
		if len(req.EvidenceFiles) > 0 {
			reg.ScheduleEvidence = evJSON
			reg.EvidenceCount += len(req.EvidenceFiles)
			reg.EvidenceFiles = mergeEvidenceJSON(reg.EvidenceFiles, evJSON)
			createEvidenceFiles(reg.ID, req.EvidenceFiles, userID, userName)
		}

	case "request_correction":
		if userRole != models.RoleRegistrationClerk {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error": "只有登记员可以发起补正",
			})
		}
		reg.HasCorrection = true
		reg.CorrectionReason = req.CorrectionReason
		reg.TeamAuditPassed = false
		if req.HasException || req.ExceptionReason != "" {
			reg.HasException = true
			reg.ExceptionReason = req.ExceptionReason
		}

		correction := models.CorrectionRecord{
			ID:              uuid.New(),
			RegistrationID:  reg.ID,
			Reason:          req.CorrectionReason,
			InitiatorID:     uuid.MustParse(userID),
			InitiatorName:   userName,
			IsResolved:      false,
			EvidenceFiles:   evJSON,
			ExceptionReason: req.ExceptionReason,
			CreatedAt:       time.Now(),
			UpdatedAt:       time.Now(),
		}
		database.DB.Create(&correction)

		if len(req.EvidenceFiles) > 0 {
			createEvidenceFiles(reg.ID, req.EvidenceFiles, userID, userName)
			reg.EvidenceCount += len(req.EvidenceFiles)
			reg.EvidenceFiles = mergeEvidenceJSON(reg.EvidenceFiles, evJSON)
		}

	case "resolve_correction":
		if userRole != models.RoleAuditSupervisor {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error": "只有审核主管可以处理补正",
			})
		}
		reg.HasCorrection = false
		reg.CorrectionReason = ""
		reg.TeamAuditPassed = true
		if len(req.EvidenceFiles) > 0 {
			createEvidenceFiles(reg.ID, req.EvidenceFiles, userID, userName)
			reg.EvidenceCount += len(req.EvidenceFiles)
			reg.EvidenceFiles = mergeEvidenceJSON(reg.EvidenceFiles, evJSON)
		}

		var correction models.CorrectionRecord
		database.DB.Where("registration_id = ? AND is_resolved = ?", reg.ID, false).First(&correction)
		if correction.ID != uuid.Nil {
			now := time.Now()
			correction.IsResolved = true
			correction.ResolvedAt = &now
			correction.ResolutionNote = req.Remark
			correction.EvidenceFiles = mergeEvidenceJSON(correction.EvidenceFiles, evJSON)
			correction.UpdatedAt = now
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
		if len(req.EvidenceFiles) > 0 {
			createEvidenceFiles(reg.ID, req.EvidenceFiles, userID, userName)
			reg.EvidenceCount += len(req.EvidenceFiles)
			reg.EvidenceFiles = mergeEvidenceJSON(reg.EvidenceFiles, evJSON)
		}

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
		if len(req.EvidenceFiles) > 0 {
			reg.ArchivedEvidence = evJSON
			reg.EvidenceCount += len(req.EvidenceFiles)
			reg.EvidenceFiles = mergeEvidenceJSON(reg.EvidenceFiles, evJSON)
			createEvidenceFiles(reg.ID, req.EvidenceFiles, userID, userName)
		}

	default:
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "不支持的操作",
		})
	}

	if req.HasException || req.ExceptionReason != "" {
		reg.HasException = true
		if req.ExceptionReason != "" {
			reg.ExceptionReason = req.ExceptionReason
		}
	}

	reg.UpdatedAt = time.Now()
	database.DB.Save(&reg)

	addAuditLog(reg.ID, action, oldStatus, reg.Status, oldLine, reg.CurrentLine,
		userID, userName, userRole, req.Remark, evJSON, req.ExceptionReason, uuid.Nil)

	return c.JSON(reg)
}

func mergeEvidenceJSON(existing, newStr string) string {
	var existingFiles, newFiles []map[string]interface{}
	if existing != "" {
		json.Unmarshal([]byte(existing), &existingFiles)
	}
	if newStr != "" {
		json.Unmarshal([]byte(newStr), &newFiles)
	}
	merged := append(existingFiles, newFiles...)
	if len(merged) == 0 {
		return ""
	}
	b, _ := json.Marshal(merged)
	return string(b)
}

func parseEvidenceJSON(evStr string) []map[string]interface{} {
	if evStr == "" {
		return []map[string]interface{}{}
	}
	var files []map[string]interface{}
	if err := json.Unmarshal([]byte(evStr), &files); err != nil {
		return []map[string]interface{}{}
	}
	return files
}

func processCorrections(corrections []models.CorrectionRecord) []fiber.Map {
	result := make([]fiber.Map, len(corrections))
	for i, c := range corrections {
		result[i] = fiber.Map{
			"id":               c.ID,
			"registration_id":  c.RegistrationID,
			"reason":           c.Reason,
			"initiator_id":     c.InitiatorID,
			"initiator_name":   c.InitiatorName,
			"is_resolved":      c.IsResolved,
			"resolved_at":      c.ResolvedAt,
			"resolution_note":  c.ResolutionNote,
			"evidence_files":   parseEvidenceJSON(c.EvidenceFiles),
			"exception_reason": c.ExceptionReason,
			"created_at":       c.CreatedAt,
			"updated_at":       c.UpdatedAt,
		}
	}
	return result
}

func processAuditLogs(logs []models.AuditLog) []fiber.Map {
	result := make([]fiber.Map, len(logs))
	for i, l := range logs {
		result[i] = fiber.Map{
			"id":                 l.ID,
			"registration_id":    l.RegistrationID,
			"action":             l.Action,
			"from_status":        l.FromStatus,
			"to_status":          l.ToStatus,
			"from_line":          l.FromLine,
			"to_line":            l.ToLine,
			"operator_id":        l.OperatorID,
			"operator_name":      l.OperatorName,
			"operator_role":      l.OperatorRole,
			"remark":             l.Remark,
			"evidence_files":     parseEvidenceJSON(l.EvidenceFiles),
			"exception_reason":   l.ExceptionReason,
			"batch_operation_id": l.BatchOperationID,
			"created_at":         l.CreatedAt,
		}
	}
	return result
}

func processBatchResults(results []models.BatchResult, ops []models.BatchOperation) []fiber.Map {
	opMap := make(map[uuid.UUID]models.BatchOperation)
	for _, op := range ops {
		opMap[op.ID] = op
	}

	result := make([]fiber.Map, len(results))
	for i, br := range results {
		op := opMap[br.BatchOperationID]
		result[i] = fiber.Map{
			"id":                 br.ID,
			"batch_operation_id": br.BatchOperationID,
			"batch_operation_no": op.BatchNo,
			"registration_id":    br.RegistrationID,
			"registration_no":    br.RegistrationNo,
			"action":             op.Action,
			"status":             op.Status,
			"success":            br.Success,
			"remark":             op.Remark,
			"error_message":      br.ErrorMessage,
			"evidence_files":     parseEvidenceJSON(br.EvidenceFiles),
			"batch_evidence":     parseEvidenceJSON(op.EvidenceFiles),
			"exception_reason":   op.ExceptionReason,
			"operator_name":      op.OperatorName,
			"operator_role":      op.OperatorRole,
			"total_count":        op.TotalCount,
			"success_count":      op.SuccessCount,
			"fail_count":         op.FailCount,
			"created_at":         br.CreatedAt,
			"finished_at":        op.FinishedAt,
		}
	}
	return result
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

		if reg.EvidenceCount > 0 {
			lineStats.WithEvidence++
			totalStats.WithEvidence++
		}

		if reg.HasException {
			lineStats.WithException++
			totalStats.WithException++
		}

		if reg.BatchProcessed {
			lineStats.BatchProcessed++
			totalStats.BatchProcessed++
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

	var req BatchRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "请求参数错误",
		})
	}

	now := time.Now()
	batchOp := models.BatchOperation{
		BatchNo:         generateBatchNo(),
		Action:          req.Action,
		TotalCount:      len(req.IDs),
		SuccessCount:    0,
		FailCount:       0,
		Status:          models.BatchPartial,
		OperatorID:      uuid.MustParse(userID),
		OperatorName:    userName,
		OperatorRole:    userRole,
		Remark:          req.Remark,
		EvidenceFiles:   evidenceFilesToJSON(req.EvidenceFiles),
		ExceptionReason: req.ExceptionReason,
		CreatedAt:       now,
	}
	database.DB.Create(&batchOp)

	successCount := 0
	failCount := 0
	var errors []string

	for _, id := range req.IDs {
		var reg models.Registration
		result := database.DB.First(&reg, "id = ?", id)
		if result.Error != nil {
			failCount++
			errMsg := "报名单不存在"
			errors = append(errors, fmt.Sprintf("%s: %s", id, errMsg))
			batchResult := models.BatchResult{
				ID:               uuid.New(),
				BatchOperationID: batchOp.ID,
				RegistrationID:   uuid.MustParse(id),
				RegistrationNo:   "",
				Success:          false,
				ErrorMessage:     errMsg,
				CreatedAt:        time.Now(),
			}
			database.DB.Create(&batchResult)
			continue
		}

		oldStatus := reg.Status
		oldLine := reg.CurrentLine
		canProceed := true
		failReason := ""
		evRegJSON := ""

		switch req.Action {
		case "dispatch":
			if userRole != models.RoleAuditSupervisor {
				return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
					"error": "只有审核主管可以批量派发",
				})
			}
			if reg.Status == models.StatusClosed {
				failReason = "报名单已关闭，不可派发"
			} else if reg.Status != models.StatusPendingDispatch {
				failReason = fmt.Sprintf("状态不支持派发（当前：%s）", statusLabels[string(reg.Status)])
			} else if reg.HasCorrection {
				failReason = "存在未解决补正，不可派发"
			}

			if failReason != "" {
				failCount++
				errors = append(errors, fmt.Sprintf("%s: %s", reg.RegistrationNo, failReason))
				canProceed = false
			} else {
				reg.Status = models.StatusProcessing
				reg.CurrentLine = models.LineVerification
				reg.CurrentHandlerID = uuid.MustParse(userID)
				reg.CurrentHandlerName = userName
				if len(req.EvidenceFiles) > 0 {
					evRegJSON = evidenceFilesToJSON(req.EvidenceFiles)
					createEvidenceFiles(reg.ID, req.EvidenceFiles, userID, userName)
					reg.EvidenceFiles = mergeEvidenceJSON(reg.EvidenceFiles, evRegJSON)
					reg.EvidenceCount += len(req.EvidenceFiles)
				}
			}

		case "archive":
			if userRole != models.RoleVenueReviewer {
				return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
					"error": "只有复核负责人可以批量归档",
				})
			}
			if reg.Status == models.StatusClosed {
				failReason = "报名单已关闭，不可重复归档"
			} else if reg.CurrentLine != models.LineArchiving {
				failReason = fmt.Sprintf("不在归档线（当前：%s）", lineLabels[string(reg.CurrentLine)])
			} else if reg.HasCorrection {
				failReason = "存在未解决补正，不可归档"
			} else if !reg.TeamAuditPassed {
				failReason = "队伍审核未通过，不可归档"
			} else if !reg.SchedulePublished {
				failReason = "赛程未发布，不可归档"
			}

			if failReason != "" {
				failCount++
				errors = append(errors, fmt.Sprintf("%s: %s", reg.RegistrationNo, failReason))
				canProceed = false
			} else {
				closeTime := time.Now()
				reg.Status = models.StatusClosed
				reg.ClosedAt = &closeTime
				reg.CurrentHandlerID = uuid.MustParse(userID)
				reg.CurrentHandlerName = userName
				if len(req.EvidenceFiles) > 0 {
					evRegJSON = evidenceFilesToJSON(req.EvidenceFiles)
					reg.ArchivedEvidence = evRegJSON
					createEvidenceFiles(reg.ID, req.EvidenceFiles, userID, userName)
					reg.EvidenceFiles = mergeEvidenceJSON(reg.EvidenceFiles, evRegJSON)
					reg.EvidenceCount += len(req.EvidenceFiles)
				}
			}

		default:
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error": "不支持的批量操作",
			})
		}

		if canProceed {
			reg.UpdatedAt = time.Now()
			reg.BatchProcessed = true
			reg.BatchOperationID = batchOp.ID
			database.DB.Save(&reg)

			addAuditLog(reg.ID, req.Action+"(批量)", oldStatus, reg.Status, oldLine, reg.CurrentLine,
				userID, userName, userRole, req.Remark, evRegJSON, req.ExceptionReason, batchOp.ID)

			batchResult := models.BatchResult{
				ID:               uuid.New(),
				BatchOperationID: batchOp.ID,
				RegistrationID:   reg.ID,
				RegistrationNo:   reg.RegistrationNo,
				Success:          true,
				EvidenceFiles:    evRegJSON,
				CreatedAt:        time.Now(),
			}
			database.DB.Create(&batchResult)
			successCount++
		} else {
			batchResult := models.BatchResult{
				ID:               uuid.New(),
				BatchOperationID: batchOp.ID,
				RegistrationID:   reg.ID,
				RegistrationNo:   reg.RegistrationNo,
				Success:          false,
				ErrorMessage:     failReason,
				CreatedAt:        time.Now(),
			}
			database.DB.Create(&batchResult)
		}
	}

	batchOp.SuccessCount = successCount
	batchOp.FailCount = failCount
	if failCount == 0 && successCount > 0 {
		batchOp.Status = models.BatchSuccess
	} else if successCount == 0 {
		batchOp.Status = models.BatchFailed
	} else {
		batchOp.Status = models.BatchPartial
	}
	finishedAt := time.Now()
	batchOp.FinishedAt = &finishedAt
	database.DB.Save(&batchOp)

	return c.JSON(fiber.Map{
		"success_count":   successCount,
		"fail_count":      failCount,
		"errors":          errors,
		"batch_operation": batchOp,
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
	database.DB.Where("registration_id = ?", id).Delete(&models.EvidenceFile{})
	database.DB.Where("registration_id = ?", id).Delete(&models.BatchResult{})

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
			"evidence_count":       reg.EvidenceCount,
			"has_exception":        reg.HasException,
			"exception_reason":     reg.ExceptionReason,
			"batch_processed":      reg.BatchProcessed,
		}
	}

	return c.JSON(fiber.Map{
		"data":  result,
		"total": len(result),
	})
}

func GetEvidenceFiles(c *fiber.Ctx) error {
	regID := c.Params("id")
	evType := c.Query("type")

	db := database.DB.Model(&models.EvidenceFile{})
	if regID != "" {
		db = db.Where("registration_id = ?", regID)
	}
	if evType != "" {
		db = db.Where("evidence_type = ?", evType)
	}

	var files []models.EvidenceFile
	db.Order("created_at desc").Find(&files)

	return c.JSON(files)
}

func GetBatchOperations(c *fiber.Ctx) error {
	action := c.Query("action")

	db := database.DB.Model(&models.BatchOperation{})
	if action != "" {
		db = db.Where("action = ?", action)
	}

	var ops []models.BatchOperation
	db.Order("created_at desc").Limit(50).Find(&ops)

	return c.JSON(ops)
}

func GetBatchResults(c *fiber.Ctx) error {
	batchID := c.Params("id")
	regID := c.Query("registration_id")

	db := database.DB.Model(&models.BatchResult{})
	if batchID != "" {
		db = db.Where("batch_operation_id = ?", batchID)
	}
	if regID != "" {
		db = db.Where("registration_id = ?", regID)
	}

	var results []models.BatchResult
	db.Order("created_at desc").Find(&results)

	return c.JSON(results)
}
