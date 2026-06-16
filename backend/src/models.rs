use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub enum UserRole {
    #[serde(rename = "inquiry_registrar")]
    InquiryRegistrar,
    #[serde(rename = "inquiry_supervisor")]
    InquirySupervisor,
    #[serde(rename = "b2b_reviewer")]
    B2bReviewer,
}

impl std::fmt::Display for UserRole {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            UserRole::InquiryRegistrar => write!(f, "inquiry_registrar"),
            UserRole::InquirySupervisor => write!(f, "inquiry_supervisor"),
            UserRole::B2bReviewer => write!(f, "b2b_reviewer"),
        }
    }
}

impl From<&str> for UserRole {
    fn from(s: &str) -> Self {
        match s {
            "inquiry_registrar" => UserRole::InquiryRegistrar,
            "inquiry_supervisor" => UserRole::InquirySupervisor,
            "b2b_reviewer" => UserRole::B2bReviewer,
            _ => UserRole::InquiryRegistrar,
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct User {
    pub id: i64,
    pub username: String,
    pub name: String,
    pub role: String,
    pub role_name: String,
    #[serde(skip_serializing)]
    pub password_hash: String,
    pub created_at: DateTime<Utc>,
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

#[derive(Debug, Serialize, Deserialize, Clone)]
pub enum OrderStatus {
    #[serde(rename = "pending_review")]
    PendingReview,
    #[serde(rename = "correction")]
    Correction,
    #[serde(rename = "handling")]
    Handling,
    #[serde(rename = "review")]
    Review,
    #[serde(rename = "archived")]
    Archived,
    #[serde(rename = "returned")]
    Returned,
}

impl std::fmt::Display for OrderStatus {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            OrderStatus::PendingReview => write!(f, "pending_review"),
            OrderStatus::Correction => write!(f, "correction"),
            OrderStatus::Handling => write!(f, "handling"),
            OrderStatus::Review => write!(f, "review"),
            OrderStatus::Archived => write!(f, "archived"),
            OrderStatus::Returned => write!(f, "returned"),
        }
    }
}

impl From<&str> for OrderStatus {
    fn from(s: &str) -> Self {
        match s {
            "pending_review" => OrderStatus::PendingReview,
            "correction" => OrderStatus::Correction,
            "handling" => OrderStatus::Handling,
            "review" => OrderStatus::Review,
            "archived" => OrderStatus::Archived,
            "returned" => OrderStatus::Returned,
            _ => OrderStatus::PendingReview,
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct InquiryOrder {
    pub id: i64,
    pub order_no: String,
    pub supplier_name: String,
    pub product_name: String,
    pub quantity: i64,
    pub unit_price: f64,
    pub total_amount: f64,
    pub contact_person: Option<String>,
    pub contact_phone: Option<String>,
    pub remark: Option<String>,
    pub status: String,
    pub status_name: String,
    pub current_role: String,
    pub current_role_name: String,
    pub deadline: DateTime<Utc>,
    pub created_by: i64,
    pub created_by_name: Option<String>,
    pub handled_by: Option<i64>,
    pub handled_by_name: Option<String>,
    pub reviewed_by: Option<i64>,
    pub reviewed_by_name: Option<String>,
    pub correction_remark: Option<String>,
    pub return_reason: Option<String>,
    pub evidence_files: Option<String>,
    pub version: i64,
    pub is_overdue: bool,
    pub is_expiring: bool,
    pub exception_types: Vec<String>,
    #[serde(default)]
    pub allowed_actions: Vec<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CreateOrderRequest {
    pub supplier_name: String,
    pub product_name: String,
    pub quantity: i64,
    pub unit_price: f64,
    pub contact_person: Option<String>,
    pub contact_phone: Option<String>,
    pub remark: Option<String>,
    pub deadline_days: Option<i64>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CorrectOrderRequest {
    pub supplier_name: Option<String>,
    pub product_name: Option<String>,
    pub quantity: Option<i64>,
    pub unit_price: Option<f64>,
    pub contact_person: Option<String>,
    pub contact_phone: Option<String>,
    pub remark: Option<String>,
    pub evidence_files: Option<String>,
    pub version: i64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct HandleOrderRequest {
    pub remark: Option<String>,
    pub evidence_files: Option<String>,
    pub version: i64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ReviewOrderRequest {
    pub passed: bool,
    pub remark: Option<String>,
    pub evidence_files: Option<String>,
    pub version: i64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ReturnOrderRequest {
    pub reason: String,
    pub version: i64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchHandleRequest {
    pub ids: Vec<i64>,
    pub action: String,
    pub remark: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchHandleResult {
    pub success_ids: Vec<i64>,
    pub failed_ids: Vec<BatchFailedItem>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchFailedItem {
    pub id: i64,
    pub reason: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct StatusHistory {
    pub id: i64,
    pub order_id: i64,
    pub from_status: String,
    pub from_status_name: String,
    pub to_status: String,
    pub to_status_name: String,
    pub operator_id: i64,
    pub operator_role: String,
    pub operator_role_name: String,
    pub operator_name: String,
    pub action: String,
    pub action_name: String,
    pub remark: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub enum ExceptionType {
    #[serde(rename = "missing_materials")]
    MissingMaterials,
    #[serde(rename = "overdue")]
    Overdue,
    #[serde(rename = "returned")]
    Returned,
    #[serde(rename = "concurrent_conflict")]
    ConcurrentConflict,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct InquiryException {
    pub id: i64,
    pub order_id: i64,
    pub exception_type: String,
    pub exception_type_name: String,
    pub description: String,
    pub resolved: bool,
    pub resolved_at: Option<DateTime<Utc>>,
    pub resolver_id: Option<i64>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AuditTrail {
    pub id: i64,
    pub user_id: i64,
    pub user_role: String,
    pub user_role_name: String,
    pub user_name: String,
    pub action: String,
    pub action_name: String,
    pub target_type: String,
    pub target_id: i64,
    pub detail: Option<String>,
    pub ip_address: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ListQuery {
    pub page: Option<u32>,
    pub page_size: Option<u32>,
    pub status: Option<String>,
    pub exception_type: Option<String>,
    pub keyword: Option<String>,
    pub date_from: Option<String>,
    pub date_to: Option<String>,
    pub group_by: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct PaginatedResponse<T> {
    pub items: Vec<T>,
    pub total: i64,
    pub page: u32,
    pub page_size: u32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DashboardStats {
    pub total_count: i64,
    pub pending_count: i64,
    pub handling_count: i64,
    pub review_count: i64,
    pub archived_count: i64,
    pub overdue_count: i64,
    pub expiring_count: i64,
    pub exception_count: i64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ApiResponse<T> {
    pub code: i32,
    pub message: String,
    pub data: Option<T>,
}

impl<T> ApiResponse<T> {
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

pub fn get_role_name(role: &str) -> &str {
    match role {
        "inquiry_registrar" => "询价登记员",
        "inquiry_supervisor" => "询价审核主管",
        "b2b_reviewer" => "B2B批发平台复核负责人",
        _ => "未知角色",
    }
}

pub fn get_status_name(status: &str) -> &str {
    match status {
        "pending_review" => "待审核",
        "correction" => "补正中",
        "handling" => "办理中",
        "review" => "复核中",
        "archived" => "已归档",
        "returned" => "已退回",
        _ => "未知状态",
    }
}

pub fn get_exception_type_name(etype: &str) -> &str {
    match etype {
        "missing_materials" => "缺材料",
        "overdue" => "逾期",
        "returned" => "退回",
        "concurrent_conflict" => "并发冲突",
        _ => "未知异常",
    }
}

pub fn get_action_name(action: &str) -> &str {
    match action {
        "create" => "创建询价单",
        "submit" => "提交审核",
        "correct" => "补正询价单",
        "handle" => "办理询价单",
        "review_pass" => "复核通过",
        "review_reject" => "复核退回",
        "archive" => "归档",
        "return" => "退回补正",
        "batch_handle" => "批量办理",
        "batch_review" => "批量复核",
        "batch_success" => "批量操作成功",
        "batch_failed" => "批量操作失败",
        "batch_forbidden" => "批量越权拦截",
        "login" => "登录",
        "forbidden_access" => "越权访问拦截",
        _ => action,
    }
}

pub fn get_allowed_actions(status: &str, role: &str) -> Vec<String> {
    let mut actions = vec!["view".to_string()];
    match role {
        "inquiry_registrar" => {
            if status == "pending_review" || status == "correction" || status == "returned" {
                actions.push("correct".to_string());
            }
        }
        "inquiry_supervisor" => {
            if status == "handling" {
                actions.push("handle".to_string());
                actions.push("return".to_string());
            }
        }
        "b2b_reviewer" => {
            if status == "review" {
                actions.push("review_pass".to_string());
                actions.push("review_reject".to_string());
                actions.push("return".to_string());
            }
        }
        _ => {}
    }
    actions
}
