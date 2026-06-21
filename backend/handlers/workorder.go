package handlers

import (
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"fmt"
	"time"

	"property-service/db"
	"property-service/middleware"

	"github.com/gofiber/fiber/v2"
)

func genID(prefix string) string {
	b := make([]byte, 6)
	rand.Read(b)
	return prefix + hex.EncodeToString(b)
}

func Login(c *fiber.Ctx) error {
	var body struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "参数错误"})
	}
	user, err := db.GetUserByUsername(body.Username)
	if err != nil {
		return c.Status(401).JSON(fiber.Map{"error": "用户名或密码错误"})
	}
	if user["password"] != body.Password {
		return c.Status(401).JSON(fiber.Map{"error": "用户名或密码错误"})
	}
	delete(user, "password")
	return c.JSON(user)
}

func ListUsers(c *fiber.Ctx) error {
	rows, err := db.DB.Query("SELECT id, username, name, role FROM users")
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer rows.Close()
	users := []map[string]interface{}{}
	for rows.Next() {
		var id, uname, name, role string
		rows.Scan(&id, &uname, &name, &role)
		users = append(users, map[string]interface{}{
			"id": id, "username": uname, "name": name, "role": role,
		})
	}
	return c.JSON(users)
}

func writeAudit(woID, action, prevStatus, newStatus, opID, opName, opRole, remark, failReason string) error {
	_, err := db.DB.Exec(`INSERT INTO audit_logs(id, work_order_id, action, previous_status, new_status,
		operator_id, operator_name, operator_role, remark, failure_reason, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
		genID("al"), woID, action, prevStatus, newStatus, opID, opName, opRole, remark, failReason, time.Now())
	return err
}

func writeRecord(woID, source, stage, content, submittedBy, submittedByID, fieldName, oldVal, newVal string) error {
	_, err := db.DB.Exec(`INSERT INTO processing_records(id, work_order_id, source, stage, content, submitted_by, submitted_by_id,
		submitted_at, field_name, old_value, new_value) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
		genID("pr"), woID, source, stage, content, submittedBy, submittedByID, time.Now(), fieldName, oldVal, newVal)
	return err
}

func GetStats(c *fiber.Ctx) error {
	uid, _, role := middleware.CurrentUser(c)
	var pending, abnormal, rechecked, total int

	baseQuery := "SELECT COUNT(*) FROM work_orders WHERE 1=1"
	params := []interface{}{}

	switch role {
	case "报修登记员":
		baseQuery += " AND created_by = ?"
		params = append(params, uid)
	case "报修审核主管":
		baseQuery += " AND status IN ('业主报修','待确认')"
	case "物业服务中心复核负责人":
		baseQuery += " AND status IN ('完工回访','已复查')"
	case "客服管家":
		baseQuery += " AND stage IN ('业主报修','维修派单')"
	case "维修主管":
		baseQuery += " AND assigned_to = ?"
		params = append(params, uid)
	case "项目经理":
		baseQuery += " AND status IN ('完工回访','已复查')"
	}

	db.DB.QueryRow(baseQuery, params...).Scan(&total)

	db.DB.QueryRow(baseQuery+" AND display_status = '待确认'", params...).Scan(&pending)
	db.DB.QueryRow(baseQuery+" AND display_status = '异常'", params...).Scan(&abnormal)
	db.DB.QueryRow(baseQuery+" AND display_status = '已复查'", params...).Scan(&rechecked)

	return c.JSON(fiber.Map{
		"total":     total,
		"pending":   pending,
		"abnormal":  abnormal,
		"rechecked": rechecked,
	})
}

