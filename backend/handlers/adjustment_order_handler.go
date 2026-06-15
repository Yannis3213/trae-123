package handlers

import (
	"adjustment-system/config"
	"adjustment-system/database"
	"adjustment-system/models"
	"adjustment-system/utils"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
)

func GetOrderList(c *gin.Context) {
	status := c.Query("status")
	keyword := c.Query("keyword")
	role := c.Query("role")

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "10"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 10
	}

	query := database.DB.Model(&models.AdjustmentOrder{})

	if status != "" {
		query = query.Where("status = ?", status)
	}

	if keyword != "" {
		query = query.Where("order_no LIKE ? OR title LIKE ? OR sku LIKE ?", "%"+keyword+"%", "%"+keyword+"%", "%"+keyword+"%")
	}

	if role != "" {
		username, _ := c.Get("username")
		userRole, _ := c.Get("role")
		if userRole == config.RoleWarehouseKeeper {
			query = query.Where("created_by = ?", username)
		} else if userRole == config.RoleWarehouseSupervisor {
			query = query.Where("status IN ?", []string{config.StatusSubmitted, config.StatusResubmitted, config.StatusReviewing})
		} else if userRole == config.RoleOperationManager {
			query = query.Where("status IN ?", []string{config.StatusRechecking, config.StatusArchived})
		}
	}

	var total int64
	query.Count(&total)

	var orders []models.AdjustmentOrder
	offset := (page - 1) * pageSize
	query.Order("id DESC").Offset(offset).Limit(pageSize).Find(&orders)

	result := map[string]interface{}{
		"list":       orders,
		"total":      total,
		"page":       page,
		"page_size": pageSize,
	}

	utils.Success(c, result)
}

func GetOrderDetail(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "无效的订单ID")
		return
	}

	var order models.AdjustmentOrder
	result := database.DB.First(&order, id)
	if result.Error != nil {
		utils.Error(c, utils.ErrCodeNotFound, "订单不存在")
		return
	}

	utils.Success(c, order)
}

func CreateOrder(c *gin.Context) {
	var req models.CreateOrderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "请求参数错误")
		return
	}

	username, _ := c.Get("username")
	role, _ := c.Get("role")

	order := models.AdjustmentOrder{
		OrderNo:        utils.GenerateOrderNo(),
		Title:          req.Title,
		Description:    req.Description,
		SKU:            req.SKU,
		Quantity:       req.Quantity,
		Reason:         req.Reason,
		SourceType:     req.SourceType,
		BatchNo:        req.BatchNo,
		OfflineLedger:  req.OfflineLedger,
		Status:         config.StatusDraft,
		CurrentHandler: username.(string),
		CreatedBy:      username.(string),
		Version:        1,
	}

	tx := database.DB.Begin()
	if err := tx.Create(&order).Error; err != nil {
		tx.Rollback()
		utils.Error(c, utils.ErrCodeInternal, "创建订单失败")
		return
	}

	auditLog := models.AuditLog{
		OrderID:      order.ID,
		Action:       "创建单据",
		Operator:     username.(string),
		OperatorRole: role.(string),
		Detail:       "创建库存调整单: " + req.Title,
		IP:           c.ClientIP(),
		CreatedAt:    time.Now(),
	}
	tx.Create(&auditLog)

	tx.Commit()

	utils.Success(c, order)
}

func UpdateOrder(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "无效的订单ID")
		return
	}

	var req models.UpdateOrderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "请求参数错误")
		return
	}

	var order models.AdjustmentOrder
	result := database.DB.First(&order, id)
	if result.Error != nil {
		utils.Error(c, utils.ErrCodeNotFound, "订单不存在")
		return
	}

	username, _ := c.Get("username")
	role, _ := c.Get("role")

	if order.Status != config.StatusDraft && order.Status != config.StatusReturned {
		utils.Error(c, utils.ErrCodeStatusConflict, "当前状态不允许编辑")
		return
	}

	if order.CreatedBy != username.(string) {
		utils.Error(c, utils.ErrCodePermission, "无权编辑此订单")
		return
	}

	if order.Version != req.Version {
		utils.Error(c, utils.ErrCodeVersionConflict, "版本冲突，请刷新后重试")
		return
	}

	tx := database.DB.Begin()

	order.Title = req.Title
	order.Description = req.Description
	order.SKU = req.SKU
	order.Quantity = req.Quantity
	order.Reason = req.Reason
	order.SourceType = req.SourceType
	order.BatchNo = req.BatchNo
	order.OfflineLedger = req.OfflineLedger
	order.Version = order.Version + 1

	if err := tx.Save(&order).Error; err != nil {
		tx.Rollback()
		utils.Error(c, utils.ErrCodeInternal, "更新订单失败")
		return
	}

	auditLog := models.AuditLog{
		OrderID:      order.ID,
		Action:       "编辑单据",
		Operator:     username.(string),
		OperatorRole: role.(string),
		Detail:       "编辑库存调整单信息",
		IP:           c.ClientIP(),
		CreatedAt:    time.Now(),
	}
	tx.Create(&auditLog)

	tx.Commit()

	var updatedOrder models.AdjustmentOrder
	database.DB.First(&updatedOrder, id)
	utils.Success(c, updatedOrder)
}

