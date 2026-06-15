package handlers

import (
	"fmt"
	"net/http"
	"repair-quote-system/database"
	"repair-quote-system/models"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/labstack/echo/v4"
	"gorm.io/gorm"
)

type CreateQuoteRequest struct {
	CustomerName    string   `json:"customer_name"`
	Phone           string   `json:"phone"`
	DeviceType      string   `json:"device_type"`
	DeviceModel     string   `json:"device_model"`
	FaultDesc       string   `json:"fault_desc"`
	EstimatedAmount float64  `json:"estimated_amount"`
	ImportBatchNo   *string  `json:"import_batch_no"`
	OfflineLedgerNo *string  `json:"offline_ledger_no"`
	DataSource      string   `json:"data_source"`
}

type UpdateQuoteRequest struct {
	CustomerName    string   `json:"customer_name"`
	Phone           string   `json:"phone"`
	DeviceType      string   `json:"device_type"`
	DeviceModel     string   `json:"device_model"`
	FaultDesc       string   `json:"fault_desc"`
	EstimatedAmount float64  `json:"estimated_amount"`
	ActualAmount    *float64 `json:"actual_amount"`
	Version         int      `json:"version"`
}

type UpdateActualAmountRequest struct {
	ActualAmount float64 `json:"actual_amount"`
	Version      int     `json:"version"`
}

type TransitionRequest struct {
	ToStatus         models.QuoteStatus `json:"to_status"`
	Remark           string             `json:"remark"`
	SupplementReason string             `json:"supplement_reason"`
	ReturnOpinion    string             `json:"return_opinion"`
	EvidenceIDs      []uint             `json:"evidence_ids"`
	Version          int                `json:"version"`
}

type BatchItemInput struct {
	QuoteID     string             `json:"quote_id"`
	Version     int                `json:"version"`
	EvidenceIDs []uint             `json:"evidence_ids"`
}

type BatchTransitionRequest struct {
	Items            []BatchItemInput    `json:"items"`
	ToStatus         models.QuoteStatus  `json:"to_status"`
	Remark           string              `json:"remark"`
	SupplementReason string              `json:"supplement_reason"`
	ReturnOpinion    string              `json:"return_opinion"`
}

type BatchTransitionResult struct {
	QuoteID string `json:"quote_id"`
	Success bool   `json:"success"`
	Message string `json:"message"`
}

type UploadAttachmentRequest struct {
	Type     models.AttachmentType `json:"type"`
	FileName string                `json:"file_name"`
	FilePath string                `json:"file_path"`
	FileSize int64                 `json:"file_size"`
}

type ImportQuoteItem struct {
	CustomerName    string  `json:"customer_name"`
	Phone           string  `json:"phone"`
	DeviceType      string  `json:"device_type"`
	DeviceModel     string  `json:"device_model"`
	FaultDesc       string  `json:"fault_desc"`
	EstimatedAmount float64 `json:"estimated_amount"`
	OfflineLedgerNo string  `json:"offline_ledger_no"`
}

type ImportRequest struct {
	FileName string            `json:"file_name"`
	Source   string            `json:"source"`
	Items    []ImportQuoteItem `json:"items"`
}

type ImportItemResult struct {
	Index           int      `json:"index"`
	OfflineLedgerNo string   `json:"offline_ledger_no"`
	Success         bool     `json:"success"`
	Message         string   `json:"message"`
	DiffFields      []string `json:"diff_fields"`
}

func getCurrentUser(c echo.Context) (*models.User, error) {
	userID, err := getCurrentUserID(c)
	if err != nil {
		return nil, err
	}
	var user models.User
	if err := database.DB.First(&user, userID).Error; err != nil {
		return nil, echo.NewHTTPError(http.StatusNotFound, "user not found")
	}
	return &user, nil
}

func applyRoleFilter(db *gorm.DB, user *models.User) *gorm.DB {
	switch user.Role {
	case models.RoleRegistrar:
		db = db.Where("created_by = ? AND status IN ?", user.ID, []models.QuoteStatus{
			models.StatusPendingReview,
			models.StatusReturned,
		})
	case models.RoleAuditor:
		db = db.Where("current_handler = ? AND status IN ?", user.ID, []models.QuoteStatus{
			models.StatusPendingReview,
			models.StatusReturned,
		})
	case models.RoleReviewer:
		db = db.Where("status = ?", models.StatusAudited)
	case models.RoleCS, models.RoleDispatcher:
		db = db.Where("current_handler = ?", user.ID)
	case models.RoleManager:
	default:
		db = db.Where("1 = 0")
	}
	return db
}

