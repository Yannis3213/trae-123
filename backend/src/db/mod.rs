use sqlx::SqlitePool;
use std::sync::Arc;

pub type DbConn = Arc<SqlitePool>;

pub async fn init_pool(database_url: &str) -> Result<DbConn, String> {
    let pool = SqlitePool::connect(database_url)
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    Ok(Arc::new(pool))
}

pub async fn init_db(pool: &SqlitePool) -> Result<(), String> {
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL,
            name TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
        "#
    )
    .execute(pool)
    .await
    .map_err(|e| format!("Failed to create users table: {}", e))?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS receivables (
            id TEXT PRIMARY KEY,
            receivable_no TEXT UNIQUE NOT NULL,
            customer_name TEXT NOT NULL,
            customer_id TEXT,
            amount REAL NOT NULL,
            currency TEXT NOT NULL DEFAULT 'CNY',
            due_date TEXT NOT NULL,
            contract_no TEXT,
            invoice_no TEXT,
            status TEXT NOT NULL DEFAULT 'pending_correction',
            current_handler TEXT NOT NULL,
            version INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            remark TEXT,
            correction_reason TEXT,
            receivable_type TEXT NOT NULL DEFAULT '应收账款',
            business_unit TEXT NOT NULL DEFAULT '供应链金融部'
        )
        "#
    )
    .execute(pool)
    .await
    .map_err(|e| format!("Failed to create receivables table: {}", e))?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS audit_trails (
            id TEXT PRIMARY KEY,
            receivable_id TEXT NOT NULL,
            action TEXT NOT NULL,
            from_status TEXT,
            to_status TEXT,
            operator_id TEXT NOT NULL,
            operator_name TEXT NOT NULL,
            operator_role TEXT NOT NULL,
            remark TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            batch_id TEXT
        )
        "#
    )
    .execute(pool)
    .await
    .map_err(|e| format!("Failed to create audit_trails table: {}", e))?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS batch_imports (
            id TEXT PRIMARY KEY,
            batch_no TEXT UNIQUE NOT NULL,
            operator_id TEXT NOT NULL,
            operator_name TEXT NOT NULL,
            total_count INTEGER NOT NULL DEFAULT 0,
            success_count INTEGER NOT NULL DEFAULT 0,
            fail_count INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            file_name TEXT NOT NULL
        )
        "#
    )
    .execute(pool)
    .await
    .map_err(|e| format!("Failed to create batch_imports table: {}", e))?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS batch_items (
            id TEXT PRIMARY KEY,
            batch_id TEXT NOT NULL,
            row_index INTEGER NOT NULL,
            receivable_id TEXT,
            status TEXT NOT NULL,
            error_message TEXT,
            raw_data TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
        "#
    )
    .execute(pool)
    .await
    .map_err(|e| format!("Failed to create batch_items table: {}", e))?;

    Ok(())
}

