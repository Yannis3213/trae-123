use crate::error::AppError;
use crate::models::UserInfo;
use async_trait::async_trait;
use axum::extract::FromRequestParts;
use axum::http::request::Parts;
use rusqlite::Connection;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use uuid::Uuid;

pub type TokenStore = Arc<Mutex<HashMap<String, i32>>>;
pub type DbPool = Arc<Mutex<Connection>>;

#[derive(Clone)]
pub struct AppState {
    pub tokens: TokenStore,
    pub db: DbPool,
}

pub fn generate_token() -> String {
    Uuid::new_v4().to_string()
}

pub struct AuthUser {
    pub user_id: i32,
    pub user_info: UserInfo,
}

#[async_trait]
impl FromRequestParts<AppState> for AuthUser {
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, Self::Rejection> {
        let auth_header = parts
            .headers
            .get("Authorization")
            .and_then(|v| v.to_str().ok())
            .ok_or(AppError::Unauthorized)?;

        let token = auth_header
            .strip_prefix("Bearer ")
            .ok_or(AppError::Unauthorized)?;

        let user_id = state
            .tokens
            .lock()
            .unwrap()
            .get(token)
            .copied()
            .ok_or(AppError::Unauthorized)?;

        let conn = state.db.lock().unwrap();
        let user_info = conn
            .query_row(
                "SELECT id, username, role, display_name FROM users WHERE id = ?1",
                [user_id],
                |row| {
                    Ok(UserInfo {
                        id: row.get(0)?,
                        username: row.get(1)?,
                        role: row.get(2)?,
                        display_name: row.get(3)?,
                    })
                },
            )
            .map_err(|_| AppError::Unauthorized)?;

        Ok(AuthUser {
            user_id,
            user_info,
        })
    }
}
