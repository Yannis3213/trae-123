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
	workOrders := []struct {
		id              string
		orderNo         string
		status          string
		customerName    string
		customerPhone   string
		customerAddress string
		reportSource    string
		reportContent   string
		leakType        string
		leakLocation    string
		reportBy        string
		reportVerified  int
		dispatchPerson  string
		dispatchVerified int
		visitPerson     string
		visitVerified   int
		currentHandler  string
		dueDate         string
		isOverdue       int
		isTimeout       int
		description     string
	}{
		{
			id:              "wo-001",
			orderNo:         "WO20240601001",
			status:          "pending_review",
			customerName:    "陈先生",
			customerPhone:   "13800138001",
			customerAddress: "朝阳区建国路88号",
			reportSource:    "电话报漏",
			reportContent:   "主管道漏水，水表处大量涌水",
			leakType:        "主管道漏损",
			leakLocation:    "室外水表井",
			reportBy:        "user-001",
			reportVerified:  1,
			dispatchPerson:  "user-002",
			dispatchVerified: 1,
			visitPerson:     "user-003",
			visitVerified:   1,
			currentHandler:  "user-002",
			dueDate:         "2024-06-15 18:00:00",
			isOverdue:       0,
			isTimeout:       0,
			description:     "【正常流转】三环节齐全，待抄表主管审核",
		},
		{
			id:              "wo-002",
			orderNo:         "WO20240601002",
			status:          "pending_review",
			customerName:    "刘女士",
			customerPhone:   "13800138002",
			customerAddress: "海淀区中关村大街1号",
			reportSource:    "线上报修",
			reportContent:   "厨房水龙头漏水",
			leakType:        "龙头漏水",
			leakLocation:    "室内厨房",
			reportBy:        "user-001",
			reportVerified:  1,
			dispatchPerson:  "",
			dispatchVerified: 0,
			visitPerson:     "",
			visitVerified:   0,
			currentHandler:  "user-002",
			dueDate:         "2024-06-10 18:00:00",
			isOverdue:       0,
			isTimeout:       0,
			description:     "【缺材料】缺抢修派单和用户回访信息",
		},
		{
			id:              "wo-003",
			orderNo:         "WO20240601003",
			status:          "pending_review",
			customerName:    "王先生",
			customerPhone:   "13800138003",
			customerAddress: "西城区金融街15号",
			reportSource:    "现场巡查",
			reportContent:   "消防栓漏水",
			leakType:        "消防栓漏损",
			leakLocation:    "室外人行道",
			reportBy:        "user-001",
			reportVerified:  1,
			dispatchPerson:  "user-002",
			dispatchVerified: 1,
			visitPerson:     "user-003",
			visitVerified:   1,
			currentHandler:  "user-002",
			dueDate:         "2024-06-01 18:00:00",
			isOverdue:       1,
			isTimeout:       1,
			description:     "【超时逾期】已逾期13天，超时未处理",
		},
		{
			id:              "wo-004",
			orderNo:         "WO20240601004",
			status:          "returned",
			customerName:    "赵女士",
			customerPhone:   "13800138004",
			customerAddress: "东城区王府井大街100号",
			reportSource:    "微信报修",
			reportContent:   "卫生间管道漏水",
			leakType:        "支管漏损",
			leakLocation:    "室内卫生间",
			reportBy:        "user-001",
			reportVerified:  1,
			dispatchPerson:  "user-002",
			dispatchVerified: 0,
			visitPerson:     "",
			visitVerified:   0,
			currentHandler:  "user-001",
			dueDate:         "2024-06-20 18:00:00",
			isOverdue:       0,
			isTimeout:       0,
			description:     "【退回补正】抢修派单材料不全被退回，状态冲突",
		},
	}

	for _, wo := range workOrders {
		tx, err := DB.Begin()
		if err != nil {
			continue
		}

		_, err = tx.Exec(`
			INSERT OR IGNORE INTO work_orders (
				id, order_no, status, version, is_overdue, is_timeout, due_date,
				customer_name, customer_phone, customer_address,
				report_source, report_time, report_content, leak_type, leak_location,
				report_by, report_verified,
				dispatch_time, dispatch_person, dispatch_verified,
				visit_time, visit_person, visit_verified,
				current_handler
			) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, NULLIF(?, ''), ?, CURRENT_TIMESTAMP, NULLIF(?, ''), ?, ?)
		`, wo.id, wo.orderNo, wo.status, wo.isOverdue, wo.isTimeout, wo.dueDate,
			wo.customerName, wo.customerPhone, wo.customerAddress,
			wo.reportSource, wo.reportContent, wo.leakType, wo.leakLocation,
			wo.reportBy, wo.reportVerified,
			wo.dispatchPerson, wo.dispatchVerified,
			wo.visitPerson, wo.visitVerified,
			wo.currentHandler)

		if err != nil {
			tx.Rollback()
			log.Printf("Error seeding work order %s: %v", wo.orderNo, err)
			continue
		}

		if wo.description != "" {
			_, err = tx.Exec(`
				INSERT OR IGNORE INTO audit_notes (id, work_order_id, note, operator, operator_role)
				VALUES (?, ?, ?, ?, ?)
			`, "audit-"+wo.id, wo.id, wo.description, "user-001", "window_staff")
			if err != nil {
				tx.Rollback()
				continue
			}
		}

		if wo.orderNo == "WO20240601002" {
			_, err = tx.Exec(`
				INSERT OR IGNORE INTO exception_reasons (id, work_order_id, exception_type, exception_code, reason, module, handler, handler_role)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?)
			`, "exc-"+wo.id, wo.id, "missing_material", "MISSING_DISPATCH",
				"缺少抢修派单信息：派单人员、维修内容、材料使用明细不全",
				"dispatch", "user-002", "meter_supervisor")
			if err != nil {
				tx.Rollback()
				continue
			}

			_, err = tx.Exec(`
				INSERT OR IGNORE INTO exception_reasons (id, work_order_id, exception_type, exception_code, reason, module, handler, handler_role)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?)
			`, "exc2-"+wo.id, wo.id, "missing_material", "MISSING_VISIT",
				"缺少用户回访信息：回访时间、回访结果、客户满意度不全",
				"visit", "user-003", "business_manager")
			if err != nil {
				tx.Rollback()
				continue
			}
		}

		if wo.orderNo == "WO20240601004" {
			_, err = tx.Exec(`
				INSERT OR IGNORE INTO exception_reasons (id, work_order_id, exception_type, exception_code, reason, module, handler, handler_role)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?)
			`, "exc-"+wo.id, wo.id, "status_conflict", "RETURNED_FOR_CORRECTION",
				"工单已被退回补正，请先完善抢修派单的材料和证据后再提交",
				"status", "user-001", "window_staff")
			if err != nil {
				tx.Rollback()
				continue
			}
		}

		tx.Commit()
	}
}
