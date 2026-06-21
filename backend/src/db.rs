use sqlx::{sqlite::SqlitePoolOptions, SqlitePool};
use std::env;
use anyhow::Result;

pub type DbPool = SqlitePool;

pub async fn init_db() -> Result<DbPool> {
    let database_url = env::var("DATABASE_URL").unwrap_or_else(|_| "sqlite:immunization.db".to_string());
    
    let pool = SqlitePoolOptions::new()
        .max_connections(10)
        .connect(&database_url)
        .await?;

    let init_sql = include_str!("../init.sql");
    let statements: Vec<&str> = init_sql.split(';').filter(|s| !s.trim().is_empty()).collect();
    
    for stmt in statements {
        sqlx::query(stmt).execute(&pool).await.ok();
    }

    Ok(pool)
}

pub async fn get_pool() -> Result<DbPool> {
    init_db().await
}
