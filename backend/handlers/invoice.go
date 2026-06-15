package handlers

import (
	"database/sql"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/labstack/echo/v4"
	"invoice-system/database"
	"invoice-system/middleware"
	"invoice-system/models"
	"invoice-system/utils"
)

type ValidationResult struct {
	Valid   bool
	Message string
	Invoice *models.Invoice
}

func ValidateInvoiceOperation(c echo.Context, id int, version int, action string, requiredEvidence bool) ValidationResult {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return ValidationResult{Valid: false, Message: "请先登录"}
	}

	var inv models.Invoice
	var exceptionTagsJSON string
	var createdAt, updatedAt interface{}
	err := database.DB.QueryRow(`
		SELECT id, invoice_no, supplier_name, amount, invoice_date, status, priority,
		current_handler, responsible_person, due_date, exception_tags, tax_amount, total_amount,
		verification_result, entry_confirmation, version, created_at, updated_at
		FROM invoices WHERE id = ?
	`, id).Scan(
		&inv.ID, &inv.InvoiceNo, &inv.SupplierName, &inv.Amount, &inv.InvoiceDate,
		&inv.Status, &inv.Priority, &inv.CurrentHandler, &inv.ResponsiblePerson,
		&inv.DueDate, &exceptionTagsJSON, &inv.TaxAmount, &inv.TotalAmount,
		&inv.VerificationResult, &inv.EntryConfirmation, &inv.Version,
		&createdAt, &updatedAt,
	)
	if err == sql.ErrNoRows {
		return ValidationResult{Valid: false, Message: "发票处理单不存在"}
	}
	if err != nil {
		return ValidationResult{Valid: false, Message: "查询失败: " + err.Error()}
	}

	inv.ExceptionTags = database.ParseJSONArray(exceptionTagsJSON)
	inv.CreatedAt = database.ParseTime(createdAt)
	inv.UpdatedAt = database.ParseTime(updatedAt)

	if inv.Version != version {
		return ValidationResult{
			Valid:   false,
			Message: fmt.Sprintf("版本冲突，当前版本为 v%d，请刷新后重试", inv.Version),
			Invoice: &inv,
		}
	}

	if inv.CurrentHandler != user.Username {
		return ValidationResult{
			Valid:   false,
			Message: fmt.Sprintf("当前处理人为 %s，您无权操作此单据", inv.CurrentHandler),
			Invoice: &inv,
		}
	}

	if !middleware.IsValidTransitionAllowed(inv.Status, user.Role, action) {
		return ValidationResult{
			Valid:   false,
			Message: fmt.Sprintf("状态为「%s」时，%s 无权执行「%s」操作",
				middleware.GetStatusDisplayName(inv.Status),
				middleware.GetRoleDisplayName(user.Role),
				getActionDisplayName(action)),
			Invoice: &inv,
		}
	}

	if action != "supplement" && action != "resubmit" {
		dueDate, err := time.Parse("2006-01-02", inv.DueDate)
		if err == nil {
			today := time.Now().Truncate(24 * time.Hour)
			dueDate = dueDate.Truncate(24 * time.Hour)
			if dueDate.Before(today) {
				return ValidationResult{
					Valid:   false,
					Message: fmt.Sprintf("单据已逾期（截止日期：%s），请先补正后再推进", inv.DueDate),
					Invoice: &inv,
				}
			}
		}
	}

	if requiredEvidence && (inv.VerificationResult == "" || inv.EntryConfirmation == "") {
		return ValidationResult{
			Valid:   false,
			Message: "缺少必要证据：验真匹配结果或入账确认未填写，请先补录证据",
			Invoice: &inv,
		}
	}

	return ValidationResult{Valid: true, Invoice: &inv}
}

func getActionDisplayName(action string) string {
	switch action {
	case "review":
		return "审核"
	case "archive":
		return "归档"
	case "return":
		return "退回"
	case "resubmit":
		return "重新提交"
	case "supplement":
		return "补录"
	default:
		return action
	}
}

func GetInvoiceList(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return utils.Unauthorized(c, "请先登录")
	}

	page, _ := strconv.Atoi(c.QueryParam("page"))
	pageSize, _ := strconv.Atoi(c.QueryParam("page_size"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 10
	}

	status := c.QueryParam("status")
	priority := c.QueryParam("priority")
	keyword := c.QueryParam("keyword")
	currentHandler := c.QueryParam("current_handler")
	responsiblePerson := c.QueryParam("responsible_person")
	dueStatus := c.QueryParam("due_status")

	query := `SELECT id, invoice_no, supplier_name, amount, invoice_date, status, priority, 
		current_handler, responsible_person, due_date, exception_tags, tax_amount, total_amount,
		verification_result, entry_confirmation, version, created_at, updated_at 
		FROM invoices WHERE 1=1`
	countQuery := `SELECT COUNT(*) FROM invoices WHERE 1=1`
	var args []interface{}
	var countArgs []interface{}

	if status != "" {
		query += " AND status = ?"
		countQuery += " AND status = ?"
		args = append(args, status)
		countArgs = append(countArgs, status)
	}
	if priority != "" {
		query += " AND priority = ?"
		countQuery += " AND priority = ?"
		args = append(args, priority)
		countArgs = append(countArgs, priority)
	}
	if keyword != "" {
		query += " AND (invoice_no LIKE ? OR supplier_name LIKE ?)"
		countQuery += " AND (invoice_no LIKE ? OR supplier_name LIKE ?)"
		kw := "%" + keyword + "%"
		args = append(args, kw, kw)
		countArgs = append(countArgs, kw, kw)
	}
	if currentHandler != "" {
		query += " AND current_handler = ?"
		countQuery += " AND current_handler = ?"
		args = append(args, currentHandler)
		countArgs = append(countArgs, currentHandler)
	}
	if responsiblePerson != "" {
		query += " AND responsible_person = ?"
		countQuery += " AND responsible_person = ?"
		args = append(args, responsiblePerson)
		countArgs = append(countArgs, responsiblePerson)
	}
	if dueStatus != "" {
		today := time.Now().Format("2006-01-02")
		approachingDate := time.Now().AddDate(0, 0, 3).Format("2006-01-02")
		switch dueStatus {
		case "normal":
			query += " AND due_date > ?"
			countQuery += " AND due_date > ?"
			args = append(args, approachingDate)
			countArgs = append(countArgs, approachingDate)
		case "approaching":
			query += " AND due_date <= ? AND due_date >= ?"
			countQuery += " AND due_date <= ? AND due_date >= ?"
			args = append(args, approachingDate, today)
			countArgs = append(countArgs, approachingDate, today)
		case "overdue":
			query += " AND due_date < ?"
			countQuery += " AND due_date < ?"
			args = append(args, today)
			countArgs = append(countArgs, today)
		}
	}

	query += " ORDER BY priority DESC, due_date ASC, id DESC LIMIT ? OFFSET ?"
	args = append(args, pageSize, (page-1)*pageSize)

	var total int
	err := database.DB.QueryRow(countQuery, countArgs...).Scan(&total)
	if err != nil {
		return utils.Error(c, 500, "查询失败")
	}

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		return utils.Error(c, 500, "查询失败")
	}
	defer rows.Close()

	var invoices []models.Invoice
	for rows.Next() {
		var inv models.Invoice
		var exceptionTagsJSON string
		var createdAt, updatedAt interface{}
		err := rows.Scan(
			&inv.ID, &inv.InvoiceNo, &inv.SupplierName, &inv.Amount, &inv.InvoiceDate,
			&inv.Status, &inv.Priority, &inv.CurrentHandler, &inv.ResponsiblePerson,
			&inv.DueDate, &exceptionTagsJSON, &inv.TaxAmount, &inv.TotalAmount,
			&inv.VerificationResult, &inv.EntryConfirmation, &inv.Version,
			&createdAt, &updatedAt,
		)
		if err != nil {
			continue
		}
		inv.ExceptionTags = database.ParseJSONArray(exceptionTagsJSON)
		inv.CreatedAt = database.ParseTime(createdAt)
		inv.UpdatedAt = database.ParseTime(updatedAt)
		invoices = append(invoices, inv)
	}

	if invoices == nil {
		invoices = []models.Invoice{}
	}

	return utils.Success(c, models.InvoiceListResponse{
		Total:    total,
		Page:     page,
		PageSize: pageSize,
		List:     invoices,
	})
}

