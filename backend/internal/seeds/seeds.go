package seeds

import (
	"database/sql"
	"log"
	"time"

	"golang.org/x/crypto/bcrypt"
)

func hashPassword(password string) string {
	hashed, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		log.Fatal(err)
	}
	return string(hashed)
}

func Seed(db *sql.DB) {
	seedUsers(db)
	seedApplications(db)
	seedOperationLogs(db)
	log.Println("Seed data inserted successfully")
}

func seedUsers(db *sql.DB) {
	users := []struct {
		username   string
		password   string
		name       string
		role       string
		department string
	}{
		{"registrar1", "123456", "李护理员", "registrar", "护理部"},
		{"auditor1", "123456", "王护士长", "auditor", "护理部"},
		{"reviewer1", "123456", "张院区主任", "review_director", "院务部"},
	}

	for _, u := range users {
		var count int
		err := db.QueryRow("SELECT COUNT(*) FROM users WHERE username = ?", u.username).Scan(&count)
		if err != nil {
			log.Fatal(err)
		}
		if count > 0 {
			continue
		}

		_, err = db.Exec(
			"INSERT INTO users (username, password, name, role, department, created_at) VALUES (?, ?, ?, ?, ?, ?)",
			u.username, hashPassword(u.password), u.name, u.role, u.department, time.Now(),
		)
		if err != nil {
			log.Fatal(err)
		}
	}
	log.Println("Users seeded")
}