func isValidTransition(from, to models.QuoteStatus) bool {
	transitions := map[models.QuoteStatus][]models.QuoteStatus{
		models.StatusPendingReview: {models.StatusReturned, models.StatusAudited},
		models.StatusReturned:      {models.StatusPendingReview},
		models.StatusAudited:       {models.StatusCompleted, models.StatusArchived},
		models.StatusCompleted:     {models.StatusArchived},
	}
	allowed, ok := transitions[from]
	if !ok {
		return false
	}
	for _, s := range allowed {
		if s == to {
			return true
		}
	}
	return false
}

func hasPermissionForTransition(user *models.User, from, to models.QuoteStatus) bool {
	switch user.Role {
	case models.RoleRegistrar:
		return from == models.StatusReturned && to == models.StatusPendingReview
	case models.RoleAuditor:
		return from == models.StatusPendingReview && (to == models.StatusReturned || to == models.StatusAudited)
	case models.RoleReviewer:
		return from == models.StatusAudited && (to == models.StatusCompleted || to == models.StatusArchived)
	case models.RoleManager:
		return true
	default:
		return false
	}
}

func checkEvidence(db *gorm.DB, quoteID uuid.UUID, evidenceIDs []uint) (bool, string) {
	if len(evidenceIDs) == 0 {
		return false, "evidence_ids is required"
	}
	var attachments []models.QuoteAttachment
	if err := db.Where("id IN ? AND quote_id = ?", evidenceIDs, quoteID).Find(&attachments).Error; err != nil {
		return false, "failed to query attachments"
	}

	typeSet := make(map[models.AttachmentType]bool)
	for _, a := range attachments {
		typeSet[a.Type] = true
	}

	required := []models.AttachmentType{
		models.AttachmentQuoteConfirm,
		models.AttachmentPayment,
		models.AttachmentInvoice,
	}
	var missing []string
	for _, r := range required {
		if !typeSet[r] {
			missing = append(missing, string(r))
		}
	}
	if len(missing) > 0 {
		return false, fmt.Sprintf("missing evidence types: %s", strings.Join(missing, ", "))
	}
	return true, ""
}

func generateQuoteNo() string {
	return fmt.Sprintf("Q%s%s", time.Now().Format("20060102"), strings.ToUpper(uuid.New().String()[:8]))
}

func getFirstUserByRole(db *gorm.DB, role models.UserRole) *uint {
	var user models.User
	if err := db.Where("role = ?", role).First(&user).Error; err != nil {
		return nil
	}
	return &user.ID
}

func resolveCurrentHandler(tx *gorm.DB, from, to models.QuoteStatus, quote *models.RepairQuote) *uint {
	switch to {
	case models.StatusPendingReview:
		return getFirstUserByRole(tx, models.RoleAuditor)
	case models.StatusReturned:
		handlerID := quote.CreatedBy
		return &handlerID
	case models.StatusAudited:
		return getFirstUserByRole(tx, models.RoleReviewer)
	case models.StatusCompleted:
		return quote.CurrentHandler
	case models.StatusArchived:
		return nil
	}
	return quote.CurrentHandler
}

