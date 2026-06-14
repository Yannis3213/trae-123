use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

pub const ROLE_CLERK: &str = "clerk";
pub const ROLE_SUPERVISOR: &str = "supervisor";
pub const ROLE_REVIEWER: &str = "reviewer";

pub const STATUS_PENDING: &str = "pending";
pub const STATUS_TRANSFERRED: &str = "transferred";
pub const STATUS_VISITED: &str = "visited";
pub const STATUS_RETURNED: &str = "returned";
pub const STATUS_OVERDUE: &str = "overdue";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: i64,
    pub username: String,
    pub password: String,
    pub role: String,
    pub real_name: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserInfo {
    pub id: i64,
    pub username: String,
    pub role: String,
    pub real_name: String,
    pub created_at: DateTime<Utc>,
}

impl From<User> for UserInfo {
    fn from(u: User) -> Self {
        UserInfo {
            id: u.id,
            username: u.username,
            role: u.role,
            real_name: u.real_name,
            created_at: u.created_at,
        }
    }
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
pub struct Claims {
    pub sub: String,
    pub user_id: i64,
    pub username: String,
    pub role: String,
    pub real_name: String,
    pub exp: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LitigationMaterial {
    pub id: i64,
    pub case_no: String,
    pub title: String,
    pub plaintiff: String,
    pub defendant: String,
    pub brief: String,
    pub status: String,
    pub created_by: i64,
    pub created_by_name: Option<String>,
    pub current_handler: Option<i64>,
    pub current_handler_name: Option<String>,
    pub version: i32,
    pub batch_no: Option<String>,
    pub import_source: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub deadline: Option<DateTime<Utc>>,
    pub is_overdue: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateMaterialRequest {
    pub case_no: String,
    pub title: String,
    pub plaintiff: String,
    pub defendant: String,
    pub brief: String,
    pub deadline: Option<DateTime<Utc>>,
    pub evidence_list: Option<Vec<EvidenceItemRequest>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssignRequest {
    pub handler_id: i64,
    pub version: i32,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransferRequest {
    pub version: i32,
    pub remark: Option<String>,
    pub evidence_list: Option<Vec<EvidenceItemRequest>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReturnRequest {
    pub version: i32,
    pub remark: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReviewRequest {
    pub version: i32,
    pub remark: Option<String>,
    pub court: Option<String>,
    pub filing_date: Option<DateTime<Utc>>,
    pub judge: Option<String>,
    pub progress: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SupplementRequest {
    pub version: i32,
    pub title: Option<String>,
    pub plaintiff: Option<String>,
    pub defendant: Option<String>,
    pub brief: Option<String>,
    pub deadline: Option<DateTime<Utc>>,
    pub evidence_list: Option<Vec<EvidenceItemRequest>>,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Attachment {
    pub id: i64,
    pub material_id: i64,
    pub r#type: String,
    pub name: String,
    pub path: String,
    pub uploaded_by: i64,
    pub uploaded_by_name: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UploadAttachmentRequest {
    pub r#type: String,
    pub name: String,
    pub path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvidenceItem {
    pub id: i64,
    pub material_id: i64,
    pub name: String,
    pub required: bool,
    pub provided: bool,
    pub verified: bool,
    pub remark: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvidenceItemRequest {
    pub id: Option<i64>,
    pub name: String,
    pub required: bool,
    pub provided: bool,
    pub verified: bool,
    pub remark: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CaseTracking {
    pub id: i64,
    pub material_id: i64,
    pub court: String,
    pub filing_date: Option<DateTime<Utc>>,
    pub judge: String,
    pub progress: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessingRecord {
    pub id: i64,
    pub material_id: i64,
    pub operator_id: i64,
    pub operator_name: String,
    pub from_status: String,
    pub to_status: String,
    pub action: String,
    pub remark: String,
    pub version: i32,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditNote {
    pub id: i64,
    pub material_id: i64,
    pub operator_id: i64,
    pub operator_name: String,
    pub note: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Exception {
    pub id: i64,
    pub material_id: i64,
    pub r#type: String,
    pub message: String,
    pub resolved: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImport {
    pub id: i64,
    pub batch_no: String,
    pub source: String,
    pub total_count: i32,
    pub success_count: i32,
    pub fail_count: i32,
    pub imported_by: i64,
    pub imported_by_name: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportItem {
    pub case_no: String,
    pub title: String,
    pub plaintiff: String,
    pub defendant: String,
    pub brief: String,
    pub deadline: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportRequest {
    pub batch_no: String,
    pub source: String,
    pub items: Vec<BatchImportItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportResult {
    pub batch_no: String,
    pub total_count: i32,
    pub success_count: i32,
    pub fail_count: i32,
    pub success_ids: Vec<i64>,
    pub failures: Vec<BatchImportFailure>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportFailure {
    pub case_no: String,
    pub code: i32,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchProcessItem {
    pub id: i64,
    pub action: String,
    pub version: i32,
    pub remark: Option<String>,
    pub handler_id: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchProcessRequest {
    pub items: Vec<BatchProcessItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchProcessResult {
    pub total_count: i32,
    pub success_count: i32,
    pub fail_count: i32,
    pub success_ids: Vec<i64>,
    pub failures: Vec<BatchProcessFailure>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchProcessFailure {
    pub id: i64,
    pub code: i32,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MaterialDetail {
    pub material: LitigationMaterial,
    pub attachments: Vec<Attachment>,
    pub evidence_list: Vec<EvidenceItem>,
    pub processing_records: Vec<ProcessingRecord>,
    pub audit_notes: Vec<AuditNote>,
    pub case_tracking: Vec<CaseTracking>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MaterialListQuery {
    pub status: Option<String>,
    pub role: Option<String>,
    pub batch_no: Option<String>,
    pub page: Option<i64>,
    pub page_size: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaginatedResponse<T> {
    pub items: Vec<T>,
    pub total: i64,
    pub page: i64,
    pub page_size: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Statistics {
    pub by_status: Vec<StatusCount>,
    pub by_role: Vec<RoleCount>,
    pub total: i64,
    pub overdue_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatusCount {
    pub status: String,
    pub status_name: String,
    pub count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RoleCount {
    pub role: String,
    pub role_name: String,
    pub count: i64,
}

pub fn status_name(status: &str) -> &str {
    match status {
        STATUS_PENDING => "待分派",
        STATUS_TRANSFERRED => "已转办",
        STATUS_VISITED => "已回访",
        STATUS_RETURNED => "退回补正",
        STATUS_OVERDUE => "逾期",
        _ => status,
    }
}

pub fn role_name(role: &str) -> &str {
    match role {
        ROLE_CLERK => "诉讼材料登记员",
        ROLE_SUPERVISOR => "诉讼材料审核主管",
        ROLE_REVIEWER => "法务服务中心复核负责人",
        _ => role,
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchAuditLog {
    pub id: i64,
    pub batch_type: String,
    pub batch_no: Option<String>,
    pub operator_id: i64,
    pub operator_name: String,
    pub action: String,
    pub total_count: i32,
    pub success_count: i32,
    pub fail_count: i32,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FailedAttempt {
    pub id: i64,
    pub batch_no: Option<String>,
    pub material_id: Option<i64>,
    pub case_no: Option<String>,
    pub action: String,
    pub error_code: i32,
    pub error_message: String,
    pub retry_count: i32,
    pub resolved: bool,
    pub operator_id: i64,
    pub created_at: DateTime<Utc>,
    pub resolved_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportDiff {
    pub id: i64,
    pub batch_no: String,
    pub case_no: String,
    pub field_name: String,
    pub online_value: Option<String>,
    pub offline_value: String,
    pub diff_type: String,
    pub resolved: bool,
    pub created_at: DateTime<Utc>,
}
