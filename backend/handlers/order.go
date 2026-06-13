package handlers

import (
	"net/http"
	"strconv"
	"time"
	"traceability-backend/middleware"
	"traceability-backend/models"
	"traceability-backend/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func getDB(_ *gin.Context) *gorm.DB {
	return db
}

func ListOrders(c *gin.Context) {
	db := getDB(c)
	userID, _, role, _ := middleware.GetCurrentUser(c)

	status := c.Query("status")
	keyword := c.Query("keyword")
	_ = c.Query("role")

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 {
		pageSize = 20
	}

	query := db.Model(&models.TraceabilityOrder{})

	switch role {
	case models.RoleRegistrant:
		query = query.Where("registrant_id = ?", userID)
	case models.RoleAuditor:
		query = query.Where("status IN ? AND current_handler_role = ?",
			[]string{models.StatusSubmitted, models.StatusReturned, models.StatusResubmitted}, models.RoleAuditor)
	case models.RoleReviewer:
		query = query.Where("status IN ?",
			[]string{models.StatusAuditedPass, models.StatusAuditedFail, models.StatusReviewed, models.StatusRejected, models.StatusArchived})
	}

	if status != "" {
		query = query.Where("status = ?", status)
	}

	if keyword != "" {
		query = query.Where("order_no LIKE ? OR patient_name LIKE ? OR patient_id LIKE ? OR device_name LIKE ?",
			"%"+keyword+"%", "%"+keyword+"%", "%"+keyword+"%", "%"+keyword+"%")
	}

	var total int64
	query.Count(&total)

	var orders []models.TraceabilityOrder
	offset := (page - 1) * pageSize
	query.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&orders)

	utils.Success(c, gin.H{
		"list":     orders,
		"total":    total,
		"page":     page,
		"pageSize": pageSize,
	})
}

func GetOrder(c *gin.Context) {
	db := getDB(c)
	userID, _, role, _ := middleware.GetCurrentUser(c)

	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "无效的订单ID")
		return
	}

	var order models.TraceabilityOrder
	if err := db.First(&order, id).Error; err != nil {
		utils.Fail(c, http.StatusNotFound, "订单不存在")
		return
	}

	hasAccess := false
	switch role {
	case models.RoleRegistrant:
		if int(order.RegistrantID) == userID {
			hasAccess = true
		}
	case models.RoleAuditor:
		if order.CurrentHandlerRole == models.RoleAuditor ||
			order.Status == models.StatusReturned ||
			order.Status == models.StatusResubmitted ||
			order.Status == models.StatusSubmitted {
			hasAccess = true
		}
	case models.RoleReviewer:
		if order.CurrentHandlerRole == models.RoleReviewer ||
			order.Status == models.StatusAuditedPass ||
			order.Status == models.StatusAuditedFail ||
			order.Status == models.StatusRejected ||
			order.Status == models.StatusArchived {
			hasAccess = true
		}
	}

	if int(order.CurrentHandlerID) == userID {
		hasAccess = true
	}
	if int(order.RegistrantID) == userID {
		hasAccess = true
	}

	if !hasAccess {
		utils.Fail(c, http.StatusForbidden, "无权访问该订单")
		return
	}

	var attachments []models.Attachment
	db.Where("order_id = ?", id).Find(&attachments)

	var processRecords []models.ProcessRecord
	db.Where("order_id = ?", id).Order("created_at DESC").Find(&processRecords)

	var auditLogs []models.AuditLog
	db.Where("order_id = ?", id).Order("created_at DESC").Find(&auditLogs)

	var abnormalRecords []models.AbnormalRecord
	db.Where("order_id = ?", id).Order("created_at DESC").Find(&abnormalRecords)

	utils.Success(c, gin.H{
		"order":           order,
		"attachments":     attachments,
		"processRecords":  processRecords,
		"auditLogs":       auditLogs,
		"abnormalRecords": abnormalRecords,
	})
}