func processTransition(tx *gorm.DB, quote *models.RepairQuote, req *TransitionRequest, user *models.User) error {
	if quote.Version != req.Version {
		return fmt.Errorf("version mismatch")
	}

	if quote.CurrentHandler == nil {
		canPickUp := false
		if user.Role == models.RoleAuditor && quote.Status == models.StatusPendingReview {
			canPickUp = true
		} else if user.Role == models.RoleReviewer && quote.Status == models.StatusAudited {
			canPickUp = true
		} else if user.Role == models.RoleRegistrar && quote.Status == models.StatusReturned && quote.CreatedBy == user.ID {
			canPickUp = true
		}
		if !canPickUp && user.Role != models.RoleManager {
			return fmt.Errorf("no handler assigned: you cannot pick up this task")
		}
	} else if *quote.CurrentHandler != user.ID && user.Role != models.RoleManager {
		return fmt.Errorf("current_handler mismatch: you are not the current handler")
	}

	if quote.Status == req.ToStatus {
		return fmt.Errorf("duplicate submission: status unchanged")
	}

	if !hasPermissionForTransition(user, quote.Status, req.ToStatus) {
		return fmt.Errorf("permission denied for this transition")
	}

	if !isValidTransition(quote.Status, req.ToStatus) {
		return fmt.Errorf("invalid status transition from %s to %s", quote.Status, req.ToStatus)
	}

	needsEvidence := req.ToStatus == models.StatusAudited ||
		req.ToStatus == models.StatusCompleted ||
		req.ToStatus == models.StatusArchived

	var evidenceCheckResult string
	if needsEvidence {
		ok, msg := checkEvidence(tx, quote.ID, req.EvidenceIDs)
		if !ok {
			evidenceCheckResult = "missing: " + msg
			return fmt.Errorf("%s", msg)
		}
		evidenceCheckResult = "all evidence verified"
		quote.EvidenceChecked = true
	}

	if req.ToStatus == models.StatusAudited {
		if quote.ActualAmount == nil {
			return fmt.Errorf("actual_amount is required")
		}
		if quote.EstimatedAmount != *quote.ActualAmount {
			return fmt.Errorf("estimated_amount and actual_amount must be the same to proceed")
		}
	}

	if req.ToStatus == models.StatusReturned && req.ReturnOpinion == "" {
		return fmt.Errorf("return_opinion is required when returning")
	}

	if quote.Status == models.StatusReturned && req.ToStatus == models.StatusPendingReview && req.SupplementReason == "" {
		return fmt.Errorf("supplement_reason is required when resubmitting")
	}

	var previousHandlerResult string
	if quote.Handler != nil {
		previousHandlerResult = fmt.Sprintf("处理人: %s, 结果: %s", quote.Handler.Name, req.Remark)
	}

	fromStatus := quote.Status
	quote.Status = req.ToStatus
	quote.Version++
	if req.ToStatus == models.StatusReturned {
		quote.NeedSupplement = true
	} else if fromStatus == models.StatusReturned && req.ToStatus == models.StatusPendingReview {
		quote.NeedSupplement = false
	}
	quote.CurrentHandler = resolveCurrentHandler(tx, fromStatus, req.ToStatus, quote)

	record := models.ProcessingRecord{
		QuoteID:               quote.ID,
		OperatorID:            user.ID,
		OperatorName:          user.Name,
		OperatorRole:          user.Role,
		FromStatus:            fromStatus,
		ToStatus:              req.ToStatus,
		Action:                "transition",
		Remark:                req.Remark,
		SupplementReason:      req.SupplementReason,
		ReturnOpinion:         req.ReturnOpinion,
		PreviousHandlerResult: previousHandlerResult,
		EvidenceCheckResult:   evidenceCheckResult,
	}
	if err := tx.Create(&record).Error; err != nil {
		return err
	}

	if err := tx.Save(quote).Error; err != nil {
		return err
	}

	return nil
}

