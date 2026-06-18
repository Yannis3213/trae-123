use crate::models::{Claims, User, UserRole};
use anyhow::Result;
use axum::extract::FromRequestParts;
use axum::http::request::Parts;
use axum::async_trait;
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use once_cell::sync::Lazy;
use std::env;
use std::time::{SystemTime, UNIX_EPOCH};

static JWT_SECRET: Lazy<String> =
    Lazy::new(|| env::var("JWT_SECRET").unwrap_or_else(|_| "dev-secret-key-2024".to_string()));

pub fn hash_password(password: &str) -> Result<String> {
    Ok(bcrypt::hash(password, bcrypt::DEFAULT_COST)?)
}

pub fn verify_password(password: &str, hash: &str) -> bool {
    bcrypt::verify(password, hash).unwrap_or(false)
}

pub fn generate_token(user: &User) -> Result<String> {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)?
        .as_secs() as usize;
    let claims = Claims {
        sub: user.id.clone(),
        username: user.username.clone(),
        role: user.role.clone(),
        exp: now + 60 * 60 * 24 * 7,
    };
    let token = encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(JWT_SECRET.as_bytes()),
    )?;
    Ok(token)
}

pub fn decode_token(token: &str) -> Result<Claims> {
    let data = decode::<Claims>(
        token,
        &DecodingKey::from_secret(JWT_SECRET.as_bytes()),
        &Validation::default(),
    )?;
    Ok(data.claims)
}

pub struct AuthUser {
    pub user_id: String,
    pub username: String,
    pub role: UserRole,
}

#[async_trait]
impl<S> FromRequestParts<S> for AuthUser
where
    S: Send + Sync,
{
    type Rejection = (axum::http::StatusCode, String);

    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, Self::Rejection> {
        let auth_header = parts
            .headers
            .get("Authorization")
            .and_then(|v| v.to_str().ok())
            .ok_or((
                axum::http::StatusCode::UNAUTHORIZED,
                "缺少 Authorization 头".to_string(),
            ))?;

        let token = auth_header
            .strip_prefix("Bearer ")
            .unwrap_or(auth_header);

        let claims = decode_token(token).map_err(|_| {
            (
                axum::http::StatusCode::UNAUTHORIZED,
                "Token 无效或已过期".to_string(),
            )
        })?;

        let role = UserRole::from_str(&claims.role).unwrap_or(UserRole::Clerk);

        Ok(AuthUser {
            user_id: claims.sub,
            username: claims.username,
            role,
        })
    }
}
