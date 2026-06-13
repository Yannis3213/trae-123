use serde::{Deserialize, Serialize};
use chrono::NaiveDateTime;
use sqlx::FromRow;
use uuid::Uuid;

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct Attachment {
    pub id: String,
    pub doc_id: String,
    pub file_name: String,
    pub file_type: Option<String>,
    pub evidence_type: Option<String>,
    pub uploader_id: String,
    pub uploaded_at: NaiveDateTime,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AttachmentInfo {
    pub id: String,
    pub doc_id: String,
    pub file_name: String,
    pub file_type: Option<String>,
    pub evidence_type: Option<String>,
    pub uploader_id: String,
    pub uploader_name: Option<String>,
    pub uploaded_at: NaiveDateTime,
}

#[derive(Debug, Deserialize)]
pub struct UploadAttachmentRequest {
    pub doc_id: String,
    pub file_name: String,
    pub file_type: Option<String>,
    pub evidence_type: Option<String>,
}

impl Attachment {
    pub fn new(
        doc_id: String,
        file_name: String,
        file_type: Option<String>,
        evidence_type: Option<String>,
        uploader_id: String,
    ) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            doc_id,
            file_name,
            file_type,
            evidence_type,
            uploader_id,
            uploaded_at: chrono::Utc::now().naive_utc(),
        }
    }
}