func ListQuotes(c echo.Context) error {
	user, err := getCurrentUser(c)
	if err != nil {
		return errorResponse(c, http.StatusUnauthorized, "unauthorized")
	}

	status := c.QueryParam("status")
	keyword := c.QueryParam("keyword")
	page, _ := strconv.Atoi(c.DefaultQueryParam("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQueryParam("page_size", "20"))

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	db := database.DB.Model(&models.RepairQuote{})
	db = applyRoleFilter(db, user)

	if status != "" {
		db = db.Where("status = ?", status)
	}
	if keyword != "" {
		db = db.Where("quote_no LIKE ? OR customer_name LIKE ? OR phone LIKE ?",
			"%"+keyword+"%", "%"+keyword+"%", "%"+keyword+"%")
	}

	var total int64
	if err := db.Count(&total).Error; err != nil {
		return errorResponse(c, http.StatusInternalServerError, "failed to count quotes")
	}

	var quotes []models.RepairQuote
	offset := (page - 1) * pageSize
	if err := db.Preload("Creator").Preload("Handler").Preload("Attachments").
		Preload("AbnormalReasons").Preload("ImportBatch").
		Order("created_at DESC").
		Offset(offset).Limit(pageSize).
		Find(&quotes).Error; err != nil {
		return errorResponse(c, http.StatusInternalServerError, "failed to query quotes")
	}

	return successResponse(c, map[string]interface{}{
		"items":     quotes,
		"total":     total,
		"page":      page,
		"page_size": pageSize,
	})
}

func GetQuote(c echo.Context) error {
	user, err := getCurrentUser(c)
	if err != nil {
		return errorResponse(c, http.StatusUnauthorized, "unauthorized")
	}

	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return errorResponse(c, http.StatusBadRequest, "invalid quote id")
	}

	db := database.DB.Model(&models.RepairQuote{})
	db = applyRoleFilter(db, user)

	var quote models.RepairQuote
	if err := db.Where("id = ?", id).
		Preload("Creator").Preload("Handler").
		Preload("Attachments").Preload("Attachments.Uploader").
		Preload("ProcessingRecords").Preload("ProcessingRecords.Operator").
		Preload("AuditNotes").Preload("AuditNotes.Operator").
		Preload("AbnormalReasons").
		Preload("ImportBatch").Preload("ImportBatch.Importer").
		First(&quote).Error; err != nil {
		return errorResponse(c, http.StatusNotFound, "quote not found")
	}

	return successResponse(c, quote)
}

func CreateQuote(c echo.Context) error {
	user, err := getCurrentUser(c)
	if err != nil {
		return errorResponse(c, http.StatusUnauthorized, "unauthorized")
	}
	if user.Role != models.RoleRegistrar {
		return errorResponse(c, http.StatusForbidden, "only registrar can create quotes")
	}

	var req CreateQuoteRequest
	if err := c.Bind(&req); err != nil {
		return errorResponse(c, http.StatusBadRequest, "invalid request body")
	}
	if req.CustomerName == "" {
		return errorResponse(c, http.StatusBadRequest, "customer_name is required")
	}

	auditorID := getFirstUserByRole(database.DB, models.RoleAuditor)

	quote := models.RepairQuote{
		ID:              uuid.New(),
		QuoteNo:         generateQuoteNo(),
		CustomerName:    req.CustomerName,
		Phone:           req.Phone,
		DeviceType:      req.DeviceType,
		DeviceModel:     req.DeviceModel,
		FaultDesc:       req.FaultDesc,
		EstimatedAmount: req.EstimatedAmount,
		Status:          models.StatusPendingReview,
		Version:         1,
		CreatedBy:       user.ID,
		CurrentHandler:  auditorID,
		ImportBatchNo:   req.ImportBatchNo,
		OfflineLedgerNo: req.OfflineLedgerNo,
		DataSource:      req.DataSource,
	}
	if quote.DataSource == "" {
		quote.DataSource = "online"
	}

	if err := database.DB.Create(&quote).Error; err != nil {
		return errorResponse(c, http.StatusInternalServerError, "failed to create quote")
	}

	remark := "创建报价单"
	if auditorID != nil {
		var auditor models.User
		if err := database.DB.First(&auditor, *auditorID).Error; err == nil {
			remark += fmt.Sprintf("，当前处理人：%s", auditor.Name)
		}
	}

	record := models.ProcessingRecord{
		QuoteID:      quote.ID,
		OperatorID:   user.ID,
		OperatorName: user.Name,
		OperatorRole: user.Role,
		FromStatus:   "",
		ToStatus:     models.StatusPendingReview,
		Action:       "create",
		Remark:       remark,
	}
	database.DB.Create(&record)

	return successResponse(c, quote)
}

func UpdateQuote(c echo.Context) error {
	user, err := getCurrentUser(c)
	if err != nil {
		return errorResponse(c, http.StatusUnauthorized, "unauthorized")
	}

	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return errorResponse(c, http.StatusBadRequest, "invalid quote id")
	}

	var req UpdateQuoteRequest
	if err := c.Bind(&req); err != nil {
		return errorResponse(c, http.StatusBadRequest, "invalid request body")
	}

	var quote models.RepairQuote
	if err := database.DB.First(&quote, id).Error; err != nil {
		return errorResponse(c, http.StatusNotFound, "quote not found")
	}

	if quote.Version != req.Version {
		return errorResponse(c, http.StatusConflict, "version mismatch, please refresh and try again")
	}

	if user.Role == models.RoleRegistrar && quote.CreatedBy != user.ID {
		return errorResponse(c, http.StatusForbidden, "you can only update your own quotes")
	}
	if user.Role != models.RoleRegistrar && user.Role != models.RoleManager {
		return errorResponse(c, http.StatusForbidden, "permission denied")
	}

	quote.CustomerName = req.CustomerName
	quote.Phone = req.Phone
	quote.DeviceType = req.DeviceType
	quote.DeviceModel = req.DeviceModel
	quote.FaultDesc = req.FaultDesc
	quote.EstimatedAmount = req.EstimatedAmount
	quote.ActualAmount = req.ActualAmount
	quote.Version++

	if err := database.DB.Save(&quote).Error; err != nil {
		return errorResponse(c, http.StatusInternalServerError, "failed to update quote")
	}

	return successResponse(c, quote)
}

