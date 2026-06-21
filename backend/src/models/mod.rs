use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Serialize)]
pub struct LoginResponse {
    pub token: String,
    pub user: UserDTO,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct UserDTO {
    pub id: String,
    pub username: String,
    pub role: String,
    pub name: String,
    pub department: String,
}

#[derive(Debug, Deserialize)]
pub struct CreateBudgetAdjustmentRequest {
    pub title: String,
    pub department: String,
    pub original_budget: f64,
    pub adjusted_amount: f64,
    pub reason: String,
}

#[derive(Debug, Deserialize)]
pub struct UpdateBudgetAdjustmentRequest {
    pub title: Option<String>,
    pub department: Option<String>,
    pub original_budget: Option<f64>,
    pub adjusted_amount: Option<f64>,
    pub reason: Option<String>,
    pub due_date: Option<DateTime<Utc>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BudgetAdjustmentDTO {
    pub id: String,
    pub doc_no: String,
    pub title: String,
    pub department: String,
    pub original_budget: f64,
    pub adjusted_amount: f64,
    pub reason: String,
    pub status: String,
    pub warning_status: String,
    pub adjuster_id: Option<String>,
    pub adjuster_name: Option<String>,
    pub confirmer_id: Option<String>,
    pub confirmer_name: Option<String>,
    pub registrar_id: Option<String>,
    pub registrar_name: Option<String>,
    pub adjust_opinion: Option<String>,
    pub adjust_evidence: Option<String>,
    pub adjust_exception: Option<String>,
    pub dept_opinion: Option<String>,
    pub dept_evidence: Option<String>,
    pub dept_exception: Option<String>,
    pub register_opinion: Option<String>,
    pub register_evidence: Option<String>,
    pub register_exception: Option<String>,
    pub due_date: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
pub struct DocumentDetailDTO {
    pub id: String,
    pub doc_no: String,
    pub title: String,
    pub department: String,
    pub original_budget: f64,
    pub adjusted_amount: f64,
    pub reason: String,
    pub status: String,
    pub warning_status: String,
    pub adjuster_id: Option<String>,
    pub adjuster_name: Option<String>,
    pub confirmer_id: Option<String>,
    pub confirmer_name: Option<String>,
    pub registrar_id: Option<String>,
    pub registrar_name: Option<String>,
    pub adjust_opinion: Option<String>,
    pub adjust_evidence: Option<String>,
    pub adjust_exception: Option<String>,
    pub dept_opinion: Option<String>,
    pub dept_evidence: Option<String>,
    pub dept_exception: Option<String>,
    pub register_opinion: Option<String>,
    pub register_evidence: Option<String>,
    pub register_exception: Option<String>,
    pub due_date: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub attachments: Vec<crate::db::schema::Attachment>,
    pub audit_trails: Vec<crate::db::schema::AuditTrail>,
}

#[derive(Debug, Serialize)]
pub struct ApiResponse<T> {
    pub success: bool,
    pub data: Option<T>,
    pub message: Option<String>,
}

impl<T> ApiResponse<T> {
    pub fn ok(data: T) -> Self {
        Self {
            success: true,
            data: Some(data),
            message: None,
        }
    }

    pub fn error(msg: &str) -> Self {
        Self {
            success: false,
            data: None,
            message: Some(msg.to_string()),
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct DocumentQueryParams {
    pub statuses: Option<String>,
    pub department: Option<String>,
    pub keyword: Option<String>,
    pub warning: Option<String>,
    pub page: Option<u32>,
    pub page_size: Option<u32>,
}

#[derive(Debug, Serialize)]
pub struct PaginatedResponse<T> {
    pub items: Vec<T>,
    pub total: i64,
    pub page: u32,
    pub page_size: u32,
}

#[derive(Debug, Deserialize)]
pub struct AddAttachmentRequest {
    pub filename: String,
    pub file_url: String,
    pub file_type: String,
}

#[derive(Debug, Deserialize)]
pub struct AdjustRequest {
    pub opinion: String,
    pub evidence: Option<String>,
    pub exception: Option<String>,
    pub approve: bool,
}

#[derive(Debug, Deserialize)]
pub struct DeptConfirmRequest {
    pub opinion: String,
    pub evidence: Option<String>,
    pub exception: Option<String>,
    pub approve: bool,
}

#[derive(Debug, Deserialize)]
pub struct RegisterRequest {
    pub opinion: String,
    pub evidence: Option<String>,
    pub exception: Option<String>,
    pub approve: bool,
}

#[derive(Debug, Deserialize)]
pub struct CorrectRequest {
    pub action: String,
}

#[derive(Debug, Deserialize)]
pub struct BatchProcessRequest {
    pub ids: Vec<String>,
    pub action: String,
    pub opinion: Option<String>,
    pub evidence: Option<String>,
    pub exception: Option<String>,
    pub approve: Option<bool>,
}

#[derive(Debug, Serialize)]
pub struct BatchProcessResult {
    pub success_count: i32,
    pub failed: Vec<BatchFailedItem>,
}

#[derive(Debug, Serialize)]
pub struct BatchFailedItem {
    pub id: String,
    pub doc_no: String,
    pub reason: String,
}

#[derive(Debug, Serialize)]
pub struct StatsResponse {
    pub by_status: HashMap<String, i64>,
    pub by_warning: HashMap<String, i64>,
    pub by_department: HashMap<String, i64>,
    pub monthly_processed: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Claims {
    pub user_id: String,
    pub username: String,
    pub role: String,
    pub exp: usize,
}
