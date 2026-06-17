package seed

import (
	"database/sql"
	"fmt"
	"log"
	"time"
)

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

	forms := []struct {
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
		createdAt         time.Time
		updatedAt         time.Time
	}{
		{
			formNo:            "BM202401150001",
			studentName:       "张三",
			studentPhone:      "13800138001",
			courseName:        "企业管理培训课程",
			courseDate:        "2025-03-01",
			status:            "draft",
			currentHandler:    "王顾问",
			version:           2,
			createdBy:         "王顾问",
			expireDate:        today.AddDate(0, 0, 10).Format("2006-01-02"),
			isOverdue:         0,
			signInStatus:      "in_progress",
			certificateStatus: "not_issued",
			remark:            "被退回补正，需要补充学员身份证明材料",
			evidence:          "身份证照片待补充",
			abnormalReason:    "缺少身份证明材料，请补充后重新提交",
			createdAt:         today.AddDate(0, 0, -5),
			updatedAt:         today.AddDate(0, 0, -1),
		},
		{
			formNo:            "BM202401160002",
			studentName:       "李四",
			studentPhone:      "13800138002",
			courseName:        "销售技巧提升培训",
			courseDate:        "2025-03-15",
			status:            "pending_review",
			currentHandler:    "张经理",
			version:           1,
			createdBy:         "王顾问",
			expireDate:        today.AddDate(0, 0, 3).Format("2006-01-02"),
			isOverdue:         0,
			signInStatus:      "not_started",
			certificateStatus: "not_issued",
			remark:            "材料齐全，等待经理复核归档",
			evidence:          "身份证、学历证明、报名表",
			abnormalReason:    "",
			createdAt:         today.AddDate(0, 0, -3),
			updatedAt:         today.AddDate(0, 0, -2),
		},
		{
			formNo:            "BM202401100003",
			studentName:       "王五",
			studentPhone:      "13800138003",
			courseName:        "团队建设培训营",
			courseDate:        "2025-02-20",
			status:            "pending_review",
			currentHandler:    "张经理",
			version:           1,
			createdBy:         "王顾问",
			expireDate:        today.AddDate(0, 0, -5).Format("2006-01-02"),
			isOverdue:         1,
			signInStatus:      "completed",
			certificateStatus: "not_issued",
			remark:            "已逾期未处理，请尽快归档",
			evidence:          "完整报名材料",
			abnormalReason:    "",
			createdAt:         today.AddDate(0, 0, -15),
			updatedAt:         today.AddDate(0, 0, -10),
		},
		{
			formNo:            "BM202401050004",
			studentName:       "赵六",
			studentPhone:      "13800138004",
			courseName:        "领导力发展课程",
			courseDate:        "2025-01-10",
			status:            "archived",
			currentHandler:    "",
			version:           2,
			createdBy:         "王顾问",
			expireDate:        today.AddDate(0, 0, -30).Format("2006-01-02"),
			isOverdue:         0,
			signInStatus:      "completed",
			certificateStatus: "issued",
			remark:            "培训已完成，证书已发放",
			evidence:          "完整材料+结业证书",
			abnormalReason:    "",
			createdAt:         today.AddDate(0, 0, -40),
			updatedAt:         today.AddDate(0, 0, -25),
		},
	}

	for _, f := range forms {
		result, err := db.Exec(`
			INSERT INTO enrollment_forms 
			(form_no, student_name, student_phone, course_name, course_date, status, 
			 current_handler, version, created_by, created_at, updated_at, 
			 expire_date, is_overdue, sign_in_status, certificate_status, remark, evidence, abnormal_reason)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`,
			f.formNo, f.studentName, f.studentPhone, f.courseName, f.courseDate, f.status,
			f.currentHandler, f.version, f.createdBy, f.createdAt, f.updatedAt,
			f.expireDate, f.isOverdue, f.signInStatus, f.certificateStatus, f.remark, f.evidence, f.abnormalReason,
		)
		if err != nil {
			return fmt.Errorf("failed to seed form %s: %w", f.formNo, err)
		}

		formID, _ := result.LastInsertId()
		seedAuditLogs(db, formID, f.status, f.createdBy)
	}

	log.Println("Enrollment forms seeded successfully")
	return nil
}

func seedAuditLogs(db *sql.DB, formID int64, status string, createdBy string) {
	today := time.Now()

	createLog := `INSERT INTO audit_logs (form_id, operator_id, operator_name, action, old_status, new_status, remark, created_at)
		VALUES (?, ?, ?, 'create', '', 'draft', '创建报名表', ?)`
	db.Exec(createLog, formID, 1, createdBy, today.AddDate(0, 0, -5))

	if status == "pending_review" || status == "archived" {
		submitLog := `INSERT INTO audit_logs (form_id, operator_id, operator_name, action, old_status, new_status, remark, created_at)
			VALUES (?, ?, ?, 'submit', 'draft', 'pending_review', '提交审核', ?)`
		db.Exec(submitLog, formID, 1, createdBy, today.AddDate(0, 0, -3))
	}

	if status == "archived" {
		archiveLog := `INSERT INTO audit_logs (form_id, operator_id, operator_name, action, old_status, new_status, remark, created_at)
			VALUES (?, ?, ?, 'archive', 'pending_review', 'archived', '归档完成', ?)`
		db.Exec(archiveLog, formID, 3, "张经理", today.AddDate(0, 0, -25))
	}

	if status == "draft" {
		rejectLog := `INSERT INTO audit_logs (form_id, operator_id, operator_name, action, old_status, new_status, remark, created_at)
			VALUES (?, ?, ?, 'reject', 'pending_review', 'draft', '退回补正：缺少身份证明材料', ?)`
		db.Exec(rejectLog, formID, 2, "李运营", today.AddDate(0, 0, -1))
	}
}
