use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: i64,
    pub username: String,
    pub display_name: String,
    pub role: String,
}

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Serialize)]
pub struct LoginResponse {
    pub user: User,
    pub token: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MeterReadingRecord {
    pub id: i64,
    pub meter_code: String,
    pub customer_name: String,
    pub customer_address: String,
    pub reading_value: f64,
    pub previous_reading: f64,
    pub water_usage: f64,
    pub reading_date: String,
    pub reading_type: String,
    pub status: String,
    pub version: i64,
    pub handler_id: i64,
    pub handler_role: String,
    pub handler_name: String,
    pub due_date: String,
    pub has_all_materials: bool,
    pub remark: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize)]
pub struct CreateRecordRequest {
    pub meter_code: String,
    pub customer_name: String,
    pub customer_address: String,
    pub reading_value: f64,
    pub previous_reading: f64,
    pub reading_date: String,
    pub reading_type: Option<String>,
    pub due_date: String,
    pub remark: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateRecordRequest {
    pub reading_value: Option<f64>,
    pub previous_reading: Option<f64>,
    pub reading_date: Option<String>,
    pub reading_type: Option<String>,
    pub due_date: Option<String>,
    pub remark: Option<String>,
    pub has_all_materials: Option<bool>,
    pub version: i64,
}

#[derive(Debug, Deserialize)]
pub struct ProcessRecordRequest {
    pub action: String,
    pub remark: Option<String>,
    pub version: i64,
}

#[derive(Debug, Deserialize)]
pub struct ReturnRecordRequest {
    pub remark: String,
    pub version: i64,
}

#[derive(Debug, Deserialize)]
pub struct BatchProcessRequest {
    pub record_ids: Vec<i64>,
    pub action: String,
    pub remark: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct BatchProcessResult {
    pub record_id: i64,
    pub success: bool,
    pub reason: String,
}

#[derive(Debug, Serialize)]
pub struct BatchProcessResponse {
    pub results: Vec<BatchProcessResult>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Attachment {
    pub id: i64,
    pub record_id: i64,
    pub file_name: String,
    pub file_type: String,
    pub file_size: i64,
    pub uploaded_by: i64,
    pub uploaded_at: String,
}

#[derive(Debug, Deserialize)]
pub struct AddAttachmentRequest {
    pub file_name: String,
    pub file_type: String,
    pub file_size: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessingRecord {
    pub id: i64,
    pub record_id: i64,
    pub action: String,
    pub from_status: String,
    pub to_status: String,
    pub handler_id: i64,
    pub handler_name: String,
    pub handler_role: String,
    pub remark: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditNote {
    pub id: i64,
    pub record_id: i64,
    pub content: String,
    pub author_id: i64,
    pub author_name: String,
    pub author_role: String,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
pub struct AddAuditNoteRequest {
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExceptionReason {
    pub id: i64,
    pub record_id: i64,
    pub reason: String,
    pub created_by: i64,
    pub created_by_name: String,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
pub struct AddExceptionReasonRequest {
    pub reason: String,
}

#[derive(Debug, Serialize)]
pub struct RecordDetail {
    pub record: MeterReadingRecord,
    pub attachments: Vec<Attachment>,
    pub processing_records: Vec<ProcessingRecord>,
    pub audit_notes: Vec<AuditNote>,
    pub exception_reasons: Vec<ExceptionReason>,
}

#[derive(Debug, Serialize)]
pub struct StatsOverview {
    pub total: i64,
    pub pending_review: i64,
    pub review_passed: i64,
    pub synchronized: i64,
    pub returned: i64,
    pub overdue: i64,
    pub due_soon: i64,
    pub missing_materials: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct DueWarningItem {
    pub record: MeterReadingRecord,
    pub due_status: String,
    pub handler_name: String,
}

#[derive(Debug, Deserialize)]
pub struct RecordListQuery {
    pub status: Option<String>,
    pub role: Option<String>,
    pub due_status: Option<String>,
    pub keyword: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ApiResponse<T: Serialize> {
    pub success: bool,
    pub data: Option<T>,
    pub error: Option<String>,
}

impl<T: Serialize> ApiResponse<T> {
    pub fn ok(data: T) -> Self {
        ApiResponse {
            success: true,
            data: Some(data),
            error: None,
        }
    }

    pub fn err(msg: impl Into<String>) -> Self {
        ApiResponse {
            success: false,
            data: None,
            error: Some(msg.into()),
        }
    }
}
