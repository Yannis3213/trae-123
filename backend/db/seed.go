package db

import (
	"crypto/sha256"
	"fmt"
	"log"
	"time"
)

func simpleHash(password string) string {
	h := sha256.Sum256([]byte(password))
	return fmt.Sprintf("%x", h)
}

func SeedData() {
	var count int
	DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if count > 0 {
		log.Println("Seed data already exists, skipping")
		return
	}

	now := time.Now()

	users := []struct {
		username, password, role, displayName string
	}{
		{"cs01", "123456", "customer_service", "客服坐席-张三"},
		{"sp01", "123456", "safety_supervisor", "安检主管-李四"},
		{"om01", "123456", "operations_manager", "运营负责人-王五"},
	}
	for _, u := range users {
		_, err := DB.Exec(
			"INSERT INTO users (username, password_hash, role, display_name) VALUES (?, ?, ?, ?)",
			u.username, simpleHash(u.password), u.role, u.displayName,
		)
		if err != nil {
			log.Printf("Failed to seed user %s: %v", u.username, err)
		}
	}

	normalDeadline := now.Add(15 * 24 * time.Hour)
	overdueDeadline := now.Add(-3 * 24 * time.Hour)
	approachingDeadline := now.Add(3 * 24 * time.Hour)
	returnedDeadline := now.Add(10 * 24 * time.Hour)

	seedApplication("王明", "13800138001", "幸福小区1号楼302室", "天然气", "pending_dispatch", nil, 1, &normalDeadline, now)
	app2ID := seedApplication("李芳", "13800138002", "阳光花园5栋101室", "液化气", "processing", intPtr(2), 1, &approachingDeadline, now.Add(-2*24*time.Hour))
	app3ID := seedApplication("赵强", "13800138003", "翠湖苑3单元502室", "天然气", "processing", intPtr(2), 2, &overdueDeadline, now.Add(-7*24*time.Hour))
	app4ID := seedApplication("陈静", "13800138004", "金桥社区8号楼201室", "液化气", "returned", nil, 3, &returnedDeadline, now.Add(-5*24*time.Hour))
	app5ID := seedApplication("刘洋", "13800138005", "东方明珠2号楼1503室", "天然气", "returned", nil, 4, &returnedDeadline, now.Add(-4*24*time.Hour))
	app6ID := seedApplication("周婷", "13800138006", "星河湾6栋305室", "液化气", "processing", intPtr(2), 5, &normalDeadline, now.Add(-3*24*time.Hour))
	_ = seedApplication("吴凯", "13800138007", "锦绣家园9号楼701室", "天然气", "pending_dispatch", nil, 1, &normalDeadline, now.Add(-1*24*time.Hour))
	app8ID := seedApplication("郑丽", "13800138008", "翡翠城3栋202室", "液化气", "returned", nil, 6, &returnedDeadline, now.Add(-6*24*time.Hour))

	seedAttachment(app2ID, "document_verification", "李芳-证件审核.pdf", "身份证和房产证已审核", now.Add(-1*24*time.Hour))

	seedAttachment(app3ID, "document_verification", "赵强-证件审核.pdf", "身份证和房产证已审核", now.Add(-5*24*time.Hour))

	seedAttachment(app4ID, "gas_opening", "陈静-开户凭证.pdf", "燃气开户凭证", now.Add(-4*24*time.Hour))
	seedAttachment(app4ID, "document_verification", "陈静-证件审核.pdf", "身份证和房产证已审核", now.Add(-4*24*time.Hour))
	seedAttachment(app4ID, "ignition_appointment", "陈静-点火预约.pdf", "点火预约确认", now.Add(-4*24*time.Hour))

	seedAttachment(app5ID, "document_verification", "刘洋-证件审核.pdf", "身份证和房产证已审核", now.Add(-3*24*time.Hour))

	seedAttachment(app6ID, "gas_opening", "周婷-开户凭证.pdf", "燃气开户凭证", now.Add(-2*24*time.Hour))
	seedAttachment(app6ID, "document_verification", "周婷-证件审核.pdf", "身份证和房产证已审核", now.Add(-2*24*time.Hour))

	seedAttachment(app8ID, "gas_opening", "郑丽-开户凭证.pdf", "燃气开户凭证", now.Add(-5*24*time.Hour))

	seedProcessingRecord(app2ID, 2, "受理处理", "normal", "开始处理开户申请", 1, now.Add(-2*24*time.Hour))
	seedProcessingRecord(app3ID, 2, "受理处理", "normal", "开始处理开户申请", 1, now.Add(-7*24*time.Hour))
	seedProcessingRecord(app3ID, 2, "提交审核", "overdue", "已超期", 2, now.Add(-1*24*time.Hour))
	seedProcessingRecord(app4ID, 2, "受理处理", "normal", "开始处理", 1, now.Add(-4*24*time.Hour))
	seedProcessingRecord(app4ID, 3, "审核退回", "returned", "材料有误，需重新提交", 2, now.Add(-3*24*time.Hour))
	seedProcessingRecord(app5ID, 2, "受理处理", "normal", "开始处理", 1, now.Add(-4*24*time.Hour))
	seedProcessingRecord(app5ID, 2, "资料审核", "missing_materials", "缺少燃气开户凭证", 2, now.Add(-3*24*time.Hour))
	seedProcessingRecord(app5ID, 1, "补正提交", "normal", "已补充燃气开户凭证", 3, now.Add(-2*24*time.Hour))
	seedProcessingRecord(app5ID, 2, "受理处理", "normal", "补正后重新处理", 4, now.Add(-2*24*time.Hour))
	seedProcessingRecord(app5ID, 2, "资料审核", "missing_materials", "缺少点火预约凭证", 5, now.Add(-1*24*time.Hour))
	seedProcessingRecord(app6ID, 2, "受理处理", "normal", "开始处理", 1, now.Add(-3*24*time.Hour))
	seedProcessingRecord(app6ID, 2, "批量标记缺料", "missing_materials", "缺少点火预约凭证", 2, now.Add(-2*24*time.Hour))
	seedProcessingRecord(app6ID, 1, "补正提交", "normal", "已补充所有凭证", 3, now.Add(-1*24*time.Hour))
	seedProcessingRecord(app6ID, 2, "受理处理", "normal", "补正后重新处理", 4, now.Add(-1*24*time.Hour))
	seedProcessingRecord(app6ID, 2, "提交审核", "normal", "处理完成", 5, now)
	seedProcessingRecord(app8ID, 2, "受理处理", "normal", "开始处理", 1, now.Add(-6*24*time.Hour))
	seedProcessingRecord(app8ID, 2, "批量标记缺料", "missing_materials", "缺少资料核验凭证", 2, now.Add(-5*24*time.Hour))
	seedProcessingRecord(app8ID, 1, "补正提交", "normal", "已补充证件审核", 3, now.Add(-4*24*time.Hour))
	seedProcessingRecord(app8ID, 2, "受理处理", "normal", "补正后处理", 4, now.Add(-4*24*time.Hour))
	seedProcessingRecord(app8ID, 3, "审核退回", "returned", "材料信息不符，需重新核实", 5, now.Add(-3*24*time.Hour))

	seedAuditNote(app4ID, 3, "材料中身份证信息与申请表不一致，请核实后重新提交", now.Add(-3*24*time.Hour))
	seedAuditNote(app5ID, 2, "缺少燃气开户凭证，请补充后再提交", now.Add(-3*24*time.Hour))
	seedAuditNote(app5ID, 1, "已补充燃气开户凭证，申请重新处理", now.Add(-2*24*time.Hour))
	seedAuditNote(app5ID, 2, "仍缺少点火预约凭证，请继续补充", now.Add(-1*24*time.Hour))
	seedAuditNote(app6ID, 2, "批量处理时标记缺料，缺少点火预约凭证", now.Add(-2*24*time.Hour))
	seedAuditNote(app6ID, 1, "已补充所有凭证，申请重新处理", now.Add(-1*24*time.Hour))
	seedAuditNote(app8ID, 2, "批量处理时标记缺料，缺少资料核验凭证", now.Add(-5*24*time.Hour))
	seedAuditNote(app8ID, 1, "已补充证件审核材料", now.Add(-4*24*time.Hour))
	seedAuditNote(app8ID, 3, "身份证地址与房产证地址不符，请用户确认", now.Add(-3*24*time.Hour))

	seedExceptionLog(app2ID, "missing_materials", "缺少燃气开户凭证(gas_opening)，无法推进审核", 2, now.Add(-1*24*time.Hour))
	seedExceptionLog(app3ID, "overdue", "处理超时，超过规定期限3天", 2, now.Add(-1*24*time.Hour))
	seedExceptionLog(app4ID, "returned", "材料有误，身份证信息与申请表不一致", 3, now.Add(-3*24*time.Hour))
	seedExceptionLog(app5ID, "missing_materials", "缺少凭证: gas_opening", 2, now.Add(-3*24*time.Hour))
	seedExceptionLog(app5ID, "missing_materials", "缺少凭证: ignition_appointment", 2, now.Add(-1*24*time.Hour))
	seedExceptionLog(app6ID, "missing_materials", "批量处理标记：缺少点火预约凭证", 2, now.Add(-2*24*time.Hour))
	seedExceptionLog(app8ID, "missing_materials", "批量处理标记：缺少资料核验凭证", 2, now.Add(-5*24*time.Hour))
	seedExceptionLog(app8ID, "returned", "材料信息不符：身份证地址与房产证地址不一致", 3, now.Add(-3*24*time.Hour))

	log.Println("Seed data inserted successfully")
}

