use serde::{Serialize, Deserialize};
use chrono::{DateTime, Utc};
use uuid::Uuid;

pub const STATUS_PENDING_REVIEW: &str = "pending_review";
pub const STATUS_REVIEW_PASSED: &str = "review_passed";
pub const STATUS_SYNCED: &str = "synced";

pub const VALID_STATUSES: [&str; 3] = [STATUS_PENDING_REVIEW, STATUS_REVIEW_PASSED, STATUS_SYNCED];

pub fn is_valid_status(status: &str) -> bool {
    VALID_STATUSES.contains(&status)
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProcessChangeOrder {
    pub id: String,
    pub order_no: String,
    pub batch_id: Option<String>,
    pub status: String,
    pub import_source: String,
    pub product_name: String,
    pub product_code: String,
    pub change_type: String,
    pub change_reason: Option<String>,
    pub applicant: String,
    pub apply_time: DateTime<Utc>,
    pub due_time: Option<DateTime<Utc>>,
    pub is_overdue: bool,
    pub has_missing_materials: bool,
    pub has_status_conflict: bool,
    pub has_returned_correction: bool,
    pub current_handler: Option<String>,
    pub previous_handler: Option<String>,
    pub previous_opinion: Option<String>,
    pub process_change_content: Option<String>,
    pub process_change_evidence: Option<String>,
    pub process_change_status: String,
    pub trial_verification_content: Option<String>,
    pub trial_verification_evidence: Option<String>,
    pub trial_verification_status: String,
    pub registration_content: Option<String>,
    pub registration_evidence: Option<String>,
    pub registration_status: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Attachment {
    pub id: String,
    pub order_id: String,
    pub file_name: String,
    pub file_type: Option<String>,
    pub file_size: Option<i64>,
    pub upload_time: DateTime<Utc>,
    pub uploader: String,
    pub stage: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AuditTrail {
    pub id: String,
    pub order_id: String,
    pub action: String,
    pub operator: String,
    pub operate_time: DateTime<Utc>,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub remark: Option<String>,
    pub stage: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct FieldDifference {
    pub id: String,
    pub order_id: String,
    pub field_name: String,
    pub online_value: Option<String>,
    pub import_value: Option<String>,
    pub detected_time: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct FailureReason {
    pub id: String,
    pub order_id: String,
    pub batch_id: Option<String>,
    pub reason: String,
    pub detail: Option<String>,
    pub stage: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Batch {
    pub id: String,
    pub batch_no: String,
    pub import_source: String,
    pub import_time: DateTime<Utc>,
    pub operator: String,
    pub total_count: i64,
    pub success_count: i64,
    pub fail_count: i64,
    pub status: String,
    pub remark: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CorrectionRecord {
    pub id: String,
    pub order_id: String,
    pub stage: String,
    pub correction_content: String,
    pub corrector: String,
    pub correct_time: DateTime<Utc>,
    pub remark: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct OrderListQuery {
    #[serde(default)]
    pub status: Option<String>,
    #[serde(default)]
    pub batch_id: Option<String>,
    #[serde(default)]
    pub keyword: Option<String>,
    #[serde(default = "default_page")]
    pub page: i64,
    #[serde(default = "default_page_size")]
    pub page_size: i64,
}

fn default_page() -> i64 { 1 }
fn default_page_size() -> i64 { 20 }

#[derive(Debug, Serialize, Deserialize)]
pub struct PaginatedResponse<T> {
    pub list: Vec<T>,
    pub total: i64,
    pub page: i64,
    pub page_size: i64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StatusUpdateRequest {
    pub status: String,
    pub operator: String,
    pub remark: Option<String>,
    pub stage: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AttachmentInput {
    pub file_name: String,
    pub file_type: Option<String>,
    pub file_size: Option<i64>,
    pub uploader: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CorrectionRequest {
    pub stage: String,
    pub content: String,
    pub evidence: Option<String>,
    pub corrector: String,
    pub remark: Option<String>,
    pub attachments: Option<Vec<AttachmentInput>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct OrderDetail {
    pub order: ProcessChangeOrder,
    pub attachments: Vec<Attachment>,
    pub audit_trails: Vec<AuditTrail>,
    pub field_differences: Vec<FieldDifference>,
    pub failure_reasons: Vec<FailureReason>,
    pub correction_records: Vec<CorrectionRecord>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchStatistics {
    pub total: i64,
    pub success: i64,
    pub fail: i64,
    pub pending: i64,
    pub overdue: i64,
    pub missing_materials: i64,
    pub status_conflict: i64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchImportResult {
    pub batch: Batch,
    pub statistics: BatchStatistics,
    pub failed_orders: Vec<ProcessChangeOrder>,
}

pub fn new_id() -> String {
    Uuid::new_v4().to_string()
}
