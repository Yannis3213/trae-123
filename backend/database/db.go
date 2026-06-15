package database

import (
	"database/sql"
	"log"
	"os"
	"time"

	_ "github.com/mattn/go-sqlite3"
)

var DB *sql.DB

func InitDB() {
	if err := os.MkdirAll("./data", 0755); err != nil {
		log.Fatal("Failed to create data directory:", err)
	}

	var err error
	DB, err = sql.Open("sqlite3", "./data/witness_sampling.db?_journal_mode=WAL&_busy_timeout=5000")
	if err != nil {
		log.Fatal("Failed to open database:", err)
	}

	DB.SetMaxOpenConns(5)
	DB.SetMaxIdleConns(2)
	DB.SetConnMaxLifetime(time.Hour)

	if err = DB.Ping(); err != nil {
		log.Fatal("Failed to ping database:", err)
	}

	createTables()
	seedData()
}

func createTables() {
	statements := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			username TEXT NOT NULL UNIQUE,
			display_name TEXT NOT NULL,
			role TEXT NOT NULL CHECK(role IN ('registrar', 'supervisor', 'reviewer')),
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS witness_sampling_forms (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			form_no TEXT NOT NULL UNIQUE,
			project_name TEXT NOT NULL,
			sampling_location TEXT NOT NULL,
			sampling_date TEXT NOT NULL,
			material_name TEXT NOT NULL,
			material_spec TEXT DEFAULT '',
			sample_quantity TEXT NOT NULL,
			sample_unit TEXT DEFAULT '',
			deadline TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'pending_supervisor', 'pending_reviewer', 'returned', 'archived')),
			current_handler_role TEXT NOT NULL DEFAULT 'registrar',
			current_handler_id INTEGER DEFAULT 0,
			version INTEGER NOT NULL DEFAULT 1,
			return_reason TEXT DEFAULT '',
			created_by INTEGER NOT NULL,
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS material_witnesses (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			form_id INTEGER NOT NULL,
			witness_method TEXT NOT NULL,
			witness_result TEXT NOT NULL,
			witness_person TEXT NOT NULL,
			witness_date TEXT NOT NULL,
			description TEXT DEFAULT '',
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS testing_registrations (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			form_id INTEGER NOT NULL,
			test_item TEXT NOT NULL,
			test_standard TEXT DEFAULT '',
			test_institution TEXT NOT NULL,
			sent_date TEXT NOT NULL,
			expected_return_date TEXT NOT NULL,
			sample_condition TEXT DEFAULT '',
			description TEXT DEFAULT '',
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS report_recoveries (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			form_id INTEGER NOT NULL,
			report_no TEXT NOT NULL,
			report_date TEXT NOT NULL,
			test_result TEXT NOT NULL,
			conclusion TEXT NOT NULL,
			receiver TEXT NOT NULL,
			receive_date TEXT NOT NULL,
			description TEXT DEFAULT '',
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS processing_records (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			form_id INTEGER NOT NULL,
			action TEXT NOT NULL,
			from_status TEXT NOT NULL,
			to_status TEXT NOT NULL,
			operator_id INTEGER NOT NULL,
			operator_name TEXT NOT NULL,
			operator_role TEXT NOT NULL,
			opinion TEXT DEFAULT '',
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS audit_logs (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			form_id INTEGER NOT NULL,
			action TEXT NOT NULL,
			before_status TEXT NOT NULL,
			after_status TEXT NOT NULL,
			operator_id INTEGER NOT NULL,
			operator_name TEXT NOT NULL,
			operator_role TEXT NOT NULL,
			detail TEXT DEFAULT '',
			failure_reason TEXT DEFAULT '',
			created_at DATETIME DEFAULT CURRENT_TIMESTAMP
		)`,
	}

	for _, stmt := range statements {
		if _, err := DB.Exec(stmt); err != nil {
			log.Fatal("Failed to create table:", err)
		}
	}
}

func seedData() {
	users := []struct {
		username    string
		displayName string
		role        string
	}{
		{"zhangsan", "张三(登记员)", "registrar"},
		{"lisi", "李四(审核主管)", "supervisor"},
		{"wangwu", "王五(复核负责人)", "reviewer"},
		{"zhaoliu", "赵六(备用审核主管)", "supervisor"},
		{"qianqi", "钱七(备用登记员)", "registrar"},
	}

	for _, u := range users {
		var count int
		err := DB.QueryRow("SELECT COUNT(*) FROM users WHERE username = ?", u.username).Scan(&count)
		if err != nil {
			log.Fatal("Failed to check seed user:", err)
		}
		if count == 0 {
			_, err = DB.Exec("INSERT INTO users (username, display_name, role) VALUES (?, ?, ?)",
				u.username, u.displayName, u.role)
			if err != nil {
				log.Fatal("Failed to insert seed user:", err)
			}
			log.Printf("Seeded user: %s (%s)", u.username, u.role)
		}
	}

	var formCount int
	err := DB.QueryRow("SELECT COUNT(*) FROM witness_sampling_forms").Scan(&formCount)
	if err != nil {
		log.Fatal("Failed to check seed forms:", err)
	}
	if formCount > 9 {
		return
	}

	var zhangsanID, lisiID, wangwuID, zhaoliuID, qianqiID int64
	DB.QueryRow("SELECT id FROM users WHERE username = 'zhangsan'").Scan(&zhangsanID)
	DB.QueryRow("SELECT id FROM users WHERE username = 'lisi'").Scan(&lisiID)
	DB.QueryRow("SELECT id FROM users WHERE username = 'wangwu'").Scan(&wangwuID)
	DB.QueryRow("SELECT id FROM users WHERE username = 'zhaoliu'").Scan(&zhaoliuID)
	DB.QueryRow("SELECT id FROM users WHERE username = 'qianqi'").Scan(&qianqiID)

	now := time.Now()

	seedDemoForm1(zhangsanID, lisiID, wangwuID, now)
	seedDemoForm2(zhangsanID, now)
	seedDemoForm3(zhangsanID, lisiID, wangwuID, now)
	seedDemoForm4(zhangsanID, lisiID, now)
	seedDemoForm6(zhangsanID, lisiID, zhaoliuID, now)
	seedDemoForm7(zhangsanID, lisiID, now)
	seedDemoForm8(zhangsanID, lisiID, now)
	seedDemoForm9(qianqiID, now)
	seedDemoForm10(zhangsanID, qianqiID, lisiID, zhaoliuID, wangwuID, now)
}

func seedDemoForm1(zhangsanID, lisiID, wangwuID int64, now time.Time) {
	tx, err := DB.Begin()
	if err != nil {
		log.Fatal("Failed to begin transaction for demo form 1:", err)
	}
	defer tx.Rollback()

	deadline := now.Add(30 * 24 * time.Hour).Format("2006-01-02")
	result, err := tx.Exec(
		`INSERT INTO witness_sampling_forms (form_no, project_name, sampling_location, sampling_date, material_name, material_spec, sample_quantity, sample_unit, deadline, status, current_handler_role, current_handler_id, created_by, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
		"JQCY-DEMO-0001", "城市中心广场项目", "A区基坑", now.Add(-10*24*time.Hour).Format("2006-01-02"),
		"钢筋HRB400", "Φ25", "5组", "根", deadline,
		"archived", "", 0, zhangsanID,
	)
	if err != nil {
		log.Fatal("Failed to insert demo form 1:", err)
	}
	formID, _ := result.LastInsertId()

	tx.Exec("INSERT INTO material_witnesses (form_id, witness_method, witness_result, witness_person, witness_date, description) VALUES (?, ?, ?, ?, ?, ?)",
		formID, "旁站见证", "合格", "张三", now.Add(-10*24*time.Hour).Format("2006-01-02"), "钢筋取样见证")
	tx.Exec("INSERT INTO testing_registrations (form_id, test_item, test_standard, test_institution, sent_date, expected_return_date, sample_condition, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		formID, "拉伸试验", "GB/T228.1-2021", "市检测中心", now.Add(-9*24*time.Hour).Format("2006-01-02"), now.Add(-2*24*time.Hour).Format("2006-01-02"), "完好", "")
	tx.Exec("INSERT INTO report_recoveries (form_id, report_no, report_date, test_result, conclusion, receiver, receive_date, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		formID, "RPT-2024-0001", now.Add(-2*24*time.Hour).Format("2006-01-02"), "合格", "符合要求", "张三", now.Add(-1*24*time.Hour).Format("2006-01-02"), "")

	tx.Exec("INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion) VALUES (?, 'submit', 'draft', 'pending_supervisor', ?, '张三(登记员)', 'registrar', '提交审核')",
		formID, zhangsanID)
	tx.Exec("INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion) VALUES (?, 'process', 'pending_supervisor', 'pending_reviewer', ?, '李四(审核主管)', 'supervisor', '审核通过')",
		formID, lisiID)
	tx.Exec("INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion) VALUES (?, 'review', 'pending_reviewer', 'archived', ?, '王五(复核负责人)', 'reviewer', '复核通过')",
		formID, wangwuID)

	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'submit', 'draft', 'pending_supervisor', ?, '张三(登记员)', 'registrar', '提交审核', '')",
		formID, zhangsanID)
	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'process', 'pending_supervisor', 'pending_reviewer', ?, '李四(审核主管)', 'supervisor', '审核通过', '')",
		formID, lisiID)
	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'review', 'pending_reviewer', 'archived', ?, '王五(复核负责人)', 'reviewer', '复核通过，已归档', '')",
		formID, wangwuID)

	if err = tx.Commit(); err != nil {
		log.Fatal("Failed to commit demo form 1:", err)
	}
	log.Println("Seeded demo form 1: normal archived flow")
}

