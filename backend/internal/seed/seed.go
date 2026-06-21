package seed

import (
	"database/sql"
	"fmt"
	"log"
	"time"

	"golang.org/x/crypto/bcrypt"
)

func SeedData(db *sql.DB) {
	var count int
	db.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if count > 0 {
		log.Println("Seed data already exists, skipping...")
		return
	}

	log.Println("Seeding database...")

	seedUsers(db)
	seedStudents(db)
	seedCourseSchedules(db)
	seedAfterClassFeedbacks(db)
	seedServiceOrders(db)
	seedServiceOrderHistories(db)

	log.Println("Seed data completed!")
}

func hashPassword(password string) string {
	hash, _ := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	return string(hash)
}

func seedUsers(db *sql.DB) {
	users := []struct {
		username string
		password string
		role     string
		name     string
	}{
		{"jiaowu01", "123456", "教务老师", "王教务"},
		{"banzhuren01", "123456", "班主任", "李班主任"},
		{"xiaozhang01", "123456", "校区校长", "张校长"},
		{"jiaowu02", "123456", "教务老师", "赵教务"},
		{"banzhuren02", "123456", "班主任", "刘班主任"},
	}

	for _, u := range users {
		_, err := db.Exec(
			"INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)",
			u.username, hashPassword(u.password), u.role, u.name,
		)
		if err != nil {
			log.Printf("Error seeding user %s: %v", u.username, err)
		}
	}
}

func seedStudents(db *sql.DB) {
	students := []struct {
		name       string
		studentNo  string
		grade      string
		phone      string
		parentName string
	}{
		{"张三", "S2024001", "高一", "13800138001", "张父"},
		{"李四", "S2024002", "高一", "13800138002", "李母"},
		{"王五", "S2024003", "高二", "13800138003", "王父"},
		{"赵六", "S2024004", "高二", "13800138004", "赵母"},
		{"钱七", "S2024005", "高三", "13800138005", "钱父"},
		{"孙八", "S2024006", "高三", "13800138006", "孙母"},
		{"周九", "S2024007", "高一", "13800138007", "周父"},
		{"吴十", "S2024008", "高二", "13800138008", "吴母"},
	}

	for _, s := range students {
		_, err := db.Exec(
			"INSERT INTO students (name, student_no, grade, phone, parent_name) VALUES (?, ?, ?, ?, ?)",
			s.name, s.studentNo, s.grade, s.phone, s.parentName,
		)
		if err != nil {
			log.Printf("Error seeding student %s: %v", s.name, err)
		}
	}
}

func seedCourseSchedules(db *sql.DB) {
	schedules := []struct {
		courseName string
		studentID  int
		teacher    string
		classTime  string
		classroom  string
		status     string
	}{
		{"数学培优班", 1, "陈老师", "周一 09:00-11:00", "A101", "正常"},
		{"英语提高班", 1, "林老师", "周二 14:00-16:00", "B202", "正常"},
		{"物理精英班", 2, "黄老师", "周三 09:00-11:00", "A102", "正常"},
		{"化学基础班", 2, "许老师", "周四 14:00-16:00", "B203", "正常"},
		{"数学培优班", 3, "陈老师", "周一 09:00-11:00", "A101", "正常"},
		{"语文写作班", 3, "何老师", "周五 10:00-12:00", "C301", "正常"},
		{"英语提高班", 4, "林老师", "周六 09:00-11:00", "B202", "正常"},
		{"物理精英班", 5, "黄老师", "周日 09:00-11:00", "A102", "正常"},
	}

	for _, s := range schedules {
		_, err := db.Exec(
			"INSERT INTO course_schedules (course_name, student_id, teacher, class_time, classroom, status) VALUES (?, ?, ?, ?, ?, ?)",
			s.courseName, s.studentID, s.teacher, s.classTime, s.classroom, s.status,
		)
		if err != nil {
			log.Printf("Error seeding schedule: %v", err)
		}
	}
}

