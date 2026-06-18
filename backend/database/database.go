package database

import (
	"database/sql"
	"fmt"
	"time"

	_ "github.com/mattn/go-sqlite3"
)

func InitDB(dbPath string) (*sql.DB, error) {
	db, err := sql.Open("sqlite3", dbPath+"?_foreign_keys=on")
	if err != nil {
		return nil, err
	}

	err = db.Ping()
	if err != nil {
		return nil, err
	}

	return db, nil
}

func CreateTables(db *sql.DB) error {
	createTablesSQL := `
	CREATE TABLE IF NOT EXISTS users (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		username TEXT UNIQUE NOT NULL,
		password TEXT NOT NULL,
		role TEXT NOT NULL,
		name TEXT NOT NULL,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS outsourcing_orders (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		order_no TEXT UNIQUE NOT NULL,
		style_name TEXT NOT NULL,
		quantity INTEGER NOT NULL,
		unit_price REAL NOT NULL,
		total_amount REAL NOT NULL,
		supplier TEXT NOT NULL,
		delivery_date DATETIME NOT NULL,
		status TEXT NOT NULL,
		data_type TEXT NOT NULL,
		registrar_id INTEGER NOT NULL,
		registrar_name TEXT NOT NULL,
		supervisor_id INTEGER,
		supervisor_name TEXT,
		reviewer_id INTEGER,
		reviewer_name TEXT,
		registered_at DATETIME NOT NULL,
		checked_at DATETIME,
		reviewed_at DATETIME,
		deadline DATETIME NOT NULL,
		current_group TEXT NOT NULL,
		remark TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (registrar_id) REFERENCES users(id),
		FOREIGN KEY (supervisor_id) REFERENCES users(id),
		FOREIGN KEY (reviewer_id) REFERENCES users(id)
	);

	CREATE TABLE IF NOT EXISTS order_evidence (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		order_id INTEGER NOT NULL,
		uploader_id INTEGER NOT NULL,
		uploader_name TEXT NOT NULL,
		type TEXT NOT NULL,
		file_name TEXT NOT NULL,
		file_url TEXT NOT NULL,
		description TEXT,
		uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (order_id) REFERENCES outsourcing_orders(id),
		FOREIGN KEY (uploader_id) REFERENCES users(id)
	);

	CREATE TABLE IF NOT EXISTS order_exceptions (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		order_id INTEGER NOT NULL,
		handler_id INTEGER NOT NULL,
		handler_name TEXT NOT NULL,
		exception_type TEXT NOT NULL,
		description TEXT NOT NULL,
		resolved BOOLEAN DEFAULT 0,
		resolved_at DATETIME,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (order_id) REFERENCES outsourcing_orders(id),
		FOREIGN KEY (handler_id) REFERENCES users(id)
	);

	CREATE TABLE IF NOT EXISTS audit_logs (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		order_id INTEGER NOT NULL,
		operator_id INTEGER NOT NULL,
		operator_name TEXT NOT NULL,
		operator_role TEXT NOT NULL,
		action TEXT NOT NULL,
		old_status TEXT,
		new_status TEXT,
		remark TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (order_id) REFERENCES outsourcing_orders(id),
		FOREIGN KEY (operator_id) REFERENCES users(id)
	);

	CREATE TABLE IF NOT EXISTS order_corrections (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		order_id INTEGER NOT NULL,
		proposer_id INTEGER NOT NULL,
		proposer_name TEXT NOT NULL,
		correction_type TEXT NOT NULL,
		content TEXT NOT NULL,
		status TEXT NOT NULL DEFAULT 'pending',
		handler_id INTEGER,
		handler_name TEXT,
		handle_remark TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		handled_at DATETIME,
		FOREIGN KEY (order_id) REFERENCES outsourcing_orders(id),
		FOREIGN KEY (proposer_id) REFERENCES users(id),
		FOREIGN KEY (handler_id) REFERENCES users(id)
	);

	CREATE INDEX IF NOT EXISTS idx_orders_status ON outsourcing_orders(status);
	CREATE INDEX IF NOT EXISTS idx_orders_datatype ON outsourcing_orders(data_type);
	CREATE INDEX IF NOT EXISTS idx_orders_deadline ON outsourcing_orders(deadline);
	CREATE INDEX IF NOT EXISTS idx_orders_currentgroup ON outsourcing_orders(current_group);
	CREATE INDEX IF NOT EXISTS idx_audit_order ON audit_logs(order_id);
	CREATE INDEX IF NOT EXISTS idx_evidence_order ON order_evidence(order_id);
	CREATE INDEX IF NOT EXISTS idx_exception_order ON order_exceptions(order_id);
	CREATE INDEX IF NOT EXISTS idx_correction_order ON order_corrections(order_id);
	`

	_, err := db.Exec(createTablesSQL)
	return err
}

