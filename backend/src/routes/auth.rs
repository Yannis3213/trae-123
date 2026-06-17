use axum::{
    extract::State,
    routing::{get, post},
    Json, Router,
};
use sqlx::SqlitePool;

use crate::{
    errors::AppResult,
    middleware::AuthUser,
    models::{LoginRequest, LoginResponse, UserInfo},
    services::auth,
};

pub fn router() -> Router<SqlitePool> {
    Router::new()
        .route("/api/auth/login", post(login))
        .route("/api/auth/me", get(me))
        .route("/api/health", get(health))
}

async fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({ "status": "ok" }))
}

async fn login(
    State(pool): State<SqlitePool>,
    Json(req): Json<LoginRequest>,
) -> AppResult<Json<LoginResponse>> {
    let user: Option<crate::models::User> = sqlx::query_as::<_, crate::models::User>(
        "SELECT * FROM users WHERE username = ?",
    )
    .bind(&req.username)
    .fetch_optional(&pool)
    .await?;

    let user = user.ok_or_else(|| crate::errors::AppError::Unauthorized("用户名或密码错误".to_string()))?;

    if !auth::verify_password(&req.password, &user.password_hash) {
        return Err(crate::errors::AppError::Unauthorized(
            "用户名或密码错误".to_string(),
        ));
    }

    let token = auth::generate_token(user.id, &user.username, &user.role, &user.real_name)?;
    let user_info = UserInfo::from(user);

    Ok(Json(LoginResponse {
        token,
        user: user_info,
    }))
}

async fn me(user: AuthUser) -> AppResult<Json<UserInfo>> {
    Ok(Json(UserInfo {
        id: user.id,
        username: user.username.clone(),
        real_name: user.real_name.clone(),
        role: user.role.clone(),
        department: None,
    }))
}
