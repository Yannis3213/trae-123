package handlers

import (
	"agri-service-server/database"
	"agri-service-server/models"
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v2"
)

var rolePermissions = map[string][]string{
	"田间管理员": {"create", "update", "verify", "batch_import", "transition"},
	"农技员":    {"confirm_work", "verify"},
	"合作社主任":  {"transition", "fee_settle", "transition_sign"},
}

func hasPermission(role, action string) bool {
	actions, ok := rolePermissions[role]
	if !ok {
		return false
	}
	for _, a := range actions {
		if a == action {
			return true
		}
	}
	return false
}

func ListOrders(c *fiber.Ctx) error {
	filter := models.OrderFilter{
		ResponsibleName: c.Query("responsible_name", ""),
		Priority:        c.Query("priority", ""),
		Deadline:        c.Query("deadline", ""),
		Status:          c.Query("status", ""),
		Page:            c.QueryInt("page", 1),
		PageSize:        c.QueryInt("page_size", 20),
	}

	if filter.Page < 1 {
		filter.Page = 1
	}
	if filter.PageSize < 1 || filter.PageSize > 100 {
		filter.PageSize = 20
	}

	where := "WHERE 1=1"
	args := []interface{}{}

	if filter.ResponsibleName != "" {
		where += " AND responsible_name = ?"
		args = append(args, filter.ResponsibleName)
	}
	if filter.Priority != "" {
		where += " AND priority = ?"
		args = append(args, filter.Priority)
	}
	if filter.Deadline != "" {
		where += " AND deadline <= ?"
		args = append(args, filter.Deadline)
	}
	if filter.Status != "" {
		where += " AND status = ?"
		args = append(args, filter.Status)
	}

	var total int
	countSQL := fmt.Sprintf("SELECT COUNT(*) FROM service_orders %s", where)
	err := database.DB.QueryRow(countSQL, args...).Scan(&total)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	offset := (filter.Page - 1) * filter.PageSize
	querySQL := fmt.Sprintf(`SELECT id, order_no, machine_name, machine_no, reserve_date, work_type, work_area,
		operator_name, responsible_name, priority, deadline, status, scene, fee_amount, fee_status,
		work_confirmed, work_confirm_at, evidence_path, anomaly_reason, audit_remark, created_at, updated_at
		FROM service_orders %s ORDER BY updated_at DESC LIMIT ? OFFSET ?`, where)

	queryArgs := append(args, filter.PageSize, offset)
	rows, err := database.DB.Query(querySQL, queryArgs...)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}
	defer rows.Close()

	orders := []models.ServiceOrder{}
	for rows.Next() {
		var o models.ServiceOrder
		var workConfirmed int
		var workConfirmAt sql.NullString
		err := rows.Scan(&o.ID, &o.OrderNo, &o.MachineName, &o.MachineNo, &o.ReserveDate, &o.WorkType, &o.WorkArea,
			&o.OperatorName, &o.ResponsibleName, &o.Priority, &o.Deadline, &o.Status, &o.Scene, &o.FeeAmount, &o.FeeStatus,
			&workConfirmed, &workConfirmAt, &o.EvidencePath, &o.AnomalyReason, &o.AuditRemark, &o.CreatedAt, &o.UpdatedAt)
		if err != nil {
			return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
		}
		o.WorkConfirmed = workConfirmed == 1
		if workConfirmAt.Valid {
			o.WorkConfirmAt = &workConfirmAt.String
		}
		orders = append(orders, o)
	}

	return c.JSON(fiber.Map{
		"data":      orders,
		"total":     total,
		"page":      filter.Page,
		"page_size": filter.PageSize,
	})
}

