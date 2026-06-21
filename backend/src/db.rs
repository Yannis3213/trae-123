use r2d2::Pool;
use r2d2_sqlite::SqliteConnectionManager;
use rusqlite::params;
use std::sync::Arc;

pub type DbPool = Arc<Pool<SqliteConnectionManager>>;

pub fn init_pool(db_path: &str) -> DbPool {
    let manager = SqliteConnectionManager::file(db_path);
    let pool = Pool::builder()
        .max_size(10)
        .build(manager)
        .expect("Failed to create connection pool");
    Arc::new(pool)
}

pub fn init_schema(pool: &DbPool) {
    let conn = pool.get().expect("Failed to get connection");
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('admin','inspector','reviewer')),
            display_name TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS inspection_forms (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            form_no TEXT NOT NULL UNIQUE,
            station_name TEXT NOT NULL,
            pile_id TEXT NOT NULL,
            pile_type TEXT NOT NULL,
            inspector_id INTEGER NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending_sign' CHECK(status IN ('pending_sign','inspecting','anomaly_reported','fault_confirmed','repair_submitted','repair_accepted','normal_complete','returned','correcting')),
            priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('normal','urgent')),
            version INTEGER NOT NULL DEFAULT 1,
            previous_handler_result TEXT,
            review_conclusion TEXT,
            anomaly_stop_reason TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (inspector_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS inspection_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            form_id INTEGER NOT NULL,
            item_name TEXT NOT NULL,
            item_category TEXT NOT NULL,
            check_result TEXT,
            check_value TEXT,
            standard_value TEXT,
            is_abnormal INTEGER NOT NULL DEFAULT 0,
            remark TEXT,
            original_item_id INTEGER,
            is_supplement INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (form_id) REFERENCES inspection_forms(id),
            FOREIGN KEY (original_item_id) REFERENCES inspection_items(id)
        );

        CREATE TABLE IF NOT EXISTS form_status_log (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            form_id INTEGER NOT NULL,
            from_status TEXT NOT NULL,
            to_status TEXT NOT NULL,
            operator_id INTEGER NOT NULL,
            operator_name TEXT NOT NULL,
            action_type TEXT NOT NULL,
            action_remark TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (form_id) REFERENCES inspection_forms(id),
            FOREIGN KEY (operator_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS supplement_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            form_id INTEGER NOT NULL,
            item_id INTEGER,
            supplement_type TEXT NOT NULL CHECK(supplement_type IN ('correction','supplement','review')),
            original_value TEXT,
            supplement_value TEXT,
            supplement_reason TEXT NOT NULL,
            operator_id INTEGER NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (form_id) REFERENCES inspection_forms(id),
            FOREIGN KEY (item_id) REFERENCES inspection_items(id),
            FOREIGN KEY (operator_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS anomaly_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            form_id INTEGER NOT NULL,
            anomaly_type TEXT NOT NULL,
            anomaly_reason TEXT NOT NULL,
            handler_id INTEGER NOT NULL,
            handler_result TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (form_id) REFERENCES inspection_forms(id),
            FOREIGN KEY (handler_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            form_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            message TEXT NOT NULL,
            is_read INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (form_id) REFERENCES inspection_forms(id),
            FOREIGN KEY (user_id) REFERENCES users(id)
        );",
    )
    .expect("Failed to create tables");

    seed_data(&conn);
}

fn seed_data(conn: &rusqlite::Connection) {
    let user_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0))
        .unwrap_or(0);

    if user_count > 0 {
        return;
    }

    conn.execute(
        "INSERT INTO users (username, password_hash, role, display_name) VALUES (?, ?, ?, ?)",
        params!["admin", "admin123", "admin", "系统管理员"],
    )
    .unwrap();

    conn.execute(
        "INSERT INTO users (username, password_hash, role, display_name) VALUES (?, ?, ?, ?)",
        params!["inspector1", "insp123", "inspector", "巡检员张三"],
    )
    .unwrap();

    conn.execute(
        "INSERT INTO users (username, password_hash, role, display_name) VALUES (?, ?, ?, ?)",
        params!["reviewer1", "rev123", "reviewer", "审核员李四"],
    )
    .unwrap();

    conn.execute(
        "INSERT INTO inspection_forms (form_no, station_name, pile_id, pile_type, inspector_id, status, priority, version, previous_handler_result, review_conclusion, anomaly_stop_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        params!["INS-2024-001", "城南充电站", "P-001", "DC", 2, "pending_sign", "normal", 1, None::<String>, None::<String>, None::<String>],
    )
    .unwrap();

    let form1_id = conn.last_insert_rowid();

    conn.execute(
        "INSERT INTO inspection_forms (form_no, station_name, pile_id, pile_type, inspector_id, status, priority, version, previous_handler_result, review_conclusion, anomaly_stop_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        params!["INS-2024-002", "城北充电站", "P-002", "AC", 2, "inspecting", "urgent", 2, "signed:巡检员张三", None::<String>, None::<String>],
    )
    .unwrap();

    let form2_id = conn.last_insert_rowid();

    conn.execute(
        "INSERT INTO inspection_forms (form_no, station_name, pile_id, pile_type, inspector_id, status, priority, version, previous_handler_result, review_conclusion, anomaly_stop_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        params!["INS-2024-003", "城东充电站", "P-003", "DC", 2, "anomaly_reported", "normal", 3, "anomaly_reported:巡检员张三", None::<String>, "充电桩外壳发现裂纹，需要更换"],
    )
    .unwrap();

    let form3_id = conn.last_insert_rowid();

    let items = [
        (form1_id, "外观检查", "外观", Some("无破损"), Some("正常")),
        (form1_id, "充电接口检查", "接口", Some("接触良好"), Some("正常")),
        (form1_id, "显示屏检查", "显示", Some("显示正常"), Some("正常")),
        (form2_id, "外观检查", "外观", Some("无破损"), Some("正常")),
        (form2_id, "充电接口检查", "接口", Some("接触不良"), Some("异常")),
        (form2_id, "显示屏检查", "显示", None, None),
        (form3_id, "外观检查", "外观", Some("有裂纹"), Some("异常")),
        (form3_id, "充电接口检查", "接口", Some("接触良好"), Some("正常")),
        (form3_id, "显示屏检查", "显示", Some("显示正常"), Some("正常")),
    ];

    for (form_id, name, category, check_result, standard) in &items {
        let is_abnormal = if *standard == Some("异常") { 1 } else { 0 };
        conn.execute(
            "INSERT INTO inspection_items (form_id, item_name, item_category, check_result, standard_value, is_abnormal) VALUES (?, ?, ?, ?, ?, ?)",
            params![form_id, name, category, check_result, standard, is_abnormal],
        )
        .unwrap();
    }

    conn.execute(
        "INSERT INTO anomaly_records (form_id, anomaly_type, anomaly_reason, handler_id) VALUES (?, ?, ?, ?)",
        params![form3_id, "设备损坏", "充电桩外壳发现裂纹，需要更换", 3],
    )
    .unwrap();

    conn.execute(
        "INSERT INTO form_status_log (form_id, from_status, to_status, operator_id, operator_name, action_type, action_remark) VALUES (?, ?, ?, ?, ?, ?, ?)",
        params![form2_id, "pending_sign", "inspecting", 2, "巡检员张三", "sign", None::<String>],
    )
    .unwrap();

    conn.execute(
        "INSERT INTO form_status_log (form_id, from_status, to_status, operator_id, operator_name, action_type, action_remark) VALUES (?, ?, ?, ?, ?, ?, ?)",
        params![form3_id, "pending_sign", "inspecting", 2, "巡检员张三", "sign", None::<String>],
    )
    .unwrap();

    conn.execute(
        "INSERT INTO form_status_log (form_id, from_status, to_status, operator_id, operator_name, action_type, action_remark) VALUES (?, ?, ?, ?, ?, ?, ?)",
        params![form3_id, "inspecting", "anomaly_reported", 2, "巡检员张三", "report_anomaly", Some("发现设备外壳裂纹")],
    )
    .unwrap();

    conn.execute(
        "INSERT INTO notifications (form_id, user_id, message) VALUES (?, ?, ?)",
        params![form3_id, 3, "充电桩P-003发现异常，请尽快审核"],
    )
    .unwrap();
}
