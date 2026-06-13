use serde::{Deserialize, Serialize};
use chrono::NaiveDateTime;
use sqlx::FromRow;
use uuid::Uuid;
use crate::models::attachment::AttachmentInfo;
use crate::models::audit::AuditLogInfo;

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct DocumentInspection {
    pub id: String,
    pub doc_no: String,
    pub customer_name: String,
    pub customer_no: String,
    pub doc_type: String,
    pub doc_year: i32,
    pub status: String,
    pub current_handler: Option<String>,
    pub created_by: String,
    pub handler_role: String,
    pub exception_reason: Option<String>,
    pub next_action: Option<String>,
    pub overdue_flag: i32,
    pub missing_docs: Option<String>,
    pub evidence_ids: Option<String>,
    pub remark: Option<String>,
    pub version: i32,
    pub deadline: Option<NaiveDateTime>,
    pub created_at: NaiveDateTime,
    pub updated_at: NaiveDateTime,
}

#[derive(Debug, Deserialize)]
pub struct CreateDocRequest {
    pub customer_name: String,
    pub customer_no: String,
    pub doc_type: String,
    pub doc_year: i32,
    pub deadline: Option<NaiveDateTime>,
    pub remark: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ProcessDocRequest {
    pub doc_id: String,
    pub action: String,
    pub target_status: Option<String>,
    pub exception_reason: Option<String>,
    pub next_action: Option<String>,
    pub missing_docs: Option<String>,
    pub remark: Option<String>,
    pub evidence_ids: Option<Vec<String>>,
    pub version: i32,
}

#[derive(Debug, Deserialize)]
pub struct BatchProcessRequest {
    pub items: Vec<ProcessDocRequest>,
}

#[derive(Debug, Serialize)]
pub struct BatchProcessResultItem {
    pub doc_id: String,
    pub doc_no: String,
    pub success: bool,
    pub reason: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct BatchProcessResponse {
    pub total: usize,
    pub success_count: usize,
    pub fail_count: usize,
    pub items: Vec<BatchProcessResultItem>,
}

#[derive(Debug, Deserialize)]
pub struct DocQueryParams {
    pub status: Option<String>,
    pub role: Option<String>,
    pub keyword: Option<String>,
    pub page: Option<i32>,
    pub page_size: Option<i32>,
}

#[derive(Debug, Serialize)]
pub struct DocListResponse {
    pub total: i64,
    pub list: Vec<DocDetail>,
}

#[derive(Debug, Serialize, Clone)]
pub struct DocDetail {
    pub id: String,
    pub doc_no: String,
    pub customer_name: String,
    pub customer_no: String,
    pub doc_type: String,
    pub doc_year: i32,
    pub status: String,
    pub current_handler: Option<String>,
    pub current_handler_name: Option<String>,
    pub created_by: String,
    pub creator_name: String,
    pub handler_role: String,
    pub exception_reason: Option<String>,
    pub next_action: Option<String>,
    pub overdue_flag: i32,
    pub missing_docs: Option<String>,
    pub evidence_ids: Option<String>,
    pub remark: Option<String>,
    pub version: i32,
    pub deadline: Option<NaiveDateTime>,
    pub created_at: NaiveDateTime,
    pub updated_at: NaiveDateTime,
    pub attachments: Vec<AttachmentInfo>,
    pub audit_logs: Vec<AuditLogInfo>,
}

impl DocumentInspection {
    pub fn new(
        doc_no: String,
        customer_name: String,
        customer_no: String,
        doc_type: String,
        doc_year: i32,
        created_by: String,
        deadline: Option<NaiveDateTime>,
        remark: Option<String>,
    ) -> Self {
        let now = chrono::Utc::now().naive_utc();
        Self {
            id: Uuid::new_v4().to_string(),
            doc_no,
            customer_name,
            customer_no,
            doc_type,
            doc_year,
            status: "待确认".to_string(),
            current_handler: None,
            created_by,
            handler_role: "运营主管".to_string(),
            exception_reason: None,
            next_action: None,
            overdue_flag: 0,
            missing_docs: None,
            evidence_ids: None,
            remark,
            version: 1,
            deadline,
            created_at: now,
            updated_at: now,
        }
    }
}
