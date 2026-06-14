use crate::db::get_conn;
use crate::error::AppError;
use crate::models::{LoginRequest, LoginResponse, User};
use bcrypt::{hash, verify, DEFAULT_COST};
use chrono::{Duration, Utc};
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use rocket::request::{self, FromRequest, Request};
use rocket::Outcome;
use serde::{Deserialize, Serialize};
use std::env;

#[derive(Debug, Serialize, Deserialize)]
pub struct Claims {
    pub sub: i64,
    pub username: String,
    pub role: String,
    pub exp: usize,
}

pub fn hash_password(password: &str) -> Result<String, AppError> {
    hash(password, DEFAULT_COST).map_err(|e| AppError::Internal(format!("Password hash failed: {}", e)))
}

pub fn verify_password(password: &str, hash: &str) -> Result<bool, AppError> {
    verify(password, hash).map_err(|e| AppError::Internal(format!("Password verify failed: {}", e)))
}

pub fn generate_token(user: &User) -> Result<String, AppError> {
    let secret = env::var("JWT_SECRET").unwrap_or_else(|_| "seed-record-secret-key-2024".to_string());
    let expiration = Utc::now()
        .checked_add_signed(Duration::hours(24))
        .expect("valid timestamp")
        .timestamp() as usize;

    let claims = Claims {
        sub: user.id,
        username: user.username.clone(),
        role: user.role.clone(),
        exp: expiration,
    };

    encode(&Header::default(), &claims, &EncodingKey::from_secret(secret.as_bytes()))
        .map_err(|e| AppError::Internal(format!("Token generation failed: {}", e)))
}

pub fn decode_token(token: &str) -> Result<Claims, AppError> {
    let secret = env::var("JWT_SECRET").unwrap_or_else(|_| "seed-record-secret-key-2024".to_string());
    decode::<Claims>(
        token,
        &DecodingKey::from_secret(secret.as_bytes()),
        &Validation::default(),
    )
    .map(|data| data.claims)
    .map_err(|e| AppError::Auth(format!("Invalid token: {}", e)))
}

pub fn login(req: LoginRequest) -> Result<LoginResponse, AppError> {
    let conn = get_conn();
    let conn = conn.lock().unwrap();

    let mut stmt = conn.prepare(
        "SELECT id, username, password_hash, name, role, created_at FROM users WHERE username = ?1",
    )?;

    let user = stmt.query_row([&req.username], |row| {
        Ok(User {
            id: row.get(0)?,
            username: row.get(1)?,
            password_hash: row.get(2)?,
            name: row.get(3)?,
            role: row.get(4)?,
            created_at: row.get(5)?,
        })
    });

    match user {
        Ok(user) => {
            if verify_password(&req.password, &user.password_hash)? {
                let token = generate_token(&user)?;
                Ok(LoginResponse {
                    token,
                    user: User {
                        password_hash: String::new(),
                        ..user
                    },
                })
            } else {
                Err(AppError::Auth("Invalid password".to_string()))
            }
        }
        Err(rusqlite::Error::QueryReturnedNoRows) => {
            Err(AppError::Auth("User not found".to_string()))
        }
        Err(e) => Err(AppError::Database(e)),
    }
}

pub fn get_user_by_id(id: i64) -> Result<User, AppError> {
    let conn = get_conn();
    let conn = conn.lock().unwrap();

    let mut stmt = conn.prepare(
        "SELECT id, username, password_hash, name, role, created_at FROM users WHERE id = ?1",
    )?;

    stmt.query_row([id], |row| {
        Ok(User {
            id: row.get(0)?,
            username: row.get(1)?,
            password_hash: row.get(2)?,
            name: row.get(3)?,
            role: row.get(4)?,
            created_at: row.get(5)?,
        })
    })
    .map_err(|e| match e {
        rusqlite::Error::QueryReturnedNoRows => AppError::NotFound("User not found".to_string()),
        _ => AppError::Database(e),
    })
}

pub struct AuthenticatedUser {
    pub user: User,
    pub token: String,
}

#[rocket::async_trait]
impl<'r> FromRequest<'r> for AuthenticatedUser {
    type Error = AppError;

    async fn from_request(req: &'r Request<'_>) -> request::Outcome<Self, Self::Error> {
        let auth_header = req.headers().get_one("Authorization");

        let token = match auth_header {
            Some(header) if header.starts_with("Bearer ") => &header[7..],
            _ => return Outcome::Error((Status::Unauthorized, AppError::Auth("Missing or invalid authorization header".to_string()))),
        };

        let claims = match decode_token(token) {
            Ok(c) => c,
            Err(e) => return Outcome::Error((Status::Unauthorized, e)),
        };

        match get_user_by_id(claims.sub) {
            Ok(user) => Outcome::Success(AuthenticatedUser {
                user: User {
                    password_hash: String::new(),
                    ..user
                },
                token: token.to_string(),
            }),
            Err(e) => Outcome::Error((Status::Unauthorized, e)),
        }
    }
}

use rocket::http::Status;
