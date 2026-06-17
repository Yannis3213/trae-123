use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: Uuid,
    pub username: String,
    pub password_hash: String,
    pub real_name: String,
    pub role: UserRole,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum UserRole {
    Optometrist,
    Ophthalmologist,
    OperationsManager,
}

impl std::fmt::Display for UserRole {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            UserRole::Optometrist => write!(f, "验光师"),
            UserRole::Ophthalmologist => write!(f, "眼科医生"),
            UserRole::OperationsManager => write!(f, "运营主管"),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FollowupTask {
    pub id: Uuid,
    pub task_no: String,
    pub patient_name: String,
    pub patient_id_card: String,
    pub phone: String,
    pub surgery_type: String,
    pub surgery_date: Option<DateTime<Utc>>,
    pub status: TaskStatus,
    pub sub_status: TaskSubStatus,
    pub evidence_json: serde_json::Value,
    pub current_handler_id: Option<Uuid>,
    pub current_handler_name: Option<String>,
    pub ophthalmologist_processed: bool,
    pub ophthalmologist_processed_at: Option<DateTime<Utc>>,
    pub version: i32,
    pub deadline_at: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum TaskStatus {
    PendingVerification,
    VerificationFailed,
    VerificationCompleted,
}

impl std::fmt::Display for TaskStatus {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            TaskStatus::PendingVerification => write!(f, "待核验"),
            TaskStatus::VerificationFailed => write!(f, "核验失败"),
            TaskStatus::VerificationCompleted => write!(f, "核验完成"),
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum TaskSubStatus {
    Normal,
    MissingMaterials,
    Overdue,
    ReturnedForCorrection,
    StatusConflict,
}

impl std::fmt::Display for TaskSubStatus {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            TaskSubStatus::Normal => write!(f, "正常"),
            TaskSubStatus::MissingMaterials => write!(f, "材料不齐"),
            TaskSubStatus::Overdue => write!(f, "逾期"),
            TaskSubStatus::ReturnedForCorrection => write!(f, "退回补正"),
            TaskSubStatus::StatusConflict => write!(f, "状态冲突"),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Attachment {
    pub id: Uuid,
    pub task_id: Uuid,
    pub file_name: String,
    pub file_type: String,
    pub file_size: i64,
    pub uploaded_by: Uuid,
    pub uploaded_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessingLog {
    pub id: Uuid,
    pub task_id: Uuid,
    pub operator_id: Uuid,
    pub operator_name: String,
    pub operator_role: String,
    pub action: String,
    pub old_status: Option<String>,
    pub new_status: Option<String>,
    pub old_sub_status: Option<String>,
    pub new_sub_status: Option<String>,
    pub remark: Option<String>,
    pub version: Option<i32>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnomalyCause {
    pub id: Uuid,
    pub task_id: Uuid,
    pub cause_type: AnomalyType,
    pub cause_detail: String,
    pub reported_by: Uuid,
    pub reported_by_name: Option<String>,
    pub processed_by: Option<Uuid>,
    pub processed_by_name: Option<String>,
    pub resolution: Option<String>,
    pub version: Option<i32>,
    pub reported_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AnomalyType {
    MissingMaterials,
    Overdue,
    ReturnedForCorrection,
    StatusConflict,
    StatusMismatch,
}

impl std::fmt::Display for AnomalyType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            AnomalyType::MissingMaterials => write!(f, "材料不齐"),
            AnomalyType::Overdue => write!(f, "逾期"),
            AnomalyType::ReturnedForCorrection => write!(f, "退回补正"),
            AnomalyType::StatusConflict => write!(f, "状态冲突"),
            AnomalyType::StatusMismatch => write!(f, "状态不匹配"),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PreoperativeAssessment {
    pub id: Uuid,
    pub task_id: Uuid,
    pub task_no: Option<String>,
    pub patient_name: Option<String>,
    pub visual_acuity: String,
    pub intraocular_pressure: String,
    pub corneal_thickness: String,
    pub fundus_examination: String,
    pub assessment_result: String,
    pub assessed_by: Uuid,
    pub assessed_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SurgerySchedule {
    pub id: Uuid,
    pub task_id: Uuid,
    pub task_no: Option<String>,
    pub patient_name: Option<String>,
    pub scheduled_date: DateTime<Utc>,
    pub operating_room: String,
    pub chief_surgeon: String,
    pub assistant: String,
    pub anesthesia_type: String,
    pub instruments_prepared: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PostoperativeFollowup {
    pub id: Uuid,
    pub task_id: Uuid,
    pub task_no: Option<String>,
    pub patient_name: Option<String>,
    pub followup_date: DateTime<Utc>,
    pub visual_acuity_postop: String,
    pub intraocular_pressure_postop: String,
    pub wound_healing: String,
    pub complications: Option<String>,
    pub medication: String,
    pub next_followup: Option<DateTime<Utc>>,
    pub followup_by: Uuid,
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
    pub user: UserInfo,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct UserInfo {
    pub id: Uuid,
    pub username: String,
    pub real_name: String,
    pub role: UserRole,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Claims {
    pub sub: Uuid,
    pub username: String,
    pub role: UserRole,
    pub exp: usize,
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
            message: "ok".to_string(),
            data: Some(data),
        }
    }

    pub fn error(code: i32, message: &str) -> Self {
        ApiResponse {
            code,
            message: message.to_string(),
            data: None,
        }
    }
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CreateTaskRequest {
    pub patient_name: String,
    pub patient_id_card: String,
    pub phone: String,
    pub surgery_type: String,
    pub surgery_date: Option<DateTime<Utc>>,
    pub deadline_at: DateTime<Utc>,
    pub evidence_json: serde_json::Value,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct UpdateEvidenceRequest {
    pub evidence_json: serde_json::Value,
    pub version: i32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ProcessTaskRequest {
    pub version: i32,
    pub remark: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RejectTaskRequest {
    pub version: i32,
    pub reason: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchItem {
    pub id: Uuid,
    pub version: i32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchProcessRequest {
    #[serde(default)]
    pub items: Vec<BatchItem>,
    #[serde(default)]
    pub task_ids: Vec<Uuid>,
    #[serde(default)]
    pub action: String,
    #[serde(default)]
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchSuccessItem {
    pub id: Uuid,
    pub task_no: String,
    pub patient_name: String,
    pub new_status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchFailureItem {
    pub id: Uuid,
    pub task_no: String,
    pub patient_name: String,
    pub cause_type: String,
    pub cause_detail: String,
    pub log_id: Option<Uuid>,
    pub anomaly_id: Option<Uuid>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchProcessResponse {
    pub success_count: usize,
    pub failure_count: usize,
    pub successes: Vec<BatchSuccessItem>,
    pub failures: Vec<BatchFailureItem>,
    pub failures_by_type: std::collections::HashMap<String, Vec<BatchFailureItem>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TaskListItem {
    pub id: Uuid,
    pub task_no: String,
    pub patient_name: String,
    pub surgery_type: String,
    pub status: TaskStatus,
    pub sub_status: TaskSubStatus,
    pub current_handler_name: Option<String>,
    pub version: i32,
    pub ophthalmologist_processed: bool,
    pub ophthalmologist_processed_at: Option<DateTime<Utc>>,
    pub deadline_at: DateTime<Utc>,
    pub is_overdue: bool,
    pub is_approaching: bool,
    pub time_group: String,
    pub missing_evidence: Vec<String>,
    pub attachment_count: i32,
    pub warning_level: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TaskDetail {
    pub task: FollowupTask,
    pub attachments: Vec<Attachment>,
    pub logs: Vec<ProcessingLog>,
    pub anomaly_causes: Vec<AnomalyCause>,
    pub missing_evidence: Vec<String>,
    pub attachment_count: i32,
    pub is_overdue: bool,
    pub is_approaching: bool,
    pub warning_level: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StatsSummary {
    pub total_tasks: i64,
    pub pending_verification: i64,
    pub verification_failed: i64,
    pub verification_completed: i64,
    pub overdue_count: i64,
    pub missing_materials_count: i64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SummaryCard {
    pub id: Uuid,
    pub task_id: Uuid,
    pub task_no: String,
    pub patient_name: String,
    pub summary: String,
    pub status: String,
    pub date: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CreateAttachmentRequest {
    pub file_name: String,
    pub file_type: String,
    pub file_size: i64,
}
