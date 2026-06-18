package database

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"

	_ "github.com/mattn/go-sqlite3"
)

var DB *sql.DB

func InitDB(dbPath string) error {
	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return fmt.Errorf("create db directory: %w", err)
	}

	var err error
	DB, err = sql.Open("sqlite3", dbPath+"?_journal_mode=WAL&_busy_timeout=5000")
	if err != nil {
		return fmt.Errorf("open db: %w", err)
	}

	if err = DB.Ping(); err != nil {
		return fmt.Errorf("ping db: %w", err)
	}

	if err = migrateTables(); err != nil {
		return fmt.Errorf("migrate tables: %w", err)
	}

	if err = seedDemoData(); err != nil {
		return fmt.Errorf("seed demo data: %w", err)
	}

	if err = seedImportDemoData(); err != nil {
		return fmt.Errorf("seed import demo data: %w", err)
	}

	return nil
}

func migrateTables() error {
	sqls := []string{
		`CREATE TABLE IF NOT EXISTS service_orders (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_no TEXT NOT NULL UNIQUE,
			machine_name TEXT NOT NULL DEFAULT '',
			machine_no TEXT NOT NULL DEFAULT '',
			reserve_date TEXT NOT NULL DEFAULT '',
			work_type TEXT NOT NULL DEFAULT '',
			work_area TEXT NOT NULL DEFAULT '',
			operator_name TEXT NOT NULL DEFAULT '',
			responsible_name TEXT NOT NULL DEFAULT '',
			priority TEXT NOT NULL DEFAULT 'normal',
			deadline TEXT NOT NULL DEFAULT '',
			status TEXT NOT NULL DEFAULT 'pending_sign',
			scene TEXT NOT NULL DEFAULT 'normal',
			fee_amount REAL NOT NULL DEFAULT 0,
			fee_status TEXT NOT NULL DEFAULT 'unsettled',
			work_confirmed INTEGER NOT NULL DEFAULT 0,
			work_confirm_at TEXT,
			evidence_path TEXT NOT NULL DEFAULT '',
			anomaly_reason TEXT NOT NULL DEFAULT '',
			audit_remark TEXT NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS import_records (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			batch_no TEXT NOT NULL,
			order_no TEXT NOT NULL DEFAULT '',
			action TEXT NOT NULL DEFAULT '',
			result TEXT NOT NULL DEFAULT '',
			detail TEXT NOT NULL DEFAULT '',
			raw_payload TEXT NOT NULL DEFAULT '',
			retry_status TEXT NOT NULL DEFAULT 'none',
			retry_count INTEGER NOT NULL DEFAULT 0,
			last_retry_at TEXT,
			audit_remark TEXT NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS operation_logs (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_id INTEGER NOT NULL,
			order_no TEXT NOT NULL DEFAULT '',
			operator TEXT NOT NULL DEFAULT '',
			role TEXT NOT NULL DEFAULT '',
			action TEXT NOT NULL DEFAULT '',
			from_status TEXT NOT NULL DEFAULT '',
			to_status TEXT NOT NULL DEFAULT '',
			remark TEXT NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE INDEX IF NOT EXISTS idx_service_orders_status ON service_orders(status)`,
		`CREATE INDEX IF NOT EXISTS idx_service_orders_responsible ON service_orders(responsible_name)`,
		`CREATE INDEX IF NOT EXISTS idx_service_orders_priority ON service_orders(priority)`,
		`CREATE INDEX IF NOT EXISTS idx_service_orders_deadline ON service_orders(deadline)`,
		`CREATE INDEX IF NOT EXISTS idx_import_records_batch ON import_records(batch_no)`,
		`CREATE INDEX IF NOT EXISTS idx_operation_logs_order ON operation_logs(order_id)`,
	}

	for _, s := range sqls {
		if _, err := DB.Exec(s); err != nil {
			return err
		}
	}

	alterSQLs := []string{
		`ALTER TABLE service_orders ADD COLUMN work_confirm_at TEXT`,
		`ALTER TABLE import_records ADD COLUMN raw_payload TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE import_records ADD COLUMN retry_status TEXT NOT NULL DEFAULT 'none'`,
		`ALTER TABLE import_records ADD COLUMN retry_count INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE import_records ADD COLUMN last_retry_at TEXT`,
		`ALTER TABLE import_records ADD COLUMN audit_remark TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE operation_logs ADD COLUMN role TEXT NOT NULL DEFAULT ''`,
	}
	for _, a := range alterSQLs {
		DB.Exec(a)
	}

	migrationSQLs := []string{
		`UPDATE import_records SET raw_payload='' WHERE raw_payload IS NULL`,
		`UPDATE import_records SET audit_remark='' WHERE audit_remark IS NULL`,
		`UPDATE import_records SET retry_count=0 WHERE retry_count IS NULL`,
		`UPDATE operation_logs SET role='' WHERE role IS NULL`,
		`UPDATE import_records SET retry_status='pending_manual' WHERE result='conflict' AND (retry_status IS NULL OR retry_status='' OR retry_status='none' OR retry_status='failed')`,
		`UPDATE import_records SET retry_status='pending' WHERE result='failed' AND (retry_status IS NULL OR retry_status='' OR retry_status='none')`,
		`UPDATE import_records SET retry_status='none' WHERE retry_status IS NULL OR retry_status=''`,
	}
	for _, m := range migrationSQLs {
		DB.Exec(m)
	}

	postIndexSQLs := []string{
		`CREATE INDEX IF NOT EXISTS idx_service_orders_audit ON service_orders(audit_remark)`,
		`CREATE INDEX IF NOT EXISTS idx_import_records_retry ON import_records(retry_status)`,
	}
	for _, p := range postIndexSQLs {
		if _, err := DB.Exec(p); err != nil {
			return err
		}
	}

	return nil
}

