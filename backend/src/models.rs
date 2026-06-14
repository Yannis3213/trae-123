use chrono::NaiveDateTime;
use poem_openapi::Object;
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, Object, FromRow)]
pub struct User {
    pub id: i64,
    pub username: String,
    #[oai(skip)]
    pub password_hash: String,
    pub role: String,
    pub name: String,
    pub created_at: NaiveDateTime,
}

#[derive(Debug, Clone, Serialize, Deserialize, Object)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Object)]
pub struct LoginResponse {
    pub token: String,
    pub user: UserInfo,
}

#[derive(Debug, Clone, Serialize, Deserialize, Object)]
pub struct UserInfo {
    pub id: i64,
    pub username: String,
    pub role: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Object, FromRow)]
pub struct InspectionOrder {
    pub id: i64,
    pub order_no: String,
    pub title: String,
    pub description: Option<String>,
    pub equipment_code: String,
    pub equipment_name: String,
    pub priority: String,
    pub status: String,
    pub deadline: NaiveDateTime,
    pub responsible_person: String,
    pub current_handler: Option<String>,
    pub current_version: i32,
    pub created_by: String,
    pub created_at: NaiveDateTime,
    pub updated_at: NaiveDateTime,
    pub abnormal_tags: String,
    pub work_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Object)]
pub struct InspectionOrderDetail {
    #[oai(flatten)]
    pub base: InspectionOrder,
    pub overdue_status: String,
    pub overdue_days: i32,
    pub attachments: Vec<Attachment>,
    pub processing_records: Vec<ProcessingRecord>,
    pub abnormal_logs: Vec<AbnormalLog>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Object)]
pub struct CreateOrderRequest {
    pub title: String,
    pub description: Option<String>,
    pub equipment_code: String,
    pub equipment_name: String,
    pub priority: String,
    pub deadline: NaiveDateTime,
    pub responsible_person: String,
    pub work_type: String,
    pub abnormal_tags: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Object)]
pub struct ProcessOrderRequest {
    pub order_id: i64,
    pub current_version: i32,
    pub action: String,
    pub result: Option<String>,
    pub return_reason: Option<String>,
    pub correction_reason: Option<String>,
    pub audit_remark: Option<String>,
    pub has_evidence: Option<bool>,
    pub evidence_note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Object)]
pub struct BatchProcessRequest {
    pub actions: Vec<ProcessOrderRequest>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Object)]
pub struct BatchResultItem {
    pub order_id: i64,
    pub order_no: String,
    pub success: bool,
    pub message: String,
    pub error_code: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Object)]
pub struct BatchProcessResponse {
    pub total: i32,
    pub success_count: i32,
    pub failure_count: i32,
    pub results: Vec<BatchResultItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Object, FromRow)]
pub struct Attachment {
    pub id: i64,
    pub order_id: i64,
    pub file_name: String,
    pub file_path: String,
    pub file_size: i64,
    pub uploaded_by: String,
    pub uploaded_at: NaiveDateTime,
}

#[derive(Debug, Clone, Serialize, Deserialize, Object, FromRow)]
pub struct ProcessingRecord {
    pub id: i64,
    pub order_id: i64,
    pub order_version: i32,
    pub action: String,
    pub status_from: Option<String>,
    pub status_to: String,
    pub handler_role: String,
    pub handler_username: String,
    pub handler_name: String,
    pub result: Option<String>,
    pub return_reason: Option<String>,
    pub correction_reason: Option<String>,
    pub audit_remark: Option<String>,
    pub evidence_required: i32,
    pub has_evidence: i32,
    pub abnormal_reason: Option<String>,
    pub created_at: NaiveDateTime,
}

#[derive(Debug, Clone, Serialize, Deserialize, Object, FromRow)]
pub struct AuditRemark {
    pub id: i64,
    pub order_id: i64,
    pub record_id: i64,
    pub remark: String,
    pub created_by: String,
    pub created_at: NaiveDateTime,
}

#[derive(Debug, Clone, Serialize, Deserialize, Object, FromRow)]
pub struct AbnormalLog {
    pub id: i64,
    pub order_id: i64,
    pub record_id: Option<i64>,
    pub abnormal_type: String,
    pub description: String,
    pub evidence_data: Option<String>,
    pub detected_by: Option<String>,
    pub detected_at: NaiveDateTime,
    pub resolved: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, Object)]
pub struct OrderListQuery {
    pub page: Option<i32>,
    pub page_size: Option<i32>,
    pub status: Option<String>,
    pub priority: Option<String>,
    pub work_type: Option<String>,
    pub keyword: Option<String>,
    pub overdue_status: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Object)]
pub struct OrderListResponse {
    pub total: i64,
    pub page: i32,
    pub page_size: i32,
    pub items: Vec<OrderListItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Object)]
pub struct OrderListItem {
    #[oai(flatten)]
    pub base: InspectionOrder,
    pub overdue_status: String,
    pub overdue_days: i32,
    pub abnormal_tag_list: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub user_id: i64,
    pub username: String,
    pub role: String,
    pub name: String,
    pub exp: usize,
}
