package handlers

import (
	"fmt"
	"net/http"
	"time"
	"trae-123/backend/database"
	"trae-123/backend/middleware"
	"trae-123/backend/models"
	"trae-123/backend/seed"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func saveAuditNote(orderID uint, exceptionType string, operator string, operatorRole models.UserRole, content string, version int) {
	auditNote := models.AuditNote{
		OrderID:       orderID,
		ExceptionType: exceptionType,
		Operator:      operator,
		OperatorRole:  operatorRole,
		Content:       content,
		Version:       version,
	}
	database.DB.Create(&auditNote)
}

func GetAllProcessRecords(c *gin.Context) {
	var query models.ProcessRecordQuery
	if err := c.ShouldBindQuery(&query); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误"})
		return
	}

	dbQuery := database.DB.Model(&models.ProcessRecord{})

	if query.Action != "" {
		dbQuery = dbQuery.Where("action = ?", query.Action)
	}

	if query.Role != "" {
		dbQuery = dbQuery.Where("operator_role = ?", query.Role)
	}

	if query.OrderID > 0 {
		dbQuery = dbQuery.Where("order_id = ?", query.OrderID)
	}

	var total int64
	dbQuery.Count(&total)

	var records []models.ProcessRecord
	offset := (query.Page - 1) * query.PageSize
	dbQuery.Order("created_at DESC").Offset(offset).Limit(query.PageSize).Find(&records)

	type RecordWithOrderNo struct {
		models.ProcessRecord
		OrderNo      string `json:"order_no"`
		CustomerName string `json:"customer_name"`
	}

	result := make([]RecordWithOrderNo, len(records))
	for i, record := range records {
		var order models.InvestmentAdvisoryOrder
		database.DB.Select("order_no, customer_name").First(&order, record.OrderID)
		result[i] = RecordWithOrderNo{
			ProcessRecord: record,
			OrderNo:       order.OrderNo,
			CustomerName:  order.CustomerName,
		}
	}

	c.JSON(http.StatusOK, models.PaginatedResponse{
		List:     result,
		Total:    total,
		Page:     query.Page,
		PageSize: query.PageSize,
	})
}

func GetOrderList(c *gin.Context) {
	var query models.OrderListQuery
	if err := c.ShouldBindQuery(&query); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "参数错误"})
		return
	}

	_, username, _ := middleware.GetCurrentUser(c)

	seed.UpdateOverdueStatus(database.DB)

	dbQuery := database.DB.Model(&models.InvestmentAdvisoryOrder{})

	if query.Status != "" {
		dbQuery = dbQuery.Where("status = ?", query.Status)
	}

	if query.Role != "" {
		switch models.UserRole(query.Role) {
		case models.RoleAdvisor:
			dbQuery = dbQuery.Where("advisor = ?", username)
		case models.RoleCompliance:
			dbQuery = dbQuery.Where("compliance = ? OR (status = ? AND compliance = '')", username, models.StatusUnderReview)
		case models.RoleManager:
			dbQuery = dbQuery.Where("manager = ? OR (status = ? AND manager = '')", username, models.StatusUnderReview)
		}
	}

	if query.Warning != "" {
		now := time.Now()
		switch query.Warning {
		case models.WarningOverdue:
			dbQuery = dbQuery.Where("is_overdue = ? OR due_date < ?", true, now)
		case models.WarningApproaching:
			threeDaysLater := now.AddDate(0, 0, 3)
			dbQuery = dbQuery.Where("is_overdue = ? AND due_date >= ? AND due_date <= ?", false, now, threeDaysLater)
		case models.WarningNormal:
			threeDaysLater := now.AddDate(0, 0, 3)
			dbQuery = dbQuery.Where("is_overdue = ? AND due_date > ?", false, threeDaysLater)
		}
	}

	if query.Keyword != "" {
		keyword := "%" + query.Keyword + "%"
		dbQuery = dbQuery.Where("order_no LIKE ? OR customer_name LIKE ? OR customer_account LIKE ? OR product_name LIKE ?",
			keyword, keyword, keyword, keyword)
	}

	var total int64
	dbQuery.Count(&total)

	var orders []models.InvestmentAdvisoryOrder
	offset := (query.Page - 1) * query.PageSize
	dbQuery.Order("created_at DESC").Offset(offset).Limit(query.PageSize).Find(&orders)

	result := make([]gin.H, len(orders))
	for i, order := range orders {
		warningLevel := seed.GetWarningLevel(order.DueDate, order.IsOverdue)
		result[i] = gin.H{
			"id":                    order.ID,
			"order_no":              order.OrderNo,
			"customer_name":         order.CustomerName,
			"customer_account":      order.CustomerAccount,
			"product_name":          order.ProductName,
			"service_type":          order.ServiceType,
			"status":                order.Status,
			"current_handler":       order.CurrentHandler,
			"advisor":               order.Advisor,
			"compliance":            order.Compliance,
			"manager":               order.Manager,
			"version":               order.Version,
			"due_date":              order.DueDate,
			"is_overdue":            order.IsOverdue,
			"has_required_evidence": order.HasRequiredEvidence,
			"warning_level":         warningLevel,
			"remark":                order.Remark,
			"created_at":            order.CreatedAt,
			"updated_at":            order.UpdatedAt,
		}
	}

	c.JSON(http.StatusOK, models.PaginatedResponse{
		List:     result,
		Total:    total,
		Page:     query.Page,
		PageSize: query.PageSize,
	})
}