pub async fn seed_data(pool: &SqlitePool) -> Result<(), String> {
    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users")
        .fetch_one(pool)
        .await
        .unwrap_or(0);

    if count > 0 {
        return Ok(());
    }

    use bcrypt::hash;

    let registrar_pw = hash("registrar123", 4).unwrap();
    let auditor_pw = hash("auditor123", 4).unwrap();
    let reviewer_pw = hash("reviewer123", 4).unwrap();

    let users = vec![
        (uuid::Uuid::new_v4().to_string(), "registrar", &registrar_pw, "registrar", "张明"),
        (uuid::Uuid::new_v4().to_string(), "auditor", &auditor_pw, "auditor", "李华"),
        (uuid::Uuid::new_v4().to_string(), "reviewer", &reviewer_pw, "reviewer", "王芳"),
    ];

    for (id, username, pw_hash, role, name) in &users {
        sqlx::query(
            "INSERT INTO users (id, username, password_hash, role, name) VALUES (?, ?, ?, ?, ?)"
        )
        .bind(id)
        .bind(username)
        .bind(pw_hash)
        .bind(role)
        .bind(name)
        .execute(pool)
        .await
        .map_err(|e| format!("Failed to insert user: {}", e))?;
    }

    let receivables = vec![
        (
            uuid::Uuid::new_v4().to_string(),
            "YS-2026-0001",
            "华信电子科技有限公司",
            "CUST-001",
            500000.00,
            "CNY",
            "2026-07-15",
            "HT-2026-001",
            "FP-2026-001",
            "pending_correction",
            "registrar",
            "应收账款",
            "供应链金融一部",
            "客户信息待补充完整",
            Some("缺少营业执照副本"),
        ),
        (
            uuid::Uuid::new_v4().to_string(),
            "YS-2026-0002",
            "盛达贸易发展有限公司",
            "CUST-002",
            1200000.00,
            "CNY",
            "2026-08-20",
            "HT-2026-002",
            "FP-2026-002",
            "under_review",
            "auditor",
            "应收账款",
            "供应链金融二部",
            "已提交审核",
            None,
        ),
        (
            uuid::Uuid::new_v4().to_string(),
            "YS-2026-0003",
            "恒通工业集团股份有限公司",
            "CUST-003",
            3500000.00,
            "CNY",
            "2026-09-30",
            "HT-2026-003",
            "FP-2026-003",
            "completed",
            "reviewer",
            "应收账款",
            "供应链金融一部",
            "已完成确权",
            None,
        ),
        (
            uuid::Uuid::new_v4().to_string(),
            "YS-2026-0004",
            "远东物流有限公司",
            "CUST-004",
            800000.00,
            "CNY",
            "2026-06-30",
            "HT-2026-004",
            "FP-2026-004",
            "pending_correction",
            "registrar",
            "应收票据",
            "供应链金融二部",
            "新导入待处理",
            Some("票据影像不清晰"),
        ),
        (
            uuid::Uuid::new_v4().to_string(),
            "YS-2026-0005",
            "中泰建设工程有限公司",
            "CUST-005",
            2100000.00,
            "CNY",
            "2026-10-15",
            "HT-2026-005",
            "FP-2026-005",
            "under_review",
            "auditor",
            "应收账款",
            "供应链金融一部",
            "风控审核中",
            None,
        ),
        (
            uuid::Uuid::new_v4().to_string(),
            "YS-2026-0006",
            "鑫源科技发展有限公司",
            "CUST-006",
            650000.00,
            "CNY",
            "2026-07-31",
            "HT-2026-006",
            "FP-2026-006",
            "completed",
            "reviewer",
            "应收票据",
            "供应链金融二部",
            "已归档",
            None,
        ),
        (
            uuid::Uuid::new_v4().to_string(),
            "YS-2026-0007",
            "博瑞医疗器械有限公司",
            "CUST-007",
            980000.00,
            "CNY",
            "2026-08-10",
            "HT-2026-007",
            "FP-2026-007",
            "pending_correction",
            "registrar",
            "应收账款",
            "供应链金融一部",
            "批量导入待补正",
            Some("缺少购销合同"),
        ),
        (
            uuid::Uuid::new_v4().to_string(),
            "YS-2026-0008",
            "华盛汽车零部件有限公司",
            "CUST-008",
            1560000.00,
            "CNY",
            "2026-09-05",
            "HT-2026-008",
            "FP-2026-008",
            "under_review",
            "auditor",
            "应收账款",
            "供应链金融二部",
            "复核中",
            None,
        ),
    ];

    for (
        id, receivable_no, customer_name, customer_id, amount, currency,
        due_date, contract_no, invoice_no, status, current_handler,
        receivable_type, business_unit, remark, correction_reason,
    ) in &receivables
    {
        sqlx::query(
            r#"INSERT INTO receivables 
               (id, receivable_no, customer_name, customer_id, amount, currency,
                due_date, contract_no, invoice_no, status, current_handler,
                receivable_type, business_unit, remark, correction_reason)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"#
        )
        .bind(id)
        .bind(receivable_no)
        .bind(customer_name)
        .bind(customer_id)
        .bind(amount)
        .bind(currency)
        .bind(due_date)
        .bind(contract_no)
        .bind(invoice_no)
        .bind(status)
        .bind(current_handler)
        .bind(receivable_type)
        .bind(business_unit)
        .bind(remark)
        .bind(correction_reason)
        .execute(pool)
        .await
        .map_err(|e| format!("Failed to insert receivable: {}", e))?;
    }

    Ok(())
}

use crate::models::User;

pub async fn get_user_by_username(pool: &SqlitePool, username: &str) -> Option<User> {
    sqlx::query_as::<_, User>("SELECT * FROM users WHERE username = ?")
        .bind(username)
        .fetch_optional(pool)
        .await
        .ok()?
}

pub async fn get_user_by_id(pool: &SqlitePool, id: &str) -> Option<User> {
    sqlx::query_as::<_, User>("SELECT * FROM users WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await
        .ok()?
}

pub fn pool_ref(conn: &DbConn) -> &SqlitePool {
    conn.as_ref()
}
