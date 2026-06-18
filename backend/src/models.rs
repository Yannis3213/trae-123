use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct User {
    pub id: String,
    pub username: String,
    #[serde(skip_serializing)]
    pub password_hash: String,
    pub real_name: String,
    pub role: String,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct MeterReplacementApplication {
    pub id: String,
    pub application_no: String,
    pub customer_name: String,
    pub customer_phone: String,
    pub customer_address: String,
    pub old_meter_no: String,
    pub new_meter_no: Option<String>,
    pub meter_type: String,
    pub replacement_reason: String,
    pub status: String,
    pub priority: String,
    pub deadline: String,
    pub is_overdue: i32,
    pub applicant_id: String,
    pub applicant_name: String,
    pub accepted_by: Option<String>,
    pub accepted_at: Option<String>,
    pub construction_team: Option<String>,
    pub construction_start_at: Option<String>,
    pub construction_finish_at: Option<String>,
    pub inspector: Option<String>,
    pub inspected_at: Option<String>,
    pub inspection_result: Option<String>,
    pub remark: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct OperationLog {
    pub id: String,
    pub application_id: String,
    pub operator_id: String,
    pub operator_name: String,
    pub operation_type: String,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub remark: Option<String>,
    pub exception_type: Option<String>,
    pub exception_reason: Option<String>,
    pub correction_content: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Notification {
    pub id: String,
    pub user_id: String,
    pub title: String,
    pub content: String,
    pub is_read: i32,
    pub related_application_id: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct LoginResponse {
    pub token: String,
    pub user: User,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ApiResponse<T> {
    pub success: bool,
    pub message: String,
    pub data: Option<T>,
    pub exception_type: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ListResponse<T> {
    pub items: Vec<T>,
    pub total: i64,
    pub page: i64,
    pub page_size: i64,
}

#[derive(Debug, Deserialize)]
pub struct ApplicationQueryParams {
    pub page: Option<i64>,
    pub page_size: Option<i64>,
    pub status: Option<String>,
    pub priority: Option<String>,
    pub keyword: Option<String>,
    pub is_overdue: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct AcceptApplicationRequest {
    pub operator_id: String,
    pub operator_name: String,
    pub remark: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct DispatchConstructionRequest {
    pub operator_id: String,
    pub operator_name: String,
    pub construction_team: String,
    pub new_meter_no: Option<String>,
    pub remark: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct StartConstructionRequest {
    pub operator_id: String,
    pub operator_name: String,
    pub remark: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct FinishConstructionRequest {
    pub operator_id: String,
    pub operator_name: String,
    pub new_meter_no: Option<String>,
    pub remark: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct InspectRequest {
    pub operator_id: String,
    pub operator_name: String,
    pub result: String,
    pub remark: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CorrectionRequest {
    pub operator_id: String,
    pub operator_name: String,
    pub correction_content: String,
    pub target_status: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ExceptionRequest {
    pub operator_id: String,
    pub operator_name: String,
    pub exception_type: String,
    pub exception_reason: String,
    pub remark: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct BatchActionRequest {
    pub ids: Vec<String>,
    pub operator_id: String,
    pub operator_name: String,
    pub action: String,
    pub construction_team: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct BatchResultItem {
    pub id: String,
    pub application_no: String,
    pub success: bool,
    pub error_type: Option<String>,
    pub error_message: Option<String>,
    pub log_id: Option<String>,
    pub batch_id: Option<String>,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub status_summary: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct BatchActionResponse {
    pub total: usize,
    pub success_count: usize,
    pub failed_count: usize,
    pub results: Vec<BatchResultItem>,
}

#[derive(Debug, Serialize)]
pub struct StatisticsData {
    pub total: i64,
    pub pending_accept: i64,
    pub accepted: i64,
    pub under_construction: i64,
    pub pending_inspection: i64,
    pub completed: i64,
    pub overdue: i64,
    pub urgent: i64,
}

pub fn status_to_text(status: &str) -> &str {
    match status {
        "pending_accept" => "待受理",
        "accepted" => "已受理",
        "under_construction" => "施工中",
        "pending_inspection" => "待验收",
        "completed" => "已完成",
        "rejected" => "已驳回",
        _ => "未知状态",
    }
}

pub fn priority_to_text(priority: &str) -> &str {
    match priority {
        "low" => "低",
        "normal" => "普通",
        "high" => "高",
        "urgent" => "紧急",
        _ => "普通",
    }
}

pub fn role_to_text(role: &str) -> &str {
    match role {
        "admin" => "管理员",
        "customer_service" => "客服专员",
        "construction" => "施工主管",
        "inspector" => "验收员",
        "operations" => "运营管理员",
        _ => "未知角色",
    }
}