func seedDemoForm2(zhangsanID int64, now time.Time) {
	tx, err := DB.Begin()
	if err != nil {
		log.Fatal("Failed to begin transaction for demo form 2:", err)
	}
	defer tx.Rollback()

	deadline := now.Add(15 * 24 * time.Hour).Format("2006-01-02")
	result, err := tx.Exec(
		`INSERT INTO witness_sampling_forms (form_no, project_name, sampling_location, sampling_date, material_name, material_spec, sample_quantity, sample_unit, deadline, status, current_handler_role, current_handler_id, created_by, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
		"JQCY-DEMO-0002", "滨江路桥项目", "B区桥墩", now.Add(-3*24*time.Hour).Format("2006-01-02"),
		"混凝土C30", "150mm立方体", "3组", "个", deadline,
		"draft", "registrar", zhangsanID, zhangsanID,
	)
	if err != nil {
		log.Fatal("Failed to insert demo form 2:", err)
	}
	formID, _ := result.LastInsertId()

	tx.Exec("INSERT INTO material_witnesses (form_id, witness_method, witness_result, witness_person, witness_date, description) VALUES (?, ?, ?, ?, ?, ?)",
		formID, "旁站见证", "合格", "张三", now.Add(-3*24*time.Hour).Format("2006-01-02"), "混凝土取样见证")

	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'submit', 'draft', 'draft', ?, '张三(登记员)', 'registrar', '', '缺少送检登记信息；缺少报告回收信息')",
		formID, zhangsanID)

	if err = tx.Commit(); err != nil {
		log.Fatal("Failed to commit demo form 2:", err)
	}
	log.Println("Seeded demo form 2: draft with missing materials")
}

func seedDemoForm3(zhangsanID, lisiID, wangwuID int64, now time.Time) {
	tx, err := DB.Begin()
	if err != nil {
		log.Fatal("Failed to begin transaction for demo form 3a:", err)
	}
	defer tx.Rollback()

	deadlineA := now.Add(2 * 24 * time.Hour).Format("2006-01-02")
	result, err := tx.Exec(
		`INSERT INTO witness_sampling_forms (form_no, project_name, sampling_location, sampling_date, material_name, material_spec, sample_quantity, sample_unit, deadline, status, current_handler_role, current_handler_id, created_by, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
		"JQCY-DEMO-0003", "南山隧道项目", "隧道入口段", now.Add(-5*24*time.Hour).Format("2006-01-02"),
		"防水卷材", "SBS改性沥青", "2组", "卷", deadlineA,
		"pending_supervisor", "supervisor", lisiID, zhangsanID,
	)
	if err != nil {
		log.Fatal("Failed to insert demo form 3a:", err)
	}
	formIDA, _ := result.LastInsertId()

	tx.Exec("INSERT INTO material_witnesses (form_id, witness_method, witness_result, witness_person, witness_date, description) VALUES (?, ?, ?, ?, ?, ?)",
		formIDA, "旁站见证", "合格", "张三", now.Add(-5*24*time.Hour).Format("2006-01-02"), "防水卷材取样见证")
	tx.Exec("INSERT INTO testing_registrations (form_id, test_item, test_standard, test_institution, sent_date, expected_return_date, sample_condition, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		formIDA, "不透水性试验", "GB/T328.10-2007", "省检测院", now.Add(-4*24*time.Hour).Format("2006-01-02"), now.Add(5*24*time.Hour).Format("2006-01-02"), "完好", "")
	tx.Exec("INSERT INTO report_recoveries (form_id, report_no, report_date, test_result, conclusion, receiver, receive_date, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		formIDA, "", "", "", "", "", "", "")

	tx.Exec("INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion) VALUES (?, 'submit', 'draft', 'pending_supervisor', ?, '张三(登记员)', 'registrar', '提交审核')",
		formIDA, zhangsanID)

	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'submit', 'draft', 'pending_supervisor', ?, '张三(登记员)', 'registrar', '提交审核', '')",
		formIDA, zhangsanID)

	if err = tx.Commit(); err != nil {
		log.Fatal("Failed to commit demo form 3a:", err)
	}
	log.Println("Seeded demo form 3a: approaching deadline")

	tx2, err := DB.Begin()
	if err != nil {
		log.Fatal("Failed to begin transaction for demo form 3b:", err)
	}
	defer tx2.Rollback()

	deadlineB := now.Add(-5 * 24 * time.Hour).Format("2006-01-02")
	result2, err := tx2.Exec(
		`INSERT INTO witness_sampling_forms (form_no, project_name, sampling_location, sampling_date, material_name, material_spec, sample_quantity, sample_unit, deadline, status, current_handler_role, current_handler_id, created_by, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
		"JQCY-DEMO-0004", "地铁3号线项目", "C标段", now.Add(-8*24*time.Hour).Format("2006-01-02"),
		"钢管脚手架", "Φ48×3.5", "4组", "根", deadlineB,
		"pending_reviewer", "reviewer", wangwuID, zhangsanID,
	)
	if err != nil {
		log.Fatal("Failed to insert demo form 3b:", err)
	}
	formIDB, _ := result2.LastInsertId()

	tx2.Exec("INSERT INTO material_witnesses (form_id, witness_method, witness_result, witness_person, witness_date, description) VALUES (?, ?, ?, ?, ?, ?)",
		formIDB, "旁站见证", "合格", "张三", now.Add(-8*24*time.Hour).Format("2006-01-02"), "钢管取样见证")
	tx2.Exec("INSERT INTO testing_registrations (form_id, test_item, test_standard, test_institution, sent_date, expected_return_date, sample_condition, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		formIDB, "抗压强度试验", "GB/T228.1-2021", "市检测中心", now.Add(-7*24*time.Hour).Format("2006-01-02"), now.Add(-1*24*time.Hour).Format("2006-01-02"), "完好", "")
	tx2.Exec("INSERT INTO report_recoveries (form_id, report_no, report_date, test_result, conclusion, receiver, receive_date, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		formIDB, "", "", "", "", "", "", "")

	tx2.Exec("INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion) VALUES (?, 'submit', 'draft', 'pending_supervisor', ?, '张三(登记员)', 'registrar', '提交审核')",
		formIDB, zhangsanID)
	tx2.Exec("INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion) VALUES (?, 'process', 'pending_supervisor', 'pending_reviewer', ?, '李四(审核主管)', 'supervisor', '审核通过')",
		formIDB, lisiID)

	tx2.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'submit', 'draft', 'pending_supervisor', ?, '张三(登记员)', 'registrar', '提交审核', '')",
		formIDB, zhangsanID)
	tx2.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'process', 'pending_supervisor', 'pending_reviewer', ?, '李四(审核主管)', 'supervisor', '审核通过', '')",
		formIDB, lisiID)

	if err = tx2.Commit(); err != nil {
		log.Fatal("Failed to commit demo form 3b:", err)
	}
	log.Println("Seeded demo form 3b: overdue")
}

func seedDemoForm4(zhangsanID, lisiID int64, now time.Time) {
	tx, err := DB.Begin()
	if err != nil {
		log.Fatal("Failed to begin transaction for demo form 4:", err)
	}
	defer tx.Rollback()

	deadline := now.Add(10 * 24 * time.Hour).Format("2006-01-02")
	result, err := tx.Exec(
		`INSERT INTO witness_sampling_forms (form_no, project_name, sampling_location, sampling_date, material_name, material_spec, sample_quantity, sample_unit, deadline, status, current_handler_role, current_handler_id, return_reason, created_by, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
		"JQCY-DEMO-0005", "高新区产业园项目", "D栋基础", now.Add(-7*24*time.Hour).Format("2006-01-02"),
		"水泥P.O42.5", "50kg/袋", "6组", "袋", deadline,
		"returned", "registrar", zhangsanID, "材料见证信息不完整，请补充送检登记和报告回收", zhangsanID,
	)
	if err != nil {
		log.Fatal("Failed to insert demo form 4:", err)
	}
	formID, _ := result.LastInsertId()

	tx.Exec("INSERT INTO material_witnesses (form_id, witness_method, witness_result, witness_person, witness_date, description) VALUES (?, ?, ?, ?, ?, ?)",
		formID, "旁站见证", "合格", "张三", now.Add(-7*24*time.Hour).Format("2006-01-02"), "水泥取样见证")
	tx.Exec("INSERT INTO testing_registrations (form_id, test_item, test_standard, test_institution, sent_date, expected_return_date, sample_condition, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		formID, "安定性试验", "GB/T17671-2021", "市检测中心", now.Add(-6*24*time.Hour).Format("2006-01-02"), now.Add(3*24*time.Hour).Format("2006-01-02"), "完好", "")
	tx.Exec("INSERT INTO report_recoveries (form_id, report_no, report_date, test_result, conclusion, receiver, receive_date, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		formID, "", "", "", "", "", "", "")

	tx.Exec("INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion) VALUES (?, 'submit', 'draft', 'pending_supervisor', ?, '张三(登记员)', 'registrar', '提交审核')",
		formID, zhangsanID)
	tx.Exec("INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion) VALUES (?, 'return', 'pending_supervisor', 'returned', ?, '李四(审核主管)', 'supervisor', '材料见证信息不完整，请补充送检登记和报告回收')",
		formID, lisiID)

	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'submit', 'draft', 'pending_supervisor', ?, '张三(登记员)', 'registrar', '提交审核', '')",
		formID, zhangsanID)
	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'return', 'pending_supervisor', 'returned', ?, '李四(审核主管)', 'supervisor', '退回原因: 材料见证信息不完整，请补充送检登记和报告回收', '')",
		formID, lisiID)

	if err = tx.Commit(); err != nil {
		log.Fatal("Failed to commit demo form 4:", err)
	}
	log.Println("Seeded demo form 4: returned with reason")
}

