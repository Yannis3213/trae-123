package database

import (
	"log"

	"golang.org/x/crypto/bcrypt"
)

func seedData() {
	seedUsers()
	seedWorkOrders()
	seedImportBatches()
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

func seedImportBatches() {
	seedBatch001()
	seedBatch002()
}

func seedBatch001() {
	tx, err := DB.Begin()
	if err != nil {
		return
	}
	defer tx.Rollback()

	_, err = tx.Exec(`
		INSERT OR IGNORE INTO import_batches (id, batch_no, source, total_count, success_count, fail_count, imported_by, remarks)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`, "batch-001", "BATCHSEED001", "线下台账导入", 2, 2, 0, "user-001", "历史数据迁移批次")
	if err != nil {
		log.Printf("Error seeding batch-001: %v", err)
		return
	}

	_, _ = tx.Exec(`
		INSERT OR IGNORE INTO work_orders (
			id, order_no, status, version, is_overdue, is_timeout, due_date,
			customer_name, customer_phone, customer_address,
			report_source, report_content, leak_type, leak_location,
			report_by, report_verified, current_handler,
			batch_id
		) VALUES (?, ?, 'pending_review', 1, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'user-002', ?)
	`, "wo-seed-001", "WO-SEED-001", "2024-06-15 18:00:00",
		"张三", "13900139001", "朝阳区建国路88号",
		"线下台账导入", "主管道漏水", "主管道漏损", "室外水表井",
		"user-001", "batch-001")

	_, _ = tx.Exec(`
		INSERT OR IGNORE INTO work_orders (
			id, order_no, status, version, is_overdue, is_timeout, due_date,
			customer_name, customer_phone, customer_address,
			report_source, report_content, leak_type, leak_location,
			report_by, report_verified, current_handler,
			batch_id
		) VALUES (?, ?, 'pending_review', 1, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'user-002', ?)
	`, "wo-seed-002", "WO-SEED-002", "2024-06-16 18:00:00",
		"李四", "13900139002", "海淀区中关村大街1号",
		"线下台账导入", "厨房水龙头漏水", "龙头漏水", "室内厨房",
		"user-001", "batch-001")

	_, _ = tx.Exec(`
		INSERT OR IGNORE INTO offline_ledgers (id, batch_id, ledger_no, source_system, original_data, import_diff, work_order_id)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`, "ledger-seed-001", "batch-001", "LEDGER-SEED-001", "线下台账系统",
		`{"customer":"张三","address":"朝阳区建国路88号","leakType":"主管道漏损"}`,
		"导入差异：来源系统=线下台账系统，原始数据=历史迁移数据1",
		"wo-seed-001")

	_, _ = tx.Exec(`
		INSERT OR IGNORE INTO offline_ledgers (id, batch_id, ledger_no, source_system, original_data, import_diff, work_order_id)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`, "ledger-seed-002", "batch-001", "LEDGER-SEED-002", "线下台账系统",
		`{"customer":"李四","address":"海淀区中关村大街1号","leakType":"龙头漏水"}`,
		"导入差异：来源系统=线下台账系统，原始数据=历史迁移数据2",
		"wo-seed-002")

	_, _ = tx.Exec(`UPDATE work_orders SET ledger_id = 'ledger-seed-001' WHERE id = 'wo-seed-001'`)
	_, _ = tx.Exec(`UPDATE work_orders SET ledger_id = 'ledger-seed-002' WHERE id = 'wo-seed-002'`)

	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, batch_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-batch-001-1", "batch-001", "批次导入开始：共2条数据", "user-001", "window_staff")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, work_order_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-seed-001-1", "wo-seed-001", "从批次BATCHSEED001导入创建，台账号LEDGER-SEED-001", "user-001", "window_staff")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, work_order_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-seed-002-1", "wo-seed-002", "从批次BATCHSEED001导入创建，台账号LEDGER-SEED-002", "user-001", "window_staff")
	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, batch_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-batch-001-2", "batch-001", "批次导入完成：成功2条，失败0条", "user-001", "window_staff")

	tx.Commit()
}

