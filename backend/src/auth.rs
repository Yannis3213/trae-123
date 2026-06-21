use axum::{
    extract::{FromRequestParts, Request, State},
    http::request::Parts,
    middleware::Next,
    response::Response,
    Json,
};
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};

use crate::db::DbPool;
use crate::error::AppError;
use crate::models::{Claims, LoginRequest, LoginResponse, User};

const JWT_SECRET: &str = "charging-inspection-secret-key-2024";

pub fn create_token(user_id: i64, role: &str) -> Result<String, AppError> {
    let exp = chrono::Utc::now()
        .checked_add_signed(chrono::Duration::hours(24))
        .unwrap()
        .timestamp() as usize;
    let claims = Claims {
        user_id,
        role: role.to_string(),
        exp,
    };
    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(JWT_SECRET.as_bytes()),
    )
    .map_err(|e| AppError::Internal(e.to_string()))
}

pub fn decode_token(token: &str) -> Result<Claims, AppError> {
    decode::<Claims>(
        token,
        &DecodingKey::from_secret(JWT_SECRET.as_bytes()),
        &Validation::default(),
    )
    .map(|data| data.claims)
    .map_err(|e| AppError::Unauthorized(e.to_string()))
}

#[derive(Debug, Clone)]
pub struct AuthUser {
    pub user_id: i64,
    pub role: String,
}

fn extract_auth_user(parts: &mut Parts) -> Result<AuthUser, AppError> {
    let auth_header = parts
        .headers
        .get("Authorization")
        .and_then(|v| v.to_str().ok())
        .ok_or(AppError::Unauthorized("Missing authorization header".to_string()))?;

    let token = auth_header
        .strip_prefix("Bearer ")
        .ok_or(AppError::Unauthorized("Invalid authorization format".to_string()))?;

    let claims = decode_token(token)?;
    Ok(AuthUser {
        user_id: claims.user_id,
        role: claims.role,
    })
}

#[axum::async_trait]
impl<S: Send + Sync> FromRequestParts<S> for AuthUser {
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, Self::Rejection> {
        extract_auth_user(parts)
    }
}

pub async fn auth_middleware(request: Request, next: Next) -> Result<Response, AppError> {
    let (mut parts, body) = request.into_parts();
    let _auth_user = extract_auth_user(&mut parts)?;
    let request = Request::from_parts(parts, body);
    Ok(next.run(request).await)
}

pub async fn login_handler(
    State(pool): State<DbPool>,
    Json(body): Json<LoginRequest>,
) -> Result<Json<LoginResponse>, AppError> {
    let conn = pool.get()?;

    let user = conn
        .query_row(
            "SELECT id, username, role, display_name, created_at FROM users WHERE username = ? AND password_hash = ?",
            rusqlite::params![body.username, body.password],
            |row| {
                Ok(User {
                    id: row.get(0)?,
                    username: row.get(1)?,
                    role: row.get(2)?,
                    display_name: row.get(3)?,
                    created_at: row.get(4)?,
                })
            },
        )
        .map_err(|_| AppError::Unauthorized("Invalid username or password".to_string()))?;

    let token = create_token(user.id, &user.role)?;

    Ok(Json(LoginResponse { token, user }))
}

pub async fn me_handler(
    State(pool): State<DbPool>,
    auth: AuthUser,
) -> Result<Json<serde_json::Value>, AppError> {
    let conn = pool.get()?;
    let user = conn
        .query_row(
            "SELECT id, username, role, display_name, created_at FROM users WHERE id = ?",
            rusqlite::params![auth.user_id],
            |row| {
                Ok(serde_json::json!({
                    "id": row.get::<_, i64>(0)?,
                    "username": row.get::<_, String>(1)?,
                    "role": row.get::<_, String>(2)?,
                    "display_name": row.get::<_, String>(3)?,
                    "created_at": row.get::<_, String>(4)?,
                }))
            },
        )
        .map_err(|_| AppError::NotFound("User not found".to_string()))?;

    Ok(Json(user))
}