func GetOrder(c *fiber.Ctx) error {
	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"error": "invalid id"})
	}

	var o models.ServiceOrder
	var workConfirmed int
	var workConfirmAt sql.NullString
	err = database.DB.QueryRow(`SELECT id, order_no, machine_name, machine_no, reserve_date, work_type, work_area,
		operator_name, responsible_name, priority, deadline, status, scene, fee_amount, fee_status,
		work_confirmed, work_confirm_at, evidence_path, anomaly_reason, audit_remark, created_at, updated_at
		FROM service_orders WHERE id = ?`, id).Scan(&o.ID, &o.OrderNo, &o.MachineName, &o.MachineNo, &o.ReserveDate, &o.WorkType, &o.WorkArea,
		&o.OperatorName, &o.ResponsibleName, &o.Priority, &o.Deadline, &o.Status, &o.Scene, &o.FeeAmount, &o.FeeStatus,
		&workConfirmed, &workConfirmAt, &o.EvidencePath, &o.AnomalyReason, &o.AuditRemark, &o.CreatedAt, &o.UpdatedAt)
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(fiber.Map{"error": "order not found"})
	}

	o.WorkConfirmed = workConfirmed == 1
	if workConfirmAt.Valid {
		o.WorkConfirmAt = &workConfirmAt.String
	}

	logs, _ := getOrderLogs(id)

	return c.JSON(fiber.Map{
		"order": o,
		"logs":  logs,
	})
}

func CreateOrder(c *fiber.Ctx) error {
	var input models.ServiceOrderInput
	if err := c.BodyParser(&input); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"error": "invalid request body"})
	}

	if input.OrderNo == "" {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"error": "order_no is required"})
	}

	role := "田间管理员"
	if !hasPermission(role, "create") {
		return c.Status(http.StatusForbidden).JSON(fiber.Map{"error": "角色无创建权限"})
	}

	status := "pending_sign"
	scene := detectScene(input)

	result, err := database.DB.Exec(`INSERT INTO service_orders
		(order_no, machine_name, machine_no, reserve_date, work_type, work_area, operator_name, responsible_name, priority, deadline, status, scene, fee_amount, fee_status, evidence_path, anomaly_reason, audit_remark)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		input.OrderNo, input.MachineName, input.MachineNo, input.ReserveDate, input.WorkType, input.WorkArea,
		input.OperatorName, input.ResponsibleName, input.Priority, input.Deadline, status, scene, input.FeeAmount, input.FeeStatus,
		input.EvidencePath, input.AnomalyReason, input.AuditRemark)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	id, _ := result.LastInsertId()
	logOperation(id, input.OrderNo, role, role, "create", "", status, "创建服务单")

	return c.Status(http.StatusCreated).JSON(fiber.Map{"id": id, "order_no": input.OrderNo, "status": status})
}

func UpdateOrder(c *fiber.Ctx) error {
	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"error": "invalid id"})
	}

	var input models.ServiceOrderInput
	if err := c.BodyParser(&input); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"error": "invalid request body"})
	}

	role := "田间管理员"
	if !hasPermission(role, "update") {
		return c.Status(http.StatusForbidden).JSON(fiber.Map{"error": "角色无更新权限"})
	}

	scene := detectScene(input)

	_, err = database.DB.Exec(`UPDATE service_orders SET
		machine_name=?, machine_no=?, reserve_date=?, work_type=?, work_area=?,
		operator_name=?, responsible_name=?, priority=?, deadline=?, scene=?,
		fee_amount=?, fee_status=?, evidence_path=?, anomaly_reason=?, audit_remark=?,
		updated_at=CURRENT_TIMESTAMP
		WHERE id=?`,
		input.MachineName, input.MachineNo, input.ReserveDate, input.WorkType, input.WorkArea,
		input.OperatorName, input.ResponsibleName, input.Priority, input.Deadline, scene,
		input.FeeAmount, input.FeeStatus, input.EvidencePath, input.AnomalyReason, input.AuditRemark, id)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	logOperation(id, input.OrderNo, role, role, "update", "", "", "更新服务单信息")

	return c.JSON(fiber.Map{"message": "updated"})
}

func VerifyOrder(c *fiber.Ctx) error {
	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"error": "invalid id"})
	}

	var input models.VerifyUpdate
	if err := c.BodyParser(&input); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"error": "invalid request body"})
	}

	if !hasPermission(input.Operator, "verify") {
		return c.Status(http.StatusForbidden).JSON(fiber.Map{"error": fmt.Sprintf("角色[%s]无核验权限", input.Operator)})
	}

	var orderNo string
	var currentAnomaly string
	err = database.DB.QueryRow("SELECT order_no, anomaly_reason FROM service_orders WHERE id=?", id).Scan(&orderNo, &currentAnomaly)
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(fiber.Map{"error": "order not found"})
	}

	newAnomaly := currentAnomaly
	if input.AnomalyReason != "" {
		newAnomaly = input.AnomalyReason
	}

	_, err = database.DB.Exec(`UPDATE service_orders SET evidence_path=?, anomaly_reason=?, audit_remark=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
		input.EvidencePath, newAnomaly, input.AuditRemark, id)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	logOperation(id, orderNo, input.Operator, input.Operator, "verify", "", "", fmt.Sprintf("核验补齐: 证据=%s 异常=%s 备注=%s", input.EvidencePath, newAnomaly, input.AuditRemark))

	return c.JSON(fiber.Map{"message": "verified"})
}

