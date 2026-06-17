use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct User {
    pub id: i64,
    pub username: String,
    pub role: String,
    pub display_name: String,
}

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Serialize)]
pub struct LoginResponse {
    pub success: bool,
    pub user: Option<User>,
    pub message: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PartsOrder {
    pub id: String,
    pub order_no: String,
    pub title: String,
    pub description: Option<String>,
    pub status: String,
    pub current_handler: String,
    pub owner: String,
    pub version: i64,
    pub priority: String,
    pub warning_level: String,
    pub deadline: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub customer_name: Option<String>,
    pub service_address: Option<String>,
    pub device_model: Option<String>,
    pub parts_name: Option<String>,
    pub parts_quantity: i64,
    pub repair_note: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CreatePartsOrderRequest {
    pub title: String,
    pub description: Option<String>,
    pub customer_name: Option<String>,
    pub service_address: Option<String>,
    pub device_model: Option<String>,
    pub parts_name: Option<String>,
    pub parts_quantity: Option<i64>,
    pub repair_note: Option<String>,
    pub priority: Option<String>,
    pub deadline: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdatePartsOrderRequest {
    pub title: Option<String>,
    pub description: Option<String>,
    pub customer_name: Option<String>,
    pub service_address: Option<String>,
    pub device_model: Option<String>,
    pub parts_name: Option<String>,
    pub parts_quantity: Option<i64>,
    pub repair_note: Option<String>,
    pub priority: Option<String>,
    pub warning_level: Option<String>,
    pub deadline: Option<String>,
    pub current_handler: Option<String>,
    pub remark: Option<String>,
    pub version: i64,
}

#[derive(Debug, Deserialize)]
pub struct UpdateStatusRequest {
    pub action: String,
    pub remark: Option<String>,
    pub version: i64,
}

#[derive(Debug, Deserialize)]
pub struct BatchProcessItem {
    pub id: String,
    pub version: i64,
}

#[derive(Debug, Deserialize)]
pub struct BatchProcessRequest {
    pub items: Vec<BatchProcessItem>,
    pub action: String,
    pub remark: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct BatchResultItem {
    pub id: String,
    pub order_no: String,
    pub success: bool,
    pub reason: Option<String>,
    pub reason_code: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct BatchProcessResponse {
    pub total: usize,
    pub success_count: usize,
    pub failed_count: usize,
    pub results: Vec<BatchResultItem>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AuditTrail {
    pub id: i64,
    pub parts_order_id: String,
    pub action: String,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub operator: String,
    pub operator_role: String,
    pub remark: Option<String>,
    pub version: i64,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Evidence {
    pub id: i64,
    pub parts_order_id: String,
    pub evidence_type: String,
    pub title: String,
    pub description: Option<String>,
    pub url: Option<String>,
    pub uploaded_by: String,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct OperationOutcome {
    pub id: i64,
    pub parts_order_id: String,
    pub order_no: Option<String>,
    pub operation_type: String,
    pub success: bool,
    pub reason_code: Option<String>,
    pub reason: Option<String>,
    pub operator: String,
    pub operator_role: String,
    pub version_submitted: Option<i64>,
    pub version_current: Option<i64>,
    pub audit_trail_id: Option<i64>,
    pub batch_id: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LatestOutcomeSummary {
    pub parts_order_id: String,
    pub order_no: Option<String>,
    pub last_failure_code: Option<String>,
    pub last_failure_reason: Option<String>,
    pub last_failure_at: Option<String>,
    pub last_failure_operator: Option<String>,
    pub last_failure_operation: Option<String>,
    pub last_batch_id: Option<String>,
    pub latest_success_at: Option<String>,
    pub total_count: i64,
    pub success_count: i64,
    pub failure_count: i64,
}

#[derive(Debug, Deserialize)]
pub struct OutcomeSummaryRequest {
    pub ids: Vec<String>,
}

pub const OUTCOME_REASON_LABELS: &[(&str, &str)] = &[
    ("evidence_insufficient", "证据不足"),
    ("permission_denied", "越权操作"),
    ("version_conflict", "旧版本冲突"),
    ("status_conflict", "状态冲突"),
    ("not_found", "单据不存在"),
    ("db_error", "数据库错误"),
    ("invalid_action", "无效操作"),
];
#[derive(Debug, Deserialize)]
pub struct CreateEvidenceRequest {
    pub parts_order_id: String,
    pub evidence_type: String,
    pub title: String,
    pub description: Option<String>,
    pub url: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct QueueItem {
    pub id: String,
    pub order_no: String,
    pub title: String,
    pub status: String,
    pub current_handler: String,
    pub owner: String,
    pub warning_level: String,
    pub priority: String,
    pub deadline: Option<String>,
    pub customer_name: Option<String>,
    pub parts_name: Option<String>,
    pub overdue_days: i64,
}

#[derive(Debug, Serialize)]
pub struct ApiResponse<T: Serialize> {
    pub success: bool,
    pub data: Option<T>,
    pub message: String,
}

impl<T: Serialize> ApiResponse<T> {
    pub fn ok(data: T) -> Self {
        ApiResponse {
            success: true,
            data: Some(data),
            message: "".to_string(),
        }
    }

    pub fn error(message: &str) -> Self
    where
        T: Default,
    {
        ApiResponse {
            success: false,
            data: None,
            message: message.to_string(),
        }
    }
}