func CreateOrder(c *gin.Context) {
	db := getDB(c)
	userID, username, _, realName := middleware.GetCurrentUser(c)

	var rawInput struct {
		PatientName    string `json:"patientName"`
		PatientID      string `json:"patientID"`
		DeviceName     string `json:"deviceName"`
		DeviceBatchNo  string `json:"deviceBatchNo"`
		DeviceType     string `json:"deviceType"`
		UsageDate      string `json:"usageDate"`
		MaterialList   string `json:"materialList"`
		EvidenceURL    string `json:"evidenceURL"`
		Quantity       int    `json:"quantity"`
		ClinicName     string `json:"clinicName"`
		OrderNo        string `json:"orderNo"`
	}
	if err := c.ShouldBindJSON(&rawInput); err != nil {
		utils.Fail(c, http.StatusBadRequest, "参数错误: "+err.Error())
		return
	}

	if rawInput.PatientName == "" || rawInput.PatientID == "" || rawInput.DeviceName == "" ||
		rawInput.DeviceBatchNo == "" || rawInput.DeviceType == "" || rawInput.UsageDate == "" || rawInput.ClinicName == "" {
		utils.Fail(c, http.StatusBadRequest, "必填字段不能为空")
		return
	}

	usageDate, _ := utils.ParseDate(rawInput.UsageDate)

	order := models.TraceabilityOrder{
		PatientName:   rawInput.PatientName,
		PatientID:     rawInput.PatientID,
		DeviceName:    rawInput.DeviceName,
		DeviceBatchNo: rawInput.DeviceBatchNo,
		DeviceType:    rawInput.DeviceType,
		UsageDate:     usageDate,
		MaterialList:  rawInput.MaterialList,
		EvidenceURL:   rawInput.EvidenceURL,
		Quantity:      rawInput.Quantity,
		ClinicName:    rawInput.ClinicName,
	}
	if order.Quantity == 0 {
		order.Quantity = 1
	}

	if rawInput.OrderNo != "" {
		order.OrderNo = rawInput.OrderNo
	} else {
		orderNo, err := utils.GenerateOrderNo(db)
		if err != nil {
			utils.Fail(c, http.StatusInternalServerError, "生成订单号失败: "+err.Error())
			return
		}
		order.OrderNo = orderNo
	}

	if !order.UsageDate.IsZero() {
		order.DueDate = utils.GenerateDueDate(order.UsageDate)
	} else {
		order.DueDate = utils.GenerateDueDateDefault()
	}

	registrantName := realName
	if registrantName == "" {
		registrantName = username
	}

	order.Status = models.StatusDraft
	order.RegistrantID = uint(userID)
	order.RegistrantName = registrantName
	order.Version = 1
	order.CurrentHandlerRole = models.RoleRegistrant
	order.CurrentHandlerID = uint(userID)
	order.CreatedAt = time.Now()
	order.UpdatedAt = time.Now()

	tx := db.Begin()

	if err := tx.Create(&order).Error; err != nil {
		tx.Rollback()
		utils.Fail(c, http.StatusInternalServerError, "创建订单失败: "+err.Error())
		return
	}

	if order.EvidenceURL != "" {
		attachment := models.Attachment{
			OrderID:      order.ID,
			FileName:     "登记证据",
			FileURL:      order.EvidenceURL,
			UploaderID:   uint(userID),
			UploaderName: registrantName,
			Type:         "登记",
			CreatedAt:    time.Now(),
		}
		if err := tx.Create(&attachment).Error; err != nil {
			tx.Rollback()
			utils.Fail(c, http.StatusInternalServerError, "创建附件失败")
			return
		}
	}

	processRecord := models.ProcessRecord{
		OrderID:        order.ID,
		HandlerID:      uint(userID),
		HandlerName:    registrantName,
		HandlerRole:    models.RoleRegistrant,
		Action:         "创建",
		Remark:         "创建订单",
		EvidenceURL:    order.EvidenceURL,
		PreviousStatus: "",
		CurrentStatus:  models.StatusDraft,
		CreatedAt:      time.Now(),
	}
	if err := tx.Create(&processRecord).Error; err != nil {
		tx.Rollback()
		utils.Fail(c, http.StatusInternalServerError, "创建流程记录失败")
		return
	}

	auditLog := models.AuditLog{
		OrderID:   order.ID,
		UserID:    uint(userID),
		UserName:  registrantName,
		Action:    "创建订单",
		Detail:    "创建订单: " + order.OrderNo,
		IPAddress: c.ClientIP(),
		CreatedAt: time.Now(),
	}
	if err := tx.Create(&auditLog).Error; err != nil {
		tx.Rollback()
		utils.Fail(c, http.StatusInternalServerError, "创建审计日志失败")
		return
	}

	tx.Commit()
	utils.Success(c, order)
}

