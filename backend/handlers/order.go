package handlers

import (
	"encoding/csv"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"freight-backend/database"
	"freight-backend/models"
	"freight-backend/utils"

	"github.com/gin-gonic/gin"
)

type OrderHandler struct{}

func NewOrderHandler() *OrderHandler {
	return &OrderHandler{}
}

type CreateOrderRequest struct {
	OrderDate       string `json:"orderDate"`
	CustomerName    string `json:"customerName"`
	CustomerContact string `json:"customerContact"`
	CustomerPhone   string `json:"customerPhone"`
	GoodsName       string `json:"goodsName"`
	GoodsWeight     string `json:"goodsWeight"`
	GoodsVolume     string `json:"goodsVolume"`
	GoodsQuantity   int    `json:"goodsQuantity"`
	ShipFrom        string `json:"shipFrom"`
	ShipTo          string `json:"shipTo"`
	PlanShipDate    string `json:"planShipDate"`
	PlanArriveDate  string `json:"planArriveDate"`
	FreightFee      string `json:"freightFee"`
	PaymentMethod   string `json:"paymentMethod"`
	DelegateRemark  string `json:"delegateRemark"`
}

type UpdateDelegateRequest CreateOrderRequest

type UpdateDispatchRequest struct {
	VehiclePlate   string `json:"vehiclePlate"`
	DriverName     string `json:"driverName"`
	DriverPhone    string `json:"driverPhone"`
	VehicleType    string `json:"vehicleType"`
	LoadWeight     string `json:"loadWeight"`
	DispatchDate   string `json:"dispatchDate"`
	DispatchRemark string `json:"dispatchRemark"`
	ActualShipDate string `json:"actualShipDate"`
}

type UpdateReceiptRequest struct {
	ActualArriveDate string `json:"actualArriveDate"`
	SignDate         string `json:"signDate"`
	SignPerson       string `json:"signPerson"`
	SignPhone        string `json:"signPhone"`
	SignStatus       string `json:"signStatus"`
	SignRemark       string `json:"signRemark"`
	ReceiptNo        string `json:"receiptNo"`
	ReceiptStatus    string `json:"receiptStatus"`
}

type SupplementRequest struct {
	OrderDate       string `json:"orderDate"`
	CustomerName    string `json:"customerName"`
	CustomerContact string `json:"customerContact"`
	CustomerPhone   string `json:"customerPhone"`
	GoodsName       string `json:"goodsName"`
	GoodsWeight     string `json:"goodsWeight"`
	GoodsVolume     string `json:"goodsVolume"`
	GoodsQuantity   int    `json:"goodsQuantity"`
	ShipFrom        string `json:"shipFrom"`
	ShipTo          string `json:"shipTo"`
	PlanShipDate    string `json:"planShipDate"`
	PlanArriveDate  string `json:"planArriveDate"`
	FreightFee      string `json:"freightFee"`
	PaymentMethod   string `json:"paymentMethod"`
	DelegateRemark  string `json:"delegateRemark"`
	Remark          string `json:"remark"`
}

type StatusChangeRequest struct {
	Action      string `json:"action" binding:"required"`
	AuditRemark string `json:"auditRemark"`
}

type BatchRequest struct {
	OrderIds    []uint `json:"orderIds" binding:"required"`
	Action      string `json:"action" binding:"required"`
	AuditRemark string `json:"auditRemark"`
}

func (h *OrderHandler) ListOrders(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	status := c.Query("status")
	keyword := c.Query("keyword")
	customerName := c.Query("customerName")
	startDate := c.Query("startDate")
	endDate := c.Query("endDate")
	handler := c.Query("handler")

	query := database.DB.Model(&models.ShippingOrder{}).Where("is_supplement = ?", false)

	if status != "" {
		query = query.Where("current_status = ?", status)
	}
	if keyword != "" {
		query = query.Where("order_no LIKE ? OR customer_name LIKE ? OR goods_name LIKE ?",
			"%"+keyword+"%", "%"+keyword+"%", "%"+keyword+"%")
	}
	if customerName != "" {
		query = query.Where("customer_name LIKE ?", "%"+customerName+"%")
	}
	if startDate != "" {
		query = query.Where("order_date >= ?", startDate)
	}
	if endDate != "" {
		query = query.Where("order_date <= ?", endDate)
	}
	if handler != "" {
		query = query.Where("current_handler = ?", handler)
	}

	var total int64
	query.Count(&total)

	var orders []models.ShippingOrder
	offset := (page - 1) * pageSize
	if err := query.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&orders).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询失败"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"total":    total,
		"page":     page,
		"pageSize": pageSize,
		"list":     orders,
	})
}

