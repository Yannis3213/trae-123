use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct User {
    pub id: String,
    pub username: String,
    #[sqlx(rename = "password_hash")]
    pub password: String,
    pub real_name: String,
    pub role: String,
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
    pub id: String,
    pub username: String,
    pub real_name: String,
    pub role: String,
}

impl From<User> for UserInfo {
    fn from(u: User) -> Self {
        UserInfo {
            id: u.id,
            username: u.username,
            real_name: u.real_name,
            role: u.role,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub username: String,
    pub role: String,
    pub exp: usize,
    pub iat: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct AnnualFeeOrder {
    pub id: String,
    pub order_no: String,
    pub patent_no: String,
    pub patent_name: String,
    pub applicant: String,
    pub fee_year: i64,
    pub fee_amount: f64,
    pub due_date: NaiveDate,
    pub pay_date: Option<NaiveDate>,
    pub pay_amount: Option<f64>,
    pub voucher_no: Option<String>,
    pub status: String,
    pub scenario: String,
    pub evidence_count: Option<i64>,
    pub created_by: String,
    pub created_at: Option<DateTime<Utc>>,
    pub updated_at: Option<DateTime<Utc>>,
    pub import_batch_id: Option<String>,
    pub latest_exception_note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ImportBatch {
    pub id: String,
    pub batch_no: String,
    pub imported_by: String,
    pub mode: String,
    pub total_count: i64,
    pub success_count: Option<i64>,
    pub fail_count: Option<i64>,
    pub imported_at: Option<DateTime<Utc>>,
    pub retry_of_batch_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ImportBatchItem {
    pub id: String,
    pub batch_id: String,
    pub row_index: i64,
    pub order_no: String,
    pub patent_no: String,
    pub patent_name: String,
    pub result: String,
    pub action_taken: Option<String>,
    pub fail_reason: Option<String>,
    pub annual_fee_order_id: Option<String>,
    pub is_retry: Option<i64>,
    pub original_batch_item_id: Option<String>,
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ProcessingTrace {
    pub id: String,
    pub order_id: String,
    pub operator_id: String,
    pub action: String,
    pub old_status: Option<String>,
    pub new_status: Option<String>,
    pub opinion: Option<String>,
    pub audit_note: Option<String>,
    pub handler_name: Option<String>,
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct CorrectionRecord {
    pub id: String,
    pub order_id: String,
    pub trace_id: String,
    pub correction_reason: String,
    pub correction_deadline: NaiveDate,
    pub corrector_id: Option<String>,
    pub corrected_at: Option<DateTime<Utc>>,
    pub correction_content: Option<String>,
    pub status: String,
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ReviewRecord {
    pub id: String,
    pub order_id: String,
    pub trace_id: String,
    pub reviewer_id: String,
    pub review_opinion: String,
    pub review_result: String,
    pub archived: Option<i64>,
    pub archived_at: Option<DateTime<Utc>>,
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Attachment {
    pub id: String,
    pub order_id: String,
    pub file_name: String,
    pub file_type: String,
    pub file_size: i64,
    pub uploader_id: String,
    pub category: String,
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct FailureRecord {
    pub id: String,
    pub order_id: Option<String>,
    pub batch_item_id: Option<String>,
    pub failure_type: String,
    pub failure_reason: String,
    pub failure_detail: Option<String>,
    pub operator_id: Option<String>,
    pub retry_count: Option<i64>,
    pub last_retry_at: Option<DateTime<Utc>>,
    pub resolved: Option<i64>,
    pub resolved_at: Option<DateTime<Utc>>,
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrderDetail {
    pub order: AnnualFeeOrder,
    pub traces: Vec<ProcessingTrace>,
    pub corrections: Vec<CorrectionRecord>,
    pub reviews: Vec<ReviewRecord>,
    pub attachments: Vec<Attachment>,
    pub failures: Vec<FailureRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportRequest {
    pub mode: String,
    pub rows: Vec<ImportOrderRow>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportOrderRow {
    pub order_no: String,
    pub patent_no: String,
    pub patent_name: String,
    pub applicant: String,
    pub fee_year: i64,
    pub fee_amount: f64,
    pub due_date: String,
    pub pay_date: Option<String>,
    pub pay_amount: Option<f64>,
    pub voucher_no: Option<String>,
    pub scenario: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportResultRow {
    pub row_index: i64,
    pub order_no: String,
    pub result: String,
    pub action_taken: Option<String>,
    pub fail_reason: Option<String>,
    pub order_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SignoffRequest {
    pub opinion: String,
    pub audit_note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CorrectionRequest {
    pub correction_reason: String,
    pub correction_deadline: String,
    pub opinion: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubmitCorrectionRequest {
    pub correction_id: String,
    pub correction_content: String,
    pub voucher_no: Option<String>,
    pub pay_date: Option<String>,
    pub pay_amount: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReviewRequest {
    pub review_opinion: String,
    pub review_result: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateOrderRequest {
    pub order_no: String,
    pub patent_no: String,
    pub patent_name: String,
    pub applicant: String,
    pub fee_year: i64,
    pub fee_amount: f64,
    pub due_date: String,
    pub pay_date: Option<String>,
    pub pay_amount: Option<f64>,
    pub voucher_no: Option<String>,
    pub scenario: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SideSummary {
    pub annual_reminder: SideSummaryItem,
    pub payment_confirm: SideSummaryItem,
    pub voucher_writeback: SideSummaryItem,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SideSummaryItem {
    pub total: i64,
    pub pending: i64,
    pub processing: i64,
    pub completed: i64,
    pub exception: i64,
}

pub fn new_uuid() -> String {
    Uuid::new_v4().to_string()
}