func SubmitOrder(c *gin.Context) {
	db := getDB(c)
	userID, _, _, realName := middleware.GetCurrentUser(c)

	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "无效的订单ID")
		return
	}

	var order models.TraceabilityOrder
	if err := db.First(&order, id).Error; err != nil {
		utils.Fail(c, http.StatusNotFound, "订单不存在")
		return
	}

	var input struct {
		Version     int    `json:"version"`
		EvidenceURL string `json:"evidenceURL"`
	}
	c.ShouldBindJSON(&input)

	if input.Version != 0 && input.Version != order.Version {
		utils.Fail(c, http.StatusConflict, "单据已被他人修改，请刷新后重试")
		return
	}

	if input.EvidenceURL != "" {
		order.EvidenceURL = input.EvidenceURL
	}

	if order.Status != models.StatusDraft && order.Status != models.StatusReturned {
		utils.Fail(c, http.StatusBadRequest, "当前状态不允许提交")
		return
	}

	if order.EvidenceURL == "" {
		utils.Fail(c, http.StatusBadRequest, "缺少登记证据材料")
		return
	}

	previousStatus := order.Status
	var targetStatus string
	if order.Status == models.StatusDraft {
		targetStatus = models.StatusSubmitted
	} else {
		targetStatus = models.StatusResubmitted
	}

	handlerName := realName
	if handlerName == "" {
		handlerName = order.RegistrantName
	}

	action := "提交"
	remark := "提交订单进入核验流程"
	if previousStatus == models.StatusReturned {
		action = "重新提交"
		remark = "退回补正后重新提交"
	}

	tx := db.Begin()

	order.Status = targetStatus
	order.CurrentHandlerRole = models.RoleAuditor
	order.CurrentHandlerID = 0
	order.Version++
	order.UpdatedAt = time.Now()
	if previousStatus == models.StatusReturned {
		order.ReturnReason = ""
		order.CorrectionReason = ""
	}
	if err := tx.Save(&order).Error; err != nil {
		tx.Rollback()
		utils.Fail(c, http.StatusInternalServerError, "更新订单失败")
		return
	}

	processRecord := models.ProcessRecord{
		OrderID:        order.ID,
		HandlerID:      uint(userID),
		HandlerName:    handlerName,
		HandlerRole:    models.RoleRegistrant,
		Action:         action,
		Remark:         remark,
		EvidenceURL:    order.EvidenceURL,
		PreviousStatus: previousStatus,
		CurrentStatus:  targetStatus,
		CreatedAt:      time.Now(),
	}
	if err := tx.Create(&processRecord).Error; err != nil {
		tx.Rollback()
		utils.Fail(c, http.StatusInternalServerError, "创建流程记录失败")
		return
	}

	if order.EvidenceURL != "" {
		attachment := models.Attachment{
			OrderID:      order.ID,
			FileName:     "提交证据",
			FileURL:      order.EvidenceURL,
			UploaderID:   uint(userID),
			UploaderName: handlerName,
			Type:         "提交",
			CreatedAt:    time.Now(),
		}
		if err := tx.Create(&attachment).Error; err != nil {
			tx.Rollback()
			utils.Fail(c, http.StatusInternalServerError, "创建附件失败")
			return
		}
	}

	auditLog := models.AuditLog{
		OrderID:   order.ID,
		UserID:    uint(userID),
		UserName:  handlerName,
		Action:    action + "订单",
		Detail:    remark,
		IPAddress: c.ClientIP(),
		CreatedAt: time.Now(),
	}
	if err := tx.Create(&auditLog).Error; err != nil {
		tx.Rollback()
		utils.Fail(c, http.StatusInternalServerError, "创建审计日志失败")
		return
	}

	tx.Commit()
	utils.Success(c, order)
}

