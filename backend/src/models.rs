use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Application {
    pub id: String,
    pub employee_name: String,
    pub employee_id: String,
    pub department: String,
    pub position: String,
    pub hire_date: String,
    pub probation_end_date: String,
    pub status: String,
    pub priority: String,
    pub current_handler: String,
    pub current_handler_role: String,
    pub responsible_person: String,
    pub version: i32,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub exception_tags: Vec<String>,
    #[serde(default)]
    pub is_overdue: bool,
    #[serde(default)]
    pub days_to_end: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Attachment {
    pub id: String,
    pub application_id: String,
    pub file_name: String,
    pub file_type: String,
    pub uploaded_by: String,
    pub uploaded_at: String,
    pub category: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProcessingRecord {
    pub id: String,
    pub application_id: String,
    pub action: String,
    pub handler: String,
    pub handler_role: String,
    pub comment: String,
    pub created_at: String,
    #[serde(default)]
    pub failure_type: String,
    #[serde(default)]
    pub requested_version: i32,
    #[serde(default)]
    pub current_version: i32,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AuditNote {
    pub id: String,
    pub application_id: String,
    pub note: String,
    pub created_by: String,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ExceptionReason {
    pub id: String,
    pub application_id: String,
    pub reason_type: String,
    pub description: String,
    pub created_by: String,
    pub created_at: String,
    pub resolved: i32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ApplicationDetail {
    #[serde(flatten)]
    pub application: Application,
    pub attachments: Vec<Attachment>,
    pub processing_records: Vec<ProcessingRecord>,
    pub audit_notes: Vec<AuditNote>,
    pub exception_reasons: Vec<ExceptionReason>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct WarningItem {
    #[serde(flatten)]
    pub application: Application,
    pub warning_level: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CreateApplicationRequest {
    pub employee_name: String,
    pub employee_id: String,
    pub department: String,
    pub position: String,
    pub hire_date: String,
    pub probation_end_date: String,
    pub priority: Option<String>,
    pub responsible_person: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct UpdateApplicationRequest {
    pub employee_name: Option<String>,
    pub employee_id: Option<String>,
    pub department: Option<String>,
    pub position: Option<String>,
    pub hire_date: Option<String>,
    pub probation_end_date: Option<String>,
    pub status: Option<String>,
    pub priority: Option<String>,
    pub current_handler: Option<String>,
    pub current_handler_role: Option<String>,
    pub responsible_person: Option<String>,
    pub version: i32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ProcessRequest {
    pub action: String,
    pub role: String,
    pub handler: String,
    pub comment: String,
    pub version: i32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ProcessResponse {
    pub success: bool,
    pub message: String,
    pub application: Option<Application>,
    #[serde(default)]
    pub failure_type: String,
    pub requested_version: i32,
    #[serde(default)]
    pub current_version: i32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchProcessItem {
    pub application_id: String,
    pub version: i32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchProcessRequest {
    pub items: Vec<BatchProcessItem>,
    pub action: String,
    pub role: String,
    pub handler: String,
    pub comment: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchProcessItemResult {
    pub application_id: String,
    pub employee_name: String,
    pub success: bool,
    pub message: String,
    #[serde(default)]
    pub failure_type: String,
    pub requested_version: i32,
    #[serde(default)]
    pub current_version: i32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchProcessResponse {
    pub results: Vec<BatchProcessItemResult>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StatsResponse {
    pub total: i64,
    pub pending_review: i64,
    pub approved: i64,
    pub synchronized: i64,
    pub returned: i64,
    pub overdue: i64,
    pub missing_materials: i64,
    pub failed_overdue_advances: i64,
    pub unauthorized_attempts: i64,
    pub impersonation_attempts: i64,
    pub version_conflicts: i64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AddAttachmentRequest {
    pub application_id: String,
    pub file_name: String,
    pub file_type: String,
    pub category: String,
    pub uploaded_by: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AddAuditNoteRequest {
    pub application_id: String,
    pub note: String,
    pub created_by: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AddExceptionReasonRequest {
    pub application_id: String,
    pub reason_type: String,
    pub description: String,
    pub created_by: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RoleInfo {
    pub key: String,
    pub label: String,
    pub users: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ListQuery {
    pub status: Option<String>,
    pub role: Option<String>,
    pub keyword: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct WarningQuery {
    pub role: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StatsQuery {
    pub role: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ListResponse {
    pub data: Vec<Application>,
    pub total: i64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct WarningListResponse {
    pub data: Vec<WarningItem>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ErrorResponse {
    pub error: String,
    pub code: String,
}
