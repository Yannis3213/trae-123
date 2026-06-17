package seed

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"time"
)

type seedForm struct {
	formNo            string
	studentName       string
	studentPhone      string
	courseName        string
	courseDate        string
	status            string
	currentHandler    string
	version           int
	createdBy         string
	expireDate        string
	isOverdue         int
	signInStatus      string
	certificateStatus string
	remark            string
	evidence          string
	abnormalReason    string
}

func SeedData(db *sql.DB) error {
	var userCount int
	db.QueryRow("SELECT COUNT(*) FROM users").Scan(&userCount)
	if userCount > 0 {
		log.Println("Seed data already exists, skipping...")
		return nil
	}

	log.Println("Seeding initial data...")

	if err := seedUsers(db); err != nil {
		return err
	}

	if err := seedEnrollmentForms(db); err != nil {
		return err
	}

	log.Println("Seed data completed successfully")
	return nil
}

func seedUsers(db *sql.DB) error {
	users := []struct {
		username string
		password string
		role     string
		name     string
	}{
		{"registrar", "123456", "registrar", "王顾问"},
		{"auditor", "123456", "auditor", "李运营"},
		{"manager", "123456", "manager", "张经理"},
	}

	for _, u := range users {
		_, err := db.Exec(
			"INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)",
			u.username, u.password, u.role, u.name,
		)
		if err != nil {
			return fmt.Errorf("failed to seed user %s: %w", u.username, err)
		}
	}

	log.Println("Users seeded successfully")
	return nil
}

