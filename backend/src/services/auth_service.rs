use crate::db::DbPool;
use crate::models::*;
use anyhow::{Result, anyhow};
use sqlx::Row;

pub async fn login(pool: &DbPool, username: &str, password: &str, role: &str) -> Result<LoginResponse> {
    let user: Option<User> = sqlx::query_as::<_, User>(
        "SELECT * FROM users WHERE username = ? AND role = ?"
    )
    .bind(username)
    .bind(role)
    .fetch_optional(pool)
    .await?;

    let user = user.ok_or_else(|| anyhow!("用户不存在或角色不匹配"))?;

    if user.password_hash != password {
        return Err(anyhow!("密码错误"));
    }

    let token = format!("token_{}_{}", user.id, chrono::Local::now().timestamp());

    Ok(LoginResponse {
        token,
        user: UserInfo::from(user),
    })
}

pub async fn get_user_by_id(pool: &DbPool, user_id: i64) -> Result<Option<User>> {
    let user = sqlx::query_as::<_, User>(
        "SELECT * FROM users WHERE id = ?"
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await?;
    Ok(user)
}

pub async fn get_user_by_username(pool: &DbPool, username: &str) -> Result<Option<User>> {
    let user = sqlx::query_as::<_, User>(
        "SELECT * FROM users WHERE username = ?"
    )
    .bind(username)
    .fetch_optional(pool)
    .await?;
    Ok(user)
}
