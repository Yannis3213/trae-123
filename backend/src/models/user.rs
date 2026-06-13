use serde::{Deserialize, Serialize};
use chrono::NaiveDateTime;
use sqlx::FromRow;
use uuid::Uuid;

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct User {
    pub id: String,
    pub username: String,
    pub password_hash: String,
    pub real_name: String,
    pub role: String,
    pub branch: Option<String>,
    pub created_at: NaiveDateTime,
}

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct UserInfo {
    pub id: String,
    pub username: String,
    pub real_name: String,
    pub role: String,
    pub branch: Option<String>,
}

impl User {
    pub fn new(username: String, password_hash: String, real_name: String, role: String, branch: Option<String>) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            username,
            password_hash,
            real_name,
            role,
            branch,
            created_at: chrono::Utc::now().naive_utc(),
        }
    }

    pub fn to_info(&self) -> UserInfo {
        UserInfo {
            id: self.id.clone(),
            username: self.username.clone(),
            real_name: self.real_name.clone(),
            role: self.role.clone(),
            branch: self.branch.clone(),
        }
    }
}