func TransitionStatus(c *fiber.Ctx) error {
	var input models.StatusTransition
	if err := c.BodyParser(&input); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"error": "invalid request body"})
	}

	if !isValidStatus(input.ToStatus) {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"error": "invalid status, must be one of: pending_sign, anomaly_return, sign_completed"})
	}

	if !hasPermission(input.Operator, "transition") && !hasPermission(input.Operator, "transition_sign") {
		return c.Status(http.StatusForbidden).JSON(fiber.Map{"error": fmt.Sprintf("角色[%s]无状态流转权限", input.Operator)})
	}

	if input.ToStatus == "sign_completed" && !hasPermission(input.Operator, "transition_sign") && input.Operator != "合作社主任" {
		return c.Status(http.StatusForbidden).JSON(fiber.Map{"error": "仅合作社主任可执行签收完成"})
	}

	var currentStatus string
	var orderNo string
	err := database.DB.QueryRow("SELECT status, order_no FROM service_orders WHERE id=?", input.OrderID).Scan(&currentStatus, &orderNo)
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(fiber.Map{"error": "order not found"})
	}

	if !isValidTransition(currentStatus, input.ToStatus) {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{
			"error": fmt.Sprintf("invalid transition from %s to %s", currentStatus, input.ToStatus),
		})
	}

	_, err = database.DB.Exec(`UPDATE service_orders SET status=?, anomaly_reason=?, audit_remark=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
		input.ToStatus, input.AnomalyReason, input.AuditRemark, input.OrderID)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	logOperation(input.OrderID, orderNo, input.Operator, input.Operator, "transition", currentStatus, input.ToStatus, input.AuditRemark)

	return c.JSON(fiber.Map{"message": "status updated", "from": currentStatus, "to": input.ToStatus})
}

func ConfirmWork(c *fiber.Ctx) error {
	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"error": "invalid id"})
	}

	type ConfirmInput struct {
		Operator string `json:"operator"`
	}
	var input ConfirmInput
	if err := c.BodyParser(&input); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"error": "invalid request body"})
	}

	if !hasPermission(input.Operator, "confirm_work") {
		return c.Status(http.StatusForbidden).JSON(fiber.Map{"error": fmt.Sprintf("角色[%s]无作业确认权限，仅农技员可办理", input.Operator)})
	}

	now := time.Now().Format("2006-01-02 15:04:05")
	var orderNo string
	err = database.DB.QueryRow("SELECT order_no FROM service_orders WHERE id=?", id).Scan(&orderNo)
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(fiber.Map{"error": "order not found"})
	}

	_, err = database.DB.Exec(`UPDATE service_orders SET work_confirmed=1, work_confirm_at=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`, now, id)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	logOperation(id, orderNo, input.Operator, input.Operator, "confirm_work", "", "", "确认作业完成")

	return c.JSON(fiber.Map{"message": "work confirmed", "confirmed_at": now})
}

func SettleFee(c *fiber.Ctx) error {
	id, err := strconv.ParseInt(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"error": "invalid id"})
	}

	var input models.FeeSettle
	if err := c.BodyParser(&input); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"error": "invalid request body"})
	}

	if !hasPermission(input.Operator, "fee_settle") {
		return c.Status(http.StatusForbidden).JSON(fiber.Map{"error": fmt.Sprintf("角色[%s]无费用结算权限，仅合作社主任可办理", input.Operator)})
	}

	if input.FeeStatus != "settled" && input.FeeStatus != "unsettled" {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"error": "fee_status must be settled or unsettled"})
	}

	var orderNo string
	err = database.DB.QueryRow("SELECT order_no FROM service_orders WHERE id=?", id).Scan(&orderNo)
	if err != nil {
		return c.Status(http.StatusNotFound).JSON(fiber.Map{"error": "order not found"})
	}

	_, err = database.DB.Exec(`UPDATE service_orders SET fee_amount=?, fee_status=?, audit_remark=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
		input.FeeAmount, input.FeeStatus, input.AuditRemark, id)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	logOperation(id, orderNo, input.Operator, input.Operator, "fee_settle", "", "", fmt.Sprintf("费用结算: %.2f元 状态=%s 备注=%s", input.FeeAmount, input.FeeStatus, input.AuditRemark))

	return c.JSON(fiber.Map{"message": "fee settled", "fee_amount": input.FeeAmount, "fee_status": input.FeeStatus})
}

