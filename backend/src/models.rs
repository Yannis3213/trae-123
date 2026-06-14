use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct User {
    pub id: i64,
    pub username: String,
    #[serde(skip_serializing)]
    pub password_hash: String,
    pub name: String,
    pub role: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Serialize)]
pub struct LoginResponse {
    pub token: String,
    pub user: User,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SeedRecord {
    pub id: i64,
    pub record_no: String,
    pub pond_no: String,
    pub species: String,
    pub quantity: i64,
    pub unit: String,
    pub seed_date: NaiveDate,
    pub status: String,
    pub version: i64,
    pub created_by: i64,
    pub created_by_name: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_by: Option<i64>,
    pub updated_by_name: Option<String>,
    pub updated_at: Option<DateTime<Utc>>,
    pub auditor_id: Option<i64>,
    pub auditor_name: Option<String>,
    pub auditor_comment: Option<String>,
    pub reviewed_by: Option<i64>,
    pub reviewer_name: Option<String>,
    pub review_comment: Option<String>,
    pub archived_by: Option<i64>,
    pub archived_by_name: Option<String>,
    pub archived_at: Option<DateTime<Utc>>,
    pub exception_reason: Option<String>,
    pub reception_confirm_status: Option<String>,
    pub evidence_summary: Option<std::collections::HashMap<String, bool>>,
    pub attachments: Option<Vec<Attachment>>,
    pub processing_records: Option<Vec<ProcessingRecord>>,
    pub exception_reasons: Option<Vec<ExceptionReason>>,
}

#[derive(Debug, Deserialize)]
pub struct CreateSeedRecordRequest {
    pub pond_no: String,
    pub species: String,
    pub quantity: i64,
    pub unit: Option<String>,
    pub seed_date: NaiveDate,
}

#[derive(Debug, Deserialize)]
pub struct UpdateSeedRecordRequest {
    pub pond_no: Option<String>,
    pub species: Option<String>,
    pub quantity: Option<i64>,
    pub unit: Option<String>,
    pub seed_date: Option<NaiveDate>,
    pub version: i64,
}

#[derive(Debug, Deserialize)]
pub struct ProcessRequest {
    pub comment: Option<String>,
    pub version: i64,
}

#[derive(Debug, Deserialize)]
pub struct RejectRequest {
    pub comment: String,
    pub version: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Attachment {
    pub id: i64,
    pub seed_record_id: i64,
    pub evidence_type: String,
    pub file_name: String,
    pub file_path: String,
    pub file_size: i64,
    pub uploaded_by: i64,
    pub uploaded_by_name: Option<String>,
    pub uploaded_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProcessingRecord {
    pub id: i64,
    pub seed_record_id: i64,
    pub action: String,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub operator_id: i64,
    pub operator_name: Option<String>,
    pub operator_role: String,
    pub comment: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ExceptionReason {
    pub id: i64,
    pub seed_record_id: i64,
    pub reason_type: String,
    pub description: String,
    pub required_action: Option<String>,
    pub responsible_role: Option<String>,
    pub resolved: bool,
    pub resolved_by: Option<i64>,
    pub resolved_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct BatchImportRequest {
    pub source: String,
    pub records: Vec<BatchImportRecord>,
}

#[derive(Debug, Deserialize, Clone)]
pub struct BatchImportRecord {
    pub line_number: Option<i64>,
    pub record_no: Option<String>,
    pub pond_no: String,
    pub species: String,
    pub quantity: i64,
    pub unit: Option<String>,
    pub seed_date: NaiveDate,
}

#[derive(Debug, Serialize)]
pub struct BatchImportResponse {
    pub batch_no: String,
    pub total_count: i64,
    pub success_count: i64,
    pub failed_count: i64,
    pub results: Vec<BatchImportResult>,
}

#[derive(Debug, Serialize)]
pub struct BatchImportResult {
    pub line_number: Option<i64>,
    pub record_no: String,
    pub success: bool,
    pub seed_record_id: Option<i64>,
    pub error_message: Option<String>,
    pub conflict_type: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct BatchProcessItem {
    pub id: i64,
    pub version: i32,
}

#[derive(Debug, Deserialize)]
pub struct BatchProcessRequest {
    pub items: Vec<BatchProcessItem>,
    pub action: String,
    pub comment: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct BatchProcessResponse {
    pub total_count: i64,
    pub success_count: i64,
    pub failed_count: i64,
    pub results: Vec<BatchProcessResult>,
}

#[derive(Debug, Serialize)]
pub struct BatchProcessResult {
    pub record_id: i64,
    pub record_no: String,
    pub success: bool,
    pub error_code: Option<String>,
    pub error_message: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct BatchRetryRequest {
    pub batch_no: String,
    pub import_record_ids: Option<Vec<i64>>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ImportBatch {
    pub id: i64,
    pub batch_no: String,
    pub source: String,
    pub imported_by: i64,
    pub imported_by_name: Option<String>,
    pub total_count: i64,
    pub success_count: i64,
    pub failed_count: i64,
    pub created_at: DateTime<Utc>,
    pub records: Option<Vec<ImportRecord>>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ImportRecord {
    pub id: i64,
    pub batch_id: i64,
    pub line_number: Option<i64>,
    pub record_no: String,
    pub data: String,
    pub status: String,
    pub seed_record_id: Option<i64>,
    pub error_message: Option<String>,
    pub conflict_type: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AuditLog {
    pub id: i64,
    pub user_id: i64,
    pub user_name: Option<String>,
    pub user_role: String,
    pub action: String,
    pub resource_type: Option<String>,
    pub resource_id: Option<i64>,
    pub old_value: Option<String>,
    pub new_value: Option<String>,
    pub ip_address: Option<String>,
    pub user_agent: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
pub struct StatsSummary {
    pub draft_count: i64,
    pub pending_review_count: i64,
    pub archived_count: i64,
    pub exception_count: i64,
    pub pending_audit_count: i64,
    pub rejected_audit_count: i64,
    pub rejected_review_count: i64,
}

#[derive(Debug, Serialize)]
pub struct ListResponse<T> {
    pub items: Vec<T>,
    pub total: i64,
}