func GetOrderDetail(c *gin.Context) {
	id := c.Param("id")

	var order models.InvestmentAdvisoryOrder
	if err := database.DB.First(&order, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "服务单不存在"})
		return
	}

	var attachments []models.Attachment
	database.DB.Where("order_id = ?", order.ID).Find(&attachments)

	var processRecords []models.ProcessRecord
	database.DB.Where("order_id = ?", order.ID).Order("created_at DESC").Find(&processRecords)

	var auditNotes []models.AuditNote
	database.DB.Where("order_id = ?", order.ID).Order("created_at DESC").Find(&auditNotes)

	var exceptionReasons []models.ExceptionReason
	database.DB.Where("order_id = ?", order.ID).Order("created_at DESC").Find(&exceptionReasons)

	warningLevel := seed.GetWarningLevel(order.DueDate, order.IsOverdue)

	c.JSON(http.StatusOK, gin.H{
		"order":             order,
		"attachments":       attachments,
		"process_records":   processRecords,
		"audit_notes":       auditNotes,
		"exception_reasons": exceptionReasons,
		"warning_level":     warningLevel,
	})
}

func CreateOrder(c *gin.Context) {
	var req models.CreateOrderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误"})
		return
	}

	_, username, role := middleware.GetCurrentUser(c)

	if role != models.RoleAdvisor {
		c.JSON(http.StatusForbidden, gin.H{"error": "只有理财顾问可以创建投顾服务单"})
		return
	}

	order := models.InvestmentAdvisoryOrder{
		OrderNo:             seed.GenerateOrderNo(),
		CustomerName:        req.CustomerName,
		CustomerAccount:     req.CustomerAccount,
		ProductName:         req.ProductName,
		ServiceType:         req.ServiceType,
		Status:              models.StatusPendingSupplement,
		CurrentHandler:      username,
		Advisor:             username,
		Version:             1,
		DueDate:             req.DueDate,
		IsOverdue:           false,
		HasRequiredEvidence: false,
		Remark:              req.Remark,
	}

	tx := database.DB.Begin()

	if err := tx.Create(&order).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建服务单失败"})
		return
	}

	processRecord := models.ProcessRecord{
		OrderID:      order.ID,
		FromStatus:   "",
		ToStatus:     models.StatusPendingSupplement,
		Action:       "创建",
		Operator:     username,
		OperatorRole: role,
		Remark:       "理财顾问创建投顾服务单",
		IsSupplement: false,
		IsReturn:     false,
	}
	if err := tx.Create(&processRecord).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建处理记录失败"})
		return
	}

	tx.Commit()

	c.JSON(http.StatusOK, gin.H{
		"message": "创建成功",
		"order":   order,
	})
}

func ProcessOrder(c *gin.Context) {
	var req models.ProcessOrderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误"})
		return
	}

	_, username, role := middleware.GetCurrentUser(c)

	result := processSingleOrder(req.OrderID, req.Version, req.Action, req.Remark, req.HasEvidence, username, role)

	if result.Success {
		c.JSON(http.StatusOK, gin.H{
			"success": true,
			"message": result.Message,
		})
	} else {
		c.JSON(http.StatusBadRequest, gin.H{
			"success": false,
			"message": result.Message,
		})
	}
}