func seedAfterClassFeedbacks(db *sql.DB) {
	feedbacks := []struct {
		scheduleID   int
		studentID    int
		content      string
		verifyStatus string
		verifiedBy   int
		verifiedAt   string
	}{
		{1, 1, "本节课学生表现良好，作业完成质量高", "已核验", 2, "2024-03-01 15:00:00"},
		{2, 1, "学生英语听力需要加强练习", "待核验", 0, ""},
		{3, 2, "物理实验操作规范，理解透彻", "已核验", 2, "2024-03-02 16:00:00"},
		{4, 2, "化学方程式配平还需要练习", "异常", 2, "2024-03-03 10:00:00"},
		{5, 3, "数学思维活跃，解题方法多样", "已核验", 2, "2024-03-04 14:00:00"},
		{6, 3, "作文结构清晰，但论据不够充分", "待核验", 0, ""},
		{7, 4, "英语口语流利，发音标准", "待核验", 0, ""},
		{8, 5, "物理概念掌握扎实", "已核验", 2, "2024-03-05 12:00:00"},
	}

	for _, f := range feedbacks {
		var err error
		if f.verifiedBy > 0 {
			_, err = db.Exec(
				"INSERT INTO after_class_feedbacks (schedule_id, student_id, content, verify_status, verified_by, verified_at) VALUES (?, ?, ?, ?, ?, ?)",
				f.scheduleID, f.studentID, f.content, f.verifyStatus, f.verifiedBy, f.verifiedAt,
			)
		} else {
			_, err = db.Exec(
				"INSERT INTO after_class_feedbacks (schedule_id, student_id, content, verify_status) VALUES (?, ?, ?, ?)",
				f.scheduleID, f.studentID, f.content, f.verifyStatus,
			)
		}
		if err != nil {
			log.Printf("Error seeding feedback: %v", err)
		}
	}
}