func seedEnrollmentForms(db *sql.DB) error {
	today := time.Now()

	registrarName := "王顾问"
	registrarID := int64(1)
	auditorName := "李运营"
	auditorID := int64(2)
	managerName := "张经理"
	managerID := int64(3)

	// 表单1：草稿状态 - 待补正（被讲师运营退回）
	form1 := seedForm{
		formNo:            "BM202401150001",
		studentName:       "张三",
		studentPhone:      "13800138001",
		courseName:        "企业管理培训课程",
		courseDate:        "2025-03-01",
		status:            "draft",
		currentHandler:    registrarName,
		version:           3,
		createdBy:         registrarName,
		expireDate:        today.AddDate(0, 0, 10).Format("2006-01-02"),
		isOverdue:         0,
		signInStatus:      "in_progress",
		certificateStatus: "not_issued",
		remark:            "被退回补正，需要补充学员身份证明材料",
		evidence:          "身份证照片待补充",
		abnormalReason:    "缺少身份证明材料，请补充后重新提交",
	}
	id1 := insertForm(db, form1, today.AddDate(0, 0, -10))
	saveVersion(db, id1, 1, form1, registrarName, today.AddDate(0, 0, -10))
	addAuditLog(db, id1, registrarID, registrarName, "create", "", "draft", "创建报名单", today.AddDate(0, 0, -10))

	form1V2 := form1
	form1V2.version = 2
	form1V2.remark = "初次提交，材料基本齐全"
	form1V2.evidence = "报名表、身份证照片"
	saveVersion(db, id1, 2, form1V2, registrarName, today.AddDate(0, 0, -8))
	addAuditLog(db, id1, registrarID, registrarName, "submit", "draft", "pending_review",
		fmt.Sprintf("提交审核，转交%s处理", auditorName), today.AddDate(0, 0, -8))

	form1V3 := form1
	form1V3.version = 3
	form1V3.status = "draft"
	form1V3.currentHandler = registrarName
	form1V3.abnormalReason = "缺少身份证明材料，请补充后重新提交"
	saveVersion(db, id1, 3, form1V3, auditorName, today.AddDate(0, 0, -3))
	addAuditLog(db, id1, auditorID, auditorName, "reject", "pending_review", "draft",
		"退回补正：缺少身份证明材料，请补充后重新提交", today.AddDate(0, 0, -3))

	// 表单2：待复核 - 在讲师运营手里（课程顾问刚提交，临期）
	form2 := seedForm{
		formNo:            "BM202401160002",
		studentName:       "李四",
		studentPhone:      "13800138002",
		courseName:        "销售技巧提升培训",
		courseDate:        "2025-03-15",
		status:            "pending_review",
		currentHandler:    auditorName,
		version:           2,
		createdBy:         registrarName,
		expireDate:        today.AddDate(0, 0, 5).Format("2006-01-02"),
		isOverdue:         0,
		signInStatus:      "not_started",
		certificateStatus: "not_issued",
		remark:            "材料齐全，等待讲师运营办理",
		evidence:          "身份证、学历证明、报名表",
		abnormalReason:    "",
	}
	id2 := insertForm(db, form2, today.AddDate(0, 0, -7))
	saveVersion(db, id2, 1, form2, registrarName, today.AddDate(0, 0, -7))
	addAuditLog(db, id2, registrarID, registrarName, "create", "", "draft", "创建报名单", today.AddDate(0, 0, -7))

	form2V2 := form2
	form2V2.version = 2
	form2V2.status = "pending_review"
	form2V2.currentHandler = auditorName
	saveVersion(db, id2, 2, form2V2, registrarName, today.AddDate(0, 0, -5))
	addAuditLog(db, id2, registrarID, registrarName, "submit", "draft", "pending_review",
		fmt.Sprintf("提交审核，转交%s处理", auditorName), today.AddDate(0, 0, -5))

	// 表单3：待复核 - 在项目经理手里（讲师运营已办理，逾期）
	form3 := seedForm{
		formNo:            "BM202401100003",
		studentName:       "王五",
		studentPhone:      "13800138003",
		courseName:        "团队建设培训营",
		courseDate:        "2025-02-20",
		status:            "pending_review",
		currentHandler:    managerName,
		version:           3,
		createdBy:         registrarName,
		expireDate:        today.AddDate(0, 0, -5).Format("2006-01-02"),
		isOverdue:         1,
		signInStatus:      "completed",
		certificateStatus: "not_issued",
		remark:            "讲师运营已办理通过，等待经理归档",
		evidence:          "完整报名材料+签到记录",
		abnormalReason:    "",
	}
	id3 := insertForm(db, form3, today.AddDate(0, 0, -20))
	saveVersion(db, id3, 1, form3, registrarName, today.AddDate(0, 0, -20))
	addAuditLog(db, id3, registrarID, registrarName, "create", "", "draft", "创建报名单", today.AddDate(0, 0, -20))

	form3V2 := form3
	form3V2.version = 2
	form3V2.status = "pending_review"
	form3V2.currentHandler = auditorName
	saveVersion(db, id3, 2, form3V2, registrarName, today.AddDate(0, 0, -18))
	addAuditLog(db, id3, registrarID, registrarName, "submit", "draft", "pending_review",
		fmt.Sprintf("提交审核，转交%s处理", auditorName), today.AddDate(0, 0, -18))

	form3V3 := form3
	form3V3.version = 3
	form3V3.status = "pending_review"
	form3V3.currentHandler = managerName
	form3V3.remark = "讲师运营已办理通过，等待经理归档"
	saveVersion(db, id3, 3, form3V3, auditorName, today.AddDate(0, 0, -12))
	addAuditLog(db, id3, auditorID, auditorName, "approve", "pending_review", "pending_review",
		fmt.Sprintf("办理通过，转交%s复核归档", managerName), today.AddDate(0, 0, -12))

	// 表单4：已归档 - 完整链路（课程顾问→讲师运营→项目经理）
	form4 := seedForm{
		formNo:            "BM202401050004",
		studentName:       "赵六",
		studentPhone:      "13800138004",
		courseName:        "领导力发展课程",
		courseDate:        "2025-01-10",
		status:            "archived",
		currentHandler:    "",
		version:           4,
		createdBy:         registrarName,
		expireDate:        today.AddDate(0, 0, -30).Format("2006-01-02"),
		isOverdue:         0,
		signInStatus:      "completed",
		certificateStatus: "issued",
		remark:            "培训已完成，证书已发放",
		evidence:          "完整材料+结业证书+签到记录",
		abnormalReason:    "",
	}
	id4 := insertForm(db, form4, today.AddDate(0, 0, -45))
	saveVersion(db, id4, 1, form4, registrarName, today.AddDate(0, 0, -45))
	addAuditLog(db, id4, registrarID, registrarName, "create", "", "draft", "创建报名单", today.AddDate(0, 0, -45))

	form4V2 := form4
	form4V2.version = 2
	form4V2.status = "pending_review"
	form4V2.currentHandler = auditorName
	saveVersion(db, id4, 2, form4V2, registrarName, today.AddDate(0, 0, -42))
	addAuditLog(db, id4, registrarID, registrarName, "submit", "draft", "pending_review",
		fmt.Sprintf("提交审核，转交%s处理", auditorName), today.AddDate(0, 0, -42))

	form4V3 := form4
	form4V3.version = 3
	form4V3.status = "pending_review"
	form4V3.currentHandler = managerName
	form4V3.remark = "材料审核通过，转项目经理归档"
	saveVersion(db, id4, 3, form4V3, auditorName, today.AddDate(0, 0, -38))
	addAuditLog(db, id4, auditorID, auditorName, "approve", "pending_review", "pending_review",
		fmt.Sprintf("办理通过，转交%s复核归档", managerName), today.AddDate(0, 0, -38))

	form4V4 := form4
	form4V4.version = 4
	form4V4.status = "archived"
	form4V4.currentHandler = ""
	form4V4.remark = "培训已完成，证书已发放"
	saveVersion(db, id4, 4, form4V4, managerName, today.AddDate(0, 0, -30))
	addAuditLog(db, id4, managerID, managerName, "archive", "pending_review", "archived",
		"归档完成，证书已发放", today.AddDate(0, 0, -30))

	log.Println("Enrollment forms seeded successfully")
	return nil
}