func seedDemoForm6(zhangsanID, lisiID, zhaoliuID int64, now time.Time) {
	tx, err := DB.Begin()
	if err != nil {
		log.Fatal("Failed to begin transaction for demo form 6:", err)
	}
	defer tx.Rollback()

	deadline := now.Add(7 * 24 * time.Hour).Format("2006-01-02")
	result, err := tx.Exec(
		`INSERT INTO witness_sampling_forms (form_no, project_name, sampling_location, sampling_date, material_name, material_spec, sample_quantity, sample_unit, deadline, status, current_handler_role, current_handler_id, created_by, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
		"JQCY-DEMO-0006", "城东新区道路项目", "K2+300路段", now.Add(-6*24*time.Hour).Format("2006-01-02"),
		"沥青混合料AC-13", "AC-13C", "3组", "桶", deadline,
		"pending_supervisor", "supervisor", zhaoliuID, zhangsanID,
	)
	if err != nil {
		log.Fatal("Failed to insert demo form 6:", err)
	}
	formID, _ := result.LastInsertId()

	tx.Exec("INSERT INTO material_witnesses (form_id, witness_method, witness_result, witness_person, witness_date, description) VALUES (?, ?, ?, ?, ?, ?)",
		formID, "旁站见证", "合格", "张三", now.Add(-6*24*time.Hour).Format("2006-01-02"), "沥青混合料取样见证")
	tx.Exec("INSERT INTO testing_registrations (form_id, test_item, test_standard, test_institution, sent_date, expected_return_date, sample_condition, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		formID, "马歇尔试验", "JTG E20-2011", "市检测中心", now.Add(-5*24*time.Hour).Format("2006-01-02"), now.Add(3*24*time.Hour).Format("2006-01-02"), "完好", "")
	tx.Exec("INSERT INTO report_recoveries (form_id, report_no, report_date, test_result, conclusion, receiver, receive_date, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		formID, "RPT-2024-0006", now.Add(1*24*time.Hour).Format("2006-01-02"), "合格", "符合要求", "张三", now.Add(2*24*time.Hour).Format("2006-01-02"), "")

	tx.Exec("INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion) VALUES (?, 'submit', 'draft', 'pending_supervisor', ?, '张三(登记员)', 'registrar', '提交审核')",
		formID, zhangsanID)

	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'submit', 'draft', 'pending_supervisor', ?, '张三(登记员)', 'registrar', '提交审核', '')",
		formID, zhangsanID)
	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'process', 'pending_supervisor', 'pending_supervisor', ?, '李四(审核主管)', 'supervisor', '', '当前处理人不是您，无法执行此操作')",
		formID, lisiID)

	if err = tx.Commit(); err != nil {
		log.Fatal("Failed to commit demo form 6:", err)
	}
	log.Println("Seeded demo form 6: same role different handler (zhaoliu)")
}

func seedDemoForm7(zhangsanID, lisiID int64, now time.Time) {
	tx, err := DB.Begin()
	if err != nil {
		log.Fatal("Failed to begin transaction for demo form 7:", err)
	}
	defer tx.Rollback()

	deadline := now.Add(5 * 24 * time.Hour).Format("2006-01-02")
	result, err := tx.Exec(
		`INSERT INTO witness_sampling_forms (form_no, project_name, sampling_location, sampling_date, material_name, material_spec, sample_quantity, sample_unit, deadline, status, current_handler_role, current_handler_id, version, created_by, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
		"JQCY-DEMO-0007", "污水处理厂项目", "二沉池基础", now.Add(-4*24*time.Hour).Format("2006-01-02"),
		"砂石垫层", "20-40mm", "4组", "m³", deadline,
		"pending_supervisor", "supervisor", lisiID, 2, zhangsanID,
	)
	if err != nil {
		log.Fatal("Failed to insert demo form 7:", err)
	}
	formID, _ := result.LastInsertId()

	tx.Exec("INSERT INTO material_witnesses (form_id, witness_method, witness_result, witness_person, witness_date, description) VALUES (?, ?, ?, ?, ?, ?)",
		formID, "旁站见证", "合格", "张三", now.Add(-4*24*time.Hour).Format("2006-01-02"), "砂石垫层取样见证")
	tx.Exec("INSERT INTO testing_registrations (form_id, test_item, test_standard, test_institution, sent_date, expected_return_date, sample_condition, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		formID, "颗粒级配试验", "GB/T14685-2011", "市检测中心", now.Add(-3*24*time.Hour).Format("2006-01-02"), now.Add(2*24*time.Hour).Format("2006-01-02"), "完好", "")
	tx.Exec("INSERT INTO report_recoveries (form_id, report_no, report_date, test_result, conclusion, receiver, receive_date, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		formID, "RPT-2024-0007", now.Format("2006-01-02"), "合格", "符合要求", "张三", now.Add(1*24*time.Hour).Format("2006-01-02"), "")

	tx.Exec("INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion) VALUES (?, 'submit', 'draft', 'pending_supervisor', ?, '张三(登记员)', 'registrar', '提交审核')",
		formID, zhangsanID)

	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'submit', 'draft', 'pending_supervisor', ?, '张三(登记员)', 'registrar', '提交审核', '')",
		formID, zhangsanID)
	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'submit', 'pending_supervisor', 'pending_supervisor', ?, '张三(登记员)', 'registrar', '', '数据版本不匹配，请刷新后重试')",
		formID, zhangsanID)

	if err = tx.Commit(); err != nil {
		log.Fatal("Failed to commit demo form 7:", err)
	}
	log.Println("Seeded demo form 7: old version for batch test (version=2)")
}

