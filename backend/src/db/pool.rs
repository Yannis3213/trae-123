use sqlx::SqlitePool;
use sqlx::sqlite::SqlitePoolOptions;
use anyhow::Result;
use std::env;

pub async fn create_pool() -> Result<SqlitePool> {
    let database_url = env::var("DATABASE_URL").unwrap_or_else(|_| "sqlite:data.db".to_string());
    let pool = SqlitePoolOptions::new()
        .max_connections(10)
        .connect(&database_url)
        .await?;
    Ok(pool)
}

pub async fn run_migrations(pool: &SqlitePool) -> Result<()> {
    let sql = include_str!("migrations.sql");
    for stmt in sql.split(';').filter(|s| !s.trim().is_empty()) {
        let trimmed = stmt.trim();
        let result = sqlx::query(trimmed).execute(pool).await;
        match result {
            Ok(_) => {}
            Err(e) => {
                let msg = e.to_string().to_lowercase();
                // 忽略「列已存在」「索引已存在」错误，用于兼容老数据库
                let safe_to_ignore = msg.contains("duplicate column name")
                    || msg.contains("already exists")
                    || msg.contains("duplicate column")
                    || msg.contains("columns named")
                    || msg.contains("index") && msg.contains("already exists");
                if !safe_to_ignore {
                    return Err(e.into());
                }
            }
        }
    }
    Ok(())
}