func CorrectOrder(c *gin.Context) {
	db := getDB(c)
	userID, _, _, realName := middleware.GetCurrentUser(c)

	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "无效的订单ID")
		return
	}

	var order models.TraceabilityOrder
	if err := db.First(&order, id).Error; err != nil {
		utils.Fail(c, http.StatusNotFound, "订单不存在")
		return
	}

	if order.Status != models.StatusReturned && order.Status != models.StatusRejected {
		utils.Fail(c, http.StatusBadRequest, "只有已退回状态可以补正")
		return
	}

	if int(order.RegistrantID) != userID {
		utils.Fail(c, http.StatusForbidden, "无权补正该订单")
		return
	}

	var input struct {
		CorrectionReason string `json:"correctionReason"`
		PatientName      string `json:"patientName"`
		PatientID        string `json:"patientID"`
		DeviceName       string `json:"deviceName"`
		DeviceBatchNo    string `json:"deviceBatchNo"`
		DeviceType       string `json:"deviceType"`
		UsageDate        string `json:"usageDate"`
		MaterialList     string `json:"materialList"`
		EvidenceURL      string `json:"evidenceURL"`
		Quantity         int    `json:"quantity"`
		ClinicName       string `json:"clinicName"`
		Version          int    `json:"version"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.Fail(c, http.StatusBadRequest, "参数错误: "+err.Error())
		return
	}

	if input.Version != 0 && input.Version != order.Version {
		utils.Fail(c, http.StatusConflict, "单据已被他人修改，请刷新后重试")
		return
	}

	if input.CorrectionReason == "" {
		utils.Fail(c, http.StatusBadRequest, "请填写补正原因")
		return
	}

	handlerName := realName
	if handlerName == "" {
		handlerName = order.RegistrantName
	}

	tx := db.Begin()

	order.CorrectionReason = input.CorrectionReason
	if input.PatientName != "" {
		order.PatientName = input.PatientName
	}
	if input.PatientID != "" {
		order.PatientID = input.PatientID
	}
	if input.DeviceName != "" {
		order.DeviceName = input.DeviceName
	}
	if input.DeviceBatchNo != "" {
		order.DeviceBatchNo = input.DeviceBatchNo
	}
	if input.DeviceType != "" {
		order.DeviceType = input.DeviceType
	}
	if input.UsageDate != "" {
		if t, err := utils.ParseDate(input.UsageDate); err == nil || !t.IsZero() {
			order.UsageDate = t
		}
	}
	if input.MaterialList != "" {
		order.MaterialList = input.MaterialList
	}
	if input.EvidenceURL != "" {
		order.EvidenceURL = input.EvidenceURL
	}
	if input.Quantity > 0 {
		order.Quantity = input.Quantity
	}
	if input.ClinicName != "" {
		order.ClinicName = input.ClinicName
	}
	order.Version++
	order.UpdatedAt = time.Now()

	if err := tx.Save(&order).Error; err != nil {
		tx.Rollback()
		utils.Fail(c, http.StatusInternalServerError, "更新订单失败")
		return
	}

	if input.EvidenceURL != "" {
		attachment := models.Attachment{
			OrderID:      order.ID,
			FileName:     "补正证据",
			FileURL:      input.EvidenceURL,
			UploaderID:   uint(userID),
			UploaderName: handlerName,
			Type:         "补正",
			CreatedAt:    time.Now(),
		}
		if err := tx.Create(&attachment).Error; err != nil {
			tx.Rollback()
			utils.Fail(c, http.StatusInternalServerError, "创建附件失败")
			return
		}
	}

	processRecord := models.ProcessRecord{
		OrderID:        order.ID,
		HandlerID:      uint(userID),
		HandlerName:    handlerName,
		HandlerRole:    models.RoleRegistrant,
		Action:         "补正",
		Remark:         "补正原因: " + input.CorrectionReason,
		EvidenceURL:    order.EvidenceURL,
		PreviousStatus: order.Status,
		CurrentStatus:  order.Status,
		CreatedAt:      time.Now(),
	}
	if err := tx.Create(&processRecord).Error; err != nil {
		tx.Rollback()
		utils.Fail(c, http.StatusInternalServerError, "创建流程记录失败")
		return
	}

	auditLog := models.AuditLog{
		OrderID:   order.ID,
		UserID:    uint(userID),
		UserName:  handlerName,
		Action:    "补正订单",
		Detail:    "补正原因: " + input.CorrectionReason,
		IPAddress: c.ClientIP(),
		CreatedAt: time.Now(),
	}
	if err := tx.Create(&auditLog).Error; err != nil {
		tx.Rollback()
		utils.Fail(c, http.StatusInternalServerError, "创建审计日志失败")
		return
	}

	tx.Commit()
	utils.Success(c, order)
}

func AuditOrder(c *gin.Context) {
	db := getDB(c)
	userID, _, _, realName := middleware.GetCurrentUser(c)

	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "无效的订单ID")
		return
	}

	var order models.TraceabilityOrder
	if err := db.First(&order, id).Error; err != nil {
		utils.Fail(c, http.StatusNotFound, "订单不存在")
		return
	}

	var input struct {
		Pass         bool   `json:"pass"`
		Remark       string `json:"remark"`
		EvidenceURL  string `json:"evidenceURL"`
		ReturnReason string `json:"returnReason"`
		Version      int    `json:"version"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.Fail(c, http.StatusBadRequest, "参数错误: "+err.Error())
		return
	}

	if input.Version != 0 && input.Version != order.Version {
		utils.Fail(c, http.StatusConflict, "单据已被他人修改，请刷新后重试")
		return
	}

	if order.CurrentHandlerID != 0 && int(order.CurrentHandlerID) != userID {
		utils.Fail(c, http.StatusForbidden, "当前处理人不是您")
		return
	}

	if order.Status != models.StatusSubmitted && order.Status != models.StatusResubmitted {
		utils.Fail(c, http.StatusBadRequest, "当前状态不允许审核")
		return
	}

	if order.CurrentHandlerRole != models.RoleAuditor {
		utils.Fail(c, http.StatusForbidden, "当前处理人不是您")
		return
	}

	if input.Pass {
		if input.EvidenceURL == "" {
			utils.Fail(c, http.StatusBadRequest, "缺少核验证据")
			return
		}
	} else {
		if input.ReturnReason == "" {
			utils.Fail(c, http.StatusBadRequest, "请填写退回意见")
			return
		}
	}

	handlerName := realName
	if handlerName == "" {
		handlerName = "审核主管"
	}

	previousStatus := order.Status
	var targetStatus string
	var action string

	if input.Pass {
		targetStatus = models.StatusAuditedPass
		action = "核验通过"
	} else {
		targetStatus = models.StatusReturned
		action = "核验退回"
	}

	tx := db.Begin()

	if order.CurrentHandlerID == 0 {
		order.CurrentHandlerID = uint(userID)
		if err := tx.Save(&order).Error; err != nil {
			tx.Rollback()
			utils.Fail(c, http.StatusInternalServerError, "绑定处理人失败")
			return
		}
	}

	order.Status = targetStatus
	order.Version++
	order.UpdatedAt = time.Now()
	order.EvidenceURL = input.EvidenceURL
	order.AuditRemark = input.Remark
	order.ReturnReason = input.ReturnReason

	if input.Pass {
		order.CurrentHandlerRole = models.RoleReviewer
		order.CurrentHandlerID = 0
	} else {
		order.CurrentHandlerRole = models.RoleRegistrant
		order.CurrentHandlerID = order.RegistrantID
	}

	if err := tx.Save(&order).Error; err != nil {
		tx.Rollback()
		utils.Fail(c, http.StatusInternalServerError, "更新订单失败")
		return
	}

	processRecord := models.ProcessRecord{
		OrderID:        order.ID,
		HandlerID:      uint(userID),
		HandlerName:    handlerName,
		HandlerRole:    models.RoleAuditor,
		Action:         action,
		Remark:         input.Remark,
		EvidenceURL:    input.EvidenceURL,
		PreviousStatus: previousStatus,
		CurrentStatus:  targetStatus,
		CreatedAt:      time.Now(),
	}
	if err := tx.Create(&processRecord).Error; err != nil {
		tx.Rollback()
		utils.Fail(c, http.StatusInternalServerError, "创建流程记录失败")
		return
	}

	if input.EvidenceURL != "" {
		attachmentFileName := "核验证据"
		if !input.Pass {
			attachmentFileName = "核验退回说明"
		}
		attachment := models.Attachment{
			OrderID:      order.ID,
			FileName:     attachmentFileName,
			FileURL:      input.EvidenceURL,
			UploaderID:   uint(userID),
			UploaderName: handlerName,
			Type:         "核验",
			CreatedAt:    time.Now(),
		}
		if err := tx.Create(&attachment).Error; err != nil {
			tx.Rollback()
			utils.Fail(c, http.StatusInternalServerError, "创建附件失败")
			return
		}
	}

	detail := input.Remark
	if !input.Pass {
		detail = "退回原因: " + input.ReturnReason + "; " + input.Remark
	}
	auditLog := models.AuditLog{
		OrderID:   order.ID,
		UserID:    uint(userID),
		UserName:  handlerName,
		Action:    action,
		Detail:    detail,
		IPAddress: c.ClientIP(),
		CreatedAt: time.Now(),
	}
	if err := tx.Create(&auditLog).Error; err != nil {
		tx.Rollback()
		utils.Fail(c, http.StatusInternalServerError, "创建审计日志失败")
		return
	}

	if !input.Pass {
		abnormalRecord := models.AbnormalRecord{
			OrderID:   order.ID,
			Type:      "退回补正",
			Reason:    input.ReturnReason,
			CreatedAt: time.Now(),
		}
		if err := tx.Create(&abnormalRecord).Error; err != nil {
			tx.Rollback()
			utils.Fail(c, http.StatusInternalServerError, "创建异常记录失败")
			return
		}
	}

	tx.Commit()
	utils.Success(c, order)
}

