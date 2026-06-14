use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Role {
    Registrar,
    Supervisor,
    Reviewer,
}

impl Role {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "registrar" => Some(Role::Registrar),
            "supervisor" => Some(Role::Supervisor),
            "reviewer" => Some(Role::Reviewer),
            _ => None,
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            Role::Registrar => "registrar",
            Role::Supervisor => "supervisor",
            Role::Reviewer => "reviewer",
        }
    }

    pub fn display_name(&self) -> &'static str {
        match self {
            Role::Registrar => "材料报验登记员",
            Role::Supervisor => "材料报验审核主管",
            Role::Reviewer => "建筑施工项目部复核负责人",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum InspectionStatus {
    Draft,
    PendingSupervisor,
    ReturnedForCorrection,
    PendingReview,
    Archived,
    Overdue,
}

impl InspectionStatus {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "draft" => Some(InspectionStatus::Draft),
            "pending_supervisor" => Some(InspectionStatus::PendingSupervisor),
            "returned_for_correction" => Some(InspectionStatus::ReturnedForCorrection),
            "pending_review" => Some(InspectionStatus::PendingReview),
            "archived" => Some(InspectionStatus::Archived),
            "overdue" => Some(InspectionStatus::Overdue),
            _ => None,
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            InspectionStatus::Draft => "draft",
            InspectionStatus::PendingSupervisor => "pending_supervisor",
            InspectionStatus::ReturnedForCorrection => "returned_for_correction",
            InspectionStatus::PendingReview => "pending_review",
            InspectionStatus::Archived => "archived",
            InspectionStatus::Overdue => "overdue",
        }
    }

    pub fn display_name(&self) -> &'static str {
        match self {
            InspectionStatus::Draft => "草稿",
            InspectionStatus::PendingSupervisor => "待审核",
            InspectionStatus::ReturnedForCorrection => "退回补正",
            InspectionStatus::PendingReview => "待复核",
            InspectionStatus::Archived => "已归档",
            InspectionStatus::Overdue => "逾期",
        }
    }

    pub fn next_role(&self) -> Option<Role> {
        match self {
            InspectionStatus::Draft => Some(Role::Registrar),
            InspectionStatus::PendingSupervisor => Some(Role::Supervisor),
            InspectionStatus::ReturnedForCorrection => Some(Role::Registrar),
            InspectionStatus::PendingReview => Some(Role::Reviewer),
            InspectionStatus::Archived => None,
            InspectionStatus::Overdue => None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: Uuid,
    pub username: String,
    pub name: String,
    pub role: Role,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MaterialInspection {
    pub id: Uuid,
    pub inspection_no: String,
    pub material_name: String,
    pub material_spec: String,
    pub quantity: i64,
    pub supplier: String,
    pub project_name: String,
    pub status: InspectionStatus,
    pub version: i64,
    pub current_handler_id: Option<Uuid>,
    pub current_handler_name: Option<String>,
    pub deadline: Option<DateTime<Utc>>,
    pub created_by: Uuid,
    pub created_by_name: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub remarks: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Attachment {
    pub id: Uuid,
    pub inspection_id: Uuid,
    pub file_name: String,
    pub file_type: String,
    pub file_size: i64,
    pub uploaded_by: Uuid,
    pub uploaded_by_name: String,
    pub uploaded_at: DateTime<Utc>,
    pub evidence_type: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessingRecord {
    pub id: Uuid,
    pub inspection_id: Uuid,
    pub action: String,
    pub from_status: InspectionStatus,
    pub to_status: InspectionStatus,
    pub handler_id: Uuid,
    pub handler_name: String,
    pub handler_role: Role,
    pub opinion: Option<String>,
    pub created_at: DateTime<Utc>,
    pub step_order: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditNote {
    pub id: Uuid,
    pub inspection_id: Uuid,
    pub note_type: String,
    pub content: String,
    pub operator_id: Uuid,
    pub operator_name: String,
    pub operator_role: Role,
    pub created_at: DateTime<Utc>,
    pub related_record_id: Option<Uuid>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExceptionReason {
    pub id: Uuid,
    pub inspection_id: Uuid,
    pub exception_type: String,
    pub description: String,
    pub related_field: Option<String>,
    pub reported_by: Uuid,
    pub reported_by_name: String,
    pub created_at: DateTime<Utc>,
    pub resolved: bool,
    pub resolved_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InspectionDetail {
    pub inspection: MaterialInspection,
    pub attachments: Vec<Attachment>,
    pub processing_records: Vec<ProcessingRecord>,
    pub audit_notes: Vec<AuditNote>,
    pub exceptions: Vec<ExceptionReason>,
    pub last_opinion: Option<String>,
    pub last_attachments: Vec<Attachment>,
    pub last_audit_note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateInspectionRequest {
    pub material_name: String,
    pub material_spec: String,
    pub quantity: i64,
    pub supplier: String,
    pub project_name: String,
    pub remarks: Option<String>,
    pub deadline: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateInspectionRequest {
    pub material_name: Option<String>,
    pub material_spec: Option<String>,
    pub quantity: Option<i64>,
    pub supplier: Option<String>,
    pub project_name: Option<String>,
    pub remarks: Option<String>,
    pub deadline: Option<DateTime<Utc>>,
    pub version: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubmitForReviewRequest {
    pub version: i64,
    pub opinion: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReviewRequest {
    pub version: i64,
    pub approved: bool,
    pub opinion: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchActionRequest {
    pub ids: Vec<Uuid>,
    pub action: String,
    pub opinion: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchResultItem {
    pub id: Uuid,
    pub inspection_no: Option<String>,
    pub status: Option<String>,
    pub version: Option<i64>,
    pub exception_reason: Option<String>,
    pub success: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchActionResponse {
    pub results: Vec<BatchResultItem>,
    pub total: usize,
    pub success_count: usize,
    pub failure_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiResponse<T> {
    pub success: bool,
    pub data: Option<T>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoginRequest {
    pub username: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoginResponse {
    pub user: User,
    pub token: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ListQueryParams {
    pub status: Option<String>,
    pub role: Option<String>,
    pub keyword: Option<String>,
    pub page: Option<i64>,
    pub page_size: Option<i64>,
    pub warning_type: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaginatedResponse<T> {
    pub items: Vec<T>,
    pub total: i64,
    pub page: i64,
    pub page_size: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AddAuditNoteRequest {
    pub content: String,
    pub note_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AddAttachmentRequest {
    pub file_name: String,
    pub file_type: String,
    pub file_size: i64,
    pub evidence_type: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WarningStats {
    pub normal: i64,
    pub approaching: i64,
    pub overdue: i64,
}
