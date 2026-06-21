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

func txInsertAudit(tx *sql.Tx, woID, action, prevStatus, newStatus, opID, opName, opRole, remark, failReason, exceptionReason string) error {
	_, err := tx.Exec(`INSERT INTO audit_logs(id, work_order_id, action, previous_status, new_status,
		operator_id, operator_name, operator_role, remark, failure_reason, exception_reason, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
		genID("al"), woID, action, prevStatus, newStatus, opID, opName, opRole, remark, failReason, exceptionReason, time.Now())
	return err
}

func txInsertRecord(tx *sql.Tx, woID, source, stage, content, submittedBy, submittedByID, fieldName, oldVal, newVal string) error {
	_, err := tx.Exec(`INSERT INTO processing_records(id, work_order_id, source, stage, content, submitted_by, submitted_by_id,
		submitted_at, field_name, old_value, new_value) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
		genID("pr"), woID, source, stage, content, submittedBy, submittedByID, time.Now(), fieldName, oldVal, newVal)
	return err
}

func insertFailAudit(woID, action, prevStatus, newStatus, opID, opName, opRole, remark, failReason string) {
	db.DB.Exec(`INSERT INTO audit_logs(id, work_order_id, action, previous_status, new_status,
		operator_id, operator_name, operator_role, remark, failure_reason, exception_reason, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
		genID("al"), woID, action, prevStatus, newStatus, opID, opName, opRole, remark, failReason, "", time.Now())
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

func buildScopeFilter(uid, role string) (string, []interface{}) {
	switch role {
	case "报修登记员":
		return " AND created_by = ?", []interface{}{uid}
	case "报修审核主管":
		return " AND status IN ('业主报修','待确认')", nil
	case "物业服务中心复核负责人":
		return " AND status IN ('完工回访','已复查','已归档')", nil
	case "客服管家":
		return " AND stage IN ('业主报修','维修派单')", nil
	case "维修主管":
		return " AND assigned_to = ?", []interface{}{uid}
	case "项目经理":
		return " AND status IN ('完工回访','已复查','已归档')", nil
	}
	return " AND 1=0", nil
}

func computeActionMarks(uid, role, stage, status, createdBy, assignedTo string) map[string]bool {
	m := map[string]bool{
		"can_edit": false, "can_dispatch": false, "can_process": false,
		"can_abnormal": false, "can_complete": false, "can_file": false,
		"can_batch_dispatch": false, "can_batch_file": false,
	}
	if stage == "已归档" {
		return m
	}
	switch role {
	case "报修登记员":
		if createdBy == uid && stage == "业主报修" {
			m["can_edit"] = true
		}
	case "客服管家":
		if stage == "业主报修" || stage == "维修派单" {
			m["can_edit"] = true
		}
	case "报修审核主管":
		if status == "业主报修" || status == "待确认" {
			m["can_dispatch"] = true
			if stage != "已归档" {
				m["can_batch_dispatch"] = true
			}
		}
	case "维修主管":
		if assignedTo == uid {
			if status == "维修派单" {
				m["can_process"] = true
			}
			if status == "维修派单" || status == "完工回访" {
				m["can_abnormal"] = true
			}
		}
	case "项目经理":
		if status == "完工回访" {
			m["can_complete"] = true
		}
	case "物业服务中心复核负责人":
		if status == "已复查" || status == "完工回访" {
			m["can_file"] = true
			m["can_batch_file"] = true
		}
	}
	return m
}

func GetStats(c *fiber.Ctx) error {
	uid, _, role := middleware.CurrentUser(c)
	filter, params := buildScopeFilter(uid, role)

	var pending, abnormal, rechecked, total int
	base := "SELECT COUNT(*) FROM work_orders WHERE 1=1" + filter
	db.DB.QueryRow(base, params...).Scan(&total)
	db.DB.QueryRow(base+" AND display_status = '待确认'", params...).Scan(&pending)
	db.DB.QueryRow(base+" AND display_status = '异常'", params...).Scan(&abnormal)
	db.DB.QueryRow(base+" AND display_status = '已复查'", params...).Scan(&rechecked)

	return c.JSON(fiber.Map{
		"total": total, "pending": pending, "abnormal": abnormal, "rechecked": rechecked,
	})
}

func ListWorkOrders(c *fiber.Ctx) error {
	uid, _, role := middleware.CurrentUser(c)
	statusFilter := c.Query("status", "")
	displayFilter := c.Query("display_status", "")

	filter, params := buildScopeFilter(uid, role)
	query := `SELECT id, order_no, title, description, owner_name, owner_phone, address, repair_type,
		status, display_status, created_by, created_by_name, created_at, updated_at, version, stage,
		assigned_to, assigned_to_name, exception_reason FROM work_orders WHERE 1=1` + filter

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

	isActionable := func(m map[string]interface{}) bool {
		for _, k := range []string{"can_edit", "can_dispatch", "can_process", "can_abnormal", "can_complete", "can_file", "can_batch_dispatch", "can_batch_file"} {
			if v, ok := m[k].(bool); ok && v {
				return true
			}
		}
		return false
	}

	actionable := []map[string]interface{}{}
	readonly := []map[string]interface{}{}
	for rows.Next() {
		var id, orderNo, title, description, ownerName, ownerPhone, address, repairType,
			status, displayStatus, createdBy, createdByName, stage, assignedTo, assignedToName sql.NullString
		var exceptionReason sql.NullString
		var createdAt, updatedAt time.Time
		var version int
		rows.Scan(&id, &orderNo, &title, &description, &ownerName, &ownerPhone, &address, &repairType,
			&status, &displayStatus, &createdBy, &createdByName, &createdAt, &updatedAt, &version, &stage,
			&assignedTo, &assignedToName, &exceptionReason)
		item := map[string]interface{}{
			"id": id.String, "order_no": orderNo.String, "title": title.String,
			"description": description.String, "owner_name": ownerName.String,
			"owner_phone": ownerPhone.String, "address": address.String,
			"repair_type": repairType.String, "status": status.String,
			"display_status": displayStatus.String, "created_by": createdBy.String,
			"created_by_name": createdByName.String, "created_at": createdAt,
			"updated_at": updatedAt, "version": version, "stage": stage.String,
			"assigned_to": assignedTo.String, "assigned_to_name": assignedToName.String,
			"exception_reason": exceptionReason.String,
		}
		actions := computeActionMarks(uid, role, stage.String, status.String, createdBy.String, assignedTo.String)
		for k, v := range actions {
			item[k] = v
		}
		if isActionable(item) {
			actionable = append(actionable, item)
		} else {
			readonly = append(readonly, item)
		}
	}

	actionableCounts := map[string]int{"total": 0, "待确认": 0, "异常": 0, "已复查": 0}
	for _, o := range actionable {
		actionableCounts["total"]++
		if ds, ok := o["display_status"].(string); ok {
			if ds == "待确认" {
				actionableCounts["待确认"]++
			} else if ds == "异常" {
				actionableCounts["异常"]++
			} else if ds == "已复查" {
				actionableCounts["已复查"]++
			}
		}
	}

	readonlyCounts := map[string]int{"total": 0, "已归档": 0, "异常": 0, "无可办动作": 0}
	for _, o := range readonly {
		readonlyCounts["total"]++
		if st, ok := o["stage"].(string); ok && st == "已归档" {
			readonlyCounts["已归档"]++
		} else if ds, ok := o["display_status"].(string); ok && ds == "异常" {
			readonlyCounts["异常"]++
		} else {
			readonlyCounts["无可办动作"]++
		}
	}

	return c.JSON(fiber.Map{
		"actionable_orders": actionable,
		"actionable_counts": actionableCounts,
		"readonly_orders":   readonly,
		"readonly_counts":   readonlyCounts,
	})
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
		"id": woID.String, "order_no": orderNo.String, "title": title.String,
		"description": description.String, "owner_name": ownerName.String,
		"owner_phone": ownerPhone.String, "address": address.String,
		"repair_type": repairType.String, "status": status.String,
		"display_status": displayStatus.String, "created_by": createdBy.String,
		"created_by_name": createdByName.String, "created_at": createdAt,
		"updated_at": updatedAt, "version": version, "stage": stage.String,
		"assigned_to": assignedTo.String, "assigned_to_name": assignedToName.String,
		"exception_reason": exceptionReason.String,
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

	uid, _, role := middleware.CurrentUser(c)
	actions := computeActionMarks(uid, role, stage.String, status.String, createdBy.String, assignedTo.String)
	for k, v := range actions {
		wo[k] = v
	}

	return c.JSON(wo)
}

func CreateWorkOrder(c *fiber.Ctx) error {
	uid, uname, role := middleware.CurrentUser(c)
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

	tx, err := db.DB.Begin()
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer tx.Rollback()

	_, err = tx.Exec(`INSERT INTO work_orders(id, order_no, title, description, owner_name, owner_phone, address, repair_type,
		status, display_status, created_by, created_by_name, created_at, updated_at, version, stage)
		VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
		id, orderNo, body.Title, body.Description, body.OwnerName, body.OwnerPhone, body.Address, body.RepairType,
		"待确认", "待确认", uid, uname, now, now, 1, "业主报修")
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	if err := txInsertAudit(tx, id, "创建工单", "", "待确认", uid, uname, role, "业主报修录入", "", ""); err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	if err := txInsertRecord(tx, id, "原始记录", "业主报修", body.Description, uname, uid, "", "", ""); err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	if err := tx.Commit(); err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	return c.JSON(fiber.Map{"id": id, "order_no": orderNo, "status": "待确认"})
}

