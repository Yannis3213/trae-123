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
		scenario TEXT DEFAULT 'normal' CHECK(scenario IN ('normal','out_of_stock','timeout','returned','conflict')),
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
		skip_count INTEGER NOT NULL DEFAULT 0,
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

	CREATE TABLE IF NOT EXISTS import_audit_logs (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		import_record_id INTEGER REFERENCES import_records(id) ON DELETE CASCADE,
		requisition_id INTEGER,
		requisition_no TEXT NOT NULL,
		action TEXT NOT NULL,
		detail TEXT,
		actor_id INTEGER REFERENCES users(id),
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS spare_part_applications (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		station_id INTEGER REFERENCES stations(id),
		requisition_no TEXT,
		part_name TEXT NOT NULL,
		quantity INTEGER NOT NULL,
		status TEXT DEFAULT 'pending',
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS maintenance_usages (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		station_id INTEGER REFERENCES stations(id),
		requisition_no TEXT,
		part_name TEXT NOT NULL,
		quantity INTEGER NOT NULL,
		equipment TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS inventory_writebacks (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		station_id INTEGER REFERENCES stations(id),
		requisition_no TEXT,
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

	if err := ensureColumn(db, "import_records", "skip_count", "INTEGER NOT NULL DEFAULT 0"); err != nil {
		return err
	}

	if err := ensureColumn(db, "spare_part_applications", "requisition_no", "TEXT"); err != nil {
		return err
	}
	if err := ensureColumn(db, "maintenance_usages", "requisition_no", "TEXT"); err != nil {
		return err
	}
	if err := ensureColumn(db, "inventory_writebacks", "requisition_no", "TEXT"); err != nil {
		return err
	}

	if err := backfillApplicationRequisitionNos(db); err != nil {
		return err
	}

	return nil
}

func columnExists(db *sql.DB, table, column string) (bool, error) {
	rows, err := db.Query(fmt.Sprintf("PRAGMA table_info(%s)", table))
	if err != nil {
		return false, err
	}
	defer rows.Close()

	for rows.Next() {
		var cid int
		var name, ctype string
		var notnull, pk int
		var dfltValue sql.NullString
		if err := rows.Scan(&cid, &name, &ctype, &notnull, &dfltValue, &pk); err != nil {
			return false, err
		}
		if name == column {
			return true, nil
		}
	}
	return false, nil
}

func ensureColumn(db *sql.DB, table, column, def string) error {
	exists, err := columnExists(db, table, column)
	if err != nil {
		return fmt.Errorf("检查列 %s.%s 是否存在失败: %w", table, column, err)
	}
	if exists {
		return nil
	}
	_, err = db.Exec(fmt.Sprintf("ALTER TABLE %s ADD COLUMN %s %s", table, column, def))
	if err != nil {
		return fmt.Errorf("为 %s 增加列 %s 失败: %w", table, column, err)
	}
	return nil
}

func backfillApplicationRequisitionNos(db *sql.DB) error {
	partReqMap := map[string]string{}
	rows, err := db.Query("SELECT requisition_no, spare_part_name FROM spare_part_requisitions")
	if err != nil {
		return fmt.Errorf("查询领用单映射失败: %w", err)
	}
	for rows.Next() {
		var no, name string
		if err := rows.Scan(&no, &name); err != nil {
			rows.Close()
			return err
		}
		if _, ok := partReqMap[name]; !ok {
			partReqMap[name] = no
		}
	}
	rows.Close()

	type rowItem struct {
		id   int
		name string
	}

	for _, table := range []string{"spare_part_applications", "maintenance_usages", "inventory_writebacks"} {
		r, err := db.Query(fmt.Sprintf("SELECT id, part_name FROM %s WHERE requisition_no IS NULL OR requisition_no = ''", table))
		if err != nil {
			return fmt.Errorf("查询 %s 待回填数据失败: %w", table, err)
		}
		var items []rowItem
		for r.Next() {
			var it rowItem
			if err := r.Scan(&it.id, &it.name); err != nil {
				r.Close()
				return err
			}
			items = append(items, it)
		}
		r.Close()

		for _, it := range items {
			if no, ok := partReqMap[it.name]; ok {
				_, err := db.Exec(
					fmt.Sprintf("UPDATE %s SET requisition_no = ? WHERE id = ?", table),
					no, it.id,
				)
				if err != nil {
					return fmt.Errorf("回填 %s requisition_no 失败: %w", table, err)
				}
			}
		}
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
	_, err = db.Exec(`INSERT INTO stations (id, name, code) VALUES (2, '海淀充电站', 'HD-002')`)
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
		no, sparePartName, sparePartCode, status, purpose, urgency, scenario string
		stationID, applicantID, quantity                                     int
	}{
		{"REQ-2026-001", "充电模块", "CM-001", "completed", "更换损坏充电模块", "urgent", "normal", 1, 1, 2},
		{"REQ-2026-002", "散热风扇", "SF-002", "under_review", "散热风扇老化更换", "normal", "out_of_stock", 1, 1, 5},
		{"REQ-2026-003", "电源线缆", "PC-003", "completed", "线缆磨损更换", "normal", "normal", 1, 1, 10},
		{"REQ-2026-004", "显示屏", "DP-004", "pending_correction", "显示屏故障", "critical", "timeout", 1, 1, 1},
		{"REQ-2026-005", "计量表", "MT-005", "rejected", "计量精度偏差", "normal", "returned", 1, 1, 3},
		{"REQ-2026-006", "继电器", "RL-006", "pending_correction", "继电器触点烧蚀", "urgent", "returned", 1, 1, 4},
		{"REQ-2026-007", "保险丝", "FS-007", "under_review", "保险丝熔断更换", "normal", "normal", 2, 1, 20},
		{"REQ-2026-008", "控制器", "CT-008", "completed", "主控板故障更换", "critical", "normal", 2, 1, 1},
		{"REQ-2026-009", "连接器", "CN-009", "under_review", "充电枪连接器损坏", "urgent", "out_of_stock", 1, 1, 2},
		{"REQ-2026-010", "温度传感器", "TS-010", "pending_correction", "温度采集异常", "normal", "conflict", 1, 1, 3},
	}
	for _, r := range requisitions {
		_, err := db.Exec(
			`INSERT INTO spare_part_requisitions (requisition_no, station_id, applicant_id, status, spare_part_name, spare_part_code, quantity, purpose, urgency, scenario)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			r.no, r.stationID, r.applicantID, r.status, r.sparePartName, r.sparePartCode, r.quantity, r.purpose, r.urgency, r.scenario,
		)
		if err != nil {
			return fmt.Errorf("插入领用单数据失败: %w", err)
		}
	}

	tracks := []struct {
		requisitionID                      int
		action, actorRole, remark           string
		actorID                            int
	}{
		{1, "submit", "site_duty_officer", "提交充电模块更换申请", 1},
		{1, "correct", "site_duty_officer", "补充故障照片和检测报告", 1},
		{1, "process", "ops_engineer", "已办理，更换充电模块2块", 2},
		{1, "review", "ops_manager", "复核通过，确认安装到位", 3},
		{2, "submit", "site_duty_officer", "提交散热风扇更换申请", 1},
		{2, "process", "ops_engineer", "缺料，仓库暂无散热风扇库存", 2},
		{3, "submit", "site_duty_officer", "提交线缆更换申请", 1},
		{3, "process", "ops_engineer", "已处理完成", 2},
		{3, "review", "ops_manager", "审核通过", 3},
		{4, "submit", "site_duty_officer", "显示屏故障急需处理", 1},
		{4, "request_correction", "ops_engineer", "超时未补正材料，请尽快补充故障检测单", 2},
		{5, "submit", "site_duty_officer", "计量表偏差申请", 1},
		{5, "request_correction", "ops_engineer", "需要补充校准证书", 2},
		{5, "reject", "ops_engineer", "经核实不需要更换，偏差在允许范围内", 2},
		{6, "submit", "site_duty_officer", "继电器触点烧蚀需更换", 1},
		{6, "request_correction", "ops_engineer", "退回补正：需补充继电器型号和回路图", 2},
		{7, "submit", "site_duty_officer", "保险丝熔断更换申请", 1},
		{8, "submit", "site_duty_officer", "主控板故障需更换", 1},
		{8, "process", "ops_engineer", "紧急更换主控板", 2},
		{8, "review", "ops_manager", "复核确认，设备恢复正常", 3},
		{9, "submit", "site_duty_officer", "充电枪连接器损坏", 1},
		{9, "process", "ops_engineer", "缺料，需等待采购到货", 2},
		{10, "submit", "site_duty_officer", "温度采集异常申请更换传感器", 1},
		{10, "submit", "site_duty_officer", "重复提交导致状态冲突", 1},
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
		{1, "充电模块检测报告.pdf", "./uploads/充电模块检测报告.pdf", 1},
		{3, "线缆磨损检测报告.pdf", "./uploads/线缆磨损检测报告.pdf", 1},
		{4, "显示屏故障视频.mp4", "./uploads/显示屏故障视频.mp4", 1},
		{6, "继电器型号照片.jpg", "./uploads/继电器型号照片.jpg", 1},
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
		requisitionNo  string
		partName       string
		quantity       int
		status         string
	}{
		{1, "REQ-2026-001", "充电模块", 2, "completed"},
		{1, "REQ-2026-002", "散热风扇", 5, "out_of_stock"},
		{1, "REQ-2026-003", "电源线缆", 10, "completed"},
		{1, "REQ-2026-004", "显示屏", 1, "pending"},
		{2, "REQ-2026-007", "保险丝", 20, "approved"},
		{2, "REQ-2026-008", "控制器", 1, "completed"},
	}
	for _, a := range applications {
		_, err := db.Exec(
			`INSERT INTO spare_part_applications (station_id, requisition_no, part_name, quantity, status) VALUES (?, ?, ?, ?, ?)`,
			a.stationID, a.requisitionNo, a.partName, a.quantity, a.status,
		)
		if err != nil {
			return fmt.Errorf("插入申领摘要数据失败: %w", err)
		}
	}

	usages := []struct {
		stationID           int
		requisitionNo       string
		partName, equipment string
		quantity            int
	}{
		{1, "REQ-2026-003", "电源线缆", "充电桩A03", 3},
		{1, "REQ-2026-002", "散热风扇", "充电桩B01", 2},
		{1, "REQ-2026-001", "充电模块", "充电桩A01", 2},
		{2, "REQ-2026-008", "控制器", "充电桩C05", 1},
	}
	for _, u := range usages {
		_, err := db.Exec(
			`INSERT INTO maintenance_usages (station_id, requisition_no, part_name, quantity, equipment) VALUES (?, ?, ?, ?, ?)`,
			u.stationID, u.requisitionNo, u.partName, u.quantity, u.equipment,
		)
		if err != nil {
			return fmt.Errorf("插入维修使用数据失败: %w", err)
		}
	}

	writebacks := []struct {
		stationID                   int
		requisitionNo               string
		partName, reason            string
		quantityChange              int
	}{
		{1, "REQ-2026-003", "电源线缆", "维修更换消耗", -3},
		{1, "", "散热风扇", "新件入库", 5},
		{1, "REQ-2026-001", "充电模块", "维修消耗", -2},
		{2, "REQ-2026-008", "控制器", "维修消耗", -1},
	}
	for _, w := range writebacks {
		_, err := db.Exec(
			`INSERT INTO inventory_writebacks (station_id, requisition_no, part_name, quantity_change, reason) VALUES (?, ?, ?, ?, ?)`,
			w.stationID, w.requisitionNo, w.partName, w.quantityChange, w.reason,
		)
		if err != nil {
			return fmt.Errorf("插入库存回写数据失败: %w", err)
		}
	}

	_, err = db.Exec(
		`INSERT INTO import_records (batch_no, mode, total_count, success_count, fail_count, skip_count, status) VALUES (?, ?, ?, ?, ?, ?, ?)`,
		"BATCH-2026-001", "create", 5, 2, 3, 0, "completed",
	)
	if err != nil {
		return fmt.Errorf("插入导入记录失败: %w", err)
	}

	_, err = db.Exec(
		`INSERT INTO import_records (batch_no, mode, total_count, success_count, fail_count, skip_count, status) VALUES (?, ?, ?, ?, ?, ?, ?)`,
		"BATCH-2026-002", "conflict", 5, 3, 0, 2, "completed",
	)
	if err != nil {
		return fmt.Errorf("插入导入记录失败: %w", err)
	}

	_, err = db.Exec(
		`INSERT INTO import_retry_records (import_record_id, row_data, error_message, retry_count, status) VALUES (?, ?, ?, ?, ?)`,
		1, `{"requisition_no":"REQ-DUP-001","spare_part_name":"测试备件A","spare_part_code":"TS-001","quantity":1}`, "领用单号 REQ-DUP-001 已存在，创建模式不允许重复", 1, "pending",
	)
	if err != nil {
		return fmt.Errorf("插入重试记录失败: %w", err)
	}

	_, err = db.Exec(
		`INSERT INTO import_retry_records (import_record_id, row_data, error_message, retry_count, status) VALUES (?, ?, ?, ?, ?)`,
		1, `{"requisition_no":"REQ-ERR-002","spare_part_name":"异常测试件","spare_part_code":"ERR-002","quantity":0}`, "数量必须大于0", 3, "exhausted",
	)
	if err != nil {
		return fmt.Errorf("插入重试记录失败: %w", err)
	}

	_, err = db.Exec(
		`INSERT INTO import_retry_records (import_record_id, row_data, error_message, retry_count, status) VALUES (?, ?, ?, ?, ?)`,
		1, `{"requisition_no":"REQ-OK-003","spare_part_name":"重试成功件","spare_part_code":"OK-003","quantity":5}`, "第一次导入失败数据库异常", 2, "success",
	)
	if err != nil {
		return fmt.Errorf("插入重试记录失败: %w", err)
	}

	auditLogs := []struct {
		importRecordID                      int
		requisitionID                       int
		requisitionNo, action, detail       string
		actorID                             int
	}{
		{1, 0, "REQ-NEW-001", "create", "新增领用单成功", 1},
		{1, 0, "REQ-NEW-002", "create", "新增领用单成功", 1},
		{1, 0, "REQ-DUP-001", "create_failed", "领用单号已存在，创建模式不允许重复", 1},
		{1, 0, "REQ-ERR-002", "create_failed", "数量必须大于0", 1},
		{1, 0, "REQ-OK-003", "create_failed", "第一次导入失败数据库异常", 1},
		{1, 0, "REQ-OK-003", "retry_failed", "第1次重试失败", 1},
		{1, 0, "REQ-OK-003", "retry_success", "第2次重试成功", 1},
		{2, 0, "REQ-2026-001", "conflict_skip", "领用单号已存在，冲突模式跳过", 1},
		{2, 0, "REQ-2026-002", "conflict_skip", "领用单号已存在，冲突模式跳过", 1},
		{2, 0, "REQ-CONF-001", "create", "新增领用单成功", 1},
		{2, 0, "REQ-CONF-002", "create", "新增领用单成功", 1},
		{2, 0, "REQ-CONF-003", "create", "新增领用单成功", 1},
	}
	for _, a := range auditLogs {
		_, err := db.Exec(
			`INSERT INTO import_audit_logs (import_record_id, requisition_id, requisition_no, action, detail, actor_id) VALUES (?, ?, ?, ?, ?, ?)`,
			a.importRecordID, a.requisitionID, a.requisitionNo, a.action, a.detail, a.actorID,
		)
		if err != nil {
			return fmt.Errorf("插入审计记录失败: %w", err)
		}
	}

	return nil
}
