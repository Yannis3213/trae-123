use serde::{Deserialize, Serialize};
use chrono::NaiveDateTime;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: i64,
    pub username: String,
    pub password: String,
    pub role: String,
    pub name: String,
    pub created_at: NaiveDateTime,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserResponse {
    pub id: i64,
    pub username: String,
    pub role: String,
    pub name: String,
}

impl From<User> for UserResponse {
    fn from(u: User) -> Self {
        Self {
            id: u.id,
            username: u.username,
            role: u.role,
            name: u.name,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReturnOrder {
    pub id: i64,
    pub order_no: String,
    pub customer_name: String,
    pub product_name: String,
    pub amount: f64,
    pub priority: String,
    pub status: String,
    pub current_handler: String,
    pub assignee: Option<String>,
    pub due_time: NaiveDateTime,
    pub return_application: bool,
    pub quality_inspection: bool,
    pub refund_confirmation: bool,
    pub return_reason: Option<String>,
    pub processing_result: Option<String>,
    pub exception_tag: Option<String>,
    pub version: i32,
    pub created_at: NaiveDateTime,
    pub updated_at: NaiveDateTime,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Attachment {
    pub id: i64,
    pub order_id: i64,
    pub file_name: String,
    pub file_url: String,
    pub uploaded_by: String,
    pub uploaded_at: NaiveDateTime,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessingLog {
    pub id: i64,
    pub order_id: i64,
    pub operator: String,
    pub action: String,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub remark: Option<String>,
    pub audit_note_id: Option<i64>,
    pub created_at: NaiveDateTime,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditNote {
    pub id: i64,
    pub order_id: i64,
    pub operator: String,
    pub content: String,
    pub created_at: NaiveDateTime,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExceptionReason {
    pub id: i64,
    pub order_id: i64,
    pub reason_type: String,
    pub description: String,
    pub reported_by: String,
    pub created_at: NaiveDateTime,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoginResponse {
    pub token: String,
    pub user: UserResponse,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateOrderRequest {
    pub order_no: String,
    pub customer_name: String,
    pub product_name: String,
    pub amount: f64,
    pub priority: String,
    pub due_time: String,
    pub return_reason: Option<String>,
    pub return_application: Option<bool>,
    pub quality_inspection: Option<bool>,
    pub refund_confirmation: Option<bool>,
    pub exception_tag: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateStatusRequest {
    pub target_status: String,
    pub assignee: Option<String>,
    pub remark: Option<String>,
    pub return_application: Option<bool>,
    pub quality_inspection: Option<bool>,
    pub refund_confirmation: Option<bool>,
    pub processing_result: Option<String>,
    pub version: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditRequest {
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AttachmentRequest {
    pub file_name: String,
    pub file_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NoteRequest {
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExceptionRequest {
    pub reason_type: String,
    pub description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchOperationItem {
    pub order_id: i64,
    pub target_status: String,
    pub assignee: Option<String>,
    pub remark: Option<String>,
    pub version: i32,
    pub processing_result: Option<String>,
    pub return_application: Option<bool>,
    pub quality_inspection: Option<bool>,
    pub refund_confirmation: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateEvidenceRequest {
    pub return_application: Option<bool>,
    pub quality_inspection: Option<bool>,
    pub refund_confirmation: Option<bool>,
    pub version: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchRequest {
    pub operations: Vec<BatchOperationItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchResultItem {
    pub order_id: i64,
    pub success: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NoteWithLogResponse {
    pub note: AuditNote,
    pub log_id: i64,
    pub log_success: bool,
    pub shared_created_at: NaiveDateTime,
    pub trace_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrderDetailResponse {
    #[serde(flatten)]
    pub order: ReturnOrder,
    pub attachments: Vec<Attachment>,
    pub logs: Vec<ProcessingLog>,
    pub audit_notes: Vec<AuditNote>,
    pub exceptions: Vec<ExceptionReason>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatisticsResponse {
    pub by_status: std::collections::HashMap<String, i64>,
    pub by_role: std::collections::HashMap<String, i64>,
    pub by_warning: std::collections::HashMap<String, i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiResponse<T> {
    pub code: i32,
    pub message: String,
    pub data: Option<T>,
}

impl<T> ApiResponse<T> {
    pub fn success(data: T) -> Self {
        Self {
            code: 0,
            message: "success".to_string(),
            data: Some(data),
        }
    }

    pub fn success_no_data() -> Self {
        Self {
            code: 0,
            message: "success".to_string(),
            data: None,
        }
    }

    pub fn error(message: &str) -> Self {
        Self {
            code: -1,
            message: message.to_string(),
            data: None,
        }
    }
}
