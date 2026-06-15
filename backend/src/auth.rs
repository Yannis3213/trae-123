use async_trait::async_trait;
use axum::{
    extract::FromRequestParts,
    http::request::Parts,
};
use jsonwebtoken::{decode, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use std::time::{SystemTime, UNIX_EPOCH};
use uuid::Uuid;

use crate::errors::{AppError, AppResult};
use crate::models::*;

pub const JWT_SECRET: &str = "visit-record-system-secret-key-change-in-production";
pub const TOKEN_EXPIRY_SECS: u64 = 86400;

#[derive(Debug, Clone)]
pub struct AuthUser {
    pub id: Uuid,
    pub username: String,
    pub display_name: String,
    pub role: Role,
}

#[async_trait]
impl<S> FromRequestParts<S> for AuthUser
where
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, _state: &S) -> AppResult<Self> {
        let auth_header = parts
            .headers
            .get("authorization")
            .and_then(|v| v.to_str().ok())
            .ok_or(AppError::Unauthorized)?;

        let token = auth_header
            .strip_prefix("Bearer ")
            .ok_or(AppError::Unauthorized)?;

        let claims = decode_token(token)?;

        Ok(AuthUser {
            id: Uuid::parse_str(&claims.user_id).map_err(|_| AppError::Unauthorized)?,
            username: claims.username,
            display_name: claims.display_name,
            role: Role::from_str(&claims.role).ok_or(AppError::Unauthorized)?,
        })
    }
}

pub fn encode_token(user: &User) -> AppResult<String> {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_secs() as usize;

    let claims = Claims {
        sub: user.id.to_string(),
        user_id: user.id.to_string(),
        username: user.username.clone(),
        role: user.role.as_str().to_string(),
        display_name: user.display_name.clone(),
        exp: now + TOKEN_EXPIRY_SECS as usize,
    };

    jsonwebtoken::encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(JWT_SECRET.as_bytes()),
    )
    .map_err(|e| AppError::Internal(format!("JWT encode error: {}", e)))
}

pub fn decode_token(token: &str) -> AppResult<Claims> {
    let validation = Validation::default();
    let token_data = decode::<Claims>(
        token,
        &DecodingKey::from_secret(JWT_SECRET.as_bytes()),
        &validation,
    )
    .map_err(|_| AppError::Unauthorized)?;
    Ok(token_data.claims)
}

pub fn require_role(user: &AuthUser, allowed_roles: &[Role]) -> AppResult<()> {
    if allowed_roles.contains(&user.role) {
        Ok(())
    } else {
        Err(AppError::Forbidden)
    }
}