func (h *OrderHandler) GetOrder(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	var order models.ShippingOrder
	if err := database.DB.First(&order, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "运输订单不存在"})
		return
	}

	var supplements []models.ShippingOrder
	if order.OriginalOrderID != nil {
		database.DB.Where("original_order_id = ? OR id = ?", *order.OriginalOrderID, *order.OriginalOrderID).
			Where("is_supplement = ?", true).Find(&supplements)
	} else {
		database.DB.Where("original_order_id = ?", order.ID).Where("is_supplement = ?", true).Find(&supplements)
	}

	var original *models.ShippingOrder
	if order.IsSupplement && order.OriginalOrderID != nil {
		var orig models.ShippingOrder
		if database.DB.First(&orig, *order.OriginalOrderID).Error == nil {
			original = &orig
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"order":       order,
		"supplements": supplements,
		"original":    original,
	})
}

func (h *OrderHandler) CreateOrder(c *gin.Context) {
	var req CreateOrderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误: " + err.Error()})
		return
	}

	username := c.GetString("username")
	realName := c.GetString("realName")

	order := models.ShippingOrder{
		OrderNo:         utils.GenerateOrderNo(),
		Version:         1,
		CurrentStatus:   models.StatusDraft,
		CurrentHandler:  username,
		AuditRemark:     "",
		IsSupplement:    false,
		OrderDate:       req.OrderDate,
		CustomerName:    req.CustomerName,
		CustomerContact: req.CustomerContact,
		CustomerPhone:   req.CustomerPhone,
		GoodsName:       req.GoodsName,
		GoodsWeight:     req.GoodsWeight,
		GoodsVolume:     req.GoodsVolume,
		GoodsQuantity:   req.GoodsQuantity,
		ShipFrom:        req.ShipFrom,
		ShipTo:          req.ShipTo,
		PlanShipDate:    req.PlanShipDate,
		PlanArriveDate:  req.PlanArriveDate,
		FreightFee:      req.FreightFee,
		PaymentMethod:   req.PaymentMethod,
		DelegateRemark:  req.DelegateRemark,
		CreatedBy:       username,
		CreatedByName:   realName,
	}

	if err := database.DB.Create(&order).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建运输订单失败"})
		return
	}

	audit := models.AuditLog{
		OrderID:      order.ID,
		OrderNo:      order.OrderNo,
		OperatorID:   c.GetUint("userId"),
		OperatorName: realName,
		OperatorRole: models.Role(c.GetString("role")),
		Action:       "创建运输订单",
		PrevStatus:   "",
		CurrStatus:   models.StatusDraft,
		PrevHandler:  "",
		CurrHandler:  username,
		PrevVersion:  0,
		CurrVersion:  1,
		AuditRemark:  "客服专员录入运输委托信息",
		Timestamp:    time.Now(),
	}
	database.DB.Create(&audit)

	c.JSON(http.StatusCreated, order)
}

