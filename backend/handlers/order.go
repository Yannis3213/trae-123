package handlers

import (
	"backend/database"
	"backend/models"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v2"
)

func ListOrders(c *fiber.Ctx) error {
	status := c.Query("status")
	exceptionType := c.Query("exceptionType")
	startDate := c.Query("startDate")
	endDate := c.Query("endDate")
	handler := c.Query("handler")
	keyword := c.Query("keyword")
	page, _ := strconv.Atoi(c.Query("page", "1"))
	pageSize, _ := strconv.Atoi(c.Query("pageSize", "10"))

	if page < 1 {
		page = 1
	}
	if pageSize < 1 {
		pageSize = 10
	}

	var conditions []string
	var args []interface{}

	if status != "" {
		conditions = append(conditions, "o.status = ?")
		args = append(args, status)
	}
	if exceptionType != "" {
		conditions = append(conditions, "o.exception_type = ?")
		args = append(args, exceptionType)
	}
	if startDate != "" {
		conditions = append(conditions, "o.delivery_date >= ?")
		args = append(args, startDate)
	}
	if endDate != "" {
		conditions = append(conditions, "o.delivery_date <= ?")
		args = append(args, endDate)
	}
	if handler != "" {
		conditions = append(conditions, "o.current_handler = ?")
		args = append(args, handler)
	}
	if keyword != "" {
		conditions = append(conditions, "(o.order_no LIKE ? OR o.station_name LIKE ? OR o.station_leader LIKE ? OR o.driver_name LIKE ?)")
		kw := "%" + keyword + "%"
		args = append(args, kw, kw, kw, kw)
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	countQuery := "SELECT COUNT(*) FROM cold_chain_orders o " + whereClause
	var total int
	err := database.DB.QueryRow(countQuery, args...).Scan(&total)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	offset := (page - 1) * pageSize
	query := "SELECT id, order_no, delivery_date, route_name, driver_name, vehicle_no, departure_temp, arrival_temp, temperature_ok, station_name, station_leader, sign_status, exception_type, exception_remark, status, current_handler, current_role, version, audit_remark, created_at, updated_at FROM cold_chain_orders o " + whereClause + " ORDER BY o.id DESC LIMIT ? OFFSET ?"
	args = append(args, pageSize, offset)

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer rows.Close()

	var orders []models.ColdChainOrder
	for rows.Next() {
		var o models.ColdChainOrder
		var tempOK int
		err := rows.Scan(&o.ID, &o.OrderNo, &o.DeliveryDate, &o.RouteName, &o.DriverName, &o.VehicleNo, &o.DepartureTemp, &o.ArrivalTemp, &tempOK, &o.StationName, &o.StationLeader, &o.SignStatus, &o.ExceptionType, &o.ExceptionRemark, &o.Status, &o.CurrentHandler, &o.CurrentRole, &o.Version, &o.AuditRemark, &o.CreatedAt, &o.UpdatedAt)
		if err != nil {
			return c.Status(500).JSON(fiber.Map{"error": err.Error()})
		}
		o.TemperatureOK = tempOK == 1
		orders = append(orders, o)
	}

	if orders == nil {
		orders = []models.ColdChainOrder{}
	}

	return c.JSON(models.PaginatedResult{
		List:     orders,
		Total:    total,
		Page:     page,
		PageSize: pageSize,
	})
}

func GetOrder(c *fiber.Ctx) error {
	id := c.Params("id")

	var o models.ColdChainOrder
	var tempOK int
	row := database.DB.QueryRow(
		"SELECT id, order_no, delivery_date, route_name, driver_name, vehicle_no, departure_temp, arrival_temp, temperature_ok, station_name, station_leader, sign_status, exception_type, exception_remark, status, current_handler, current_role, version, audit_remark, created_at, updated_at FROM cold_chain_orders WHERE id = ?",
		id,
	)
	err := row.Scan(&o.ID, &o.OrderNo, &o.DeliveryDate, &o.RouteName, &o.DriverName, &o.VehicleNo, &o.DepartureTemp, &o.ArrivalTemp, &tempOK, &o.StationName, &o.StationLeader, &o.SignStatus, &o.ExceptionType, &o.ExceptionRemark, &o.Status, &o.CurrentHandler, &o.CurrentRole, &o.Version, &o.AuditRemark, &o.CreatedAt, &o.UpdatedAt)
	if err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "订单不存在"})
	}
	o.TemperatureOK = tempOK == 1

	rows, err := database.DB.Query(
		"SELECT id, order_no, action, from_status, to_status, operator, operator_role, reason, fail_reason, detail, created_at FROM audit_logs WHERE order_no = ? ORDER BY id DESC",
		o.OrderNo,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer rows.Close()

	var logs []models.AuditLog
	for rows.Next() {
		var l models.AuditLog
		err := rows.Scan(&l.ID, &l.OrderNo, &l.Action, &l.FromStatus, &l.ToStatus, &l.Operator, &l.OperatorRole, &l.Reason, &l.FailReason, &l.Detail, &l.CreatedAt)
		if err != nil {
			return c.Status(500).JSON(fiber.Map{"error": err.Error()})
		}
		logs = append(logs, l)
	}
	if logs == nil {
		logs = []models.AuditLog{}
	}

	return c.JSON(models.OrderWithAuditLogs{
		Order:     o,
		AuditLogs: logs,
	})
}

