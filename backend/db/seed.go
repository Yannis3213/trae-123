package db

import (
	"database/sql"
	"log"
	"time"
)

func SeedData(db *sql.DB) error {
	var count int
	err := db.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		log.Println("Seed data already exists, skipping...")
		return nil
	}

	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	users := []struct {
		username, password, role, displayName string
	}{
		{"agent01", "agent123", "agent", "客服坐席-张敏"},
		{"supervisor01", "super123", "supervisor", "安检主管-李强"},
		{"manager01", "manager123", "manager", "运营负责人-王芳"},
	}

	userIDs := make(map[string]int64)
	for _, u := range users {
		res, err := tx.Exec(
			"INSERT INTO users (username, password, role, display_name) VALUES (?, ?, ?, ?)",
			u.username, u.password, u.role, u.displayName,
		)
		if err != nil {
			return err
		}
		id, _ := res.LastInsertId()
		userIDs[u.username] = id
	}

	now := time.Now().Format("2006-01-02 15:04:05")
	sevenDaysAgo := time.Now().AddDate(0, 0, -7).Format("2006-01-02 15:04:05")

	orders := []struct {
		orderNo, reporterName, reporterPhone, reporterAddress, reportTime, urgency, description, source, importBatchID, status string
		assignedAgentID, assignedSupervisorID, confirmedManagerID                                                                int64
		dispatchTime, processTime, callbackTime, correctionReason, exceptionReason                                              string
		isOverdue, evidenceMissing                                                                                              int
	}{
		{
			orderNo: "RQ20240001", reporterName: "张伟", reporterPhone: "13800138001",
			reporterAddress: "朝阳区建国路88号院3栋501", reportTime: now, urgency: "normal",
			description: "厨房燃气灶具连接管老化，有轻微燃气味，需要更换", source: "online",
			status: "待审核", assignedAgentID: userIDs["agent01"],
		},
		{
			orderNo: "RQ20240002", reporterName: "王建囯", reporterPhone: "13800138002",
			reporterAddress: "海淀区中关村大街32号1栋203", reportTime: now, urgency: "normal",
			description: "燃气表显示异常，读数与实际用气量不符", source: "import",
			importBatchID: "BATCH001", status: "待审核", assignedAgentID: userIDs["agent01"],
			evidenceMissing: 1,
		},
		{
			orderNo: "RQ20240003", reporterName: "李明", reporterPhone: "13800138003",
			reporterAddress: "西城区金融街19号富凯大厦B座1201", reportTime: sevenDaysAgo, urgency: "urgent",
			description: "楼道燃气管道接口处检测到泄漏，需紧急处理", source: "online",
			status: "待审核", assignedAgentID: userIDs["agent01"], isOverdue: 1,
		},
		{
			orderNo: "RQ20240004", reporterName: "赵红", reporterPhone: "13800138004",
			reporterAddress: "东城区东直门内大街78号4单元602", reportTime: now, urgency: "normal",
			description: "室内燃气阀门关闭不严，有漏气现象", source: "import",
			importBatchID: "BATCH001", status: "待审核", assignedAgentID: userIDs["agent01"],
			correctionReason: "现场照片缺失，请补充后重新提交",
		},
	}

	orderIDs := make(map[string]int64)
	for _, o := range orders {
		res, err := tx.Exec(
			`INSERT INTO repair_orders (order_no, reporter_name, reporter_phone, reporter_address, report_time, urgency, description, source, import_batch_id, status, assigned_agent_id, assigned_supervisor_id, confirmed_manager_id, dispatch_time, process_time, callback_time, correction_reason, exception_reason, is_overdue, evidence_missing) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			o.orderNo, o.reporterName, o.reporterPhone, o.reporterAddress, o.reportTime, o.urgency, o.description, o.source, o.importBatchID, o.status, o.assignedAgentID, o.assignedSupervisorID, o.confirmedManagerID, o.dispatchTime, o.processTime, o.callbackTime, o.correctionReason, o.exceptionReason, o.isOverdue, o.evidenceMissing,
		)
		if err != nil {
			return err
		}
		id, _ := res.LastInsertId()
		orderIDs[o.orderNo] = id
	}

	_, err = tx.Exec(
		`INSERT INTO import_diffs (order_id, field_name, online_value, import_value) VALUES (?, ?, ?, ?)`,
		orderIDs["RQ20240002"], "reporter_name", "王建国", "王建囯",
	)
	if err != nil {
		return err
	}

	_, err = tx.Exec(
		`INSERT INTO import_diffs (order_id, field_name, online_value, import_value) VALUES (?, ?, ?, ?)`,
		orderIDs["RQ20240002"], "reporter_phone", "13800138002", "13800138020",
	)
	if err != nil {
		return err
	}

	_, err = tx.Exec(
		`INSERT INTO repair_order_history (order_id, from_status, to_status, operator_id, operator_role, action, reason) VALUES (?, ?, ?, ?, ?, ?, ?)`,
		orderIDs["RQ20240004"], "待审核", "待审核", userIDs["supervisor01"], "supervisor", "退回补正", "现场照片缺失，请补充后重新提交",
	)
	if err != nil {
		return err
	}

	notifications := []struct {
		userID int64
		orderID int64
		typ, message string
	}{
		{userIDs["supervisor01"], orderIDs["RQ20240001"], "new_order", "新工单 RQ20240001 需要审核"},
		{userIDs["supervisor01"], orderIDs["RQ20240002"], "evidence_missing", "工单 RQ20240002 证据缺失，需要补充"},
		{userIDs["supervisor01"], orderIDs["RQ20240003"], "overdue", "工单 RQ20240003 已逾期，请尽快处理"},
		{userIDs["agent01"], orderIDs["RQ20240004"], "returned", "工单 RQ20240004 已被退回，原因：现场照片缺失，请补充后重新提交"},
	}

	for _, n := range notifications {
		_, err := tx.Exec(
			"INSERT INTO notifications (user_id, order_id, type, message) VALUES (?, ?, ?, ?)",
			n.userID, n.orderID, n.typ, n.message,
		)
		if err != nil {
			return err
		}
	}

	if err := tx.Commit(); err != nil {
		return err
	}

	log.Println("Seed data inserted successfully")
	return nil
}