func GetInvoiceDetail(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return utils.Unauthorized(c, "请先登录")
	}

	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		return utils.BadRequest(c, "无效的ID")
	}

	var inv models.Invoice
	var exceptionTagsJSON string
	var createdAt, updatedAt interface{}
	err = database.DB.QueryRow(`
		SELECT id, invoice_no, supplier_name, amount, invoice_date, status, priority,
		current_handler, responsible_person, due_date, exception_tags, tax_amount, total_amount,
		verification_result, entry_confirmation, version, created_at, updated_at
		FROM invoices WHERE id = ?
	`, id).Scan(
		&inv.ID, &inv.InvoiceNo, &inv.SupplierName, &inv.Amount, &inv.InvoiceDate,
		&inv.Status, &inv.Priority, &inv.CurrentHandler, &inv.ResponsiblePerson,
		&inv.DueDate, &exceptionTagsJSON, &inv.TaxAmount, &inv.TotalAmount,
		&inv.VerificationResult, &inv.EntryConfirmation, &inv.Version,
		&createdAt, &updatedAt,
	)
	if err == sql.ErrNoRows {
		return utils.NotFound(c, "发票处理单不存在")
	}
	if err != nil {
		return utils.Error(c, 500, "查询失败")
	}

	inv.ExceptionTags = database.ParseJSONArray(exceptionTagsJSON)
	inv.CreatedAt = database.ParseTime(createdAt)
	inv.UpdatedAt = database.ParseTime(updatedAt)

	attachments, err := getAttachmentsByInvoiceID(id)
	if err != nil {
		attachments = []models.Attachment{}
	}

	processingRecords, err := getProcessingRecordsByInvoiceID(id)
	if err != nil {
		processingRecords = []models.ProcessingRecord{}
	}

	auditRemarks, err := getAuditRemarksByInvoiceID(id)
	if err != nil {
		auditRemarks = []models.AuditRemark{}
	}

	exceptionLogs, err := getExceptionLogsByInvoiceID(id)
	if err != nil {
		exceptionLogs = []models.ExceptionLog{}
	}

	return utils.Success(c, map[string]interface{}{
		"invoice":           inv,
		"attachments":       attachments,
		"processing_records": processingRecords,
		"audit_remarks":     auditRemarks,
		"exception_logs":    exceptionLogs,
	})
}

