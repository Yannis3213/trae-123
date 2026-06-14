use serde::{Deserialize, Serialize};
use chrono::NaiveDateTime;
use sqlx::FromRow;
use uuid::Uuid;

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct BatchProcessRecord {
    pub id: String,
    pub batch_no: String,
    pub action: String,
    pub total_count: i32,
    pub success_count: i32,
    pub fail_count: i32,
    pub operator_id: String,
    pub remark: Option<String>,
    pub created_at: NaiveDateTime,
}

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct BatchProcessItem {
    pub id: String,
    pub batch_id: String,
    pub doc_id: String,
    pub doc_no: String,
    pub action: Option<String>,
    pub target_status: Option<String>,
    pub target_display_status: Option<String>,
    pub version: Option<i32>,
    pub evidence_ids: Option<String>,
    pub audit_remark: Option<String>,
    pub retry_of_item_id: Option<String>,
    pub retry_seq: i32,
    pub success: i32,
    pub reason: Option<String>,
    pub retry_count: i32,
    pub created_at: NaiveDateTime,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchProcessItemInfo {
    pub id: String,
    pub batch_id: String,
    pub doc_id: String,
    pub doc_no: String,
    pub action: Option<String>,
    pub target_status: Option<String>,
    pub target_display_status: Option<String>,
    pub version: Option<i32>,
    pub evidence_ids: Option<String>,
    pub audit_remark: Option<String>,
    pub retry_of_item_id: Option<String>,
    pub retry_seq: i32,
    pub success: bool,
    pub reason: Option<String>,
    pub retry_count: i32,
    pub created_at: NaiveDateTime,
}

#[derive(Debug, Deserialize)]
pub struct RetryBatchRequest {
    pub batch_id: String,
    pub remark: Option<String>,
}

impl BatchProcessRecord {
    pub fn new(
        batch_no: String,
        action: String,
        total_count: i32,
        success_count: i32,
        fail_count: i32,
        operator_id: String,
        remark: Option<String>,
    ) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            batch_no,
            action,
            total_count,
            success_count,
            fail_count,
            operator_id,
            remark,
            created_at: chrono::Utc::now().naive_utc(),
        }
    }
}

impl BatchProcessItem {
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        batch_id: String,
        doc_id: String,
        doc_no: String,
        action: Option<String>,
        target_status: Option<String>,
        target_display_status: Option<String>,
        version: Option<i32>,
        evidence_ids: Option<String>,
        audit_remark: Option<String>,
        retry_of_item_id: Option<String>,
        retry_seq: i32,
        success: bool,
        reason: Option<String>,
        retry_count: i32,
    ) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            batch_id,
            doc_id,
            doc_no,
            action,
            target_status,
            target_display_status,
            version,
            evidence_ids,
            audit_remark,
            retry_of_item_id,
            retry_seq,
            success: if success { 1 } else { 0 },
            reason,
            retry_count,
            created_at: chrono::Utc::now().naive_utc(),
        }
    }
}
