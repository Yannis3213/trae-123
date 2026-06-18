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
    let mut user_ids: std::collections::HashMap<String, String> = std::collections::HashMap::new();

    for (username, real_name, role) in &users {
        let salt = SaltString::generate(&mut OsRng);
        let password_hash = argon2
            .hash_password(password.as_bytes(), &salt)
            .map_err(|e| anyhow::anyhow!("Password hash error: {}", e))?
            .to_string();
        let id = Uuid::new_v4().to_string();
        user_ids.insert(username.to_string(), id.clone());

        conn.execute(
            "INSERT INTO users (id, username, password_hash, real_name, role) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![id, username, password_hash, real_name, role],
        )?;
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
        ("HB20240601013", "蒋十五", "13800138013", "北京市平谷区平谷小区3号楼1单元201", "G10013", "物联网燃气表", "老旧表具更换", "pending_accept", "normal", "2024-06-16 23:59:59", "cs_zhang", "张客服"),
        ("HB20240601014", "沈十六", "13800138014", "北京市怀柔区怀柔小区5号楼2单元303", "G10014", "智能膜式燃气表", "用户申请更换", "accepted", "normal", "2024-06-14 23:59:59", "cs_li", "李客服"),
    ];

    let mut app_map: std::collections::HashMap<String, String> = std::collections::HashMap::new();

    for (app_no, name, phone, addr, old_meter, meter_type, reason, status, priority, deadline, applicant_id, applicant_name) in demo_applications {
        let id = Uuid::new_v4().to_string();
        app_map.insert(app_no.to_string(), id.clone());

        let is_overdue = if status != "completed" {
            if app_no.ends_with("004") || app_no.ends_with("010") || app_no.ends_with("012") || app_no.ends_with("013") || app_no.ends_with("014") {
                1
            } else {
                0
            }
        } else {
            0
        };

        let (accepted_by, accepted_at, construction_team, construction_start, construction_finish, inspector, inspected_at, inspection_result, new_meter_no) = match status {
            "pending_accept" => (None, None, None, None, None, None, None, None, None),
            "accepted" => (Some("张客服".to_string()), Some("2024-06-02 10:00:00".to_string()), None, None, None, None, None, None, None),
            "under_construction" => (Some("李客服".to_string()), Some("2024-06-03 09:00:00".to_string()), Some("施工一队".to_string()), Some("2024-06-05 14:00:00".to_string()), None, None, None, None, Some("G20003".to_string())),
            "pending_inspection" => (Some("张客服".to_string()), Some("2024-06-04 11:00:00".to_string()), Some("施工二队".to_string()), Some("2024-06-06 09:00:00".to_string()), Some("2024-06-07 16:00:00".to_string()), None, None, None, Some("G20004".to_string())),
            "completed" => (Some("李客服".to_string()), Some("2024-06-02 14:00:00".to_string()), Some("施工一队".to_string()), Some("2024-06-03 10:00:00".to_string()), Some("2024-06-04 15:00:00".to_string()), Some("刘验收".to_string()), Some("2024-06-05 10:00:00".to_string()), Some("合格".to_string()), Some("G20005".to_string())),
            _ => (None, None, None, None, None, None, None, None, None),
        };

        conn.execute(
            "INSERT INTO meter_replacement_applications 
             (id, application_no, customer_name, customer_phone, customer_address, old_meter_no, new_meter_no, 
              meter_type, replacement_reason, status, priority, deadline, is_overdue, 
              applicant_id, applicant_name, accepted_by, accepted_at, construction_team, 
              construction_start_at, construction_finish_at, inspector, inspected_at, inspection_result)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23)",
            params![
                id, app_no, name, phone, addr, old_meter, new_meter_no,
                meter_type, reason, status, priority, deadline, is_overdue,
                applicant_id, applicant_name, accepted_by, accepted_at, construction_team,
                construction_start, construction_finish, inspector, inspected_at, inspection_result
            ],
        )?;

        if status == "completed" {
            let binding = String::new();
            let log_id = Uuid::new_v4().to_string();
            conn.execute(
                "INSERT INTO operation_logs (id, application_id, operator_id, operator_name, operation_type, batch_id, from_status, to_status, exception_type, exception_category, exception_reason, correction_content, remark)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
                params![
                    log_id, id, user_ids.get("inspect_liu").unwrap_or(&binding), "刘验收", "inspect",
                    None::<String>, "pending_inspection", "completed",
                    None::<String>, None::<String>, None::<String>, None::<String>,
                    Some("验收合格，表具运行正常")
                ],
            )?;

            let log_id2 = Uuid::new_v4().to_string();
            conn.execute(
                "INSERT INTO operation_logs (id, application_id, operator_id, operator_name, operation_type, batch_id, from_status, to_status, exception_type, exception_category, exception_reason, correction_content, remark)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
                params![
                    log_id2, id, user_ids.get("construct_wang").unwrap_or(&binding), "王施工", "finish_construction",
                    None::<String>, "under_construction", "pending_inspection",
                    None::<String>, None::<String>, None::<String>, None::<String>, None::<String>
                ],
            )?;
        }
    }

    let binding = String::new();
    let cs_zhang_id = user_ids.get("cs_zhang").unwrap_or(&binding);
    let cs_li_id = user_ids.get("cs_li").unwrap_or(&binding);
    let construct_wang_id = user_ids.get("construct_wang").unwrap_or(&binding);
    let inspect_liu_id = user_ids.get("inspect_liu").unwrap_or(&binding);
    let admin_id = user_ids.get("admin").unwrap_or(&binding);

    let app_004_id = app_map.get("HB20240601004").unwrap_or(&binding);
    let log_id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO operation_logs (id, application_id, operator_id, operator_name, operation_type, batch_id, from_status, to_status, exception_type, exception_category, exception_reason, correction_content, remark)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            log_id, app_004_id,
            cs_zhang_id, "张客服",
            "exception_attempt", None::<String>,
            "pending_inspection", "pending_inspection",
            Some("deadline"), Some("时限逾期"),
            Some("尝试验收逾期单据 HB20240601004，时限已过，需先记录异常并申请延期"),
            None::<String>, None::<String>
        ],
    )?;

    let app_010_id = app_map.get("HB20240601010").unwrap_or(&binding);
    let log_id2 = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO operation_logs (id, application_id, operator_id, operator_name, operation_type, batch_id, from_status, to_status, exception_type, exception_category, exception_reason, correction_content, remark)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            log_id2, app_010_id,
            cs_li_id, "李客服",
            "batch_accept_attempt", None::<String>,
            "pending_accept", "pending_accept",
            Some("deadline"), Some("时限逾期"),
            Some("批量受理时拦截逾期单据 HB20240601010，已逾期 2 天，需单独处理"),
            None::<String>, None::<String>
        ],
    )?;

    let app_002_id = app_map.get("HB20240601002").unwrap_or(&binding);
    let log_id3 = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO operation_logs (id, application_id, operator_id, operator_name, operation_type, batch_id, from_status, to_status, exception_type, exception_category, exception_reason, correction_content, remark)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            log_id3, app_002_id,
            cs_zhang_id, "张客服",
            "correction", None::<String>,
            "accepted", "accepted",
            None::<String>, None::<String>, None::<String>,
            Some("请补充用户身份证复印件和表具照片，施工队反馈旧表拆除时发现表封有撬动痕迹，需要用户确认说明"),
            Some("材料不全，已通知客户补正")
        ],
    )?;

    let app_003_id = app_map.get("HB20240601003").unwrap_or(&binding);
    let log_id4 = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO operation_logs (id, application_id, operator_id, operator_name, operation_type, batch_id, from_status, to_status, exception_type, exception_category, exception_reason, correction_content, remark)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            log_id4, app_003_id,
            construct_wang_id, "王施工",
            "exception", None::<String>,
            "under_construction", "under_construction",
            Some("material"), Some("材料缺失"),
            Some("施工现场发现缺少专用接头配件，新表型号与管道接口不匹配，需重新申领适配配件"),
            None::<String>,
            Some("已通知仓库调配配件，预计延误 1 个工作日")
        ],
    )?;

    let app_009_id = app_map.get("HB20240601009").unwrap_or(&binding);
    let log_id5 = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO operation_logs (id, application_id, operator_id, operator_name, operation_type, batch_id, from_status, to_status, exception_type, exception_category, exception_reason, correction_content, remark)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            log_id5, app_009_id,
            inspect_liu_id, "刘验收",
            "inspect_attempt", None::<String>,
            "pending_inspection", "pending_inspection",
            Some("permission"), Some("权限不足"),
            Some("当前登录账号为验收员角色，但该单据对应施工队未提交完工确认单，系统权限校验不通过，无法验收"),
            None::<String>, None::<String>
        ],
    )?;

    let app_001_id = app_map.get("HB20240601001").unwrap_or(&binding);
    let log_id6 = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO operation_logs (id, application_id, operator_id, operator_name, operation_type, batch_id, from_status, to_status, exception_type, exception_category, exception_reason, correction_content, remark)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            log_id6, app_001_id,
            admin_id, "管理员",
            "accept_attempt", None::<String>,
            "pending_accept", "pending_accept",
            Some("status"), Some("状态异常"),
            Some("检测到该申请状态与后端记录不一致，后端记录为 pending_accept，但页面缓存显示为 accepted，已阻止静默覆盖，需刷新页面确认最新状态"),
            None::<String>, None::<String>
        ],
    )?;

    let app_012_id = app_map.get("HB20240601012").unwrap_or(&binding);
    let log_id7 = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO operation_logs (id, application_id, operator_id, operator_name, operation_type, batch_id, from_status, to_status, exception_type, exception_category, exception_reason, correction_content, remark)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            log_id7, app_012_id,
            admin_id, "管理员",
            "batch_dispatch_attempt", None::<String>,
            "accepted", "accepted",
            Some("deadline"), Some("时限逾期"),
            Some("批量派单时拦截逾期单据 HB20240601012，截止日期已过 7 天，禁止批量派单，需逐条记录异常原因后手动处理"),
            None::<String>, None::<String>
        ],
    )?;

    let batch_demo_001 = "batch_demo_001";
    let app_batch1_010_id = app_map.get("HB20240601010").unwrap_or(&binding);
    let log_batch1_1 = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO operation_logs (id, application_id, operator_id, operator_name, operation_type, batch_id, from_status, to_status, exception_type, exception_category, exception_reason, correction_content, remark)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            log_batch1_1, app_batch1_010_id,
            cs_li_id, "李客服",
            "batch_accept_attempt", Some(batch_demo_001),
            "pending_accept", "pending_accept",
            Some("deadline"), Some("时限逾期"),
            Some("时限问题：逾期单据 HB20240601010，已逾期 2 天，禁止批量受理，需单独处理"),
            None::<String>, None::<String>
        ],
    )?;

    let app_batch1_013_id = app_map.get("HB20240601013").unwrap_or(&binding);
    let log_batch1_2 = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO operation_logs (id, application_id, operator_id, operator_name, operation_type, batch_id, from_status, to_status, exception_type, exception_category, exception_reason, correction_content, remark)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            log_batch1_2, app_batch1_013_id,
            cs_li_id, "李客服",
            "batch_accept_attempt", Some(batch_demo_001),
            "pending_accept", "pending_accept",
            Some("deadline"), Some("时限逾期"),
            Some("时限问题：逾期单据 HB20240601013，已逾期 3 天，禁止批量受理，需单独处理"),
            None::<String>, None::<String>
        ],
    )?;

    let batch_demo_002 = "batch_demo_002";
    let app_batch2_005_id = app_map.get("HB20240601005").unwrap_or(&binding);
    let log_batch2_1 = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO operation_logs (id, application_id, operator_id, operator_name, operation_type, batch_id, from_status, to_status, exception_type, exception_category, exception_reason, correction_content, remark)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            log_batch2_1, app_batch2_005_id,
            cs_zhang_id, "张客服",
            "batch_dispatch_attempt", Some(batch_demo_002),
            "accepted", "accepted",
            Some("material"), Some("材料缺失"),
            Some("材料问题：HB20240601005 未分配施工队，施工队信息为空，禁止批量派单"),
            None::<String>, None::<String>
        ],
    )?;

    let app_batch2_006_id = app_map.get("HB20240601006").unwrap_or(&binding);
    let log_batch2_2 = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO operation_logs (id, application_id, operator_id, operator_name, operation_type, batch_id, from_status, to_status, exception_type, exception_category, exception_reason, correction_content, remark)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            log_batch2_2, app_batch2_006_id,
            cs_zhang_id, "张客服",
            "batch_dispatch_attempt", Some(batch_demo_002),
            "accepted", "accepted",
            Some("material"), Some("材料缺失"),
            Some("材料问题：HB20240601006 未分配施工队，施工队信息为空，禁止批量派单"),
            None::<String>, None::<String>
        ],
    )?;

    let batch_demo_003 = "batch_demo_003";
    let app_batch3_005_id = app_map.get("HB20240601005").unwrap_or(&binding);
    let log_batch3_1 = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO operation_logs (id, application_id, operator_id, operator_name, operation_type, batch_id, from_status, to_status, exception_type, exception_category, exception_reason, correction_content, remark)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            log_batch3_1, app_batch3_005_id,
            construct_wang_id, "王施工",
            "batch_dispatch_attempt", Some(batch_demo_003),
            "accepted", "accepted",
            Some("permission"), Some("权限不足"),
            Some("权限问题：HB20240601005 批量派单操作被拒绝，施工主管王施工无派单权限，需客服或管理员操作"),
            None::<String>, None::<String>
        ],
    )?;

    let app_batch3_006_id = app_map.get("HB20240601006").unwrap_or(&binding);
    let log_batch3_2 = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO operation_logs (id, application_id, operator_id, operator_name, operation_type, batch_id, from_status, to_status, exception_type, exception_category, exception_reason, correction_content, remark)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            log_batch3_2, app_batch3_006_id,
            construct_wang_id, "王施工",
            "batch_dispatch_attempt", Some(batch_demo_003),
            "accepted", "accepted",
            Some("permission"), Some("权限不足"),
            Some("权限问题：HB20240601006 批量派单操作被拒绝，施工主管王施工无派单权限，需客服或管理员操作"),
            None::<String>, None::<String>
        ],
    )?;

    let batch_demo_004 = "batch_demo_004";
    let app_batch4_001_id = app_map.get("HB20240601001").unwrap_or(&binding);
    let log_batch4_1 = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO operation_logs (id, application_id, operator_id, operator_name, operation_type, batch_id, from_status, to_status, exception_type, exception_category, exception_reason, correction_content, remark)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            log_batch4_1, app_batch4_001_id,
            cs_zhang_id, "张客服",
            "batch_finish_construction_attempt", Some(batch_demo_004),
            "pending_accept", "pending_accept",
            Some("status"), Some("状态异常"),
            Some("状态问题：HB20240601001 当前状态为 pending_accept，不是施工中状态(under_construction)，无法批量完工"),
            None::<String>, None::<String>
        ],
    )?;

    let app_batch4_002_id = app_map.get("HB20240601002").unwrap_or(&binding);
    let log_batch4_2 = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO operation_logs (id, application_id, operator_id, operator_name, operation_type, batch_id, from_status, to_status, exception_type, exception_category, exception_reason, correction_content, remark)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            log_batch4_2, app_batch4_002_id,
            cs_zhang_id, "张客服",
            "batch_finish_construction_attempt", Some(batch_demo_004),
            "accepted", "accepted",
            Some("status"), Some("状态异常"),
            Some("状态问题：HB20240601002 当前状态为 accepted，不是施工中状态(under_construction)，无法批量完工"),
            None::<String>, None::<String>
        ],
    )?;

    let notifications = vec![
        (cs_zhang_id, "补正通知", "您申请的 HB20240601002 需要补充用户身份证复印件", Some(app_002_id.clone())),
        (cs_li_id, "逾期提醒", "您负责的 HB20240601010 已逾期 2 天，请尽快处理", Some(app_010_id.clone())),
        (construct_wang_id, "异常记录", "HB20240601003 施工时发现配件不匹配，已记录异常", Some(app_003_id.clone())),
        (inspect_liu_id, "验收提醒", "有 2 笔单据待验收，其中 HB20240601004 已逾期", Some(app_004_id.clone())),
        (admin_id, "批量操作失败", "批量受理时拦截 1 笔逾期单据，请查看详情", None),
    ];

    for (user_id, title, content, related_id) in notifications {
        let log_id = Uuid::new_v4().to_string();
        conn.execute(
            "INSERT INTO notifications (id, user_id, title, content, related_application_id)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![log_id, user_id, title, content, related_id],
        )?;
    }

    Ok(())
}