func ListWorkOrders(c *fiber.Ctx) error {
	uid, _, role := middleware.CurrentUser(c)
	statusFilter := c.Query("status", "")
	displayFilter := c.Query("display_status", "")

	query := `SELECT id, order_no, title, description, owner_name, owner_phone, address, repair_type,
		status, display_status, created_by, created_by_name, created_at, updated_at, version, stage,
		assigned_to, assigned_to_name, exception_reason FROM work_orders WHERE 1=1`
	params := []interface{}{}

	switch role {
	case "报修登记员":
		query += " AND created_by = ?"
		params = append(params, uid)
	case "报修审核主管":
		query += " AND status IN ('业主报修','待确认')"
	case "物业服务中心复核负责人":
		query += " AND status IN ('完工回访','已复查')"
	case "客服管家":
		query += " AND stage IN ('业主报修','维修派单')"
	case "维修主管":
		query += " AND assigned_to = ?"
		params = append(params, uid)
	case "项目经理":
		query += " AND status IN ('完工回访','已复查')"
	}

	if statusFilter != "" {
		query += " AND status = ?"
		params = append(params, statusFilter)
	}
	if displayFilter != "" {
		query += " AND display_status = ?"
		params = append(params, displayFilter)
	}
	query += " ORDER BY created_at DESC"

	rows, err := db.DB.Query(query, params...)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer rows.Close()

	orders := []map[string]interface{}{}
	for rows.Next() {
		var id, orderNo, title, description, ownerName, ownerPhone, address, repairType,
			status, displayStatus, createdBy, createdByName, stage, assignedTo, assignedToName sql.NullString
		var exceptionReason sql.NullString
		var createdAt, updatedAt time.Time
		var version int
		rows.Scan(&id, &orderNo, &title, &description, &ownerName, &ownerPhone, &address, &repairType,
			&status, &displayStatus, &createdBy, &createdByName, &createdAt, &updatedAt, &version, &stage,
			&assignedTo, &assignedToName, &exceptionReason)
		orders = append(orders, map[string]interface{}{
			"id":                id.String,
			"order_no":          orderNo.String,
			"title":             title.String,
			"description":       description.String,
			"owner_name":        ownerName.String,
			"owner_phone":       ownerPhone.String,
			"address":           address.String,
			"repair_type":       repairType.String,
			"status":            status.String,
			"display_status":    displayStatus.String,
			"created_by":        createdBy.String,
			"created_by_name":   createdByName.String,
			"created_at":        createdAt,
			"updated_at":        updatedAt,
			"version":           version,
			"stage":             stage.String,
			"assigned_to":       assignedTo.String,
			"assigned_to_name":  assignedToName.String,
			"exception_reason":  exceptionReason.String,
		})
	}
	return c.JSON(orders)
}

func GetWorkOrder(c *fiber.Ctx) error {
	id := c.Params("id")
	row := db.DB.QueryRow(`SELECT id, order_no, title, description, owner_name, owner_phone, address, repair_type,
		status, display_status, created_by, created_by_name, created_at, updated_at, version, stage,
		assigned_to, assigned_to_name, exception_reason FROM work_orders WHERE id = ?`, id)

	var woID, orderNo, title, description, ownerName, ownerPhone, address, repairType,
		status, displayStatus, createdBy, createdByName, stage, assignedTo, assignedToName sql.NullString
	var exceptionReason sql.NullString
	var createdAt, updatedAt time.Time
	var version int
	err := row.Scan(&woID, &orderNo, &title, &description, &ownerName, &ownerPhone, &address, &repairType,
		&status, &displayStatus, &createdBy, &createdByName, &createdAt, &updatedAt, &version, &stage,
		&assignedTo, &assignedToName, &exceptionReason)
	if err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "工单不存在"})
	}

	wo := map[string]interface{}{
		"id":                woID.String,
		"order_no":          orderNo.String,
		"title":             title.String,
		"description":       description.String,
		"owner_name":        ownerName.String,
		"owner_phone":       ownerPhone.String,
		"address":           address.String,
		"repair_type":       repairType.String,
		"status":            status.String,
		"display_status":    displayStatus.String,
		"created_by":        createdBy.String,
		"created_by_name":   createdByName.String,
		"created_at":        createdAt,
		"updated_at":        updatedAt,
		"version":           version,
		"stage":             stage.String,
		"assigned_to":       assignedTo.String,
		"assigned_to_name":  assignedToName.String,
		"exception_reason":  exceptionReason.String,
	}

	attRows, _ := db.DB.Query(`SELECT id, work_order_id, file_name, file_url, file_type, source, uploaded_by, uploaded_at
		FROM attachments WHERE work_order_id = ? ORDER BY uploaded_at DESC`, id)
	attachments := []map[string]interface{}{}
	for attRows.Next() {
		var aID, wID, fName, fURL, fType, src, upBy sql.NullString
		var upAt time.Time
		attRows.Scan(&aID, &wID, &fName, &fURL, &fType, &src, &upBy, &upAt)
		attachments = append(attachments, map[string]interface{}{
			"id": aID.String, "work_order_id": wID.String, "file_name": fName.String,
			"file_url": fURL.String, "file_type": fType.String, "source": src.String,
			"uploaded_by": upBy.String, "uploaded_at": upAt,
		})
	}
	attRows.Close()
	wo["attachments"] = attachments

	return c.JSON(wo)
}

