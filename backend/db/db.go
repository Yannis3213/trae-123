package db

import (
	"database/sql"
	"fmt"

	_ "github.com/mattn/go-sqlite3"
)

func InitDB(path string) (*sql.DB, error) {
	db, err := sql.Open("sqlite3", path+"?_journal_mode=WAL&_foreign_keys=1")
	if err != nil {
		return nil, fmt.Errorf("打开数据库失败: %w", err)
	}
	db.SetMaxOpenConns(1)
	if err := db.Ping(); err != nil {
		return nil, fmt.Errorf("连接数据库失败: %w", err)
	}
	return db, nil
}

func Migrate(db *sql.DB) error {
	schema := `
	CREATE TABLE IF NOT EXISTS stations (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		name TEXT NOT NULL,
		code TEXT UNIQUE NOT NULL
	);

	CREATE TABLE IF NOT EXISTS users (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		username TEXT UNIQUE NOT NULL,
		password_hash TEXT NOT NULL,
		role TEXT NOT NULL CHECK(role IN ('site_duty_officer','ops_engineer','ops_manager')),
		name TEXT NOT NULL,
		station_id INTEGER REFERENCES stations(id)
	);

	CREATE TABLE IF NOT EXISTS spare_part_requisitions (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		requisition_no TEXT UNIQUE NOT NULL,
		station_id INTEGER REFERENCES stations(id),
		applicant_id INTEGER REFERENCES users(id),
		status TEXT NOT NULL DEFAULT 'pending_correction' CHECK(status IN ('pending_correction','under_review','completed','rejected')),
		spare_part_name TEXT NOT NULL,
		spare_part_code TEXT NOT NULL,
		quantity INTEGER NOT NULL,
		purpose TEXT,
		urgency TEXT DEFAULT 'normal' CHECK(urgency IN ('normal','urgent','critical')),
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS requisition_attachments (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		requisition_id INTEGER REFERENCES spare_part_requisitions(id) ON DELETE CASCADE,
		filename TEXT NOT NULL,
		file_path TEXT NOT NULL,
		uploaded_by INTEGER REFERENCES users(id),
		uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS requisition_tracks (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		requisition_id INTEGER REFERENCES spare_part_requisitions(id) ON DELETE CASCADE,
		action TEXT NOT NULL,
		actor_id INTEGER REFERENCES users(id),
		actor_role TEXT NOT NULL,
		remark TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS import_records (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		batch_no TEXT UNIQUE NOT NULL,
		mode TEXT NOT NULL CHECK(mode IN ('create','overwrite','conflict')),
		total_count INTEGER NOT NULL,
		success_count INTEGER NOT NULL DEFAULT 0,
		fail_count INTEGER NOT NULL DEFAULT 0,
		status TEXT DEFAULT 'processing' CHECK(status IN ('processing','completed','failed')),
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS import_retry_records (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		import_record_id INTEGER REFERENCES import_records(id) ON DELETE CASCADE,
		row_data TEXT NOT NULL,
		error_message TEXT NOT NULL,
		retry_count INTEGER NOT NULL DEFAULT 0,
		last_retry_at DATETIME,
		status TEXT DEFAULT 'pending' CHECK(status IN ('pending','success','exhausted'))
	);

	CREATE TABLE IF NOT EXISTS spare_part_applications (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		station_id INTEGER REFERENCES stations(id),
		part_name TEXT NOT NULL,
		quantity INTEGER NOT NULL,
		status TEXT DEFAULT 'pending',
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS maintenance_usages (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		station_id INTEGER REFERENCES stations(id),
		part_name TEXT NOT NULL,
		quantity INTEGER NOT NULL,
		equipment TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS inventory_writebacks (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		station_id INTEGER REFERENCES stations(id),
		part_name TEXT NOT NULL,
		quantity_change INTEGER NOT NULL,
		reason TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);
	`
	_, err := db.Exec(schema)
	if err != nil {
		return fmt.Errorf("执行数据库迁移失败: %w", err)
	}
	return nil
}