func BatchImport(c *fiber.Ctx) error {
	var input models.ImportRequest
	if err := c.BodyParser(&input); err != nil {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"error": "invalid request body"})
	}

	if len(input.Orders) == 0 {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"error": "no orders to import"})
	}

	if input.Mode != "add" && input.Mode != "overwrite" && input.Mode != "conflict" {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"error": "mode must be add, overwrite, or conflict"})
	}

	batchNo := fmt.Sprintf("BATCH-%d", time.Now().UnixMilli())
	results := []fiber.Map{}
	successCount := 0
	failCount := 0

	for _, orderInput := range input.Orders {
		payloadBytes, _ := json.Marshal(orderInput)
		payload := string(payloadBytes)

		if orderInput.OrderNo == "" {
			failCount++
			createImportRecord(batchNo, "", input.Mode, "failed", "order_no is empty", payload, "none", "")
			results = append(results, fiber.Map{"order_no": "", "result": "failed", "detail": "order_no is empty"})
			continue
		}

		var existingID int64
		err := database.DB.QueryRow("SELECT id FROM service_orders WHERE order_no=?", orderInput.OrderNo).Scan(&existingID)

		if err == sql.ErrNoRows {
			status := "pending_sign"
			scene := detectScene(orderInput)
			res, err := database.DB.Exec(`INSERT INTO service_orders
				(order_no, machine_name, machine_no, reserve_date, work_type, work_area, operator_name, responsible_name, priority, deadline, status, scene, fee_amount, fee_status, evidence_path, anomaly_reason, audit_remark)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				orderInput.OrderNo, orderInput.MachineName, orderInput.MachineNo, orderInput.ReserveDate, orderInput.WorkType, orderInput.WorkArea,
				orderInput.OperatorName, orderInput.ResponsibleName, orderInput.Priority, orderInput.Deadline, status, scene, orderInput.FeeAmount, orderInput.FeeStatus,
				orderInput.EvidencePath, orderInput.AnomalyReason, orderInput.AuditRemark)
			if err != nil {
				failCount++
				createImportRecord(batchNo, orderInput.OrderNo, input.Mode, "failed", err.Error(), payload, "pending", "导入失败待重试")
				results = append(results, fiber.Map{"order_no": orderInput.OrderNo, "result": "failed", "detail": err.Error()})
				continue
			}
			id, _ := res.LastInsertId()
			logOperation(id, orderInput.OrderNo, "system", "system", "import_create", "", status, "批量导入新增")
			successCount++
			createImportRecord(batchNo, orderInput.OrderNo, input.Mode, "created", "新增成功", payload, "none", "")
			results = append(results, fiber.Map{"order_no": orderInput.OrderNo, "result": "created", "detail": ""})
		} else if err == nil {
			if input.Mode == "add" {
				failCount++
				createImportRecord(batchNo, orderInput.OrderNo, input.Mode, "conflict", "单号已存在且模式为新增", payload, "pending_manual", "冲突待人工处理")
				results = append(results, fiber.Map{"order_no": orderInput.OrderNo, "result": "conflict", "detail": "单号已存在且模式为新增"})
				continue
			}

			if input.Mode == "overwrite" || input.Mode == "conflict" {
				scene := detectScene(orderInput)
				_, err := database.DB.Exec(`UPDATE service_orders SET
					machine_name=?, machine_no=?, reserve_date=?, work_type=?, work_area=?,
					operator_name=?, responsible_name=?, priority=?, deadline=?, scene=?,
					fee_amount=?, fee_status=?, evidence_path=?, anomaly_reason=?, audit_remark=?,
					updated_at=CURRENT_TIMESTAMP
					WHERE id=?`,
					orderInput.MachineName, orderInput.MachineNo, orderInput.ReserveDate, orderInput.WorkType, orderInput.WorkArea,
					orderInput.OperatorName, orderInput.ResponsibleName, orderInput.Priority, orderInput.Deadline, scene,
					orderInput.FeeAmount, orderInput.FeeStatus, orderInput.EvidencePath, orderInput.AnomalyReason, orderInput.AuditRemark, existingID)
				if err != nil {
					failCount++
					createImportRecord(batchNo, orderInput.OrderNo, input.Mode, "failed", err.Error(), payload, "retrying", "覆盖写入失败重试中")
					results = append(results, fiber.Map{"order_no": orderInput.OrderNo, "result": "failed", "detail": err.Error()})
					continue
				}
				action := "覆盖更新"
				if input.Mode == "conflict" {
					action = "冲突覆盖"
				}
				logOperation(existingID, orderInput.OrderNo, "system", "system", "import_overwrite", "", "", action)
				successCount++
				createImportRecord(batchNo, orderInput.OrderNo, input.Mode, "overwritten", action, payload, "none", "")
				results = append(results, fiber.Map{"order_no": orderInput.OrderNo, "result": "overwritten", "detail": action})
			}
		} else {
			failCount++
			createImportRecord(batchNo, orderInput.OrderNo, input.Mode, "failed", err.Error(), payload, "pending", "查询异常待重试")
			results = append(results, fiber.Map{"order_no": orderInput.OrderNo, "result": "failed", "detail": err.Error()})
		}
	}

	return c.JSON(fiber.Map{
		"batch_no":      batchNo,
		"total":         len(input.Orders),
		"success_count": successCount,
		"fail_count":    failCount,
		"results":       results,
	})
}

func RetryImport(c *fiber.Ctx) error {
	batchNo := c.Params("batchNo")
	if batchNo == "" {
		return c.Status(http.StatusBadRequest).JSON(fiber.Map{"error": "batch_no is required"})
	}

	rows, err := database.DB.Query(`SELECT id, order_no, action, raw_payload FROM import_records WHERE batch_no=? AND retry_status IN ('pending', 'failed') AND result='failed'`, batchNo)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}
	defer rows.Close()

	type RetryItem struct {
		RecordID   int64  `json:"record_id"`
		OrderNo    string `json:"order_no"`
		Action     string `json:"action"`
		RawPayload string `json:"raw_payload"`
	}

	var items []RetryItem
	for rows.Next() {
		var f RetryItem
		if err := rows.Scan(&f.RecordID, &f.OrderNo, &f.Action, &f.RawPayload); err != nil {
			continue
		}
		items = append(items, f)
	}

	if len(items) == 0 {
		return c.JSON(fiber.Map{"message": "no retryable records found (conflict records require manual resolution)", "retried": 0, "results": []fiber.Map{}})
	}

	retryResults := []fiber.Map{}
	successCount := 0
	failCount := 0

	for _, item := range items {
		var orderInput models.ServiceOrderInput
		if err := json.Unmarshal([]byte(item.RawPayload), &orderInput); err != nil {
			failCount++
			database.DB.Exec(`UPDATE import_records SET retry_count=retry_count+1, last_retry_at=CURRENT_TIMESTAMP, retry_status='failed', audit_remark='重试失败: payload解析错误' WHERE id=?`, item.RecordID)
			retryResults = append(retryResults, fiber.Map{"order_no": item.OrderNo, "result": "failed", "detail": "payload解析错误"})
			continue
		}

		if orderInput.OrderNo == "" {
			failCount++
			database.DB.Exec(`UPDATE import_records SET retry_count=retry_count+1, last_retry_at=CURRENT_TIMESTAMP, retry_status='failed', audit_remark='重试失败: order_no为空' WHERE id=?`, item.RecordID)
			retryResults = append(retryResults, fiber.Map{"order_no": item.OrderNo, "result": "failed", "detail": "order_no为空"})
			continue
		}

		var existingID int64
		err := database.DB.QueryRow("SELECT id FROM service_orders WHERE order_no=?", orderInput.OrderNo).Scan(&existingID)

		if err == sql.ErrNoRows {
			status := "pending_sign"
			scene := detectScene(orderInput)
			res, err := database.DB.Exec(`INSERT INTO service_orders
				(order_no, machine_name, machine_no, reserve_date, work_type, work_area, operator_name, responsible_name, priority, deadline, status, scene, fee_amount, fee_status, evidence_path, anomaly_reason, audit_remark)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				orderInput.OrderNo, orderInput.MachineName, orderInput.MachineNo, orderInput.ReserveDate, orderInput.WorkType, orderInput.WorkArea,
				orderInput.OperatorName, orderInput.ResponsibleName, orderInput.Priority, orderInput.Deadline, status, scene, orderInput.FeeAmount, orderInput.FeeStatus,
				orderInput.EvidencePath, orderInput.AnomalyReason, orderInput.AuditRemark)
			if err != nil {
				failCount++
				database.DB.Exec(`UPDATE import_records SET retry_count=retry_count+1, last_retry_at=CURRENT_TIMESTAMP, retry_status='failed', result='failed', detail=?, audit_remark='重试失败: 写入异常' WHERE id=?`, err.Error(), item.RecordID)
				retryResults = append(retryResults, fiber.Map{"order_no": orderInput.OrderNo, "result": "failed", "detail": err.Error()})
				continue
			}
			id, _ := res.LastInsertId()
			logOperation(id, orderInput.OrderNo, "system", "system", "import_retry_create", "", status, "重试导入新增成功")
			successCount++
			database.DB.Exec(`UPDATE import_records SET retry_count=retry_count+1, last_retry_at=CURRENT_TIMESTAMP, retry_status='none', result='created', detail='重试导入新增成功', audit_remark='重试成功' WHERE id=?`, item.RecordID)
			retryResults = append(retryResults, fiber.Map{"order_no": orderInput.OrderNo, "result": "created", "detail": "重试导入新增成功"})
		} else if err == nil {
			if item.Action == "add" {
				failCount++
				database.DB.Exec(`UPDATE import_records SET retry_count=retry_count+1, last_retry_at=CURRENT_TIMESTAMP, retry_status='pending_manual', result='conflict', audit_remark='重试仍冲突: 单号已存在,需人工处理' WHERE id=?`, item.RecordID)
				logOperation(existingID, orderInput.OrderNo, "system", "system", "import_retry_conflict", "", "", "重试仍冲突,需人工处理")
				retryResults = append(retryResults, fiber.Map{"order_no": orderInput.OrderNo, "result": "conflict", "detail": "重试仍冲突: 单号已存在,需人工处理"})
				continue
			}

			scene := detectScene(orderInput)
			_, err := database.DB.Exec(`UPDATE service_orders SET
				machine_name=?, machine_no=?, reserve_date=?, work_type=?, work_area=?,
				operator_name=?, responsible_name=?, priority=?, deadline=?, scene=?,
				fee_amount=?, fee_status=?, evidence_path=?, anomaly_reason=?, audit_remark=?,
				updated_at=CURRENT_TIMESTAMP
				WHERE id=?`,
				orderInput.MachineName, orderInput.MachineNo, orderInput.ReserveDate, orderInput.WorkType, orderInput.WorkArea,
				orderInput.OperatorName, orderInput.ResponsibleName, orderInput.Priority, orderInput.Deadline, scene,
				orderInput.FeeAmount, orderInput.FeeStatus, orderInput.EvidencePath, orderInput.AnomalyReason, orderInput.AuditRemark, existingID)
			if err != nil {
				failCount++
				database.DB.Exec(`UPDATE import_records SET retry_count=retry_count+1, last_retry_at=CURRENT_TIMESTAMP, retry_status='failed', result='failed', detail=?, audit_remark='重试覆盖写入失败' WHERE id=?`, err.Error(), item.RecordID)
				retryResults = append(retryResults, fiber.Map{"order_no": orderInput.OrderNo, "result": "failed", "detail": err.Error()})
				continue
			}
			logOperation(existingID, orderInput.OrderNo, "system", "system", "import_retry_overwrite", "", "", "重试导入覆盖成功")
			successCount++
			database.DB.Exec(`UPDATE import_records SET retry_count=retry_count+1, last_retry_at=CURRENT_TIMESTAMP, retry_status='none', result='overwritten', detail='重试导入覆盖成功', audit_remark='重试成功' WHERE id=?`, item.RecordID)
			retryResults = append(retryResults, fiber.Map{"order_no": orderInput.OrderNo, "result": "overwritten", "detail": "重试导入覆盖成功"})
		} else {
			failCount++
			database.DB.Exec(`UPDATE import_records SET retry_count=retry_count+1, last_retry_at=CURRENT_TIMESTAMP, retry_status='failed', result='failed', detail=?, audit_remark='重试查询异常' WHERE id=?`, err.Error(), item.RecordID)
			retryResults = append(retryResults, fiber.Map{"order_no": orderInput.OrderNo, "result": "failed", "detail": err.Error()})
		}
	}

	return c.JSON(fiber.Map{
		"message":        fmt.Sprintf("retry completed: %d success, %d failed", successCount, failCount),
		"retried":        len(items),
		"success_count":  successCount,
		"fail_count":     failCount,
		"results":        retryResults,
	})
}

