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
        sqlx::query(stmt).execute(pool).await?;
    }
    Ok(())
}