func CreateOrder(c *fiber.Ctx) error {
	user := c.Locals("user").(models.User)

	var o models.ColdChainOrder
	if err := c.BodyParser(&o); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	if o.OrderNo == "" {
		return c.Status(400).JSON(fiber.Map{"error": "配送单号不能为空"})
	}
	if o.DeliveryDate == "" {
		return c.Status(400).JSON(fiber.Map{"error": "配送日期不能为空"})
	}

	if o.Status == "" {
		o.Status = "草稿"
	}
	if o.SignStatus == "" {
		o.SignStatus = "正常签收"
	}
	if o.ExceptionType == "" {
		o.ExceptionType = "无"
	}
	if o.Version == 0 {
		o.Version = 1
	}
	o.CurrentHandler = user.DisplayName
	o.CurrentRole = user.Role

	tempOK := 1
	if !o.TemperatureOK {
		tempOK = 0
	}

	result, err := database.DB.Exec(
		"INSERT INTO cold_chain_orders (order_no, delivery_date, route_name, driver_name, vehicle_no, departure_temp, arrival_temp, temperature_ok, station_name, station_leader, sign_status, exception_type, exception_remark, status, current_handler, current_role, version, audit_remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
		o.OrderNo, o.DeliveryDate, o.RouteName, o.DriverName, o.VehicleNo, o.DepartureTemp, o.ArrivalTemp, tempOK, o.StationName, o.StationLeader, o.SignStatus, o.ExceptionType, o.ExceptionRemark, o.Status, o.CurrentHandler, o.CurrentRole, o.Version, o.AuditRemark,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	id, _ := result.LastInsertId()
	o.ID = int(id)

	_, err = database.DB.Exec(
		"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason) VALUES (?, '创建', '', ?, ?, ?, '')",
		o.OrderNo, o.Status, user.DisplayName, user.Role,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	return c.Status(201).JSON(o)
}

func UpdateOrder(c *fiber.Ctx) error {
	id := c.Params("id")
	user := c.Locals("user").(models.User)

	var current models.ColdChainOrder
	var tempOK int
	row := database.DB.QueryRow(
		"SELECT id, order_no, delivery_date, route_name, driver_name, vehicle_no, departure_temp, arrival_temp, temperature_ok, station_name, station_leader, sign_status, exception_type, exception_remark, status, current_handler, current_role, version, audit_remark, created_at, updated_at FROM cold_chain_orders WHERE id = ?",
		id,
	)
	err := row.Scan(&current.ID, &current.OrderNo, &current.DeliveryDate, &current.RouteName, &current.DriverName, &current.VehicleNo, &current.DepartureTemp, &current.ArrivalTemp, &tempOK, &current.StationName, &current.StationLeader, &current.SignStatus, &current.ExceptionType, &current.ExceptionRemark, &current.Status, &current.CurrentHandler, &current.CurrentRole, &current.Version, &current.AuditRemark, &current.CreatedAt, &current.UpdatedAt)
	if err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "订单不存在"})
	}

	if current.Status != "草稿" {
		return c.Status(400).JSON(fiber.Map{"error": "只有草稿状态的订单可以编辑"})
	}

	var o models.ColdChainOrder
	if err := c.BodyParser(&o); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	tempOKVal := 1
	if !o.TemperatureOK {
		tempOKVal = 0
	}

	_, err = database.DB.Exec(
		"UPDATE cold_chain_orders SET delivery_date=?, route_name=?, driver_name=?, vehicle_no=?, departure_temp=?, arrival_temp=?, temperature_ok=?, station_name=?, station_leader=?, sign_status=?, exception_type=?, exception_remark=?, audit_remark=?, updated_at=CURRENT_TIMESTAMP WHERE id=?",
		o.DeliveryDate, o.RouteName, o.DriverName, o.VehicleNo, o.DepartureTemp, o.ArrivalTemp, tempOKVal, o.StationName, o.StationLeader, o.SignStatus, o.ExceptionType, o.ExceptionRemark, o.AuditRemark, id,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	_, err = database.DB.Exec(
		"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason) VALUES (?, '状态变更', ?, ?, ?, ?, '')",
		current.OrderNo, current.Status, current.Status, user.DisplayName, user.Role,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	return c.JSON(fiber.Map{"message": "更新成功"})
}

func ChangeStatus(c *fiber.Ctx) error {
	id := c.Params("id")
	user := c.Locals("user").(models.User)

	var req models.StatusChangeRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	var current models.ColdChainOrder
	row := database.DB.QueryRow(
		"SELECT id, order_no, status, current_handler, current_role, version FROM cold_chain_orders WHERE id = ?",
		id,
	)
	err := row.Scan(&current.ID, &current.OrderNo, &current.Status, &current.CurrentHandler, &current.CurrentRole, &current.Version)
	if err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "订单不存在"})
	}

	fromStatus := current.Status
	toStatus := req.ToStatus

	if user.Role == "团长运营" {
		return c.Status(403).JSON(fiber.Map{"error": "团长运营角色无权变更状态"})
	}

	if fromStatus == "草稿" && toStatus == "待复核" {
		if user.Role != "履约专员" {
			return c.Status(403).JSON(fiber.Map{"error": "只有履约专员可以提交复核"})
		}
	} else if fromStatus == "待复核" && toStatus == "已归档" {
		if user.Role != "城市经理" {
			return c.Status(403).JSON(fiber.Map{"error": "只有城市经理可以归档"})
		}
	} else if fromStatus == "待复核" && toStatus == "草稿" {
		if user.Role != "城市经理" {
			return c.Status(403).JSON(fiber.Map{"error": "只有城市经理可以退回补正"})
		}
	} else {
		return c.Status(400).JSON(fiber.Map{"error": "不允许的状态变更: " + fromStatus + " → " + toStatus})
	}

	newVersion := current.Version + 1
	_, err = database.DB.Exec(
		"UPDATE cold_chain_orders SET status=?, current_handler=?, current_role=?, version=?, updated_at=CURRENT_TIMESTAMP WHERE id=?",
		toStatus, user.DisplayName, user.Role, newVersion, id,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	action := "状态变更"
	if fromStatus == "待复核" && toStatus == "草稿" {
		action = "退回补正"
	}

	_, err = database.DB.Exec(
		"INSERT INTO audit_logs (order_no, action, from_status, to_status, operator, operator_role, reason) VALUES (?, ?, ?, ?, ?, ?, ?)",
		current.OrderNo, action, fromStatus, toStatus, user.DisplayName, user.Role, req.Reason,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	return c.JSON(fiber.Map{
		"message":  "状态变更成功",
		"fromStatus": fromStatus,
		"toStatus":   toStatus,
		"version":    newVersion,
	})
}

func ExportOrders(c *fiber.Ctx) error {
	status := c.Query("status")
	exceptionType := c.Query("exceptionType")
	startDate := c.Query("startDate")
	endDate := c.Query("endDate")
	handler := c.Query("handler")
	keyword := c.Query("keyword")

	var conditions []string
	var args []interface{}

	if status != "" {
		conditions = append(conditions, "status = ?")
		args = append(args, status)
	}
	if exceptionType != "" {
		conditions = append(conditions, "exception_type = ?")
		args = append(args, exceptionType)
	}
	if startDate != "" {
		conditions = append(conditions, "delivery_date >= ?")
		args = append(args, startDate)
	}
	if endDate != "" {
		conditions = append(conditions, "delivery_date <= ?")
		args = append(args, endDate)
	}
	if handler != "" {
		conditions = append(conditions, "current_handler = ?")
		args = append(args, handler)
	}
	if keyword != "" {
		conditions = append(conditions, "(order_no LIKE ? OR station_name LIKE ? OR station_leader LIKE ? OR driver_name LIKE ?)")
		kw := "%" + keyword + "%"
		args = append(args, kw, kw, kw, kw)
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE " + strings.Join(conditions, " AND ")
	}

	query := "SELECT id, order_no, delivery_date, route_name, driver_name, vehicle_no, departure_temp, arrival_temp, temperature_ok, station_name, station_leader, sign_status, exception_type, exception_remark, status, current_handler, current_role, version, audit_remark, created_at, updated_at FROM cold_chain_orders " + whereClause + " ORDER BY id DESC"

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer rows.Close()

	var orders []models.ColdChainOrder
	for rows.Next() {
		var o models.ColdChainOrder
		var tempOK int
		err := rows.Scan(&o.ID, &o.OrderNo, &o.DeliveryDate, &o.RouteName, &o.DriverName, &o.VehicleNo, &o.DepartureTemp, &o.ArrivalTemp, &tempOK, &o.StationName, &o.StationLeader, &o.SignStatus, &o.ExceptionType, &o.ExceptionRemark, &o.Status, &o.CurrentHandler, &o.CurrentRole, &o.Version, &o.AuditRemark, &o.CreatedAt, &o.UpdatedAt)
		if err != nil {
			return c.Status(500).JSON(fiber.Map{"error": err.Error()})
		}
		o.TemperatureOK = tempOK == 1
		orders = append(orders, o)
	}

	if orders == nil {
		orders = []models.ColdChainOrder{}
	}

	user := c.Locals("user").(models.User)
	_, _ = database.DB.Exec(
		"INSERT INTO audit_logs (action, operator, operator_role, detail) VALUES ('导出', ?, ?, ?)",
		user.DisplayName, user.Role, "",
	)

	return c.JSON(fiber.Map{"data": orders, "total": len(orders)})
}
