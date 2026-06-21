use crate::models::{User, UserRole, LoginRequest, LoginResponse, UserInfo};
use crate::db::DbPool;
use rocket::Request;
use rocket::http::Status;
use rocket::outcome::Outcome;
use rocket::request::{self, FromRequest};
use serde::{Deserialize, Serialize};
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use std::time::{SystemTime, UNIX_EPOCH};
use rusqlite::params;
use bcrypt::verify;

const JWT_SECRET: &str = "clinic-order-system-super-secret-key-2025";

#[derive(Debug, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub username: String,
    pub role: String,
    pub exp: u64,
}

pub struct AuthGuard {
    pub user_id: String,
    pub username: String,
    pub role: UserRole,
}

#[derive(Debug)]
pub enum AuthError {
    MissingToken,
    InvalidToken,
    Expired,
}

fn generate_token(user: &User) -> String {
    let expiration = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_secs()
        + 86400;

    let claims = Claims {
        sub: user.id.clone(),
        username: user.username.clone(),
        role: user.role.to_string(),
        exp: expiration,
    };

    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(JWT_SECRET.as_bytes()),
    )
    .unwrap()
}

pub fn parse_token(token: &str) -> Result<Claims, AuthError> {
    let token = token.trim_start_matches("Bearer ");
    decode::<Claims>(
        token,
        &DecodingKey::from_secret(JWT_SECRET.as_bytes()),
        &Validation::default(),
    )
    .map(|data| data.claims)
    .map_err(|e| match e.kind() {
        jsonwebtoken::errors::ErrorKind::ExpiredSignature => AuthError::Expired,
        _ => AuthError::InvalidToken,
    })
}

#[rocket::async_trait]
impl<'r> FromRequest<'r> for AuthGuard {
    type Error = AuthError;

    async fn from_request(req: &'r Request<'_>) -> request::Outcome<Self, Self::Error> {
        let auth_header = req.headers().get_one("Authorization");
        match auth_header {
            None => Outcome::Error((Status::Unauthorized, AuthError::MissingToken)),
            Some(header) => match parse_token(header) {
                Ok(claims) => {
                    let role = claims.role.parse::<UserRole>().unwrap_or(UserRole::Optometrist);
                    Outcome::Success(AuthGuard {
                        user_id: claims.sub,
                        username: claims.username,
                        role,
                    })
                }
                Err(e) => Outcome::Error((Status::Unauthorized, e)),
            },
        }
    }
}

pub fn login(pool: &DbPool, req: LoginRequest) -> Result<LoginResponse, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let user = get_user_by_username(&conn, &req.username)
        .map_err(|_| "用户不存在".to_string())?;

    if !verify(&req.password, &user.password_hash).unwrap_or(false) {
        return Err("密码错误".to_string());
    }

    let token = generate_token(&user);
    Ok(LoginResponse {
        token,
        user: UserInfo {
            id: user.id,
            username: user.username,
            real_name: user.real_name,
            role: user.role,
        },
    })
}

pub fn get_user_by_username(conn: &rusqlite::Connection, username: &str) -> Result<User, Box<dyn std::error::Error>> {
    let mut stmt = conn.prepare("SELECT id, username, password_hash, real_name, role, created_at FROM users WHERE username = ?1")?;
    let user = stmt.query_row(params![username], |row| {
        let role_str: String = row.get(4)?;
        let created_at_str: String = row.get(5)?;
        Ok(User {
            id: row.get(0)?,
            username: row.get(1)?,
            password_hash: row.get(2)?,
            real_name: row.get(3)?,
            role: role_str.parse().unwrap_or(UserRole::Optometrist),
            created_at: chrono::DateTime::parse_from_rfc3339(&created_at_str)
                .unwrap_or_default()
                .with_timezone(&chrono::Utc),
        })
    })?;
    Ok(user)
}

pub fn get_user_by_id(conn: &rusqlite::Connection, user_id: &str) -> Result<User, Box<dyn std::error::Error>> {
    let mut stmt = conn.prepare("SELECT id, username, password_hash, real_name, role, created_at FROM users WHERE id = ?1")?;
    let user = stmt.query_row(params![user_id], |row| {
        let role_str: String = row.get(4)?;
        let created_at_str: String = row.get(5)?;
        Ok(User {
            id: row.get(0)?,
            username: row.get(1)?,
            password_hash: row.get(2)?,
            real_name: row.get(3)?,
            role: role_str.parse().unwrap_or(UserRole::Optometrist),
            created_at: chrono::DateTime::parse_from_rfc3339(&created_at_str)
                .unwrap_or_default()
                .with_timezone(&chrono::Utc),
        })
    })?;
    Ok(user)
}

pub fn require_role(auth: &AuthGuard, allowed_roles: &[UserRole]) -> Result<(), String> {
    if allowed_roles.iter().any(|r| *r == auth.role) {
        Ok(())
    } else {
        Err("权限不足：当前角色无此操作权限".to_string())
    }
}
