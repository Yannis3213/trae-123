package database

import (
	"log"

	"golang.org/x/crypto/bcrypt"
)

func seedData() {
	seedUsers()
	seedWorkOrders()
}

func hashPassword(password string) string {
	hash, _ := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	return string(hash)
}

func seedUsers() {
	users := []struct {
		id       string
		username string
		password string
		role     string
		name     string
	}{
		{"user-001", "window_staff", "123456", "window_staff", "窗口人员-张三"},
		{"user-002", "meter_supervisor", "123456", "meter_supervisor", "抄表主管-李四"},
		{"user-003", "business_manager", "123456", "business_manager", "营业经理-王五"},
	}

	for _, u := range users {
		_, err := DB.Exec(`
			INSERT OR IGNORE INTO users (id, username, password_hash, role, name)
			VALUES (?, ?, ?, ?, ?)
		`, u.id, u.username, hashPassword(u.password), u.role, u.name)
		if err != nil {
			log.Printf("Error seeding user %s: %v", u.username, err)
		}
	}
}

func seedWorkOrders() {
	seedWO001()
	seedWO002()
	seedWO003()
	seedWO004()
}

func seedWO001() {
	tx, err := DB.Begin()
	if err != nil {
		return
	}
	defer tx.Rollback()

	_, err = tx.Exec(`
		INSERT OR IGNORE INTO work_orders (
			id, order_no, status, version, is_overdue, is_timeout, due_date,
			customer_name, customer_phone, customer_address,
			report_source, report_time, report_content, leak_type, leak_location,
			report_evidence, report_by, report_verified,
			dispatch_time, dispatch_person, repair_team, repair_content,
			material_used, repair_evidence, cost_amount, dispatch_verified,
			visit_time, visit_person, visit_result, customer_satisfaction,
			visit_evidence, visit_verified,
			current_handler
		) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?, ?)
	`, "wo-001", "WO20240601001", "pending_review", 0, 0, "2024-06-15 18:00:00",
		"陈先生", "13800138001", "朝阳区建国路88号",
		"电话报漏", "主管道漏水，水表处大量涌水", "主管道漏损", "室外水表井",
		`[{"name":"漏水现场照片.jpg","url":"/uploads/wo001/leak_photo.jpg","type":"photo"},{"name":"漏水视频.mp4","url":"/uploads/wo001/leak_video.mp4","type":"video"}]`,
		"user-001", 1,
		"user-002", "抢修一组", "更换主管道阀门DN100，修复漏水点",
		"DN100阀门×1、密封垫×2、生料带×1",
		`[{"name":"维修现场照片.jpg","url":"/uploads/wo001/repair_photo.jpg","type":"photo"},{"name":"材料收据.pdf","url":"/uploads/wo001/receipt.pdf","type":"receipt"}]`,
		350.50, 1,
		"user-003", "客户确认漏水已修复，表示满意", 5,
		`[{"name":"用户签名.png","url":"/uploads/wo001/signature.png","type":"signature"},{"name":"回访录音.mp3","url":"/uploads/wo001/audio.mp3","type":"audio"}]`,
		1,
		"user-002")
	if err != nil {
		log.Printf("Error seeding wo-001: %v", err)
		return
	}

	_, _ = tx.Exec(`INSERT OR IGNORE INTO attachments (id, work_order_id, module, file_name, file_path, file_type, file_size, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		"att-001-r", "wo-001", "report", "漏水现场照片.jpg", "/uploads/wo001/leak_photo.jpg", "image/jpeg", 2048000, "user-001")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO attachments (id, work_order_id, module, file_name, file_path, file_type, file_size, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		"att-001-d", "wo-001", "dispatch", "维修现场照片.jpg", "/uploads/wo001/repair_photo.jpg", "image/jpeg", 1536000, "user-002")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO attachments (id, work_order_id, module, file_name, file_path, file_type, file_size, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		"att-001-v", "wo-001", "visit", "用户签名.png", "/uploads/wo001/signature.png", "image/png", 512000, "user-003")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO processing_records (id, work_order_id, action, module, from_status, to_status, operator, operator_role, remarks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		"rec-001-1", "wo-001", "create", "report", "", "pending_review", "user-001", "window_staff", "创建工单")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO processing_records (id, work_order_id, action, module, from_status, to_status, operator, operator_role, remarks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		"rec-001-2", "wo-001", "update_report", "report", "pending_review", "pending_review", "user-001", "window_staff", "更新报漏报修信息")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO processing_records (id, work_order_id, action, module, from_status, to_status, operator, operator_role, remarks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		"rec-001-3", "wo-001", "update_dispatch", "dispatch", "pending_review", "pending_review", "user-002", "meter_supervisor", "更新抢修派单信息")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, work_order_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-001-1", "wo-001", "工单已创建，待抄表主管审核", "user-001", "window_staff")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, work_order_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-001-2", "wo-001", "三环节材料齐全，可提交审核", "user-002", "meter_supervisor")

	tx.Commit()
}

func seedWO002() {
	tx, err := DB.Begin()
	if err != nil {
		return
	}
	defer tx.Rollback()

	_, err = tx.Exec(`
		INSERT OR IGNORE INTO work_orders (
			id, order_no, status, version, is_overdue, is_timeout, due_date,
			customer_name, customer_phone, customer_address,
			report_source, report_time, report_content, leak_type, leak_location,
			report_evidence, report_by, report_verified,
			dispatch_person, dispatch_verified,
			visit_person, visit_verified,
			current_handler
		) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?, ?, NULLIF(?,''), ?, NULLIF(?,''), ?, ?)
	`, "wo-002", "WO20240601002", "pending_review", 0, 0, "2024-06-10 18:00:00",
		"刘女士", "13800138002", "海淀区中关村大街1号",
		"线上报修", "厨房水龙头漏水", "龙头漏水", "室内厨房",
		`[{"name":"厨房漏水照片.jpg","url":"/uploads/wo002/kitchen_leak.jpg","type":"photo"}]`,
		"user-001", 1,
		"", 0,
		"", 0,
		"user-002")
	if err != nil {
		log.Printf("Error seeding wo-002: %v", err)
		return
	}

	_, _ = tx.Exec(`INSERT OR IGNORE INTO attachments (id, work_order_id, module, file_name, file_path, file_type, file_size, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		"att-002-r", "wo-002", "report", "厨房漏水照片.jpg", "/uploads/wo002/kitchen_leak.jpg", "image/jpeg", 1024000, "user-001")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO processing_records (id, work_order_id, action, module, from_status, to_status, operator, operator_role, remarks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		"rec-002-1", "wo-002", "create", "report", "", "pending_review", "user-001", "window_staff", "创建工单")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, work_order_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-002-1", "wo-002", "工单已创建，缺少抢修派单和用户回访信息", "user-001", "window_staff")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO exception_reasons (id, work_order_id, exception_type, exception_code, reason, module, handler, handler_role) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		"exc-002-1", "wo-002", "missing_evidence", "MISSING_VIDEO_EVIDENCE", "报漏报修缺少视频证据", "report", "user-002", "meter_supervisor")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO exception_reasons (id, work_order_id, exception_type, exception_code, reason, module, handler, handler_role) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		"exc-002-2", "wo-002", "missing_material", "MISSING_DISPATCH", "缺少抢修派单信息：派单人员、维修内容、材料使用明细不全", "dispatch", "user-002", "meter_supervisor")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO exception_reasons (id, work_order_id, exception_type, exception_code, reason, module, handler, handler_role) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		"exc-002-3", "wo-002", "missing_material", "MISSING_VISIT", "缺少用户回访信息：回访时间、回访结果、客户满意度不全", "visit", "user-003", "business_manager")

	tx.Commit()
}