func seedApplications(db *sql.DB) {
	var count int
	err := db.QueryRow("SELECT COUNT(*) FROM visit_applications").Scan(&count)
	if err != nil {
		log.Fatal(err)
	}
	if count > 0 {
		log.Println("Applications already exist, skipping seed")
		return
	}

	today := time.Now()

	type appSeed struct {
		applicationNo    string
		elderName        string
		elderRoomNo      string
		visitorName      string
		visitorRelation  string
		visitorPhone     string
		visitDate        string
		visitTimeSlot    string
		status           string
		applicationType  string
		businessLine     string
		evidence         string
		exceptionReason  string
		correctionNote   string
		handledCompleted int
		handledAt        *string
		createdBy        int
		createdByName    string
		handlerID        *int
		handlerName      *string
		reviewerID       *int
		reviewerName     *string
		dueDate          string
		warningLevel     string
		createdAt        time.Time
		updatedAt        time.Time
	}

	t1 := today.AddDate(0, 0, -2).Format("2006-01-02 15:04:05")
	t2 := today.AddDate(0, 0, -1).Format("2006-01-02 10:30:00")
	t7 := today.AddDate(0, 0, -5).Format("2006-01-02 09:00:00")

	applications := []appSeed{
		{
			"TS202606001", "张爷爷", "A-101", "张小明", "孙子", "13800138001",
			today.AddDate(0, 0, 3).Format("2006-01-02"), "09:00-10:00",
			"draft", "normal", "registration",
			"身份证已核验", "", "",
			0, nil,
			1, "李护理员", nil, nil, nil, nil,
			today.AddDate(0, 0, 2).Format("2006-01-02"), "low",
			today.AddDate(0, 0, -1), today.AddDate(0, 0, -1),
		},
		{
			"TS202606002", "王奶奶", "B-203", "王建国", "儿子", "13800138002",
			today.AddDate(0, 0, 5).Format("2006-01-02"), "14:00-15:00",
			"draft", "missing_docs", "registration",
			"", "缺少亲属关系证明", "",
			0, nil,
			1, "李护理员", nil, nil, nil, nil,
			today.AddDate(0, 0, 1).Format("2006-01-02"), "medium",
			today.AddDate(0, 0, -2), today.AddDate(0, 0, -1),
		},
		{
			"TS202606003", "刘爷爷", "A-105", "刘芳", "女儿", "13800138003",
			today.AddDate(0, 0, -1).Format("2006-01-02"), "10:00-11:00",
			"pending_review", "overdue", "verification",
			"身份证、户口本已核验", "申请已逾期3天，待办理", "",
			0, nil,
			1, "李护理员", intPtr(2), strPtr("王护士长"), nil, nil,
			today.AddDate(0, 0, -2).Format("2006-01-02"), "high",
			today.AddDate(0, 0, -4), today.AddDate(0, 0, -2),
		},
		{
			"TS202606004", "陈奶奶", "C-302", "陈志强", "侄子", "13800138004",
			today.AddDate(0, 0, 7).Format("2006-01-02"), "15:00-16:00",
			"draft", "correction", "registration",
			"", "", "请补充授权委托书和亲属关系证明",
			0, nil,
			1, "李护理员", nil, nil, nil, nil,
			today.AddDate(0, 0, 3).Format("2006-01-02"), "medium",
			today.AddDate(0, 0, -3), today.AddDate(0, 0, -1),
		},
		{
			"TS202606005", "赵爷爷", "A-108", "赵晓燕", "孙女", "13800138005",
			today.AddDate(0, 0, 4).Format("2006-01-02"), "09:00-10:00",
			"pending_review", "conflict", "verification",
			"身份证已核验，但与系统记录不一致", "同一时段已有其他申请，存在时间冲突，待办理", "",
			0, nil,
			1, "李护理员", intPtr(2), strPtr("王护士长"), nil, nil,
			today.AddDate(0, 0, 1).Format("2006-01-02"), "high",
			today.AddDate(0, 0, -2), today.AddDate(0, 0, -1),
		},
		{
			"TS202606006", "孙奶奶", "B-206", "孙伟", "儿子", "13800138006",
			today.AddDate(0, 0, 10).Format("2006-01-02"), "10:00-11:00",
			"pending_review", "normal", "verification",
			"身份证、户口本、健康码已全部核验", "", "",
			1, &t2,
			1, "李护理员", intPtr(2), strPtr("王护士长"), nil, nil,
			today.AddDate(0, 0, 5).Format("2006-01-02"), "low",
			today.AddDate(0, 0, -3), today.AddDate(0, 0, -1),
		},
		{
			"TS202606007", "周爷爷", "C-301", "周明", "孙子", "13800138007",
			today.AddDate(0, 0, -5).Format("2006-01-02"), "14:00-15:00",
			"archived", "normal", "review",
			"全套材料已核验归档", "", "",
			1, &t7,
			1, "李护理员", intPtr(2), strPtr("王护士长"), intPtr(3), strPtr("张院区主任"),
			today.AddDate(0, 0, -6).Format("2006-01-02"), "low",
			today.AddDate(0, 0, -8), today.AddDate(0, 0, -5),
		},
		{
			"TS202606008", "吴奶奶", "A-103", "吴丽华", "女儿", "13800138008",
			today.AddDate(0, 0, 2).Format("2006-01-02"), "15:00-16:00",
			"draft", "correction", "registration",
			"已核验身份证，缺少健康证明", "缺少72小时内健康证明", "请补充72小时内健康证明后重新提交",
			0, nil,
			1, "李护理员", nil, nil, nil, nil,
			today.AddDate(0, 0, 1).Format("2006-01-02"), "high",
			today.AddDate(0, 0, -3), today.AddDate(0, 0, -1),
		},
		{
			"TS202606009", "马爷爷", "B-201", "马丽", "外孙女", "13800138009",
			today.AddDate(0, 0, 8).Format("2006-01-02"), "09:30-10:30",
			"pending_review", "normal", "verification",
			"身份证、亲属关系证明已核验", "", "",
			1, &t1,
			1, "李护理员", intPtr(2), strPtr("王护士长"), nil, nil,
			today.AddDate(0, 0, 4).Format("2006-01-02"), "low",
			today.AddDate(0, 0, -3), today.AddDate(0, 0, -2),
		},
	}

	for _, app := range applications {
		_, err = db.Exec(`
			INSERT INTO visit_applications (
				application_no, elder_name, elder_room_no, visitor_name, visitor_relation,
				visitor_phone, visit_date, visit_time_slot, status, application_type,
				business_line, evidence, exception_reason, correction_note,
				handled_completed, handled_at,
				created_by, created_by_name, handler_id, handler_name,
				reviewer_id, reviewer_name, due_date, warning_level,
				created_at, updated_at
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`,
			app.applicationNo, app.elderName, app.elderRoomNo, app.visitorName, app.visitorRelation,
			app.visitorPhone, app.visitDate, app.visitTimeSlot, app.status, app.applicationType,
			app.businessLine, app.evidence, app.exceptionReason, app.correctionNote,
			app.handledCompleted, app.handledAt,
			app.createdBy, app.createdByName, app.handlerID, app.handlerName,
			app.reviewerID, app.reviewerName, app.dueDate, app.warningLevel,
			app.createdAt, app.updatedAt,
		)
		if err != nil {
			log.Fatal(err)
		}
	}
	log.Println("Applications seeded")
}

