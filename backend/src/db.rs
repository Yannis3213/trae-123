use sqlx::SqlitePool;
use sqlx::sqlite::SqlitePoolOptions;

pub async fn init_db(database_url: &str) -> Result<SqlitePool, sqlx::Error> {
    let pool = SqlitePoolOptions::new()
        .max_connections(10)
        .connect(database_url)
        .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            role TEXT NOT NULL,
            name TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        "#,
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS import_batches (
            id TEXT PRIMARY KEY,
            batch_no TEXT UNIQUE NOT NULL,
            total_count INTEGER NOT NULL DEFAULT 0,
            success_count INTEGER NOT NULL DEFAULT 0,
            fail_count INTEGER NOT NULL DEFAULT 0,
            imported_by TEXT NOT NULL,
            imported_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            status TEXT NOT NULL DEFAULT 'completed',
            FOREIGN KEY (imported_by) REFERENCES users(id)
        );
        "#,
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS visa_applications (
            id TEXT PRIMARY KEY,
            visa_no TEXT UNIQUE NOT NULL,
            project_name TEXT NOT NULL,
            visa_type TEXT NOT NULL,
            description TEXT,
            amount REAL,
            status TEXT NOT NULL DEFAULT 'pending_verification',
            batch_id TEXT,
            created_by TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            site_verify_by TEXT,
            site_verify_at DATETIME,
            site_verify_result TEXT,
            site_verify_remark TEXT,
            cost_review_by TEXT,
            cost_review_at DATETIME,
            cost_review_result TEXT,
            cost_review_remark TEXT,
            current_handler TEXT,
            current_stage TEXT NOT NULL DEFAULT 'engineering_visa',
            fail_reason TEXT,
            evidence_count INTEGER DEFAULT 0,
            FOREIGN KEY (batch_id) REFERENCES import_batches(id),
            FOREIGN KEY (created_by) REFERENCES users(id)
        );
        "#,
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS visa_evidences (
            id TEXT PRIMARY KEY,
            visa_id TEXT NOT NULL,
            file_name TEXT NOT NULL,
            file_type TEXT,
            file_size INTEGER,
            uploaded_by TEXT NOT NULL,
            uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            description TEXT,
            FOREIGN KEY (visa_id) REFERENCES visa_applications(id)
        );
        "#,
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS visa_process_logs (
            id TEXT PRIMARY KEY,
            visa_id TEXT NOT NULL,
            action TEXT NOT NULL,
            actor TEXT NOT NULL,
            actor_role TEXT NOT NULL,
            from_status TEXT,
            to_status TEXT,
            remark TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (visa_id) REFERENCES visa_applications(id),
            FOREIGN KEY (actor) REFERENCES users(id)
        );
        "#,
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS import_failures (
            id TEXT PRIMARY KEY,
            batch_id TEXT NOT NULL,
            row_index INTEGER NOT NULL,
            raw_data TEXT,
            fail_reason TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (batch_id) REFERENCES import_batches(id)
        );
        "#,
    )
    .execute(&pool)
    .await?;

    Ok(pool)
}

pub async fn seed_initial_data(pool: &SqlitePool) -> Result<(), sqlx::Error> {
    let user_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users")
        .fetch_one(pool)
        .await?;

    if user_count > 0 {
        return Ok(());
    }

    let users = vec![
        ("u1", "ziliao", "123456", "data_officer", "张资料员"),
        ("u2", "shigong", "123456", "construction_manager", "李施工负责人"),
        ("u3", "xiangmu", "123456", "project_manager", "王项目经理"),
    ];

    for (id, username, password, role, name) in users {
        sqlx::query(
            "INSERT INTO users (id, username, password, role, name) VALUES (?, ?, ?, ?, ?)",
        )
        .bind(id)
        .bind(username)
        .bind(password)
        .bind(role)
        .bind(name)
        .execute(pool)
        .await?;
    }

    let visa_samples = vec![
        ("v001", "签证2024001", "XX小区三期工程", "工程量签证", "3#楼基础土方超挖工程量", 125000.00, "pending_verification", "u1", "engineering_visa"),
        ("v002", "签证2024002", "XX小区三期工程", "工期签证", "因甲方原因导致停工7天", 85000.00, "verification_failed", "u1", "engineering_visa"),
        ("v003", "签证2024003", "XX小区三期工程", "设计变更签证", "外立面设计变更增加工程量", 230000.00, "pending_verification", "u1", "engineering_visa"),
        ("v004", "签证2024004", "XX科技园项目", "工程量签证", "室外管网工程增加工程量", 67800.00, "pending_verification", "u1", "site_verification"),
        ("v005", "签证2024005", "XX科技园项目", "材料价差签证", "钢材价格上涨调整", 156000.00, "verification_completed", "u1", "cost_review"),
        ("v006", "签证2024006", "XX综合体项目", "工程量签证", "地下车库增加一层结构", 450000.00, "verification_completed", "u1", "cost_review"),
    ];

    for (id, visa_no, project_name, visa_type, description, amount, status, created_by, current_stage) in visa_samples {
        sqlx::query(
            r#"INSERT INTO visa_applications 
               (id, visa_no, project_name, visa_type, description, amount, status, created_by, current_stage, evidence_count)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 2)"#
        )
        .bind(id)
        .bind(visa_no)
        .bind(project_name)
        .bind(visa_type)
        .bind(description)
        .bind(amount)
        .bind(status)
        .bind(created_by)
        .bind(current_stage)
        .execute(pool)
        .await?;
    }

    Ok(())
}