func UpdateActualAmount(c echo.Context) error {
	user, err := getCurrentUser(c)
	if err != nil {
		return errorResponse(c, http.StatusUnauthorized, "unauthorized")
	}

	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return errorResponse(c, http.StatusBadRequest, "invalid quote id")
	}

	var req UpdateActualAmountRequest
	if err := c.Bind(&req); err != nil {
		return errorResponse(c, http.StatusBadRequest, "invalid request body")
	}

	tx := database.DB.Begin()
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
		}
	}()

	var quote models.RepairQuote
	if err := tx.First(&quote, id).Error; err != nil {
		tx.Rollback()
		return errorResponse(c, http.StatusNotFound, "quote not found")
	}

	if quote.Version != req.Version {
		tx.Rollback()
		return errorResponse(c, http.StatusConflict, "version mismatch, please refresh and try again")
	}

	if user.Role == models.RoleRegistrar && quote.CreatedBy != user.ID {
		tx.Rollback()
		return errorResponse(c, http.StatusForbidden, "you can only update your own quotes")
	}
	if user.Role != models.RoleRegistrar && user.Role != models.RoleManager {
		tx.Rollback()
		return errorResponse(c, http.StatusForbidden, "permission denied")
	}

	var oldAmountStr string
	if quote.ActualAmount != nil {
		oldAmountStr = fmt.Sprintf("%.2f", *quote.ActualAmount)
	} else {
		oldAmountStr = "空"
	}
	newAmount := req.ActualAmount
	quote.ActualAmount = &newAmount
	quote.Version++

	if err := tx.Save(&quote).Error; err != nil {
		tx.Rollback()
		return errorResponse(c, http.StatusInternalServerError, "failed to update quote")
	}

	record := models.ProcessingRecord{
		QuoteID:      quote.ID,
		OperatorID:   user.ID,
		OperatorName: user.Name,
		OperatorRole: user.Role,
		FromStatus:   quote.Status,
		ToStatus:     quote.Status,
		Action:       "update_amount",
		Remark:       fmt.Sprintf("更新报价确认金额：从 %s 到 %.2f", oldAmountStr, newAmount),
	}
	if err := tx.Create(&record).Error; err != nil {
		tx.Rollback()
		return errorResponse(c, http.StatusInternalServerError, "failed to create processing record")
	}

	tx.Commit()
	return successResponse(c, quote)
}

func TransitionQuote(c echo.Context) error {
	user, err := getCurrentUser(c)
	if err != nil {
		return errorResponse(c, http.StatusUnauthorized, "unauthorized")
	}

	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return errorResponse(c, http.StatusBadRequest, "invalid quote id")
	}

	var req TransitionRequest
	if err := c.Bind(&req); err != nil {
		return errorResponse(c, http.StatusBadRequest, "invalid request body")
	}

	tx := database.DB.Begin()
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
		}
	}()

	var quote models.RepairQuote
	if err := tx.Preload("Handler").First(&quote, id).Error; err != nil {
		tx.Rollback()
		return errorResponse(c, http.StatusNotFound, "quote not found")
	}

	if err := processTransition(tx, &quote, &req, user); err != nil {
		tx.Rollback()
		return errorResponse(c, http.StatusBadRequest, err.Error())
	}

	tx.Commit()
	return successResponse(c, quote)
}

