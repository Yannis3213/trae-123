use rusqlite::Connection;

pub fn seed_data(conn: &Connection) -> Result<(), String> {
    let user_count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |r| r.get(0)).unwrap_or(0);
    if user_count > 0 {
        return Ok(());
    }

    seed_users(conn)?;
    seed_records(conn)?;
    seed_processing_records(conn)?;
    seed_attachments(conn)?;
    seed_exception_reasons(conn)?;
    seed_audit_notes(conn)?;
    Ok(())
}

fn seed_users(conn: &Connection) -> Result<(), String> {
    let users = vec![
        ("chen_window", "陈慧敏", "window_staff", "123456"),
        ("li_supervisor", "李建国", "supervisor", "123456"),
        ("wang_manager", "王德明", "manager", "123456"),
    ];
    for (username, display_name, role, password) in &users {
        conn.execute(
            "INSERT OR IGNORE INTO users (username, display_name, role, password_hash) VALUES (?1, ?2, ?3, ?4)",
            rusqlite::params![username, display_name, role, password],
        ).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn seed_records(conn: &Connection) -> Result<(), String> {
    let now = chrono::Local::now();
    let ts = |d: i64| -> String { (now + chrono::Duration::days(d)).format("%Y-%m-%d %H:%M:%S").to_string() };
    let ds = |d: i64| -> String { (now + chrono::Duration::days(d)).format("%Y-%m-%d").to_string() };

    let records: Vec<(&str, &str, &str, f64, f64, &str, String, bool, &str, i64, i64, &str, &str)> = vec![
        ("WM-2026-001", "张三", "阳光小区1栋301室", 1250.0, 1200.0, "normal", ds(7), true, "pending_review", 1, 1, "window_staff", ""),
        ("WM-2026-002", "李四", "和谐花园5栋202室", 890.0, 850.0, "normal", ds(10), true, "review_passed", 2, 2, "supervisor", "审核通过，数据正常"),
        ("WM-2026-003", "王五", "翠湖苑3栋501室", 2100.0, 2000.0, "normal", ds(5), true, "pending_review", 1, 1, "window_staff", ""),
        ("WM-2026-004", "赵六", "锦绣家园2栋103室", 560.0, 520.0, "estimated", ds(4), false, "pending_review", 1, 1, "window_staff", "缺少现场照片"),
        ("WM-2026-005", "孙七", "碧水湾8栋602室", 3200.0, 3000.0, "anomaly", ds(3), false, "pending_review", 1, 1, "window_staff", "异常用量，缺少复核材料"),
        ("WM-2026-006", "周八", "龙腾小区4栋401室", 780.0, 750.0, "normal", ds(-3), true, "pending_review", 1, 1, "window_staff", "已逾期未审核"),
        ("WM-2026-007", "吴九", "凤鸣花园6栋305室", 1500.0, 1400.0, "normal", ds(-5), true, "review_passed", 2, 2, "supervisor", "已逾期未同步"),
        ("WM-2026-008", "郑十", "银杏苑7栋201室", 4500.0, 4000.0, "anomaly", ds(6), false, "returned", 3, 1, "window_staff", "退回补正：用量异常需补充说明"),
        ("WM-2026-009", "冯十一", "梧桐居9栋102室", 100.0, 90.0, "estimated", ds(2), false, "returned", 2, 1, "window_staff", "退回补正：估算记录需现场核实照片"),
    ];

    for (meter_code, customer_name, address, reading, prev, rtype, due_date, has_mats, status, version, handler_id, handler_role, remark) in &records {
        let water_usage = reading - prev;
        let created = ts(-2);
        let updated = ts(0);
        let reading_date = ts(-1);
        let has_mats_i = if *has_mats { 1i64 } else { 0i64 };
        conn.execute(
            "INSERT INTO meter_reading_records (meter_code, customer_name, customer_address, reading_value, \
             previous_reading, water_usage, reading_date, reading_type, status, version, handler_id, \
             handler_role, due_date, has_all_materials, remark, created_at, updated_at) \
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)",
            rusqlite::params![
                meter_code, customer_name, address, *reading, *prev, water_usage,
                reading_date, rtype, status, *version,
                *handler_id, handler_role, due_date, has_mats_i, remark, created, updated
            ],
        ).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn seed_processing_records(conn: &Connection) -> Result<(), String> {
    let now = chrono::Local::now();
    let ts = |d: i64| -> String { (now + chrono::Duration::days(d)).format("%Y-%m-%d %H:%M:%S").to_string() };

    let records: Vec<(i64, &str, &str, &str, i64, &str, &str, &str, String)> = vec![
        (1, "create", "", "pending_review", 1, "陈慧敏", "window_staff", "新建抄表记录", ts(-2)),
        (2, "create", "", "pending_review", 1, "陈慧敏", "window_staff", "新建抄表记录", ts(-2)),
        (2, "推进至review_passed", "pending_review", "review_passed", 2, "李建国", "supervisor", "审核通过", ts(-1)),
        (3, "create", "", "pending_review", 1, "陈慧敏", "window_staff", "新建抄表记录", ts(-2)),
        (4, "create", "", "pending_review", 1, "陈慧敏", "window_staff", "新建抄表记录（缺材料）", ts(-2)),
        (5, "create", "", "pending_review", 1, "陈慧敏", "window_staff", "新建抄表记录（异常用量缺材料）", ts(-2)),
        (6, "create", "", "pending_review", 1, "陈慧敏", "window_staff", "新建抄表记录", ts(-3)),
        (7, "create", "", "pending_review", 1, "陈慧敏", "window_staff", "新建抄表记录", ts(-3)),
        (7, "推进至review_passed", "pending_review", "review_passed", 2, "李建国", "supervisor", "审核通过", ts(-2)),
        (8, "create", "", "pending_review", 1, "陈慧敏", "window_staff", "新建抄表记录", ts(-3)),
        (8, "推进至review_passed", "pending_review", "review_passed", 2, "李建国", "supervisor", "审核通过", ts(-2)),
        (8, "return", "review_passed", "returned", 3, "王德明", "manager", "退回补正：用量异常需补充说明", ts(-1)),
        (9, "create", "", "pending_review", 1, "陈慧敏", "window_staff", "新建抄表记录", ts(-2)),
        (9, "return", "pending_review", "returned", 2, "李建国", "supervisor", "退回补正：估算记录需现场核实照片", ts(-1)),
    ];

    for (record_id, action, from, to, handler_id, handler_name, handler_role, remark, created) in &records {
        conn.execute(
            "INSERT INTO processing_records (record_id, action, from_status, to_status, handler_id, \
             handler_name, handler_role, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            rusqlite::params![record_id, action, from, to, handler_id, handler_name, handler_role, remark, created],
        ).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn seed_attachments(conn: &Connection) -> Result<(), String> {
    let now = chrono::Local::now();
    let ts = |d: i64| -> String { (now + chrono::Duration::days(d)).format("%Y-%m-%d %H:%M:%S").to_string() };

    let attachments: Vec<(i64, &str, &str, i64, i64, String)> = vec![
        (1, "水表照片_WM-001.jpg", "image/jpeg", 102400, 1, ts(-2)),
        (1, "抄表单_WM-001.pdf", "application/pdf", 51200, 1, ts(-2)),
        (2, "水表照片_WM-002.jpg", "image/jpeg", 98000, 1, ts(-2)),
        (2, "抄表单_WM-002.pdf", "application/pdf", 48000, 1, ts(-2)),
        (3, "水表照片_WM-003.jpg", "image/jpeg", 110000, 1, ts(-2)),
        (6, "水表照片_WM-006.jpg", "image/jpeg", 95000, 1, ts(-3)),
        (7, "水表照片_WM-007.jpg", "image/jpeg", 101000, 1, ts(-3)),
        (8, "水表照片_WM-008.jpg", "image/jpeg", 120000, 1, ts(-3)),
        (9, "水表照片_WM-009.jpg", "image/jpeg", 88000, 1, ts(-2)),
    ];

    for (record_id, file_name, file_type, file_size, uploaded_by, uploaded_at) in &attachments {
        conn.execute(
            "INSERT INTO attachments (record_id, file_name, file_type, file_size, uploaded_by, uploaded_at) \
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            rusqlite::params![record_id, file_name, file_type, file_size, uploaded_by, uploaded_at],
        ).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn seed_exception_reasons(conn: &Connection) -> Result<(), String> {
    let now = chrono::Local::now();
    let ts = |d: i64| -> String { (now + chrono::Duration::days(d)).format("%Y-%m-%d %H:%M:%S").to_string() };

    let reasons: Vec<(i64, &str, i64, &str, String)> = vec![
        (5, "异常用量：用水量环比增长200%，缺少复核说明", 1, "陈慧敏", ts(-2)),
        (8, "退回补正：用量异常需补充说明", 3, "王德明", ts(-1)),
        (9, "退回补正：估算记录需现场核实照片", 2, "李建国", ts(-1)),
    ];

    for (record_id, reason, created_by, created_by_name, created_at) in &reasons {
        conn.execute(
            "INSERT INTO exception_reasons (record_id, reason, created_by, created_by_name, created_at) \
             VALUES (?1, ?2, ?3, ?4, ?5)",
            rusqlite::params![record_id, reason, created_by, created_by_name, created_at],
        ).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn seed_audit_notes(conn: &Connection) -> Result<(), String> {
    let now = chrono::Local::now();
    let ts = |d: i64| -> String { (now + chrono::Duration::days(d)).format("%Y-%m-%d %H:%M:%S").to_string() };
    let ts_hours = |h: i64| -> String { (now + chrono::Duration::hours(h)).format("%Y-%m-%d %H:%M:%S").to_string() };

    let notes: Vec<(i64, &str, i64, &str, &str, String)> = vec![
        (2, "数据核对正常，抄读值与水表照片一致", 2, "李建国", "supervisor", ts(-1)),
        (5, "异常用量需提交复核报告", 1, "陈慧敏", "window_staff", ts(-2)),
        (6, "逾期未审核，请尽快处理", 2, "李建国", "supervisor", ts_hours(-6)),
        (7, "逾期未同步至账单系统", 3, "王德明", "manager", ts_hours(-3)),
        (8, "异常用量已联系客户核实，需补充现场照片和说明材料", 1, "陈慧敏", "window_staff", ts_hours(-12)),
    ];

    for (record_id, content, author_id, author_name, author_role, created_at) in &notes {
        conn.execute(
            "INSERT INTO audit_notes (record_id, content, author_id, author_name, author_role, created_at) \
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            rusqlite::params![record_id, content, author_id, author_name, author_role, created_at],
        ).map_err(|e| e.to_string())?;
    }
    Ok(())
}