func seedDemoForm8(zhangsanID, lisiID int64, now time.Time) {
	tx, err := DB.Begin()
	if err != nil {
		log.Fatal("Failed to begin transaction for demo form 8:", err)
	}
	defer tx.Rollback()

	deadline := now.Add(12 * 24 * time.Hour).Format("2006-01-02")
	result, err := tx.Exec(
		`INSERT INTO witness_sampling_forms (form_no, project_name, sampling_location, sampling_date, material_name, material_spec, sample_quantity, sample_unit, deadline, status, current_handler_role, current_handler_id, return_reason, created_by, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
		"JQCY-DEMO-0008", "体育中心项目", "主体育场看台", now.Add(-8*24*time.Hour).Format("2006-01-02"),
		"预应力钢绞线", "Φs15.2", "2组", "根", deadline,
		"returned", "registrar", zhangsanID, "报告回收信息不完整", zhangsanID,
	)
	if err != nil {
		log.Fatal("Failed to insert demo form 8:", err)
	}
	formID, _ := result.LastInsertId()

	tx.Exec("INSERT INTO material_witnesses (form_id, witness_method, witness_result, witness_person, witness_date, description) VALUES (?, ?, ?, ?, ?, ?)",
		formID, "旁站见证", "合格", "张三", now.Add(-8*24*time.Hour).Format("2006-01-02"), "钢绞线取样见证")
	tx.Exec("INSERT INTO testing_registrations (form_id, test_item, test_standard, test_institution, sent_date, expected_return_date, sample_condition, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		formID, "拉伸试验", "GB/T5224-2014", "省检测院", now.Add(-7*24*time.Hour).Format("2006-01-02"), now.Add(4*24*time.Hour).Format("2006-01-02"), "完好", "")

	tx.Exec("INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion) VALUES (?, 'submit', 'draft', 'pending_supervisor', ?, '张三(登记员)', 'registrar', '提交审核')",
		formID, zhangsanID)
	tx.Exec("INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion) VALUES (?, 'process', 'pending_supervisor', 'pending_reviewer', ?, '李四(审核主管)', 'supervisor', '审核通过')",
		formID, lisiID)
	tx.Exec("INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion) VALUES (?, 'return', 'pending_reviewer', 'returned', ?, '李四(审核主管)', 'supervisor', '报告回收信息不完整')",
		formID, lisiID)

	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'submit', 'draft', 'pending_supervisor', ?, '张三(登记员)', 'registrar', '提交审核', '')",
		formID, zhangsanID)
	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'process', 'pending_supervisor', 'pending_reviewer', ?, '李四(审核主管)', 'supervisor', '审核通过', '')",
		formID, lisiID)
	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'return', 'pending_reviewer', 'returned', ?, '李四(审核主管)', 'supervisor', '退回原因: 报告回收信息不完整', '')",
		formID, lisiID)
	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'submit', 'returned', 'returned', ?, '张三(登记员)', 'registrar', '', '缺少报告回收信息')",
		formID, zhangsanID)

	if err = tx.Commit(); err != nil {
		log.Fatal("Failed to commit demo form 8:", err)
	}
	log.Println("Seeded demo form 8: returned missing report recovery")
}

func seedDemoForm9(qianqiID int64, now time.Time) {
	tx, err := DB.Begin()
	if err != nil {
		log.Fatal("Failed to begin transaction for demo form 9:", err)
	}
	defer tx.Rollback()

	deadline := now.Add(20 * 24 * time.Hour).Format("2006-01-02")
	result, err := tx.Exec(
		`INSERT INTO witness_sampling_forms (form_no, project_name, sampling_location, sampling_date, material_name, material_spec, sample_quantity, sample_unit, deadline, status, current_handler_role, current_handler_id, created_by, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
		"JQCY-DEMO-0009", "城北科技园项目", "A栋主体结构", now.Add(-2*24*time.Hour).Format("2006-01-02"),
		"蒸压加气混凝土砌块", "600×200×200mm", "8组", "块", deadline,
		"draft", "registrar", qianqiID, qianqiID,
	)
	if err != nil {
		log.Fatal("Failed to insert demo form 9:", err)
	}
	formID, _ := result.LastInsertId()

	tx.Exec("INSERT INTO material_witnesses (form_id, witness_method, witness_result, witness_person, witness_date, description) VALUES (?, ?, ?, ?, ?, ?)",
		formID, "平行检验", "合格", "钱七", now.Add(-2*24*time.Hour).Format("2006-01-02"), "加气块取样见证")
	tx.Exec("INSERT INTO testing_registrations (form_id, test_item, test_standard, test_institution, sent_date, expected_return_date, sample_condition, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		formID, "抗压强度试验", "GB/T11969-2020", "市检测中心", now.Add(-1*24*time.Hour).Format("2006-01-02"), now.Add(10*24*time.Hour).Format("2006-01-02"), "完好", "")

	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'submit', 'draft', 'draft', ?, '张三(登记员)', 'registrar', '', '当前处理人不是您，无法执行此操作')",
		formID, 1)

	if err = tx.Commit(); err != nil {
		log.Fatal("Failed to commit demo form 9:", err)
	}
	log.Println("Seeded demo form 9: same role different registrar (qianqi), non-handler submit failure")
}

