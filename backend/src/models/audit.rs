use serde::{Deserialize, Serialize};
use chrono::NaiveDateTime;
use sqlx::FromRow;
use uuid::Uuid;

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct AuditLog {
    pub id: String,
    pub doc_id: Option<String>,
    pub operator_id: String,
    pub action: String,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub remark: Option<String>,
    pub exception_reason: Option<String>,
    pub created_at: NaiveDateTime,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AuditLogInfo {
    pub id: String,
    pub doc_id: Option<String>,
    pub operator_id: String,
    pub operator_name: Option<String>,
    pub action: String,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub remark: Option<String>,
    pub exception_reason: Option<String>,
    pub created_at: NaiveDateTime,
}

impl AuditLog {
    pub fn new(
        doc_id: Option<String>,
        operator_id: String,
        action: String,
        from_status: Option<String>,
        to_status: Option<String>,
        remark: Option<String>,
        exception_reason: Option<String>,
    ) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            doc_id,
            operator_id,
            action,
            from_status,
            to_status,
            remark,
            exception_reason,
            created_at: chrono::Utc::now().naive_utc(),
        }
    }
}
