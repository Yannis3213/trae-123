pub mod auth_guard;

use jsonwebtoken::{encode, decode, Header, EncodingKey, DecodingKey, Validation};
use serde::{Deserialize, Serialize};
use chrono::{Utc, Duration};

use crate::models::{User, UserRole};

const SECRET_KEY: &str = "supply-chain-finance-secret-key-2026";

#[derive(Debug, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub username: String,
    pub role: String,
    pub name: String,
    pub exp: usize,
}

pub fn generate_token(user: &User) -> Result<String, String> {
    let expiration = Utc::now()
        .checked_add_signed(Duration::hours(24))
        .expect("valid timestamp")
        .timestamp() as usize;

    let claims = Claims {
        sub: user.id.clone(),
        username: user.username.clone(),
        role: user.role.clone(),
        name: user.name.clone(),
        exp: expiration,
    };

    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(SECRET_KEY.as_bytes()),
    )
    .map_err(|e| format!("Failed to generate token: {}", e))
}

pub fn verify_token(token: &str) -> Result<Claims, String> {
    let validation = Validation::default();
    decode::<Claims>(
        token,
        &DecodingKey::from_secret(SECRET_KEY.as_bytes()),
        &validation,
    )
    .map(|data| data.claims)
    .map_err(|e| format!("Invalid token: {}", e))
}

pub fn extract_token(auth_header: &str) -> Option<String> {
    if auth_header.starts_with("Bearer ") {
        Some(auth_header[7..].to_string())
    } else {
        None
    }
}

pub fn can_view_status(role: &UserRole, status: &str) -> bool {
    match role {
        UserRole::Registrar => {
            status == "pending_correction"
        }
        UserRole::Auditor => {
            status == "under_review" || status == "pending_correction"
        }
        UserRole::Reviewer => {
            status == "under_review" || status == "completed"
        }
    }
}

pub fn can_transition_status(role: &UserRole, from_status: &str, to_status: &str) -> bool {
    match (role, from_status, to_status) {
        (UserRole::Registrar, "pending_correction", "under_review") => true,
        (UserRole::Auditor, "under_review", "pending_correction") => true,
        (UserRole::Auditor, "under_review", "completed") => false,
        (UserRole::Auditor, "under_review", "under_review") => true,
        (UserRole::Reviewer, "under_review", "completed") => true,
        (UserRole::Reviewer, "completed", "under_review") => false,
        _ => false,
    }
}

pub fn get_next_handler(to_status: &str) -> String {
    match to_status {
        "pending_correction" => "registrar".to_string(),
        "under_review" => "auditor".to_string(),
        "completed" => "reviewer".to_string(),
        _ => "registrar".to_string(),
    }
}