func GetImportRecords(c *fiber.Ctx) error {
	batchNo := c.Query("batch_no", "")

	where := "WHERE 1=1"
	args := []interface{}{}
	if batchNo != "" {
		where += " AND batch_no = ?"
		args = append(args, batchNo)
	}

	rows, err := database.DB.Query(fmt.Sprintf(`SELECT id, batch_no, order_no, action, result, detail, raw_payload, retry_status, retry_count, last_retry_at, audit_remark, created_at FROM import_records %s ORDER BY created_at DESC LIMIT 200`, where), args...)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}
	defer rows.Close()

	records := []models.ImportRecord{}
	for rows.Next() {
		var r models.ImportRecord
		var lastRetryAt sql.NullString
		err := rows.Scan(&r.ID, &r.BatchNo, &r.OrderNo, &r.Action, &r.Result, &r.Detail, &r.RawPayload, &r.RetryStatus, &r.RetryCount, &lastRetryAt, &r.AuditRemark, &r.CreatedAt)
		if err != nil {
			continue
		}
		if lastRetryAt.Valid {
			r.LastRetryAt = &lastRetryAt.String
		}
		records = append(records, r)
	}

	return c.JSON(fiber.Map{"data": records})
}

func GetStats(c *fiber.Ctx) error {
	var stat models.StatSummary

	err := database.DB.QueryRow("SELECT COUNT(*) FROM service_orders").Scan(&stat.Total)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	database.DB.QueryRow("SELECT COUNT(*) FROM service_orders WHERE status='pending_sign'").Scan(&stat.PendingSign)
	database.DB.QueryRow("SELECT COUNT(*) FROM service_orders WHERE status='anomaly_return'").Scan(&stat.AnomalyReturn)
	database.DB.QueryRow("SELECT COUNT(*) FROM service_orders WHERE status='sign_completed'").Scan(&stat.SignCompleted)

	today := time.Now().Format("2006-01-02")
	database.DB.QueryRow("SELECT COUNT(*) FROM service_orders WHERE deadline < ? AND status != 'sign_completed'", today).Scan(&stat.Overdue)

	return c.JSON(stat)
}

