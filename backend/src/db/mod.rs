use sqlx::{SqlitePool, sqlite::SqlitePoolOptions};
use anyhow::Result;
use std::path::Path;

pub type DbPool = SqlitePool;

pub async fn init_db(database_url: &str) -> Result<DbPool> {
    let db_path = database_url.trim_start_matches("sqlite:");
    
    if let Some(parent) = Path::new(db_path).parent() {
        if !parent.exists() {
            std::fs::create_dir_all(parent)?;
        }
    }

    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect(database_url)
        .await?;

    sqlx::query(include_str!("schema.sql"))
        .execute(&pool)
        .await?;

    sqlx::query("ALTER TABLE attachments ADD COLUMN uploader_role TEXT DEFAULT ''")
        .execute(&pool)
        .await.ok();

    sqlx::query("ALTER TABLE exception_reasons ADD COLUMN reporter_role TEXT DEFAULT ''")
        .execute(&pool)
        .await.ok();

    sqlx::query("ALTER TABLE audit_notes ADD COLUMN author_role TEXT DEFAULT ''")
        .execute(&pool)
        .await.ok();

    seed_data(&pool).await?;

    Ok(pool)
}

async fn seed_data(pool: &DbPool) -> Result<()> {
    let user_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users")
        .fetch_one(pool)
        .await
        .unwrap_or(0);

    if user_count > 0 {
        return Ok(());
    }

    let users = vec![
        ("advisor", "123456", "李顾问", "service_advisor"),
        ("technician", "123456", "王技师", "technician"),
        ("manager", "123456", "张经理", "aftersales_manager"),
    ];

    for (username, password, name, role) in &users {
        sqlx::query(
            "INSERT INTO users (username, password_hash, name, role) VALUES (?, ?, ?, ?)"
        )
        .bind(username)
        .bind(password)
        .bind(name)
        .bind(role)
        .execute(pool)
        .await?;
    }

    let demo_orders = vec![
        ("BY202606171001", "京A10001", "刘先生", "13800001001", "大众帕萨特", "15000", "小保养", "基础保养套餐A", "pending", "2026-06-17", 1),
        ("BY202606171002", "京A10002", "陈女士", "13800001002", "丰田凯美瑞", "30000", "大保养", "全面保养套餐B", "pending", "2026-06-16", 1),
        ("BY202606171003", "京A10003", "赵先生", "13800001003", "本田雅阁", "8000", "常规检查", "", "approved", "2026-06-15", 1),
        ("BY202606171004", "京A10004", "孙女士", "13800001004", "别克君威", "22000", "小保养", "基础保养套餐A", "approved", "2026-06-14", 1),
        ("BY202606171005", "京A10005", "周先生", "13800001005", "日产天籁", "45000", "大保养", "全面保养套餐B", "synced", "2026-06-13", 1),
        ("BY202606171006", "京A10006", "吴女士", "13800001006", "奥迪A4L", "18000", "小保养", "豪华保养套餐", "pending", "2026-06-18", 1),
    ];

    for (order_no, plate, owner, phone, model, mileage, stype, package, status, date, created_by) in &demo_orders {
        let sat_followed = if *status == "synced" { 1 } else { 0 };
        let pkg_verified = if *status != "pending" { 1 } else { 0 };
        sqlx::query(
            r#"INSERT INTO service_orders 
               (order_no, plate_number, owner_name, owner_phone, vehicle_model, mileage, 
                service_type, package_name, status, service_date, created_by, source,
                reminder_sent, package_verified, satisfaction_followed)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '手工录入', 1, ?, ?)"#
        )
        .bind(order_no)
        .bind(plate)
        .bind(owner)
        .bind(phone)
        .bind(model)
        .bind(mileage)
        .bind(stype)
        .bind(package)
        .bind(status)
        .bind(date)
        .bind(created_by)
        .bind(pkg_verified)
        .bind(sat_followed)
        .execute(pool)
        .await?;
    }

    let records = vec![
        (1, "create", None, Some("pending"), "李顾问", "service_advisor", "新建保养服务单-待核验"),
        (1, "permission_denied", None, None, "张经理", "aftersales_manager", "权限不足：角色(aftersales_manager)在状态(pending)下不允许执行操作(verify_pass)"),
        (2, "create", None, Some("pending"), "李顾问", "service_advisor", "新建保养服务单-待核验"),
        (2, "permission_denied", None, None, "李顾问", "service_advisor", "权限不足：角色(service_advisor)在状态(pending)下不允许执行操作(verify_pass)"),
        (3, "create", None, Some("pending"), "李顾问", "service_advisor", "新建保养服务单"),
        (3, "verify_pass", Some("pending"), Some("approved"), "王技师", "technician", "核验通过，保养项目齐全"),
        (3, "permission_denied", None, None, "王技师", "technician", "权限不足：角色(technician)在状态(approved)下不允许执行操作(approve_pass)"),
        (4, "create", None, Some("pending"), "李顾问", "service_advisor", "新建保养服务单"),
        (4, "verify_pass", Some("pending"), Some("approved"), "王技师", "technician", "核验通过"),
        (5, "create", None, Some("pending"), "李顾问", "service_advisor", "新建保养服务单"),
        (5, "verify_pass", Some("pending"), Some("approved"), "王技师", "technician", "核验通过"),
        (5, "approve_pass", Some("approved"), Some("synced"), "张经理", "aftersales_manager", "复核通过，满意回访完成"),
        (6, "create", None, Some("pending"), "李顾问", "service_advisor", "新建保养服务单-待核验"),
        (6, "permission_denied", None, None, "王技师", "technician", "权限不足：角色(technician)在状态(pending)下不允许执行操作(approve_pass)"),
    ];

    for (order_id, action, from_status, to_status, operator, operator_role, remark) in &records {
        sqlx::query(
            r#"INSERT INTO process_records 
               (order_id, action, from_status, to_status, operator, operator_role, remark)
               VALUES (?, ?, ?, ?, ?, ?, ?)"#
        )
        .bind(order_id)
        .bind(action)
        .bind(from_status)
        .bind(to_status)
        .bind(operator)
        .bind(operator_role)
        .bind(remark)
        .execute(pool)
        .await?;
    }

    let exceptions = vec![
        (2, "verify_reject", "机油滤芯型号与车型不符，需要确认后重新核验", "王技师", "technician"),
        (4, "approve_reject", "未上传满意回访录音，需补充后再复核", "张经理", "aftersales_manager"),
    ];

    for (order_id, type_, reason, reporter, reporter_role) in &exceptions {
        sqlx::query(
            r#"INSERT INTO exception_reasons 
               (order_id, reason, type, reporter, reporter_role)
               VALUES (?, ?, ?, ?, ?)"#
        )
        .bind(order_id)
        .bind(reason)
        .bind(type_)
        .bind(reporter)
        .bind(reporter_role)
        .execute(pool)
        .await?;
    }

    let attachments = vec![
        (3, "process", "engine_check.jpg", "data/attachments/3_process_1.jpg", "1024000", "王技师", "technician"),
        (3, "package", "package_voucher.pdf", "data/attachments/3_package_1.pdf", "512000", "王技师", "technician"),
        (4, "process", "oil_change.jpg", "data/attachments/4_process_1.jpg", "2048000", "王技师", "technician"),
        (5, "process", "inspection_report.jpg", "data/attachments/5_process_1.jpg", "1536000", "王技师", "technician"),
        (5, "package", "package_receipt.pdf", "data/attachments/5_package_1.pdf", "768000", "王技师", "technician"),
        (5, "satisfaction", "customer_survey.m4a", "data/attachments/5_sat_1.m4a", "5242880", "张经理", "aftersales_manager"),
    ];

    for (order_id, type_, name, file_path, file_size, uploader, uploader_role) in &attachments {
        sqlx::query(
            r#"INSERT INTO attachments 
               (order_id, type, name, file_path, file_size, uploader, uploader_role)
               VALUES (?, ?, ?, ?, ?, ?, ?)"#
        )
        .bind(order_id)
        .bind(type_)
        .bind(name)
        .bind(file_path)
        .bind(file_size.to_string())
        .bind(uploader)
        .bind(uploader_role)
        .execute(pool)
        .await?;
    }

    let audit_notes = vec![
        (1, "客户来电要求下午3点到店，请提前准备工位", "李顾问", "service_advisor"),
        (3, "客户反馈保养后发动机噪音变小，非常满意", "张经理", "aftersales_manager"),
        (5, "全程流程规范，附件齐全，已归档", "张经理", "aftersales_manager"),
    ];

    for (order_id, content, author, author_role) in &audit_notes {
        sqlx::query(
            r#"INSERT INTO audit_notes 
               (order_id, content, author, author_role)
               VALUES (?, ?, ?, ?)"#
        )
        .bind(order_id)
        .bind(content)
        .bind(author)
        .bind(author_role)
        .execute(pool)
        .await?;
    }

    Ok(())
}