func seedDemoForm10(zhangsanID, qianqiID, lisiID, zhaoliuID, wangwuID int64, now time.Time) {
	tx, err := DB.Begin()
	if err != nil {
		log.Fatal("Failed to begin transaction for demo form 10:", err)
	}
	defer tx.Rollback()

	deadline := now.Add(8 * 24 * time.Hour).Format("2006-01-02")
	result, err := tx.Exec(
		`INSERT INTO witness_sampling_forms (form_no, project_name, sampling_location, sampling_date, material_name, material_spec, sample_quantity, sample_unit, deadline, status, current_handler_role, current_handler_id, version, created_by, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
		"JQCY-DEMO-0010", "市民公园改造项目", "音乐喷泉基础", now.Add(-6*24*time.Hour).Format("2006-01-02"),
		"防水涂膜", "JS聚合物", "3组", "kg", deadline,
		"pending_supervisor", "supervisor", lisiID, 1, zhangsanID,
	)
	if err != nil {
		log.Fatal("Failed to insert demo form 10:", err)
	}
	formID, _ := result.LastInsertId()

	tx.Exec("INSERT INTO material_witnesses (form_id, witness_method, witness_result, witness_person, witness_date, description) VALUES (?, ?, ?, ?, ?, ?)",
		formID, "旁站见证", "合格", "张三", now.Add(-6*24*time.Hour).Format("2006-01-02"), "防水涂膜取样见证")
	tx.Exec("INSERT INTO testing_registrations (form_id, test_item, test_standard, test_institution, sent_date, expected_return_date, sample_condition, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		formID, "拉伸强度试验", "GB/T16777-2008", "省检测院", now.Add(-5*24*time.Hour).Format("2006-01-02"), now.Add(4*24*time.Hour).Format("2006-01-02"), "完好", "")
	tx.Exec("INSERT INTO report_recoveries (form_id, report_no, report_date, test_result, conclusion, receiver, receive_date, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		formID, "RPT-2024-0010", now.Add(-1*24*time.Hour).Format("2006-01-02"), "合格", "符合设计要求", "张三", now.Format("2006-01-02"), "")

	tx.Exec("INSERT INTO processing_records (form_id, action, from_status, to_status, operator_id, operator_name, operator_role, opinion) VALUES (?, 'submit', 'draft', 'pending_supervisor', ?, '张三(登记员)', 'registrar', '提交审核')",
		formID, zhangsanID)

	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'submit', 'draft', 'pending_supervisor', ?, '张三(登记员)', 'registrar', '提交审核', '')",
		formID, zhangsanID)
	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'process', 'pending_supervisor', 'pending_supervisor', ?, '赵六(备用审核主管)', 'supervisor', '', '当前处理人不是您，无法执行此操作')",
		formID, zhaoliuID)
	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'process', 'pending_supervisor', 'pending_supervisor', ?, '钱七(备用登记员)', 'registrar', '', '当前角色无权办理此表单')",
		formID, qianqiID)
	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'process', 'pending_supervisor', 'pending_supervisor', ?, '李四(审核主管)', 'supervisor', '', '数据版本不匹配，请刷新后重试')",
		formID, lisiID)
	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'process', 'pending_supervisor', 'pending_supervisor', ?, '李四(审核主管)', 'supervisor', '', '缺少版本信息，请刷新后重试')",
		formID, lisiID)
	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (?, 'batch_process', 'pending_supervisor', 'pending_supervisor', ?, '李四(审核主管)', 'supervisor', '', '见证取样单未选择或缺少版本信息')",
		formID, lisiID)

	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (0, 'create', '', '', ?, '李四(审核主管)', 'supervisor', '', '当前角色无权创建见证取样单')",
		lisiID)
	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (0, 'create', '', '', ?, '王五(复核负责人)', 'reviewer', '', '当前角色无权创建见证取样单')",
		wangwuID)
	tx.Exec("INSERT INTO audit_logs (form_id, action, before_status, after_status, operator_id, operator_name, operator_role, detail, failure_reason) VALUES (0, 'create', '', '', ?, '赵六(备用审核主管)', 'supervisor', '', '当前角色无权创建见证取样单')",
		zhaoliuID)

	if err = tx.Commit(); err != nil {
		log.Fatal("Failed to commit demo form 10:", err)
	}
	log.Println("Seeded demo form 10: comprehensive failure scenarios (handler mismatch, role denied, version conflict, batch missing version, create role denied)")
}