func SubmitOrder(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "无效的订单ID")
		return
	}

	var req map[string]interface{}
	c.ShouldBindJSON(&req)
	version := 0
	if v, ok := req["version"].(float64); ok {
		version = int(v)
	}

	var order models.AdjustmentOrder
	result := database.DB.First(&order, id)
	if result.Error != nil {
		utils.Error(c, utils.ErrCodeNotFound, "订单不存在")
		return
	}

	username, _ := c.Get("username")
	role, _ := c.Get("role")

	if order.Status != config.StatusDraft {
		utils.Error(c, utils.ErrCodeStatusConflict, "当前状态不允许提交")
		return
	}

	if order.CreatedBy != username.(string) {
		utils.Error(c, utils.ErrCodePermission, "无权提交此订单")
		return
	}

	if version > 0 && order.Version != version {
		utils.Error(c, utils.ErrCodeVersionConflict, "版本冲突，请刷新后重试")
		return
	}

	if order.Title == "" {
		utils.Error(c, utils.ErrCodeBadRequest, "标题不能为空")
		return
	}
	if order.SKU == "" {
		utils.Error(c, utils.ErrCodeBadRequest, "SKU不能为空")
		return
	}
	if order.Reason == "" {
		utils.Error(c, utils.ErrCodeBadRequest, "原因不能为空")
		return
	}
	if order.SourceType == "" {
		utils.Error(c, utils.ErrCodeBadRequest, "来源类型不能为空")
		return
	}

	tx := database.DB.Begin()

	now := time.Now()
	deadline := now.AddDate(0, 0, 7)
	updates := map[string]interface{}{
		"status":          config.StatusSubmitted,
		"current_handler": "supervisor",
		"version":         order.Version + 1,
		"submitted_at":    &now,
		"deadline_at":     &deadline,
	}

	if err := tx.Model(&order).Updates(updates).Error; err != nil {
		tx.Rollback()
		utils.Error(c, utils.ErrCodeInternal, "提交订单失败")
		return
	}

	record := models.ProcessingRecord{
		OrderID:      order.ID,
		Action:       "submit",
		FromStatus:   config.StatusDraft,
		ToStatus:     config.StatusSubmitted,
		Operator:     username.(string),
		OperatorRole: role.(string),
		Remark:       "提交审核",
		CreatedAt:    now,
	}
	tx.Create(&record)

	auditLog := models.AuditLog{
		OrderID:      order.ID,
		Action:       "提交单据",
		Operator:     username.(string),
		OperatorRole: role.(string),
		Detail:       "提交订单进入审核流程",
		IP:           c.ClientIP(),
		CreatedAt:    now,
	}
	tx.Create(&auditLog)

	tx.Commit()

	var updatedOrder models.AdjustmentOrder
	database.DB.First(&updatedOrder, id)
	utils.Success(c, updatedOrder)
}