func BatchProcessOrders(c *gin.Context) {
	var req models.BatchProcessRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误"})
		return
	}

	_, username, role := middleware.GetCurrentUser(c)

	results := make([]models.BatchResult, 0, len(req.OrderIDs))

	for _, orderID := range req.OrderIDs {
		result := processSingleOrder(orderID, 0, req.Action, req.Remark, nil, username, role)
		results = append(results, models.BatchResult{
			OrderID: orderID,
			Success: result.Success,
			Message: result.Message,
		})
	}

	successCount := 0
	failCount := 0
	for _, r := range results {
		if r.Success {
			successCount++
		} else {
			failCount++
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"results":       results,
		"total":         len(req.OrderIDs),
		"success_count": successCount,
		"fail_count":    failCount,
	})
}

func processSingleOrder(orderID uint, reqVersion int, action string, remark string, hasEvidence *bool, username string, role models.UserRole) *models.BatchResult {
	tx := database.DB.Begin()
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
		}
	}()

	var order models.InvestmentAdvisoryOrder
	if err := tx.First(&order, orderID).Error; err != nil {
		tx.Rollback()
		return &models.BatchResult{OrderID: orderID, Success: false, Message: "服务单不存在"}
	}

	if order.Status == models.StatusCompleted {
		tx.Rollback()
		return &models.BatchResult{OrderID: orderID, Success: false, Message: "服务单已办结，无法操作"}
	}

	if reqVersion > 0 && reqVersion != order.Version {
		content := fmt.Sprintf("版本冲突：提交版本%d与当前版本%d不一致，操作被拦截", reqVersion, order.Version)
		saveAuditNote(orderID, "version_conflict", username, role, content, order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: orderID, Success: false, Message: "版本冲突，请刷新后重试"}
	}

	switch action {
	case "submit_review":
		return processSubmitReview(tx, &order, remark, hasEvidence, username, role)
	case "return_supplement":
		return processReturnSupplement(tx, &order, remark, username, role)
	case "compliance_pass":
		return processCompliancePass(tx, &order, remark, username, role)
	case "compliance_return":
		return processComplianceReturn(tx, &order, remark, username, role)
	case "manager_pass":
		return processManagerPass(tx, &order, remark, username, role)
	case "manager_return":
		return processManagerReturn(tx, &order, remark, username, role)
	case "supplement_evidence":
		return processSupplementEvidence(tx, &order, remark, username, role)
	default:
		tx.Rollback()
		return &models.BatchResult{OrderID: orderID, Success: false, Message: "未知操作类型"}
	}
}

func processSubmitReview(tx *gorm.DB, order *models.InvestmentAdvisoryOrder, remark string, hasEvidence *bool, username string, role models.UserRole) *models.BatchResult {
	if role != models.RoleAdvisor {
		saveAuditNote(order.ID, "unauthorized", username, role, "越权操作：非理财顾问尝试提交复核", order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "只有理财顾问可以提交复核"}
	}

	if order.Advisor != username {
		saveAuditNote(order.ID, "unauthorized", username, role, "越权操作：不是当前单据的理财顾问", order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "您不是该单据的理财顾问，无权操作"}
	}

	if order.Status != models.StatusPendingSupplement {
		saveAuditNote(order.ID, "status_conflict", username, role, "状态冲突：当前状态为"+string(order.Status)+"，无法提交复核", order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "当前状态不支持提交复核操作"}
	}

	if hasEvidence != nil && *hasEvidence {
		order.HasRequiredEvidence = true
	}

	if !order.HasRequiredEvidence {
		saveAuditNote(order.ID, "missing_evidence", username, role, "缺少必填证据，提交被拦截", order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "缺少必填证据材料，请先上传证据后再提交"}
	}

	fromStatus := order.Status
	order.Status = models.StatusUnderReview
	order.CurrentHandler = ""
	order.Version++
	order.Compliance = ""

	if err := tx.Save(order).Error; err != nil {
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "更新服务单状态失败"}
	}

	processRecord := models.ProcessRecord{
		OrderID:      order.ID,
		FromStatus:   fromStatus,
		ToStatus:     models.StatusUnderReview,
		Action:       "提交复核",
		Operator:     username,
		OperatorRole: role,
		Remark:       remark,
		IsSupplement: false,
		IsReturn:     false,
	}
	tx.Create(&processRecord)

	tx.Commit()
	return &models.BatchResult{OrderID: order.ID, Success: true, Message: "提交复核成功"}
}

