use anyhow::Result;
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use uuid::Uuid;
use argon2::{Argon2, PasswordHasher, PasswordVerifier, password_hash::{PasswordHash, SaltString}};
use rand_core::OsRng;
use chrono::{Duration, Utc};

use crate::db::models::{Claims, User};

const JWT_SECRET: &str = "tcm-therapy-service-jwt-secret-key-2024";
const TOKEN_EXPIRY_HOURS: i64 = 24;

pub fn hash_password(password: &str) -> Result<String> {
    let salt = SaltString::generate(&mut OsRng);
    let argon2 = Argon2::default();
    let password_hash = argon2
        .hash_password(password.as_bytes(), &salt)
        .map_err(|e| anyhow::anyhow!("Failed to hash password: {}", e))?
        .to_string();
    Ok(password_hash)
}

pub fn verify_password(password: &str, password_hash: &str) -> bool {
    match PasswordHash::new(password_hash) {
        Ok(parsed_hash) => {
            Argon2::default()
                .verify_password(password.as_bytes(), &parsed_hash)
                .is_ok()
        }
        Err(_) => false,
    }
}

pub fn generate_token(user: &User) -> Result<String> {
    let exp = (Utc::now() + Duration::hours(TOKEN_EXPIRY_HOURS)).timestamp() as usize;
    let claims = Claims {
        sub: user.id.clone(),
        username: user.username.clone(),
        role: user.role.clone(),
        exp,
    };

    let token = encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(JWT_SECRET.as_bytes()),
    )
    .map_err(|e| anyhow::anyhow!("Failed to generate token: {}", e))?;

    Ok(token)
}

pub fn validate_token(token: &str) -> Result<Claims> {
    let token_data = decode::<Claims>(
        token,
        &DecodingKey::from_secret(JWT_SECRET.as_bytes()),
        &Validation::default(),
    )
    .map_err(|e| anyhow::anyhow!("Invalid token: {}", e))?;

    Ok(token_data.claims)
}

pub fn new_uuid() -> String {
    Uuid::new_v4().to_string()
}

pub fn generate_order_no() -> String {
    let now = Utc::now();
    let timestamp = now.format("%Y%m%d%H%M%S");
    let random = Uuid::new_v4().to_string().chars().take(6).collect::<String>();
    format!("TSO-{}-{}", timestamp, random)
}

pub fn generate_batch_no() -> String {
    let now = Utc::now();
    let timestamp = now.format("%Y%m%d%H%M%S");
    let random = Uuid::new_v4().to_string().chars().take(4).collect::<String>();
    format!("IMP-{}-{}", timestamp, random)
}