func seedWO003() {
	tx, err := DB.Begin()
	if err != nil {
		return
	}
	defer tx.Rollback()

	_, err = tx.Exec(`
		INSERT OR IGNORE INTO work_orders (
			id, order_no, status, version, is_overdue, is_timeout, due_date,
			customer_name, customer_phone, customer_address,
			report_source, report_time, report_content, leak_type, leak_location,
			report_evidence, report_by, report_verified,
			dispatch_time, dispatch_person, repair_team, repair_content,
			material_used, repair_evidence, cost_amount, dispatch_verified,
			visit_time, visit_person, visit_result, customer_satisfaction,
			visit_evidence, visit_verified,
			current_handler
		) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?, ?)
	`, "wo-003", "WO20240601003", "pending_review", 1, 1, "2024-06-01 18:00:00",
		"王先生", "13800138003", "西城区金融街15号",
		"现场巡查", "消防栓漏水", "消防栓漏损", "室外人行道",
		`[{"name":"消防栓漏水照片.jpg","url":"/uploads/wo003/hydrant_photo.jpg","type":"photo"},{"name":"现场视频.mp4","url":"/uploads/wo003/hydrant_video.mp4","type":"video"}]`,
		"user-001", 1,
		"user-002", "抢修二组", "更换消防栓连接管，修复漏点",
		"DN80连接管×1、密封胶×1",
		`[{"name":"抢修照片.jpg","url":"/uploads/wo003/repair_photo.jpg","type":"photo"},{"name":"材料收据.pdf","url":"/uploads/wo003/receipt.pdf","type":"receipt"}]`,
		280.00, 1,
		"user-003", "已修复，客户满意", 4,
		`[{"name":"用户签名.png","url":"/uploads/wo003/signature.png","type":"signature"},{"name":"回访录音.mp3","url":"/uploads/wo003/audio.mp3","type":"audio"}]`,
		1,
		"user-002")
	if err != nil {
		log.Printf("Error seeding wo-003: %v", err)
		return
	}

	_, _ = tx.Exec(`INSERT OR IGNORE INTO attachments (id, work_order_id, module, file_name, file_path, file_type, file_size, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		"att-003-r", "wo-003", "report", "消防栓漏水照片.jpg", "/uploads/wo003/hydrant_photo.jpg", "image/jpeg", 1792000, "user-001")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO attachments (id, work_order_id, module, file_name, file_path, file_type, file_size, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		"att-003-d", "wo-003", "dispatch", "抢修照片.jpg", "/uploads/wo003/repair_photo.jpg", "image/jpeg", 1280000, "user-002")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO attachments (id, work_order_id, module, file_name, file_path, file_type, file_size, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		"att-003-v", "wo-003", "visit", "用户签名.png", "/uploads/wo003/signature.png", "image/png", 480000, "user-003")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO processing_records (id, work_order_id, action, module, from_status, to_status, operator, operator_role, remarks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		"rec-003-1", "wo-003", "create", "report", "", "pending_review", "user-001", "window_staff", "创建工单")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO processing_records (id, work_order_id, action, module, from_status, to_status, operator, operator_role, remarks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		"rec-003-2", "wo-003", "update_report", "report", "pending_review", "pending_review", "user-001", "window_staff", "更新报漏报修信息")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO processing_records (id, work_order_id, action, module, from_status, to_status, operator, operator_role, remarks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		"rec-003-3", "wo-003", "update_dispatch", "dispatch", "pending_review", "pending_review", "user-002", "meter_supervisor", "更新抢修派单信息")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO processing_records (id, work_order_id, action, module, from_status, to_status, operator, operator_role, remarks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		"rec-003-4", "wo-003", "update_visit", "visit", "pending_review", "pending_review", "user-003", "business_manager", "更新用户回访信息")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, work_order_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-003-1", "wo-003", "工单已创建，待抄表主管审核", "user-001", "window_staff")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, work_order_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-003-2", "wo-003", "抢修派单信息已更新，材料齐全", "user-002", "meter_supervisor")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, work_order_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-003-3", "wo-003", "用户回访信息已更新，但工单已超时逾期", "user-003", "business_manager")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO exception_reasons (id, work_order_id, exception_type, exception_code, reason, module, handler, handler_role) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		"exc-003-1", "wo-003", "timeout", "OVERDUE_TIMEOUT", "工单已超时未处理，超过处理时限", "batch", "user-002", "meter_supervisor")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO exception_reasons (id, work_order_id, exception_type, exception_code, reason, module, handler, handler_role) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		"exc-003-2", "wo-003", "overdue", "OVERDUE_WARNING", "工单已逾期，请尽快处理", "status", "user-002", "meter_supervisor")

	tx.Commit()
}

func seedWO004() {
	tx, err := DB.Begin()
	if err != nil {
		return
	}
	defer tx.Rollback()

	_, err = tx.Exec(`
		INSERT OR IGNORE INTO work_orders (
			id, order_no, status, version, is_overdue, is_timeout, due_date,
			customer_name, customer_phone, customer_address,
			report_source, report_time, report_content, leak_type, leak_location,
			report_evidence, report_by, report_verified,
			dispatch_person, dispatch_verified,
			visit_person, visit_verified,
			current_handler
		) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?, ?, NULLIF(?,''), ?, NULLIF(?,''), ?, ?)
	`, "wo-004", "WO20240601004", "returned", 0, 0, "2024-06-20 18:00:00",
		"赵女士", "13800138004", "东城区王府井大街100号",
		"微信报修", "卫生间管道漏水", "支管漏损", "室内卫生间",
		`[{"name":"管道漏水照片.jpg","url":"/uploads/wo004/pipe_photo.jpg","type":"photo"},{"name":"漏水视频.mp4","url":"/uploads/wo004/pipe_video.mp4","type":"video"}]`,
		"user-001", 1,
		"user-002", 0,
		"", 0,
		"user-001")
	if err != nil {
		log.Printf("Error seeding wo-004: %v", err)
		return
	}

	_, _ = tx.Exec(`INSERT OR IGNORE INTO attachments (id, work_order_id, module, file_name, file_path, file_type, file_size, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		"att-004-r", "wo-004", "report", "管道漏水照片.jpg", "/uploads/wo004/pipe_photo.jpg", "image/jpeg", 1536000, "user-001")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO processing_records (id, work_order_id, action, module, from_status, to_status, operator, operator_role, remarks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		"rec-004-1", "wo-004", "create", "report", "", "pending_review", "user-001", "window_staff", "创建工单")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO processing_records (id, work_order_id, action, module, from_status, to_status, operator, operator_role, remarks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		"rec-004-2", "wo-004", "approve", "dispatch", "pending_review", "pending_review", "user-002", "meter_supervisor", "尝试审核通过，但材料不全被拦截")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO processing_records (id, work_order_id, action, module, from_status, to_status, operator, operator_role, remarks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		"rec-004-3", "wo-004", "return", "dispatch", "pending_review", "returned", "user-002", "meter_supervisor", "退回补正：抢修派单材料不全")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, work_order_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-004-1", "wo-004", "工单已创建，待抄表主管审核", "user-001", "window_staff")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, work_order_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-004-2", "wo-004", "审核被拒绝：抢修派单信息不全，缺少维修内容和材料使用明细", "user-002", "meter_supervisor")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, work_order_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-004-3", "wo-004", "工单已退回补正，请完善抢修派单信息后重新提交", "user-002", "meter_supervisor")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO exception_reasons (id, work_order_id, exception_type, exception_code, reason, module, handler, handler_role) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		"exc-004-1", "wo-004", "status_conflict", "RETURNED_FOR_CORRECTION", "工单已被退回补正，请先完善抢修派单的材料和证据后再提交", "status", "user-001", "window_staff")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO exception_reasons (id, work_order_id, exception_type, exception_code, reason, module, handler, handler_role) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		"exc-004-2", "wo-004", "missing_material", "MISSING_DISPATCH", "缺少抢修派单信息：维修内容、材料使用明细、维修证据不全", "dispatch", "user-002", "meter_supervisor")

	tx.Commit()
}
