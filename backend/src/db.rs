use crate::config::Config;
use crate::errors::AppError;
use sqlx::{SqlitePool, sqlite::SqlitePoolOptions};
use std::fs;
use std::path::Path;

pub async fn init_db(config: &Config) -> Result<SqlitePool, AppError> {
    let db_path = config.database_url.trim_start_matches("sqlite:");
    
    if !Path::new(db_path).exists() {
        fs::File::create(db_path)
            .map_err(|e| AppError::DatabaseError(format!("创建数据库文件失败: {}", e)))?;
    }

    let pool = SqlitePoolOptions::new()
        .max_connections(10)
        .connect(&config.database_url)
        .await
        .map_err(|e| AppError::DatabaseError(format!("连接数据库失败: {}", e)))?;

    let init_sql = fs::read_to_string("sql/init.sql")
        .map_err(|e| AppError::DatabaseError(format!("读取初始化脚本失败: {}", e)))?;

    sqlx::query(&init_sql)
        .execute(&pool)
        .await
        .map_err(|e| AppError::DatabaseError(format!("执行初始化脚本失败: {}", e)))?;

    Ok(pool)
}

pub fn calculate_overdue(deadline: chrono::NaiveDateTime) -> (String, i32) {
    let now = chrono::Utc::now().naive_utc();
    let diff = deadline - now;
    let days = diff.num_days();

    if days < 0 {
        ("overdue".to_string(), days.abs() as i32)
    } else if days <= 1 {
        ("urgent".to_string(), days as i32)
    } else {
        ("normal".to_string(), days as i32)
    }
}
