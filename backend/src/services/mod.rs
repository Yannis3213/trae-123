pub mod auth_guard;

use jsonwebtoken::{encode, decode, Header, EncodingKey, DecodingKey, Validation};
use serde::{Deserialize, Serialize};
use chrono::{Utc, Duration};

use crate::models::{User, UserRole, ReceivableStatus};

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

pub fn get_viewable_statuses(role: &UserRole) -> Vec<ReceivableStatus> {
    match role {
        UserRole::Registrar => {
            vec![ReceivableStatus::PendingCorrection]
        }
        UserRole::Auditor => {
            vec![ReceivableStatus::PendingCorrection, ReceivableStatus::UnderReview]
        }
        UserRole::Reviewer => {
            vec![ReceivableStatus::UnderReview, ReceivableStatus::Completed]
        }
    }
}

pub fn can_view_status(role: &UserRole, status: &ReceivableStatus) -> bool {
    get_viewable_statuses(role).contains(status)
}

pub fn get_allowed_transitions(role: &UserRole, from_status: &ReceivableStatus) -> Vec<ReceivableStatus> {
    match (role, from_status) {
        (UserRole::Registrar, ReceivableStatus::PendingCorrection) => {
            vec![ReceivableStatus::UnderReview]
        }
        (UserRole::Auditor, ReceivableStatus::UnderReview) => {
            vec![ReceivableStatus::PendingCorrection]
        }
        (UserRole::Reviewer, ReceivableStatus::UnderReview) => {
            vec![ReceivableStatus::Completed]
        }
        _ => {
            vec![]
        }
    }
}

pub fn can_transition_status(
    role: &UserRole,
    from_status: &ReceivableStatus,
    to_status: &ReceivableStatus,
) -> bool {
    get_allowed_transitions(role, from_status).contains(to_status)
}

pub fn get_action_name(from_status: &ReceivableStatus, to_status: &ReceivableStatus) -> String {
    match (from_status, to_status) {
        (ReceivableStatus::PendingCorrection, ReceivableStatus::UnderReview) => {
            "提交审核".to_string()
        }
        (ReceivableStatus::UnderReview, ReceivableStatus::PendingCorrection) => {
            "退回补正".to_string()
        }
        (ReceivableStatus::UnderReview, ReceivableStatus::Completed) => {
            "办结归档".to_string()
        }
        _ => "状态变更".to_string(),
    }
}

pub fn get_next_handler(to_status: &ReceivableStatus) -> String {
    match to_status {
        ReceivableStatus::PendingCorrection => "registrar".to_string(),
        ReceivableStatus::UnderReview => "auditor".to_string(),
        ReceivableStatus::Completed => "reviewer".to_string(),
    }
}

pub fn can_create(role: &UserRole) -> bool {
    matches!(role, UserRole::Registrar)
}

pub fn can_batch_import(role: &UserRole) -> bool {
    matches!(role, UserRole::Registrar)
}

pub fn can_batch_update_status(role: &UserRole) -> bool {
    matches!(role, UserRole::Registrar | UserRole::Auditor | UserRole::Reviewer)
}