func seedOperationLogs(db *sql.DB) {
	var count int
	err := db.QueryRow("SELECT COUNT(*) FROM operation_logs").Scan(&count)
	if err != nil {
		log.Fatal(err)
	}
	if count > 0 {
		log.Println("Operation logs already exist, skipping seed")
		return
	}

	today := time.Now()

	type logSeed struct {
		applicationID int
		operatorID    int
		operatorName  string
		operatorRole  string
		action        string
		oldStatus     string
		newStatus     string
		remark        string
		businessLine  string
		createdAt     time.Time
	}

	logs := []logSeed{
		{1, 1, "李护理员", "registrar", "创建申请", "", "draft",
			"探视申请登记完成，材料已核验", "registration", today.AddDate(0, 0, -1)},

		{2, 1, "李护理员", "registrar", "创建申请", "", "draft",
			"探视申请登记，发现缺少亲属关系证明", "registration", today.AddDate(0, 0, -2)},

		{3, 1, "李护理员", "registrar", "创建申请", "", "draft",
			"探视申请登记完成", "registration", today.AddDate(0, 0, -5)},
		{3, 1, "李护理员", "registrar", "提交审核", "draft", "pending_review",
			"探视申请已提交审核，注意申请已接近有效期", "verification", today.AddDate(0, 0, -4)},
		{3, 2, "王护士长", "auditor", "受理审核", "pending_review", "pending_review",
			"已接收申请，正在核验材料", "verification", today.AddDate(0, 0, -3)},
		{3, 2, "王护士长", "auditor", "审核办理", "pending_review", "pending_review",
			"申请已逾期，需跟进处理，handled_completed仍为false", "verification", today.AddDate(0, 0, -2)},

		{4, 1, "李护理员", "registrar", "创建申请", "", "draft",
			"探视申请登记完成", "registration", today.AddDate(0, 0, -4)},
		{4, 1, "李护理员", "registrar", "提交审核", "draft", "pending_review",
			"首次提交审核", "verification", today.AddDate(0, 0, -3)},
		{4, 2, "王护士长", "auditor", "退回补正", "pending_review", "draft",
			"请补充授权委托书和亲属关系证明，handled_completed重置为0", "registration", today.AddDate(0, 0, -2)},
		{4, 1, "李护理员", "registrar", "补正登记", "draft", "draft",
			"已收到补正通知，待补充材料", "registration", today.AddDate(0, 0, -1)},

		{5, 1, "李护理员", "registrar", "创建申请", "", "draft",
			"探视申请登记完成", "registration", today.AddDate(0, 0, -3)},
		{5, 1, "李护理员", "registrar", "提交审核", "draft", "pending_review",
			"存在时间冲突，需审核确认", "verification", today.AddDate(0, 0, -2)},
		{5, 2, "王护士长", "auditor", "受理审核", "pending_review", "pending_review",
			"正在核实时间冲突问题", "verification", today.AddDate(0, 0, -1).Add(time.Hour)},
		{5, 2, "王护士长", "auditor", "审核办理", "pending_review", "pending_review",
			"继续核查冲突情况，handled_completed仍为false", "verification", today.AddDate(0, 0, -1)},

		{6, 1, "李护理员", "registrar", "创建申请", "", "draft",
			"探视申请登记完成", "registration", today.AddDate(0, 0, -4)},
		{6, 1, "李护理员", "registrar", "提交审核", "draft", "pending_review",
			"材料齐全，提交审核", "verification", today.AddDate(0, 0, -3)},
		{6, 2, "王护士长", "auditor", "受理审核", "pending_review", "pending_review",
			"开始核验申请材料", "verification", today.AddDate(0, 0, -2)},
		{6, 2, "王护士长", "auditor", "审核办理完成", "pending_review", "pending_review",
			"核验通过，handled_completed=true，待复核负责人归档", "verification", today.AddDate(0, 0, -1).Add(time.Hour * 10)},

		{7, 1, "李护理员", "registrar", "创建申请", "", "draft",
			"探视申请登记完成", "registration", today.AddDate(0, 0, -8)},
		{7, 1, "李护理员", "registrar", "提交审核", "draft", "pending_review",
			"申请材料完整", "verification", today.AddDate(0, 0, -7)},
		{7, 2, "王护士长", "auditor", "受理审核", "pending_review", "pending_review",
			"开始核验材料", "verification", today.AddDate(0, 0, -7)},
		{7, 2, "王护士长", "auditor", "审核办理完成", "pending_review", "pending_review",
			"核验通过，handled_completed=true，提交复核", "verification", today.AddDate(0, 0, -6)},
		{7, 3, "张院区主任", "review_director", "复核归档", "pending_review", "archived",
			"复核通过，已归档", "review", today.AddDate(0, 0, -5)},

		{8, 1, "李护理员", "registrar", "创建申请", "", "draft",
			"探视申请登记完成", "registration", today.AddDate(0, 0, -5)},
		{8, 1, "李护理员", "registrar", "提交审核", "draft", "pending_review",
			"缺少健康证明，已备注", "verification", today.AddDate(0, 0, -3)},
		{8, 2, "王护士长", "auditor", "退回补正", "pending_review", "draft",
			"请补充72小时内健康证明后重新提交，handled_completed重置为0", "registration", today.AddDate(0, 0, -2)},
		{8, 1, "李护理员", "registrar", "补正登记", "draft", "draft",
			"已收到补正通知，待补充健康证明", "registration", today.AddDate(0, 0, -1)},

		{9, 1, "李护理员", "registrar", "创建申请", "", "draft",
			"探视申请登记完成", "registration", today.AddDate(0, 0, -5)},
		{9, 1, "李护理员", "registrar", "提交审核", "draft", "pending_review",
			"材料齐全，提交审核", "verification", today.AddDate(0, 0, -4)},
		{9, 2, "王护士长", "auditor", "受理审核", "pending_review", "pending_review",
			"开始核验材料", "verification", today.AddDate(0, 0, -3)},
		{9, 2, "王护士长", "auditor", "审核办理完成", "pending_review", "pending_review",
			"核验通过，handled_completed=true，待复核负责人归档", "verification", today.AddDate(0, 0, -2)},
	}

	for _, logItem := range logs {
		_, err = db.Exec(`
			INSERT INTO operation_logs (
				application_id, operator_id, operator_name, operator_role,
				action, old_status, new_status, remark, business_line, created_at
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`,
			logItem.applicationID, logItem.operatorID, logItem.operatorName, logItem.operatorRole,
			logItem.action, logItem.oldStatus, logItem.newStatus, logItem.remark,
			logItem.businessLine, logItem.createdAt,
		)
		if err != nil {
			log.Fatal(err)
		}
	}
	log.Println("Operation logs seeded")
}

func intPtr(i int) *int {
	return &i
}

func strPtr(s string) *string {
	return &s
}
