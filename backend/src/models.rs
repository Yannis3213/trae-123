use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiResponse<T> {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ok: Option<T>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub err: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub err_code: Option<String>,
}

impl<T> ApiResponse<T> {
    pub fn success(data: T) -> Self {
        ApiResponse { ok: Some(data), err: None, err_code: None }
    }
    pub fn error(msg: String, code: Option<String>) -> Self {
        ApiResponse { ok: None, err: Some(msg), err_code: code }
    }
}

pub const ERR_MISSING_EVIDENCE: &str = "MISSING_EVIDENCE";
pub const ERR_UNAUTHORIZED: &str = "UNAUTHORIZED";
pub const ERR_VERSION_CONFLICT: &str = "VERSION_CONFLICT";
pub const ERR_STATUS_CONFLICT: &str = "STATUS_CONFLICT";
pub const ERR_NOT_FOUND: &str = "NOT_FOUND";
pub const ERR_INVALID_INPUT: &str = "INVALID_INPUT";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: String,
    pub username: String,
    pub password: String,
    pub display_name: String,
    pub role: String,
    pub store_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Requisition {
    pub id: String,
    pub title: String,
    pub store_name: String,
    pub responsible_person: String,
    pub responsible_person_id: String,
    pub priority: String,
    pub deadline: String,
    pub status: String,
    pub stage: String,
    pub inspection_category: String,
    pub inspection_items: String,
    pub rectification_items: String,
    pub review_items: String,
    pub evidence_urls: String,
    pub rejection_reason: Option<String>,
    pub version: i32,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OperationLog {
    pub id: String,
    pub requisition_id: String,
    pub action: String,
    pub operator: String,
    pub operator_role: String,
    pub detail: String,
    pub created_at: String,
    pub version: Option<i32>,
    pub err_code: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateRequisitionInput {
    pub title: String,
    pub store_name: String,
    pub responsible_person: String,
    pub responsible_person_id: String,
    pub priority: String,
    pub deadline: String,
    pub inspection_category: String,
    pub inspection_items: String,
    pub rectification_items: String,
    pub review_items: String,
    pub evidence_urls: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateRequisitionInput {
    pub title: Option<String>,
    pub store_name: Option<String>,
    pub responsible_person: Option<String>,
    pub responsible_person_id: Option<String>,
    pub priority: Option<String>,
    pub deadline: Option<String>,
    pub inspection_category: Option<String>,
    pub inspection_items: Option<String>,
    pub rectification_items: Option<String>,
    pub review_items: Option<String>,
    pub evidence_urls: Option<String>,
    pub version: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatusChangeInput {
    pub action: String,
    pub reason: Option<String>,
    pub operator_id: String,
    pub operator_name: String,
    pub operator_role: String,
    pub version: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchItemInput {
    pub id: String,
    pub version: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchActionInput {
    pub items: Vec<BatchItemInput>,
    pub action: String,
    pub operator_id: String,
    pub operator_name: String,
    pub operator_role: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchResult {
    pub success_ids: Vec<String>,
    pub failed: Vec<BatchFailure>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchFailure {
    pub requisition_id: String,
    pub reason: String,
    pub err_code: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoginInput {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoginResponse {
    pub user: User,
    pub token: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RequisitionFilter {
    pub status: Option<String>,
    pub stage: Option<String>,
    pub responsible_person: Option<String>,
    pub priority: Option<String>,
    pub deadline_from: Option<String>,
    pub deadline_to: Option<String>,
    pub store_name: Option<String>,
    pub keyword: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatsResponse {
    pub total: i64,
    pub by_status: std::collections::HashMap<String, i64>,
    pub by_stage: std::collections::HashMap<String, i64>,
    pub by_priority: std::collections::HashMap<String, i64>,
    pub overdue_count: i64,
    pub near_due_count: i64,
    pub normal_count: i64,
}
