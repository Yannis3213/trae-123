use crate::config::PortConfig;
use rusqlite::{params, Connection};
use std::fs;

pub fn init_db(path: &str, ports: &PortConfig) -> Connection {
    if let Some(parent) = std::path::Path::new(path).parent() {
        fs::create_dir_all(parent).expect("Failed to create data directory");
    }

    let conn = Connection::open(path).expect("Failed to open database");
    conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")
        .expect("Failed to set pragmas");

    create_tables(&conn);
    save_port_config(&conn, ports);
    insert_demo_users(&conn);
    insert_sample_orders(&conn);

    conn
}

fn create_tables(conn: &Connection) {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL,
            display_name TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS system_config (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            config_key TEXT UNIQUE NOT NULL,
            config_value TEXT NOT NULL,
            config_type TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS port_mapping_audit (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            config_version TEXT NOT NULL,
            original_port INTEGER NOT NULL,
            mapped_port INTEGER NOT NULL,
            mapping_reason TEXT NOT NULL,
            frontend_port INTEGER NOT NULL,
            backend_port INTEGER NOT NULL,
            cors_origin TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS spare_part_orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_no TEXT UNIQUE NOT NULL,
            status TEXT NOT NULL DEFAULT '待派发',
            order_type TEXT NOT NULL DEFAULT '正常',
            customer_name TEXT NOT NULL,
            vehicle_model TEXT NOT NULL,
            plate_number TEXT NOT NULL,
            vin TEXT,
            parts_list TEXT NOT NULL,
            total_amount REAL NOT NULL DEFAULT 0,
            module TEXT NOT NULL DEFAULT '备件订购',
            current_handler_id INTEGER REFERENCES users(id),
            current_handler_role TEXT,
            service_advisor_id INTEGER REFERENCES users(id),
            repair_tech_id INTEGER REFERENCES users(id),
            after_sales_manager_id INTEGER REFERENCES users(id),
            deadline TEXT,
            version INTEGER NOT NULL DEFAULT 1,
            remark TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            closed_at TEXT
        );

        CREATE TABLE IF NOT EXISTS order_attachments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL REFERENCES spare_part_orders(id),
            file_name TEXT NOT NULL,
            file_content BLOB,
            uploaded_by INTEGER REFERENCES users(id),
            uploaded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS order_processing_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL REFERENCES spare_part_orders(id),
            operator_id INTEGER REFERENCES users(id),
            operator_role TEXT NOT NULL,
            action TEXT NOT NULL,
            from_status TEXT,
            to_status TEXT,
            module TEXT,
            remark TEXT,
            evidence TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER REFERENCES spare_part_orders(id),
            operator_id INTEGER REFERENCES users(id),
            operator_role TEXT,
            action TEXT NOT NULL,
            old_status TEXT,
            new_status TEXT,
            old_version INTEGER,
            new_version INTEGER,
            detail TEXT,
            failure_reason TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS exception_reasons (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL REFERENCES spare_part_orders(id),
            record_id INTEGER REFERENCES order_processing_records(id),
            reason_type TEXT NOT NULL,
            reason_detail TEXT NOT NULL,
            resolved INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );",
    )
    .expect("Failed to create tables");
}

fn save_port_config(conn: &Connection, ports: &PortConfig) {
    use chrono::Utc;
    let now = Utc::now().to_rfc3339();

    let config_items = [
        ("config_version", &ports.version, "system"),
        ("backend_port", &ports.backend_port.to_string(), "port"),
        ("frontend_port", &ports.frontend_port.to_string(), "port"),
        ("backend_host", &ports.backend_host, "host"),
        ("frontend_host", &ports.frontend_host, "host"),
        ("cors_origin", &ports.cors_origin, "security"),
        ("port_mapping_note", &ports.port_mapping_note, "system"),
    ];

    for (key, value, ctype) in config_items.iter() {
        conn.execute(
            "INSERT OR REPLACE INTO system_config (config_key, config_value, config_type, created_at) VALUES (?1, ?2, ?3, ?4)",
            params![key, value, ctype, now],
        ).ok();
    }

    let mapping_reason = if ports.original_requested_port > 65535 {
        format!("原端口 {} 超出 TCP 端口最大值 65535，已自动映射到 {}", ports.original_requested_port, ports.backend_port)
    } else {
        "端口映射正常，无需调整".to_string()
    };

    conn.execute(
        "INSERT INTO port_mapping_audit (config_version, original_port, mapped_port, mapping_reason, frontend_port, backend_port, cors_origin, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            ports.version,
            ports.original_requested_port,
            ports.backend_port,
            mapping_reason,
            ports.frontend_port,
            ports.backend_port,
            ports.cors_origin,
            now,
        ],
    ).ok();
}