func (h *OrderHandler) UpdateDelegate(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	var order models.ShippingOrder
	if err := database.DB.First(&order, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "运输订单不存在"})
		return
	}

	if order.CurrentStatus != models.StatusDraft && order.CurrentStatus != models.StatusPending {
		c.JSON(http.StatusBadRequest, gin.H{"error": "当前状态不允许修改委托信息"})
		return
	}

	var req UpdateDelegateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误"})
		return
	}

	prevOrder := order

	order.OrderDate = req.OrderDate
	order.CustomerName = req.CustomerName
	order.CustomerContact = req.CustomerContact
	order.CustomerPhone = req.CustomerPhone
	order.GoodsName = req.GoodsName
	order.GoodsWeight = req.GoodsWeight
	order.GoodsVolume = req.GoodsVolume
	order.GoodsQuantity = req.GoodsQuantity
	order.ShipFrom = req.ShipFrom
	order.ShipTo = req.ShipTo
	order.PlanShipDate = req.PlanShipDate
	order.PlanArriveDate = req.PlanArriveDate
	order.FreightFee = req.FreightFee
	order.PaymentMethod = req.PaymentMethod
	order.DelegateRemark = req.DelegateRemark
	order.Version += 1

	if err := database.DB.Save(&order).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新委托信息失败"})
		return
	}

	username := c.GetString("username")
	realName := c.GetString("realName")
	audit := models.AuditLog{
		OrderID:      order.ID,
		OrderNo:      order.OrderNo,
		OperatorID:   c.GetUint("userId"),
		OperatorName: realName,
		OperatorRole: models.Role(c.GetString("role")),
		Action:       "修改运输委托信息",
		PrevStatus:   prevOrder.CurrentStatus,
		CurrStatus:   order.CurrentStatus,
		PrevHandler:  prevOrder.CurrentHandler,
		CurrHandler:  username,
		PrevVersion:  prevOrder.Version,
		CurrVersion:  order.Version,
		FieldChanges: utils.DiffFieldsJSON(prevOrder, order),
		Timestamp:    time.Now(),
	}
	database.DB.Create(&audit)

	c.JSON(http.StatusOK, order)
}

func (h *OrderHandler) UpdateDispatch(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	var order models.ShippingOrder
	if err := database.DB.First(&order, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "运输订单不存在"})
		return
	}

	if order.CurrentStatus == models.StatusArchived {
		c.JSON(http.StatusBadRequest, gin.H{"error": "已归档订单不允许修改调度信息"})
		return
	}

	var req UpdateDispatchRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误"})
		return
	}

	prevOrder := order

	order.VehiclePlate = req.VehiclePlate
	order.DriverName = req.DriverName
	order.DriverPhone = req.DriverPhone
	order.VehicleType = req.VehicleType
	order.LoadWeight = req.LoadWeight
	order.DispatchDate = req.DispatchDate
	order.DispatchRemark = req.DispatchRemark
	order.ActualShipDate = req.ActualShipDate
	order.Version += 1

	if err := database.DB.Save(&order).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新调度信息失败"})
		return
	}

	username := c.GetString("username")
	realName := c.GetString("realName")
	audit := models.AuditLog{
		OrderID:      order.ID,
		OrderNo:      order.OrderNo,
		OperatorID:   c.GetUint("userId"),
		OperatorName: realName,
		OperatorRole: models.Role(c.GetString("role")),
		Action:       "修改车辆调度信息",
		PrevStatus:   prevOrder.CurrentStatus,
		CurrStatus:   order.CurrentStatus,
		PrevHandler:  prevOrder.CurrentHandler,
		CurrHandler:  username,
		PrevVersion:  prevOrder.Version,
		CurrVersion:  order.Version,
		FieldChanges: utils.DiffFieldsJSON(prevOrder, order),
		Timestamp:    time.Now(),
	}
	database.DB.Create(&audit)

	c.JSON(http.StatusOK, order)
}

func (h *OrderHandler) UpdateReceipt(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	var order models.ShippingOrder
	if err := database.DB.First(&order, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "运输订单不存在"})
		return
	}

	if order.CurrentStatus == models.StatusArchived {
		c.JSON(http.StatusBadRequest, gin.H{"error": "已归档订单不允许修改回单信息"})
		return
	}

	var req UpdateReceiptRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误"})
		return
	}

	prevOrder := order

	order.ActualArriveDate = req.ActualArriveDate
	order.SignDate = req.SignDate
	order.SignPerson = req.SignPerson
	order.SignPhone = req.SignPhone
	order.SignStatus = req.SignStatus
	order.SignRemark = req.SignRemark
	order.ReceiptNo = req.ReceiptNo
	order.ReceiptStatus = req.ReceiptStatus
	order.Version += 1

	if err := database.DB.Save(&order).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新回单信息失败"})
		return
	}

	username := c.GetString("username")
	realName := c.GetString("realName")
	audit := models.AuditLog{
		OrderID:      order.ID,
		OrderNo:      order.OrderNo,
		OperatorID:   c.GetUint("userId"),
		OperatorName: realName,
		OperatorRole: models.Role(c.GetString("role")),
		Action:       "修改签收回单信息",
		PrevStatus:   prevOrder.CurrentStatus,
		CurrStatus:   order.CurrentStatus,
		PrevHandler:  prevOrder.CurrentHandler,
		CurrHandler:  username,
		PrevVersion:  prevOrder.Version,
		CurrVersion:  order.Version,
		FieldChanges: utils.DiffFieldsJSON(prevOrder, order),
		Timestamp:    time.Now(),
	}
	database.DB.Create(&audit)

	c.JSON(http.StatusOK, order)
}

