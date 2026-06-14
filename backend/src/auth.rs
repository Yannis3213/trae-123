use crate::config::Config;
use crate::error::{AppError, AppResult};
use crate::models::{User, UserInfo};
use crate::db::DbPool;
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub username: String,
    pub name: String,
    pub role: String,
    pub exp: u64,
}

pub async fn authenticate_user(
    pool: &DbPool,
    username: &str,
    password: &str,
) -> AppResult<(String, UserInfo)> {
    let user: User = sqlx::query_as::<_, User>("SELECT * FROM users WHERE username = ?")
        .bind(username)
        .fetch_one(pool)
        .await
        .map_err(|_| AppError::Auth("用户名或密码错误".to_string()))?;

    let valid = bcrypt::verify(password, &user.password_hash)
        .unwrap_or(false);

    if !valid {
        return Err(AppError::Auth("用户名或密码错误".to_string()));
    }

    let user_info = UserInfo::from(user.clone());
    let token = generate_token(&user)?;

    Ok((token, user_info))
}

fn generate_token(user: &User) -> AppResult<String> {
    let config = Config::from_env();
    let expiration = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_secs()
        + 86400;

    let claims = Claims {
        sub: user.id.clone(),
        username: user.username.clone(),
        name: user.name.clone(),
        role: user.role.clone(),
        exp: expiration,
    };

    let token = encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(config.jwt_secret.as_ref()),
    )
    .map_err(|e| AppError::Internal(format!("生成token失败: {}", e)))?;

    Ok(token)
}

pub fn validate_token(token: &str) -> AppResult<Claims> {
    let config = Config::from_env();

    let token_data = decode::<Claims>(
        token,
        &DecodingKey::from_secret(config.jwt_secret.as_ref()),
        &Validation::default(),
    )
    .map_err(|e| AppError::Auth(format!("无效的token: {}", e)))?;

    Ok(token_data.claims)
}

pub async fn get_user_by_id(pool: &DbPool, user_id: &str) -> AppResult<User> {
    let user = sqlx::query_as::<_, User>("SELECT * FROM users WHERE id = ?")
        .bind(user_id)
        .fetch_one(pool)
        .await
        .map_err(|_| AppError::NotFound("用户不存在".to_string()))?;

    Ok(user)
}

pub fn require_role(claims: &Claims, allowed_roles: &[&str]) -> AppResult<()> {
    if !allowed_roles.contains(&claims.role.as_str()) {
        return Err(AppError::Forbidden("权限不足".to_string()));
    }
    Ok(())
}