func seedBatch002() {
	tx, err := DB.Begin()
	if err != nil {
		return
	}
	defer tx.Rollback()

	_, err = tx.Exec(`
		INSERT OR IGNORE INTO import_batches (id, batch_no, source, total_count, success_count, fail_count, imported_by, remarks)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`, "batch-002", "BATCHSEED002", "Excel批量导入", 4, 1, 3, "user-001", "日常补录批次（含失败项：重复台账/覆盖请求/线上线下冲突）")
	if err != nil {
		log.Printf("Error seeding batch-002: %v", err)
		return
	}

	_, _ = tx.Exec(`
		INSERT OR IGNORE INTO work_orders (
			id, order_no, status, version, is_overdue, is_timeout, due_date,
			customer_name, customer_phone, customer_address,
			report_source, report_content, leak_type, leak_location,
			report_by, report_verified, current_handler,
			batch_id
		) VALUES (?, ?, 'pending_review', 1, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'user-002', ?)
	`, "wo-seed-003", "WO-SEED-003", "2024-06-17 18:00:00",
		"王五", "13900139003", "西城区金融街15号",
		"Excel批量导入", "消防栓漏水", "消防栓漏损", "室外人行道",
		"user-001", "batch-002")

	_, _ = tx.Exec(`
		INSERT OR IGNORE INTO offline_ledgers (id, batch_id, ledger_no, source_system, original_data, import_diff, work_order_id)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`, "ledger-seed-003", "batch-002", "LEDGER-SEED-003", "Excel导入",
		`{"customer":"王五","address":"西城区金融街15号","leakType":"消防栓漏损"}`,
		"导入差异：来源系统=Excel导入，原始数据=日常补录数据3",
		"wo-seed-003")

	_, _ = tx.Exec(`UPDATE work_orders SET ledger_id = 'ledger-seed-003' WHERE id = 'wo-seed-003'`)

	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, batch_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-batch-002-1", "batch-002", "批次导入开始：共4条数据", "user-001", "window_staff")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, work_order_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-seed-003-1", "wo-seed-003", "从批次BATCHSEED002导入创建，台账号LEDGER-SEED-003", "user-001", "window_staff")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO exception_reasons (id, work_order_id, batch_id, exception_type, exception_code, reason, module, handler, handler_role) VALUES (?, NULLIF(?, ''), ?, ?, ?, ?, ?, NULLIF(?, ''), ?)`,
		"exc-batch-002-1", "", "batch-002", "duplicate", "DUPLICATE_LEDGER",
		"离线台账LEDGER-SEED-001已存在，重复回填被拦截", "import", "user-001", "window_staff")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO exception_reasons (id, work_order_id, batch_id, exception_type, exception_code, reason, module, handler, handler_role) VALUES (?, NULLIF(?, ''), ?, ?, ?, ?, ?, NULLIF(?, ''), ?)`,
		"exc-batch-002-2", "", "batch-002", "import_conflict", "OVERWRITE_BLOCKED",
		"覆盖请求被拦截：不允许覆盖已有数据", "import", "user-001", "window_staff")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO exception_reasons (id, work_order_id, batch_id, exception_type, exception_code, reason, module, handler, handler_role) VALUES (?, NULLIF(?, ''), ?, ?, ?, ?, ?, NULLIF(?, ''), ?)`,
		"exc-batch-002-3", "", "batch-002", "online_offline_conflict", "ONLINE_OFFLINE_CONFLICT",
		"工单号WO-SEED-001已存在，线上线下冲突被拦截（关联工单wo-seed-001）", "import", "user-001", "window_staff")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, batch_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-batch-002-2", "batch-002", "批次导入失败：台账号LEDGER-SEED-001重复回填被拦截", "user-001", "window_staff")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, batch_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-batch-002-3", "batch-002", "覆盖请求被拦截：不允许覆盖已有数据", "user-001", "window_staff")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, batch_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-batch-002-4", "batch-002", "批次导入失败：工单号WO-SEED-001线上线下冲突，已存在于工单wo-seed-001", "user-001", "window_staff")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, batch_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-batch-002-5", "batch-002", "批次导入完成：成功1条，失败3条", "user-001", "window_staff")

	_, _ = tx.Exec(`INSERT OR IGNORE INTO import_failed_items (id, batch_id, ledger_no, order_no, source_system, original_data, error_code, reason, retry_status, retry_count)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		"fail-seed-001", "batch-002", "LEDGER-SEED-001", "WO-SEED-001-NEW", "线下台账系统",
		`{"customer":"张三","address":"朝阳区建国路88号","leakType":"主管道漏损","customerName":"张三","customerPhone":"13900139001","customerAddress":"朝阳区建国路88号","reportSource":"线下台账","reportContent":"主管道漏水","leakType":"主管道漏损","leakLocation":"室外水表井"}`,
		"DUPLICATE_LEDGER", "离线台账LEDGER-SEED-001已存在，重复回填被拦截", "pending", 0)

	_, _ = tx.Exec(`INSERT OR IGNORE INTO import_failed_items (id, batch_id, ledger_no, order_no, source_system, original_data, error_code, reason, retry_status, retry_count)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		"fail-seed-002", "batch-002", "LEDGER-SEED-001-FORCE", "WO-SEED-001-FORCE", "Excel导入",
		`{"customer":"张三","address":"朝阳区建国路88号","leakType":"主管道漏损","overwrite=true":"1","customerName":"张三","customerPhone":"13900139001","customerAddress":"朝阳区建国路88号","reportSource":"Excel导入","reportContent":"主管道漏水","leakType":"主管道漏损","leakLocation":"室外水表井"}`,
		"OVERWRITE_BLOCKED", "覆盖请求被拦截：不允许覆盖已有数据", "pending", 0)

	_, _ = tx.Exec(`INSERT OR IGNORE INTO import_failed_items (id, batch_id, ledger_no, order_no, source_system, original_data, error_code, reason, retry_status, retry_count)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		"fail-seed-003", "batch-002", "LEDGER-SEED-CONFLICT-001", "WO-SEED-001", "线上工单系统",
		`{"customer":"陈先生","address":"朝阳区建国路88号","leakType":"主管道漏损","customerName":"陈先生","customerPhone":"13800138001","customerAddress":"朝阳区建国路88号","reportSource":"线上报漏","reportContent":"主管道漏水","leakType":"主管道漏损","leakLocation":"室外水表井"}`,
		"ONLINE_OFFLINE_CONFLICT", "工单号WO-SEED-001已存在，线上线下冲突被拦截（关联工单wo-seed-001）", "pending", 0)

	_, _ = tx.Exec(`INSERT OR IGNORE INTO audit_notes (id, batch_id, note, operator, operator_role) VALUES (?, ?, ?, ?, ?)`,
		"audit-batch-002-6", "batch-002", "已记录3条失败明细：DUPLICATE_LEDGER、OVERWRITE_BLOCKED、ONLINE_OFFLINE_CONFLICT，含台账号、工单号、来源系统、原始数据、错误码及重试状态", "user-001", "window_staff")

	tx.Commit()
}