func (h *OrderHandler) AddSupplement(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	var order models.ShippingOrder
	if err := database.DB.First(&order, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "运输订单不存在"})
		return
	}

	if order.IsSupplement {
		c.JSON(http.StatusBadRequest, gin.H{"error": "补录记录不允许再次补录"})
		return
	}

	var req SupplementRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误"})
		return
	}

	username := c.GetString("username")
	realName := c.GetString("realName")
	origID := order.ID

	supplement := models.ShippingOrder{
		OrderNo:         fmt.Sprintf("%s-SUP%02d", order.OrderNo, time.Now().Unix()%100),
		Version:         1,
		CurrentStatus:   order.CurrentStatus,
		CurrentHandler:  username,
		AuditRemark:     req.Remark,
		IsSupplement:    true,
		OriginalOrderID: &origID,
		OrderDate:       req.OrderDate,
		CustomerName:    req.CustomerName,
		CustomerContact: req.CustomerContact,
		CustomerPhone:   req.CustomerPhone,
		GoodsName:       req.GoodsName,
		GoodsWeight:     req.GoodsWeight,
		GoodsVolume:     req.GoodsVolume,
		GoodsQuantity:   req.GoodsQuantity,
		ShipFrom:        req.ShipFrom,
		ShipTo:          req.ShipTo,
		PlanShipDate:    req.PlanShipDate,
		PlanArriveDate:  req.PlanArriveDate,
		FreightFee:      req.FreightFee,
		PaymentMethod:   req.PaymentMethod,
		DelegateRemark:  req.DelegateRemark,
		VehiclePlate:    order.VehiclePlate,
		DriverName:      order.DriverName,
		DriverPhone:     order.DriverPhone,
		VehicleType:     order.VehicleType,
		LoadWeight:      order.LoadWeight,
		DispatchDate:    order.DispatchDate,
		DispatchRemark:  order.DispatchRemark,
		ActualShipDate:  order.ActualShipDate,
		CreatedBy:       username,
		CreatedByName:   realName,
	}

	if err := database.DB.Create(&supplement).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "创建补录记录失败"})
		return
	}

	order.Version += 1
	order.AuditRemark = fmt.Sprintf("最新补录：%s", req.Remark)
	database.DB.Save(&order)

	audit := models.AuditLog{
		OrderID:      order.ID,
		OrderNo:      order.OrderNo,
		OperatorID:   c.GetUint("userId"),
		OperatorName: realName,
		OperatorRole: models.Role(c.GetString("role")),
		Action:       "移动补录（新增补录记录）",
		PrevStatus:   order.CurrentStatus,
		CurrStatus:   order.CurrentStatus,
		PrevHandler:  order.CurrentHandler,
		CurrHandler:  username,
		PrevVersion:  order.Version - 1,
		CurrVersion:  order.Version,
		AuditRemark:  "补录新记录，原值保留，补录ID：" + strconv.Itoa(int(supplement.ID)),
		Timestamp:    time.Now(),
	}
	database.DB.Create(&audit)

	c.JSON(http.StatusCreated, supplement)
}