func seedServiceOrders(db *sql.DB) {
	now := time.Now()
	overdueTime := now.AddDate(0, 0, -15)

	orders := []struct {
		orderNo            string
		studentID          int
		typ                string
		description        string
		status             string
		currentStage       string
		createdBy          int
		assignedTo         int
		principalReviewed  bool
		evidence           string
		exceptionReason    string
		isOverdue          bool
		isMissingMaterials bool
		isReturned         bool
		returnReason       string
		version            int
		createdAt          time.Time
	}{
		{
			orderNo: "SO20240301001", studentID: 1,
			typ: "课程调课申请", description: "学生张三因生病请假，申请将周一数学课调到周三",
			status: "待确认", currentStage: "登记",
			createdBy: 1, assignedTo: 2, principalReviewed: false,
			evidence: "家长请假短信截图",
			isOverdue: false, isMissingMaterials: false, isReturned: false,
			version: 1, createdAt: now.AddDate(0, 0, -1),
		},
		{
			orderNo: "SO20240301002", studentID: 2,
			typ: "退费申请", description: "学生李四因转学，申请退还剩余课程费用",
			status: "异常", currentStage: "过程核验",
			createdBy: 1, assignedTo: 2, principalReviewed: false,
			evidence: "转学证明材料", exceptionReason: "缺少家长签字确认函",
			isOverdue: false, isMissingMaterials: true, isReturned: false,
			version: 1, createdAt: now.AddDate(0, 0, -3),
		},
		{
			orderNo: "SO20240215003", studentID: 3,
			typ: "补课安排", description: "学生王五因参加比赛缺课，需安排补课",
			status: "待确认", currentStage: "过程核验",
			createdBy: 1, assignedTo: 2, principalReviewed: false,
			evidence: "比赛获奖证书",
			isOverdue: true, isMissingMaterials: false, isReturned: false,
			version: 1, createdAt: overdueTime,
		},
		{
			orderNo: "SO20240220004", studentID: 4,
			typ: "课程投诉", description: "家长投诉英语老师上课态度问题",
			status: "待确认", currentStage: "登记",
			createdBy: 1, assignedTo: 2, principalReviewed: false,
			evidence: "投诉录音",
			isOverdue: false, isMissingMaterials: false, isReturned: true,
			returnReason: "投诉证据不足，需要补充详细时间地点",
			version: 3, createdAt: now.AddDate(0, 0, -7),
		},
		{
			orderNo: "SO20240301005", studentID: 5,
			typ: "转班申请", description: "学生钱七申请从基础班转到提高班",
			status: "已复查", currentStage: "复核归档",
			createdBy: 1, assignedTo: 2, principalReviewed: true,
			evidence: "入学测试成绩单",
			isOverdue: false, isMissingMaterials: false, isReturned: false,
			version: 3, createdAt: now.AddDate(0, 0, -10),
		},
		{
			orderNo: "SO20240302006", studentID: 6,
			typ: "休学申请", description: "学生孙八因健康原因申请休学一学期",
			status: "待确认", currentStage: "登记",
			createdBy: 4, assignedTo: 5, principalReviewed: false,
			evidence: "医院诊断证明",
			isOverdue: false, isMissingMaterials: false, isReturned: false,
			version: 1, createdAt: now.AddDate(0, 0, -2),
		},
		{
			orderNo: "SO20240225007", studentID: 7,
			typ: "教材补发", description: "学生周九教材丢失，申请补发",
			status: "已复查", currentStage: "复核归档",
			createdBy: 4, assignedTo: 5, principalReviewed: true,
			evidence: "补发申请单",
			isOverdue: false, isMissingMaterials: false, isReturned: false,
			version: 2, createdAt: now.AddDate(0, 0, -12),
		},
		{
			orderNo: "SO20240303008", studentID: 8,
			typ: "成绩复核", description: "学生吴十对月考成绩有异议，申请复核",
			status: "异常", currentStage: "过程核验",
			createdBy: 1, assignedTo: 2, principalReviewed: false,
			evidence: "成绩异议申请书", exceptionReason: "答题纸与登记分数不符，需要进一步核实",
			isOverdue: false, isMissingMaterials: false, isReturned: false,
			version: 3, createdAt: now.AddDate(0, 0, -1),
		},
		{
			orderNo: "SO20240304009", studentID: 1,
			typ: "课后辅导申请", description: "学生李四申请数学课后一对一辅导",
			status: "待确认", currentStage: "登记",
			createdBy: 1, assignedTo: 2, principalReviewed: false,
			evidence: "辅导申请表、家长签字确认",
			isOverdue: false, isMissingMaterials: false, isReturned: false,
			version: 1, createdAt: now.AddDate(0, 0, -1),
		},
		{
			orderNo: "SO20240304010", studentID: 2,
			typ: "退费申请", description: "学生王五因搬迁申请剩余课时退费",
			status: "待确认", currentStage: "登记",
			createdBy: 4, assignedTo: 5, principalReviewed: false,
			evidence: "退费申请单、搬家证明",
			isOverdue: false, isMissingMaterials: false, isReturned: false,
			version: 1, createdAt: now.AddDate(0, 0, -1),
		},
		{
			orderNo: "SO20240304011", studentID: 3,
			typ: "转班申请", description: "学生赵六申请从周末班转到平日晚班",
			status: "待确认", currentStage: "过程核验",
			createdBy: 1, assignedTo: 2, principalReviewed: false,
			evidence: "转班申请单、班主任签字",
			isOverdue: false, isMissingMaterials: false, isReturned: false,
			version: 2, createdAt: now.AddDate(0, 0, -2),
		},
		{
			orderNo: "SO20240304012", studentID: 4,
			typ: "请假申请", description: "学生孙八因感冒请假两周",
			status: "待确认", currentStage: "过程核验",
			createdBy: 4, assignedTo: 5, principalReviewed: false,
			evidence: "医院诊断证明、家长请假条",
			isOverdue: false, isMissingMaterials: false, isReturned: false,
			version: 2, createdAt: now.AddDate(0, 0, -2),
		},
		{
			orderNo: "SO20240304013", studentID: 5,
			typ: "调课申请", description: "学生周九因时间冲突申请调整上课时间",
			status: "待确认", currentStage: "复核归档",
			createdBy: 1, assignedTo: 2, principalReviewed: false,
			evidence: "调课申请单、班主任审核意见",
			isOverdue: false, isMissingMaterials: false, isReturned: false,
			version: 3, createdAt: now.AddDate(0, 0, -3),
		},
		{
			orderNo: "SO20240304014", studentID: 6,
			typ: "教材领取", description: "学生吴十领取新学期教材套装",
			status: "待确认", currentStage: "复核归档",
			createdBy: 4, assignedTo: 5, principalReviewed: false,
			evidence: "教材领取登记、学生签字确认",
			isOverdue: false, isMissingMaterials: false, isReturned: false,
			version: 3, createdAt: now.AddDate(0, 0, -3),
		},
	}

	for _, o := range orders {
		principalReviewedInt := 0
		if o.principalReviewed {
			principalReviewedInt = 1
		}
		isOverdueInt := 0
		if o.isOverdue {
			isOverdueInt = 1
		}
		isMissingMaterialsInt := 0
		if o.isMissingMaterials {
			isMissingMaterialsInt = 1
		}
		isReturnedInt := 0
		if o.isReturned {
			isReturnedInt = 1
		}

		_, err := db.Exec(
			`INSERT INTO service_orders 
			(order_no, student_id, type, description, status, current_stage, 
			 created_by, assigned_to, principal_reviewed, evidence, exception_reason,
			 is_overdue, is_missing_materials, is_returned, return_reason, version,
			 created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			o.orderNo, o.studentID, o.typ, o.description, o.status, o.currentStage,
			o.createdBy, o.assignedTo, principalReviewedInt, o.evidence, o.exceptionReason,
			isOverdueInt, isMissingMaterialsInt, isReturnedInt, o.returnReason, o.version,
			o.createdAt, o.createdAt,
		)
		if err != nil {
			log.Printf("Error seeding order %s: %v", o.orderNo, err)
		}
	}
}

func seedServiceOrderHistories(db *sql.DB) {
	histories := []struct {
		orderID         int
		action          string
		operatorID      int
		operatorRole    string
		statusBefore    string
		statusAfter     string
		stageBefore     string
		stageAfter      string
		evidence        string
		remark          string
		exceptionReason string
		createdAt       string
	}{
		{
			orderID: 1, action: "登记服务单",
			operatorID: 1, operatorRole: "教务老师",
			statusBefore: "", statusAfter: "待确认",
			stageBefore: "", stageAfter: "登记",
			evidence: "家长请假短信截图", remark: "首次登记，待班主任确认",
			createdAt: "2024-03-01 09:30:00",
		},
		{
			orderID: 2, action: "登记服务单",
			operatorID: 1, operatorRole: "教务老师",
			statusBefore: "", statusAfter: "待确认",
			stageBefore: "", stageAfter: "登记",
			evidence: "转学证明材料", remark: "退费申请，材料待核验",
			createdAt: "2024-02-27 10:00:00",
		},
		{
			orderID: 2, action: "提交核验",
			operatorID: 1, operatorRole: "教务老师",
			statusBefore: "待确认", statusAfter: "待确认",
			stageBefore: "登记", stageAfter: "过程核验",
			evidence: "转学证明材料", remark: "提交班主任核验",
			createdAt: "2024-02-28 09:00:00",
		},
		{
			orderID: 2, action: "标记异常",
			operatorID: 2, operatorRole: "班主任",
			statusBefore: "待确认", statusAfter: "异常",
			stageBefore: "过程核验", stageAfter: "过程核验",
			evidence: "退费申请材料核验记录", exceptionReason: "缺少家长签字确认函，需家长到现场签字或提供授权委托书",
			remark: "材料不全，标记为缺材料异常，已电话通知家长补充材料",
			createdAt: "2024-02-29 14:30:00",
		},
		{
			orderID: 3, action: "登记服务单",
			operatorID: 1, operatorRole: "教务老师",
			statusBefore: "", statusAfter: "待确认",
			stageBefore: "", stageAfter: "登记",
			evidence: "比赛获奖证书", remark: "补课安排申请",
			createdAt: "2024-02-15 11:00:00",
		},
		{
			orderID: 3, action: "提交核验",
			operatorID: 1, operatorRole: "教务老师",
			statusBefore: "待确认", statusAfter: "待确认",
			stageBefore: "登记", stageAfter: "过程核验",
			evidence: "比赛获奖证书", remark: "提交班主任核验",
			createdAt: "2024-02-16 09:00:00",
		},
		{
			orderID: 3, action: "逾期预警",
			operatorID: 1, operatorRole: "教务老师",
			statusBefore: "待确认", statusAfter: "待确认",
			stageBefore: "过程核验", stageAfter: "过程核验",
			evidence: "系统自动检测记录、班主任未响应记录",
			exceptionReason: "服务单超过10个工作日未处理，已触发逾期预警",
			remark: "系统自动标记为逾期，已发送催办通知给班主任和校区校长",
			createdAt: "2024-03-01 08:00:00",
		},
		{
			orderID: 4, action: "登记服务单",
			operatorID: 1, operatorRole: "教务老师",
			statusBefore: "", statusAfter: "待确认",
			stageBefore: "", stageAfter: "登记",
			evidence: "投诉录音", remark: "课程投诉处理",
			createdAt: "2024-02-20 15:00:00",
		},
		{
			orderID: 4, action: "提交核验",
			operatorID: 1, operatorRole: "教务老师",
			statusBefore: "待确认", statusAfter: "待确认",
			stageBefore: "登记", stageAfter: "过程核验",
			evidence: "投诉录音", remark: "提交班主任核验",
			createdAt: "2024-02-21 09:00:00",
		},
		{
			orderID: 4, action: "退回补正",
			operatorID: 2, operatorRole: "班主任",
			statusBefore: "待确认", statusAfter: "待确认",
			stageBefore: "过程核验", stageAfter: "登记",
			evidence: "投诉内容审核记录、与家长通话录音",
			exceptionReason: "投诉证据不足，缺少具体时间、地点和涉事人员信息",
			remark: "投诉证据不足，退回教务老师补充详细时间地点和更多证据材料，已电话告知退回原因",
			createdAt: "2024-02-22 16:00:00",
		},
		{
			orderID: 5, action: "登记服务单",
			operatorID: 1, operatorRole: "教务老师",
			statusBefore: "", statusAfter: "待确认",
			stageBefore: "", stageAfter: "登记",
			evidence: "入学测试成绩单", remark: "转班申请",
			createdAt: "2024-02-19 09:00:00",
		},
		{
			orderID: 5, action: "提交核验",
			operatorID: 1, operatorRole: "教务老师",
			statusBefore: "待确认", statusAfter: "待确认",
			stageBefore: "登记", stageAfter: "过程核验",
			evidence: "入学测试成绩单", remark: "提交班主任核验",
			createdAt: "2024-02-20 10:00:00",
		},
		{
			orderID: 5, action: "核验通过",
			operatorID: 2, operatorRole: "班主任",
			statusBefore: "待确认", statusAfter: "待确认",
			stageBefore: "过程核验", stageAfter: "复核归档",
			evidence: "学生成绩单、班级出勤记录、教师评估意见",
			remark: "班主任核验通过，转班条件符合要求，提交校长复核",
			createdAt: "2024-02-22 14:00:00",
		},
		{
			orderID: 5, action: "校长复核通过",
			operatorID: 3, operatorRole: "校区校长",
			statusBefore: "待确认", statusAfter: "已复查",
			stageBefore: "复核归档", stageAfter: "复核归档",
			evidence: "校长审核签字、转班审批表",
			remark: "校长复核通过，服务单归档完成，已通知学生和家长",
			createdAt: "2024-02-25 11:00:00",
		},
		{
			orderID: 6, action: "登记服务单",
			operatorID: 4, operatorRole: "教务老师",
			statusBefore: "", statusAfter: "待确认",
			stageBefore: "", stageAfter: "登记",
			evidence: "医院诊断证明", remark: "休学申请",
			createdAt: "2024-03-02 14:00:00",
		},
		{
			orderID: 7, action: "登记服务单",
			operatorID: 4, operatorRole: "教务老师",
			statusBefore: "", statusAfter: "待确认",
			stageBefore: "", stageAfter: "登记",
			evidence: "补发申请单", remark: "教材补发申请",
			createdAt: "2024-02-15 10:00:00",
		},
		{
			orderID: 7, action: "提交核验",
			operatorID: 4, operatorRole: "教务老师",
			statusBefore: "待确认", statusAfter: "待确认",
			stageBefore: "登记", stageAfter: "过程核验",
			evidence: "补发申请单", remark: "提交班主任核验",
			createdAt: "2024-02-16 09:00:00",
		},
		{
			orderID: 7, action: "核验通过",
			operatorID: 5, operatorRole: "班主任",
			statusBefore: "待确认", statusAfter: "待确认",
			stageBefore: "过程核验", stageAfter: "复核归档",
			evidence: "学生签字确认的领用登记、教材库存记录",
			remark: "班主任核验通过，教材补发申请合理，提交校长复核",
			createdAt: "2024-02-18 15:00:00",
		},
		{
			orderID: 7, action: "校长复核通过",
			operatorID: 3, operatorRole: "校区校长",
			statusBefore: "待确认", statusAfter: "已复查",
			stageBefore: "复核归档", stageAfter: "复核归档",
			evidence: "校长审批意见、教材出库单",
			remark: "校长复核通过，教材已补发，服务单归档完成",
			createdAt: "2024-02-20 10:00:00",
		},
		{
			orderID: 8, action: "登记服务单",
			operatorID: 1, operatorRole: "教务老师",
			statusBefore: "", statusAfter: "待确认",
			stageBefore: "", stageAfter: "登记",
			evidence: "成绩异议申请书、学生答题卡照片",
			remark: "成绩复核申请，学生对数学成绩有异议",
			createdAt: "2024-03-03 10:00:00",
		},
		{
			orderID: 8, action: "提交核验",
			operatorID: 1, operatorRole: "教务老师",
			statusBefore: "待确认", statusAfter: "待确认",
			stageBefore: "登记", stageAfter: "过程核验",
			evidence: "成绩异议申请书、学生答题卡照片、原试卷",
			remark: "提交班主任核验，已调出原试卷备查",
			createdAt: "2024-03-03 14:00:00",
		},
		{
			orderID: 8, action: "标记异常",
			operatorID: 2, operatorRole: "班主任",
			statusBefore: "待确认", statusAfter: "异常",
			stageBefore: "过程核验", stageAfter: "过程核验",
			evidence: "原试卷答题卡、分数登记册、评分标准对照",
			exceptionReason: "答题纸与登记分数不符，第3大题得分计算错误，需要进一步核实评卷老师",
			remark: "发现分数不一致，已联系评卷老师重新阅卷，标记异常待核实",
			createdAt: "2024-03-04 09:30:00",
		},
		{
			orderID: 9, action: "登记服务单",
			operatorID: 1, operatorRole: "教务老师",
			statusBefore: "", statusAfter: "待确认",
			stageBefore: "", stageAfter: "登记",
			evidence: "辅导申请表、家长签字确认",
			remark: "课后辅导申请登记，等待批量提交核验",
			createdAt: "2024-03-04 10:00:00",
		},
		{
			orderID: 10, action: "登记服务单",
			operatorID: 4, operatorRole: "教务老师",
			statusBefore: "", statusAfter: "待确认",
			stageBefore: "", stageAfter: "登记",
			evidence: "退费申请单、搬家证明",
			remark: "退费申请登记，等待批量提交核验",
			createdAt: "2024-03-04 10:05:00",
		},
		{
			orderID: 11, action: "登记服务单",
			operatorID: 1, operatorRole: "教务老师",
			statusBefore: "", statusAfter: "待确认",
			stageBefore: "", stageAfter: "登记",
			evidence: "转班申请单、班主任签字",
			remark: "转班申请登记",
			createdAt: "2024-03-03 09:00:00",
		},
		{
			orderID: 11, action: "批量提交核验",
			operatorID: 1, operatorRole: "教务老师",
			statusBefore: "待确认", statusAfter: "待确认",
			stageBefore: "登记", stageAfter: "过程核验",
			evidence: "3月3日批量提交清单、转班申请材料汇总",
			remark: "3月3日批量提交12条转班、调课、请假申请，包含本条",
			createdAt: "2024-03-03 15:00:00",
		},
		{
			orderID: 12, action: "登记服务单",
			operatorID: 4, operatorRole: "教务老师",
			statusBefore: "", statusAfter: "待确认",
			stageBefore: "", stageAfter: "登记",
			evidence: "医院诊断证明、家长请假条",
			remark: "请假申请登记",
			createdAt: "2024-03-03 09:30:00",
		},
		{
			orderID: 12, action: "批量提交核验",
			operatorID: 4, operatorRole: "教务老师",
			statusBefore: "待确认", statusAfter: "待确认",
			stageBefore: "登记", stageAfter: "过程核验",
			evidence: "3月3日批量提交清单、请假诊断证明汇总",
			remark: "3月3日批量提交请假申请8条，包含本条",
			createdAt: "2024-03-03 15:30:00",
		},
		{
			orderID: 13, action: "登记服务单",
			operatorID: 1, operatorRole: "教务老师",
			statusBefore: "", statusAfter: "待确认",
			stageBefore: "", stageAfter: "登记",
			evidence: "调课申请单、班主任审核意见",
			remark: "调课申请登记",
			createdAt: "2024-03-02 09:00:00",
		},
		{
			orderID: 13, action: "批量提交核验",
			operatorID: 1, operatorRole: "教务老师",
			statusBefore: "待确认", statusAfter: "待确认",
			stageBefore: "登记", stageAfter: "过程核验",
			evidence: "3月2日调课申请批量提交清单",
			remark: "3月2日批量提交调课申请6条，包含本条",
			createdAt: "2024-03-02 16:00:00",
		},
		{
			orderID: 13, action: "批量核验通过",
			operatorID: 2, operatorRole: "班主任",
			statusBefore: "待确认", statusAfter: "待确认",
			stageBefore: "过程核验", stageAfter: "复核归档",
			evidence: "3月2日调课核验清单、教室排班确认、教师确认签字",
			remark: "3月2日批量核验10条调课、转班申请，全部通过，提交校长复核",
			createdAt: "2024-03-02 18:00:00",
		},
		{
			orderID: 14, action: "登记服务单",
			operatorID: 4, operatorRole: "教务老师",
			statusBefore: "", statusAfter: "待确认",
			stageBefore: "", stageAfter: "登记",
			evidence: "教材领取登记、学生签字确认",
			remark: "教材领取登记",
			createdAt: "2024-03-02 09:30:00",
		},
		{
			orderID: 14, action: "批量提交核验",
			operatorID: 4, operatorRole: "教务老师",
			statusBefore: "待确认", statusAfter: "待确认",
			stageBefore: "登记", stageAfter: "过程核验",
			evidence: "3月2日教材领取批量提交清单、库存核对记录",
			remark: "3月2日批量提交教材领取申请25条，包含本条",
			createdAt: "2024-03-02 14:00:00",
		},
		{
			orderID: 14, action: "批量核验通过",
			operatorID: 5, operatorRole: "班主任",
			statusBefore: "待确认", statusAfter: "待确认",
			stageBefore: "过程核验", stageAfter: "复核归档",
			evidence: "3月2日教材核验清单、班级发放确认、学生签字",
			remark: "3月2日批量核验20条教材领取，通过18条，含本条，提交校长复核",
			createdAt: "2024-03-02 17:00:00",
		},
	}

	for _, h := range histories {
		_, err := db.Exec(
			`INSERT INTO service_order_histories 
			(order_id, action, operator_id, operator_role, status_before, status_after,
			 stage_before, stage_after, evidence, remark, exception_reason, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			h.orderID, h.action, h.operatorID, h.operatorRole,
			h.statusBefore, h.statusAfter, h.stageBefore, h.stageAfter,
			h.evidence, h.remark, h.exceptionReason, h.createdAt,
		)
		if err != nil {
			log.Printf("Error seeding history for order %d: %v", h.orderID, err)
		}
	}
}

func PrintSeedInfo() {
	fmt.Println("=== K12培训机构-历史记录追溯课程服务单系统 Seed 数据说明 ===")
	fmt.Println()
	fmt.Println("【演示账号】")
	fmt.Println("  教务老师：jiaowu01 / 123456（王教务）")
	fmt.Println("          ：jiaowu02 / 123456（赵教务）")
	fmt.Println("  班主任  ：banzhuren01 / 123456（李班主任）")
	fmt.Println("          ：banzhuren02 / 123456（刘班主任）")
	fmt.Println("  校区校长：xiaozhang01 / 123456（张校长）")
	fmt.Println()
	fmt.Println("【四类演示数据】")
	fmt.Println("  1. 缺材料：服务单 SO20240301002（退费申请，缺少家长签字确认函）")
	fmt.Println("  2. 逾期：服务单 SO20240215003（补课安排，已超过15天未处理）")
	fmt.Println("  3. 退回：服务单 SO20240220004（课程投诉，证据不足被退回补正）")
	fmt.Println("  4. 并发冲突：系统通过版本号(version)机制防止覆盖写入")
	fmt.Println()
	fmt.Println("【补正入口】")
	fmt.Println("  班主任退回后，教务老师可在详情页进行补正操作")
	fmt.Println("  每次补正都会自动增加版本号并记录历史")
	fmt.Println()
}