func processReturnSupplement(tx *gorm.DB, order *models.InvestmentAdvisoryOrder, remark string, username string, role models.UserRole) *models.BatchResult {
	if role != models.RoleCompliance {
		saveAuditNote(order.ID, "unauthorized", username, role, "越权操作：非合规专员尝试退回补正", order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "只有合规专员可以退回补正"}
	}

	if order.Status != models.StatusUnderReview {
		saveAuditNote(order.ID, "status_conflict", username, role, "状态冲突：当前状态为"+string(order.Status)+"，无法退回补正", order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "当前状态不支持退回补正操作"}
	}

	if order.Compliance != "" && order.Compliance != username {
		saveAuditNote(order.ID, "handler_conflict", username, role, "处理人冲突：当前处理人是"+order.Compliance, order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "该单据已由其他合规专员处理，您无权操作"}
	}

	fromStatus := order.Status
	order.Status = models.StatusPendingSupplement
	order.CurrentHandler = order.Advisor
	order.Version++

	if err := tx.Save(order).Error; err != nil {
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "更新服务单状态失败"}
	}

	exceptionReason := models.ExceptionReason{
		OrderID:    order.ID,
		ReasonType: "return_supplement",
		Reason:     remark,
		ReportedBy: username,
		IsResolved: false,
	}
	tx.Create(&exceptionReason)

	processRecord := models.ProcessRecord{
		OrderID:      order.ID,
		FromStatus:   fromStatus,
		ToStatus:     models.StatusPendingSupplement,
		Action:       "退回补正",
		Operator:     username,
		OperatorRole: role,
		Remark:       remark,
		IsSupplement: false,
		IsReturn:     true,
	}
	tx.Create(&processRecord)

	saveAuditNote(order.ID, "return_supplement", username, role, "合规专员退回补正："+remark, order.Version)

	tx.Commit()
	return &models.BatchResult{OrderID: order.ID, Success: true, Message: "退回补正成功"}
}

func processCompliancePass(tx *gorm.DB, order *models.InvestmentAdvisoryOrder, remark string, username string, role models.UserRole) *models.BatchResult {
	if role != models.RoleCompliance {
		saveAuditNote(order.ID, "unauthorized", username, role, "越权操作：非合规专员尝试通过审查", order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "只有合规专员可以执行合规通过操作"}
	}

	if order.Status != models.StatusUnderReview {
		saveAuditNote(order.ID, "status_conflict", username, role, "状态冲突：当前状态为"+string(order.Status)+"，无法执行合规通过", order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "当前状态不支持合规通过操作"}
	}

	if order.Compliance != "" && order.Compliance != username {
		saveAuditNote(order.ID, "handler_conflict", username, role, "处理人冲突：当前处理人是"+order.Compliance, order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "该单据已由其他合规专员处理，您无权操作"}
	}

	if !order.HasRequiredEvidence {
		saveAuditNote(order.ID, "missing_evidence", username, role, "缺少必填证据，合规通过被拦截", order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "缺少必填证据材料，无法通过合规审查"}
	}

	fromStatus := order.Status
	order.Compliance = username
	order.CurrentHandler = ""
	order.Version++
	order.Manager = ""

	if err := tx.Save(order).Error; err != nil {
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "更新服务单状态失败"}
	}

	processRecord := models.ProcessRecord{
		OrderID:      order.ID,
		FromStatus:   fromStatus,
		ToStatus:     models.StatusUnderReview,
		Action:       "合规通过",
		Operator:     username,
		OperatorRole: role,
		Remark:       remark,
		IsSupplement: false,
		IsReturn:     false,
	}
	tx.Create(&processRecord)

	tx.Commit()
	return &models.BatchResult{OrderID: order.ID, Success: true, Message: "合规审查通过，已提交经理复核"}
}

func processComplianceReturn(tx *gorm.DB, order *models.InvestmentAdvisoryOrder, remark string, username string, role models.UserRole) *models.BatchResult {
	return processReturnSupplement(tx, order, remark, username, role)
}

