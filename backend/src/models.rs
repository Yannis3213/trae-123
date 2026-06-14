use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct ReplacementOrder {
    pub id: String,
    pub order_no: String,
    pub station_name: String,
    pub spare_part_name: String,
    pub spare_part_code: String,
    pub quantity: i32,
    pub reason: String,
    pub related_work_order: Option<String>,
    pub status: String,
    pub version: i32,
    pub current_handler: String,
    pub current_role: String,
    pub is_overdue: i32,
    pub has_exception: i32,
    pub import_batch_id: Option<String>,
    pub created_by: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateOrderRequest {
    pub station_name: String,
    pub spare_part_name: String,
    pub spare_part_code: String,
    pub quantity: Option<i32>,
    pub reason: Option<String>,
    pub related_work_order: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessOrderRequest {
    pub action: String,
    pub remark: Option<String>,
    pub version: i32,
    pub exception_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchProcessRequest {
    pub order_ids: Vec<String>,
    pub action: String,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchProcessResult {
    pub order_id: String,
    pub order_no: String,
    pub success: bool,
    pub error: Option<String>,
    pub error_code: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchProcessResponse {
    pub total: usize,
    pub success_count: usize,
    pub fail_count: usize,
    pub results: Vec<BatchProcessResult>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportRequest {
    pub source: String,
    pub orders: Vec<ImportOrderItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportOrderItem {
    pub station_name: String,
    pub spare_part_name: String,
    pub spare_part_code: String,
    pub quantity: Option<i32>,
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportResponse {
    pub batch_id: String,
    pub batch_no: String,
    pub total: usize,
    pub success_count: usize,
    pub fail_count: usize,
    pub conflict_count: usize,
    pub results: Vec<ImportResultItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportResultItem {
    pub row_index: usize,
    pub order_no: String,
    pub success: bool,
    pub conflict_type: Option<String>,
    pub error: Option<String>,
    pub differences: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct Attachment {
    pub id: String,
    pub order_id: String,
    pub filename: String,
    pub file_type: String,
    pub file_size: i32,
    pub file_path: String,
    pub is_evidence: i32,
    pub uploaded_by: String,
    pub uploaded_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateAttachmentRequest {
    pub filename: String,
    pub file_type: String,
    pub file_size: Option<i32>,
    pub is_evidence: Option<i32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct ProcessRecord {
    pub id: String,
    pub order_id: String,
    pub role: String,
    pub handler: String,
    pub action: String,
    pub from_status: String,
    pub to_status: String,
    pub version_from: i32,
    pub version_to: i32,
    pub remark: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct AuditNote {
    pub id: String,
    pub order_id: String,
    pub content: String,
    pub operator: String,
    pub role: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct ExceptionReason {
    pub id: String,
    pub order_id: String,
    pub r#type: String,
    pub description: String,
    pub created_by: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct ImportBatch {
    pub id: String,
    pub batch_no: String,
    pub source: String,
    pub total: i32,
    pub success_count: i32,
    pub fail_count: i32,
    pub conflict_count: i32,
    pub imported_by: String,
    pub imported_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct ImportResult {
    pub id: String,
    pub batch_id: String,
    pub row_index: i32,
    pub order_no: String,
    pub success: i32,
    pub conflict_type: Option<String>,
    pub error: Option<String>,
    pub differences: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrderDetail {
    #[serde(flatten)]
    pub order: ReplacementOrder,
    pub timeline: Vec<ProcessRecord>,
    pub attachments: Vec<Attachment>,
    pub exception_reasons: Vec<ExceptionReason>,
    pub audit_notes: Vec<AuditNote>,
    pub import_source: Option<ImportBatch>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaginatedResponse<T> {
    pub data: Vec<T>,
    pub total: i64,
    pub page: i64,
    pub page_size: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessError {
    pub code: String,
    pub message: String,
    pub detail: String,
    pub current_status: String,
    pub current_version: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiError {
    pub code: String,
    pub message: String,
}