func ReviewOrder(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "无效的订单ID")
		return
	}

	var req models.ReviewRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "请求参数错误")
		return
	}

	var order models.AdjustmentOrder
	result := database.DB.First(&order, id)
	if result.Error != nil {
		utils.Error(c, utils.ErrCodeNotFound, "订单不存在")
		return
	}

	username, _ := c.Get("username")
	role, _ := c.Get("role")

	if order.Status != config.StatusSubmitted && order.Status != config.StatusResubmitted && order.Status != config.StatusReviewing {
		utils.Error(c, utils.ErrCodeStatusConflict, "当前状态不允许核验")
		return
	}

	if order.CurrentHandler != username.(string) {
		utils.Error(c, utils.ErrCodePermission, "无权核验此订单，您不是当前处理人")
		return
	}

	if order.Version != req.Version {
		utils.Error(c, utils.ErrCodeVersionConflict, "版本冲突，请刷新后重试")
		return
	}

	var attachmentCount int64
	database.DB.Model(&models.Attachment{}).Where("order_id = ?", order.ID).Count(&attachmentCount)
	if attachmentCount == 0 {
		utils.Error(c, utils.ErrCodeMissingEvidence, "缺少必要的附件证据，请先上传附件")
		return
	}

	tx := database.DB.Begin()

	now := time.Now()
	updates := map[string]interface{}{
		"status":          config.StatusRechecking,
		"current_handler": "manager",
		"version":         order.Version + 1,
		"reviewed_at":     &now,
	}

	if err := tx.Model(&order).Updates(updates).Error; err != nil {
		tx.Rollback()
		utils.Error(c, utils.ErrCodeInternal, "核验失败")
		return
	}

	record := models.ProcessingRecord{
		OrderID:      order.ID,
		Action:       "review",
		FromStatus:   order.Status,
		ToStatus:     config.StatusRechecking,
		Operator:     username.(string),
		OperatorRole: role.(string),
		Remark:       req.Remark,
		CreatedAt:    now,
	}
	tx.Create(&record)

	auditLog := models.AuditLog{
		OrderID:      order.ID,
		Action:       "核验通过",
		Operator:     username.(string),
		OperatorRole: role.(string),
		Detail:       "仓储主管核验通过，提交运营经理复核",
		IP:           c.ClientIP(),
		CreatedAt:    now,
	}
	tx.Create(&auditLog)

	tx.Commit()

	var updatedOrder models.AdjustmentOrder
	database.DB.First(&updatedOrder, id)
	utils.Success(c, updatedOrder)
}

func ReturnOrder(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "无效的订单ID")
		return
	}

	var req models.ReturnRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "请求参数错误")
		return
	}

	var order models.AdjustmentOrder
	result := database.DB.First(&order, id)
	if result.Error != nil {
		utils.Error(c, utils.ErrCodeNotFound, "订单不存在")
		return
	}

	username, _ := c.Get("username")
	role, _ := c.Get("role")

	validStatuses := []string{config.StatusSubmitted, config.StatusReviewing, config.StatusRechecking, config.StatusResubmitted}
	valid := false
	for _, s := range validStatuses {
		if order.Status == s {
			valid = true
			break
		}
	}
	if !valid {
		utils.Error(c, utils.ErrCodeStatusConflict, "当前状态不允许退回")
		return
	}

	if order.CurrentHandler != username.(string) {
		utils.Error(c, utils.ErrCodePermission, "无权退回此订单，您不是当前处理人")
		return
	}

	validReasonTypes := []string{"material", "authority", "time", "status"}
	reasonTypeValid := false
	for _, t := range validReasonTypes {
		if req.ReasonType == t {
			reasonTypeValid = true
			break
		}
	}
	if !reasonTypeValid {
		utils.Error(c, utils.ErrCodeBadRequest, "无效的异常原因类型，必须是 material/authority/time/status 之一")
		return
	}

	if order.Version != req.Version {
		utils.Error(c, utils.ErrCodeVersionConflict, "版本冲突，请刷新后重试")
		return
	}

	tx := database.DB.Begin()

	now := time.Now()
	updates := map[string]interface{}{
		"status":          config.StatusReturned,
		"current_handler": order.CreatedBy,
		"version":         order.Version + 1,
	}

	if err := tx.Model(&order).Updates(updates).Error; err != nil {
		tx.Rollback()
		utils.Error(c, utils.ErrCodeInternal, "退回失败")
		return
	}

	exception := models.ExceptionReason{
		OrderID:    order.ID,
		Type:       req.ReasonType,
		Reason:     req.Reason,
		Detail:     req.Detail,
		RaisedBy:   username.(string),
		RaisedAt:   now,
	}
	tx.Create(&exception)

	record := models.ProcessingRecord{
		OrderID:      order.ID,
		Action:       "return",
		FromStatus:   order.Status,
		ToStatus:     config.StatusReturned,
		Operator:     username.(string),
		OperatorRole: role.(string),
		Remark:       req.Reason,
		CreatedAt:    now,
	}
	tx.Create(&record)

	auditLog := models.AuditLog{
		OrderID:      order.ID,
		Action:       "退回单据",
		Operator:     username.(string),
		OperatorRole: role.(string),
		Detail:       "退回原因: " + req.Reason,
		IP:           c.ClientIP(),
		CreatedAt:    now,
	}
	tx.Create(&auditLog)

	tx.Commit()

	var updatedOrder models.AdjustmentOrder
	database.DB.First(&updatedOrder, id)
	utils.Success(c, updatedOrder)
}

