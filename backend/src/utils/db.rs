use sqlx::{SqlitePool, sqlite::SqlitePoolOptions};
use std::env;

pub type DbPool = SqlitePool;

pub async fn init_pool() -> Result<DbPool, sqlx::Error> {
    let database_url = env::var("DATABASE_URL")
        .unwrap_or_else(|_| "sqlite://../data/replenishment.db?mode=rwc".to_string());

    let pool = SqlitePoolOptions::new()
        .max_connections(10)
        .connect(&database_url)
        .await?;

    Ok(pool)
}
