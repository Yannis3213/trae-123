use anyhow::Result;
use sqlx::SqlitePool;

pub mod models;
pub mod migrations;

pub use models::*;

pub async fn init_db(database_url: &str) -> Result<SqlitePool> {
    let pool = SqlitePool::connect(database_url).await?;
    migrations::run_migrations(&pool).await?;
    Ok(pool)
}
