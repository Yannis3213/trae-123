use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct User {
    pub id: String,
    pub username: String,
    pub password_hash: String,
    pub role: String,
    pub name: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum UserRole {
    Registrar,
    Auditor,
    Reviewer,
}

impl UserRole {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "registrar" => Some(UserRole::Registrar),
            "auditor" => Some(UserRole::Auditor),
            "reviewer" => Some(UserRole::Reviewer),
            _ => None,
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            UserRole::Registrar => "registrar",
            UserRole::Auditor => "auditor",
            UserRole::Reviewer => "reviewer",
        }
    }

    pub fn display_name(&self) -> &'static str {
        match self {
            UserRole::Registrar => "应收确权登记员",
            UserRole::Auditor => "应收确权审核主管",
            UserRole::Reviewer => "供应链金融平台复核负责人",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum ReceivableStatus {
    PendingCorrection,
    UnderReview,
    Completed,
}

impl ReceivableStatus {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "pending_correction" => Some(ReceivableStatus::PendingCorrection),
            "under_review" => Some(ReceivableStatus::UnderReview),
            "completed" => Some(ReceivableStatus::Completed),
            _ => None,
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            ReceivableStatus::PendingCorrection => "pending_correction",
            ReceivableStatus::UnderReview => "under_review",
            ReceivableStatus::Completed => "completed",
        }
    }

    pub fn display_name(&self) -> &'static str {
        match self {
            ReceivableStatus::PendingCorrection => "待补正",
            ReceivableStatus::UnderReview => "复核中",
            ReceivableStatus::Completed => "办结",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct Receivable {
    pub id: String,
    pub receivable_no: String,
    pub customer_name: String,
    pub customer_id: String,
    pub amount: f64,
    pub currency: String,
    pub due_date: String,
    pub contract_no: String,
    pub invoice_no: String,
    pub status: String,
    pub current_handler: String,
    pub version: i32,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub remark: Option<String>,
    pub correction_reason: Option<String>,
    pub receivable_type: String,
    pub business_unit: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct AuditTrail {
    pub id: String,
    pub receivable_id: String,
    pub action: String,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub operator_id: String,
    pub operator_name: String,
    pub operator_role: String,
    pub remark: Option<String>,
    pub created_at: DateTime<Utc>,
    pub batch_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct BatchImport {
    pub id: String,
    pub batch_no: String,
    pub operator_id: String,
    pub operator_name: String,
    pub total_count: i32,
    pub success_count: i32,
    pub fail_count: i32,
    pub created_at: DateTime<Utc>,
    pub file_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct BatchItem {
    pub id: String,
    pub batch_id: String,
    pub row_index: i32,
    pub receivable_id: Option<String>,
    pub status: String,
    pub error_message: Option<String>,
    pub raw_data: String,
    pub created_at: DateTime<Utc>,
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
    pub name: String,
    pub role: String,
    pub role_display: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaginationQuery {
    pub page: Option<i32>,
    pub page_size: Option<i32>,
    pub status: Option<String>,
    pub keyword: Option<String>,
    pub customer_name: Option<String>,
    pub receivable_type: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaginatedResponse<T> {
    pub items: Vec<T>,
    pub total: i64,
    pub page: i32,
    pub page_size: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatusUpdateRequest {
    pub status: String,
    pub remark: Option<String>,
    pub correction_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatisticsResponse {
    pub total_count: i64,
    pub pending_correction_count: i64,
    pub under_review_count: i64,
    pub completed_count: i64,
    pub total_amount: f64,
    pub pending_correction_amount: f64,
    pub under_review_amount: f64,
    pub completed_amount: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportRequest {
    pub items: Vec<BatchImportItem>,
    pub file_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportItem {
    pub receivable_no: Option<String>,
    pub customer_name: String,
    pub customer_id: Option<String>,
    pub amount: f64,
    pub currency: Option<String>,
    pub due_date: String,
    pub contract_no: Option<String>,
    pub invoice_no: Option<String>,
    pub receivable_type: Option<String>,
    pub business_unit: Option<String>,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchStatusUpdateRequest {
    pub ids: Vec<String>,
    pub status: String,
    pub remark: Option<String>,
    pub correction_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchStatusUpdateResponse {
    pub success_count: i32,
    pub failed_count: i32,
    pub failed_items: Vec<BatchStatusUpdateFailedItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchStatusUpdateFailedItem {
    pub id: String,
    pub receivable_no: Option<String>,
    pub customer_name: Option<String>,
    pub error: String,
    pub error_code: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PermissionInfoResponse {
    pub viewable_statuses: Vec<String>,
    pub allowed_actions: Vec<StatusTransitionInfo>,
    pub can_create: bool,
    pub can_batch_import: bool,
    pub can_batch_update: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatusTransitionInfo {
    pub from_status: String,
    pub to_status: String,
    pub action_name: String,
}