func seedDemoData() error {
	demoOrders := []struct {
		orderNo, machineName, machineNo, reserveDate, workType, workArea, operatorName, responsibleName, priority, deadline, status, scene, feeStatus, evidencePath, anomalyReason, auditRemark string
		feeAmount                                                                                                                                                                           float64
		workConfirmed                                                                                                                                                                       bool
	}{
		{"NJ-2026-001", "收割机-A3", "SM-A3-001", "2026-06-25", "收割", "东区3号田", "张农技", "李主任", "high", "2026-06-28", "pending_sign", "normal", "unsettled", "", "", "", 1500, false},
		{"NJ-2026-002", "插秧机-B1", "CY-B1-002", "2026-06-26", "插秧", "西区5号田", "王农技", "赵主任", "normal", "2026-06-30", "anomaly_return", "missing_evidence", "unsettled", "", "缺作业照片", "证据不足需补正", 2000, false},
		{"NJ-2026-003", "拖拉机-C2", "TL-C2-003", "2026-06-20", "翻耕", "南区1号田", "陈农技", "李主任", "high", "2026-06-22", "sign_completed", "overdue", "settled", "/evidence/nj003.jpg", "", "逾期签收", 800, true},
		{"NJ-2026-004", "播种机-D1", "BZ-D1-004", "2026-06-27", "播种", "北区2号田", "刘农技", "赵主任", "normal", "2026-07-01", "pending_sign", "normal", "unsettled", "", "", "", 1200, false},
		{"NJ-2026-005", "植保机-E4", "ZB-E4-005", "2026-06-18", "植保", "东区7号田", "张农技", "李主任", "low", "2026-06-20", "anomaly_return", "returned_correction", "unsettled", "", "费用异议退回补正", "退回补正费用项", 600, false},
		{"NJ-2026-006", "收割机-A1", "SM-A1-006", "2026-06-28", "收割", "西区3号田", "王农技", "赵主任", "high", "2026-06-30", "pending_sign", "status_conflict", "unsettled", "", "", "状态冲突待核实", 1800, false},
		{"NJ-2026-007", "拖拉机-F2", "TL-F2-007", "2026-06-22", "翻耕", "南区6号田", "陈农技", "李主任", "high", "2026-06-25", "anomaly_return", "returned_correction", "unsettled", "/evidence/nj007_partial.jpg", "证据不完整需补正", "田间管理员补齐材料中", 900, false},
		{"NJ-2026-008", "植保机-G1", "ZB-G1-008", "2026-06-15", "植保", "北区8号田", "刘农技", "赵主任", "normal", "2026-06-18", "sign_completed", "normal", "settled", "/evidence/nj008.jpg", "", "正常签收归档", 500, true},
		{"NJ-2026-011", "插秧机-H1", "CY-H1-011", "2026-07-01", "插秧", "西区5号田", "吴农技", "郑主任", "high", "2026-07-05", "pending_sign", "normal", "unsettled", "", "", "", 1800, false},
	}

	for _, o := range demoOrders {
		confirmed := 0
		if o.workConfirmed {
			confirmed = 1
		}
		_, err := DB.Exec(`INSERT OR IGNORE INTO service_orders
			(order_no, machine_name, machine_no, reserve_date, work_type, work_area, operator_name, responsible_name, priority, deadline, status, scene, fee_amount, fee_status, work_confirmed, evidence_path, anomaly_reason, audit_remark)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			o.orderNo, o.machineName, o.machineNo, o.reserveDate, o.workType, o.workArea, o.operatorName, o.responsibleName, o.priority, o.deadline, o.status, o.scene, o.feeAmount, o.feeStatus, confirmed, o.evidencePath, o.anomalyReason, o.auditRemark)
		if err != nil {
			return err
		}
	}

	demoLogs := []struct {
		orderNo, operator, role, action, fromStatus, toStatus, remark string
	}{
		{"NJ-2026-001", "system", "system", "import_create", "", "pending_sign", "批量导入新增"},
		{"NJ-2026-002", "system", "system", "import_create", "", "anomaly_return", "批量导入新增(缺证据)"},
		{"NJ-2026-002", "田间管理员", "田间管理员", "verify", "", "", "补齐证据路径: /evidence/nj002.jpg"},
		{"NJ-2026-003", "system", "system", "import_create", "", "pending_sign", "批量导入新增"},
		{"NJ-2026-003", "农技员", "农技员", "confirm_work", "", "", "作业确认完成"},
		{"NJ-2026-003", "合作社主任", "合作社主任", "transition_sign", "pending_sign", "sign_completed", "逾期签收归档"},
		{"NJ-2026-004", "system", "system", "import_create", "", "pending_sign", "批量导入新增"},
		{"NJ-2026-005", "system", "system", "import_create", "", "pending_sign", "批量导入新增"},
		{"NJ-2026-005", "合作社主任", "合作社主任", "transition", "pending_sign", "anomaly_return", "费用异议退回补正"},
		{"NJ-2026-006", "system", "system", "import_create", "", "pending_sign", "批量导入新增(状态冲突标记)"},
		{"NJ-2026-007", "system", "system", "import_create", "", "pending_sign", "批量导入新增"},
		{"NJ-2026-007", "合作社主任", "合作社主任", "transition", "pending_sign", "anomaly_return", "证据不完整退回补正"},
		{"NJ-2026-007", "田间管理员", "田间管理员", "verify", "", "", "补齐部分证据待复核"},
		{"NJ-2026-008", "system", "system", "import_create", "", "pending_sign", "批量导入新增"},
		{"NJ-2026-008", "农技员", "农技员", "confirm_work", "", "", "作业确认完成"},
		{"NJ-2026-008", "合作社主任", "合作社主任", "transition_sign", "pending_sign", "sign_completed", "正常签收归档"},
		{"NJ-2026-011", "system", "system", "import_retry_create", "", "pending_sign", "重试导入新增成功(原失败已修复数据后重试)"},
	}

	for _, l := range demoLogs {
		var orderID int64
		err := DB.QueryRow("SELECT id FROM service_orders WHERE order_no=?", l.orderNo).Scan(&orderID)
		if err != nil {
			continue
		}
		var exists int
		err = DB.QueryRow(`SELECT COUNT(*) FROM operation_logs WHERE order_id=? AND action=? AND remark=?`,
			orderID, l.action, l.remark).Scan(&exists)
		if err != nil {
			continue
		}
		if exists > 0 {
			continue
		}
		_, err = DB.Exec(`INSERT INTO operation_logs (order_id, order_no, operator, role, action, from_status, to_status, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
			orderID, l.orderNo, l.operator, l.role, l.action, l.fromStatus, l.toStatus, l.remark)
		if err != nil {
			return err
		}
	}

	return nil
}

func seedImportDemoData() error {
	demoRecords := []struct {
		batchNo, orderNo, action, result, detail, rawPayload, retryStatus, auditRemark string
		retryCount                                                                      int
	}{
		{"BATCH-DEMO-001", "NJ-2026-001", "add", "created", "新增成功", `{"order_no":"NJ-2026-001","machine_name":"收割机-A3"}`, "none", "", 0},
		{"BATCH-DEMO-001", "NJ-2026-002", "add", "created", "新增成功", `{"order_no":"NJ-2026-002","machine_name":"插秧机-B1"}`, "none", "", 0},
		{"BATCH-DEMO-002", "NJ-2026-009", "add", "failed", "数据格式错误: reserve_date 缺失", `{"order_no":"NJ-2026-009","machine_name":"播种机-K1","reserve_date":"2026-07-15","work_type":"播种","work_area":"北区3号田","operator_name":"周农技","responsible_name":"钱主任","priority":"normal","deadline":"2026-07-20","fee_amount":1200,"fee_status":"unsettled"}`, "pending", "首次导入失败待重试", 0},
		{"BATCH-DEMO-002", "NJ-2026-001", "add", "conflict", "单号已存在且模式为新增", `{"order_no":"NJ-2026-001","machine_name":"收割机-A3-NEW"}`, "pending_manual", "冲突待人工处理", 0},
		{"BATCH-DEMO-003", "NJ-2026-011", "overwrite", "created", "重试导入新增成功", `{"order_no":"NJ-2026-011","machine_name":"插秧机-H1","reserve_date":"2026-07-01","work_type":"插秧","work_area":"西区5号田","operator_name":"吴农技","responsible_name":"郑主任","priority":"high","deadline":"2026-07-05","fee_amount":1800,"fee_status":"unsettled"}`, "none", "重试成功（原失败已修复数据后重试）", 1},
		{"BATCH-DEMO-003", "NJ-2026-012", "conflict", "overwritten", "冲突覆盖", `{"order_no":"NJ-2026-012","machine_name":"拖拉机-J3"}`, "none", "冲突已解决覆盖", 0},
		{"BATCH-DEMO-004", "NJ-2026-013", "add", "failed", "数据库写入异常", `{"order_no":"NJ-2026-013","machine_name":"旋耕机-L2","reserve_date":"2026-07-10","work_type":"旋耕","work_area":"东区7号田","operator_name":"孙农技","responsible_name":"李主任","priority":"low","deadline":"2026-07-15","fee_amount":600,"fee_status":"unsettled"}`, "failed", "重试2次仍失败", 2},
	}

	for _, r := range demoRecords {
		var exists int
		err := DB.QueryRow(`SELECT COUNT(*) FROM import_records WHERE batch_no=? AND order_no=? AND action=?`,
			r.batchNo, r.orderNo, r.action).Scan(&exists)
		if err != nil {
			continue
		}
		if exists > 0 {
			continue
		}
		_, err = DB.Exec(`INSERT INTO import_records
			(batch_no, order_no, action, result, detail, raw_payload, retry_status, retry_count, audit_remark)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			r.batchNo, r.orderNo, r.action, r.result, r.detail, r.rawPayload, r.retryStatus, r.retryCount, r.auditRemark)
		if err != nil {
			return err
		}
	}

	return nil
}
