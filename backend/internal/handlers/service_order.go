package handlers

import (
	"database/sql"
	"fmt"
	"time"

	"github.com/gofiber/fiber/v2"
	"k12-service-order/internal/database"
	"k12-service-order/internal/middleware"
	"k12-service-order/internal/models"
)

func GetServiceOrders(c *fiber.Ctx) error {
	status := c.Query("status")
	stage := c.Query("current_stage")
	studentID := c.Query("student_id")
	keyword := c.Query("keyword")
	isOverdue := c.Query("is_overdue")
	isMissingMaterials := c.Query("is_missing_materials")
	isReturned := c.Query("is_returned")

	query := `SELECT so.id, so.order_no, so.student_id, s.name as student_name, s.student_no,
		so.type, so.description, so.status, so.current_stage,
		so.created_by, u1.name as creator_name, u1.role as creator_role,
		so.assigned_to, u2.name as assignee_name,
		so.principal_reviewed, so.evidence, so.exception_reason,
		so.is_overdue, so.is_missing_materials, so.is_returned, so.return_reason,
		so.version, so.created_at, so.updated_at
		FROM service_orders so
		LEFT JOIN students s ON so.student_id = s.id
		LEFT JOIN users u1 ON so.created_by = u1.id
		LEFT JOIN users u2 ON so.assigned_to = u2.id
		WHERE 1=1`
	var args []interface{}

	if status != "" {
		query += " AND so.status = ?"
		args = append(args, status)
	}

	if stage != "" {
		query += " AND so.current_stage = ?"
		args = append(args, stage)
	}

	if studentID != "" {
		query += " AND so.student_id = ?"
		args = append(args, studentID)
	}

	if keyword != "" {
		query += " AND (so.order_no LIKE ? OR s.name LIKE ? OR s.student_no LIKE ? OR so.type LIKE ?)"
		args = append(args, "%"+keyword+"%", "%"+keyword+"%", "%"+keyword+"%", "%"+keyword+"%")
	}

	if isOverdue != "" {
		query += " AND so.is_overdue = ?"
		args = append(args, isOverdue)
	}

	if isMissingMaterials != "" {
		query += " AND so.is_missing_materials = ?"
		args = append(args, isMissingMaterials)
	}

	if isReturned != "" {
		query += " AND so.is_returned = ?"
		args = append(args, isReturned)
	}

	query += " ORDER BY so.created_at DESC"

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "数据库错误" + err.Error()})
	}
	defer rows.Close()

	var orders []models.ServiceOrder
	for rows.Next() {
		var o models.ServiceOrder
		var studentName, studentNo sql.NullString
		var creatorName, creatorRole sql.NullString
		var assigneeName sql.NullString
		var principalReviewed, isOverdue, isMissingMaterials, isReturned int

		err := rows.Scan(&o.ID, &o.OrderNo, &o.StudentID, &studentName, &studentNo,
			&o.Type, &o.Description, &o.Status, &o.CurrentStage,
			&o.CreatedBy, &creatorName, &creatorRole,
			&o.AssignedTo, &assigneeName,
			&principalReviewed, &o.Evidence, &o.ExceptionReason,
			&isOverdue, &isMissingMaterials, &isReturned, &o.ReturnReason,
			&o.Version, &o.CreatedAt, &o.UpdatedAt)
		if err != nil {
			continue
		}
		if studentName.Valid {
			o.StudentName = studentName.String
		}
		if studentNo.Valid {
			o.StudentNo = studentNo.String
		}
		if creatorName.Valid {
			o.CreatorName = creatorName.String
		}
		if creatorRole.Valid {
			o.CreatorRole = creatorRole.String
		}
		if assigneeName.Valid {
			o.AssigneeName = assigneeName.String
		}
		o.PrincipalReviewed = principalReviewed == 1
		o.IsOverdue = isOverdue == 1
		o.IsMissingMaterials = isMissingMaterials == 1
		o.IsReturned = isReturned == 1
		orders = append(orders, o)
	}

	return c.JSON(orders)
}