func EditWorkOrder(c *fiber.Ctx) error {
	uid, uname, role := middleware.CurrentUser(c)
	var body struct {
		WorkOrderID string `json:"work_order_id"`
		Version     int    `json:"version"`
		Title       string `json:"title"`
		Description string `json:"description"`
		OwnerName   string `json:"owner_name"`
		OwnerPhone  string `json:"owner_phone"`
		Address     string `json:"address"`
		RepairType  string `json:"repair_type"`
		Remark      string `json:"remark"`
		Supplement  string `json:"supplement"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "参数错误"})
	}

	_, allowed, sErr := middleware.CanAccessWorkOrder(uid, role, body.WorkOrderID)
	if sErr != nil {
		return c.Status(500).JSON(fiber.Map{"error": sErr.Error()})
	}
	if !allowed {
		insertFailAudit(body.WorkOrderID, "越权操作", "", "", uid, uname, role, body.Remark,
			"越权：当前角色无权查看或办理该工单")
		return c.Status(403).JSON(fiber.Map{"error": "越权：当前角色无权查看或办理该工单"})
	}

	var curVersion int
	var curStage string
	var curStatus string
	err := db.DB.QueryRow("SELECT version, stage, status FROM work_orders WHERE id = ?", body.WorkOrderID).Scan(&curVersion, &curStage, &curStatus)
	if err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "工单不存在"})
	}

	if curStage == "已归档" {
		insertFailAudit(body.WorkOrderID, "越权操作", curStatus, "", uid, uname, role, body.Remark,
			"已归档工单不可补正或补录")
		return c.Status(400).JSON(fiber.Map{"error": "已归档工单不可补正或补录"})
	}

	if role != "报修登记员" && role != "客服管家" {
		insertFailAudit(body.WorkOrderID, "越权操作", curStatus, "", uid, uname, role, body.Remark,
			"越权："+role+"无权编辑工单基础信息")
		return c.Status(400).JSON(fiber.Map{"error": "越权：当前角色无权编辑工单基础信息"})
	}

	if role == "报修登记员" && curStage != "业主报修" {
		insertFailAudit(body.WorkOrderID, "越权操作", curStatus, "", uid, uname, role, body.Remark,
			"越权：报修登记员仅可在业主报修阶段补正")
		return c.Status(400).JSON(fiber.Map{"error": "越权：报修登记员仅可在业主报修阶段补正"})
	}

	if curVersion != body.Version {
		insertFailAudit(body.WorkOrderID, "版本冲突", curStatus, "", uid, uname, role, body.Remark,
			"版本冲突：数据已被其他操作更新，请刷新后重试")
		return c.Status(400).JSON(fiber.Map{"error": "版本冲突：数据已被其他操作更新，请刷新后重试"})
	}

	tx, err := db.DB.Begin()
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer tx.Rollback()

	now := time.Now()
	hasChange := false
	applyUpdate := func(sqlStr string, args ...interface{}) error {
		_, e := tx.Exec(sqlStr, args...)
		return e
	}
	if body.Title != "" {
		if e := applyUpdate("UPDATE work_orders SET title = ?, updated_at = ? WHERE id = ?", body.Title, now, body.WorkOrderID); e != nil {
			return c.Status(500).JSON(fiber.Map{"error": e.Error()})
		}
		hasChange = true
	}
	if body.Description != "" {
		if e := applyUpdate("UPDATE work_orders SET description = ?, updated_at = ? WHERE id = ?", body.Description, now, body.WorkOrderID); e != nil {
			return c.Status(500).JSON(fiber.Map{"error": e.Error()})
		}
		hasChange = true
	}
	if body.OwnerName != "" {
		if e := applyUpdate("UPDATE work_orders SET owner_name = ?, updated_at = ? WHERE id = ?", body.OwnerName, now, body.WorkOrderID); e != nil {
			return c.Status(500).JSON(fiber.Map{"error": e.Error()})
		}
		hasChange = true
	}
	if body.OwnerPhone != "" {
		if e := applyUpdate("UPDATE work_orders SET owner_phone = ?, updated_at = ? WHERE id = ?", body.OwnerPhone, now, body.WorkOrderID); e != nil {
			return c.Status(500).JSON(fiber.Map{"error": e.Error()})
		}
		hasChange = true
	}
	if body.Address != "" {
		if e := applyUpdate("UPDATE work_orders SET address = ?, updated_at = ? WHERE id = ?", body.Address, now, body.WorkOrderID); e != nil {
			return c.Status(500).JSON(fiber.Map{"error": e.Error()})
		}
		hasChange = true
	}
	if body.RepairType != "" {
		if e := applyUpdate("UPDATE work_orders SET repair_type = ?, updated_at = ? WHERE id = ?", body.RepairType, now, body.WorkOrderID); e != nil {
			return c.Status(500).JSON(fiber.Map{"error": e.Error()})
		}
		hasChange = true
	}
	if hasChange || body.Supplement != "" {
		if e := applyUpdate("UPDATE work_orders SET version = version + 1, updated_at = ? WHERE id = ?", now, body.WorkOrderID); e != nil {
			return c.Status(500).JSON(fiber.Map{"error": e.Error()})
		}
	}

	actionName := "补正编辑"
	source := "补录记录"
	if body.Supplement != "" {
		actionName = "补录补充"
		if err := txInsertRecord(tx, body.WorkOrderID, source, curStage, body.Supplement, uname, uid, "", "", ""); err != nil {
			return c.Status(500).JSON(fiber.Map{"error": err.Error()})
		}
	}
	if hasChange {
		if err := txInsertRecord(tx, body.WorkOrderID, source, curStage, body.Remark, uname, uid, "", "", ""); err != nil {
			return c.Status(500).JSON(fiber.Map{"error": err.Error()})
		}
	}
	if hasChange || body.Supplement != "" {
		if err := txInsertAudit(tx, body.WorkOrderID, actionName, curStatus, curStatus, uid, uname, role, body.Remark, "", ""); err != nil {
			return c.Status(500).JSON(fiber.Map{"error": err.Error()})
		}
	}

	if err := tx.Commit(); err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	var newVersion int
	db.DB.QueryRow("SELECT version FROM work_orders WHERE id = ?", body.WorkOrderID).Scan(&newVersion)
	return c.JSON(fiber.Map{"id": body.WorkOrderID, "version": newVersion, "updated": hasChange || body.Supplement != ""})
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

	_, allowed, sErr := middleware.CanAccessWorkOrder(uid, role, body.WorkOrderID)
	if sErr != nil {
		return c.Status(500).JSON(fiber.Map{"error": sErr.Error()})
	}
	if !allowed {
		insertFailAudit(body.WorkOrderID, "越权操作", "", body.NewStatus, uid, uname, role, body.Remark,
			"越权：当前角色无权查看或办理该工单")
		return c.Status(403).JSON(fiber.Map{"error": "越权：当前角色无权查看或办理该工单"})
	}

	var curVersion int
	var curStatus string
	var curStage string
	err := db.DB.QueryRow("SELECT version, status, stage FROM work_orders WHERE id = ?", body.WorkOrderID).Scan(&curVersion, &curStatus, &curStage)
	if err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "工单不存在"})
	}

	if curStage == "已归档" {
		insertFailAudit(body.WorkOrderID, "越权操作", curStatus, body.NewStatus, uid, uname, role, body.Remark,
			"已归档工单不可流转")
		return c.Status(400).JSON(fiber.Map{"error": "已归档工单不可流转"})
	}

	allowedTrans := false
	var newStage string
	var displayStatus string
	var isException bool

	switch role {
	case "报修审核主管":
		if (curStatus == "业主报修" || curStatus == "待确认") && body.NewStatus == "维修派单" {
			allowedTrans = true
			newStage = "维修派单"
			displayStatus = "待确认"
		}
	case "维修主管":
		if curStatus == "维修派单" && body.NewStatus == "完工回访" {
			allowedTrans = true
			newStage = "完工回访"
			displayStatus = "待确认"
		}
		if (curStatus == "维修派单" || curStatus == "完工回访") && body.NewStatus == "异常" {
			allowedTrans = true
			isException = true
			newStage = curStage
			displayStatus = "异常"
		}
	case "项目经理":
		if curStatus == "完工回访" && body.NewStatus == "已复查" {
			allowedTrans = true
			newStage = "完工回访"
			displayStatus = "已复查"
		}
	case "物业服务中心复核负责人":
		if (curStatus == "已复查" || curStatus == "完工回访") && body.NewStatus == "已归档" {
			allowedTrans = true
			newStage = "已归档"
			displayStatus = "已复查"
		}
	}

	if !allowedTrans {
		insertFailAudit(body.WorkOrderID, "越权操作", curStatus, body.NewStatus, uid, uname, role, body.Remark,
			fmt.Sprintf("越权：%s无权将状态从%s变更为%s", role, curStatus, body.NewStatus))
		return c.Status(400).JSON(fiber.Map{"error": fmt.Sprintf("越权：%s无权将状态从%s变更为%s", role, curStatus, body.NewStatus)})
	}

	if curVersion != body.Version {
		insertFailAudit(body.WorkOrderID, "版本冲突", curStatus, body.NewStatus, uid, uname, role, body.Remark,
			"版本冲突：数据已被其他操作更新，请刷新后重试")
		return c.Status(400).JSON(fiber.Map{"error": "版本冲突：数据已被其他操作更新，请刷新后重试"})
	}

	tx, err := db.DB.Begin()
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer tx.Rollback()

	now := time.Now()

	if body.AssignedTo != "" {
		if _, err := tx.Exec("UPDATE work_orders SET assigned_to = ?, assigned_to_name = ? WHERE id = ?",
			body.AssignedTo, body.AssignedToName, body.WorkOrderID); err != nil {
			return c.Status(500).JSON(fiber.Map{"error": err.Error()})
		}
	}
	if body.ExceptionReason != "" {
		if _, err := tx.Exec("UPDATE work_orders SET exception_reason = ? WHERE id = ?", body.ExceptionReason, body.WorkOrderID); err != nil {
			return c.Status(500).JSON(fiber.Map{"error": err.Error()})
		}
	}

	if _, err := tx.Exec(`UPDATE work_orders SET status = ?, display_status = ?, stage = ?, version = version + 1, updated_at = ? WHERE id = ?`,
		body.NewStatus, displayStatus, newStage, now, body.WorkOrderID); err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	recordSource := "原始记录"
	if err := txInsertRecord(tx, body.WorkOrderID, recordSource, newStage, body.Remark, uname, uid, "", "", ""); err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	excR := ""
	if isException {
		excR = body.ExceptionReason
	}
	actionName := "状态流转"
	if isException {
		actionName = "异常标记"
	}
	if err := txInsertAudit(tx, body.WorkOrderID, actionName, curStatus, body.NewStatus, uid, uname, role, body.Remark, "", excR); err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	if err := tx.Commit(); err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	var newVersion int
	db.DB.QueryRow("SELECT version FROM work_orders WHERE id = ?", body.WorkOrderID).Scan(&newVersion)
	return c.JSON(fiber.Map{
		"id": body.WorkOrderID, "status": body.NewStatus, "display_status": displayStatus,
		"version": newVersion, "stage": newStage, "is_exception": isException,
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
		operator_id, operator_name, operator_role, remark, failure_reason, exception_reason, created_at
		FROM audit_logs WHERE work_order_id = ? ORDER BY created_at DESC`, woID)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	defer rows.Close()
	logs := []map[string]interface{}{}
	for rows.Next() {
		var id, wID, action, prevS, newS, opID, opName, opRole, remark, failR, excR sql.NullString
		var cAt time.Time
		rows.Scan(&id, &wID, &action, &prevS, &newS, &opID, &opName, &opRole, &remark, &failR, &excR, &cAt)
		logs = append(logs, map[string]interface{}{
			"id": id.String, "work_order_id": wID.String, "action": action.String,
			"previous_status": prevS.String, "new_status": newS.String, "operator_id": opID.String,
			"operator_name": opName.String, "operator_role": opRole.String, "remark": remark.String,
			"failure_reason": failR.String, "exception_reason": excR.String, "created_at": cAt,
		})
	}
	return c.JSON(logs)
}