func (h *OrderHandler) ChangeStatus(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	var order models.ShippingOrder
	if err := database.DB.First(&order, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "运输订单不存在"})
		return
	}

	if order.IsSupplement {
		c.JSON(http.StatusBadRequest, gin.H{"error": "补录记录不允许独立流转状态"})
		return
	}

	var req StatusChangeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误"})
		return
	}

	role := c.GetString("role")
	realName := c.GetString("realName")
	prevStatus := order.CurrentStatus
	prevHandler := order.CurrentHandler
	prevVersion := order.Version

	var newStatus models.OrderStatus
	var actionName string
	var allowed bool

	switch req.Action {
	case "submit_review":
		if role != string(models.RoleCustomerService) && role != string(models.RoleDispatcher) {
			c.JSON(http.StatusForbidden, gin.H{"error": "仅客服或调度可提交复核"})
			return
		}
		if order.CurrentStatus != models.StatusDraft {
			c.JSON(http.StatusBadRequest, gin.H{"error": "当前状态不可提交复核"})
			return
		}
		newStatus = models.StatusPending
		actionName = "提交复核"
		allowed = true
	case "submit_archive":
		if role != string(models.RoleDispatcher) {
			c.JSON(http.StatusForbidden, gin.H{"error": "仅调度主管可提交归档"})
			return
		}
		if order.CurrentStatus != models.StatusDraft && order.CurrentStatus != models.StatusPending {
			c.JSON(http.StatusBadRequest, gin.H{"error": "当前状态不可提交归档"})
			return
		}
		newStatus = models.StatusPending
		actionName = "调度核对-提交归档复核"
		allowed = true
	case "confirm_archive":
		if role != string(models.RoleOperationsMgr) {
			c.JSON(http.StatusForbidden, gin.H{"error": "仅运营经理可确认归档"})
			return
		}
		if order.CurrentStatus != models.StatusPending {
			c.JSON(http.StatusBadRequest, gin.H{"error": "当前状态不可确认归档"})
			return
		}
		newStatus = models.StatusArchived
		actionName = "运营确认-归档"
		allowed = true
	case "reject":
		if role != string(models.RoleDispatcher) && role != string(models.RoleOperationsMgr) {
			c.JSON(http.StatusForbidden, gin.H{"error": "无权限驳回"})
			return
		}
		if order.CurrentStatus == models.StatusArchived {
			c.JSON(http.StatusBadRequest, gin.H{"error": "已归档订单不可驳回"})
			return
		}
		newStatus = models.StatusDraft
		actionName = "驳回修改"
		allowed = true
	case "reopen":
		if role != string(models.RoleOperationsMgr) {
			c.JSON(http.StatusForbidden, gin.H{"error": "仅运营经理可重开订单"})
			return
		}
		if order.CurrentStatus != models.StatusArchived {
			c.JSON(http.StatusBadRequest, gin.H{"error": "仅已归档订单可重开"})
			return
		}
		newStatus = models.StatusPending
		actionName = "重开订单"
		allowed = true
	default:
		c.JSON(http.StatusBadRequest, gin.H{"error": "未知操作类型"})
		return
	}

	if !allowed {
		c.JSON(http.StatusBadRequest, gin.H{"error": "操作不被允许"})
		return
	}

	order.CurrentStatus = newStatus
	order.CurrentHandler = utils.GetNextHandlerUsername(req.Action, role)
	order.AuditRemark = req.AuditRemark
	order.Version += 1

	if err := database.DB.Save(&order).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "更新状态失败"})
		return
	}

	audit := models.AuditLog{
		OrderID:      order.ID,
		OrderNo:      order.OrderNo,
		OperatorID:   c.GetUint("userId"),
		OperatorName: realName,
		OperatorRole: models.Role(role),
		Action:       actionName,
		PrevStatus:   prevStatus,
		CurrStatus:   newStatus,
		PrevHandler:  prevHandler,
		CurrHandler:  order.CurrentHandler,
		PrevVersion:  prevVersion,
		CurrVersion:  order.Version,
		AuditRemark:  req.AuditRemark,
		Timestamp:    time.Now(),
	}
	database.DB.Create(&audit)

	c.JSON(http.StatusOK, order)
}

