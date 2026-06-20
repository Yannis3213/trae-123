use axum::{
    async_trait,
    extract::FromRequestParts,
    http::{request::Parts, HeaderMap},
};
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};

use crate::{error::AppError, models::Claims};

pub const JWT_SECRET: &str = "your-secret-key-change-in-production-ip-law-firm-2026";
pub const JWT_EXPIRY_SECONDS: usize = 86400 * 7;

pub fn hash_password(password: &str) -> Result<String, AppError> {
    bcrypt::hash(password, bcrypt::DEFAULT_COST).map_err(AppError::Bcrypt)
}

pub fn verify_password(password: &str, hash: &str) -> Result<bool, AppError> {
    bcrypt::verify(password, hash).map_err(AppError::Bcrypt)
}

pub fn encode_jwt(sub: String, username: String, role: String) -> Result<String, AppError> {
    let now = chrono::Utc::now();
    let iat = now.timestamp() as usize;
    let exp = iat + JWT_EXPIRY_SECONDS;
    let claims = Claims {
        sub,
        username,
        role,
        exp,
        iat,
    };
    let token = encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(JWT_SECRET.as_bytes()),
    )?;
    Ok(token)
}

pub fn decode_jwt(token: &str) -> Result<Claims, AppError> {
    let token_data = decode::<Claims>(
        token,
        &DecodingKey::from_secret(JWT_SECRET.as_bytes()),
        &Validation::default(),
    )?;
    Ok(token_data.claims)
}

fn extract_bearer_token(headers: &HeaderMap) -> Result<String, AppError> {
    let auth_header = headers
        .get("Authorization")
        .ok_or_else(|| AppError::Auth("缺少Authorization头".to_string()))?;
    let auth_str = auth_header
        .to_str()
        .map_err(|_| AppError::Auth("Authorization头格式错误".to_string()))?;
    let token = auth_str
        .strip_prefix("Bearer ")
        .ok_or_else(|| AppError::Auth("Authorization头必须以Bearer开头".to_string()))?;
    Ok(token.to_string())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthUser {
    pub id: String,
    pub username: String,
    pub role: String,
}

#[async_trait]
impl<S> FromRequestParts<S> for AuthUser
where
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, Self::Rejection> {
        let token = extract_bearer_token(&parts.headers)?;
        let claims = decode_jwt(&token)?;
        Ok(AuthUser {
            id: claims.sub,
            username: claims.username,
            role: claims.role,
        })
    }
}

pub fn require_role(user: &AuthUser, allowed_roles: &[&str]) -> Result<(), AppError> {
    if allowed_roles.iter().any(|r| *r == user.role) {
        Ok(())
    } else {
        Err(AppError::Forbidden)
    }
}
