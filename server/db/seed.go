package db

import (
	"log"
	"time"

	"golang.org/x/crypto/bcrypt"
)

func SeedData() {
	var count int
	err := DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if err != nil {
		log.Printf("Failed to check users count: %v", err)
		return
	}
	if count > 0 {
		return
	}

	tx, err := DB.Begin()
	if err != nil {
		log.Printf("Failed to begin transaction: %v", err)
		return
	}
	defer tx.Rollback()

	passwordHash, err := bcrypt.GenerateFromPassword([]byte("123456"), bcrypt.DefaultCost)
	if err != nil {
		log.Printf("Failed to hash password: %v", err)
		return
	}

	users := []struct {
		username    string
		displayName string
		role        string
	}{
		{"ji_diao", "计调专员", "ops_specialist"},
		{"dao_you_zg", "导游主管", "guide_supervisor"},
		{"yun_ying", "运营负责人", "ops_manager"},
	}

	userIDs := make(map[string]int64)
	for _, u := range users {
		res, err := tx.Exec(
			"INSERT INTO users (username, password_hash, display_name, role) VALUES (?, ?, ?, ?)",
			u.username, string(passwordHash), u.displayName, u.role,
		)
		if err != nil {
			log.Printf("Failed to seed user %s: %v", u.username, err)
			return
		}
		id, _ := res.LastInsertId()
		userIDs[u.username] = id
	}

	now := time.Now()
	jdID := userIDs["ji_diao"]
	_ = userIDs["dao_you_zg"]
	_ = userIDs["yun_ying"]

	type dispatchSeed struct {
		groupNo        string
		guideName      string
		guidePhone     string
		routeName      string
		departureDate  string
		returnDate     string
		touristCount   int
		status         string
		expiryStatus   string
		dueDate        string
		currentStage   string
		createdBy      int64
		guideIDCard    string
		guideLicenseNo string
		dispatchDate   string
		dispatchRemark string
		trails         []struct {
			operator     string
			operatorRole string
			action       string
			detail       string
		}
		confirmation *struct {
			confirmationDate   string
			confirmedBy        string
			confirmationRemark string
			isConfirmed        bool
		}
		evaluation *struct {
			evaluationScore   int
			evaluationContent string
			evaluator         string
			evaluationDate    string
		}
	}

	seeds := []dispatchSeed{
		{
			groupNo: "GD-2026-001", guideName: "张伟", guidePhone: "13800138001",
			routeName: "三亚五日游", departureDate: now.AddDate(0, 0, -10).Format("2006-01-02"),
			returnDate: now.AddDate(0, 0, -6).Format("2006-01-02"), touristCount: 30,
			status: "completed", expiryStatus: "normal",
			dueDate:      now.AddDate(0, 0, -5).Format("2006-01-02"),
			currentStage: "evaluation", createdBy: jdID,
			guideIDCard: "110101199001011234", guideLicenseNo: "GL-2021-0001",
			dispatchDate: now.AddDate(0, 0, -12).Format("2006-01-02"), dispatchRemark: "常规派单",
			trails: []struct {
				operator     string
				operatorRole string
				action       string
				detail       string
			}{
				{"计调专员", "ops_specialist", "create", "创建派单"},
				{"计调专员", "ops_specialist", "submit", "提交派单待复核"},
				{"导游主管", "guide_supervisor", "review", "复核通过"},
				{"运营负责人", "ops_manager", "confirm", "确认完成"},
			},
			confirmation: &struct {
				confirmationDate   string
				confirmedBy        string
				confirmationRemark string
				isConfirmed        bool
			}{now.AddDate(0, 0, -9).Format("2006-01-02"), "导游主管", "行程确认无误", true},
			evaluation: &struct {
				evaluationScore   int
				evaluationContent string
				evaluator         string
				evaluationDate    string
			}{95, "导游服务优秀，游客满意度高", "运营负责人", now.AddDate(0, 0, -5).Format("2006-01-02")},
		},
		{
			groupNo: "GD-2026-002", guideName: "李娜", guidePhone: "13900139002",
			routeName: "丽江四日游", departureDate: now.AddDate(0, 0, 5).Format("2006-01-02"),
			returnDate: now.AddDate(0, 0, 8).Format("2006-01-02"), touristCount: 25,
			status: "pending_correction", expiryStatus: "normal",
			dueDate:      now.AddDate(0, 0, 10).Format("2006-01-02"),
			currentStage: "dispatch", createdBy: jdID,
			guideIDCard: "", guideLicenseNo: "GL-2022-0002",
			dispatchDate: now.Format("2006-01-02"), dispatchRemark: "缺少身份证号，待补正",
			trails: []struct {
				operator     string
				operatorRole string
				action       string
				detail       string
			}{
				{"计调专员", "ops_specialist", "create", "创建派单，缺少导游身份证号"},
			},
		},
		{
			groupNo: "GD-2026-003", guideName: "王强", guidePhone: "13700137003",
			routeName: "张家界三日游", departureDate: now.AddDate(0, 0, 2).Format("2006-01-02"),
			returnDate: now.AddDate(0, 0, 4).Format("2006-01-02"), touristCount: 20,
			status: "pending_correction", expiryStatus: "approaching",
			dueDate:      now.AddDate(0, 0, 2).Format("2006-01-02"),
			currentStage: "dispatch", createdBy: jdID,
			guideIDCard: "320102198805052345", guideLicenseNo: "GL-2020-0003",
			dispatchDate: now.AddDate(0, 0, -1).Format("2006-01-02"), dispatchRemark: "临期派单，需尽快处理",
			trails: []struct {
				operator     string
				operatorRole string
				action       string
				detail       string
			}{
				{"计调专员", "ops_specialist", "create", "创建临期派单"},
			},
		},
		{
			groupNo: "GD-2026-004", guideName: "赵敏", guidePhone: "13600136004",
			routeName: "九寨沟五日游", departureDate: now.AddDate(0, 0, 3).Format("2006-01-02"),
			returnDate: now.AddDate(0, 0, 7).Format("2006-01-02"), touristCount: 28,
			status: "pending_correction", expiryStatus: "normal",
			dueDate:      now.AddDate(0, 0, 8).Format("2006-01-02"),
			currentStage: "dispatch", createdBy: jdID,
			guideIDCard: "510104199203033456", guideLicenseNo: "GL-2023-0004",
			dispatchDate: now.AddDate(0, 0, -3).Format("2006-01-02"), dispatchRemark: "被退回补正",
			trails: []struct {
				operator     string
				operatorRole string
				action       string
				detail       string
			}{
				{"计调专员", "ops_specialist", "create", "创建派单"},
				{"计调专员", "ops_specialist", "submit", "提交派单待复核"},
				{"导游主管", "guide_supervisor", "review", "复核退回：行程信息不完整，请补充确认"},
				{"导游主管", "guide_supervisor", "return", "退回补正：行程信息不完整"},
			},
		},
		{
			groupNo: "GD-2026-005", guideName: "陈磊", guidePhone: "13500135005",
			routeName: "黄山二日游", departureDate: now.AddDate(0, 0, 2).Format("2006-01-02"),
			returnDate: now.AddDate(0, 0, 3).Format("2006-01-02"), touristCount: 22,
			status: "under_review", expiryStatus: "approaching",
			dueDate:      now.AddDate(0, 0, 1).Format("2006-01-02"),
			currentStage: "confirmation", createdBy: jdID,
			guideIDCard: "340102199002021234", guideLicenseNo: "GL-2021-0005",
			dispatchDate: now.AddDate(0, 0, -2).Format("2006-01-02"), dispatchRemark: "状态冲突演示数据",
			trails: []struct {
				operator     string
				operatorRole string
				action       string
				detail       string
			}{
				{"计调专员", "ops_specialist", "create", "创建派单"},
				{"计调专员", "ops_specialist", "submit", "提交派单待复核"},
				{"导游主管", "guide_supervisor", "review_pass", "复核通过"},
			},
			confirmation: &struct {
				confirmationDate   string
				confirmedBy        string
				confirmationRemark string
				isConfirmed        bool
			}{now.AddDate(0, 0, -1).Format("2006-01-02"), "导游主管", "行程已确认", true},
		},
		{
			groupNo: "GD-2026-006", guideName: "孙芳", guidePhone: "13400134006",
			routeName: "九寨沟四日游", departureDate: now.AddDate(0, 0, 5).Format("2006-01-02"),
			returnDate: now.AddDate(0, 0, 8).Format("2006-01-02"), touristCount: 24,
			status: "pending_correction", expiryStatus: "overdue",
			dueDate:      now.AddDate(0, 0, -2).Format("2006-01-02"),
			currentStage: "dispatch", createdBy: jdID,
			guideIDCard: "510104198808081234", guideLicenseNo: "GL-2022-0006",
			dispatchDate: now.AddDate(0, 0, -5).Format("2006-01-02"), dispatchRemark: "逾期派单样例",
			trails: []struct {
				operator     string
				operatorRole string
				action       string
				detail       string
			}{
				{"计调专员", "ops_specialist", "create", "创建派单"},
				{"计调专员", "ops_specialist", "submit_failed", "提交失败：派单已逾期"},
			},
		},
		{
			groupNo: "", guideName: "周杰", guidePhone: "13300133",
			routeName: "峨眉山三日游", departureDate: now.AddDate(0, 0, 10).Format("2006-01-02"),
			returnDate: now.AddDate(0, 0, 12).Format("2006-01-02"), touristCount: 0,
			status: "pending_correction", expiryStatus: "normal",
			dueDate:      now.AddDate(0, 0, 15).Format("2006-01-02"),
			currentStage: "dispatch", createdBy: jdID,
			guideIDCard: "110101199001011", guideLicenseNo: "GL-2023-0007",
			dispatchDate: now.Format("2006-01-02"), dispatchRemark: "校验冲突样例",
			trails: []struct {
				operator     string
				operatorRole string
				action       string
				detail       string
			}{
				{"计调专员", "ops_specialist", "create", "创建派单"},
			},
		},
	}

	for _, s := range seeds {
		res, err := tx.Exec(
			`INSERT INTO guide_dispatches
			(group_no, guide_name, guide_phone, route_name, departure_date, return_date, tourist_count, status, expiry_status, due_date, current_stage, created_by)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			s.groupNo, s.guideName, s.guidePhone, s.routeName, s.departureDate, s.returnDate,
			s.touristCount, s.status, s.expiryStatus, s.dueDate, s.currentStage, s.createdBy,
		)
		if err != nil {
			log.Printf("Failed to seed dispatch %s: %v", s.groupNo, err)
			return
		}
		dispatchID, _ := res.LastInsertId()

		_, err = tx.Exec(
			`INSERT INTO dispatch_infos (dispatch_id, guide_id_card, guide_license_no, dispatch_date, dispatch_remark)
			VALUES (?, ?, ?, ?, ?)`,
			dispatchID, s.guideIDCard, s.guideLicenseNo, s.dispatchDate, s.dispatchRemark,
		)
		if err != nil {
			log.Printf("Failed to seed dispatch_info for %s: %v", s.groupNo, err)
			return
		}

		if s.confirmation != nil {
			isConfirmed := 0
			if s.confirmation.isConfirmed {
				isConfirmed = 1
			}
			_, err = tx.Exec(
				`INSERT INTO itinerary_confirmations (dispatch_id, confirmation_date, confirmed_by, confirmation_remark, is_confirmed)
				VALUES (?, ?, ?, ?, ?)`,
				dispatchID, s.confirmation.confirmationDate, s.confirmation.confirmedBy,
				s.confirmation.confirmationRemark, isConfirmed,
			)
			if err != nil {
				log.Printf("Failed to seed confirmation for %s: %v", s.groupNo, err)
				return
			}
		}

		if s.evaluation != nil {
			_, err = tx.Exec(
				`INSERT INTO post_evaluations (dispatch_id, evaluation_score, evaluation_content, evaluator, evaluation_date)
				VALUES (?, ?, ?, ?, ?)`,
				dispatchID, s.evaluation.evaluationScore, s.evaluation.evaluationContent,
				s.evaluation.evaluator, s.evaluation.evaluationDate,
			)
			if err != nil {
				log.Printf("Failed to seed evaluation for %s: %v", s.groupNo, err)
				return
			}
		}

		for _, t := range s.trails {
			_, err = tx.Exec(
				`INSERT INTO audit_trails (dispatch_id, operator, operator_role, action, detail)
				VALUES (?, ?, ?, ?, ?)`,
				dispatchID, t.operator, t.operatorRole, t.action, t.detail,
			)
			if err != nil {
				log.Printf("Failed to seed trail for %s: %v", s.groupNo, err)
				return
			}
		}
	}

	if err := tx.Commit(); err != nil {
		log.Printf("Failed to commit seed data: %v", err)
		return
	}

	log.Println("Seed data inserted successfully")
}