func GetServiceOrderByID(c *fiber.Ctx) error {
	id := c.Params("id")

	query := `SELECT so.id, so.order_no, so.student_id, s.name as student_name, s.student_no,
		s.grade, s.phone, s.parent_name,
		so.type, so.description, so.status, so.current_stage,
		so.created_by, u1.name as creator_name, u1.role as creator_role,
		so.assigned_to, u2.name as assignee_name,
		so.principal_reviewed, so.evidence, so.exception_reason,
		so.is_overdue, so.is_missing_materials, so.is_returned, so.return_reason,
		so.version, so.created_at, so.updated_at
		FROM service_orders so
		LEFT JOIN students s ON so.student_id = s.id
		LEFT JOIN users u1 ON so.created_by = u1.id
		LEFT JOIN users u2 ON so.assigned_to = u2.id
		WHERE so.id = ?`

	var o models.ServiceOrder
	var studentName, studentNo, grade, phone, parentName sql.NullString
	var creatorName, creatorRole sql.NullString
	var assigneeName sql.NullString
	var principalReviewed, isOverdue, isMissingMaterials, isReturned int

	err := database.DB.QueryRow(query, id).Scan(
		&o.ID, &o.OrderNo, &o.StudentID, &studentName, &studentNo,
		&grade, &phone, &parentName,
		&o.Type, &o.Description, &o.Status, &o.CurrentStage,
		&o.CreatedBy, &creatorName, &creatorRole,
		&o.AssignedTo, &assigneeName,
		&principalReviewed, &o.Evidence, &o.ExceptionReason,
		&isOverdue, &isMissingMaterials, &isReturned, &o.ReturnReason,
		&o.Version, &o.CreatedAt, &o.UpdatedAt)

	if err == sql.ErrNoRows {
		return c.Status(404).JSON(fiber.Map{"error": "服务单不存在"})
	}
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "数据库错误"})
	}

	if studentName.Valid {
		o.StudentName = studentName.String
	}
	if studentNo.Valid {
		o.StudentNo = studentNo.String
	}
	if creatorName.Valid {
		o.CreatorName = creatorName.String
	}
	if creatorRole.Valid {
		o.CreatorRole = creatorRole.String
	}
	if assigneeName.Valid {
		o.AssigneeName = assigneeName.String
	}
	o.PrincipalReviewed = principalReviewed == 1
	o.IsOverdue = isOverdue == 1
	o.IsMissingMaterials = isMissingMaterials == 1
	o.IsReturned = isReturned == 1

	return c.JSON(o)
}

