use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct User {
    pub id: i64,
    pub username: String,
    pub password_hash: String,
    pub real_name: String,
    pub role: String,
    pub department: Option<String>,
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoginResponse {
    pub token: String,
    pub user: UserInfo,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserInfo {
    pub id: i64,
    pub username: String,
    pub real_name: String,
    pub role: String,
    pub department: Option<String>,
}

impl From<User> for UserInfo {
    fn from(u: User) -> Self {
        UserInfo {
            id: u.id,
            username: u.username,
            real_name: u.real_name,
            role: u.role,
            department: u.department,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub user_id: i64,
    pub username: String,
    pub role: String,
    pub exp: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ResignForm {
    pub id: i64,
    pub form_no: String,
    pub employee_name: String,
    pub employee_id: String,
    pub department: Option<String>,
    pub position: Option<String>,
    pub resign_date: Option<String>,
    pub last_working_date: Option<String>,
    pub reason: Option<String>,
    pub status: String,
    pub current_handler: Option<String>,
    pub current_handler_id: Option<i64>,
    pub business_line: String,
    pub has_exception: Option<i64>,
    pub has_overdue: Option<i64>,
    pub diff_fields: Option<String>,
    pub batch_id: Option<i64>,
    pub created_by: Option<i64>,
    pub created_at: Option<DateTime<Utc>>,
    pub updated_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResignFormDetail {
    #[serde(flatten)]
    pub form: ResignForm,
    pub attachments: Vec<Attachment>,
    pub process_records: Vec<ProcessRecord>,
    pub audit_notes: Vec<AuditNote>,
    pub exceptions: Vec<ExceptionReason>,
    pub handoff_items: Vec<HandoffItem>,
    pub asset_items: Vec<AssetItem>,
    pub diff_fields_parsed: Option<Vec<DiffField>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiffField {
    pub field_name: String,
    pub import_value: String,
    pub online_value: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateFormRequest {
    pub employee_name: String,
    pub employee_id: String,
    pub department: Option<String>,
    pub position: Option<String>,
    pub resign_date: Option<String>,
    pub last_working_date: Option<String>,
    pub reason: Option<String>,
    pub business_line: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatusUpdateRequest {
    pub action: String,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SupplementRequest {
    pub remark: String,
    pub attachments: Option<Vec<AttachmentInput>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AttachmentInput {
    pub file_name: String,
    pub file_type: Option<String>,
    pub file_size: Option<i64>,
    pub source: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Attachment {
    pub id: i64,
    pub form_id: i64,
    pub file_name: String,
    pub file_type: Option<String>,
    pub file_size: Option<i64>,
    pub source: Option<String>,
    pub uploaded_by: Option<i64>,
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ProcessRecord {
    pub id: i64,
    pub form_id: i64,
    pub action: String,
    pub operator_id: Option<i64>,
    pub operator_name: Option<String>,
    pub operator_role: Option<String>,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub remark: Option<String>,
    pub evidence: Option<String>,
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct AuditNote {
    pub id: i64,
    pub target_type: String,
    pub target_id: i64,
    pub note: String,
    pub created_by: Option<i64>,
    pub created_by_name: Option<String>,
    pub created_by_role: Option<String>,
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateAuditNoteRequest {
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ExceptionReason {
    pub id: i64,
    pub form_id: i64,
    pub exception_type: String,
    pub reason: String,
    pub resolved: Option<i64>,
    pub resolved_at: Option<DateTime<Utc>>,
    pub resolved_by: Option<i64>,
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct BatchRecord {
    pub id: i64,
    pub batch_no: String,
    pub total_count: Option<i64>,
    pub success_count: Option<i64>,
    pub fail_count: Option<i64>,
    pub conflict_count: Option<i64>,
    pub overwrite_count: Option<i64>,
    pub new_count: Option<i64>,
    pub created_by: Option<i64>,
    pub created_by_name: Option<String>,
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct BatchItem {
    pub id: i64,
    pub batch_id: i64,
    pub row_index: Option<i64>,
    pub form_no: Option<String>,
    pub status: Option<String>,
    pub result: Option<String>,
    pub error_type: Option<String>,
    pub error_message: Option<String>,
    pub retry_count: Option<i64>,
    pub last_retry_at: Option<DateTime<Utc>>,
    pub raw_data: Option<String>,
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchItemEnriched {
    #[serde(flatten)]
    pub item: BatchItem,
    pub rule_description: Option<String>,
    pub action_type: Option<String>,
    pub can_retry: bool,
    pub can_supplement: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchDetail {
    pub batch: BatchRecord,
    pub items: Vec<BatchItemEnriched>,
    pub audit_notes: Vec<AuditNote>,
    pub role_retry_allowed: bool,
    pub role_supplement_allowed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RetryBatchItemResponse {
    pub item: BatchItemEnriched,
    pub rule_description: String,
    pub action_type: String,
    pub success: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RetryBatchItemRequest {
    pub employee_name: Option<String>,
    pub employee_id: Option<String>,
    pub remark: Option<String>,
    pub supplement_fields: Option<std::collections::HashMap<String, serde_json::Value>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportItem {
    pub form_no: Option<String>,
    pub employee_name: Option<String>,
    pub employee_id: Option<String>,
    pub department: Option<String>,
    pub position: Option<String>,
    pub resign_date: Option<String>,
    pub last_working_date: Option<String>,
    pub reason: Option<String>,
    pub business_line: Option<String>,
    pub _version: Option<i64>,
    pub _mode: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportRequest {
    pub items: Vec<BatchImportItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct HandoffItem {
    pub id: i64,
    pub form_id: i64,
    pub item_name: String,
    pub status: Option<String>,
    pub handler: Option<String>,
    pub completed_at: Option<DateTime<Utc>>,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct AssetItem {
    pub id: i64,
    pub form_id: i64,
    pub asset_name: String,
    pub asset_code: Option<String>,
    pub quantity: Option<i64>,
    pub status: Option<String>,
    pub returned_at: Option<DateTime<Utc>>,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct FormStats {
    pub pending_review: i64,
    pub review_passed: i64,
    pub synced: i64,
    pub total: i64,
    pub has_exception: i64,
    pub has_overdue: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ListResponse<T> {
    pub data: Vec<T>,
    pub total: i64,
}
