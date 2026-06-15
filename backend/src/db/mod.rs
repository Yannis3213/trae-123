use sqlx::SqlitePool;
use anyhow::Result;

pub async fn init_pool(database_url: &str) -> Result<SqlitePool> {
    let pool = SqlitePool::connect(database_url).await?;
    Ok(pool)
}

pub async fn run_migrations(pool: &SqlitePool) -> Result<()> {
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT NOT NULL UNIQUE,
            display_name TEXT NOT NULL,
            role TEXT NOT NULL
        )
        "#,
    )
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS renewal_tasks (
            id TEXT PRIMARY KEY,
            task_no TEXT NOT NULL UNIQUE,
            customer_name TEXT NOT NULL,
            contract_no TEXT NOT NULL,
            renewal_amount REAL NOT NULL,
            expiry_date TEXT NOT NULL,
            status TEXT NOT NULL,
            current_handler TEXT,
            current_handler_role TEXT,
            assignee_csm TEXT,
            assignee_consultant TEXT,
            owner_dept TEXT NOT NULL,
            version INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            deadline TEXT NOT NULL
        )
        "#,
    )
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS renewal_risks (
            id TEXT PRIMARY KEY,
            task_id TEXT NOT NULL,
            risk_level TEXT NOT NULL,
            risk_description TEXT NOT NULL,
            mitigation_plan TEXT NOT NULL,
            assessment_date TEXT NOT NULL,
            assessor TEXT NOT NULL,
            evidence_attachment_id TEXT,
            FOREIGN KEY (task_id) REFERENCES renewal_tasks(id)
        )
        "#,
    )
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS follow_up_records (
            id TEXT PRIMARY KEY,
            task_id TEXT NOT NULL,
            follow_up_date TEXT NOT NULL,
            content TEXT NOT NULL,
            customer_feedback TEXT NOT NULL,
            next_step TEXT NOT NULL,
            handler TEXT NOT NULL,
            handler_role TEXT NOT NULL,
            evidence_attachment_id TEXT,
            FOREIGN KEY (task_id) REFERENCES renewal_tasks(id)
        )
        "#,
    )
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS business_confirmations (
            id TEXT PRIMARY KEY,
            task_id TEXT NOT NULL UNIQUE,
            confirmed INTEGER NOT NULL DEFAULT 0,
            confirmation_date TEXT,
            confirmer TEXT,
            renewal_terms TEXT NOT NULL,
            discount_rate REAL NOT NULL DEFAULT 0,
            signed_attachment_id TEXT,
            remarks TEXT NOT NULL DEFAULT '',
            FOREIGN KEY (task_id) REFERENCES renewal_tasks(id)
        )
        "#,
    )
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS attachments (
            id TEXT PRIMARY KEY,
            task_id TEXT NOT NULL,
            file_name TEXT NOT NULL,
            file_type TEXT NOT NULL,
            file_size INTEGER NOT NULL,
            uploaded_by TEXT NOT NULL,
            uploaded_at TEXT NOT NULL,
            category TEXT NOT NULL,
            FOREIGN KEY (task_id) REFERENCES renewal_tasks(id)
        )
        "#,
    )
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS processing_records (
            id TEXT PRIMARY KEY,
            task_id TEXT NOT NULL,
            action TEXT NOT NULL,
            from_status TEXT NOT NULL,
            to_status TEXT NOT NULL,
            handler TEXT NOT NULL,
            handler_role TEXT NOT NULL,
            opinion TEXT NOT NULL,
            processed_at TEXT NOT NULL,
            version_before INTEGER NOT NULL,
            version_after INTEGER NOT NULL,
            FOREIGN KEY (task_id) REFERENCES renewal_tasks(id)
        )
        "#,
    )
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS audit_notes (
            id TEXT PRIMARY KEY,
            task_id TEXT NOT NULL,
            content TEXT NOT NULL,
            author TEXT NOT NULL,
            author_role TEXT NOT NULL,
            created_at TEXT NOT NULL,
            record_type TEXT NOT NULL,
            FOREIGN KEY (task_id) REFERENCES renewal_tasks(id)
        )
        "#,
    )
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS anomaly_records (
            id TEXT PRIMARY KEY,
            task_id TEXT NOT NULL,
            category TEXT NOT NULL,
            description TEXT NOT NULL,
            detected_at TEXT NOT NULL,
            detected_by TEXT NOT NULL,
            resolved INTEGER NOT NULL DEFAULT 0,
            resolved_at TEXT,
            resolver TEXT,
            resolution_note TEXT,
            batch_process_id TEXT,
            FOREIGN KEY (task_id) REFERENCES renewal_tasks(id)
        )
        "#,
    )
    .execute(pool)
    .await?;

    Ok(())
}