func seedApplication(name, phone, address, gasType, status string, handlerID *int, version int, deadline *time.Time, createdAt time.Time) int64 {
	now := time.Now()
	res, err := DB.Exec(
		"INSERT INTO applications (applicant_name, applicant_phone, address, gas_type, status, current_handler_id, version, deadline, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
		name, phone, address, gasType, status, handlerID, version, deadline, createdAt, now,
	)
	if err != nil {
		log.Printf("Failed to seed application %s: %v", name, err)
		return 0
	}
	id, _ := res.LastInsertId()
	return id
}

func seedAttachment(appID int64, evidenceType, fileName, desc string, uploadedAt time.Time) {
	_, err := DB.Exec(
		"INSERT INTO attachments (application_id, evidence_type, file_name, description, uploaded_at) VALUES (?, ?, ?, ?, ?)",
		appID, evidenceType, fileName, desc, uploadedAt,
	)
	if err != nil {
		log.Printf("Failed to seed attachment: %v", err)
	}
}

func seedProcessingRecord(appID int64, handlerID int, action, result, notes string, version int, createdAt time.Time) {
	_, err := DB.Exec(
		"INSERT INTO processing_records (application_id, handler_id, action, result, notes, version, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
		appID, handlerID, action, result, notes, version, createdAt,
	)
	if err != nil {
		log.Printf("Failed to seed processing record: %v", err)
	}
}

func seedAuditNote(appID int64, operatorID int, content string, createdAt time.Time) {
	_, err := DB.Exec(
		"INSERT INTO audit_notes (application_id, operator_id, content, created_at) VALUES (?, ?, ?, ?)",
		appID, operatorID, content, createdAt,
	)
	if err != nil {
		log.Printf("Failed to seed audit note: %v", err)
	}
}

func seedExceptionLog(appID int64, logType, reason string, operatorID int, createdAt time.Time) {
	_, err := DB.Exec(
		"INSERT INTO exception_logs (application_id, type, reason, operator_id, created_at) VALUES (?, ?, ?, ?, ?)",
		appID, logType, reason, operatorID, createdAt,
	)
	if err != nil {
		log.Printf("Failed to seed exception log: %v", err)
	}
}

func intPtr(i int) *int {
	return &i
}