func GetOperationLogs(c *fiber.Ctx) error {
	orderID := c.QueryInt("order_id", 0)
	limit := c.QueryInt("limit", 50)

	where := "WHERE 1=1"
	args := []interface{}{}
	if orderID > 0 {
		where += " AND order_id = ?"
		args = append(args, orderID)
	}

	rows, err := database.DB.Query(fmt.Sprintf(`SELECT id, order_id, order_no, operator, role, action, from_status, to_status, remark, created_at FROM operation_logs %s ORDER BY created_at DESC LIMIT ?`, where), append(args, limit)...)
	if err != nil {
		return c.Status(http.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}
	defer rows.Close()

	logs := []models.OperationLog{}
	for rows.Next() {
		var l models.OperationLog
		err := rows.Scan(&l.ID, &l.OrderID, &l.OrderNo, &l.Operator, &l.Role, &l.Action, &l.FromStatus, &l.ToStatus, &l.Remark, &l.CreatedAt)
		if err != nil {
			continue
		}
		logs = append(logs, l)
	}

	return c.JSON(fiber.Map{"data": logs})
}

func getOrderLogs(orderID int64) ([]models.OperationLog, error) {
	rows, err := database.DB.Query(`SELECT id, order_id, order_no, operator, role, action, from_status, to_status, remark, created_at FROM operation_logs WHERE order_id=? ORDER BY created_at DESC`, orderID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	logs := []models.OperationLog{}
	for rows.Next() {
		var l models.OperationLog
		err := rows.Scan(&l.ID, &l.OrderID, &l.OrderNo, &l.Operator, &l.Role, &l.Action, &l.FromStatus, &l.ToStatus, &l.Remark, &l.CreatedAt)
		if err != nil {
			continue
		}
		logs = append(logs, l)
	}
	return logs, nil
}

func logOperation(orderID int64, orderNo, operator, role, action, fromStatus, toStatus, remark string) {
	database.DB.Exec(`INSERT INTO operation_logs (order_id, order_no, operator, role, action, from_status, to_status, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		orderID, orderNo, operator, role, action, fromStatus, toStatus, remark)
}

func createImportRecord(batchNo, orderNo, action, result, detail, rawPayload, retryStatus, auditRemark string) {
	database.DB.Exec(`INSERT INTO import_records (batch_no, order_no, action, result, detail, raw_payload, retry_status, audit_remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		batchNo, orderNo, action, result, detail, rawPayload, retryStatus, auditRemark)
}

func isValidStatus(status string) bool {
	return status == "pending_sign" || status == "anomaly_return" || status == "sign_completed"
}

func isValidTransition(from, to string) bool {
	transitions := map[string][]string{
		"pending_sign":   {"anomaly_return", "sign_completed"},
		"anomaly_return": {"pending_sign", "sign_completed"},
		"sign_completed": {"anomaly_return"},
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

func detectScene(input models.ServiceOrderInput) string {
	if input.AnomalyReason != "" && input.EvidencePath == "" {
		return "missing_evidence"
	}

	if input.ReserveDate == "" && input.Deadline == "" {
		return "status_conflict"
	}

	if input.Deadline != "" {
		deadline, err := time.Parse("2006-01-02", input.Deadline)
		if err == nil {
			if deadline.Before(time.Now()) {
				return "overdue"
			}
		}
	}

	if input.AnomalyReason != "" {
		return "returned_correction"
	}

	return "normal"
}