func (h *OrderHandler) BatchOperation(c *gin.Context) {
	var req BatchRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "请求参数错误"})
		return
	}

	role := c.GetString("role")
	userId := c.GetUint("userId")
	realName := c.GetString("realName")

	batch := models.BatchResult{
		BatchNo:      utils.GenerateBatchNo(),
		OperatorID:   userId,
		OperatorName: realName,
		TotalCount:   len(req.OrderIds),
		ActionType:   req.Action,
	}
	database.DB.Create(&batch)

	successCount := 0
	failCount := 0

	for _, orderID := range req.OrderIds {
		var order models.ShippingOrder
		detail := models.BatchDetail{
			BatchID: batch.ID,
			OrderID: orderID,
		}

		if err := database.DB.First(&order, orderID).Error; err != nil {
			failCount++
			detail.FailureReason = "运输订单不存在"
			auditFail := models.AuditLog{
				OrderID:      orderID,
				OrderNo:      "",
				OperatorID:   userId,
				OperatorName: realName,
				OperatorRole: models.Role(role),
				Action:       req.Action + "（批量失败）",
				PrevStatus:   "",
				CurrStatus:   "",
				PrevHandler:  "",
				CurrHandler:  "",
				PrevVersion:  0,
				CurrVersion:  0,
				FailureReason: "运输订单不存在",
				AuditRemark:  req.AuditRemark + "（批次号：" + batch.BatchNo + "）",
				Timestamp:    time.Now(),
			}
			database.DB.Create(&auditFail)
			database.DB.Create(&detail)
			continue
		}

		if order.IsSupplement {
			failCount++
			detail.OrderNo = order.OrderNo
			detail.FailureReason = "补录记录不可批量操作"
			auditFail := models.AuditLog{
				OrderID:       order.ID,
				OrderNo:       order.OrderNo,
				OperatorID:    userId,
				OperatorName:  realName,
				OperatorRole:  models.Role(role),
				Action:        req.Action + "（批量失败）",
				PrevStatus:    order.CurrentStatus,
				CurrStatus:    order.CurrentStatus,
				PrevHandler:   order.CurrentHandler,
				CurrHandler:   order.CurrentHandler,
				PrevVersion:   order.Version,
				CurrVersion:   order.Version,
				FailureReason: "补录记录不可批量操作",
				AuditRemark:   req.AuditRemark + "（批次号：" + batch.BatchNo + "）",
				Timestamp:     time.Now(),
			}
			database.DB.Create(&auditFail)
			database.DB.Create(&detail)
			continue
		}

		detail.OrderNo = order.OrderNo
		prevStatus := order.CurrentStatus
		prevHandler := order.CurrentHandler
		prevVersion := order.Version

		var ok bool
		var newStatus models.OrderStatus
		var actionName string
		failReason := ""

		switch req.Action {
		case "batch_submit_review":
			if (role == string(models.RoleCustomerService) || role == string(models.RoleDispatcher)) &&
				order.CurrentStatus == models.StatusDraft {
				newStatus = models.StatusPending
				actionName = "批量提交复核"
				ok = true
			} else {
				failReason = "状态或权限不符合"
			}
		case "batch_confirm_archive":
			if role == string(models.RoleOperationsMgr) && order.CurrentStatus == models.StatusPending {
				newStatus = models.StatusArchived
				actionName = "批量确认归档"
				ok = true
			} else {
				failReason = "状态或权限不符合"
			}
		default:
			failReason = "未知批量操作"
		}

		if ok {
			nextHandler := utils.GetNextHandlerUsername(req.Action, role)
			order.CurrentStatus = newStatus
			order.CurrentHandler = nextHandler
			order.AuditRemark = req.AuditRemark
			order.Version += 1
			if err := database.DB.Save(&order).Error; err == nil {
				audit := models.AuditLog{
					OrderID:      order.ID,
					OrderNo:      order.OrderNo,
					OperatorID:   userId,
					OperatorName: realName,
					OperatorRole: models.Role(role),
					Action:       actionName,
					PrevStatus:   prevStatus,
					CurrStatus:   newStatus,
					PrevHandler:  prevHandler,
					CurrHandler:  nextHandler,
					PrevVersion:  prevVersion,
					CurrVersion:  order.Version,
					AuditRemark:  req.AuditRemark + "（批次号：" + batch.BatchNo + "）",
					Timestamp:    time.Now(),
				}
				database.DB.Create(&audit)
				detail.Success = true
				successCount++
			} else {
				detail.FailureReason = "保存失败：" + err.Error()
				auditFail := models.AuditLog{
					OrderID:       order.ID,
					OrderNo:       order.OrderNo,
					OperatorID:    userId,
					OperatorName:  realName,
					OperatorRole:  models.Role(role),
					Action:        actionName + "（批量失败）",
					PrevStatus:    prevStatus,
					CurrStatus:    prevStatus,
					PrevHandler:   prevHandler,
					CurrHandler:   prevHandler,
					PrevVersion:   prevVersion,
					CurrVersion:   prevVersion,
					FailureReason: "保存失败：" + err.Error(),
					AuditRemark:   req.AuditRemark + "（批次号：" + batch.BatchNo + "）",
					Timestamp:     time.Now(),
				}
				database.DB.Create(&auditFail)
				failCount++
			}
		} else {
			detail.FailureReason = failReason
			auditFail := models.AuditLog{
				OrderID:       order.ID,
				OrderNo:       order.OrderNo,
				OperatorID:    userId,
				OperatorName:  realName,
				OperatorRole:  models.Role(role),
				Action:        req.Action + "（批量失败）",
				PrevStatus:    prevStatus,
				CurrStatus:    prevStatus,
				PrevHandler:   prevHandler,
				CurrHandler:   prevHandler,
				PrevVersion:   prevVersion,
				CurrVersion:   prevVersion,
				FailureReason: failReason,
				AuditRemark:   req.AuditRemark + "（批次号：" + batch.BatchNo + "）",
				Timestamp:     time.Now(),
			}
			database.DB.Create(&auditFail)
			failCount++
		}

		database.DB.Create(&detail)
	}

	batch.SuccessCount = successCount
	batch.FailCount = failCount
	database.DB.Save(&batch)

	c.JSON(http.StatusOK, gin.H{
		"batchId":      batch.ID,
		"batchNo":      batch.BatchNo,
		"totalCount":   batch.TotalCount,
		"successCount": successCount,
		"failCount":    failCount,
	})
}