func getAttachmentsByInvoiceID(invoiceID int) ([]models.Attachment, error) {
	rows, err := database.DB.Query(`
		SELECT id, invoice_id, file_name, file_type, file_size, uploaded_by, uploaded_at
		FROM attachments WHERE invoice_id = ? ORDER BY id ASC
	`, invoiceID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var attachments []models.Attachment
	for rows.Next() {
		var att models.Attachment
		var uploadedAt interface{}
		err := rows.Scan(&att.ID, &att.InvoiceID, &att.FileName, &att.FileType,
			&att.FileSize, &att.UploadedBy, &uploadedAt)
		if err != nil {
			continue
		}
		att.UploadedAt = database.ParseTime(uploadedAt)
		attachments = append(attachments, att)
	}
	return attachments, nil
}

func getProcessingRecordsByInvoiceID(invoiceID int) ([]models.ProcessingRecord, error) {
	rows, err := database.DB.Query(`
		SELECT id, invoice_id, action, operator, operator_role, from_status, to_status,
		result, return_reason, audit_remark, version, created_at
		FROM processing_records WHERE invoice_id = ? ORDER BY id DESC
	`, invoiceID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var records []models.ProcessingRecord
	for rows.Next() {
		var rec models.ProcessingRecord
		var createdAt interface{}
		err := rows.Scan(&rec.ID, &rec.InvoiceID, &rec.Action, &rec.Operator,
			&rec.OperatorRole, &rec.FromStatus, &rec.ToStatus, &rec.Result,
			&rec.ReturnReason, &rec.AuditRemark, &rec.Version, &createdAt)
		if err != nil {
			continue
		}
		rec.CreatedAt = database.ParseTime(createdAt)
		records = append(records, rec)
	}
	return records, nil
}

func getAuditRemarksByInvoiceID(invoiceID int) ([]models.AuditRemark, error) {
	rows, err := database.DB.Query(`
		SELECT id, invoice_id, remark, operator, operator_role, created_at
		FROM audit_remarks WHERE invoice_id = ? ORDER BY id DESC
	`, invoiceID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var remarks []models.AuditRemark
	for rows.Next() {
		var remark models.AuditRemark
		var createdAt interface{}
		err := rows.Scan(&remark.ID, &remark.InvoiceID, &remark.Remark,
			&remark.Operator, &remark.OperatorRole, &createdAt)
		if err != nil {
			continue
		}
		remark.CreatedAt = database.ParseTime(createdAt)
		remarks = append(remarks, remark)
	}
	return remarks, nil
}

func getExceptionLogsByInvoiceID(invoiceID int) ([]models.ExceptionLog, error) {
	rows, err := database.DB.Query(`
		SELECT id, invoice_id, exception_type, description, evidence, reported_by,
		created_at, resolved, COALESCE(resolved_at, '')
		FROM exception_logs WHERE invoice_id = ? ORDER BY id DESC
	`, invoiceID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var logs []models.ExceptionLog
	for rows.Next() {
		var log models.ExceptionLog
		var createdAt, resolvedAt interface{}
		var resolvedInt int
		err := rows.Scan(&log.ID, &log.InvoiceID, &log.ExceptionType, &log.Description,
			&log.Evidence, &log.ReportedBy, &createdAt, &resolvedInt, &resolvedAt)
		if err != nil {
			continue
		}
		log.Resolved = resolvedInt == 1
		log.CreatedAt = database.ParseTime(createdAt)
		if resolvedAt != nil {
			log.ResolvedAt = database.ParseTime(resolvedAt)
		}
		logs = append(logs, log)
	}
	return logs, nil
}

func ReviewInvoice(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return utils.Unauthorized(c, "请先登录")
	}

	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		return utils.BadRequest(c, "无效的ID")
	}

	var req struct {
		Version    int    `json:"version"`
		Pass       bool   `json:"pass"`
		Reason     string `json:"reason"`
		AuditRemark string `json:"audit_remark"`
		Result     string `json:"result"`
	}
	if err = c.Bind(&req); err != nil {
		return utils.BadRequest(c, "参数错误")
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return utils.Error(c, 500, "系统错误")
	}
	defer tx.Rollback()

	var currentStatus string
	var currentVersion int
	var responsiblePerson string
	var currentHandler string
	var invoiceNo string
	var dueDate interface{}
	var verificationResult sql.NullString
	var entryConfirmation sql.NullString
	err = tx.QueryRow(`
		SELECT status, version, responsible_person, current_handler, invoice_no, due_date, verification_result, entry_confirmation
		FROM invoices WHERE id = ?
	`, id).Scan(&currentStatus, &currentVersion, &responsiblePerson, &currentHandler, &invoiceNo, &dueDate, &verificationResult, &entryConfirmation)
	if err == sql.ErrNoRows {
		return utils.NotFound(c, "发票处理单不存在")
	}
	if err != nil {
		return utils.Error(c, 500, "查询失败")
	}

	if req.Version != currentVersion {
		return utils.Conflict(c, fmt.Sprintf("版本冲突，当前版本为 v%d，请刷新后重试", currentVersion))
	}

	if currentHandler != user.Username {
		return utils.Forbidden(c, fmt.Sprintf("当前处理人为 %s，您无权操作", currentHandler))
	}

	var targetStatus string
	var action string
	var returnReason string
	var resultMsg string

	if req.Pass {
		if user.Role != models.RoleExpenseAccountant {
			return utils.Forbidden(c, "只有费用会计可以审核通过")
		}
		if currentStatus != string(models.StatusPendingReview) {
			return utils.Conflict(c, fmt.Sprintf("当前状态为%s，无法审核通过", middleware.GetStatusDisplayName(models.InvoiceStatus(currentStatus))))
		}

		dueTime := database.ParseTime(dueDate)
		if !dueTime.IsZero() && time.Now().After(dueTime) {
			return utils.Conflict(c, fmt.Sprintf("已逾期（截止日期：%s），请先到详情页补正后再推进", dueTime.Format("2006-01-02")))
		}

		if !verificationResult.Valid || verificationResult.String == "" || !entryConfirmation.Valid || entryConfirmation.String == "" {
			return utils.Conflict(c, "缺少必要证据：验真匹配结果或入账确认未填写，请先到详情页补录证据")
		}
		targetStatus = string(models.StatusReviewPassed)
		action = "审核通过"
		resultMsg = "验真通过，信息一致"
		if req.Result != "" {
			resultMsg = req.Result
		}
	} else {
		if user.Role != models.RoleExpenseAccountant {
			return utils.Forbidden(c, "只有费用会计可以退回")
		}
		if currentStatus != string(models.StatusPendingReview) && currentStatus != string(models.StatusMaterialsMissing) {
			return utils.Conflict(c, fmt.Sprintf("当前状态为%s，无法退回", middleware.GetStatusDisplayName(models.InvoiceStatus(currentStatus))))
		}
		if req.Reason == "" {
			return utils.BadRequest(c, "退回原因不能为空")
		}
		targetStatus = string(models.StatusReturned)
		action = "退回"
		returnReason = req.Reason
		resultMsg = "退回补正"
	}

	nextHandler := responsiblePerson
	if req.Pass {
		nextHandler = "caiwu_wangwu"
	}

	_, err = tx.Exec(`
		UPDATE invoices 
		SET status = ?, current_handler = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP
		WHERE id = ? AND version = ?
	`, targetStatus, nextHandler, id, currentVersion)
	if err != nil {
		return utils.Error(c, 500, "更新失败")
	}

	_, err = tx.Exec(`
		INSERT INTO processing_records
		(invoice_id, action, operator, operator_role, from_status, to_status, result, return_reason, audit_remark, version)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, id, action, user.Username, string(user.Role), currentStatus, targetStatus,
		resultMsg, returnReason, req.AuditRemark, currentVersion+1)
	if err != nil {
		return utils.Error(c, 500, "记录处理日志失败")
	}

	if req.AuditRemark != "" {
		_, err = tx.Exec(`
			INSERT INTO audit_remarks (invoice_id, remark, operator, operator_role)
			VALUES (?, ?, ?, ?)
		`, id, req.AuditRemark, user.Username, string(user.Role))
		if err != nil {
			return utils.Error(c, 500, "记录审计备注失败")
		}
	}

	if err = tx.Commit(); err != nil {
		return utils.Error(c, 500, "提交失败")
	}

	return utils.Success(c, map[string]interface{}{
		"id":      id,
		"status":  targetStatus,
		"version": currentVersion + 1,
		"message": action + "成功",
	})
}

func ArchiveInvoice(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return utils.Unauthorized(c, "请先登录")
	}

	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		return utils.BadRequest(c, "无效的ID")
	}

	var req struct {
		Version     int    `json:"version"`
		AuditRemark string `json:"audit_remark"`
	}
	if err = c.Bind(&req); err != nil {
		return utils.BadRequest(c, "参数错误")
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return utils.Error(c, 500, "系统错误")
	}
	defer tx.Rollback()

	var currentStatus string
	var currentVersion int
	var currentHandler string
	var invoiceNo string
	var dueDate interface{}
	var verificationResult sql.NullString
	var entryConfirmation sql.NullString
	err = tx.QueryRow(`
		SELECT status, version, current_handler, invoice_no, due_date, verification_result, entry_confirmation
		FROM invoices WHERE id = ?
	`, id).Scan(&currentStatus, &currentVersion, &currentHandler, &invoiceNo, &dueDate, &verificationResult, &entryConfirmation)
	if err == sql.ErrNoRows {
		return utils.NotFound(c, "发票处理单不存在")
	}
	if err != nil {
		return utils.Error(c, 500, "查询失败")
	}

	if req.Version != currentVersion {
		return utils.Conflict(c, fmt.Sprintf("版本冲突，当前版本为 v%d，请刷新后重试", currentVersion))
	}

	if user.Role != models.RoleFinanceManager {
		return utils.Forbidden(c, "只有财务经理可以归档")
	}

	if currentStatus != string(models.StatusReviewPassed) {
		return utils.Conflict(c, fmt.Sprintf("当前状态为%s，无法归档", middleware.GetStatusDisplayName(models.InvoiceStatus(currentStatus))))
	}

	if currentHandler != user.Username {
		return utils.Forbidden(c, fmt.Sprintf("当前处理人为 %s，您无权操作", currentHandler))
	}

	dueTime := database.ParseTime(dueDate)
	if !dueTime.IsZero() && time.Now().After(dueTime) {
		return utils.Conflict(c, fmt.Sprintf("已逾期（截止日期：%s），请先到详情页补正后再推进", dueTime.Format("2006-01-02")))
	}

	if !verificationResult.Valid || verificationResult.String == "" || !entryConfirmation.Valid || entryConfirmation.String == "" {
		return utils.Conflict(c, "缺少必要证据：验真匹配结果或入账确认未填写，请先到详情页补录证据")
	}

	_, err = tx.Exec(`
		UPDATE invoices 
		SET status = ?, current_handler = '', version = version + 1, updated_at = CURRENT_TIMESTAMP,
		entry_confirmation = '已入账'
		WHERE id = ? AND version = ?
	`, string(models.StatusSynced), id, currentVersion)
	if err != nil {
		return utils.Error(c, 500, "更新失败")
	}

	_, err = tx.Exec(`
		INSERT INTO processing_records
		(invoice_id, action, operator, operator_role, from_status, to_status, result, audit_remark, version)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, id, "归档", user.Username, string(user.Role), currentStatus, string(models.StatusSynced),
		"财务共享中心-月底集中处理发票处理单系统归档完成", req.AuditRemark, currentVersion+1)
	if err != nil {
		return utils.Error(c, 500, "记录处理日志失败")
	}

	if req.AuditRemark != "" {
		_, err = tx.Exec(`
			INSERT INTO audit_remarks (invoice_id, remark, operator, operator_role)
			VALUES (?, ?, ?, ?)
		`, id, req.AuditRemark, user.Username, string(user.Role))
		if err != nil {
			return utils.Error(c, 500, "记录审计备注失败")
		}
	}

	if err = tx.Commit(); err != nil {
		return utils.Error(c, 500, "提交失败")
	}

	return utils.Success(c, map[string]interface{}{
		"id":      id,
		"status":  string(models.StatusSynced),
		"version": currentVersion + 1,
		"message": "归档成功",
	})
}

func ReturnInvoice(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return utils.Unauthorized(c, "请先登录")
	}

	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		return utils.BadRequest(c, "无效的ID")
	}

	var req struct {
		Version     int    `json:"version"`
		Reason      string `json:"reason"`
		AuditRemark string `json:"audit_remark"`
	}
	if err = c.Bind(&req); err != nil {
		return utils.BadRequest(c, "参数错误")
	}

	if req.Reason == "" {
		return utils.BadRequest(c, "退回原因不能为空")
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return utils.Error(c, 500, "系统错误")
	}
	defer tx.Rollback()

	var currentStatus string
	var currentVersion int
	var responsiblePerson string
	var currentHandler string
	err = tx.QueryRow(`
		SELECT status, version, responsible_person, current_handler
		FROM invoices WHERE id = ?
	`, id).Scan(&currentStatus, &currentVersion, &responsiblePerson, &currentHandler)
	if err == sql.ErrNoRows {
		return utils.NotFound(c, "发票处理单不存在")
	}
	if err != nil {
		return utils.Error(c, 500, "查询失败")
	}

	if req.Version != currentVersion {
		return utils.Conflict(c, "版本不匹配，请刷新后重试")
	}

	if currentHandler != user.Username {
		return utils.Forbidden(c, "您不是当前处理人，无法操作此单据")
	}

	canReturn := false
	if user.Role == models.RoleFinanceManager && currentStatus == string(models.StatusReviewPassed) {
		canReturn = true
	}
	if user.Role == models.RoleExpenseAccountant && (currentStatus == string(models.StatusPendingReview) || currentStatus == string(models.StatusMaterialsMissing)) {
		canReturn = true
	}

	if !canReturn {
		return utils.Forbidden(c, "当前角色或状态不允许退回操作")
	}

	_, err = tx.Exec(`
		UPDATE invoices 
		SET status = ?, current_handler = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP
		WHERE id = ? AND version = ?
	`, string(models.StatusReturned), responsiblePerson, id, currentVersion)
	if err != nil {
		return utils.Error(c, 500, "更新失败")
	}

	_, err = tx.Exec(`
		INSERT INTO processing_records
		(invoice_id, action, operator, operator_role, from_status, to_status, result, return_reason, audit_remark, version)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, id, "退回补正", user.Username, string(user.Role), currentStatus, string(models.StatusReturned),
		"退回补正", req.Reason, req.AuditRemark, currentVersion+1)
	if err != nil {
		return utils.Error(c, 500, "记录处理日志失败")
	}

	_, err = tx.Exec(`
		INSERT INTO exception_logs
		(invoice_id, exception_type, description, evidence, reported_by)
		VALUES (?, ?, ?, ?, ?)
	`, id, "退回补正", req.Reason, "操作人："+user.Name+"，角色："+middleware.GetRoleDisplayName(user.Role), user.Username)
	if err != nil {
	}

	if err = tx.Commit(); err != nil {
		return utils.Error(c, 500, "提交失败")
	}

	return utils.Success(c, map[string]interface{}{
		"id":      id,
		"status":  string(models.StatusReturned),
		"version": currentVersion + 1,
		"message": "退回成功",
	})
}

func ResubmitInvoice(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return utils.Unauthorized(c, "请先登录")
	}

	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		return utils.BadRequest(c, "无效的ID")
	}

	var req struct {
		Version     int      `json:"version"`
		Attachments []string `json:"attachments"`
		Remark      string   `json:"remark"`
	}
	if err = c.Bind(&req); err != nil {
		return utils.BadRequest(c, "参数错误")
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return utils.Error(c, 500, "系统错误")
	}
	defer tx.Rollback()

	var currentStatus string
	var currentVersion int
	var currentHandler string
	var responsiblePerson string
	err = tx.QueryRow(`
		SELECT status, version, current_handler, responsible_person
		FROM invoices WHERE id = ?
	`, id).Scan(&currentStatus, &currentVersion, &currentHandler, &responsiblePerson)
	if err == sql.ErrNoRows {
		return utils.NotFound(c, "发票处理单不存在")
	}
	if err != nil {
		return utils.Error(c, 500, "查询失败")
	}

	if req.Version != currentVersion {
		return utils.Conflict(c, "版本不匹配，请刷新后重试")
	}

	if user.Role != models.RoleReimbursementSpecialist {
		return utils.Forbidden(c, "只有报销专员可以重新提交")
	}

	if currentStatus != string(models.StatusReturned) && currentStatus != string(models.StatusMaterialsMissing) {
		return utils.Conflict(c, fmt.Sprintf("当前状态为%s，无法重新提交", middleware.GetStatusDisplayName(models.InvoiceStatus(currentStatus))))
	}

	if currentHandler != user.Username {
		return utils.Forbidden(c, "您不是当前处理人，无法操作此单据")
	}

	var newExceptionTags []string
	if currentStatus == string(models.StatusMaterialsMissing) {
		newExceptionTags = []string{}
	} else {
		newExceptionTags = []string{}
	}

	_, err = tx.Exec(`
		UPDATE invoices 
		SET status = ?, current_handler = ?, exception_tags = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP
		WHERE id = ? AND version = ?
	`, string(models.StatusPendingReview), "feiwu_lisi", database.ToJSONArray(newExceptionTags), id, currentVersion)
	if err != nil {
		return utils.Error(c, 500, "更新失败")
	}

	_, err = tx.Exec(`
		INSERT INTO processing_records
		(invoice_id, action, operator, operator_role, from_status, to_status, result, audit_remark, version)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, id, "重新提交", user.Username, string(user.Role), currentStatus, string(models.StatusPendingReview),
		"补录后重新提交审核", req.Remark, currentVersion+1)
	if err != nil {
		return utils.Error(c, 500, "记录处理日志失败")
	}

	if req.Remark != "" {
		_, err = tx.Exec(`
			INSERT INTO audit_remarks (invoice_id, remark, operator, operator_role)
			VALUES (?, ?, ?, ?)
		`, id, req.Remark, user.Username, string(user.Role))
		if err != nil {
			return utils.Error(c, 500, "记录审计备注失败")
		}
	}

	if err = tx.Commit(); err != nil {
		return utils.Error(c, 500, "提交失败")
	}

	return utils.Success(c, map[string]interface{}{
		"id":              id,
		"status":          string(models.StatusPendingReview),
		"version":         currentVersion + 1,
		"current_handler": "feiwu_lisi",
		"message":         "提交成功",
	})
}