func ReviewOrder(c *gin.Context) {
	db := getDB(c)
	userID, _, _, realName := middleware.GetCurrentUser(c)

	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "无效的订单ID")
		return
	}

	var order models.TraceabilityOrder
	if err := db.First(&order, id).Error; err != nil {
		utils.Fail(c, http.StatusNotFound, "订单不存在")
		return
	}

	var input struct {
		Pass         bool   `json:"pass"`
		Remark       string `json:"remark"`
		EvidenceURL  string `json:"evidenceURL"`
		ReturnReason string `json:"returnReason"`
		Version      int    `json:"version"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.Fail(c, http.StatusBadRequest, "参数错误: "+err.Error())
		return
	}

	if input.Version != 0 && input.Version != order.Version {
		utils.Fail(c, http.StatusConflict, "单据已被他人修改，请刷新后重试")
		return
	}

	if order.CurrentHandlerID != 0 && int(order.CurrentHandlerID) != userID {
		utils.Fail(c, http.StatusForbidden, "当前处理人不是您")
		return
	}

	if order.Status != models.StatusAuditedPass && order.Status != models.StatusRejected {
		utils.Fail(c, http.StatusBadRequest, "当前状态不允许复核")
		return
	}

	if input.Pass {
		if input.EvidenceURL == "" {
			utils.Fail(c, http.StatusBadRequest, "缺少复核证据")
			return
		}
	} else {
		if input.ReturnReason == "" {
			utils.Fail(c, http.StatusBadRequest, "请填写退回意见")
			return
		}
	}

	handlerName := realName
	if handlerName == "" {
		handlerName = "复核负责人"
	}

	previousStatus := order.Status
	var targetStatus string
	var action string

	if input.Pass {
		targetStatus = models.StatusArchived
		action = "复核通过并归档"
	} else {
		targetStatus = models.StatusRejected
		action = "复核退回"
	}

	tx := db.Begin()

	if order.CurrentHandlerID == 0 {
		order.CurrentHandlerID = uint(userID)
		if err := tx.Save(&order).Error; err != nil {
			tx.Rollback()
			utils.Fail(c, http.StatusInternalServerError, "绑定处理人失败")
			return
		}
	}

	order.Status = targetStatus
	order.Version++
	order.UpdatedAt = time.Now()
	order.AuditRemark = input.Remark
	order.ReturnReason = input.ReturnReason
	if input.EvidenceURL != "" {
		order.EvidenceURL = input.EvidenceURL
	}

	if input.Pass {
		order.CurrentHandlerRole = ""
		order.CurrentHandlerID = 0
	} else {
		order.CurrentHandlerRole = models.RoleAuditor
		order.CurrentHandlerID = 0
	}

	if err := tx.Save(&order).Error; err != nil {
		tx.Rollback()
		utils.Fail(c, http.StatusInternalServerError, "更新订单失败")
		return
	}

	processRecord := models.ProcessRecord{
		OrderID:        order.ID,
		HandlerID:      uint(userID),
		HandlerName:    handlerName,
		HandlerRole:    models.RoleReviewer,
		Action:         action,
		Remark:         input.Remark,
		EvidenceURL:    input.EvidenceURL,
		PreviousStatus: previousStatus,
		CurrentStatus:  targetStatus,
		CreatedAt:      time.Now(),
	}
	if err := tx.Create(&processRecord).Error; err != nil {
		tx.Rollback()
		utils.Fail(c, http.StatusInternalServerError, "创建流程记录失败")
		return
	}

	if input.EvidenceURL != "" {
		attachmentFileName := "复核证据"
		if !input.Pass {
			attachmentFileName = "复核退回说明"
		}
		attachment := models.Attachment{
			OrderID:      order.ID,
			FileName:     attachmentFileName,
			FileURL:      input.EvidenceURL,
			UploaderID:   uint(userID),
			UploaderName: handlerName,
			Type:         "复核",
			CreatedAt:    time.Now(),
		}
		if err := tx.Create(&attachment).Error; err != nil {
			tx.Rollback()
			utils.Fail(c, http.StatusInternalServerError, "创建附件失败")
			return
		}
	}

	detail := input.Remark
	if !input.Pass {
		detail = "退回原因: " + input.ReturnReason + "; " + input.Remark
	}
	auditLog := models.AuditLog{
		OrderID:   order.ID,
		UserID:    uint(userID),
		UserName:  handlerName,
		Action:    action,
		Detail:    detail,
		IPAddress: c.ClientIP(),
		CreatedAt: time.Now(),
	}
	if err := tx.Create(&auditLog).Error; err != nil {
		tx.Rollback()
		utils.Fail(c, http.StatusInternalServerError, "创建审计日志失败")
		return
	}

	if !input.Pass {
		abnormalRecord := models.AbnormalRecord{
			OrderID:   order.ID,
			Type:      "复核退回",
			Reason:    input.ReturnReason,
			CreatedAt: time.Now(),
		}
		if err := tx.Create(&abnormalRecord).Error; err != nil {
			tx.Rollback()
			utils.Fail(c, http.StatusInternalServerError, "创建异常记录失败")
			return
		}
	}

	tx.Commit()
	utils.Success(c, order)
}

func ValidateAndUpdateStatus(c *gin.Context, order *models.TraceabilityOrder, targetStatus string, userID int, username, role, action, remark, evidence string) error {
	db := getDB(c)

	clientVersion, _ := strconv.Atoi(c.PostForm("version"))
	if clientVersion == 0 {
		var input struct {
			Version int `json:"version"`
		}
		c.ShouldBindJSON(&input)
		clientVersion = input.Version
	}

	if clientVersion != 0 && clientVersion != order.Version {
		utils.Fail(c, http.StatusConflict, "单据已被他人修改，请刷新后重试")
		return gorm.ErrInvalidTransaction
	}

	allowedTransitions := map[string][]string{
		models.StatusDraft:       {models.StatusSubmitted},
		models.StatusReturned:    {models.StatusResubmitted},
		models.StatusSubmitted:   {models.StatusAuditedPass, models.StatusReturned},
		models.StatusResubmitted: {models.StatusAuditedPass, models.StatusReturned},
		models.StatusAuditedPass: {models.StatusArchived, models.StatusRejected},
		models.StatusRejected:    {models.StatusArchived, models.StatusRejected},
	}

	allowed, exists := allowedTransitions[order.Status]
	if !exists {
		utils.Fail(c, http.StatusBadRequest, "当前状态不允许变更")
		return gorm.ErrInvalidTransaction
	}

	canTransition := false
	for _, s := range allowed {
		if s == targetStatus {
			canTransition = true
			break
		}
	}

	if !canTransition {
		utils.Fail(c, http.StatusBadRequest, "不允许从 "+order.Status+" 变更为 "+targetStatus)
		return gorm.ErrInvalidTransaction
	}

	previousStatus := order.Status
	order.Status = targetStatus
	order.Version++
	order.UpdatedAt = time.Now()

	if err := db.Save(order).Error; err != nil {
		utils.Fail(c, http.StatusInternalServerError, "更新订单失败")
		return err
	}

	processRecord := models.ProcessRecord{
		OrderID:        order.ID,
		HandlerID:      uint(userID),
		HandlerName:    username,
		HandlerRole:    role,
		Action:         action,
		Remark:         remark,
		EvidenceURL:    evidence,
		PreviousStatus: previousStatus,
		CurrentStatus:  targetStatus,
		CreatedAt:      time.Now(),
	}
	if err := db.Create(&processRecord).Error; err != nil {
		return err
	}

	auditLog := models.AuditLog{
		OrderID:   order.ID,
		UserID:    uint(userID),
		UserName:  username,
		Action:    action,
		Detail:    remark,
		IPAddress: c.ClientIP(),
		CreatedAt: time.Now(),
	}
	if err := db.Create(&auditLog).Error; err != nil {
		return err
	}

	return nil
}

func AddAttachment(c *gin.Context) {
	db := getDB(c)
	userID, _, role, realName := middleware.GetCurrentUser(c)

	var input struct {
		OrderID  uint   `json:"orderID" binding:"required"`
		FileName string `json:"fileName" binding:"required"`
		FileURL  string `json:"fileURL" binding:"required"`
		Type     string `json:"type" binding:"required"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		utils.Fail(c, http.StatusBadRequest, "参数错误: "+err.Error())
		return
	}

	var order models.TraceabilityOrder
	if err := db.First(&order, input.OrderID).Error; err != nil {
		utils.Fail(c, http.StatusNotFound, "订单不存在")
		return
	}

	isRelated := false
	if int(order.RegistrantID) == userID {
		isRelated = true
	}
	if int(order.CurrentHandlerID) == userID {
		isRelated = true
	}
	if order.CurrentHandlerRole == role {
		isRelated = true
	}

	if !isRelated {
		utils.Fail(c, http.StatusForbidden, "无权为该订单上传附件")
		return
	}

	uploaderName := realName
	if uploaderName == "" {
		uploaderName = "用户" + strconv.Itoa(userID)
	}

	attachment := models.Attachment{
		OrderID:      input.OrderID,
		FileName:     input.FileName,
		FileURL:      input.FileURL,
		UploaderID:   uint(userID),
		UploaderName: uploaderName,
		Type:         input.Type,
		CreatedAt:    time.Now(),
	}

	if err := db.Create(&attachment).Error; err != nil {
		utils.Fail(c, http.StatusInternalServerError, "上传附件失败: "+err.Error())
		return
	}

	var attachments []models.Attachment
	db.Where("order_id = ?", input.OrderID).Find(&attachments)

	utils.Success(c, attachments)
}