func ResubmitOrder(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "无效的订单ID")
		return
	}

	var req map[string]interface{}
	c.ShouldBindJSON(&req)
	version := 0
	if v, ok := req["version"].(float64); ok {
		version = int(v)
	}

	var order models.AdjustmentOrder
	result := database.DB.First(&order, id)
	if result.Error != nil {
		utils.Error(c, utils.ErrCodeNotFound, "订单不存在")
		return
	}

	username, _ := c.Get("username")
	role, _ := c.Get("role")

	if order.Status != config.StatusReturned {
		utils.Error(c, utils.ErrCodeStatusConflict, "当前状态不允许重新提交")
		return
	}

	if order.CreatedBy != username.(string) {
		utils.Error(c, utils.ErrCodePermission, "无权重新提交此订单")
		return
	}

	if version > 0 && order.Version != version {
		utils.Error(c, utils.ErrCodeVersionConflict, "版本冲突，请刷新后重试")
		return
	}

	if order.Title == "" {
		utils.Error(c, utils.ErrCodeBadRequest, "标题不能为空")
		return
	}
	if order.SKU == "" {
		utils.Error(c, utils.ErrCodeBadRequest, "SKU不能为空")
		return
	}
	if order.Reason == "" {
		utils.Error(c, utils.ErrCodeBadRequest, "原因不能为空")
		return
	}
	if order.SourceType == "" {
		utils.Error(c, utils.ErrCodeBadRequest, "来源类型不能为空")
		return
	}

	tx := database.DB.Begin()

	now := time.Now()
	deadline := now.AddDate(0, 0, 7)
	updates := map[string]interface{}{
		"status":          config.StatusResubmitted,
		"current_handler": "supervisor",
		"version":         order.Version + 1,
		"deadline_at":     &deadline,
	}

	if err := tx.Model(&order).Updates(updates).Error; err != nil {
		tx.Rollback()
		utils.Error(c, utils.ErrCodeInternal, "重新提交失败")
		return
	}

	record := models.ProcessingRecord{
		OrderID:      order.ID,
		Action:       "resubmit",
		FromStatus:   config.StatusReturned,
		ToStatus:     config.StatusResubmitted,
		Operator:     username.(string),
		OperatorRole: role.(string),
		Remark:       "已补充材料，重新提交",
		CreatedAt:    now,
	}
	tx.Create(&record)

	auditLog := models.AuditLog{
		OrderID:      order.ID,
		Action:       "重新提交",
		Operator:     username.(string),
		OperatorRole: role.(string),
		Detail:       "补充材料后重新提交审核",
		IP:           c.ClientIP(),
		CreatedAt:    now,
	}
	tx.Create(&auditLog)

	tx.Commit()

	var updatedOrder models.AdjustmentOrder
	database.DB.First(&updatedOrder, id)
	utils.Success(c, updatedOrder)
}

