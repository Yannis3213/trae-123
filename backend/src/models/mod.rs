use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use chrono::{DateTime, Local};

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct User {
    pub id: i64,
    pub username: String,
    pub password_hash: String,
    pub name: String,
    pub role: String,
    pub created_at: DateTime<Local>,
    pub updated_at: DateTime<Local>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ServiceOrder {
    pub id: i64,
    pub order_no: String,
    pub plate_number: String,
    pub owner_name: String,
    pub owner_phone: String,
    pub vehicle_model: String,
    pub mileage: String,
    pub service_type: String,
    pub package_name: String,
    pub status: String,
    pub reminder_id: String,
    pub reminder_sent: i64,
    pub package_verified: i64,
    pub satisfaction_followed: i64,
    pub satisfaction_evidence: String,
    #[sqlx(rename = "service_date")]
    pub service_date: String,
    pub created_by: i64,
    pub batch_id: Option<i64>,
    pub source: String,
    pub created_at: DateTime<Local>,
    pub updated_at: DateTime<Local>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Attachment {
    pub id: i64,
    pub order_id: i64,
    #[sqlx(rename = "type")]
    #[serde(rename = "type")]
    pub type_: String,
    pub name: String,
    pub file_path: String,
    pub file_size: String,
    pub uploader: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub uploader_role: Option<String>,
    pub created_at: DateTime<Local>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ProcessRecord {
    pub id: i64,
    pub order_id: i64,
    pub action: String,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub operator: String,
    pub operator_role: String,
    pub remark: Option<String>,
    pub created_at: DateTime<Local>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct AuditNote {
    pub id: i64,
    pub order_id: i64,
    pub content: String,
    pub author: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub author_role: Option<String>,
    pub created_at: DateTime<Local>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ExceptionReason {
    pub id: i64,
    pub order_id: i64,
    pub reason: String,
    #[sqlx(rename = "type")]
    #[serde(rename = "type")]
    pub type_: String,
    pub reporter: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reporter_role: Option<String>,
    pub created_at: DateTime<Local>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ImportBatch {
    pub id: i64,
    pub batch_no: String,
    pub source: String,
    pub total_count: i64,
    pub success_count: i64,
    pub diff_count: i64,
    pub duplicate_count: i64,
    pub operator: String,
    pub created_at: DateTime<Local>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServiceOrderDetail {
    #[serde(flatten)]
    pub order: ServiceOrder,
    pub attachments: Vec<Attachment>,
    pub process_records: Vec<ProcessRecord>,
    pub audit_notes: Vec<AuditNote>,
    pub exception_reasons: Vec<ExceptionReason>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaginatedResponse<T> {
    pub list: Vec<T>,
    pub total: i64,
    pub page: i64,
    pub page_size: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct OrderCreate {
    pub order_no: Option<String>,
    pub plate_number: String,
    pub owner_name: String,
    pub owner_phone: String,
    pub vehicle_model: Option<String>,
    pub mileage: Option<String>,
    pub service_type: Option<String>,
    pub package_name: Option<String>,
    pub service_date: String,
    pub reminder_sent: Option<bool>,
    pub package_verified: Option<bool>,
    pub satisfaction_followed: Option<bool>,
    pub source: Option<String>,
    pub operator: Option<String>,
    pub operator_role: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct OrderUpdate {
    pub plate_number: Option<String>,
    pub owner_name: Option<String>,
    pub owner_phone: Option<String>,
    pub vehicle_model: Option<String>,
    pub mileage: Option<String>,
    pub service_type: Option<String>,
    pub package_name: Option<String>,
    pub service_date: Option<String>,
    pub operator: Option<String>,
    pub operator_role: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct RejectRequest {
    pub reject_reason: String,
    pub remark: Option<String>,
    pub operator: Option<String>,
    pub operator_role: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CorrectRequest {
    pub correct_content: String,
    pub remark: Option<String>,
    pub operator: Option<String>,
    pub operator_role: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct RemarkRequest {
    pub remark: Option<String>,
    pub operator: Option<String>,
    pub operator_role: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct BatchActionRequest {
    pub ids: Vec<i64>,
    pub action: String,
    pub remark: Option<String>,
    pub operator: Option<String>,
    pub operator_role: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BatchActionResult {
    pub success_count: i64,
    pub fail_count: i64,
    pub failures: Vec<BatchFailure>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BatchFailure {
    pub id: i64,
    pub reason: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AuditNoteCreate {
    pub content: String,
    pub operator: Option<String>,
    pub operator_role: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct LoginResponse {
    pub token: String,
    pub user: UserInfo,
}

#[derive(Debug, Clone, Serialize)]
pub struct UserInfo {
    pub id: i64,
    pub username: String,
    pub name: String,
    pub role: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
    pub role: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct BatchImportResult {
    pub batch_no: String,
    pub total: i64,
    pub success: i64,
    pub duplicate: i64,
    pub diff: i64,
    pub failures: Vec<ImportFailure>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ImportFailure {
    pub order_no: String,
    pub reason: String,
}

impl From<User> for UserInfo {
    fn from(user: User) -> Self {
        UserInfo {
            id: user.id,
            username: user.username,
            name: user.name,
            role: user.role,
        }
    }
}
