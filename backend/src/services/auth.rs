use crate::models::*;
use crate::utils::{AppError, AppResult, Claims, hash_password, verify_password, generate_token};
use sqlx::SqlitePool;

pub struct AuthService;

impl AuthService {
    pub async fn login(pool: &SqlitePool, req: LoginRequest) -> AppResult<LoginResponse> {
        let user = sqlx::query_as::<_, User>(
            "SELECT * FROM users WHERE username = ?"
        )
        .bind(&req.username)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::AuthenticationError("用户名或密码错误".to_string()))?;

        if !verify_password(&req.password, &user.password_hash)? {
            return Err(AppError::AuthenticationError("用户名或密码错误".to_string()));
        }

        let role = user.role_enum();
        let token = generate_token(user.id, user.username.clone(), role.clone(), user.real_name.clone())?;

        Ok(LoginResponse {
            token,
            user: UserInfo::from(user),
        })
    }

    pub async fn get_user_by_id(pool: &SqlitePool, user_id: i64) -> AppResult<User> {
        sqlx::query_as::<_, User>(
            "SELECT * FROM users WHERE id = ?"
        )
        .bind(user_id)
        .fetch_one(pool)
        .await
        .map_err(|e| AppError::NotFoundError(format!("用户不存在: {}", e)))
    }

    pub async fn create_user(pool: &SqlitePool, username: &str, password: &str, role: &str, real_name: &str) -> AppResult<User> {
        let password_hash = hash_password(password)?;

        let id = sqlx::query(
            "INSERT INTO users (username, password_hash, role, real_name) VALUES (?, ?, ?, ?)"
        )
        .bind(username)
        .bind(&password_hash)
        .bind(role)
        .bind(real_name)
        .execute(pool)
        .await?
        .last_insert_rowid();

        Self::get_user_by_id(pool, id).await
    }
}
