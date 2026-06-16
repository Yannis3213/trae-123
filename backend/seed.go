package main

import (
	"database/sql"
	"fmt"
	"log"
	"time"

	_ "github.com/mattn/go-sqlite3"
	"golang.org/x/crypto/bcrypt"
)

func hashPassword(password string) string {
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		log.Printf("hash password error: %v", err)
		return password
	}
	return string(hash)
}

func seedData() {
	var count int
	DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if count > 0 {
		log.Println("Data already seeded, skipping...")
		return
	}

	tx, err := DB.Begin()
	if err != nil {
		log.Printf("Begin tx error: %v", err)
		return
	}
	defer tx.Rollback()

	users := []struct {
		username string
		password string
		realName string
		role     string
		clinic   string
	}{
		{"admin", "admin123", "系统管理员", "admin", "总部"},
		{"clinic_mgr", "mgr123", "门店经理-李明", "clinic_manager", "朝阳门诊"},
		{"finance", "fin123", "财务-张静", "finance", "朝阳门诊"},
		{"nurse", "nurse123", "导诊护士-王芳", "nurse", "朝阳门诊"},
		{"auditor", "audit123", "审计-赵磊", "auditor", "总部"},
		{"clinic_mgr2", "mgr456", "门店经理-陈强", "clinic_manager", "海淀门诊"},
		{"nurse2", "nurse456", "导诊护士-刘丹", "nurse", "海淀门诊"},
	}

	for _, u := range users {
		_, err := tx.Exec(
			"INSERT INTO users (username, password, real_name, role, clinic) VALUES (?, ?, ?, ?, ?)",
			u.username, hashPassword(u.password), u.realName, u.role, u.clinic,
		)
		if err != nil {
			log.Printf("Insert user error: %v", err)
			return
		}
	}

	members := []struct {
		memberNo string
		name     string
		phone    string
		gender   string
		age      int
		clinic   string
		balance  float64
	}{
		{"M001", "张伟", "13800138001", "男", 35, "朝阳门诊", 5800.00},
		{"M002", "李娜", "13800138002", "女", 28, "朝阳门诊", 3200.00},
		{"M003", "王强", "13800138003", "男", 45, "朝阳门诊", 12500.00},
		{"M004", "赵敏", "13800138004", "女", 32, "海淀门诊", 6800.00},
		{"M005", "刘洋", "13800138005", "男", 40, "海淀门诊", 9500.00},
		{"M006", "陈静", "13800138006", "女", 50, "朝阳门诊", 1500.00},
		{"M007", "杨帆", "13800138007", "男", 26, "海淀门诊", 4200.00},
		{"M008", "黄丽", "13800138008", "女", 38, "朝阳门诊", 8800.00},
	}

	memberIDs := make(map[string]int64)
	for _, m := range members {
		res, err := tx.Exec(
			"INSERT INTO members (member_no, name, phone, gender, age, clinic, balance) VALUES (?, ?, ?, ?, ?, ?, ?)",
			m.memberNo, m.name, m.phone, m.gender, m.age, m.clinic, m.balance,
		)
		if err != nil {
			log.Printf("Insert member error: %v", err)
			return
		}
		id, _ := res.LastInsertId()
		memberIDs[m.memberNo] = id
	}

	statusList := []string{
		"pending_import", "pending_verify", "pending_audit",
		"pending_process", "processing", "pending_followup",
		"completed", "rejected", "conflict",
	}
	serviceTypes := []string{"储值充值", "洁牙服务", "补牙治疗", "正畸服务", "种植牙", "美白服务", "根管治疗", "儿童齿科"}
	clinics := []string{"朝阳门诊", "海淀门诊"}
	operators := []string{"导诊护士-王芳", "门店经理-李明", "财务-张静", "导诊护士-刘丹", "门店经理-陈强"}

	baseTime := time.Now()
	for i := 1; i <= 35; i++ {
		memberNo := fmt.Sprintf("M%03d", (i-1)%8+1)
		memberName := members[(i-1)%8].name
		memberID := memberIDs[memberNo]
		status := statusList[i%len(statusList)]
		serviceType := serviceTypes[i%len(serviceTypes)]
		clinic := clinics[i%2]
		amount := 500.0 + float64(i*137%5000)
		orderNo := fmt.Sprintf("SO%06d%04d", 202606, 100+i)
		responsible := operators[i%len(operators)]
		deadline := baseTime.AddDate(0, 0, (i%7)+1).Format("2006-01-02 15:04:05")

		opinions := []string{"", "请财务核对金额", "已与会员确认", "资料齐全，待审核", "需补充收费凭证"}
		remarks := []string{"", "已核验会员身份", "金额存在疑问待确认", "导诊记录完整", ""}
		processOpinion := opinions[i%len(opinions)]
		auditRemark := remarks[i%len(remarks)]

		batchNo := ""
		source := "manual"
		if i%3 == 0 {
			batchNo = fmt.Sprintf("BATCH%04d", 2026000+(i/3))
			source = "batch_import"
		}

		_, err := tx.Exec(`
			INSERT INTO service_orders 
			(order_no, member_id, member_no, member_name, clinic, service_type, amount, stored_amount, consumed_amount, 
			 status, source, import_batch_no, responsible, deadline, process_opinion, audit_remark, created_by, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`,
			orderNo, memberID, memberNo, memberName, clinic, serviceType, amount,
			float64(int(amount*0.6)), float64(int(amount*0.4)),
			status, source, batchNo, responsible, deadline, processOpinion, auditRemark,
			responsible,
			baseTime.AddDate(0, 0, -i).Format("2006-01-02 15:04:05"),
			baseTime.AddDate(0, 0, -i/2).Format("2006-01-02 15:04:05"),
		)
		if err != nil {
			log.Printf("Insert service order error: %v", err)
			return
		}

		orderID := int64(0)
		tx.QueryRow("SELECT last_insert_rowid()").Scan(&orderID)

		trackActions := [][]string{
			{"创建服务单", "imported", status},
			{"护士核验身份", "imported", "verified"},
			{"财务核对金额", "verified", "auditing"},
			{"经理审批", "auditing", "approved"},
			{"安排回访", "approved", "followup"},
			{"完成", "followup", "completed"},
		}
		maxTracks := (i % 5) + 1
		for j := 0; j < maxTracks && j < len(trackActions); j++ {
			action := trackActions[j]
			fromStatus := ""
			toStatus := ""
			if j == maxTracks-1 {
				toStatus = status
			} else {
				fromStatus = action[1]
				toStatus = action[2]
			}
			_, _ = tx.Exec(`
				INSERT INTO process_tracks (service_order_id, action, from_status, to_status, operator, operator_role, remark, created_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?)
			`,
				orderID, action[0], fromStatus, toStatus,
				operators[j%len(operators)],
				[]string{"nurse", "nurse", "finance", "clinic_manager", "nurse"}[j%5],
				fmt.Sprintf("%s已完成", action[0]),
				baseTime.AddDate(0, 0, -i+(j*2)).Format("2006-01-02 15:04:05"),
			)
		}

		// 储值记录
		if serviceType == "储值充值" {
			_, _ = tx.Exec(`
				INSERT INTO stored_value_records (service_order_id, member_id, member_no, amount, pay_method, operator, evidence_url)
				VALUES (?, ?, ?, ?, ?, ?, ?)
			`, orderID, memberID, memberNo, amount, "微信支付", responsible, fmt.Sprintf("/evidences/stored/%s.jpg", orderNo))
		}
		// 消费记录
		if i%2 == 0 {
			_, _ = tx.Exec(`
				INSERT INTO consumption_records (service_order_id, member_id, member_no, amount, service_content, doctor, operator, evidence_url)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?)
			`, orderID, memberID, memberNo, float64(int(amount*0.4)), serviceType, fmt.Sprintf("医生-%d号", (i%5)+1), responsible,
				fmt.Sprintf("/evidences/consume/%s.jpg", orderNo))
		}
		// 回访记录
		if i%3 == 0 {
			results := []string{"会员满意", "会员有疑问已解答", "需要再次回访", "会员投诉已处理"}
			types := []string{"电话回访", "微信回访", "到店回访"}
			_, _ = tx.Exec(`
				INSERT INTO followup_records (service_order_id, member_id, member_no, followup_type, content, result, next_followup, operator, evidence_url)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
			`, orderID, memberID, memberNo, types[i%3],
				fmt.Sprintf("回访内容：确认%s服务效果", serviceType),
				results[i%4],
				baseTime.AddDate(0, 0, i%15+7).Format("2006-01-02 15:04:05"),
				responsible,
				fmt.Sprintf("/evidences/followup/%s.jpg", orderNo))
		}
	}

	// 导入批次
	for b := 1; b <= 4; b++ {
		batchNo := fmt.Sprintf("BATCH%04d", 2026000+b)
		total := 10 + b*2
		success := total - b - 1
		fail := total - success
		_, _ = tx.Exec(`
			INSERT INTO import_batches (batch_no, total_count, success_count, fail_count, imported_by, status)
			VALUES (?, ?, ?, ?, ?, ?)
		`, batchNo, total, success, fail, "系统管理员", "completed")

		for f := 0; f < fail; f++ {
			reasons := []string{
				"会员编号不存在",
				"金额格式错误",
				"服务类型无效",
				"重复的订单号",
				"门店信息缺失",
				"会员手机号格式不正确",
			}
			_, _ = tx.Exec(`
				INSERT INTO import_failures (batch_no, row_index, order_no, member_no, error_reason, raw_data)
				VALUES (?, ?, ?, ?, ?, ?)
			`, batchNo, f*3+2,
				fmt.Sprintf("SO-ERR-%d-%d", b, f),
				fmt.Sprintf("M-ERR-%03d", 900+f+b*10),
				reasons[(b+f)%len(reasons)],
				fmt.Sprintf(`{"row":%d,"member_no":"M-ERR-%03d","amount":"invalid","type":"未知"}`, f*3+2, 900+f+b*10),
			)
		}
	}

	// 附件
	for a := 1; a <= 12; a++ {
		orderID := int64((a % 30) + 1)
		fileTypes := []string{"收费凭证", "病历记录", "影像资料", "签字确认单", "服务确认单"}
		_, _ = tx.Exec(`
			INSERT INTO attachments (service_order_id, file_name, file_path, file_type, file_size, uploaded_by)
			VALUES (?, ?, ?, ?, ?, ?)
		`, orderID,
			fmt.Sprintf("%s_%d.jpg", fileTypes[a%5], a),
			fmt.Sprintf("/attachments/SO%06d%04d_%d.jpg", 202606, 100+orderID, a),
			fileTypes[a%5],
			102400+a*2048,
			operators[a%len(operators)],
		)
	}

	// 批量推进失败演示数据：三类典型失败
	// 类别 1：状态冲突（同状态保留原值）
	_, _ = tx.Exec(`
		INSERT INTO batch_advance_failures
		(service_order_id, order_no, target_status, operator, operator_role, error_reason, missing_fields, correct_role, preserved, previous_status, audit_remark, reason_type, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now','-2 hours'))
	`, 3, "SO202606170003", "pending_verify", "系统管理员", "admin",
		"状态冲突，目标状态与当前状态相同，保留原值", "", "finance", 1, "pending_verify", "预检结果核对中", "status_conflict")
	_, _ = tx.Exec(`
		INSERT INTO batch_advance_failures
		(service_order_id, order_no, target_status, operator, operator_role, error_reason, missing_fields, correct_role, preserved, previous_status, audit_remark, reason_type, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now','-90 minutes'))
	`, 7, "SO202606170007", "pending_audit", "系统管理员", "admin",
		"状态冲突，目标状态与当前状态相同，保留原值", "", "clinic_manager", 1, "pending_audit", "单据已标记待审计", "status_conflict")

	// 类别 2：跨门店拒绝（门店经理/护士只能处理本门店）
	_, _ = tx.Exec(`
		INSERT INTO batch_advance_failures
		(service_order_id, order_no, target_status, operator, operator_role, error_reason, missing_fields, correct_role, preserved, previous_status, audit_remark, reason_type, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now','-80 minutes'))
	`, 1, "SO202606170001", "pending_verify", "王护士", "nurse",
		"门店限制：仅能处理[朝阳门诊]门店，该订单属于[海淀门诊]", "", "admin", 0, "pending_verify", "护士尝试跨门店操作", "clinic_restrict")
	_, _ = tx.Exec(`
		INSERT INTO batch_advance_failures
		(service_order_id, order_no, target_status, operator, operator_role, error_reason, missing_fields, correct_role, preserved, previous_status, audit_remark, reason_type, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now','-70 minutes'))
	`, 2, "SO202606170002", "pending_process", "李经理", "clinic_manager",
		"门店限制：仅能处理[朝阳门诊]门店，该订单属于[海淀门诊]", "", "admin", 0, "pending_audit", "门店经理越权操作被拦截", "clinic_restrict")

	// 类别 3：缺字段失败（缺少责任人/截止时间/处理意见）
	_, _ = tx.Exec(`
		INSERT INTO batch_advance_failures
		(service_order_id, order_no, target_status, operator, operator_role, error_reason, missing_fields, correct_role, preserved, previous_status, audit_remark, reason_type, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now','-50 minutes'))
	`, 12, "SO202606170012", "processing", "系统管理员", "admin",
		"信息不完整，无法推进", "责任人,截止时间", "nurse", 0, "pending_process", "推进前信息缺失", "missing_fields")
	_, _ = tx.Exec(`
		INSERT INTO batch_advance_failures
		(service_order_id, order_no, target_status, operator, operator_role, error_reason, missing_fields, correct_role, preserved, previous_status, audit_remark, reason_type, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now','-30 minutes'))
	`, 20, "SO202606170020", "pending_followup", "系统管理员", "admin",
		"信息不完整，无法推进", "处理意见,截止时间", "doctor", 0, "processing", "缺少医生处理意见", "missing_fields")

	// 类别 4：角色权限不足
	_, _ = tx.Exec(`
		INSERT INTO batch_advance_failures
		(service_order_id, order_no, target_status, operator, operator_role, error_reason, missing_fields, correct_role, preserved, previous_status, audit_remark, reason_type, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now','-15 minutes'))
	`, 34, "SO202606170034", "pending_process", "王护士", "nurse",
		"角色[nurse]无权从[已完成]推进到[待处理]", "", "clinic_manager", 0, "completed", "护士尝试跳过流程推进", "role_restrict")

	err = tx.Commit()
	if err != nil {
		log.Printf("Commit seed data error: %v", err)
		return
	}
	log.Println("Seed data completed successfully!")
}

func mustExec(tx *sql.Tx, sql string, args ...interface{}) {
	_, err := tx.Exec(sql, args...)
	if err != nil {
		log.Printf("SQL exec error: %v, sql: %s", err, sql)
		panic(err)
	}
}