func (h *OrderHandler) GetAuditLogs(c *gin.Context) {
	orderID, _ := strconv.Atoi(c.Param("id"))

	var logs []models.AuditLog
	if err := database.DB.Where("order_id = ?", orderID).Order("timestamp DESC").Find(&logs).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "查询审计轨迹失败"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"list": logs,
	})
}

func (h *OrderHandler) GetStatistics(c *gin.Context) {
	var total int64
	var draftCount int64
	var pendingCount int64
	var archivedCount int64
	var todayNew int64

	database.DB.Model(&models.ShippingOrder{}).Where("is_supplement = ?", false).Count(&total)
	database.DB.Model(&models.ShippingOrder{}).Where("is_supplement = ? AND current_status = ?", false, models.StatusDraft).Count(&draftCount)
	database.DB.Model(&models.ShippingOrder{}).Where("is_supplement = ? AND current_status = ?", false, models.StatusPending).Count(&pendingCount)
	database.DB.Model(&models.ShippingOrder{}).Where("is_supplement = ? AND current_status = ?", false, models.StatusArchived).Count(&archivedCount)

	today := time.Now().Format("2006-01-02")
	database.DB.Model(&models.ShippingOrder{}).Where("is_supplement = ? AND DATE(created_at) = ?", false, today).Count(&todayNew)

	c.JSON(http.StatusOK, gin.H{
		"total":        total,
		"draftCount":   draftCount,
		"pendingCount": pendingCount,
		"archivedCount": archivedCount,
		"todayNew":     todayNew,
	})
}

