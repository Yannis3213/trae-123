use crate::models::*;
use actix_web::{web, HttpResponse, Responder};
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use chrono::{Utc, Duration};
use rusqlite::{Connection, params};
use std::sync::Mutex;
use bcrypt::verify;

pub struct AppState {
    pub db: Mutex<Connection>,
    pub jwt_secret: String,
}

pub fn generate_token(user: &User, secret: &str) -> String {
    let expiration = Utc::now()
        .checked_add_signed(Duration::hours(24))
        .expect("valid timestamp")
        .timestamp() as usize;

    let claims = JwtClaims {
        sub: user.username.clone(),
        user_id: user.id.to_string(),
        username: user.username.clone(),
        role: user.role.to_string(),
        exp: expiration,
    };

    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(secret.as_ref()),
    )
    .unwrap()
}

pub fn verify_token(token: &str, secret: &str) -> Option<JwtClaims> {
    let validation = Validation::default();
    match decode::<JwtClaims>(
        token,
        &DecodingKey::from_secret(secret.as_ref()),
        &validation,
    ) {
        Ok(c) => Some(c.claims),
        Err(_) => None,
    }
}

pub fn get_current_user(auth_header: &str, state: &web::Data<AppState>) -> Option<User> {
    let token = auth_header.strip_prefix("Bearer ")?;
    let claims = verify_token(token, &state.jwt_secret)?;

    let conn = state.db.lock().ok()?;
    let user_id = claims.user_id.clone();

    conn.query_row(
        "SELECT id, username, name, role, store_id, area_id, created_at FROM users WHERE id = ?1",
        params![user_id],
        |row| {
            Ok(User {
                id: uuid::Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                username: row.get(1)?,
                name: row.get(2)?,
                role: UserRole::from_str(&row.get::<_, String>(3)?).unwrap_or(UserRole::StoreClerk),
                store_id: row.get(4)?,
                area_id: row.get(5)?,
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(6)?)
                    .map(|dt| dt.with_timezone(&Utc))
                    .unwrap_or(Utc::now()),
            })
        },
    )
    .ok()
}

pub async fn login(
    state: web::Data<AppState>,
    req: web::Json<LoginRequest>,
) -> impl Responder {
    let conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let result = conn.query_row(
        "SELECT id, username, password_hash, name, role, store_id, area_id, created_at 
         FROM users WHERE username = ?1",
        params![req.username],
        |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, String>(4)?,
                row.get::<_, Option<String>>(5)?,
                row.get::<_, Option<String>>(6)?,
                row.get::<_, String>(7)?,
            ))
        },
    );

    match result {
        Ok((id, username, password_hash, name, role_str, store_id, area_id, created_at_str)) => {
            if verify(&req.password, &password_hash).unwrap_or(false) {
                let user = User {
                    id: uuid::Uuid::parse_str(&id).unwrap(),
                    username,
                    name,
                    role: UserRole::from_str(&role_str).unwrap_or(UserRole::StoreClerk),
                    store_id,
                    area_id,
                    created_at: chrono::DateTime::parse_from_rfc3339(&created_at_str)
                        .map(|dt| dt.with_timezone(&Utc))
                        .unwrap_or(Utc::now()),
                };
                let token = generate_token(&user, &state.jwt_secret);
                HttpResponse::Ok().json(LoginResponse { token, user })
            } else {
                HttpResponse::Unauthorized().json(serde_json::json!({"error": "用户名或密码错误"}))
            }
        }
        Err(_) => HttpResponse::Unauthorized().json(serde_json::json!({"error": "用户名或密码错误"})),
    }
}

pub fn check_permission(user: &User, required_roles: &[UserRole]) -> bool {
    required_roles.contains(&user.role)
}