fn insert_demo_users(conn: &Connection) {
    let count: i64 = conn
        .query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0))
        .unwrap_or(0);

    if count > 0 {
        return;
    }

    conn.execute(
        "INSERT INTO users (username, password_hash, role, display_name) VALUES (?1, ?2, ?3, ?4)",
        &["guwen1", "123456", "服务顾问", "张顾问"],
    )
    .expect("Failed to insert demo user");

    conn.execute(
        "INSERT INTO users (username, password_hash, role, display_name) VALUES (?1, ?2, ?3, ?4)",
        &["jishi1", "123456", "维修技师", "李技师"],
    )
    .expect("Failed to insert demo user");

    conn.execute(
        "INSERT INTO users (username, password_hash, role, display_name) VALUES (?1, ?2, ?3, ?4)",
        &["jingli1", "123456", "售后经理", "王经理"],
    )
    .expect("Failed to insert demo user");
}

fn insert_sample_orders(conn: &Connection) {
    let count: i64 = conn
        .query_row("SELECT COUNT(*) FROM spare_part_orders", [], |row| row.get(0))
        .unwrap_or(0);

    if count > 0 {
        return;
    }

    let parts_normal = serde_json::json!([
        {"part_name": "机油滤芯", "part_no": "BMW-OIL-001", "quantity": 2, "unit_price": 85.0, "remark": "原厂件"},
        {"part_name": "空气滤芯", "part_no": "BMW-AIR-002", "quantity": 1, "unit_price": 120.0, "remark": "原厂件"}
    ]).to_string();

    let parts_shortage = serde_json::json!([
        {"part_name": "变速箱油", "part_no": "AUDI-GEAR-003", "quantity": 5, "unit_price": 280.0, "remark": "需订购"},
        {"part_name": "刹车盘", "part_no": "AUDI-BRAKE-004", "quantity": 2, "unit_price": 650.0, "remark": "缺货中"}
    ]).to_string();

    let parts_overdue = serde_json::json!([
        {"part_name": "前保险杠", "part_no": "BENZ-BUMP-005", "quantity": 1, "unit_price": 3500.0, "remark": "需喷漆"},
        {"part_name": "中网", "part_no": "BENZ-GRIL-006", "quantity": 1, "unit_price": 890.0, "remark": "镀铬款"}
    ]).to_string();

    let parts_return = serde_json::json!([
        {"part_name": "火花塞", "part_no": "TOY-SPARK-007", "quantity": 4, "unit_price": 95.0, "remark": "铱金款"}
    ]).to_string();

    let now = chrono::Utc::now();
    let future_10d = (now + chrono::Duration::days(10)).format("%Y-%m-%d").to_string();
    let future_2d = (now + chrono::Duration::days(2)).format("%Y-%m-%d").to_string();
    let past_3d = (now - chrono::Duration::days(3)).format("%Y-%m-%d").to_string();
    let past_1d = (now - chrono::Duration::days(1)).format("%Y-%m-%d %H:%M:%S").to_string();
    let now_str = now.format("%Y-%m-%d %H:%M:%S").to_string();

    conn.execute(
        "INSERT INTO spare_part_orders (order_no, status, order_type, customer_name, vehicle_model, plate_number, vin, parts_list, total_amount, module, current_handler_id, current_handler_role, service_advisor_id, deadline, version, remark, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)",
        params![
            "BJDD-20260610-0001", "待派发", "正常",
            "陈先生", "宝马5系", "京B88888", "WBA5A5C55DF654321",
            parts_normal, 290.0, "备件订购",
            1, "服务顾问", 1, future_10d, 1,
            "正常流转样例：月底集中订购",
            "2026-06-10 09:00:00", "2026-06-10 09:00:00"
        ],
    ).expect("Failed to insert sample order 1");

    conn.execute(
        "INSERT INTO order_processing_records (order_id, operator_id, operator_role, action, from_status, to_status, module, remark, created_at) VALUES (1, 1, '服务顾问', '发起', NULL, '待派发', '备件订购', '正常流转样例', '2026-06-10 09:00:00')",
        [],
    ).ok();

    conn.execute(
        "INSERT INTO audit_logs (order_id, operator_id, operator_role, action, old_status, new_status, old_version, new_version, created_at) VALUES (1, 1, '服务顾问', '发起', NULL, '待派发', 0, 1, '2026-06-10 09:00:00')",
        [],
    ).ok();

    conn.execute(
        "INSERT INTO spare_part_orders (order_no, status, order_type, customer_name, vehicle_model, plate_number, vin, parts_list, total_amount, module, current_handler_id, current_handler_role, service_advisor_id, repair_tech_id, deadline, version, remark, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19)",
        params![
            "BJDD-20260611-0002", "处理中", "缺料",
            "刘女士", "奥迪A6L", "京C66666", "LFV3A24G4D3012345",
            parts_shortage, 2700.0, "到货验收",
            2, "维修技师", 1, 2, future_2d, 2,
            "缺料样例：变速箱油缺货，需等3天",
            "2026-06-11 10:30:00", "2026-06-12 14:00:00"
        ],
    ).expect("Failed to insert sample order 2");

    conn.execute(
        "INSERT INTO order_processing_records (order_id, operator_id, operator_role, action, from_status, to_status, module, remark, created_at) VALUES (2, 1, '服务顾问', '发起', NULL, '待派发', '备件订购', '缺料样例', '2026-06-11 10:30:00')",
        [],
    ).ok();
    conn.execute(
        "INSERT INTO order_processing_records (order_id, operator_id, operator_role, action, from_status, to_status, module, remark, evidence, created_at) VALUES (2, 2, '维修技师', '派发', '待派发', '处理中', '到货验收', '接单处理', '{\"arrival_status\":\"部分到货\",\"acceptance_result\":\"待补料\"}', '2026-06-12 14:00:00')",
        [],
    ).ok();

    conn.execute(
        "INSERT INTO audit_logs (order_id, operator_id, operator_role, action, old_status, new_status, old_version, new_version, created_at) VALUES (2, 1, '服务顾问', '发起', NULL, '待派发', 0, 1, '2026-06-11 10:30:00')",
        [],
    ).ok();
    conn.execute(
        "INSERT INTO audit_logs (order_id, operator_id, operator_role, action, old_status, new_status, old_version, new_version, created_at) VALUES (2, 2, '维修技师', '派发', '待派发', '处理中', 1, 2, '2026-06-12 14:00:00')",
        [],
    ).ok();

    conn.execute(
        "INSERT INTO exception_reasons (order_id, reason_type, reason_detail, resolved, created_at) VALUES (2, '缺料', '变速箱油型号不匹配，供应商缺货，预计3天后到货', 0, '2026-06-12 14:30:00')",
        [],
    ).ok();

    conn.execute(
        "INSERT INTO spare_part_orders (order_no, status, order_type, customer_name, vehicle_model, plate_number, vin, parts_list, total_amount, module, current_handler_id, current_handler_role, service_advisor_id, repair_tech_id, deadline, version, remark, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19)",
        params![
            "BJDD-20260608-0003", "处理中", "逾期",
            "赵总", "奔驰E级", "京A99999", "LE4ZG4JB5EL123456",
            parts_overdue, 4390.0, "到货验收",
            2, "维修技师", 1, 2, past_3d, 2,
            "逾期样例：前保险杠喷漆延误，已超期3天",
            "2026-06-08 08:00:00", "2026-06-09 11:00:00"
        ],
    ).expect("Failed to insert sample order 3");

    conn.execute(
        "INSERT INTO order_processing_records (order_id, operator_id, operator_role, action, from_status, to_status, module, remark, evidence, created_at) VALUES (3, 1, '服务顾问', '发起', NULL, '待派发', '备件订购', '逾期样例', '2026-06-08 08:00:00')",
        [],
    ).ok();
    conn.execute(
        "INSERT INTO order_processing_records (order_id, operator_id, operator_role, action, from_status, to_status, module, remark, evidence, created_at) VALUES (3, 2, '维修技师', '派发', '待派发', '处理中', '到货验收', '已接单', '{\"arrival_status\":\"全部到货\",\"acceptance_result\":\"合格\"}', '2026-06-09 11:00:00')",
        [],
    ).ok();

    conn.execute(
        "INSERT INTO audit_logs (order_id, operator_id, operator_role, action, old_status, new_status, old_version, new_version, created_at) VALUES (3, 1, '服务顾问', '发起', NULL, '待派发', 0, 1, '2026-06-08 08:00:00')",
        [],
    ).ok();
    conn.execute(
        "INSERT INTO audit_logs (order_id, operator_id, operator_role, action, old_status, new_status, old_version, new_version, created_at) VALUES (3, 2, '维修技师', '派发', '待派发', '处理中', 1, 2, '2026-06-09 11:00:00')",
        [],
    ).ok();

    conn.execute(
        "INSERT INTO exception_reasons (order_id, reason_type, reason_detail, resolved, created_at) VALUES (3, '逾期', '前保险杠喷漆工序延误，已超截止日期3天，责任人为李技师', 0, '2026-06-11 09:00:00')",
        [],
    ).ok();

    conn.execute(
        "INSERT INTO spare_part_orders (order_no, status, order_type, customer_name, vehicle_model, plate_number, vin, parts_list, total_amount, module, current_handler_id, current_handler_role, service_advisor_id, repair_tech_id, deadline, version, remark, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19)",
        params![
            "BJDD-20260613-0004", "待派发", "退回",
            "孙先生", "丰田凯美瑞", "京D55555", "LVGBH42K6DG987654",
            parts_return, 380.0, "备件订购",
            1, "服务顾问", 1, 2, future_10d, 3,
            "退回补正样例：火花塞型号错误，已退回重新订购",
            "2026-06-12 16:00:00", past_1d
        ],
    ).expect("Failed to insert sample order 4");

    conn.execute(
        "INSERT INTO order_processing_records (order_id, operator_id, operator_role, action, from_status, to_status, module, remark, created_at) VALUES (4, 1, '服务顾问', '发起', NULL, '待派发', '备件订购', '退回补正样例', '2026-06-12 16:00:00')",
        [],
    ).ok();
    conn.execute(
        "INSERT INTO order_processing_records (order_id, operator_id, operator_role, action, from_status, to_status, module, evidence, created_at) VALUES (4, 2, '维修技师', '派发', '待派发', '处理中', '到货验收', '{\"arrival_status\":\"全部到货\",\"acceptance_result\":\"合格\"}', '2026-06-13 09:00:00')",
        [],
    ).ok();
    conn.execute(
        "INSERT INTO order_processing_records (order_id, operator_id, operator_role, action, from_status, to_status, module, remark, created_at) VALUES (4, 2, '维修技师', '退回', '处理中', '待派发', '备件订购', '火花塞型号不对，需重新订购', '2026-06-13 15:30:00')",
        [],
    ).ok();

    conn.execute(
        "INSERT INTO audit_logs (order_id, operator_id, operator_role, action, old_status, new_status, old_version, new_version, created_at) VALUES (4, 1, '服务顾问', '发起', NULL, '待派发', 0, 1, '2026-06-12 16:00:00')",
        [],
    ).ok();
    conn.execute(
        "INSERT INTO audit_logs (order_id, operator_id, operator_role, action, old_status, new_status, old_version, new_version, created_at) VALUES (4, 2, '维修技师', '派发', '待派发', '处理中', 1, 2, '2026-06-13 09:00:00')",
        [],
    ).ok();
    conn.execute(
        "INSERT INTO audit_logs (order_id, operator_id, operator_role, action, old_status, new_status, old_version, new_version, failure_reason, created_at) VALUES (4, 2, '维修技师', '退回', '处理中', '待派发', 2, 3, '火花塞型号错误，需退回补正', '2026-06-13 15:30:00')",
        [],
    ).ok();

    conn.execute(
        "INSERT INTO exception_reasons (order_id, reason_type, reason_detail, resolved, created_at) VALUES (4, '退回', '火花塞型号订购错误，原车为电阻型，订成铱金型，需退回补正', 0, '2026-06-13 15:30:00')",
        [],
    ).ok();

    let _ = now_str;
}