func insertForm(db *sql.DB, f seedForm, createdAt time.Time) int64 {
	result, err := db.Exec(`
		INSERT INTO enrollment_forms 
		(form_no, student_name, student_phone, course_name, course_date, status, 
		 current_handler, version, created_by, created_at, updated_at, 
		 expire_date, is_overdue, sign_in_status, certificate_status, remark, evidence, abnormal_reason)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		f.formNo, f.studentName, f.studentPhone, f.courseName, f.courseDate, f.status,
		f.currentHandler, f.version, f.createdBy, createdAt, createdAt,
		f.expireDate, f.isOverdue, f.signInStatus, f.certificateStatus, f.remark, f.evidence, f.abnormalReason,
	)
	if err != nil {
		log.Printf("Failed to insert form %s: %v", f.formNo, err)
		return 0
	}
	id, _ := result.LastInsertId()
	return id
}

func saveVersion(db *sql.DB, formID int64, version int, f seedForm, createdBy string, createdAt time.Time) {
	snapshot := map[string]interface{}{
		"id":                formID,
		"formNo":            f.formNo,
		"studentName":       f.studentName,
		"studentPhone":      f.studentPhone,
		"courseName":        f.courseName,
		"courseDate":        f.courseDate,
		"status":            f.status,
		"currentHandler":    f.currentHandler,
		"version":           version,
		"createdBy":         f.createdBy,
		"expireDate":        f.expireDate,
		"isOverdue":         f.isOverdue,
		"signInStatus":      f.signInStatus,
		"certificateStatus": f.certificateStatus,
		"remark":            f.remark,
		"evidence":          f.evidence,
		"abnormalReason":    f.abnormalReason,
	}
	snapshotJSON, _ := json.Marshal(snapshot)

	_, err := db.Exec(
		"INSERT INTO form_versions (form_id, version, snapshot_json, created_by, created_at) VALUES (?, ?, ?, ?, ?)",
		formID, version, string(snapshotJSON), createdBy, createdAt,
	)
	if err != nil {
		log.Printf("Failed to save version for form %d: %v", formID, err)
	}
}

func addAuditLog(db *sql.DB, formID int64, operatorID int64, operatorName string, action string, oldStatus string, newStatus string, remark string, createdAt time.Time) {
	_, err := db.Exec(`
		INSERT INTO audit_logs (form_id, operator_id, operator_name, action, old_status, new_status, remark, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`, formID, operatorID, operatorName, action, oldStatus, newStatus, remark, createdAt)
	if err != nil {
		log.Printf("Failed to add audit log for form %d: %v", formID, err)
	}
}