func CreateWorkOrder(c *fiber.Ctx) error {
	uid, uname, _ := middleware.CurrentUser(c)
	var body struct {
		Title       string `json:"title"`
		Description string `json:"description"`
		OwnerName   string `json:"owner_name"`
		OwnerPhone  string `json:"owner_phone"`
		Address     string `json:"address"`
		RepairType  string `json:"repair_type"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "参数错误"})
	}

	id := genID("wo")
	now := time.Now()
	orderNo := fmt.Sprintf("WO%s%06d", now.Format("20060102"), time.Now().Unix()%1000000)

	tx, _ := db.DB.Begin()
	_, err := tx.Exec(`INSERT INTO work_orders(id, order_no, title, description, owner_name, owner_phone, address, repair_type,
		status, display_status, created_by, created_by_name, created_at, updated_at, version, stage)
		VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
		id, orderNo, body.Title, body.Description, body.OwnerName, body.OwnerPhone, body.Address, body.RepairType,
		"待确认", "待确认", uid, uname, now, now, 1, "业主报修")
	if err != nil {
		tx.Rollback()
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	writeAudit(id, "创建工单", "", "待确认", uid, uname, c.Get("X-User-Role"), "业主报修录入", "")
	writeRecord(id, "原始记录", "业主报修", body.Description, uname, uid, "", "", "")

	tx.Commit()
	return c.JSON(fiber.Map{"id": id, "order_no": orderNo, "status": "待确认"})
}

func EditWorkOrder(c *fiber.Ctx) error {
	uid, uname, role := middleware.CurrentUser(c)
	var body struct {
		WorkOrderID  string `json:"work_order_id"`
		Version      int    `json:"version"`
		Title        string `json:"title"`
		Description  string `json:"description"`
		OwnerName    string `json:"owner_name"`
		OwnerPhone   string `json:"owner_phone"`
		Address      string `json:"address"`
		RepairType   string `json:"repair_type"`
		Remark       string `json:"remark"`
		Supplement   string `json:"supplement"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "参数错误"})
	}

	var curVersion int
	var curStage string
	err := db.DB.QueryRow("SELECT version, stage FROM work_orders WHERE id = ?", body.WorkOrderID).Scan(&curVersion, &curStage)
	if err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "工单不存在"})
	}

	if curVersion != body.Version {
		writeAudit(body.WorkOrderID, "版本冲突", "", "", uid, uname, role, body.Remark,
			"版本冲突：数据已被其他操作更新，请刷新后重试")
		return c.Status(400).JSON(fiber.Map{"error": "版本冲突：数据已被其他操作更新，请刷新后重试"})
	}

	if role != "报修登记员" && role != "客服管家" {
		writeAudit(body.WorkOrderID, "越权操作", "", "", uid, uname, role, body.Remark,
			"越权："+role+"无权编辑工单基础信息")
		return c.Status(400).JSON(fiber.Map{"error": "越权：当前角色无权编辑工单基础信息"})
	}

	tx, _ := db.DB.Begin()
	now := time.Now()

	var changes []string
	if body.Title != "" {
		tx.Exec("UPDATE work_orders SET title = ?, updated_at = ? WHERE id = ?", body.Title, now, body.WorkOrderID)
		changes = append(changes, "title")
	}
	if body.Description != "" {
		tx.Exec("UPDATE work_orders SET description = ?, updated_at = ? WHERE id = ?", body.Description, now, body.WorkOrderID)
		changes = append(changes, "description")
	}
	if body.OwnerName != "" {
		tx.Exec("UPDATE work_orders SET owner_name = ?, updated_at = ? WHERE id = ?", body.OwnerName, now, body.WorkOrderID)
		changes = append(changes, "owner_name")
	}
	if body.OwnerPhone != "" {
		tx.Exec("UPDATE work_orders SET owner_phone = ?, updated_at = ? WHERE id = ?", body.OwnerPhone, now, body.WorkOrderID)
		changes = append(changes, "owner_phone")
	}
	if body.Address != "" {
		tx.Exec("UPDATE work_orders SET address = ?, updated_at = ? WHERE id = ?", body.Address, now, body.WorkOrderID)
		changes = append(changes, "address")
	}
	if body.RepairType != "" {
		tx.Exec("UPDATE work_orders SET repair_type = ?, updated_at = ? WHERE id = ?", body.RepairType, now, body.WorkOrderID)
		changes = append(changes, "repair_type")
	}

	tx.Exec("UPDATE work_orders SET version = version + 1, updated_at = ? WHERE id = ?", now, body.WorkOrderID)

	actionName := "补正编辑"
	source := "补录记录"
	if body.Supplement != "" {
		actionName = "补录补充"
		writeRecord(body.WorkOrderID, source, curStage, body.Supplement, uname, uid, "", "", "")
	}
	if len(changes) > 0 {
		writeRecord(body.WorkOrderID, source, curStage, body.Remark, uname, uid, "", "", "")
	}

	writeAudit(body.WorkOrderID, actionName, "", "", uid, uname, role, body.Remark, "")
	tx.Commit()

	var newVersion int
	db.DB.QueryRow("SELECT version FROM work_orders WHERE id = ?", body.WorkOrderID).Scan(&newVersion)
	return c.JSON(fiber.Map{"id": body.WorkOrderID, "version": newVersion, "updated": true})
}

func TransitionWorkOrder(c *fiber.Ctx) error {
	uid, uname, role := middleware.CurrentUser(c)
	var body struct {
		WorkOrderID     string `json:"work_order_id"`
		Version         int    `json:"version"`
		NewStatus       string `json:"new_status"`
		AssignedTo      string `json:"assigned_to"`
		AssignedToName  string `json:"assigned_to_name"`
		Remark          string `json:"remark"`
		ExceptionReason string `json:"exception_reason"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "参数错误"})
	}

	var curVersion int
	var curStatus string
	var curStage string
	err := db.DB.QueryRow("SELECT version, status, stage FROM work_orders WHERE id = ?", body.WorkOrderID).Scan(&curVersion, &curStatus, &curStage)
	if err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "工单不存在"})
	}

	if curVersion != body.Version {
		writeAudit(body.WorkOrderID, "版本冲突", curStatus, body.NewStatus, uid, uname, role, body.Remark,
			"版本冲突：数据已被其他操作更新，请刷新后重试")
		return c.Status(400).JSON(fiber.Map{"error": "版本冲突：数据已被其他操作更新，请刷新后重试"})
	}

	allowed := false
	var stage string
	var displayStatus string

	switch role {
	case "报修审核主管":
		if (curStatus == "业主报修" || curStatus == "待确认") && body.NewStatus == "维修派单" {
			allowed = true
			stage = "维修派单"
			displayStatus = "待确认"
		}
	case "维修主管":
		if curStatus == "维修派单" && body.NewStatus == "完工回访" {
			allowed = true
			stage = "完工回访"
			displayStatus = "待确认"
		}
		if (curStatus == "维修派单" || curStatus == "完工回访") && body.NewStatus == "异常" {
			allowed = true
			stage = curStage
			displayStatus = "异常"
		}
	case "项目经理":
		if curStatus == "完工回访" && body.NewStatus == "已复查" {
			allowed = true
			stage = "完工回访"
			displayStatus = "已复查"
		}
	case "物业服务中心复核负责人":
		if (curStatus == "已复查" || curStatus == "完工回访") && body.NewStatus == "已归档" {
			allowed = true
			stage = "已归档"
			displayStatus = "已复查"
		}
	}

	if !allowed {
		writeAudit(body.WorkOrderID, "越权操作", curStatus, body.NewStatus, uid, uname, role, body.Remark,
			fmt.Sprintf("越权：%s无权将状态从%s变更为%s", role, curStatus, body.NewStatus))
		return c.Status(400).JSON(fiber.Map{"error": fmt.Sprintf("越权：%s无权将状态从%s变更为%s", role, curStatus, body.NewStatus)})
	}

	tx, _ := db.DB.Begin()
	now := time.Now()

	if body.AssignedTo != "" {
		tx.Exec("UPDATE work_orders SET assigned_to = ?, assigned_to_name = ? WHERE id = ?",
			body.AssignedTo, body.AssignedToName, body.WorkOrderID)
	}
	if body.ExceptionReason != "" {
		tx.Exec("UPDATE work_orders SET exception_reason = ? WHERE id = ?", body.ExceptionReason, body.WorkOrderID)
	}

	tx.Exec(`UPDATE work_orders SET status = ?, display_status = ?, stage = ?, version = version + 1, updated_at = ? WHERE id = ?`,
		body.NewStatus, displayStatus, stage, now, body.WorkOrderID)

	recordSource := "原始记录"
	writeRecord(body.WorkOrderID, recordSource, stage, body.Remark, uname, uid, "", "", "")
	writeAudit(body.WorkOrderID, "状态流转", curStatus, body.NewStatus, uid, uname, role, body.Remark, body.ExceptionReason)
	tx.Commit()

	var newVersion int
	db.DB.QueryRow("SELECT version FROM work_orders WHERE id = ?", body.WorkOrderID).Scan(&newVersion)
	return c.JSON(fiber.Map{
		"id": body.WorkOrderID, "status": body.NewStatus, "display_status": displayStatus,
		"version": newVersion, "stage": stage,
	})
}

