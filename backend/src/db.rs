use sqlx::{sqlite::SqlitePoolOptions, SqlitePool};

use crate::errors::AppResult;

pub async fn init_pool(database_url: &str) -> AppResult<SqlitePool> {
    let pool = SqlitePoolOptions::new()
        .max_connections(10)
        .connect(database_url)
        .await?;
    Ok(pool)
}

pub async fn run_migrations(pool: &SqlitePool) -> AppResult<()> {
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            real_name TEXT NOT NULL,
            role TEXT NOT NULL,
            department TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS resign_forms (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            form_no TEXT UNIQUE NOT NULL,
            employee_name TEXT NOT NULL,
            employee_id TEXT NOT NULL,
            department TEXT,
            position TEXT,
            resign_date DATE,
            last_working_date DATE,
            reason TEXT,
            status TEXT NOT NULL DEFAULT 'pending_review',
            current_handler TEXT,
            current_handler_id INTEGER,
            business_line TEXT NOT NULL DEFAULT 'registration',
            has_exception INTEGER DEFAULT 0,
            has_overdue INTEGER DEFAULT 0,
            diff_fields TEXT,
            batch_id INTEGER,
            created_by INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS attachments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            form_id INTEGER NOT NULL,
            file_name TEXT NOT NULL,
            file_type TEXT,
            file_size INTEGER,
            source TEXT,
            uploaded_by INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS process_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            form_id INTEGER NOT NULL,
            action TEXT NOT NULL,
            operator_id INTEGER,
            operator_name TEXT,
            operator_role TEXT,
            from_status TEXT,
            to_status TEXT,
            remark TEXT,
            evidence TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS audit_notes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            target_type TEXT NOT NULL,
            target_id INTEGER NOT NULL,
            note TEXT NOT NULL,
            created_by INTEGER,
            created_by_name TEXT,
            created_by_role TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS exception_reasons (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            form_id INTEGER NOT NULL,
            exception_type TEXT NOT NULL,
            reason TEXT NOT NULL,
            resolved INTEGER DEFAULT 0,
            resolved_at DATETIME,
            resolved_by INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS batch_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            batch_no TEXT UNIQUE NOT NULL,
            total_count INTEGER DEFAULT 0,
            success_count INTEGER DEFAULT 0,
            fail_count INTEGER DEFAULT 0,
            conflict_count INTEGER DEFAULT 0,
            overwrite_count INTEGER DEFAULT 0,
            new_count INTEGER DEFAULT 0,
            created_by INTEGER,
            created_by_name TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS batch_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            batch_id INTEGER NOT NULL,
            row_index INTEGER,
            form_no TEXT,
            status TEXT,
            result TEXT,
            error_type TEXT,
            error_message TEXT,
            retry_count INTEGER DEFAULT 0,
            last_retry_at DATETIME,
            raw_data TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS handoff_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            form_id INTEGER NOT NULL,
            item_name TEXT NOT NULL,
            status TEXT DEFAULT 'pending',
            handler TEXT,
            completed_at DATETIME,
            remark TEXT
        );

        CREATE TABLE IF NOT EXISTS asset_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            form_id INTEGER NOT NULL,
            asset_name TEXT NOT NULL,
            asset_code TEXT,
            quantity INTEGER DEFAULT 1,
            status TEXT DEFAULT 'pending',
            returned_at DATETIME,
            remark TEXT
        );
        "#,
    )
    .execute(pool)
    .await?;
    Ok(())
}
