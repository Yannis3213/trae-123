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
        ("BY202406010001", "京A12345", "张三", "13800138001", "大众帕萨特", "15000", "小保养", "基础保养套餐A", "pending", "2024-06-15", "service_advisor"),
        ("BY202406010002", "沪B67890", "李四", "13800138002", "丰田凯美瑞", "30000", "大保养", "全面保养套餐B", "approved", "2024-06-10", "service_advisor"),
        ("BY202406010003", "粤C11111", "王五", "13800138003", "本田雅阁", "8000", "常规检查", "", "synced", "2024-06-05", "service_advisor"),
        ("BY202406020004", "浙D22222", "赵六", "13800138004", "别克君威", "22000", "小保养", "基础保养套餐A", "pending", "2024-06-18", "service_advisor"),
        ("BY202406020005", "苏E33333", "钱七", "13800138005", "日产天籁", "45000", "大保养", "全面保养套餐B", "approved", "2024-06-12", "service_advisor"),
        ("BY202406030006", "川F44444", "孙八", "13800138006", "奥迪A4L", "18000", "小保养", "豪华保养套餐", "pending", "2024-06-20", "service_advisor"),
        ("BY202406030007", "鲁G55555", "周九", "13800138007", "宝马3系", "25000", "套餐保养", "豪华保养套餐", "synced", "2024-06-01", "service_advisor"),
        ("BY202406040008", "冀H66666", "吴十", "13800138008", "奔驰C级", "12000", "常规检查", "", "approved", "2024-06-14", "service_advisor"),
    ];

    for (order_no, plate, owner, phone, model, mileage, stype, package, status, date, _role) in &demo_orders {
        sqlx::query(
            r#"INSERT INTO service_orders 
               (order_no, plate_number, owner_name, owner_phone, vehicle_model, mileage, 
                service_type, package_name, status, service_date, created_by, source,
                reminder_sent, package_verified, satisfaction_followed)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, '手工录入', 1, 1, ?)"#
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
        .bind(if *status == "synced" { 1 } else { 0 })
        .execute(pool)
        .await?;
    }

    let records = vec![
        (1, "create", None, Some("pending"), "李顾问", "service_advisor", "新建保养服务单"),
        (1, "submit", None, Some("pending"), "李顾问", "service_advisor", "提交审核"),
        (2, "create", None, Some("pending"), "李顾问", "service_advisor", "新建保养服务单"),
        (2, "verify_pass", Some("pending"), Some("approved"), "王技师", "technician", "核验通过，保养项目齐全"),
        (3, "create", None, Some("pending"), "李顾问", "service_advisor", "新建保养服务单"),
        (3, "verify_pass", Some("pending"), Some("approved"), "王技师", "technician", "核验通过"),
        (3, "approve_pass", Some("approved"), Some("synced"), "张经理", "aftersales_manager", "复核通过，满意回访完成"),
        (4, "create", None, Some("pending"), "李顾问", "service_advisor", "新建保养服务单"),
        (5, "create", None, Some("pending"), "李顾问", "service_advisor", "新建保养服务单"),
        (5, "verify_pass", Some("pending"), Some("approved"), "王技师", "technician", "核验通过"),
        (6, "create", None, Some("pending"), "李顾问", "service_advisor", "新建保养服务单"),
        (7, "create", None, Some("pending"), "李顾问", "service_advisor", "新建保养服务单"),
        (7, "verify_pass", Some("pending"), Some("approved"), "王技师", "technician", "核验通过"),
        (7, "approve_pass", Some("approved"), Some("synced"), "张经理", "aftersales_manager", "复核通过"),
        (8, "create", None, Some("pending"), "李顾问", "service_advisor", "新建保养服务单"),
        (8, "verify_pass", Some("pending"), Some("approved"), "王技师", "technician", "核验通过"),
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
        (1, "verify_reject", "机油型号不对，需要重新确认", "王技师"),
    ];

    for (order_id, type_, reason, reporter) in &exceptions {
        sqlx::query(
            r#"INSERT INTO exception_reasons 
               (order_id, reason, type, reporter)
               VALUES (?, ?, ?, ?)"#
        )
        .bind(order_id)
        .bind(reason)
        .bind(type_)
        .bind(reporter)
        .execute(pool)
        .await?;
    }

    let batches = vec![
        ("PC20240601001", "batch_import", 10, 8, 1, 1, "李顾问"),
        ("PC20240602002", "excel", 5, 5, 0, 0, "李顾问"),
        ("PC20240603003", "third_party", 20, 18, 2, 0, "李顾问"),
    ];

    for (batch_no, source, total, success, diff, duplicate, operator) in &batches {
        sqlx::query(
            r#"INSERT INTO import_batches 
               (batch_no, source, total_count, success_count, diff_count, duplicate_count, operator)
               VALUES (?, ?, ?, ?, ?, ?, ?)"#
        )
        .bind(batch_no)
        .bind(source)
        .bind(total)
        .bind(success)
        .bind(diff)
        .bind(duplicate)
        .bind(operator)
        .execute(pool)
        .await?;
    }

    Ok(())
}