func (h *OrderHandler) ExportCSV(c *gin.Context) {
	status := c.Query("status")
	keyword := c.Query("keyword")
	customerName := c.Query("customerName")
	startDate := c.Query("startDate")
	endDate := c.Query("endDate")
	handler := c.Query("handler")
	idsStr := c.Query("ids")

	query := database.DB.Model(&models.ShippingOrder{}).Where("is_supplement = ?", false)

	if status != "" {
		query = query.Where("current_status = ?", status)
	}
	if keyword != "" {
		query = query.Where("order_no LIKE ? OR customer_name LIKE ? OR goods_name LIKE ?",
			"%"+keyword+"%", "%"+keyword+"%", "%"+keyword+"%")
	}
	if customerName != "" {
		query = query.Where("customer_name LIKE ?", "%"+customerName+"%")
	}
	if startDate != "" {
		query = query.Where("order_date >= ?", startDate)
	}
	if endDate != "" {
		query = query.Where("order_date <= ?", endDate)
	}
	if handler != "" {
		query = query.Where("current_handler = ?", handler)
	}
	if idsStr != "" {
		ids := []uint{}
		for _, s := range strings.Split(idsStr, ",") {
			if id, err := strconv.Atoi(s); err == nil {
				ids = append(ids, uint(id))
			}
		}
		if len(ids) > 0 {
			query = query.Where("id IN ?", ids)
		}
	}

	var orders []models.ShippingOrder
	query.Order("created_at DESC").Find(&orders)

	exportTime := time.Now().Format("2006-01-02 15:04:05")
	fileName := fmt.Sprintf("运输订单_%s.csv", time.Now().Format("20060102_150405"))

	c.Header("Content-Type", "text/csv; charset=utf-8")
	c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=%s", fileName))
	c.Writer.Write([]byte{0xEF, 0xBB, 0xBF})

	writer := csv.NewWriter(c.Writer)
	writer.Write([]string{"货运物流公司-运输订单导出（当前筛选结果）"})
	writer.Write([]string{fmt.Sprintf("导出时间：%s  共 %d 条", exportTime, len(orders))})
	writer.Write([]string{})

	writer.Write([]string{
		"运输订单号", "订单日期", "当前状态", "当前处理人", "版本号",
		"客户名称", "客户联系人", "客户电话",
		"货物名称", "重量", "体积", "件数",
		"发货地", "收货地",
		"计划发运", "计划到达",
		"运费", "结算方式",
		"车牌号", "司机姓名", "司机电话", "车型", "调度日期",
		"实际发运", "实际到达",
		"签收日期", "签收人", "签收状态",
		"回单号", "回单状态",
		"创建人", "创建时间", "更新时间",
	})

	for _, o := range orders {
		writer.Write([]string{
			o.OrderNo, o.OrderDate, string(o.CurrentStatus), o.CurrentHandler, strconv.Itoa(o.Version),
			o.CustomerName, o.CustomerContact, o.CustomerPhone,
			o.GoodsName, o.GoodsWeight, o.GoodsVolume, strconv.Itoa(o.GoodsQuantity),
			o.ShipFrom, o.ShipTo,
			o.PlanShipDate, o.PlanArriveDate,
			o.FreightFee, o.PaymentMethod,
			o.VehiclePlate, o.DriverName, o.DriverPhone, o.VehicleType, o.DispatchDate,
			o.ActualShipDate, o.ActualArriveDate,
			o.SignDate, o.SignPerson, o.SignStatus,
			o.ReceiptNo, o.ReceiptStatus,
			o.CreatedByName, o.CreatedAt.Format("2006-01-02 15:04"),
			o.UpdatedAt.Format("2006-01-02 15:04"),
		})
	}

	writer.Flush()
}

func (h *OrderHandler) GetBatchResults(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))

	var total int64
	database.DB.Model(&models.BatchResult{}).Count(&total)

	var results []models.BatchResult
	offset := (page - 1) * pageSize
	database.DB.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&results)

	c.JSON(http.StatusOK, gin.H{
		"total":    total,
		"page":     page,
		"pageSize": pageSize,
		"list":     results,
	})
}

func (h *OrderHandler) GetBatchDetail(c *gin.Context) {
	batchId, _ := strconv.Atoi(c.Param("id"))

	var batch models.BatchResult
	if err := database.DB.First(&batch, batchId).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "批量结果不存在"})
		return
	}

	var details []models.BatchDetail
	database.DB.Where("batch_id = ?", batchId).Find(&details)

	c.JSON(http.StatusOK, gin.H{
		"batch":   batch,
		"details": details,
	})
}