func processManagerPass(tx *gorm.DB, order *models.InvestmentAdvisoryOrder, remark string, username string, role models.UserRole) *models.BatchResult {
	if role != models.RoleManager {
		saveAuditNote(order.ID, "unauthorized", username, role, "越权操作：非经理尝试办结", order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "只有营业部经理可以执行办结操作"}
	}

	if order.Status != models.StatusUnderReview {
		saveAuditNote(order.ID, "status_conflict", username, role, "状态冲突：当前状态为"+string(order.Status)+"，无法办结", order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "当前状态不支持办结操作"}
	}

	if order.Compliance == "" {
		saveAuditNote(order.ID, "status_conflict", username, role, "流程错误：尚未经过合规审查", order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "该单据尚未经过合规审查，无法直接办结"}
	}

	if order.Manager != "" && order.Manager != username {
		saveAuditNote(order.ID, "handler_conflict", username, role, "处理人冲突：当前经理是"+order.Manager, order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "该单据已由其他经理处理，您无权操作"}
	}

	if !order.HasRequiredEvidence {
		saveAuditNote(order.ID, "missing_evidence", username, role, "缺少必填证据，办结被拦截", order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "缺少必填证据材料，无法办结"}
	}

	fromStatus := order.Status
	order.Status = models.StatusCompleted
	order.Manager = username
	order.ServiceNode = models.NodeFollowup
	order.CurrentHandler = order.Advisor
	order.FollowupStatus = "pending"
	order.Version++

	var unresolvedExceptions []models.ExceptionReason
	tx.Where("order_id = ? AND is_resolved = ?", order.ID, false).Find(&unresolvedExceptions)
	for _, e := range unresolvedExceptions {
		now := time.Now()
		e.IsResolved = true
		e.ResolvedAt = &now
		tx.Save(&e)
	}

	if err := tx.Save(order).Error; err != nil {
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "更新服务单状态失败"}
	}

	processRecord := models.ProcessRecord{
		OrderID:      order.ID,
		FromStatus:   fromStatus,
		ToStatus:     models.StatusCompleted,
		Action:       "经理办结",
		Operator:     username,
		OperatorRole: role,
		Remark:       remark + "，已交接给理财顾问进行回访确认",
		IsSupplement: false,
		IsReturn:     false,
	}
	tx.Create(&processRecord)

	saveAuditNote(order.ID, "manager_pass_to_followup", username, role,
		"经理办结完成，进入回访确认节点，CurrentHandler 切换为 "+order.Advisor, order.Version)

	tx.Commit()
	return &models.BatchResult{OrderID: order.ID, Success: true, Message: "经理复核通过，服务单已办结，已进入回访确认节点"}
}

func processManagerReturn(tx *gorm.DB, order *models.InvestmentAdvisoryOrder, remark string, username string, role models.UserRole) *models.BatchResult {
	if role != models.RoleManager {
		saveAuditNote(order.ID, "unauthorized", username, role, "越权操作：非经理尝试退回", order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "只有营业部经理可以执行退回操作"}
	}

	if order.Status != models.StatusUnderReview {
		saveAuditNote(order.ID, "status_conflict", username, role, "状态冲突：当前状态为"+string(order.Status)+"，无法退回", order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "当前状态不支持退回操作"}
	}

	if order.Manager != "" && order.Manager != username {
		saveAuditNote(order.ID, "handler_conflict", username, role, "处理人冲突：当前经理是"+order.Manager, order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "该单据已由其他经理处理，您无权操作"}
	}

	fromStatus := order.Status
	order.Status = models.StatusUnderReview
	order.CurrentHandler = order.Compliance
	order.Manager = ""
	order.Version++

	if err := tx.Save(order).Error; err != nil {
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "更新服务单状态失败"}
	}

	exceptionReason := models.ExceptionReason{
		OrderID:    order.ID,
		ReasonType: "manager_return",
		Reason:     remark,
		ReportedBy: username,
		IsResolved: false,
	}
	tx.Create(&exceptionReason)

	processRecord := models.ProcessRecord{
		OrderID:      order.ID,
		FromStatus:   fromStatus,
		ToStatus:     models.StatusUnderReview,
		Action:       "经理退回",
		Operator:     username,
		OperatorRole: role,
		Remark:       remark,
		IsSupplement: false,
		IsReturn:     true,
	}
	tx.Create(&processRecord)

	saveAuditNote(order.ID, "manager_return", username, role, "经理退回合规重审："+remark, order.Version)

	tx.Commit()
	return &models.BatchResult{OrderID: order.ID, Success: true, Message: "已退回合规专员重审"}
}