func GetProcessingRecords(c *fiber.Ctx) error {
	woID := c.Params("id")
	rows, err := db.DB.Query(`SELECT id, work_order_id, source, stage, content, submitted_by, submitted_by_id,
		submitted_at, field_name, old_value, new_value FROM processing_records WHERE work_order_id = ?
		ORDER BY submitted_at DESC`, woID)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer rows.Close()
	records := []map[string]interface{}{}
	for rows.Next() {
		var id, wID, source, stage, content, sBy, sByID, fName, oldV, newV sql.NullString
		var sAt time.Time
		rows.Scan(&id, &wID, &source, &stage, &content, &sBy, &sByID, &sAt, &fName, &oldV, &newV)
		records = append(records, map[string]interface{}{
			"id": id.String, "work_order_id": wID.String, "source": source.String,
			"stage": stage.String, "content": content.String, "submitted_by": sBy.String,
			"submitted_by_id": sByID.String, "submitted_at": sAt, "field_name": fName.String,
			"old_value": oldV.String, "new_value": newV.String,
		})
	}
	return c.JSON(records)
}

func GetAuditLogs(c *fiber.Ctx) error {
	woID := c.Params("id")
	rows, err := db.DB.Query(`SELECT id, work_order_id, action, previous_status, new_status,
		operator_id, operator_name, operator_role, remark, failure_reason, created_at
		FROM audit_logs WHERE work_order_id = ? ORDER BY created_at DESC`, woID)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer rows.Close()
	logs := []map[string]interface{}{}
	for rows.Next() {
		var id, wID, action, prevS, newS, opID, opName, opRole, remark, failR sql.NullString
		var cAt time.Time
		rows.Scan(&id, &wID, &action, &prevS, &newS, &opID, &opName, &opRole, &remark, &failR, &cAt)
		logs = append(logs, map[string]interface{}{
			"id": id.String, "work_order_id": wID.String, "action": action.String,
			"previous_status": prevS.String, "new_status": newS.String, "operator_id": opID.String,
			"operator_name": opName.String, "operator_role": opRole.String, "remark": remark.String,
			"failure_reason": failR.String, "created_at": cAt,
		})
	}
	return c.JSON(logs)
}