func CreateServiceOrder(c *fiber.Ctx) error {
	user := middleware.GetCurrentUser(c)
	if user == nil {
		return c.Status(401).JSON(fiber.Map{"error": "未授权访问"})
	}

	if user.Role != "教务老师" {
		return c.Status(403).JSON(fiber.Map{"error": "只有教务老师才能登记服务单"})
	}

	var req models.CreateOrderRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	if req.StudentID == 0 || req.Type == "" {
		return c.Status(400).JSON(fiber.Map{"error": "学员和类型不能为空"})
	}

	orderNo := generateOrderNo()

	result, err := database.DB.Exec(
		`INSERT INTO service_orders 
		(order_no, student_id, type, description, status, current_stage, 
		 created_by, evidence, version, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		orderNo, req.StudentID, req.Type, req.Description,
		"待确认", "登记", user.ID, req.Evidence, 1,
		time.Now(), time.Now(),
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "创建服务单失败: " + err.Error()})
	}

	orderID, _ := result.LastInsertId()

	addHistory(orderID, "登记服务单", user.ID, user.Role,
		"", "待确认", "", "登记", req.Evidence, "首次登记，待班主任核验", "")

	return c.JSON(fiber.Map{
		"id":       orderID,
		"order_no": orderNo,
		"message":  "服务单创建成功",
	})
}

func SubmitForVerification(c *fiber.Ctx) error {
	user := middleware.GetCurrentUser(c)
	id := c.Params("id")

	if user.Role != "教务老师" {
		return c.Status(403).JSON(fiber.Map{"error": "只有教务老师才能提交核验"})
	}

	var req models.UpdateOrderStatusRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	order, err := getOrderByID(id)
	if err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "服务单不存在"})
	}

	if order.CurrentStage != "登记" {
		return c.Status(400).JSON(fiber.Map{"error": "只有登记阶段的服务单才能提交核验"})
	}

	existingVersion := checkVersion(id)
	if existingVersion != req.Version {
		return c.Status(409).JSON(fiber.Map{
			"error":  "并发冲突：服务单已被其他人修改，请刷新后重试",
			"reason": fmt.Sprintf("版本号不匹配，当前版本v%d，期望版本v%d，检测到并发写入冲突", existingVersion, req.Version),
		})
	}

	_, err = database.DB.Exec(
		`UPDATE service_orders SET current_stage = ?, version = version + 1, updated_at = ? WHERE id = ?`,
		"过程核验", time.Now(), id,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "提交核验失败"})
	}

	addHistory(order.ID, "提交核验", user.ID, user.Role,
		order.Status, order.Status, "登记", "过程核验", req.Evidence, req.Remark, "")

	return c.JSON(fiber.Map{"message": "已提交核验"})
}

func VerifyOrder(c *fiber.Ctx) error {
	user := middleware.GetCurrentUser(c)
	id := c.Params("id")

	if user.Role != "班主任" {
		return c.Status(403).JSON(fiber.Map{"error": "只有班主任才能进行核验操作"})
	}

	var req models.UpdateOrderStatusRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	order, err := getOrderByID(id)
	if err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "服务单不存在"})
	}

	if order.CurrentStage != "过程核验" {
		return c.Status(400).JSON(fiber.Map{"error": "只有过程核验阶段的服务单才能核验"})
	}

	existingVersion := checkVersion(id)
	if existingVersion != req.Version {
		return c.Status(409).JSON(fiber.Map{
			"error":  "并发冲突：服务单已被其他人修改，请刷新后重试",
			"reason": fmt.Sprintf("版本号不匹配，当前版本v%d，期望版本v%d，检测到并发写入冲突", existingVersion, req.Version),
		})
	}

	action := "核验通过"
	newStatus := order.Status
	newStage := "复核归档"
	exceptionReason := ""

	if req.Status == "异常" {
		action = "标记异常"
		newStatus = "异常"
		newStage = "过程核验"
		exceptionReason = req.ExceptionReason
	}

	_, err = database.DB.Exec(
		`UPDATE service_orders SET status = ?, current_stage = ?, evidence = COALESCE(NULLIF(?, ''), evidence), 
		 exception_reason = ?, is_missing_materials = CASE WHEN ? = '异常' THEN 1 ELSE is_missing_materials END,
		 version = version + 1, updated_at = ? WHERE id = ?`,
		newStatus, newStage, req.Evidence, exceptionReason, req.Status, time.Now(), id,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "核验操作失败"})
	}

	addHistory(order.ID, action, user.ID, user.Role,
		order.Status, newStatus, "过程核验", newStage, req.Evidence, req.Remark, exceptionReason)

	return c.JSON(fiber.Map{"message": action + "成功"})
}

func ReturnOrder(c *fiber.Ctx) error {
	user := middleware.GetCurrentUser(c)
	id := c.Params("id")

	if user.Role != "班主任" {
		return c.Status(403).JSON(fiber.Map{"error": "只有班主任才能退回服务单"})
	}

	var req models.UpdateOrderStatusRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	if req.ReturnReason == "" {
		return c.Status(400).JSON(fiber.Map{"error": "退回原因不能为空"})
	}

	order, err := getOrderByID(id)
	if err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "服务单不存在"})
	}

	if order.CurrentStage != "过程核验" {
		return c.Status(400).JSON(fiber.Map{"error": "只有过程核验阶段的服务单才能退回"})
	}

	existingVersion := checkVersion(id)
	if existingVersion != req.Version {
		return c.Status(409).JSON(fiber.Map{
			"error":  "并发冲突：服务单已被其他人修改，请刷新后重试",
			"reason": fmt.Sprintf("版本号不匹配，当前版本v%d，期望版本v%d，检测到并发写入冲突", existingVersion, req.Version),
		})
	}

	_, err = database.DB.Exec(
		`UPDATE service_orders SET current_stage = ?, is_returned = 1, return_reason = ?, 
		 version = version + 1, updated_at = ? WHERE id = ?`,
		"登记", req.ReturnReason, time.Now(), id,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "退回操作失败"})
	}

	addHistory(order.ID, "退回补正", user.ID, user.Role,
		order.Status, order.Status, "过程核验", "登记",
		req.Evidence, req.Remark, req.ExceptionReason)

	return c.JSON(fiber.Map{"message": "已退回补正"})
}

func CorrectOrder(c *fiber.Ctx) error {
	user := middleware.GetCurrentUser(c)
	id := c.Params("id")

	if user.Role != "教务老师" {
		return c.Status(403).JSON(fiber.Map{"error": "只有教务老师才能进行补正操作"})
	}

	var req models.UpdateOrderStatusRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	order, err := getOrderByID(id)
	if err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "服务单不存在"})
	}

	if order.CurrentStage != "登记" || !order.IsReturned {
		return c.Status(400).JSON(fiber.Map{"error": "只有被退回的服务单才能补正"})
	}

	existingVersion := checkVersion(id)
	if existingVersion != req.Version {
		return c.Status(409).JSON(fiber.Map{
			"error":  "并发冲突：服务单已被其他人修改，请刷新后重试",
			"reason": fmt.Sprintf("版本号不匹配，当前版本v%d，期望版本v%d，检测到并发写入冲突", existingVersion, req.Version),
		})
	}

	_, err = database.DB.Exec(
		`UPDATE service_orders SET current_stage = '过程核验', is_returned = 0, return_reason = '',
		 evidence = COALESCE(NULLIF(?, ''), evidence), version = version + 1, updated_at = ? WHERE id = ?`,
		req.Evidence, time.Now(), id,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "补正操作失败"})
	}

	addHistory(order.ID, "补正后重提", user.ID, user.Role,
		order.Status, order.Status, "登记", "过程核验",
		req.Evidence, req.Remark, "")

	return c.JSON(fiber.Map{"message": "补正成功，已重新提交核验"})
}

func PrincipalReview(c *fiber.Ctx) error {
	user := middleware.GetCurrentUser(c)
	id := c.Params("id")

	if user.Role != "校区校长" {
		return c.Status(403).JSON(fiber.Map{"error": "只有校区校长才能复核"})
	}

	var req models.UpdateOrderStatusRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	order, err := getOrderByID(id)
	if err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "服务单不存在"})
	}

	if order.CurrentStage != "复核归档" {
		return c.Status(400).JSON(fiber.Map{"error": "只有复核归档阶段的服务单才能校长复核"})
	}

	existingVersion := checkVersion(id)
	if existingVersion != req.Version {
		return c.Status(409).JSON(fiber.Map{
			"error":  "并发冲突：服务单已被其他人修改，请刷新后重试",
			"reason": fmt.Sprintf("版本号不匹配，当前版本v%d，期望版本v%d，检测到并发写入冲突", existingVersion, req.Version),
		})
	}

	action := "校长复核通过"
	newStatus := "已复查"

	if req.Status == "异常" {
		action = "校长标记异常"
		newStatus = "异常"
	}

	_, err = database.DB.Exec(
		`UPDATE service_orders SET status = ?, principal_reviewed = 1, 
		 exception_reason = COALESCE(NULLIF(?, ''), exception_reason),
		 version = version + 1, updated_at = ? WHERE id = ?`,
		newStatus, req.ExceptionReason, time.Now(), id,
	)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "复核操作失败"})
	}

	addHistory(order.ID, action, user.ID, user.Role,
		order.Status, newStatus, "复核归档", "复核归档",
		req.Evidence, req.Remark, req.ExceptionReason)

	return c.JSON(fiber.Map{"message": action + "成功"})
}

func CheckDuplicate(c *fiber.Ctx) error {
	studentID := c.Query("student_id")
	typ := c.Query("type")

	if studentID == "" || typ == "" {
		return c.JSON(fiber.Map{"is_duplicate": false})
	}

	var count int
	var existingOrder models.ServiceOrder

	query := `SELECT so.id, so.order_no, s.name, so.status, so.current_stage, so.created_at
		FROM service_orders so
		LEFT JOIN students s ON so.student_id = s.id
		WHERE so.student_id = ? AND so.type = ? AND so.status != '已复查'
		ORDER BY so.created_at DESC LIMIT 1`

	row := database.DB.QueryRow(query, studentID, typ)
	var studentName sql.NullString
	err := row.Scan(&existingOrder.ID, &existingOrder.OrderNo, &studentName,
		&existingOrder.Status, &existingOrder.CurrentStage, &existingOrder.CreatedAt)

	if err == sql.ErrNoRows {
		return c.JSON(fiber.Map{"is_duplicate": false, "reason": ""})
	}
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "数据库错误"})
	}

	if studentName.Valid {
		existingOrder.StudentName = studentName.String
	}

	database.DB.QueryRow("SELECT COUNT(*) FROM service_orders WHERE student_id = ? AND type = ? AND status != '已复查'",
		studentID, typ).Scan(&count)

	return c.JSON(fiber.Map{
		"is_duplicate": count > 0,
		"reason":       fmt.Sprintf("检测到该学员存在%d条同类型未完成服务单，为防止重复补录或覆盖写入，系统已拦截", count),
		"existing_order": existingOrder,
	})
}

func BatchOperation(c *fiber.Ctx) error {
	user := middleware.GetCurrentUser(c)

	var req models.BatchOperationRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "请求参数错误"})
	}

	if len(req.OrderIDs) == 0 && len(req.Orders) == 0 {
		return c.Status(400).JSON(fiber.Map{"error": "请选择要操作的服务单"})
	}

	versionMap := make(map[int64]int)
	orderIDs := req.OrderIDs

	if len(req.Orders) > 0 {
		orderIDs = make([]int64, 0, len(req.Orders))
		for _, item := range req.Orders {
			orderIDs = append(orderIDs, item.ID)
			versionMap[item.ID] = item.Version
		}
	}

	allowedActions := map[string]map[string]bool{
		"教务老师": {
			"submit_verification": true,
			"correct":             true,
		},
		"班主任": {
			"verify_pass":     true,
			"verify_exception": true,
			"return":          true,
		},
		"校区校长": {
			"principal_pass":      true,
			"principal_exception": true,
		},
	}

	roleActions, ok := allowedActions[user.Role]
	if !ok {
		return c.Status(403).JSON(fiber.Map{"error": "当前角色不支持批量操作"})
	}
	if !roleActions[req.Action] {
		return c.Status(403).JSON(fiber.Map{
			"error": fmt.Sprintf("%s无权执行【%s】操作", user.Role, getActionLabel(req.Action)),
		})
	}

	if req.Action == "return" && req.ReturnReason == "" {
		return c.Status(400).JSON(fiber.Map{"error": "批量退回必须填写退回原因"})
	}
	if (req.Action == "verify_exception" || req.Action == "principal_exception") && req.ExceptionReason == "" {
		return c.Status(400).JSON(fiber.Map{"error": "批量标记异常必须填写异常原因"})
	}

	tx, err := database.DB.Begin()
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "开启事务失败"})
	}
	defer tx.Rollback()

	successCount := 0
	failCount := 0
	var errors []string

	stageCheck := map[string]string{
		"submit_verification": "登记",
		"correct":             "登记",
		"verify_pass":         "过程核验",
		"verify_exception":    "过程核验",
		"return":              "过程核验",
		"principal_pass":      "复核归档",
		"principal_exception": "复核归档",
	}

	expectedStage := stageCheck[req.Action]

	for _, orderID := range orderIDs {
		var order models.ServiceOrder
		var currentStage, status string
		var dbVersion int
		var isOverdue, isMissingMaterials, isReturned int

		err := tx.QueryRow(
			`SELECT id, order_no, student_id, status, current_stage, created_by, version,
			 evidence, exception_reason, is_overdue, is_missing_materials, is_returned, return_reason
			 FROM service_orders WHERE id = ?`,
			orderID,
		).Scan(&order.ID, &order.OrderNo, &order.StudentID, &status, &currentStage,
			&order.CreatedBy, &dbVersion, &order.Evidence, &order.ExceptionReason,
			&isOverdue, &isMissingMaterials, &isReturned, &order.ReturnReason)

		if err != nil {
			failCount++
			errors = append(errors, fmt.Sprintf("服务单%d: 不存在", orderID))
			continue
		}

		order.CurrentStage = currentStage
		order.Status = status
		order.Version = dbVersion
		order.IsOverdue = isOverdue == 1
		order.IsMissingMaterials = isMissingMaterials == 1
		order.IsReturned = isReturned == 1

		expectedVersion, hasVersion := versionMap[orderID]
		if hasVersion && dbVersion != expectedVersion {
			failCount++
			errors = append(errors, fmt.Sprintf("服务单%s: 并发冲突，版本号不匹配(期望v%d，实际v%d)，检测到并发写入冲突", order.OrderNo, expectedVersion, dbVersion))
			continue
		}

		if req.Action == "correct" && !order.IsReturned {
			failCount++
			errors = append(errors, fmt.Sprintf("服务单%s: 非退回状态，无法执行补正操作", order.OrderNo))
			continue
		}

		if order.CurrentStage != expectedStage {
			failCount++
			errors = append(errors, fmt.Sprintf("服务单%s: 阶段不匹配(期望%s，实际%s)，跳过执行", order.OrderNo, expectedStage, order.CurrentStage))
			continue
		}

		var updateErr error
		var historyAction, newStatus, newStage, historyEvidence, historyRemark, historyException string

		switch req.Action {
		case "submit_verification":
			newStage = "过程核验"
			newStatus = order.Status
			historyAction = "批量提交核验"
			historyEvidence = req.Evidence
			historyRemark = req.Remark
			_, updateErr = tx.Exec(
				`UPDATE service_orders SET current_stage = ?, evidence = COALESCE(NULLIF(?, ''), evidence),
				 version = version + 1, updated_at = ? WHERE id = ?`,
				newStage, req.Evidence, time.Now(), orderID,
			)

		case "correct":
			newStage = "过程核验"
			newStatus = "待确认"
			historyAction = "批量补正后重提"
			historyEvidence = req.Evidence
			historyRemark = req.Remark
			_, updateErr = tx.Exec(
				`UPDATE service_orders SET current_stage = ?, status = ?, is_returned = 0, return_reason = '',
				 evidence = COALESCE(NULLIF(?, ''), evidence), version = version + 1, updated_at = ? WHERE id = ?`,
				newStage, newStatus, req.Evidence, time.Now(), orderID,
			)

		case "verify_pass":
			newStage = "复核归档"
			newStatus = order.Status
			historyAction = "批量核验通过"
			historyEvidence = req.Evidence
			historyRemark = req.Remark
			_, updateErr = tx.Exec(
				`UPDATE service_orders SET current_stage = ?, evidence = COALESCE(NULLIF(?, ''), evidence),
				 version = version + 1, updated_at = ? WHERE id = ?`,
				newStage, req.Evidence, time.Now(), orderID,
			)

		case "verify_exception":
			newStage = "过程核验"
			newStatus = "异常"
			historyAction = "批量标记异常"
			historyEvidence = req.Evidence
			historyRemark = req.Remark
			historyException = req.ExceptionReason
			_, updateErr = tx.Exec(
				`UPDATE service_orders SET status = ?, current_stage = ?,
				 evidence = COALESCE(NULLIF(?, ''), evidence),
				 exception_reason = COALESCE(NULLIF(?, ''), exception_reason),
				 is_missing_materials = 1,
				 version = version + 1, updated_at = ? WHERE id = ?`,
				newStatus, newStage, req.Evidence, req.ExceptionReason, time.Now(), orderID,
			)

		case "return":
			newStage = "登记"
			newStatus = "待确认"
			historyAction = "批量退回补正"
			historyEvidence = req.Evidence
			historyRemark = req.Remark
			historyException = req.ExceptionReason
			_, updateErr = tx.Exec(
				`UPDATE service_orders SET current_stage = ?, status = ?, is_returned = 1,
				 return_reason = COALESCE(NULLIF(?, ''), return_reason),
				 evidence = COALESCE(NULLIF(?, ''), evidence),
				 exception_reason = COALESCE(NULLIF(?, ''), exception_reason),
				 version = version + 1, updated_at = ? WHERE id = ?`,
				newStage, newStatus, req.ReturnReason, req.Evidence, req.ExceptionReason, time.Now(), orderID,
			)

		case "principal_pass":
			newStage = "复核归档"
			newStatus = "已复查"
			historyAction = "批量校长复核通过"
			historyEvidence = req.Evidence
			historyRemark = req.Remark
			_, updateErr = tx.Exec(
				`UPDATE service_orders SET status = ?, principal_reviewed = 1,
				 evidence = COALESCE(NULLIF(?, ''), evidence),
				 version = version + 1, updated_at = ? WHERE id = ?`,
				newStatus, req.Evidence, time.Now(), orderID,
			)

		case "principal_exception":
			newStage = "复核归档"
			newStatus = "异常"
			historyAction = "批量校长标记异常"
			historyEvidence = req.Evidence
			historyRemark = req.Remark
			historyException = req.ExceptionReason
			_, updateErr = tx.Exec(
				`UPDATE service_orders SET status = ?, principal_reviewed = 1,
				 evidence = COALESCE(NULLIF(?, ''), evidence),
				 exception_reason = COALESCE(NULLIF(?, ''), exception_reason),
				 version = version + 1, updated_at = ? WHERE id = ?`,
				newStatus, req.Evidence, req.ExceptionReason, time.Now(), orderID,
			)
		}

		if updateErr != nil {
			failCount++
			errors = append(errors, fmt.Sprintf("服务单%s: 更新失败 - %v", order.OrderNo, updateErr))
			continue
		}

		_, historyErr := tx.Exec(
			`INSERT INTO service_order_histories 
			(order_id, action, operator_id, operator_role, status_before, status_after,
			 stage_before, stage_after, evidence, remark, exception_reason, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			orderID, historyAction, user.ID, user.Role,
			order.Status, newStatus, order.CurrentStage, newStage,
			historyEvidence, historyRemark, historyException, time.Now(),
		)
		if historyErr != nil {
			failCount++
			errors = append(errors, fmt.Sprintf("服务单%s: 历史记录失败 - %v", order.OrderNo, historyErr))
			continue
		}

		successCount++
	}

	if err := tx.Commit(); err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "提交事务失败: " + err.Error()})
	}

	return c.JSON(fiber.Map{
		"message":       fmt.Sprintf("批量操作完成：成功%d条，失败%d条", successCount, failCount),
		"action":        req.Action,
		"action_label":  getActionLabel(req.Action),
		"operator":      user.Name,
		"operator_role": user.Role,
		"success_count": successCount,
		"fail_count":    failCount,
		"errors":        errors,
	})
}

