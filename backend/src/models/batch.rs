use serde::{Deserialize, Serialize};
use chrono::NaiveDateTime;
use sqlx::FromRow;
use uuid::Uuid;

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct BatchImport {
    pub id: String,
    pub batch_no: String,
    pub total_count: i32,
    pub success_count: i32,
    pub fail_count: i32,
    pub operator_id: String,
    pub source: Option<String>,
    pub detail: Option<String>,
    pub created_at: NaiveDateTime,
}

impl BatchImport {
    pub fn new(
        batch_no: String,
        total_count: i32,
        success_count: i32,
        fail_count: i32,
        operator_id: String,
        source: Option<String>,
        detail: Option<String>,
    ) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            batch_no,
            total_count,
            success_count,
            fail_count,
            operator_id,
            source,
            detail,
            created_at: chrono::Utc::now().naive_utc(),
        }
    }
}
