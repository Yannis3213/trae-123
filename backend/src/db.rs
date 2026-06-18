use rusqlite::{Connection, params};
use std::sync::Mutex;
use anyhow::Result;
use uuid::Uuid;
use argon2::{Argon2, PasswordHasher};
use argon2::password_hash::SaltString;
use rand::rngs::OsRng;

pub struct AppState {
    pub db: Mutex<Connection>,
    pub jwt_secret: String,
}

pub fn init_database(db_path: &str) -> Result<Connection> {
    let conn = Connection::open(db_path)?;
    conn.execute_batch(include_str!("../schema.sql"))?;
    Ok(conn)
}

pub fn seed_demo_data(conn: &Connection) -> Result<()> {
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0))?;
    if count > 0 {
        return Ok(());
    }

    let users = vec![
        ("admin", "管理员", "admin"),
        ("cs_zhang", "张客服", "customer_service"),
        ("cs_li", "李客服", "customer_service"),
        ("construct_wang", "王施工", "construction"),
        ("construct_zhao", "赵施工", "construction"),
        ("inspect_liu", "刘验收", "inspector"),
        ("inspect_chen", "陈验收", "inspector"),
        ("ops_sun", "孙运营", "operations"),
    ];

    let argon2 = Argon2::default();
    let password = "123456";

    for (username, real_name, role) in &users {
        let salt = SaltString::generate(&mut OsRng);
        let password_hash = argon2
            .hash_password(password.as_bytes(), &salt)
            .map_err(|e| anyhow::anyhow!("Password hash error: {}", e))?
            .to_string();
        let id = Uuid::new_v4().to_string();

        conn.execute(
            "INSERT INTO users (id, username, password_hash, real_name, role) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![id, username, password_hash, real_name, role],
        )?;
    }

    let app_count: i64 = conn.query_row("SELECT COUNT(*) FROM meter_replacement_applications", [], |row| row.get(0))?;
    if app_count > 0 {
        return Ok(());
    }

    let demo_applications = vec![
        ("HB20240601001", "张三", "13800138001", "北京市朝阳区幸福小区1号楼1单元101", "G10001", "智能膜式燃气表", "老旧表具更换", "pending_accept", "normal", "2024-06-25 23:59:59", "cs_zhang", "张客服"),
        ("HB20240601002", "李四", "13800138002", "北京市朝阳区幸福小区2号楼3单元202", "G10002", "智能膜式燃气表", "计量不准确", "accepted", "high", "2024-06-20 23:59:59", "cs_zhang", "张客服"),
        ("HB20240601003", "王五", "13800138003", "北京市海淀区中关村小区5号楼2单元301", "G10003", "物联网燃气表", "用户申请更换", "under_construction", "normal", "2024-06-18 23:59:59", "cs_li", "李客服"),
        ("HB20240601004", "赵六", "13800138004", "北京市西城区金融街小区8号楼1单元501", "G10004", "智能膜式燃气表", "安全隐患整改", "pending_inspection", "high", "2024-06-15 23:59:59", "cs_li", "李客服"),
        ("HB20240601005", "孙七", "13800138005", "北京市东城区王府井小区3号楼4单元102", "G10005", "物联网燃气表", "老旧表具更换", "completed", "normal", "2024-06-10 23:59:59", "cs_zhang", "张客服"),
        ("HB20240601006", "周八", "13800138006", "北京市丰台区方庄小区6号楼2单元403", "G10006", "智能膜式燃气表", "表具损坏", "pending_accept", "urgent", "2024-06-30 23:59:59", "cs_li", "李客服"),
        ("HB20240601007", "吴九", "13800138007", "北京市石景山区古城小区1号楼1单元601", "G10007", "物联网燃气表", "计量不准确", "accepted", "normal", "2024-06-22 23:59:59", "cs_zhang", "张客服"),
        ("HB20240601008", "郑十", "13800138008", "北京市通州区通州北苑小区7号楼3单元302", "G10008", "智能膜式燃气表", "用户申请更换", "under_construction", "low", "2024-06-28 23:59:59", "cs_li", "李客服"),
        ("HB20240601009", "冯十一", "13800138009", "北京市昌平区回龙观小区4号楼5单元201", "G10009", "物联网燃气表", "安全隐患整改", "pending_inspection", "normal", "2024-06-19 23:59:59", "cs_zhang", "张客服"),
        ("HB20240601010", "陈十二", "13800138010", "北京市大兴区黄村小区9号楼1单元101", "G10010", "智能膜式燃气表", "老旧表具更换", "pending_accept", "high", "2024-06-17 23:59:59", "cs_li", "李客服"),
        ("HB20240601011", "褚十三", "13800138011", "北京市顺义区后沙峪小区2号楼2单元502", "G10011", "物联网燃气表", "表具损坏", "completed", "normal", "2024-06-08 23:59:59", "cs_zhang", "张客服"),
        ("HB20240601012", "卫十四", "13800138012", "北京市房山区良乡小区5号楼3单元401", "G10012", "智能膜式燃气表", "计量不准确", "accepted", "urgent", "2024-06-12 23:59:59", "cs_li", "李客服"),
    ];

    for (app_no, name, phone, addr, old_meter, meter_type, reason, status, priority, deadline, applicant_id, applicant_name) in demo_applications {
        let id = Uuid::new_v4().to_string();
        let is_overdue = if status != "completed" {
            // 模拟部分逾期
            if app_no.ends_with("004") || app_no.ends_with("010") || app_no.ends_with("012") {
                1
            } else {
                0
            }
        } else {
            0
        };

        let (accepted_by, accepted_at, construction_team, construction_start, construction_finish, inspector, inspected_at, inspection_result) = match status {
            "pending_accept" => (None, None, None, None, None, None, None, None),
            "accepted" => (Some("张客服".to_string()), Some("2024-06-02 10:00:00".to_string()), None, None, None, None, None, None),
            "under_construction" => (Some("李客服".to_string()), Some("2024-06-03 09:00:00".to_string()), Some("施工一队".to_string()), Some("2024-06-05 14:00:00".to_string()), None, None, None, None),
            "pending_inspection" => (Some("张客服".to_string()), Some("2024-06-04 11:00:00".to_string()), Some("施工二队".to_string()), Some("2024-06-06 09:00:00".to_string()), Some("2024-06-07 16:00:00".to_string()), None, None, None),
            "completed" => (Some("李客服".to_string()), Some("2024-06-02 14:00:00".to_string()), Some("施工一队".to_string()), Some("2024-06-03 10:00:00".to_string()), Some("2024-06-04 15:00:00".to_string()), Some("刘验收".to_string()), Some("2024-06-05 10:00:00".to_string()), Some("合格".to_string())),
            _ => (None, None, None, None, None, None, None, None),
        };

        conn.execute(
            "INSERT INTO meter_replacement_applications 
             (id, application_no, customer_name, customer_phone, customer_address, old_meter_no, new_meter_no, 
              meter_type, replacement_reason, status, priority, deadline, is_overdue, 
              applicant_id, applicant_name, accepted_by, accepted_at, construction_team, 
              construction_start_at, construction_finish_at, inspector, inspected_at, inspection_result)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23)",
            params![
                id, app_no, name, phone, addr, old_meter, None::<String>,
                meter_type, reason, status, priority, deadline, is_overdue,
                applicant_id, applicant_name, accepted_by, accepted_at, construction_team,
                construction_start, construction_finish, inspector, inspected_at, inspection_result
            ],
        )?;

        if status == "completed" {
            let log_id = Uuid::new_v4().to_string();
            conn.execute(
                "INSERT INTO operation_logs (id, application_id, operator_id, operator_name, operation_type, from_status, to_status, remark)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![log_id, id, "inspect_liu", "刘验收", "inspect", "pending_inspection", "completed", "验收合格，表具运行正常"],
            )?;
        }
    }

    Ok(())
}