func BatchTransitionQuotes(c echo.Context) error {
	user, err := getCurrentUser(c)
	if err != nil {
		return errorResponse(c, http.StatusUnauthorized, "unauthorized")
	}

	var req BatchTransitionRequest
	if err := c.Bind(&req); err != nil {
		return errorResponse(c, http.StatusBadRequest, "invalid request body")
	}

	if len(req.Items) == 0 {
		return errorResponse(c, http.StatusBadRequest, "items is required")
	}

	results := make([]BatchTransitionResult, 0, len(req.Items))

	for _, item := range req.Items {
		result := BatchTransitionResult{QuoteID: item.QuoteID, Success: false}

		id, err := uuid.Parse(item.QuoteID)
		if err != nil {
			result.Message = "invalid quote id"
			results = append(results, result)
			continue
		}

		func() {
			tx := database.DB.Begin()
			defer func() {
				if r := recover(); r != nil {
					tx.Rollback()
					result.Message = "internal error"
					results = append(results, result)
				}
			}()

			var quote models.RepairQuote
			if err := tx.Preload("Handler").First(&quote, id).Error; err != nil {
				tx.Rollback()
				result.Message = "quote not found"
				results = append(results, result)
				return
			}

			transReq := TransitionRequest{
				ToStatus:         req.ToStatus,
				Remark:           req.Remark,
				SupplementReason: req.SupplementReason,
				ReturnOpinion:    req.ReturnOpinion,
				Version:          item.Version,
				EvidenceIDs:      item.EvidenceIDs,
			}

			if err := processTransition(tx, &quote, &transReq, user); err != nil {
				tx.Rollback()
				result.Message = err.Error()
				results = append(results, result)
				return
			}

			auditNote := models.AuditNote{
				QuoteID:      quote.ID,
				OperatorID:   user.ID,
				OperatorName: user.Name,
				Content:      fmt.Sprintf("批量操作: %s, 备注: %s", req.ToStatus, req.Remark),
			}
			tx.Create(&auditNote)

			tx.Commit()
			result.Success = true
			result.Message = "success"
			results = append(results, result)
		}()
	}

	successCount := 0
	for _, r := range results {
		if r.Success {
			successCount++
		}
	}

	return successResponse(c, map[string]interface{}{
		"total":         len(results),
		"success_count": successCount,
		"fail_count":    len(results) - successCount,
		"results":       results,
	})
}

func UploadAttachment(c echo.Context) error {
	user, err := getCurrentUser(c)
	if err != nil {
		return errorResponse(c, http.StatusUnauthorized, "unauthorized")
	}

	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return errorResponse(c, http.StatusBadRequest, "invalid quote id")
	}

	var quote models.RepairQuote
	if err := database.DB.First(&quote, id).Error; err != nil {
		return errorResponse(c, http.StatusNotFound, "quote not found")
	}

	var req UploadAttachmentRequest
	if err := c.Bind(&req); err != nil {
		return errorResponse(c, http.StatusBadRequest, "invalid request body")
	}
	if req.Type == "" || req.FileName == "" || req.FilePath == "" {
		return errorResponse(c, http.StatusBadRequest, "type, file_name and file_path are required")
	}

	attachment := models.QuoteAttachment{
		QuoteID:    id,
		Type:       req.Type,
		FileName:   req.FileName,
		FilePath:   req.FilePath,
		FileSize:   req.FileSize,
		UploadedBy: user.ID,
		UploadedAt: time.Now(),
	}

	if err := database.DB.Create(&attachment).Error; err != nil {
		return errorResponse(c, http.StatusInternalServerError, "failed to upload attachment")
	}

	return successResponse(c, attachment)
}

func DeleteAttachment(c echo.Context) error {
	user, err := getCurrentUser(c)
	if err != nil {
		return errorResponse(c, http.StatusUnauthorized, "unauthorized")
	}

	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return errorResponse(c, http.StatusBadRequest, "invalid quote id")
	}

	attachmentIDStr := c.Param("attachment_id")
	attachmentID, err := strconv.ParseUint(attachmentIDStr, 10, 32)
	if err != nil {
		return errorResponse(c, http.StatusBadRequest, "invalid attachment id")
	}

	var quote models.RepairQuote
	if err := database.DB.First(&quote, id).Error; err != nil {
		return errorResponse(c, http.StatusNotFound, "quote not found")
	}

	var attachment models.QuoteAttachment
	if err := database.DB.Where("id = ? AND quote_id = ?", uint(attachmentID), id).First(&attachment).Error; err != nil {
		return errorResponse(c, http.StatusNotFound, "attachment not found")
	}

	if attachment.UploadedBy != user.ID && user.Role != models.RoleManager {
		return errorResponse(c, http.StatusForbidden, "permission denied: only uploader or manager can delete")
	}

	tx := database.DB.Begin()
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
		}
	}()

	if err := tx.Delete(&attachment).Error; err != nil {
		tx.Rollback()
		return errorResponse(c, http.StatusInternalServerError, "failed to delete attachment")
	}

	auditNote := models.AuditNote{
		QuoteID:      quote.ID,
		OperatorID:   user.ID,
		OperatorName: user.Name,
		Content:      fmt.Sprintf("删除附件: %s - %s", attachment.Type, attachment.FileName),
	}
	if err := tx.Create(&auditNote).Error; err != nil {
		tx.Rollback()
		return errorResponse(c, http.StatusInternalServerError, "failed to create audit note")
	}

	tx.Commit()
	return successResponse(c, map[string]interface{}{
		"message": "attachment deleted successfully",
	})
}

