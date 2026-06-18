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

	if err = createTables(); err != nil {
		return fmt.Errorf("create tables: %w", err)
	}

	if err = seedDemoData(); err != nil {
		return fmt.Errorf("seed demo data: %w", err)
	}

	return nil
}

func createTables() error {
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
			retry_count INTEGER NOT NULL DEFAULT 0,
			last_retry_at TEXT,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		)`,
		`CREATE TABLE IF NOT EXISTS operation_logs (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			order_id INTEGER NOT NULL,
			order_no TEXT NOT NULL DEFAULT '',
			operator TEXT NOT NULL DEFAULT '',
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
	return nil
}

func seedDemoData() error {
	var count int
	err := DB.QueryRow("SELECT COUNT(*) FROM service_orders").Scan(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	demoOrders := []struct {
		orderNo, machineName, machineNo, reserveDate, workType, workArea, operatorName, responsibleName, priority, deadline, status, scene, feeStatus, evidencePath, anomalyReason, auditRemark string
		feeAmount                                                                                                                                                                           float64
		workConfirmed                                                                                                                                                                       bool
	}{
		{"NJ-2026-001", "收割机-A3", "SM-A3-001", "2026-06-25", "收割", "东区3号田", "张农技", "李主任", "high", "2026-06-28", "pending_sign", "normal", "unsettled", "", "", "", 1500, false},
		{"NJ-2026-002", "插秧机-B1", "CY-B1-002", "2026-06-26", "插秧", "西区5号田", "王农技", "赵主任", "normal", "2026-06-30", "anomaly_return", "missing_evidence", "unsettled", "", "缺作业照片", "证据不足需补正", 2000, false},
		{"NJ-2026-003", "拖拉机-C2", "TL-C2-003", "2026-06-20", "翻耕", "南区1号田", "陈农技", "李主任", "high", "2026-06-22", "sign_completed", "overdue", "settled", "/evidence/nj003.jpg", "", "逾期签收", 800, true},
		{"NJ-2026-004", "播种机-D1", "BZ-D1-004", "2026-06-27", "播种", "北区2号田", "刘农技", "赵主任", "normal", "2026-07-01", "pending_sign", "normal", "unsettled", "", "", "", 1200, false},
		{"NJ-2026-005", "植保机-E4", "ZB-E4-005", "2026-06-18", "植保", "东区7号田", "张农技", "李主任", "low", "2026-06-20", "anomaly_return", "returned_correction", "unsettled", "", "费用异议", "退回补正费用项", 600, false},
		{"NJ-2026-006", "收割机-A1", "SM-A1-006", "2026-06-28", "收割", "西区3号田", "王农技", "赵主任", "high", "2026-06-30", "pending_sign", "status_conflict", "unsettled", "", "", "状态冲突待核实", 1800, false},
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

	return nil
}
