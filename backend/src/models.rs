use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct User {
    pub id: String,
    pub username: String,
    pub password_hash: String,
    pub name: String,
    pub role: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserInfo {
    pub id: String,
    pub username: String,
    pub name: String,
    pub role: String,
}

impl From<User> for UserInfo {
    fn from(u: User) -> Self {
        UserInfo {
            id: u.id,
            username: u.username,
            name: u.name,
            role: u.role,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct RoomTask {
    pub id: String,
    pub room_number: String,
    pub task_type: String,
    pub title: String,
    pub description: Option<String>,
    pub status: String,
    pub current_handler_role: String,
    pub created_by: String,
    pub created_by_name: String,
    pub assigned_to: Option<String>,
    pub assigned_to_name: Option<String>,
    pub deadline: Option<String>,
    pub version: i64,
    pub has_cleaning_evidence: i64,
    pub has_quality_evidence: i64,
    pub has_status_evidence: i64,
    pub is_overdue: i64,
    pub is_near_due: i64,
    pub created_at: String,
    pub updated_at: String,
    pub completed_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskDetail {
    #[serde(flatten)]
    pub task: RoomTask,
    pub attachments: Vec<Attachment>,
    pub records: Vec<TaskRecord>,
    pub audit_notes: Vec<AuditNote>,
    pub exceptions: Vec<ExceptionReason>,
    pub track_only: bool,
    pub handover_hint: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct Attachment {
    pub id: String,
    pub task_id: String,
    #[sqlx(rename = "type")]
    pub r#type: String,
    pub file_name: String,
    pub file_url: Option<String>,
    pub description: Option<String>,
    pub uploaded_by: String,
    pub uploaded_by_name: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct TaskRecord {
    pub id: String,
    pub task_id: String,
    pub action: String,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub operator_id: String,
    pub operator_name: String,
    pub operator_role: String,
    pub remark: Option<String>,
    pub version_after: i64,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct AuditNote {
    pub id: String,
    pub task_id: String,
    pub content: String,
    pub author_id: String,
    pub author_name: String,
    pub author_role: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct ExceptionReason {
    pub id: String,
    pub task_id: String,
    pub r#type: String,
    pub reason: String,
    pub operator_id: String,
    pub operator_name: String,
    pub created_at: String,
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
pub struct CreateTaskRequest {
    pub room_number: String,
    pub task_type: Option<String>,
    pub title: String,
    pub description: Option<String>,
    pub deadline: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateTaskRequest {
    pub title: Option<String>,
    pub description: Option<String>,
    pub deadline: Option<String>,
    pub version: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AddEvidenceRequest {
    pub task_id: String,
    pub evidence_type: String,
    pub file_name: String,
    pub description: Option<String>,
    pub version: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditRequest {
    pub task_id: String,
    pub passed: bool,
    pub remark: Option<String>,
    pub version: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReviewRequest {
    pub task_id: String,
    pub passed: bool,
    pub remark: Option<String>,
    pub version: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AddAuditNoteRequest {
    pub task_id: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchAuditRequest {
    pub task_ids: Vec<String>,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchResultItem {
    pub task_id: String,
    pub room_number: String,
    pub handler_name: String,
    pub success: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchResponse {
    pub total: usize,
    pub success_count: usize,
    pub failure_count: usize,
    pub results: Vec<BatchResultItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskListResponse {
    pub total: i64,
    pub items: Vec<RoomTask>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatsResponse {
    pub total: i64,
    pub pending_review: i64,
    pub reviewed: i64,
    pub synced: i64,
    pub returned: i64,
    pub overdue: i64,
    pub near_due: i64,
}

pub fn new_uuid() -> String {
    Uuid::new_v4().to_string()
}

pub fn now_iso() -> String {
    Utc::now().to_rfc3339()
}