func BatchProcess(c *fiber.Ctx) error {
	uid, uname, role := middleware.CurrentUser(c)
	var body struct {
		IDs          []string `json:"ids"`
		Action       string   `json:"action"`
		Assigned     string   `json:"assigned_to"`
		AssignedName string   `json:"assigned_to_name"`
		Remark       string   `json:"remark"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "参数错误"})
	}

	results := []map[string]interface{}{}
	for _, id := range body.IDs {
		_, allowed, sErr := middleware.CanAccessWorkOrder(uid, role, id)
		if sErr != nil {
			results = append(results, map[string]interface{}{"id": id, "success": false, "error": sErr.Error()})
			continue
		}
		if !allowed {
			insertFailAudit(id, "越权操作", "", "", uid, uname, role, body.Remark,
				"越权：当前角色无权办理该工单")
			results = append(results, map[string]interface{}{"id": id, "success": false, "error": "越权操作"})
			continue
		}

		var curVersion int
		var curStatus string
		var curStage string
		err := db.DB.QueryRow("SELECT version, status, stage FROM work_orders WHERE id = ?", id).Scan(&curVersion, &curStatus, &curStage)
		if err != nil {
			results = append(results, map[string]interface{}{"id": id, "success": false, "error": "工单不存在"})
			continue
		}

		if curStage == "已归档" {
			insertFailAudit(id, "越权操作", curStatus, "", uid, uname, role, body.Remark,
				"已归档工单不可批量处理")
			results = append(results, map[string]interface{}{"id": id, "success": false, "error": "已归档工单不可处理"})
			continue
		}

		allowedTrans := false
		var newStatus, newStage, newDisplay string

		switch body.Action {
		case "dispatch":
			if role == "报修审核主管" && (curStatus == "业主报修" || curStatus == "待确认") {
				allowedTrans = true
				newStatus = "维修派单"
				newStage = "维修派单"
				newDisplay = "待确认"
			}
		case "file":
			if role == "物业服务中心复核负责人" && (curStatus == "已复查" || curStatus == "完工回访") {
				allowedTrans = true
				newStatus = "已归档"
				newStage = "已归档"
				newDisplay = "已复查"
			}
		}

		if !allowedTrans {
			insertFailAudit(id, "越权操作", curStatus, newStatus, uid, uname, role, body.Remark,
				"越权：当前角色无权执行批量操作")
			results = append(results, map[string]interface{}{"id": id, "success": false, "error": "越权操作"})
			continue
		}

		tx, err := db.DB.Begin()
		if err != nil {
			results = append(results, map[string]interface{}{"id": id, "success": false, "error": err.Error()})
			continue
		}
		rollback := func() { _ = tx.Rollback() }
		now := time.Now()
		if body.Assigned != "" {
			if _, e := tx.Exec("UPDATE work_orders SET assigned_to = ?, assigned_to_name = ? WHERE id = ?",
				body.Assigned, body.AssignedName, id); e != nil {
				rollback()
				results = append(results, map[string]interface{}{"id": id, "success": false, "error": e.Error()})
				continue
			}
		}
		if _, e := tx.Exec("UPDATE work_orders SET status = ?, display_status = ?, stage = ?, version = version + 1, updated_at = ? WHERE id = ?",
			newStatus, newDisplay, newStage, now, id); e != nil {
			rollback()
			results = append(results, map[string]interface{}{"id": id, "success": false, "error": e.Error()})
			continue
		}
		if e := txInsertRecord(tx, id, "原始记录", newStage, body.Remark, uname, uid, "", "", ""); e != nil {
			rollback()
			results = append(results, map[string]interface{}{"id": id, "success": false, "error": e.Error()})
			continue
		}
		if e := txInsertAudit(tx, id, "批量状态流转", curStatus, newStatus, uid, uname, role, body.Remark, "", ""); e != nil {
			rollback()
			results = append(results, map[string]interface{}{"id": id, "success": false, "error": e.Error()})
			continue
		}
		if err := tx.Commit(); err != nil {
			results = append(results, map[string]interface{}{"id": id, "success": false, "error": err.Error()})
			continue
		}
		results = append(results, map[string]interface{}{"id": id, "success": true, "new_status": newStatus})
	}
	return c.JSON(fiber.Map{"results": results})
}