func GetQuoteRecords(c echo.Context) error {
	user, err := getCurrentUser(c)
	if err != nil {
		return errorResponse(c, http.StatusUnauthorized, "unauthorized")
	}

	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		return errorResponse(c, http.StatusBadRequest, "invalid quote id")
	}

	db := database.DB.Model(&models.RepairQuote{})
	db = applyRoleFilter(db, user)

	var quote models.RepairQuote
	if err := db.Where("id = ?", id).First(&quote).Error; err != nil {
		return errorResponse(c, http.StatusNotFound, "quote not found")
	}

	var records []models.ProcessingRecord
	if err := database.DB.Where("quote_id = ?", id).
		Preload("Operator").
		Order("created_at DESC").
		Find(&records).Error; err != nil {
		return errorResponse(c, http.StatusInternalServerError, "failed to query records")
	}

	return successResponse(c, records)
}

func GetStatistics(c echo.Context) error {
	user, err := getCurrentUser(c)
	if err != nil {
		return errorResponse(c, http.StatusUnauthorized, "unauthorized")
	}

	db := database.DB.Model(&models.RepairQuote{})
	db = applyRoleFilter(db, user)

	type StatItem struct {
		Status models.QuoteStatus `json:"status"`
		Count  int64              `json:"count"`
	}

	var stats []StatItem
	if err := db.Select("status, COUNT(*) as count").
		Group("status").
		Scan(&stats).Error; err != nil {
		return errorResponse(c, http.StatusInternalServerError, "failed to query statistics")
	}

	result := make(map[models.QuoteStatus]int64)
	allStatuses := []models.QuoteStatus{
		models.StatusPendingReview,
		models.StatusReturned,
		models.StatusAudited,
		models.StatusCompleted,
		models.StatusArchived,
	}
	for _, s := range allStatuses {
		result[s] = 0
	}
	for _, stat := range stats {
		result[stat.Status] = stat.Count
	}

	return successResponse(c, result)
}