func Seed(db *sql.DB) error {
	var count int
	err := db.QueryRow("SELECT COUNT(*) FROM stations").Scan(&count)
	if err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	_, err = db.Exec(`INSERT INTO stations (id, name, code) VALUES (1, '朝阳充电站', 'CY-001')`)
	if err != nil {
		return fmt.Errorf("插入充电站数据失败: %w", err)
	}

	users := []struct {
		username, passwordHash, role, name string
		stationID                         int
	}{
		{"zhangsan", "123456", "site_duty_officer", "张三", 1},
		{"lisi", "123456", "ops_engineer", "李四", 1},
		{"wangwu", "123456", "ops_manager", "王五", 1},
	}
	for _, u := range users {
		_, err := db.Exec(
			"INSERT INTO users (username, password_hash, role, name, station_id) VALUES (?, ?, ?, ?, ?)",
			u.username, u.passwordHash, u.role, u.name, u.stationID,
		)
		if err != nil {
			return fmt.Errorf("插入用户数据失败: %w", err)
		}
	}

	requisitions := []struct {
		no, sparePartName, sparePartCode, status, purpose, urgency string
		stationID, applicantID, quantity                            int
	}{
		{"REQ-2026-001", "充电模块", "CM-001", "pending_correction", "更换损坏充电模块", "urgent", 1, 1, 2},
		{"REQ-2026-002", "散热风扇", "SF-002", "under_review", "散热风扇老化更换", "normal", 1, 1, 5},
		{"REQ-2026-003", "电源线缆", "PC-003", "completed", "线缆磨损更换", "normal", 1, 1, 10},
		{"REQ-2026-004", "显示屏", "DP-004", "pending_correction", "显示屏故障", "critical", 1, 1, 1},
		{"REQ-2026-005", "计量表", "MT-005", "rejected", "计量精度偏差", "normal", 1, 1, 3},
	}
	for _, r := range requisitions {
		_, err := db.Exec(
			`INSERT INTO spare_part_requisitions (requisition_no, station_id, applicant_id, status, spare_part_name, spare_part_code, quantity, purpose, urgency)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			r.no, r.stationID, r.applicantID, r.status, r.sparePartName, r.sparePartCode, r.quantity, r.purpose, r.urgency,
		)
		if err != nil {
			return fmt.Errorf("插入领用单数据失败: %w", err)
		}
	}

	tracks := []struct {
		requisitionID           int
		action, actorRole, remark string
		actorID                 int
	}{
		{1, "submit", "site_duty_officer", "提交领用申请", 1},
		{2, "submit", "site_duty_officer", "提交散热风扇更换申请", 1},
		{2, "correct", "site_duty_officer", "补充用途说明", 1},
		{3, "submit", "site_duty_officer", "提交线缆更换申请", 1},
		{3, "process", "ops_engineer", "已处理完成", 2},
		{3, "review", "ops_manager", "审核通过", 3},
		{4, "submit", "site_duty_officer", "显示屏故障急需处理", 1},
		{5, "submit", "site_duty_officer", "计量表偏差申请", 1},
		{5, "reject", "ops_engineer", "暂不需要更换", 2},
	}
	for _, t := range tracks {
		_, err := db.Exec(
			`INSERT INTO requisition_tracks (requisition_id, action, actor_id, actor_role, remark) VALUES (?, ?, ?, ?, ?)`,
			t.requisitionID, t.action, t.actorID, t.actorRole, t.remark,
		)
		if err != nil {
			return fmt.Errorf("插入轨迹数据失败: %w", err)
		}
	}

	attachments := []struct {
		requisitionID        int
		filename, filePath   string
		uploadedBy           int
	}{
		{1, "充电模块故障照片.jpg", "./uploads/充电模块故障照片.jpg", 1},
		{3, "线缆磨损检测报告.pdf", "./uploads/线缆磨损检测报告.pdf", 1},
	}
	for _, a := range attachments {
		_, err := db.Exec(
			`INSERT INTO requisition_attachments (requisition_id, filename, file_path, uploaded_by) VALUES (?, ?, ?, ?)`,
			a.requisitionID, a.filename, a.filePath, a.uploadedBy,
		)
		if err != nil {
			return fmt.Errorf("插入附件数据失败: %w", err)
		}
	}

	applications := []struct {
		stationID      int
		partName       string
		quantity       int
		status         string
	}{
		{1, "充电模块", 2, "pending"},
		{1, "散热风扇", 5, "approved"},
		{1, "电源线缆", 10, "completed"},
	}
	for _, a := range applications {
		_, err := db.Exec(
			`INSERT INTO spare_part_applications (station_id, part_name, quantity, status) VALUES (?, ?, ?, ?)`,
			a.stationID, a.partName, a.quantity, a.status,
		)
		if err != nil {
			return fmt.Errorf("插入申领摘要数据失败: %w", err)
		}
	}

	usages := []struct {
		stationID           int
		partName, equipment string
		quantity            int
	}{
		{1, "电源线缆", "充电桩A03", 3},
		{1, "散热风扇", "充电桩B01", 2},
	}
	for _, u := range usages {
		_, err := db.Exec(
			`INSERT INTO maintenance_usages (station_id, part_name, quantity, equipment) VALUES (?, ?, ?, ?)`,
			u.stationID, u.partName, u.quantity, u.equipment,
		)
		if err != nil {
			return fmt.Errorf("插入维修使用数据失败: %w", err)
		}
	}

	writebacks := []struct {
		stationID                   int
		partName, reason            string
		quantityChange              int
	}{
		{1, "电源线缆", "维修更换消耗", -3},
		{1, "散热风扇", "新件入库", 5},
	}
	for _, w := range writebacks {
		_, err := db.Exec(
			`INSERT INTO inventory_writebacks (station_id, part_name, quantity_change, reason) VALUES (?, ?, ?, ?)`,
			w.stationID, w.partName, w.quantityChange, w.reason,
		)
		if err != nil {
			return fmt.Errorf("插入库存回写数据失败: %w", err)
		}
	}

	_, err = db.Exec(
		`INSERT INTO import_records (batch_no, mode, total_count, success_count, fail_count, status) VALUES (?, ?, ?, ?, ?, ?)`,
		"BATCH-2026-001", "create", 3, 2, 1, "completed",
	)
	if err != nil {
		return fmt.Errorf("插入导入记录失败: %w", err)
	}

	_, err = db.Exec(
		`INSERT INTO import_retry_records (import_record_id, row_data, error_message, retry_count, status) VALUES (?, ?, ?, ?, ?)`,
		1, `{"requisition_no":"REQ-DUP-001","spare_part_name":"测试备件","spare_part_code":"TS-001","quantity":1}`, "领用单号已存在", 0, "pending",
	)
	if err != nil {
		return fmt.Errorf("插入重试记录失败: %w", err)
	}

	return nil
}