func BatchProcess(c *fiber.Ctx) error {
	uid, uname, role := middleware.CurrentUser(c)
	var body struct {
		IDs       []string `json:"ids"`
		Action    string   `json:"action"`
		Assigned  string   `json:"assigned_to"`
		AssignedName string `json:"assigned_to_name"`
		Remark    string   `json:"remark"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "参数错误"})
	}

	results := []map[string]interface{}{}
	for _, id := range body.IDs {
		var curVersion int
		var curStatus string
		var curStage string
		err := db.DB.QueryRow("SELECT version, status, stage FROM work_orders WHERE id = ?", id).Scan(&curVersion, &curStatus, &curStage)
		if err != nil {
			results = append(results, map[string]interface{}{"id": id, "success": false, "error": "工单不存在"})
			continue
		}

		allowed := false
		var newStatus, newStage, newDisplay string

		switch body.Action {
		case "dispatch":
			if role == "报修审核主管" && (curStatus == "业主报修" || curStatus == "待确认") {
				allowed = true
				newStatus = "维修派单"
				newStage = "维修派单"
				newDisplay = "待确认"
			}
		case "file":
			if role == "物业服务中心复核负责人" && (curStatus == "已复查" || curStatus == "完工回访") {
				allowed = true
				newStatus = "已归档"
				newStage = "已归档"
				newDisplay = "已复查"
			}
		}

		if !allowed {
			writeAudit(id, "越权操作", curStatus, newStatus, uid, uname, role, body.Remark,
				"越权：当前角色无权执行批量操作")
			results = append(results, map[string]interface{}{"id": id, "success": false, "error": "越权操作"})
			continue
		}

		tx, _ := db.DB.Begin()
		now := time.Now()
		if body.Assigned != "" {
			tx.Exec("UPDATE work_orders SET assigned_to = ?, assigned_to_name = ? WHERE id = ?", body.Assigned, body.AssignedName, id)
		}
		tx.Exec("UPDATE work_orders SET status = ?, display_status = ?, stage = ?, version = version + 1, updated_at = ? WHERE id = ?",
			newStatus, newDisplay, newStage, now, id)
		writeAudit(id, "批量状态流转", curStatus, newStatus, uid, uname, role, body.Remark, "")
		writeRecord(id, "原始记录", newStage, body.Remark, uname, uid, "", "", "")
		tx.Commit()
		results = append(results, map[string]interface{}{"id": id, "success": true, "new_status": newStatus})
	}
	return c.JSON(fiber.Map{"results": results})
}
