use rocket::form::FromForm;
use rocket::serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(crate = "rocket::serde")]
pub struct User {
    pub id: i64,
    pub username: String,
    pub password_hash: String,
    pub role: String,
    pub display_name: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(crate = "rocket::serde")]
pub struct Complaint {
    pub id: i64,
    pub complaint_no: String,
    pub title: String,
    pub status: String,
    pub assignee_id: Option<i64>,
    pub creator_id: i64,
    pub deadline: Option<String>,
    pub batch_no: Option<String>,
    pub source: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub is_overdue: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(crate = "rocket::serde")]
pub struct ComplaintHandling {
    pub id: i64,
    pub complaint_id: i64,
    pub complaint_type: Option<String>,
    pub complaint_content: Option<String>,
    pub occurrence_date: Option<String>,
    pub store_name: Option<String>,
    pub product_name: Option<String>,
    pub customer_name: Option<String>,
    pub customer_contact: Option<String>,
    pub handling_opinion: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(crate = "rocket::serde")]
pub struct CompensationRegistration {
    pub id: i64,
    pub complaint_id: i64,
    pub compensation_type: Option<String>,
    pub compensation_amount: Option<f64>,
    pub compensation_reason: Option<String>,
    pub approval_status: Option<String>,
    pub verifier: Option<String>,
    pub verified_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(crate = "rocket::serde")]
pub struct ReturnVisitClosure {
    pub id: i64,
    pub complaint_id: i64,
    pub visit_method: Option<String>,
    pub visit_result: Option<String>,
    pub customer_satisfaction: Option<String>,
    pub closure_evidence: Option<String>,
    pub visited_by: Option<String>,
    pub visited_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(crate = "rocket::serde")]
pub struct AuditTrail {
    pub id: i64,
    pub complaint_id: i64,
    pub operator_id: i64,
    pub action: String,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub opinion: Option<String>,
    pub audit_note: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(crate = "rocket::serde")]
pub struct Attachment {
    pub id: i64,
    pub complaint_id: i64,
    pub uploader_id: i64,
    pub file_name: String,
    pub file_path: String,
    pub file_type: Option<String>,
    pub file_size: Option<i64>,
    pub category: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(crate = "rocket::serde")]
pub struct ImportBatch {
    pub id: i64,
    pub batch_no: String,
    pub operator_id: i64,
    pub total_count: i64,
    pub passed_count: i64,
    pub failed_count: i64,
    pub source_file: Option<String>,
    pub status: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(crate = "rocket::serde")]
pub struct ImportError {
    pub id: i64,
    pub batch_id: i64,
    pub row_number: Option<i64>,
    pub field_name: Option<String>,
    pub error_type: String,
    pub error_detail: Option<String>,
    pub original_value: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(crate = "rocket::serde")]
pub struct AuthRequest {
    pub username: String,
    pub password: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(crate = "rocket::serde")]
pub struct AuthResponse {
    pub token: String,
    pub user: UserInfo,
}

#[derive(Debug, Clone, Serialize)]
#[serde(crate = "rocket::serde")]
pub struct UserInfo {
    pub id: i64,
    pub username: String,
    pub role: String,
    pub display_name: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(crate = "rocket::serde")]
pub struct ComplaintDetail {
    pub complaint: Complaint,
    pub handling: Option<ComplaintHandling>,
    pub compensation: Option<CompensationRegistration>,
    pub return_visit: Option<ReturnVisitClosure>,
    pub attachments: Vec<Attachment>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(crate = "rocket::serde")]
pub struct CreateComplaintRequest {
    pub title: String,
    pub deadline: Option<String>,
    pub batch_no: Option<String>,
    pub source: Option<String>,
    pub assignee_id: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(crate = "rocket::serde")]
pub struct UpdateComplaintRequest {
    pub title: Option<String>,
    pub deadline: Option<String>,
    pub batch_no: Option<String>,
    pub source: Option<String>,
    pub assignee_id: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(crate = "rocket::serde")]
pub struct UpdateHandlingRequest {
    pub complaint_type: Option<String>,
    pub complaint_content: Option<String>,
    pub occurrence_date: Option<String>,
    pub store_name: Option<String>,
    pub product_name: Option<String>,
    pub customer_name: Option<String>,
    pub customer_contact: Option<String>,
    pub handling_opinion: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(crate = "rocket::serde")]
pub struct UpdateCompensationRequest {
    pub compensation_type: Option<String>,
    pub compensation_amount: Option<f64>,
    pub compensation_reason: Option<String>,
    pub approval_status: Option<String>,
    pub verifier: Option<String>,
    pub verified_at: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(crate = "rocket::serde")]
pub struct UpdateReturnVisitRequest {
    pub visit_method: Option<String>,
    pub visit_result: Option<String>,
    pub customer_satisfaction: Option<String>,
    pub closure_evidence: Option<String>,
    pub visited_by: Option<String>,
    pub visited_at: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(crate = "rocket::serde")]
pub struct WorkflowActionRequest {
    pub opinion: Option<String>,
    pub audit_note: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(crate = "rocket::serde")]
pub struct CheckField {
    pub name: String,
    pub label: String,
    pub filled: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(crate = "rocket::serde")]
pub struct TriCheckSection {
    pub complete: bool,
    pub fields: Vec<CheckField>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(crate = "rocket::serde")]
pub struct TriCheckResult {
    pub complaint_handling: TriCheckSection,
    pub compensation_registration: TriCheckSection,
    pub return_visit_closure: TriCheckSection,
}

#[derive(Debug, Clone, Serialize)]
#[serde(crate = "rocket::serde")]
pub struct PaginatedResult<T> {
    pub items: Vec<T>,
    pub total: i64,
    pub page: i64,
    pub page_size: i64,
}

#[derive(Debug, Clone, FromForm)]
pub struct ComplaintQuery {
    pub status: Option<String>,
    pub assignee_id: Option<i64>,
    pub batch_no: Option<String>,
    pub date_from: Option<String>,
    pub date_to: Option<String>,
    pub page: Option<i64>,
    pub page_size: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(crate = "rocket::serde")]
pub struct FailureReasonItem {
    pub reason: String,
    pub count: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(crate = "rocket::serde")]
pub struct AttachmentStats {
    pub total: i64,
    pub total_size: i64,
    pub by_category: std::collections::HashMap<String, i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(crate = "rocket::serde")]
pub struct StatisticsResponse {
    pub total: i64,
    pub by_status: std::collections::HashMap<String, i64>,
    pub overdue_count: i64,
    pub return_rate: f64,
    pub failure_reasons: Vec<FailureReasonItem>,
    pub blocked_counts: std::collections::HashMap<String, i64>,
    pub attachment_stats: AttachmentStats,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(crate = "rocket::serde")]
pub struct ImportConfirmRequest {
    pub batch_id: i64,
}
