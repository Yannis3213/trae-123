use serde::{Deserialize, Serialize};
use chrono::NaiveDateTime;
use sqlx::FromRow;
use uuid::Uuid;

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct OfflineLedger {
    pub id: String,
    pub doc_id: Option<String>,
    pub batch_no: String,
    pub source: String,
    pub content: String,
    pub diff_info: Option<String>,
    pub operator_id: String,
    pub imported_at: NaiveDateTime,
}

#[derive(Debug, Deserialize)]
pub struct ImportLedgerRequest {
    pub doc_id: Option<String>,
    pub batch_no: String,
    pub source: String,
    pub content: String,
    pub diff_info: Option<String>,
    #[serde(default)]
    pub allow_overwrite: bool,
}

impl OfflineLedger {
    pub fn new(
        doc_id: Option<String>,
        batch_no: String,
        source: String,
        content: String,
        diff_info: Option<String>,
        operator_id: String,
    ) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            doc_id,
            batch_no,
            source,
            content,
            diff_info,
            operator_id,
            imported_at: chrono::Utc::now().naive_utc(),
        }
    }
}