func SupplementMaterials(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return utils.Unauthorized(c, "请先登录")
	}

	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		return utils.BadRequest(c, "无效的ID")
	}

	var req struct {
		Version            int      `json:"version"`
		Attachments        []string `json:"attachments"`
		VerificationResult string   `json:"verification_result"`
		EntryConfirmation  string   `json:"entry_confirmation"`
		Remark             string   `json:"remark"`
	}
	if err = c.Bind(&req); err != nil {
		return utils.BadRequest(c, "参数错误")
	}

	if len(req.Attachments) == 0 {
		return utils.BadRequest(c, "请至少补充一个附件")
	}

	result := ValidateInvoiceOperation(c, id, req.Version, "supplement", false)
	if !result.Valid {
		return utils.Conflict(c, result.Message)
	}

	inv := result.Invoice

	tx, err := database.DB.Begin()
	if err != nil {
		return utils.Error(c, 500, "系统错误")
	}
	defer tx.Rollback()

	for _, attName := range req.Attachments {
		_, err = tx.Exec(`
			INSERT INTO attachments (invoice_id, file_name, file_type, file_size, uploaded_by)
			VALUES (?, ?, ?, ?, ?)
		`, id, attName, "补录附件", 0, user.Username)
		if err != nil {
			return utils.Error(c, 500, "保存补录附件失败")
		}
	}

	newVerification := inv.VerificationResult
	if req.VerificationResult != "" {
		newVerification = req.VerificationResult
	}

	newEntry := inv.EntryConfirmation
	if req.EntryConfirmation != "" {
		newEntry = req.EntryConfirmation
	}

	newExceptionTags := inv.ExceptionTags
	hasMissingTag := false
	for i, tag := range newExceptionTags {
		if tag == "缺材料" || tag == "待补录" {
			newExceptionTags = append(newExceptionTags[:i], newExceptionTags[i+1:]...)
			hasMissingTag = true
			break
		}
	}
	_ = hasMissingTag

	var attachmentNames []string
	rows, _ := tx.Query(`SELECT file_name FROM attachments WHERE invoice_id = ?`, id)
	for rows.Next() {
		var name string
		rows.Scan(&name)
		attachmentNames = append(attachmentNames, name)
	}
	rows.Close()

	_, err = tx.Exec(`
		UPDATE invoices 
		SET verification_result = ?, entry_confirmation = ?, exception_tags = ?, 
		    version = version + 1, updated_at = CURRENT_TIMESTAMP
		WHERE id = ? AND version = ?
	`, newVerification, newEntry, database.ToJSONArray(newExceptionTags), id, req.Version)
	if err != nil {
		return utils.Error(c, 500, "更新失败")
	}

	resultMsg := "补录成功，来自财务共享中心-月底集中处理发票处理单系统"
	_, err = tx.Exec(`
		INSERT INTO processing_records
		(invoice_id, action, operator, operator_role, from_status, to_status, result, audit_remark, version)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
	`, id, "补录材料", user.Username, string(user.Role),
		inv.Status, inv.Status, resultMsg, req.Remark, req.Version+1)
	if err != nil {
		return utils.Error(c, 500, "记录处理日志失败")
	}

	if req.Remark != "" {
		_, err = tx.Exec(`
			INSERT INTO audit_remarks (invoice_id, remark, operator, operator_role)
			VALUES (?, ?, ?, ?)
		`, id, req.Remark, user.Username, string(user.Role))
		if err != nil {
			return utils.Error(c, 500, "记录审计备注失败")
		}
	}

	_, err = tx.Exec(`
		INSERT INTO exception_logs
		(invoice_id, exception_type, description, evidence, reported_by)
		VALUES (?, ?, ?, ?, ?)
	`, id, "材料补录", fmt.Sprintf("补充了 %d 个附件：%s", len(req.Attachments), strings.Join(req.Attachments, "、")),
		fmt.Sprintf("补录人：%s", user.Name), user.Username)
	if err != nil {
		return utils.Error(c, 500, "记录异常日志失败")
	}

	if err = tx.Commit(); err != nil {
		return utils.Error(c, 500, "提交失败")
	}

	var updatedAttachments []models.Attachment
	attRows, _ := database.DB.Query(`
		SELECT id, invoice_id, file_name, file_type, file_size, uploaded_by, uploaded_at
		FROM attachments WHERE invoice_id = ? ORDER BY id DESC
	`, id)
	for attRows.Next() {
		var att models.Attachment
		var uploadedAt interface{}
		attRows.Scan(&att.ID, &att.InvoiceID, &att.FileName, &att.FileType,
			&att.FileSize, &att.UploadedBy, &uploadedAt)
		att.UploadedAt = database.ParseTime(uploadedAt)
		updatedAttachments = append(updatedAttachments, att)
	}
	attRows.Close()

	var updatedRecords []models.ProcessingRecord
	recRows, _ := database.DB.Query(`
		SELECT id, invoice_id, action, operator, operator_role, from_status, to_status,
		result, return_reason, audit_remark, version, created_at
		FROM processing_records WHERE invoice_id = ? ORDER BY id DESC
	`, id)
	for recRows.Next() {
		var rec models.ProcessingRecord
		var createdAt interface{}
		recRows.Scan(&rec.ID, &rec.InvoiceID, &rec.Action, &rec.Operator,
			&rec.OperatorRole, &rec.FromStatus, &rec.ToStatus, &rec.Result,
			&rec.ReturnReason, &rec.AuditRemark, &rec.Version, &createdAt)
		rec.CreatedAt = database.ParseTime(createdAt)
		updatedRecords = append(updatedRecords, rec)
	}
	recRows.Close()

	var updatedRemarks []models.AuditRemark
	remarkRows, _ := database.DB.Query(`
		SELECT id, invoice_id, remark, operator, operator_role, created_at
		FROM audit_remarks WHERE invoice_id = ? ORDER BY id DESC
	`, id)
	for remarkRows.Next() {
		var remark models.AuditRemark
		var createdAt interface{}
		remarkRows.Scan(&remark.ID, &remark.InvoiceID, &remark.Remark,
			&remark.Operator, &remark.OperatorRole, &createdAt)
		remark.CreatedAt = database.ParseTime(createdAt)
		updatedRemarks = append(updatedRemarks, remark)
	}
	remarkRows.Close()

	return utils.Success(c, map[string]interface{}{
		"id":                 id,
		"status":             string(inv.Status),
		"version":            req.Version + 1,
		"current_handler":    inv.CurrentHandler,
		"message":            resultMsg,
		"attachments":        updatedAttachments,
		"processing_records": updatedRecords,
		"audit_remarks":      updatedRemarks,
	})
}