func SeedDemoData(db *sql.DB) error {
	var count int
	err := db.QueryRow("SELECT COUNT(*) FROM users").Scan(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	now := time.Now()
	users := []struct {
		username, password, role, name string
	}{
		{"registrar", "123456", "registrar", "张跟单"},
		{"supervisor", "123456", "supervisor", "李主管"},
		{"reviewer", "123456", "reviewer", "王厂长"},
	}

	userIDs := make(map[string]int64)
	for _, u := range users {
		res, err := db.Exec(`INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)`,
			u.username, u.password, u.role, u.name)
		if err != nil {
			return err
		}
		id, _ := res.LastInsertId()
		userIDs[u.username] = id
	}

	registrarID := userIDs["registrar"]
	supervisorIDVal := userIDs["supervisor"]
	reviewerIDVal := userIDs["reviewer"]
	supervisorID := &supervisorIDVal
	reviewerID := &reviewerIDVal

	type orderSeed struct {
		orderNo, styleName, supplier, status, dataType, remark string
		quantity                                               int
		unitPrice                                              float64
		deliveryDate, deadline                                 time.Time
		registrarID                                            int64
		supervisorID, reviewerID                               *int64
		registrarName                                          string
		supervisorName, reviewerName                           string
		registeredAt                                           time.Time
		checkedAt, reviewedAt                                  *time.Time
	}

	checkedAt1 := now.AddDate(0, 0, -1)
	checkedAt2 := now.AddDate(0, 0, -5)
	checkedAt3 := now.AddDate(0, 0, -2)
	checkedAt4 := now.AddDate(0, 0, -3)
	checkedAt5 := now.AddDate(0, 0, -7)
	checkedAt6 := now.AddDate(0, 0, -18)
	reviewedAt1 := now.AddDate(0, 0, -9)

	orders := []orderSeed{
		{
			orderNo: "WB-2026-001", styleName: "夏季连衣裙款A", supplier: "华南制衣厂",
			status: "registered", dataType: "smooth",
			quantity: 500, unitPrice: 89.5,
			deliveryDate: now.AddDate(0, 0, 15), deadline: now.AddDate(0, 0, 20),
			registrarID: registrarID, registrarName: "张跟单",
			registeredAt: now.AddDate(0, 0, -2),
			remark: "新款连衣裙，面料已确认",
		},
		{
			orderNo: "WB-2026-002", styleName: "男士衬衫款B", supplier: "华东服装厂",
			status: "pending_check", dataType: "smooth",
			quantity: 800, unitPrice: 128.0,
			deliveryDate: now.AddDate(0, 0, 10), deadline: now.AddDate(0, 0, 18),
			registrarID: registrarID, registrarName: "张跟单",
			registeredAt: now.AddDate(0, 0, -5),
			remark: "精品商务衬衫",
		},
		{
			orderNo: "WB-2026-003", styleName: "儿童T恤款C", supplier: "华北针织厂",
			status: "checking", dataType: "shortage",
			quantity: 1200, unitPrice: 35.0,
			deliveryDate: now.AddDate(0, 0, 8), deadline: now.AddDate(0, 0, 12),
			registrarID: registrarID, registrarName: "张跟单",
			supervisorID: supervisorID, supervisorName: "李主管",
			registeredAt: now.AddDate(0, 0, -8),
			remark: "纯棉儿童T恤，缺白色面料",
		},
		{
			orderNo: "WB-2026-004", styleName: "女士风衣款D", supplier: "西南制衣厂",
			status: "checked", dataType: "smooth",
			quantity: 300, unitPrice: 258.0,
			deliveryDate: now.AddDate(0, 0, 5), deadline: now.AddDate(0, 0, 10),
			registrarID: registrarID, registrarName: "张跟单",
			supervisorID: supervisorID, supervisorName: "李主管",
			registeredAt: now.AddDate(0, 0, -10),
			checkedAt:    &checkedAt1,
			remark: "秋季风衣，质检合格",
		},
		{
			orderNo: "WB-2026-005", styleName: "运动套装款E", supplier: "东北运动服装厂",
			status: "overdue", dataType: "overdue",
			quantity: 600, unitPrice: 168.0,
			deliveryDate: now.AddDate(0, 0, -3), deadline: now.AddDate(0, 0, -1),
			registrarID: registrarID, registrarName: "张跟单",
			supervisorID: supervisorID, supervisorName: "李主管",
			registeredAt: now.AddDate(0, 0, -20),
			checkedAt:    &checkedAt2,
			remark: "已逾期3天，供应商反馈生产线故障",
		},
		{
			orderNo: "WB-2026-006", styleName: "商务西装款F", supplier: "华东服装厂",
			status: "returned", dataType: "returned",
			quantity: 150, unitPrice: 580.0,
			deliveryDate: now.AddDate(0, 0, 12), deadline: now.AddDate(0, 0, 15),
			registrarID: registrarID, registrarName: "张跟单",
			supervisorID: supervisorID, supervisorName: "李主管",
			registeredAt: now.AddDate(0, 0, -6),
			checkedAt:    &checkedAt3,
			remark: "工艺要求不明确，需补正",
		},
		{
			orderNo: "WB-2026-007", styleName: "休闲短裤款G", supplier: "华南制衣厂",
			status: "pending_review", dataType: "smooth",
			quantity: 900, unitPrice: 45.0,
			deliveryDate: now.AddDate(0, 0, 7), deadline: now.AddDate(0, 0, 9),
			registrarID: registrarID, registrarName: "张跟单",
			supervisorID: supervisorID, supervisorName: "李主管",
			registeredAt: now.AddDate(0, 0, -12),
			checkedAt:    &checkedAt4,
			remark: "夏季休闲短裤，已核验完成",
		},
		{
			orderNo: "WB-2026-008", styleName: "羊毛大衣款H", supplier: "内蒙古羊绒厂",
			status: "shortage", dataType: "shortage",
			quantity: 200, unitPrice: 890.0,
			deliveryDate: now.AddDate(0, 0, 25), deadline: now.AddDate(0, 0, 30),
			registrarID: registrarID, registrarName: "张跟单",
			supervisorID: supervisorID, supervisorName: "李主管",
			registeredAt: now.AddDate(0, 0, -3),
			remark: "纯羊毛面料短缺，预计10天后到货",
		},
		{
			orderNo: "WB-2026-009", styleName: "真丝衬衫款I", supplier: "杭州丝绸厂",
			status: "conflict", dataType: "conflict",
			quantity: 400, unitPrice: 320.0,
			deliveryDate: now.AddDate(0, 0, 6), deadline: now.AddDate(0, 0, 8),
			registrarID: registrarID, registrarName: "张跟单",
			supervisorID: supervisorID, supervisorName: "李主管",
			reviewerID: reviewerID, reviewerName: "王厂长",
			registeredAt: now.AddDate(0, 0, -15),
			checkedAt:    &checkedAt5,
			remark: "状态冲突：主管与厂长意见不一致",
		},
		{
			orderNo: "WB-2026-010", styleName: "牛仔裤款J", supplier: "广东牛仔厂",
			status: "archived", dataType: "smooth",
			quantity: 1000, unitPrice: 98.0,
			deliveryDate: now.AddDate(0, 0, -10), deadline: now.AddDate(0, 0, -8),
			registrarID: registrarID, registrarName: "张跟单",
			supervisorID: supervisorID, supervisorName: "李主管",
			reviewerID: reviewerID, reviewerName: "王厂长",
			registeredAt: now.AddDate(0, 0, -25),
			checkedAt:    &checkedAt6,
			reviewedAt:   &reviewedAt1,
			remark: "已完成归档，质量良好",
		},
	}

	calcGroup := func(deadline time.Time) string {
		daysLeft := int(time.Until(deadline).Hours() / 24)
		if daysLeft < 0 {
			return "overdue"
		} else if daysLeft <= 3 {
			return "expiring"
		}
		return "normal"
	}

	orderIDs := make(map[string]int64)
	for _, o := range orders {
		totalAmount := float64(o.quantity) * o.unitPrice
		currentGroup := calcGroup(o.deadline)

		var checkedAt, reviewedAt interface{}
		if o.checkedAt != nil {
			checkedAt = *o.checkedAt
		}
		if o.reviewedAt != nil {
			reviewedAt = *o.reviewedAt
		}

		var supervisorIDVal, reviewerIDVal interface{}
		var supervisorName, reviewerName interface{}
		if o.supervisorID != nil {
			supervisorIDVal =  * o.supervisorID
			supervisorName = o.supervisorName
		}
		if o.reviewerID != nil {
			reviewerIDVal = *o.reviewerID
			reviewerName = o.reviewerName
		}

		res, err := db.Exec(`INSERT INTO outsourcing_orders 
			(order_no, style_name, quantity, unit_price, total_amount, supplier, delivery_date, 
			 status, data_type, registrar_id, registrar_name, supervisor_id, supervisor_name, 
			 reviewer_id, reviewer_name, registered_at, checked_at, reviewed_at, deadline, 
			 current_group, remark)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			o.orderNo, o.styleName, o.quantity, o.unitPrice, totalAmount, o.supplier, o.deliveryDate,
			o.status, o.dataType, o.registrarID, o.registrarName, supervisorIDVal, supervisorName,
			reviewerIDVal, reviewerName, o.registeredAt, checkedAt, reviewedAt, o.deadline,
			currentGroup, o.remark)
		if err != nil {
			return fmt.Errorf("insert order %s failed: %v", o.orderNo, err)
		}
		id, _ := res.LastInsertId()
		orderIDs[o.orderNo] = id
	}

	evidenceData := []struct {
		orderNo        string
		uploaderID     int64
		uploaderName   string
		evType         string
		fileName       string
		fileUrl        string
		description    string
	}{
		{"WB-2026-001", registrarID, "张跟单", "design", "设计图纸A.pdf", "/uploads/design_a.pdf", "设计图纸确认版"},
		{"WB-2026-002", registrarID, "张跟单", "fabric", "面料检测报告.pdf", "/uploads/fabric_b.pdf", "面料成分检测报告"},
		{"WB-2026-003", supervisorIDVal, "李主管", "photo", "缺料现场照片.jpg", "/uploads/shortage_c.jpg", "白色面料库存不足"},
		{"WB-2026-004", supervisorIDVal, "李主管", "qc", "质检报告.pdf", "/uploads/qc_d.pdf", "质检合格报告"},
		{"WB-2026-005", supervisorIDVal, "李主管", "exception", "逾期说明.pdf", "/uploads/overdue_e.pdf", "供应商逾期情况说明"},
		{"WB-2026-006", supervisorIDVal, "李主管", "correction", "补正要求.docx", "/uploads/correction_f.docx", "工艺要求需补充详细说明"},
		{"WB-2026-007", supervisorIDVal, "李主管", "qc", "质检报告G.pdf", "/uploads/qc_g.pdf", "核验通过，质量良好"},
		{"WB-2026-008", registrarID, "张跟单", "material", "面料采购单.pdf", "/uploads/material_h.pdf", "羊毛面料采购合同"},
		{"WB-2026-009", reviewerIDVal, "王厂长", "conflict", "状态冲突说明.pdf", "/uploads/conflict_i.pdf", "双方意见不一致，需协调"},
		{"WB-2026-010", reviewerIDVal, "王厂长", "archive", "归档凭证.pdf", "/uploads/archive_j.pdf", "已完成归档"},
	}

	for _, e := range evidenceData {
		orderID := orderIDs[e.orderNo]
		_, err := db.Exec(`INSERT INTO order_evidence 
			(order_id, uploader_id, uploader_name, type, file_name, file_url, description)
			VALUES (?, ?, ?, ?, ?, ?, ?)`,
			orderID, e.uploaderID, e.uploaderName, e.evType, e.fileName, e.fileUrl, e.description)
		if err != nil {
			return fmt.Errorf("insert evidence for %s failed: %v", e.orderNo, err)
		}
	}

	exceptionData := []struct {
		orderNo       string
		handlerID     int64
		handlerName   string
		exType        string
		description   string
		resolved      bool
	}{
		{"WB-2026-003", supervisorIDVal, "李主管", "shortage", "白色纯棉面料缺货，预计10天后到货", false},
		{"WB-2026-005", supervisorIDVal, "李主管", "overdue", "供应商生产线故障，已逾期3天", false},
		{"WB-2026-006", supervisorIDVal, "李主管", "returned", "工艺要求描述不清晰，需要退回补正", false},
		{"WB-2026-008", registrarID, "张跟单", "shortage", "纯羊毛面料供应商延期交货", false},
		{"WB-2026-009", reviewerIDVal, "王厂长", "conflict", "主管认为质量达标，厂长认为需返工", false},
	}

	for _, e := range exceptionData {
		orderID := orderIDs[e.orderNo]
		_, err := db.Exec(`INSERT INTO order_exceptions 
			(order_id, handler_id, handler_name, exception_type, description, resolved)
			VALUES (?, ?, ?, ?, ?, ?)`,
			orderID, e.handlerID, e.handlerName, e.exType, e.description, e.resolved)
		if err != nil {
			return fmt.Errorf("insert exception for %s failed: %v", e.orderNo, err)
		}
	}

	auditLogData := []struct {
		orderNo       string
		operatorID    int64
		operatorName  string
		operatorRole  string
		action        string
		oldStatus     string
		newStatus     string
		remark        string
	}{
		{"WB-2026-001", registrarID, "张跟单", "registrar", "create", "", "registered", "创建外协派工单"},
		{"WB-2026-002", registrarID, "张跟单", "registrar", "create", "", "registered", "创建外协派工单"},
		{"WB-2026-002", registrarID, "张跟单", "registrar", "submit", "registered", "pending_check", "提交核验"},
		{"WB-2026-003", registrarID, "张跟单", "registrar", "create", "", "registered", "创建外协派工单"},
		{"WB-2026-003", registrarID, "张跟单", "registrar", "submit", "registered", "pending_check", "提交核验"},
		{"WB-2026-003", supervisorIDVal, "李主管", "supervisor", "start_check", "pending_check", "checking", "开始核验，发现缺料"},
		{"WB-2026-003", supervisorIDVal, "李主管", "supervisor", "mark_shortage", "checking", "shortage", "标记缺料异常"},
		{"WB-2026-004", registrarID, "张跟单", "registrar", "create", "", "registered", "创建外协派工单"},
		{"WB-2026-004", registrarID, "张跟单", "registrar", "submit", "registered", "pending_check", "提交核验"},
		{"WB-2026-004", supervisorIDVal, "李主管", "supervisor", "start_check", "pending_check", "checking", "开始核验"},
		{"WB-2026-004", supervisorIDVal, "李主管", "supervisor", "pass_check", "checking", "checked", "核验通过"},
		{"WB-2026-005", registrarID, "张跟单", "registrar", "create", "", "registered", "创建外协派工单"},
		{"WB-2026-005", registrarID, "张跟单", "registrar", "submit", "registered", "pending_check", "提交核验"},
		{"WB-2026-005", supervisorIDVal, "李主管", "supervisor", "start_check", "pending_check", "checking", "开始核验"},
		{"WB-2026-005", supervisorIDVal, "李主管", "supervisor", "pass_check", "checking", "checked", "核验通过"},
		{"WB-2026-005", supervisorIDVal, "李主管", "supervisor", "mark_overdue", "checked", "overdue", "标记逾期异常"},
		{"WB-2026-006", registrarID, "张跟单", "registrar", "create", "", "registered", "创建外协派工单"},
		{"WB-2026-006", registrarID, "张跟单", "registrar", "submit", "registered", "pending_check", "提交核验"},
		{"WB-2026-006", supervisorIDVal, "李主管", "supervisor", "start_check", "pending_check", "checking", "开始核验"},
		{"WB-2026-006", supervisorIDVal, "李主管", "supervisor", "return_correction", "checking", "returned", "退回补正"},
		{"WB-2026-007", registrarID, "张跟单", "registrar", "create", "", "registered", "创建外协派工单"},
		{"WB-2026-007", registrarID, "张跟单", "registrar", "submit", "registered", "pending_check", "提交核验"},
		{"WB-2026-007", supervisorIDVal, "李主管", "supervisor", "start_check", "pending_check", "checking", "开始核验"},
		{"WB-2026-007", supervisorIDVal, "李主管", "supervisor", "pass_check", "checking", "checked", "核验通过"},
		{"WB-2026-007", supervisorIDVal, "李主管", "supervisor", "submit_review", "checked", "pending_review", "提交复核"},
		{"WB-2026-008", registrarID, "张跟单", "registrar", "create", "", "registered", "创建外协派工单"},
		{"WB-2026-008", registrarID, "张跟单", "registrar", "submit", "registered", "pending_check", "提交核验"},
		{"WB-2026-008", supervisorIDVal, "李主管", "supervisor", "start_check", "pending_check", "checking", "开始核验"},
		{"WB-2026-008", supervisorIDVal, "李主管", "supervisor", "mark_shortage", "checking", "shortage", "标记缺料"},
		{"WB-2026-009", registrarID, "张跟单", "registrar", "create", "", "registered", "创建外协派工单"},
		{"WB-2026-009", registrarID, "张跟单", "registrar", "submit", "registered", "pending_check", "提交核验"},
		{"WB-2026-009", supervisorIDVal, "李主管", "supervisor", "start_check", "pending_check", "checking", "开始核验"},
		{"WB-2026-009", supervisorIDVal, "李主管", "supervisor", "pass_check", "checking", "checked", "核验通过"},
		{"WB-2026-009", supervisorIDVal, "李主管", "supervisor", "submit_review", "checked", "pending_review", "提交复核"},
		{"WB-2026-009", reviewerIDVal, "王厂长", "reviewer", "mark_conflict", "pending_review", "conflict", "状态冲突，需协调"},
		{"WB-2026-010", registrarID, "张跟单", "registrar", "create", "", "registered", "创建外协派工单"},
		{"WB-2026-010", registrarID, "张跟单", "registrar", "submit", "registered", "pending_check", "提交核验"},
		{"WB-2026-010", supervisorIDVal, "李主管", "supervisor", "start_check", "pending_check", "checking", "开始核验"},
		{"WB-2026-010", supervisorIDVal, "李主管", "supervisor", "pass_check", "checking", "checked", "核验通过"},
		{"WB-2026-010", supervisorIDVal, "李主管", "supervisor", "submit_review", "checked", "pending_review", "提交复核"},
		{"WB-2026-010", reviewerIDVal, "王厂长", "reviewer", "pass_review", "pending_review", "archived", "复核通过，已归档"},
	}

	for _, a := range auditLogData {
		orderID := orderIDs[a.orderNo]
		var oldStatus interface{}
		if a.oldStatus != "" {
			oldStatus = a.oldStatus
		}
		_, err := db.Exec(`INSERT INTO audit_logs 
			(order_id, operator_id, operator_name, operator_role, action, old_status, new_status, remark)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
			orderID, a.operatorID, a.operatorName, a.operatorRole, a.action, oldStatus, a.newStatus, a.remark)
		if err != nil {
			return fmt.Errorf("insert audit log for %s failed: %v", a.orderNo, err)
		}
	}

	correctionData := []struct {
		orderNo        string
		proposerID     int64
		proposerName   string
		correctionType string
		content        string
		status         string
		handlerID      *int64
		handlerName    string
		handleRemark   string
	}{
		{
			orderNo: "WB-2026-006", proposerID: supervisorIDVal, proposerName: "李主管",
			correctionType: "process", status: "pending",
			content: "工艺要求中关于缝线工艺的描述不明确，需补充详细的针距、线迹类型等参数",
		},
	}

	for _, c := range correctionData {
		orderID := orderIDs[c.orderNo]
		var handlerID interface{}
		var handlerName interface{}
		if c.handlerID != nil {
			handlerID = *c.handlerID
			handlerName = c.handlerName
		}
		_, err := db.Exec(`INSERT INTO order_corrections 
			(order_id, proposer_id, proposer_name, correction_type, content, status, handler_id, handler_name, handle_remark)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			orderID, c.proposerID, c.proposerName, c.correctionType, c.content, c.status, handlerID, handlerName, c.handleRemark)
		if err != nil {
			return fmt.Errorf("insert correction for %s failed: %v", c.orderNo, err)
		}
	}

	return nil
}