func RecheckOrder(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "无效的订单ID")
		return
	}

	var req models.ReviewRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "请求参数错误")
		return
	}

	var order models.AdjustmentOrder
	result := database.DB.First(&order, id)
	if result.Error != nil {
		utils.Error(c, utils.ErrCodeNotFound, "订单不存在")
		return
	}

	username, _ := c.Get("username")
	role, _ := c.Get("role")

	if order.Status != config.StatusRechecking {
		utils.Error(c, utils.ErrCodeStatusConflict, "状态异常：当前状态不是复核中，无法复核")
		return
	}

	if role != config.RoleOperationManager {
		utils.Error(c, utils.ErrCodePermission, "权限异常：只有运营经理才能执行复核操作")
		return
	}

	if order.CurrentHandler != username.(string) {
		utils.Error(c, utils.ErrCodePermission, "权限异常：您不是当前处理人，无权复核此订单")
		return
	}

	var attachmentCount int64
	database.DB.Model(&models.Attachment{}).Where("order_id = ?", order.ID).Count(&attachmentCount)
	if attachmentCount == 0 {
		utils.Error(c, utils.ErrCodeMissingEvidence, "材料异常：缺少必要的附件证据，无法复核")
		return
	}

	if order.DeadlineAt != nil && time.Now().After(*order.DeadlineAt) {
		utils.Error(c, utils.ErrCodeStatusConflict, "时限异常：单据已超期，无法继续复核，请先处理超期问题")
		return
	}

	if order.Version != req.Version {
		utils.Error(c, utils.ErrCodeVersionConflict, "版本冲突，请刷新后重试")
		return
	}

	tx := database.DB.Begin()

	now := time.Now()
	updates := map[string]interface{}{
		"status":          config.StatusArchived,
		"current_handler": "",
		"version":         order.Version + 1,
		"archived_at":     &now,
	}

	if err := tx.Model(&order).Updates(updates).Error; err != nil {
		tx.Rollback()
		utils.Error(c, utils.ErrCodeInternal, "复核失败")
		return
	}

	record := models.ProcessingRecord{
		OrderID:      order.ID,
		Action:       "archive",
		FromStatus:   config.StatusRechecking,
		ToStatus:     config.StatusArchived,
		Operator:     username.(string),
		OperatorRole: role.(string),
		Remark:       req.Remark,
		CreatedAt:    now,
	}
	tx.Create(&record)

	auditLog := models.AuditLog{
		OrderID:      order.ID,
		Action:       "复核通过",
		Operator:     username.(string),
		OperatorRole: role.(string),
		Detail:       "运营经理复核通过，单据归档",
		IP:           c.ClientIP(),
		CreatedAt:    now,
	}
	tx.Create(&auditLog)

	tx.Commit()

	var updatedOrder models.AdjustmentOrder
	database.DB.First(&updatedOrder, id)
	utils.Success(c, updatedOrder)
}

func ArchiveOrder(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "无效的订单ID")
		return
	}

	var req map[string]interface{}
	c.ShouldBindJSON(&req)
	version := 0
	if v, ok := req["version"].(float64); ok {
		version = int(v)
	}

	var order models.AdjustmentOrder
	result := database.DB.First(&order, id)
	if result.Error != nil {
		utils.Error(c, utils.ErrCodeNotFound, "订单不存在")
		return
	}

	username, _ := c.Get("username")
	role, _ := c.Get("role")

	if order.Status != config.StatusRechecking {
		utils.Error(c, utils.ErrCodeStatusConflict, "当前状态不允许归档")
		return
	}

	if version > 0 && order.Version != version {
		utils.Error(c, utils.ErrCodeVersionConflict, "版本冲突，请刷新后重试")
		return
	}

	tx := database.DB.Begin()

	now := time.Now()
	updates := map[string]interface{}{
		"status":          config.StatusArchived,
		"current_handler": "",
		"version":         order.Version + 1,
		"archived_at":     &now,
	}

	if err := tx.Model(&order).Updates(updates).Error; err != nil {
		tx.Rollback()
		utils.Error(c, utils.ErrCodeInternal, "归档失败")
		return
	}

	record := models.ProcessingRecord{
		OrderID:      order.ID,
		Action:       "archive",
		FromStatus:   config.StatusRechecking,
		ToStatus:     config.StatusArchived,
		Operator:     username.(string),
		OperatorRole: role.(string),
		Remark:       "归档",
		CreatedAt:    now,
	}
	tx.Create(&record)

	auditLog := models.AuditLog{
		OrderID:      order.ID,
		Action:       "归档单据",
		Operator:     username.(string),
		OperatorRole: role.(string),
		Detail:       "单据归档",
		IP:           c.ClientIP(),
		CreatedAt:    now,
	}
	tx.Create(&auditLog)

	tx.Commit()

	var updatedOrder models.AdjustmentOrder
	database.DB.First(&updatedOrder, id)
	utils.Success(c, updatedOrder)
}

func GetAuditLogs(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "无效的订单ID")
		return
	}

	var logs []models.AuditLog
	database.DB.Where("order_id = ?", id).Order("id DESC").Find(&logs)

	utils.Success(c, logs)
}

func GetProcessingRecords(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "无效的订单ID")
		return
	}

	var records []models.ProcessingRecord
	database.DB.Where("order_id = ?", id).Order("id ASC").Find(&records)

	utils.Success(c, records)
}

func GetExceptionReasons(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		utils.Error(c, utils.ErrCodeBadRequest, "无效的订单ID")
		return
	}

	var reasons []models.ExceptionReason
	database.DB.Where("order_id = ?", id).Order("id DESC").Find(&reasons)

	utils.Success(c, reasons)
}