func getActionLabel(action string) string {
	labels := map[string]string{
		"submit_verification": "提交核验",
		"correct":             "补正后重提",
		"verify_pass":         "核验通过",
		"verify_exception":    "标记异常",
		"return":              "退回补正",
		"principal_pass":      "校长复核通过",
		"principal_exception": "校长标记异常",
	}
	if label, ok := labels[action]; ok {
		return label
	}
	return action
}

func GetOrderHistories(c *fiber.Ctx) error {
	orderID := c.Params("id")

	query := `SELECT h.id, h.order_id, h.action, h.operator_id, u.name as operator_name,
		h.operator_role, h.status_before, h.status_after, h.stage_before, h.stage_after,
		h.evidence, h.remark, h.exception_reason, h.created_at
		FROM service_order_histories h
		LEFT JOIN users u ON h.operator_id = u.id
		WHERE h.order_id = ?
		ORDER BY h.created_at ASC, h.id ASC`

	rows, err := database.DB.Query(query, orderID)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "数据库错误"})
	}
	defer rows.Close()

	var histories []models.ServiceOrderHistory
	for rows.Next() {
		var h models.ServiceOrderHistory
		var operatorName sql.NullString
		err := rows.Scan(&h.ID, &h.OrderID, &h.Action, &h.OperatorID, &operatorName,
			&h.OperatorRole, &h.StatusBefore, &h.StatusAfter, &h.StageBefore, &h.StageAfter,
			&h.Evidence, &h.Remark, &h.ExceptionReason, &h.CreatedAt)
		if err != nil {
			continue
		}
		if operatorName.Valid {
			h.OperatorName = operatorName.String
		}
		histories = append(histories, h)
	}

	return c.JSON(histories)
}