func processSupplementEvidence(tx *gorm.DB, order *models.InvestmentAdvisoryOrder, remark string, username string, role models.UserRole) *models.BatchResult {
	if role != models.RoleAdvisor {
		saveAuditNote(order.ID, "unauthorized", username, role, "越权操作：非理财顾问尝试补正材料", order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "只有理财顾问可以补正材料"}
	}

	if order.Advisor != username {
		saveAuditNote(order.ID, "unauthorized", username, role, "越权操作：不是当前单据的理财顾问", order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "您不是该单据的理财顾问，无权操作"}
	}

	if order.Status != models.StatusPendingSupplement {
		saveAuditNote(order.ID, "status_conflict", username, role, "状态冲突：当前状态为"+string(order.Status)+"，无法补正", order.Version)
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "当前状态不支持补正操作"}
	}

	order.HasRequiredEvidence = true
	order.Version++

	if err := tx.Save(order).Error; err != nil {
		tx.Rollback()
		return &models.BatchResult{OrderID: order.ID, Success: false, Message: "更新服务单状态失败"}
	}

	processRecord := models.ProcessRecord{
		OrderID:      order.ID,
		FromStatus:   order.Status,
		ToStatus:     order.Status,
		Action:       "补正材料",
		Operator:     username,
		OperatorRole: role,
		Remark:       remark,
		IsSupplement: true,
		IsReturn:     false,
	}
	tx.Create(&processRecord)

	tx.Commit()
	return &models.BatchResult{OrderID: order.ID, Success: true, Message: "材料补正成功"}
}

