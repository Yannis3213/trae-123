use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};
use sqlx::FromRow;

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct User {
    pub id: String,
    pub username: String,
    pub role: String,
    pub name: String,
    pub created_at: Option<DateTime<Utc>>,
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

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct VisaApplication {
    pub id: String,
    pub visa_no: String,
    pub project_name: String,
    pub visa_type: String,
    pub description: Option<String>,
    pub amount: Option<f64>,
    pub status: String,
    pub batch_id: Option<String>,
    pub created_by: String,
    pub created_at: Option<DateTime<Utc>>,
    pub updated_at: Option<DateTime<Utc>>,
    pub site_verify_by: Option<String>,
    pub site_verify_at: Option<DateTime<Utc>>,
    pub site_verify_result: Option<String>,
    pub site_verify_remark: Option<String>,
    pub cost_review_by: Option<String>,
    pub cost_review_at: Option<DateTime<Utc>>,
    pub cost_review_result: Option<String>,
    pub cost_review_remark: Option<String>,
    pub current_handler: Option<String>,
    pub current_stage: String,
    pub fail_reason: Option<String>,
    pub evidence_count: Option<i32>,
    pub correction_count: Option<i32>,
    pub last_correction_at: Option<DateTime<Utc>>,
    pub batch_audit_id: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CreateVisaRequest {
    pub visa_no: String,
    pub project_name: String,
    pub visa_type: String,
    pub description: Option<String>,
    pub amount: Option<f64>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateVisaRequest {
    pub project_name: Option<String>,
    pub visa_type: Option<String>,
    pub description: Option<String>,
    pub amount: Option<f64>,
}

#[derive(Debug, Deserialize)]
pub struct VisaListQuery {
    pub status: Option<String>,
    pub stage: Option<String>,
    pub project_name: Option<String>,
    pub visa_type: Option<String>,
    pub keyword: Option<String>,
    pub page: Option<u32>,
    pub page_size: Option<u32>,
}

#[derive(Debug, Serialize)]
pub struct VisaListResponse {
    pub total: i64,
    pub page: u32,
    pub page_size: u32,
    pub items: Vec<VisaApplication>,
}

#[derive(Debug, Deserialize)]
pub struct VerifyVisaRequest {
    pub result: String,
    pub remark: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct BatchVerifyRequest {
    pub visa_ids: Vec<String>,
    pub result: String,
    pub remark: Option<String>,
}

#[derive(Debug, Serialize, Clone)]
pub struct BatchVerifyResultItem {
    pub visa_id: String,
    pub visa_no: String,
    pub success: bool,
    pub fail_reason: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct BatchVerifyResponse {
    pub audit_id: String,
    pub audit_no: String,
    pub total: i32,
    pub success_count: i32,
    pub fail_count: i32,
    pub items: Vec<BatchVerifyResultItem>,
}

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct ImportBatch {
    pub id: String,
    pub batch_no: String,
    pub total_count: i32,
    pub success_count: i32,
    pub fail_count: i32,
    pub imported_by: String,
    pub imported_at: Option<DateTime<Utc>>,
    pub status: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ImportVisaItem {
    pub visa_no: String,
    pub project_name: String,
    pub visa_type: String,
    pub description: Option<String>,
    pub amount: Option<f64>,
}

#[derive(Debug, Deserialize)]
pub struct BatchImportRequest {
    pub items: Vec<ImportVisaItem>,
}

#[derive(Debug, Serialize)]
pub struct BatchImportResponse {
    pub batch_id: String,
    pub batch_no: String,
    pub total_count: i32,
    pub success_count: i32,
    pub fail_count: i32,
    pub failed_items: Vec<ImportFailureDetail>,
}

#[derive(Debug, Serialize, Clone)]
pub struct ImportFailureDetail {
    pub row_index: usize,
    pub visa_no: String,
    pub fail_reason: String,
}

#[derive(Debug, Serialize, Clone, FromRow)]
pub struct ImportFailureRecord {
    pub id: String,
    pub batch_id: String,
    pub row_index: i32,
    pub raw_data: Option<String>,
    pub fail_reason: String,
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct ProcessLog {
    pub id: String,
    pub visa_id: String,
    pub action: String,
    pub actor: String,
    pub actor_role: String,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub remark: Option<String>,
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct Evidence {
    pub id: String,
    pub visa_id: String,
    pub file_name: String,
    pub file_type: Option<String>,
    pub file_size: Option<i64>,
    pub uploaded_by: String,
    pub uploaded_at: Option<DateTime<Utc>>,
    pub description: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct VisaCorrection {
    pub id: String,
    pub visa_id: String,
    pub correction_no: String,
    pub field_name: String,
    pub old_value: Option<String>,
    pub new_value: Option<String>,
    pub reason: String,
    pub requested_by: String,
    pub requested_at: Option<DateTime<Utc>>,
    pub handled_by: Option<String>,
    pub handled_at: Option<DateTime<Utc>>,
    pub status: String,
    pub remark: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CreateCorrectionRequest {
    pub field_name: String,
    pub old_value: Option<String>,
    pub new_value: Option<String>,
    pub reason: String,
}

#[derive(Debug, Deserialize)]
pub struct HandleCorrectionRequest {
    pub result: String,
    pub remark: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct BatchAudit {
    pub id: String,
    pub audit_no: String,
    pub action: String,
    pub target_stage: String,
    pub total_count: i32,
    pub success_count: i32,
    pub fail_count: i32,
    pub operator: String,
    pub operator_role: String,
    pub operated_at: Option<DateTime<Utc>>,
    pub remark: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct BatchAuditItem {
    pub id: String,
    pub audit_id: String,
    pub visa_id: String,
    pub visa_no: String,
    pub result: String,
    pub fail_reason: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ApiResponse<T: Serialize> {
    pub code: i32,
    pub message: String,
    pub data: Option<T>,
}

impl<T: Serialize> ApiResponse<T> {
    pub fn success(data: T) -> Self {
        ApiResponse {
            code: 0,
            message: "success".to_string(),
            data: Some(data),
        }
    }

    pub fn error(message: &str) -> Self {
        ApiResponse {
            code: -1,
            message: message.to_string(),
            data: None,
        }
    }
}