func BatchReview(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return utils.Unauthorized(c, "请先登录")
	}

	var req struct {
		Items  []struct {
			ID      int `json:"id"`
			Version int `json:"version"`
		} `json:"items"`
		Pass   bool   `json:"pass"`
		Reason string `json:"reason"`
	}
	if err := c.Bind(&req); err != nil {
		return utils.BadRequest(c, "参数错误")
	}

	if len(req.Items) == 0 {
		return utils.BadRequest(c, "请选择要处理的单据")
	}

	if user.Role != models.RoleExpenseAccountant && user.Role != models.RoleFinanceManager {
		return utils.Forbidden(c, "您没有批量处理权限")
	}

	action := "review"
	if user.Role == models.RoleFinanceManager && req.Pass {
		action = "archive"
	}
	if !req.Pass {
		action = "return"
	}
	requiredEvidence := req.Pass

	results := make([]models.BatchResult, 0, len(req.Items))

	for _, item := range req.Items {
		id := item.ID
		requestVersion := item.Version

		var inv models.Invoice
		var exceptionTagsJSON string
		var createdAt, updatedAt interface{}
		err := database.DB.QueryRow(`
			SELECT id, invoice_no, supplier_name, amount, invoice_date, status, priority,
			current_handler, responsible_person, due_date, exception_tags, tax_amount, total_amount,
			verification_result, entry_confirmation, version, created_at, updated_at
			FROM invoices WHERE id = ?
		`, id).Scan(
			&inv.ID, &inv.InvoiceNo, &inv.SupplierName, &inv.Amount, &inv.InvoiceDate,
			&inv.Status, &inv.Priority, &inv.CurrentHandler, &inv.ResponsiblePerson,
			&inv.DueDate, &exceptionTagsJSON, &inv.TaxAmount, &inv.TotalAmount,
			&inv.VerificationResult, &inv.EntryConfirmation, &inv.Version,
			&createdAt, &updatedAt,
		)

		if err == sql.ErrNoRows {
			results = append(results, models.BatchResult{
				InvoiceID: id, InvoiceNo: "未知", Success: false, Message: "发票处理单不存在",
			})
			continue
		}
		if err != nil {
			results = append(results, models.BatchResult{
				InvoiceID: id, InvoiceNo: "未知", Success: false, Message: "查询失败",
			})
			continue
		}

		inv.ExceptionTags = database.ParseJSONArray(exceptionTagsJSON)
		inv.CreatedAt = database.ParseTime(createdAt)
		inv.UpdatedAt = database.ParseTime(updatedAt)

		writeFailedLog := func(exceptionType, desc, evidence string) int64 {
			res, execErr := database.DB.Exec(`
				INSERT INTO exception_logs
				(invoice_id, exception_type, description, evidence, reported_by, created_at)
				VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
			`, id, exceptionType, desc, evidence, user.Username)
			if execErr != nil {
				return 0
			}
			lastId, _ := res.LastInsertId()
			return lastId
		}

		if requestVersion != inv.Version {
			msg := fmt.Sprintf("版本冲突，当前版本为 v%d，您提交的是 v%d，请刷新后重试", inv.Version, requestVersion)
			logId := writeFailedLog("版本冲突", msg, fmt.Sprintf("操作者：%s，提交版本 v%d，服务器版本 v%d",
				middleware.GetRoleDisplayName(user.Role), requestVersion, inv.Version))
			results = append(results, models.BatchResult{
				InvoiceID:        id,
				InvoiceNo:        inv.InvoiceNo,
				Success:          false,
				Message:          msg,
				ExceptionLogID:   logId,
				FailureType:      "版本冲突",
				SubmittedVersion: requestVersion,
				ServerVersion:    inv.Version,
			})
			continue
		}

		if inv.CurrentHandler != user.Username {
			msg := fmt.Sprintf("当前处理人为 %s，您无权操作", inv.CurrentHandler)
			logId := writeFailedLog("权限冲突", msg, fmt.Sprintf("操作者：%s", middleware.GetRoleDisplayName(user.Role)))
			results = append(results, models.BatchResult{
				InvoiceID:        id,
				InvoiceNo:        inv.InvoiceNo,
				Success:          false,
				Message:          msg,
				ExceptionLogID:   logId,
				FailureType:      "权限冲突",
				SubmittedVersion: requestVersion,
				ServerVersion:    inv.Version,
			})
			continue
		}

		if !middleware.IsValidTransitionAllowed(inv.Status, user.Role, action) {
			msg := fmt.Sprintf("状态为「%s」，%s无权执行此操作",
				middleware.GetStatusDisplayName(inv.Status),
				middleware.GetRoleDisplayName(user.Role))
			logId := writeFailedLog("状态冲突", msg, "")
			results = append(results, models.BatchResult{
				InvoiceID:        id,
				InvoiceNo:        inv.InvoiceNo,
				Success:          false,
				Message:          msg,
				ExceptionLogID:   logId,
				FailureType:      "状态冲突",
				SubmittedVersion: requestVersion,
				ServerVersion:    inv.Version,
			})
			continue
		}

		if action != "supplement" && action != "resubmit" {
			dueDate, dateErr := time.Parse("2006-01-02", inv.DueDate)
			if dateErr == nil {
				today := time.Now().Truncate(24 * time.Hour)
				dueDate = dueDate.Truncate(24 * time.Hour)
				if dueDate.Before(today) {
					msg := fmt.Sprintf("已逾期（截止日期：%s），请先到详情页补正后再推进", inv.DueDate)
					logId := writeFailedLog("逾期拦截", msg, fmt.Sprintf("操作者：%s", middleware.GetRoleDisplayName(user.Role)))
					results = append(results, models.BatchResult{
						InvoiceID:        id,
						InvoiceNo:        inv.InvoiceNo,
						Success:          false,
						Message:          msg,
						ExceptionLogID:   logId,
						FailureType:      "逾期拦截",
						SubmittedVersion: requestVersion,
						ServerVersion:    inv.Version,
					})
					continue
				}
			}
		}

		if requiredEvidence {
			if inv.VerificationResult == "" || inv.EntryConfirmation == "" {
				msg := "缺少必要证据：验真匹配结果或入账确认未填写，请先到详情页补录证据"
				logId := writeFailedLog("缺证据拦截", msg, fmt.Sprintf("验真匹配：%q，入账确认：%q",
					inv.VerificationResult, inv.EntryConfirmation))
				results = append(results, models.BatchResult{
					InvoiceID:        id,
					InvoiceNo:        inv.InvoiceNo,
					Success:          false,
					Message:          msg,
					ExceptionLogID:   logId,
					FailureType:      "缺证据拦截",
					SubmittedVersion: requestVersion,
					ServerVersion:    inv.Version,
				})
				continue
			}
		}

		if action == "return" && req.Reason == "" {
			results = append(results, models.BatchResult{
				InvoiceID: id, InvoiceNo: inv.InvoiceNo, Success: false, Message: "退回原因不能为空",
				FailureType: "参数错误",
			})
			continue
		}

		tx, txErr := database.DB.Begin()
		if txErr != nil {
			results = append(results, models.BatchResult{
				InvoiceID: id, InvoiceNo: inv.InvoiceNo, Success: false, Message: "系统错误",
				FailureType: "系统错误",
			})
			continue
		}

		var targetStatus string
		var actionName string
		var returnReason string
		var resultMsg string
		var nextHandler string

		if req.Pass {
			if user.Role == models.RoleExpenseAccountant {
				targetStatus = string(models.StatusReviewPassed)
				actionName = "审核通过"
				resultMsg = "批量审核通过"
				nextHandler = "caiwu_wangwu"
			} else if user.Role == models.RoleFinanceManager {
				targetStatus = string(models.StatusSynced)
				actionName = "归档"
				resultMsg = "财务共享中心-月底集中处理发票处理单系统批量归档"
				nextHandler = ""
			}
		} else {
			targetStatus = string(models.StatusReturned)
			actionName = "退回"
			returnReason = req.Reason
			resultMsg = "批量退回"
			nextHandler = inv.ResponsiblePerson
		}

		updateRes, updateErr := tx.Exec(`
			UPDATE invoices 
			SET status = ?, current_handler = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP
			WHERE id = ? AND version = ?
		`, targetStatus, nextHandler, id, inv.Version)

		if updateErr != nil {
			tx.Rollback()
			msg := "版本冲突或更新失败"
			logId := writeFailedLog("更新失败", msg, updateErr.Error())
			results = append(results, models.BatchResult{
				InvoiceID:        id,
				InvoiceNo:        inv.InvoiceNo,
				Success:          false,
				Message:          msg,
				ExceptionLogID:   logId,
				FailureType:      "更新失败",
				SubmittedVersion: requestVersion,
				ServerVersion:    inv.Version,
			})
			continue
		}

		rowsAffected, _ := updateRes.RowsAffected()
		if rowsAffected == 0 {
			tx.Rollback()
			msg := fmt.Sprintf("版本冲突，当前版本已变更，请刷新后重试")
			logId := writeFailedLog("版本冲突", msg, fmt.Sprintf("提交版本 v%d 已过期", inv.Version))
			results = append(results, models.BatchResult{
				InvoiceID:        id,
				InvoiceNo:        inv.InvoiceNo,
				Success:          false,
				Message:          msg,
				ExceptionLogID:   logId,
				FailureType:      "版本冲突",
				SubmittedVersion: requestVersion,
				ServerVersion:    inv.Version,
			})
			continue
		}

		_, recordErr := tx.Exec(`
			INSERT INTO processing_records
			(invoice_id, action, operator, operator_role, from_status, to_status, result, return_reason, version)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, id, actionName, user.Username, string(user.Role), inv.Status, targetStatus,
			resultMsg, returnReason, inv.Version+1)

		if recordErr != nil {
			tx.Rollback()
			results = append(results, models.BatchResult{
				InvoiceID: id, InvoiceNo: inv.InvoiceNo, Success: false, Message: "记录处理日志失败",
				FailureType: "系统错误",
			})
			continue
		}

		if commitErr := tx.Commit(); commitErr != nil {
			results = append(results, models.BatchResult{
				InvoiceID: id, InvoiceNo: inv.InvoiceNo, Success: false, Message: "提交失败",
				FailureType: "系统错误",
			})
		} else {
			results = append(results, models.BatchResult{
				InvoiceID:   id,
				InvoiceNo:   inv.InvoiceNo,
				Success:     true,
				Message:     actionName + "成功",
				NewStatus:   targetStatus,
				NewVersion:  inv.Version + 1,
				NewHandler:  nextHandler,
			})
		}
	}

	return utils.Success(c, map[string]interface{}{
		"total":   len(results),
		"success": countSuccess(results),
		"failed":  countFailed(results),
		"results": results,
	})
}

func countSuccess(results []models.BatchResult) int {
	count := 0
	for _, r := range results {
		if r.Success {
			count++
		}
	}
	return count
}

func countFailed(results []models.BatchResult) int {
	count := 0
	for _, r := range results {
		if !r.Success {
			count++
		}
	}
	return count
}

func GetDueWarning(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return utils.Unauthorized(c, "请先登录")
	}

	today := time.Now()
	approachingDate := today.AddDate(0, 0, 3)

	normalQuery := `
		SELECT id, invoice_no, supplier_name, amount, status, priority,
		current_handler, responsible_person, due_date, exception_tags, version
		FROM invoices WHERE due_date > ? AND status != 'synced'
		ORDER BY due_date ASC
	`
	approachingQuery := `
		SELECT id, invoice_no, supplier_name, amount, status, priority,
		current_handler, responsible_person, due_date, exception_tags, version
		FROM invoices WHERE due_date <= ? AND due_date >= ? AND status != 'synced'
		ORDER BY due_date ASC
	`
	overdueQuery := `
		SELECT id, invoice_no, supplier_name, amount, status, priority,
		current_handler, responsible_person, due_date, exception_tags, version
		FROM invoices WHERE due_date < ? AND status != 'synced'
		ORDER BY due_date ASC
	`

	normalInvoices := queryInvoicesForWarning(normalQuery, approachingDate.Format("2006-01-02"))
	approachingInvoices := queryInvoicesForWarning(approachingQuery, approachingDate.Format("2006-01-02"), today.Format("2006-01-02"))
	overdueInvoices := queryInvoicesForWarning(overdueQuery, today.Format("2006-01-02"))

	return utils.Success(c, map[string]interface{}{
		"normal":      normalInvoices,
		"approaching": approachingInvoices,
		"overdue":     overdueInvoices,
		"stats": map[string]int{
			"normal":      len(normalInvoices),
			"approaching": len(approachingInvoices),
			"overdue":     len(overdueInvoices),
		},
	})
}

func queryInvoicesForWarning(query string, args ...interface{}) []models.Invoice {
	rows, err := database.DB.Query(query, args...)
	if err != nil {
		return []models.Invoice{}
	}
	defer rows.Close()

	var invoices []models.Invoice
	for rows.Next() {
		var inv models.Invoice
		var exceptionTagsJSON string
		err := rows.Scan(
			&inv.ID, &inv.InvoiceNo, &inv.SupplierName, &inv.Amount,
			&inv.Status, &inv.Priority, &inv.CurrentHandler, &inv.ResponsiblePerson,
			&inv.DueDate, &exceptionTagsJSON, &inv.Version,
		)
		if err != nil {
			continue
		}
		inv.ExceptionTags = database.ParseJSONArray(exceptionTagsJSON)
		invoices = append(invoices, inv)
	}
	if invoices == nil {
		invoices = []models.Invoice{}
	}
	return invoices
}

func AddAuditRemark(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return utils.Unauthorized(c, "请先登录")
	}

	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		return utils.BadRequest(c, "无效的ID")
	}

	var req struct {
		Remark string `json:"remark"`
	}
	if err = c.Bind(&req); err != nil {
		return utils.BadRequest(c, "参数错误")
	}

	if strings.TrimSpace(req.Remark) == "" {
		return utils.BadRequest(c, "备注内容不能为空")
	}

	_, err = database.DB.Exec(`
		INSERT INTO audit_remarks (invoice_id, remark, operator, operator_role)
		VALUES (?, ?, ?, ?)
	`, id, req.Remark, user.Username, string(user.Role))
	if err != nil {
		return utils.Error(c, 500, "添加备注失败")
	}

	return utils.Success(c, map[string]string{
		"message": "添加成功",
	})
}

func GetStatistics(c echo.Context) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return utils.Unauthorized(c, "请先登录")
	}

	stats := make(map[string]interface{})

	statusCounts := make(map[string]int)
	rows, err := database.DB.Query(`
		SELECT status, COUNT(*) as count FROM invoices GROUP BY status
	`)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var status string
			var count int
			if err := rows.Scan(&status, &count); err == nil {
				statusCounts[status] = count
			}
		}
	}
	stats["by_status"] = statusCounts

	today := time.Now().Format("2006-01-02")
	var overdueCount int
	database.DB.QueryRow(`
		SELECT COUNT(*) FROM invoices WHERE due_date < ? AND status != 'synced'
	`, today).Scan(&overdueCount)
	stats["overdue_count"] = overdueCount

	var myTaskCount int
	database.DB.QueryRow(`
		SELECT COUNT(*) FROM invoices WHERE current_handler = ? AND status != 'synced'
	`, user.Username).Scan(&myTaskCount)
	stats["my_task_count"] = myTaskCount

	var totalCount int
	database.DB.QueryRow("SELECT COUNT(*) FROM invoices").Scan(&totalCount)
	stats["total_count"] = totalCount

	return utils.Success(c, stats)
}