func getOrderByID(id string) (*models.ServiceOrder, error) {
	var o models.ServiceOrder
	var isOverdue, isMissingMaterials, isReturned int

	err := database.DB.QueryRow(
		`SELECT id, order_no, student_id, status, current_stage, created_by, version,
		 evidence, exception_reason, is_overdue, is_missing_materials, is_returned, return_reason
		 FROM service_orders WHERE id = ?`,
		id,
	).Scan(&o.ID, &o.OrderNo, &o.StudentID, &o.Status, &o.CurrentStage,
		&o.CreatedBy, &o.Version, &o.Evidence, &o.ExceptionReason,
		&isOverdue, &isMissingMaterials, &isReturned, &o.ReturnReason)

	if err != nil {
		return nil, err
	}

	o.IsOverdue = isOverdue == 1
	o.IsMissingMaterials = isMissingMaterials == 1
	o.IsReturned = isReturned == 1

	return &o, nil
}

func checkVersion(id string) int {
	var version int
	database.DB.QueryRow("SELECT version FROM service_orders WHERE id = ?", id).Scan(&version)
	return version
}

func addHistory(orderID int64, action string, operatorID int64, operatorRole string,
	statusBefore, statusAfter, stageBefore, stageAfter, evidence, remark, exceptionReason string) {
	database.DB.Exec(
		`INSERT INTO service_order_histories 
		(order_id, action, operator_id, operator_role, status_before, status_after,
		 stage_before, stage_after, evidence, remark, exception_reason, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		orderID, action, operatorID, operatorRole,
		statusBefore, statusAfter, stageBefore, stageAfter,
		evidence, remark, exceptionReason, time.Now(),
	)
}