func ProcessNode(c *gin.Context) {
	var req models.NodeProcessRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "请求参数错误"})
		return
	}

	_, username, role := middleware.GetCurrentUser(c)

	var order models.InvestmentAdvisoryOrder
	if err := database.DB.First(&order, req.OrderID).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "服务单不存在"})
		return
	}

	if order.Status != models.StatusCompleted {
		saveAuditNote(order.ID, "status_conflict", username, role, "节点操作拦截：服务单未办结，当前状态为"+string(order.Status), order.Version)
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "服务单未办结，无法进行节点操作"})
		return
	}

	if req.Version != order.Version {
		content := fmt.Sprintf("版本冲突：提交版本%d与当前版本%d不一致，节点操作被拦截", req.Version, order.Version)
		saveAuditNote(order.ID, "version_conflict", username, role, content, order.Version)
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "版本冲突，请刷新后重试"})
		return
	}

	if !order.HasRequiredEvidence {
		saveAuditNote(order.ID, "missing_evidence", username, role, "节点操作拦截：缺少必填证据材料", order.Version)
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "缺少必填证据材料，无法进行节点操作"})
		return
	}

	if req.Result != "completed" {
		saveAuditNote(order.ID, "status_conflict", username, role, "节点操作拦截：节点结果必须为 completed，实际为"+req.Result, order.Version)
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "节点操作结果必须标记为已完成(completed)"})
		return
	}

	followupDone := order.FollowupStatus == "completed"
	archiveDone := order.ArchiveStatus == "completed"

	switch req.Node {
	case models.NodeFollowup:
		if followupDone {
			saveAuditNote(order.ID, "status_conflict", username, role, "节点操作拦截：回访确认已完成，无需重复操作", order.Version)
			c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "回访确认已完成"})
			return
		}

		if order.ServiceNode != "" && order.ServiceNode != models.NodeFollowup {
			content := fmt.Sprintf("节点顺序冲突：当前服务节点为%s，请求节点为%s", order.ServiceNode, req.Node)
			saveAuditNote(order.ID, "status_conflict", username, role, content, order.Version)
			c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "当前服务节点不匹配，无法进行回访确认"})
			return
		}

		if role != models.RoleAdvisor {
			saveAuditNote(order.ID, "unauthorized", username, role, "越权操作：非理财顾问尝试进行回访确认", order.Version)
			c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "只有理财顾问可以进行回访确认"})
			return
		}

		if order.CurrentHandler != "" && order.CurrentHandler != username {
			saveAuditNote(order.ID, "handler_conflict", username, role,
				"当前处理人冲突：节点当前处理人应为"+order.CurrentHandler+"，实际为"+username, order.Version)
			c.JSON(http.StatusBadRequest, gin.H{"success": false,
				"message": "当前节点的处理人是 " + order.CurrentHandler + "，请由该处理人进行回访确认"})
			return
		}

		if order.Advisor != "" && order.Advisor != username {
			saveAuditNote(order.ID, "handler_conflict", username, role, "处理人冲突：回访确认操作人应为"+order.Advisor, order.Version)
			c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "您不是该服务单的理财顾问，无权进行回访确认"})
			return
		}

	case models.NodeArchive:
		if archiveDone {
			saveAuditNote(order.ID, "status_conflict", username, role, "节点操作拦截：留痕归档已完成，无需重复操作", order.Version)
			c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "留痕归档已完成"})
			return
		}

		if !followupDone {
			saveAuditNote(order.ID, "status_conflict", username, role, "节点顺序冲突：跳过回访确认直接尝试归档", order.Version)
			c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "请先完成回访确认后再进行归档"})
			return
		}

		if order.ServiceNode != "" && order.ServiceNode != models.NodeArchive {
			content := fmt.Sprintf("节点顺序冲突：当前服务节点为%s，请求节点为%s", order.ServiceNode, req.Node)
			saveAuditNote(order.ID, "status_conflict", username, role, content, order.Version)
			c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "当前服务节点不匹配，无法进行留痕归档"})
			return
		}

		if role != models.RoleCompliance {
			saveAuditNote(order.ID, "unauthorized", username, role, "越权操作：非合规专员尝试进行留痕归档", order.Version)
			c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "只有合规专员可以进行留痕归档"})
			return
		}

		if order.CurrentHandler != "" && order.CurrentHandler != username {
			saveAuditNote(order.ID, "handler_conflict", username, role,
				"当前处理人冲突：节点当前处理人应为"+order.CurrentHandler+"，实际为"+username, order.Version)
			c.JSON(http.StatusBadRequest, gin.H{"success": false,
				"message": "当前节点的处理人是 " + order.CurrentHandler + "，请由该处理人进行留痕归档"})
			return
		}

		if order.Compliance != "" && order.Compliance != username {
			saveAuditNote(order.ID, "handler_conflict", username, role, "处理人冲突：归档操作人应为"+order.Compliance, order.Version)
			c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "您不是该服务单的合规专员，无权进行归档"})
			return
		}

	default:
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "未知节点类型"})
		return
	}

	tx := database.DB.Begin()
	now := time.Now()

	switch req.Node {
	case models.NodeFollowup:
		order.ServiceNode = models.NodeFollowup
		order.FollowupStatus = req.Result
		order.FollowupTime = &now
		order.FollowupOperator = username
		order.FollowupResult = req.Remark
		if order.Compliance != "" {
			order.CurrentHandler = order.Compliance
		}
		order.Version++

		processRecord := models.ProcessRecord{
			OrderID:      order.ID,
			FromStatus:   order.Status,
			ToStatus:     order.Status,
			Action:       "回访确认",
			Operator:     username,
			OperatorRole: role,
			Remark:       req.Remark + "，交接给合规专员进行留痕归档",
			IsSupplement: false,
			IsReturn:     false,
		}
		tx.Create(&processRecord)

		saveAuditNote(order.ID, "followup_confirm", username, role,
			"回访确认完成："+req.Remark+"，CurrentHandler 切换为 "+order.CurrentHandler, order.Version)

	case models.NodeArchive:
		order.ServiceNode = models.NodeArchive
		order.ArchiveStatus = req.Result
		order.ArchiveTime = &now
		order.ArchiveOperator = username
		order.ArchiveRemark = req.Remark
		order.CurrentHandler = ""
		order.Version++

		processRecord := models.ProcessRecord{
			OrderID:      order.ID,
			FromStatus:   order.Status,
			ToStatus:     order.Status,
			Action:       "留痕归档",
			Operator:     username,
			OperatorRole: role,
			Remark:       req.Remark + "，全部节点办理完毕",
			IsSupplement: false,
			IsReturn:     false,
		}
		tx.Create(&processRecord)

		saveAuditNote(order.ID, "archive_complete", username, role,
			"留痕归档完成："+req.Remark+"，CurrentHandler 清空，闭环完成", order.Version)
	}

	if err := tx.Save(&order).Error; err != nil {
		tx.Rollback()
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "更新节点状态失败"})
		return
	}

	tx.Commit()

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "节点操作成功",
	})
}