func ImportQuotes(c echo.Context) error {
	user, err := getCurrentUser(c)
	if err != nil {
		return errorResponse(c, http.StatusUnauthorized, "unauthorized")
	}

	var req ImportRequest
	if err := c.Bind(&req); err != nil {
		return errorResponse(c, http.StatusBadRequest, "invalid request body")
	}
	if req.FileName == "" {
		return errorResponse(c, http.StatusBadRequest, "file_name is required")
	}

	batchNo := fmt.Sprintf("IMP%s%s", time.Now().Format("20060102150405"), strings.ToUpper(uuid.New().String()[:4]))

	source := req.Source
	if source == "" {
		source = "manual"
	}

	batch := models.ImportBatch{
		BatchNo:      batchNo,
		FileName:     req.FileName,
		TotalCount:   len(req.Items),
		SuccessCount: 0,
		FailCount:    0,
		ImportedBy:   user.ID,
		ImportedAt:   time.Now(),
		Source:       source,
	}

	tx := database.DB.Begin()
	if err := tx.Create(&batch).Error; err != nil {
		tx.Rollback()
		return errorResponse(c, http.StatusInternalServerError, "failed to create import batch")
	}

	itemResults := make([]ImportItemResult, 0, len(req.Items))
	successCount := 0
	failCount := 0

	for i, item := range req.Items {
		itemResult := ImportItemResult{
			Index:           i,
			OfflineLedgerNo: item.OfflineLedgerNo,
			Success:         false,
		}

		if item.OfflineLedgerNo != "" {
			var existingQuote models.RepairQuote
			if err := tx.Where("offline_ledger_no = ?", item.OfflineLedgerNo).First(&existingQuote).Error; err == nil {
				var abnormalType models.AbnormalType
				if existingQuote.DataSource == "online" {
					itemResult.Message = fmt.Sprintf("online/offline conflict: ledger %s already exists online", item.OfflineLedgerNo)
					abnormalType = models.AbnormalStateConflict
				} else {
					itemResult.Message = fmt.Sprintf("overwrite blocked: ledger %s already imported", item.OfflineLedgerNo)
					abnormalType = models.AbnormalDuplicateSubmit
				}

				diffFields := make([]string, 0)
				if existingQuote.CustomerName != item.CustomerName {
					diffFields = append(diffFields, "customer_name")
				}
				if existingQuote.Phone != item.Phone {
					diffFields = append(diffFields, "phone")
				}
				if existingQuote.DeviceType != item.DeviceType {
					diffFields = append(diffFields, "device_type")
				}
				if existingQuote.DeviceModel != item.DeviceModel {
					diffFields = append(diffFields, "device_model")
				}
				if existingQuote.FaultDesc != item.FaultDesc {
					diffFields = append(diffFields, "fault_desc")
				}
				if existingQuote.EstimatedAmount != item.EstimatedAmount {
					diffFields = append(diffFields, "estimated_amount")
				}
				itemResult.DiffFields = diffFields

				auditNote := models.AuditNote{
					QuoteID:      existingQuote.ID,
					OperatorID:   user.ID,
					OperatorName: user.Name,
					Content:      fmt.Sprintf("导入失败: %s", itemResult.Message),
				}
				tx.Create(&auditNote)

				abnormalReason := models.AbnormalReason{
					QuoteID:     existingQuote.ID,
					Type:        abnormalType,
					Description: itemResult.Message,
					Resolved:    false,
				}
				tx.Create(&abnormalReason)

				itemResults = append(itemResults, itemResult)
				failCount++
				continue
			}
		}

		if item.CustomerName == "" {
			itemResult.Message = "customer_name is required"
			itemResults = append(itemResults, itemResult)
			failCount++
			continue
		}

		auditorID := getFirstUserByRole(tx, models.RoleAuditor)

		offlineLedgerNo := item.OfflineLedgerNo
		quote := models.RepairQuote{
			ID:              uuid.New(),
			QuoteNo:         generateQuoteNo(),
			CustomerName:    item.CustomerName,
			Phone:           item.Phone,
			DeviceType:      item.DeviceType,
			DeviceModel:     item.DeviceModel,
			FaultDesc:       item.FaultDesc,
			EstimatedAmount: item.EstimatedAmount,
			Status:          models.StatusPendingReview,
			Version:         1,
			CreatedBy:       user.ID,
			CurrentHandler:  auditorID,
			ImportBatchNo:   &batchNo,
			DataSource:      "import",
		}
		if offlineLedgerNo != "" {
			quote.OfflineLedgerNo = &offlineLedgerNo
		}

		if err := tx.Create(&quote).Error; err != nil {
			itemResult.Message = "failed to create quote"
			itemResults = append(itemResults, itemResult)
			failCount++
			continue
		}

		remark := fmt.Sprintf("导入来源: %s", source)
		if offlineLedgerNo != "" {
			remark += fmt.Sprintf(", 离线台账号: %s", offlineLedgerNo)
		}
		if auditorID != nil {
			var auditor models.User
			if err := tx.First(&auditor, *auditorID).Error; err == nil {
				remark += fmt.Sprintf("，当前处理人：%s", auditor.Name)
			}
		}
		record := models.ProcessingRecord{
			QuoteID:      quote.ID,
			OperatorID:   user.ID,
			OperatorName: user.Name,
			OperatorRole: user.Role,
			FromStatus:   "",
			ToStatus:     models.StatusPendingReview,
			Action:       "import",
			Remark:       remark,
		}
		tx.Create(&record)

		itemResult.Success = true
		itemResult.Message = "success"
		itemResults = append(itemResults, itemResult)
		successCount++
	}

	batch.SuccessCount = successCount
	batch.FailCount = failCount
	if err := tx.Save(&batch).Error; err != nil {
		tx.Rollback()
		return errorResponse(c, http.StatusInternalServerError, "failed to update batch")
	}

	tx.Commit()

	return successResponse(c, map[string]interface{}{
		"batch":         batch,
		"success_count": successCount,
		"fail_count":    failCount,
		"results":       itemResults,
	})
}
