package db

import (
	"database/sql"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"time"

	_ "github.com/mattn/go-sqlite3"
)

var DB *sql.DB

func Init(dbPath string) error {
	dir := filepath.Dir(dbPath)
	if dir != "." {
		os.MkdirAll(dir, 0755)
	}

	var err error
	DB, err = sql.Open("sqlite3", dbPath+"?_foreign_keys=on")
	if err != nil {
		return fmt.Errorf("failed to open database: %w", err)
	}

	DB.SetMaxOpenConns(1)

	if err = createTables(); err != nil {
		return fmt.Errorf("failed to create tables: %w", err)
	}

	if err = seedDemoData(); err != nil {
		return fmt.Errorf("failed to seed demo data: %w", err)
	}

	log.Println("Database initialized successfully")
	return nil
}

func createTables() error {
	statements := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id TEXT PRIMARY KEY,
			username TEXT UNIQUE NOT NULL,
			password TEXT NOT NULL,
			name TEXT NOT NULL,
			role TEXT NOT NULL,
			token TEXT NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS after_sales_orders (
			id TEXT PRIMARY KEY,
			order_no TEXT UNIQUE NOT NULL,
			live_stream_id TEXT,
			product_id TEXT,
			product_name TEXT NOT NULL,
			buyer_id TEXT,
			buyer_name TEXT NOT NULL,
			refund_amount REAL NOT NULL DEFAULT 0,
			reason TEXT,
			status TEXT NOT NULL DEFAULT 'pending_accept',
			current_handler TEXT NOT NULL DEFAULT 'auditor',
			version INTEGER NOT NULL DEFAULT 1,
			is_overdue INTEGER NOT NULL DEFAULT 0,
			deadline_at DATETIME NOT NULL,
			created_by TEXT NOT NULL,
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL,
			import_batch_id TEXT
		)`,
		`CREATE TABLE IF NOT EXISTS attachments (
			id TEXT PRIMARY KEY,
			order_id TEXT NOT NULL,
			file_name TEXT NOT NULL,
			file_type TEXT,
			file_url TEXT NOT NULL,
			uploaded_by TEXT NOT NULL,
			uploaded_at DATETIME NOT NULL,
			FOREIGN KEY (order_id) REFERENCES after_sales_orders(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS process_records (
			id TEXT PRIMARY KEY,
			order_id TEXT NOT NULL,
			action TEXT NOT NULL,
			from_status TEXT NOT NULL,
			to_status TEXT NOT NULL,
			operator_id TEXT NOT NULL,
			operator_name TEXT NOT NULL,
			operator_role TEXT NOT NULL,
			evidence_required TEXT,
			evidence_provided TEXT,
			remark TEXT,
			version INTEGER NOT NULL,
			created_at DATETIME NOT NULL,
			FOREIGN KEY (order_id) REFERENCES after_sales_orders(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS audit_notes (
			id TEXT PRIMARY KEY,
			order_id TEXT NOT NULL,
			note_type TEXT NOT NULL,
			content TEXT NOT NULL,
			operator_id TEXT NOT NULL,
			operator_name TEXT NOT NULL,
			operator_role TEXT NOT NULL,
			created_at DATETIME NOT NULL,
			FOREIGN KEY (order_id) REFERENCES after_sales_orders(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS exception_reasons (
			id TEXT PRIMARY KEY,
			order_id TEXT NOT NULL,
			reason_code TEXT NOT NULL,
			description TEXT NOT NULL,
			detail TEXT NOT NULL,
			resolved INTEGER NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL,
			resolved_at DATETIME,
			FOREIGN KEY (order_id) REFERENCES after_sales_orders(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS import_batches (
			id TEXT PRIMARY KEY,
			batch_no TEXT UNIQUE NOT NULL,
			source TEXT NOT NULL,
			file_name TEXT,
			total_count INTEGER NOT NULL DEFAULT 0,
			success_count INTEGER NOT NULL DEFAULT 0,
			failed_count INTEGER NOT NULL DEFAULT 0,
			imported_by TEXT NOT NULL,
			imported_at DATETIME NOT NULL,
			remark TEXT
		)`,
		`CREATE TABLE IF NOT EXISTS import_batch_results (
			id TEXT PRIMARY KEY,
			batch_id TEXT NOT NULL,
			order_no TEXT NOT NULL,
			row_num INTEGER NOT NULL DEFAULT 0,
			success INTEGER NOT NULL,
			error_code TEXT,
			message TEXT,
			retry_batch_id TEXT,
			original_result_id TEXT,
			created_at DATETIME NOT NULL,
			FOREIGN KEY (batch_id) REFERENCES import_batches(id) ON DELETE CASCADE
		)`,
		`CREATE TABLE IF NOT EXISTS batch_audit_log (
			id TEXT PRIMARY KEY,
			action TEXT NOT NULL,
			operator_id TEXT NOT NULL,
			operator_name TEXT NOT NULL,
			operator_role TEXT NOT NULL DEFAULT '',
			total_count INTEGER NOT NULL DEFAULT 0,
			success_count INTEGER NOT NULL DEFAULT 0,
			failed_count INTEGER NOT NULL DEFAULT 0,
			retry_source_id TEXT,
			remark TEXT,
			created_at DATETIME NOT NULL
		)`,
	}

	for _, stmt := range statements {
		if _, err := DB.Exec(stmt); err != nil {
			return fmt.Errorf("failed to execute statement: %w\nStatement: %s", err, stmt)
		}
	}

	return nil
}

func seedDemoData() error {
	var userCount int
	DB.QueryRow("SELECT COUNT(*) FROM users").Scan(&userCount)
	if userCount > 0 {
		return nil
	}

	now := time.Now()

	demoUsers := []struct {
		ID       string
		Username string
		Password string
		Name     string
		Role     string
		Token    string
	}{
		{"u_registrar", "registrar", "123456", "张登记", "registrar", "token_registrar_demo"},
		{"u_auditor", "auditor", "123456", "李审核", "auditor", "token_auditor_demo"},
		{"u_reviewer", "reviewer", "123456", "王复核", "reviewer", "token_reviewer_demo"},
		{"u_admin", "admin", "123456", "赵管理", "admin", "token_admin_demo"},
	}

	for _, u := range demoUsers {
		_, err := DB.Exec(
			"INSERT INTO users (id, username, password, name, role, token) VALUES (?, ?, ?, ?, ?, ?)",
			u.ID, u.Username, u.Password, u.Name, u.Role, u.Token,
		)
		if err != nil {
			return err
		}
	}

	var orderCount int
	DB.QueryRow("SELECT COUNT(*) FROM after_sales_orders").Scan(&orderCount)
	if orderCount > 0 {
		return nil
	}

	demoOrders := []struct {
		ID           string
		OrderNo      string
		LiveStreamID string
		ProductID    string
		ProductName  string
		BuyerID      string
		BuyerName    string
		RefundAmount float64
		Reason       string
		Status       string
		Handler      string
		Deadline     time.Time
		CreatedBy    string
		CreatedAt    time.Time
	}{
		{
			"o_normal_flow", "AS20250101001", "LIVE20250101", "P001",
			"直播间专属限量款口红", "B1001", "张三", 199.00,
			"商品与直播描述不符，颜色偏差较大",
			"pending_accept", "auditor",
			now.Add(24 * time.Hour),
			"u_registrar", now.Add(-2 * time.Hour),
		},
		{
			"o_missing_evidence", "AS20250101002", "LIVE20250101", "P002",
			"达人推荐精华液套装", "B1002", "李四", 599.00,
			"收到货时包装破损，商品漏液（缺少照片证据）",
			"accepted", "auditor",
			now.Add(12 * time.Hour),
			"u_registrar", now.Add(-5 * time.Hour),
		},
		{
			"o_overdue", "AS20250101003", "LIVE20250102", "P003",
			"618直播间秒杀款手机", "B1003", "王五", 2999.00,
			"收到手机后发现屏幕有划痕",
			"pending_accept", "auditor",
			now.Add(-2 * time.Hour),
			"u_registrar", now.Add(-48 * time.Hour),
		},
		{
			"o_status_conflict", "AS20250101004", "LIVE20250102", "P004",
			"直播间推荐护肤套装", "B1004", "赵六", 399.00,
			"护肤品过敏（已退回补正，存在状态冲突风险）",
			"returned", "registrar",
			now.Add(6 * time.Hour),
			"u_registrar", now.Add(-8 * time.Hour),
		},
		{
			"o_pending_review", "AS20250101005", "LIVE20250103", "P005",
			"直播专属服饰套装", "B1005", "孙七", 459.00,
			"尺码不合适，已核验完成待复核",
			"pending_review", "reviewer",
			now.Add(36 * time.Hour),
			"u_registrar", now.Add(-20 * time.Hour),
		},
		{
			"o_review_passed", "AS20250101006", "LIVE20250103", "P006",
			"直播间数码配件", "B1006", "周八", 129.00,
			"配件型号不符，已验收通过",
			"review_passed", "reviewer",
			now.Add(72 * time.Hour),
			"u_registrar", now.Add(-30 * time.Hour),
		},
		{
			"o_reviewer_accepted", "AS20250101007", "LIVE20250104", "P007",
			"直播专享美妆礼盒", "B1007", "吴九", 899.00,
			"商品有瑕疵，复核负责人已接单待验收",
			"pending_review", "reviewer",
			now.Add(18 * time.Hour),
			"u_registrar", now.Add(-12 * time.Hour),
		},
		{
			"o_version_conflict", "AS20250101008", "LIVE20250104", "P008",
			"直播间秒杀零食大礼包", "B1008", "郑十", 88.00,
			"零食已过期，存在版本冲突风险（演示用）",
			"accepted", "auditor",
			now.Add(20 * time.Hour),
			"u_registrar", now.Add(-15 * time.Hour),
		},
	}

	for _, o := range demoOrders {
		isOverdue := 0
		if o.Deadline.Before(now) {
			isOverdue = 1
		}
		orderVersion := 1
		if o.ID == "o_version_conflict" {
			orderVersion = 3
		}
		if o.ID == "o_status_conflict" || o.ID == "o_missing_evidence" {
			orderVersion = 2
		}
		if o.ID == "o_pending_review" || o.ID == "o_review_passed" || o.ID == "o_reviewer_accepted" {
			orderVersion = 2
		}
		_, err := DB.Exec(`
			INSERT INTO after_sales_orders
			(id, order_no, live_stream_id, product_id, product_name, buyer_id, buyer_name,
			 refund_amount, reason, status, current_handler, version, is_overdue,
			 deadline_at, created_by, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`,
			o.ID, o.OrderNo, o.LiveStreamID, o.ProductID, o.ProductName,
			o.BuyerID, o.BuyerName, o.RefundAmount, o.Reason,
			o.Status, o.Handler, orderVersion, isOverdue,
			o.Deadline, o.CreatedBy, o.CreatedAt, o.CreatedAt,
		)
		if err != nil {
			return fmt.Errorf("failed to insert order %s: %w", o.OrderNo, err)
		}
	}

	exceptions := []struct {
		ID          string
		OrderID     string
		ReasonCode  string
		Description string
		Detail      string
		Resolved    int
		CreatedAt   time.Time
	}{
		{
			"e_overdue_1", "o_overdue", "overdue",
			"售后处理单已超期未处理",
			"截止时间为" + now.Add(-2*time.Hour).Format("2006-01-02 15:04:05") + "，已超期2小时",
			0, now.Add(-30 * time.Minute),
		},
		{
			"e_status_1", "o_status_conflict", "status_conflict",
			"状态回退可能导致流程冲突",
			"该单从 processing 退回至 returned，需补正后重新提交",
			0, now.Add(-4 * time.Hour),
		},
		{
			"e_missing_1", "o_missing_evidence", "missing_evidence",
			"核验时缺少必要证据",
			"当前缺少商品破损照片、退货物流凭证等关键证据",
			0, now.Add(-2 * time.Hour),
		},
		{
			"e_version_1", "o_version_conflict", "data_conflict",
			"版本冲突风险提示（演示样例）",
			"当前订单版本号 v3，若基于旧版本提交将触发乐观锁冲突",
			0, now.Add(-1 * time.Hour),
		},
	}

	for _, e := range exceptions {
		_, err := DB.Exec(`
			INSERT INTO exception_reasons (id, order_id, reason_code, description, detail, resolved, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?)
		`, e.ID, e.OrderID, e.ReasonCode, e.Description, e.Detail, e.Resolved, e.CreatedAt)
		if err != nil {
			return err
		}
	}

	_, err := DB.Exec(`
		INSERT INTO process_records
		(id, order_id, action, from_status, to_status, operator_id, operator_name, operator_role,
		 evidence_required, evidence_provided, remark, version, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"pr_review_1", "o_pending_review",
		"核验通过", "pending_accept", "pending_review",
		"u_auditor", "李审核", "auditor",
		`["refund_application","proof_of_purchase","product_photo"]`,
		`["refund_application","proof_of_purchase","product_photo"]`,
		"已核验退货申请、购买凭证和商品照片，提交复核",
		2, now.Add(-10*time.Hour),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO process_records
		(id, order_id, action, from_status, to_status, operator_id, operator_name, operator_role,
		 evidence_required, evidence_provided, remark, version, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"pr_passed_1", "o_review_passed",
		"验收通过", "pending_review", "review_passed",
		"u_reviewer", "王复核", "reviewer",
		`["refund_application","return_shipping"]`,
		`["refund_application","return_shipping"]`,
		"复核验证退货物流凭证无误，验收通过",
		2, now.Add(-25*time.Hour),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO process_records
		(id, order_id, action, from_status, to_status, operator_id, operator_name, operator_role,
		 evidence_required, evidence_provided, remark, version, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"pr_return_1", "o_status_conflict",
		"退回补正", "processing", "returned",
		"u_auditor", "李审核", "auditor",
		`["refund_application","product_photo"]`,
		`["refund_application"]`,
		"缺少商品破损照片证据，退回补正",
		2, now.Add(-4*time.Hour),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO process_records
		(id, order_id, action, from_status, to_status, operator_id, operator_name, operator_role,
		 evidence_required, evidence_provided, remark, version, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"pr_accept_1", "o_missing_evidence",
		"接单", "pending_accept", "accepted",
		"u_auditor", "李审核", "auditor",
		`[]`, `[]`, "已接单，开始核验",
		2, now.Add(-3*time.Hour),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO process_records
		(id, order_id, action, from_status, to_status, operator_id, operator_name, operator_role,
		 evidence_required, evidence_provided, remark, version, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"pr_reviewer_accept_1", "o_reviewer_accepted",
		"复核接单", "pending_review", "pending_review",
		"u_reviewer", "王复核", "reviewer",
		`[]`, `[]`, "复核负责人已接单，开始验收资料",
		2, now.Add(-2*time.Hour),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO process_records
		(id, order_id, action, from_status, to_status, operator_id, operator_name, operator_role,
		 evidence_required, evidence_provided, remark, version, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"pr_reviewer_accept_audit", "o_reviewer_accepted",
		"核验通过", "pending_accept", "pending_review",
		"u_auditor", "李审核", "auditor",
		`["refund_application","product_photo","return_shipping"]`,
		`["refund_application","product_photo","return_shipping"]`,
		"已核验退货申请、商品照片和物流凭证，提交复核",
		2, now.Add(-6*time.Hour),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO process_records
		(id, order_id, action, from_status, to_status, operator_id, operator_name, operator_role,
		 evidence_required, evidence_provided, remark, version, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"pr_version_audit_1", "o_version_conflict",
		"接单", "pending_accept", "accepted",
		"u_auditor", "李审核", "auditor",
		`[]`, `[]`, "已接单（演示版本冲突样例）",
		2, now.Add(-10*time.Hour),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO process_records
		(id, order_id, action, from_status, to_status, operator_id, operator_name, operator_role,
		 evidence_required, evidence_provided, remark, version, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"pr_version_audit_2", "o_version_conflict",
		"核验中补充", "accepted", "accepted",
		"u_auditor", "李审核", "auditor",
		`[]`, `[]`, "二次确认核验资料（版本号提升到v3）",
		3, now.Add(-5*time.Hour),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO process_records
		(id, order_id, action, from_status, to_status, operator_id, operator_name, operator_role,
		 evidence_required, evidence_provided, remark, version, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"pr_return_registrar_1", "o_status_conflict",
		"登记员建单", "", "pending_accept",
		"u_registrar", "张登记", "registrar",
		`[]`, `[]`, "售后单初始登记（已退回补正）",
		1, now.Add(-12*time.Hour),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO process_records
		(id, order_id, action, from_status, to_status, operator_id, operator_name, operator_role,
		 evidence_required, evidence_provided, remark, version, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"pr_registrar_retry_1", "o_status_conflict",
		"补正重试", "returned", "returned",
		"u_registrar", "张登记", "registrar",
		`["hospital_certificate","allergy_photo"]`,
		`["hospital_certificate","allergy_photo"]`,
		"已补充医院诊断证明和过敏部位照片，等待审核主管重新核验",
		2, now.Add(-2*time.Hour),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO audit_notes
		(id, order_id, operator_id, operator_name, operator_role, note_type, content, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"an_review_1", "o_pending_review",
		"u_reviewer", "王复核", "reviewer",
		"normal", "复核人备注：该单资料齐全，建议今日内完成验收",
		now.Add(-8*time.Hour),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO audit_notes
		(id, order_id, operator_id, operator_name, operator_role, note_type, content, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"an_return_1", "o_status_conflict",
		"u_auditor", "李审核", "auditor",
		"warning", "退回原因：缺少商品过敏部位照片和医院诊断证明，需登记员补充后重新提交",
		now.Add(-4*time.Hour),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO audit_notes
		(id, order_id, operator_id, operator_name, operator_role, note_type, content, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"an_reviewer_accept_1", "o_reviewer_accepted",
		"u_reviewer", "王复核", "reviewer",
		"normal", "复核接单备注：美妆礼盒瑕疵问题较明确，核对完退款凭证后直接通过",
		now.Add(-1*time.Hour),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO audit_notes
		(id, order_id, operator_id, operator_name, operator_role, note_type, content, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"an_version_1", "o_version_conflict",
		"u_admin", "赵管理", "admin",
		"warning", "演示样例：该单当前版本v3，使用旧版本号提交将触发版本冲突错误",
		now.Add(-30*time.Minute),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO import_batches
		(id, batch_no, source, file_name, total_count, success_count, failed_count,
		 imported_by, imported_at, remark)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"ib_partial_1", "BATCH20250115001", "offline_excel", "1月15日直播售后台账.xlsx",
		5, 3, 2,
		"张登记", now.Add(-6*time.Hour),
		"批量导入部分成功演示样例：2条因缺字段/重复导入失败",
	)
	if err != nil {
		return err
	}

	batchResults := []struct {
		ID        string
		BatchID   string
		OrderNo   string
		RowNum    int
		Success   int
		ErrorCode string
		Message   string
		CreatedAt time.Time
	}{
		{
			"ibr_1", "ib_partial_1", "AS20250115001", 1,
			1, "", "导入成功（正常数据）", now.Add(-6*time.Hour + 5*time.Minute),
		},
		{
			"ibr_2", "ib_partial_1", "AS20250115002", 2,
			1, "", "导入成功（正常数据）", now.Add(-6*time.Hour + 5*time.Minute),
		},
		{
			"ibr_3", "ib_partial_1", "AS20250115003", 3,
			1, "", "导入成功（正常数据）", now.Add(-6*time.Hour + 5*time.Minute),
		},
		{
			"ibr_4", "ib_partial_1", "AS20250115004", 4,
			0, "missing_field", "导入失败：缺少退款金额和买家ID字段", now.Add(-6*time.Hour + 5*time.Minute),
		},
		{
			"ibr_5", "ib_partial_1", "AS20250101001", 5,
			0, "duplicate", "导入失败：订单号 AS20250101001 已存在，重复导入拦截", now.Add(-6*time.Hour + 5*time.Minute),
		},
	}

	for _, br := range batchResults {
		_, err := DB.Exec(`
			INSERT INTO import_batch_results
			(id, batch_id, order_no, row_num, success, error_code, message, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		`, br.ID, br.BatchID, br.OrderNo, br.RowNum, br.Success, br.ErrorCode, br.Message, br.CreatedAt)
		if err != nil {
			return err
		}
	}

	_, err = DB.Exec(`
		INSERT INTO audit_notes
		(id, order_id, operator_id, operator_name, operator_role, note_type, content, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"an_review_passed_1", "o_review_passed",
		"u_reviewer", "王复核", "reviewer",
		"success", "复核通过：退货物流单号 SF1234567890 已验证签收，退款 129.00 元已核准",
		now.Add(-24*time.Hour),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO audit_notes
		(id, order_id, operator_id, operator_name, operator_role, note_type, content, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"an_registrar_retry_1", "o_status_conflict",
		"u_registrar", "张登记", "registrar",
		"normal", "补正重试：已补充医院诊断证明和过敏部位照片，等待重新核验",
		now.Add(-2*time.Hour),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO batch_audit_log
		(id, action, operator_id, operator_name, operator_role, total_count, success_count, failed_count, remark, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"bal_import_1", "import",
		"u_registrar", "张登记", "registrar",
		5, 3, 2,
		"批量导入演示样例：1月15日直播售后台账.xlsx，3条成功2条失败（缺字段/重复导入）",
		now.Add(-6*time.Hour),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO batch_audit_log
		(id, action, operator_id, operator_name, operator_role, total_count, success_count, failed_count, remark, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"bal_review_1", "review",
		"u_reviewer", "王复核", "reviewer",
		3, 2, 1,
		"批量复核验收：2条通过1条因缺物流凭证失败（MISSING_EVIDENCE）",
		now.Add(-20*time.Hour),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO batch_audit_log
		(id, action, operator_id, operator_name, operator_role, total_count, success_count, failed_count, remark, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"bal_accept_1", "accept",
		"u_auditor", "李审核", "auditor",
		4, 3, 1,
		"批量接单：3条成功1条因越权被拒绝（UNAUTHORIZED）",
		now.Add(-15*time.Hour),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO import_batches
		(id, batch_no, source, file_name, total_count, success_count, failed_count, imported_by, imported_at, remark)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"ib_retry_1", "RETRY20250115001", "retry", "1月15日直播售后台账-重试.xlsx",
		2, 1, 1,
		"张登记", now.Add(-3*time.Hour),
		"重试批次：来源于 BATCH20250115001 的 2 条失败项，1条补正后成功1条仍失败",
	)
	if err != nil {
		return err
	}

	retryResults := []struct {
		ID                string
		BatchID           string
		OrderNo           string
		RowNum            int
		Success           int
		ErrorCode         string
		Message           string
		RetryBatchID      string
		OriginalResultID  string
		CreatedAt         time.Time
	}{
		{
			"ibr_retry_1", "ib_retry_1", "AS20250115004", 1,
			1, "", "重试导入成功：已补充退款金额和买家ID",
			"ib_partial_1", "ibr_4", now.Add(-3*time.Hour + 5*time.Minute),
		},
		{
			"ibr_retry_2", "ib_retry_1", "AS20250101001", 2,
			0, "duplicate", "重试导入仍失败：订单号 AS20250101001 依然存在，无法覆盖",
			"ib_partial_1", "ibr_5", now.Add(-3*time.Hour + 5*time.Minute),
		},
	}

	for _, br := range retryResults {
		_, err := DB.Exec(`
			INSERT INTO import_batch_results
			(id, batch_id, order_no, row_num, success, error_code, message, retry_batch_id, original_result_id, created_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`, br.ID, br.BatchID, br.OrderNo, br.RowNum, br.Success, br.ErrorCode, br.Message,
			br.RetryBatchID, br.OriginalResultID, br.CreatedAt)
		if err != nil {
			return err
		}
	}

	_, err = DB.Exec(`
		INSERT INTO batch_audit_log
		(id, action, operator_id, operator_name, operator_role, total_count, success_count, failed_count, retry_source_id, remark, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"bal_retry_import_1", "retry_import",
		"u_registrar", "张登记", "registrar",
		2, 1, 1,
		"ib_partial_1",
		"重试导入：来源于批次 BATCH20250115001 的2条失败项，1条补正成功1条仍重复",
		now.Add(-3*time.Hour),
	)
	if err != nil {
		return err
	}

	_, err = DB.Exec(`
		INSERT INTO batch_audit_log
		(id, action, operator_id, operator_name, operator_role, total_count, success_count, failed_count, retry_source_id, remark, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		"bal_retry_review_1", "retry_review",
		"u_reviewer", "王复核", "reviewer",
		1, 0, 1,
		"bal_review_1",
		"重试复核：来源于批次复核日志 bal_review_1 的1条缺证据失败项，仍缺证据",
		now.Add(-1*time.Hour),
	)
	if err != nil {
		return err
	}

	return nil
}