func GetStatistics(c *gin.Context) {
	seed.UpdateOverdueStatus(database.DB)

	_, username, role := middleware.GetCurrentUser(c)

	var pendingSupplement int64
	var underReview int64
	var completed int64
	var overdue int64
	var approaching int64
	var normal int64

	baseQuery := database.DB.Model(&models.InvestmentAdvisoryOrder{})

	switch role {
	case models.RoleAdvisor:
		baseQuery = baseQuery.Where("advisor = ?", username)
	case models.RoleCompliance:
		baseQuery = baseQuery.Where("compliance = ? OR (status = ? AND compliance = '')", username, models.StatusUnderReview)
	case models.RoleManager:
		baseQuery = baseQuery.Where("manager = ? OR status = ?", username, models.StatusUnderReview)
	}

	pendingQuery := baseQuery.Where("status = ?", models.StatusPendingSupplement)
	pendingQuery.Count(&pendingSupplement)

	reviewQuery := baseQuery.Where("status = ?", models.StatusUnderReview)
	reviewQuery.Count(&underReview)

	completedQuery := baseQuery.Where("status = ?", models.StatusCompleted)
	completedQuery.Count(&completed)

	now := time.Now()
	overdueQuery := baseQuery.Where("status != ? AND (is_overdue = ? OR due_date < ?)", models.StatusCompleted, true, now)
	overdueQuery.Count(&overdue)

	threeDaysLater := now.AddDate(0, 0, 3)
	approachingQuery := baseQuery.Where("status != ? AND is_overdue = ? AND due_date >= ? AND due_date <= ?", models.StatusCompleted, false, now, threeDaysLater)
	approachingQuery.Count(&approaching)

	normalQuery := baseQuery.Where("status != ? AND is_overdue = ? AND due_date > ?", models.StatusCompleted, false, threeDaysLater)
	normalQuery.Count(&normal)

	c.JSON(http.StatusOK, models.StatisticsResponse{
		PendingSupplement: pendingSupplement,
		UnderReview:       underReview,
		Completed:         completed,
		Overdue:           overdue,
		Approaching:       approaching,
		Normal:            normal,
	})
}

func GetWarningQueue(c *gin.Context) {
	seed.UpdateOverdueStatus(database.DB)

	_, username, role := middleware.GetCurrentUser(c)

	now := time.Now()
	threeDaysLater := now.AddDate(0, 0, 3)

	baseQuery := database.DB.Model(&models.InvestmentAdvisoryOrder{}).Where("status != ?", models.StatusCompleted)

	switch role {
	case models.RoleAdvisor:
		baseQuery = baseQuery.Where("advisor = ?", username)
	case models.RoleCompliance:
		baseQuery = baseQuery.Where("compliance = ? OR (status = ? AND compliance = '')", username, models.StatusUnderReview)
	case models.RoleManager:
		baseQuery = baseQuery.Where("manager = ? OR status = ?", username, models.StatusUnderReview)
	}

	var overdueOrders []models.InvestmentAdvisoryOrder
	overdueQuery := baseQuery.Where("is_overdue = ? OR due_date < ?", true, now)
	overdueQuery.Order("due_date ASC").Find(&overdueOrders)

	var approachingOrders []models.InvestmentAdvisoryOrder
	approachingQuery := baseQuery.Where("is_overdue = ? AND due_date >= ? AND due_date <= ?", false, now, threeDaysLater)
	approachingQuery.Order("due_date ASC").Find(&approachingOrders)

	var normalOrders []models.InvestmentAdvisoryOrder
	normalQuery := baseQuery.Where("is_overdue = ? AND due_date > ?", false, threeDaysLater)
	normalQuery.Order("due_date ASC").Find(&normalOrders)

	formatOrders := func(orders []models.InvestmentAdvisoryOrder, level models.WarningLevel) []gin.H {
		result := make([]gin.H, len(orders))
		for i, order := range orders {
			result[i] = gin.H{
				"id":                    order.ID,
				"order_no":              order.OrderNo,
				"customer_name":         order.CustomerName,
				"product_name":          order.ProductName,
				"status":                order.Status,
				"current_handler":       order.CurrentHandler,
				"due_date":              order.DueDate,
				"warning_level":         level,
				"has_required_evidence": order.HasRequiredEvidence,
			}
		}
		return result
	}

	c.JSON(http.StatusOK, gin.H{
		"overdue":           formatOrders(overdueOrders, models.WarningOverdue),
		"approaching":       formatOrders(approachingOrders, models.WarningApproaching),
		"normal":            formatOrders(normalOrders, models.WarningNormal),
		"overdue_count":     len(overdueOrders),
		"approaching_count": len(approachingOrders),
		"normal_count":      len(normalOrders),
	})
}

func GetProcessRecords(c *gin.Context) {
	id := c.Param("id")

	var records []models.ProcessRecord
	database.DB.Where("order_id = ?", id).Order("created_at DESC").Find(&records)

	c.JSON(http.StatusOK, records)
}

func GetAuditNotes(c *gin.Context) {
	id := c.Param("id")

	var notes []models.AuditNote
	database.DB.Where("order_id = ?", id).Order("created_at DESC").Find(&notes)

	c.JSON(http.StatusOK, notes)
}
