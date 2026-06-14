use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Role {
    Registrant,
    Auditor,
    Reviewer,
}

impl Role {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "registrant" => Some(Role::Registrant),
            "auditor" => Some(Role::Auditor),
            "reviewer" => Some(Role::Reviewer),
            _ => None,
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            Role::Registrant => "registrant",
            Role::Auditor => "auditor",
            Role::Reviewer => "reviewer",
        }
    }

    pub fn display_name(&self) -> &'static str {
        match self {
            Role::Registrant => "媒介计划登记员",
            Role::Auditor => "媒介计划审核主管",
            Role::Reviewer => "广告代理公司复核负责人",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum PlanStatus {
    Draft,
    PendingCorrection,
    UnderReview,
    Completed,
    Rejected,
    Overdue,
}

impl PlanStatus {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "draft" => Some(PlanStatus::Draft),
            "pending_correction" => Some(PlanStatus::PendingCorrection),
            "under_review" => Some(PlanStatus::UnderReview),
            "completed" => Some(PlanStatus::Completed),
            "rejected" => Some(PlanStatus::Rejected),
            "overdue" => Some(PlanStatus::Overdue),
            _ => None,
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            PlanStatus::Draft => "draft",
            PlanStatus::PendingCorrection => "pending_correction",
            PlanStatus::UnderReview => "under_review",
            PlanStatus::Completed => "completed",
            PlanStatus::Rejected => "rejected",
            PlanStatus::Overdue => "overdue",
        }
    }

    pub fn display_name(&self) -> &'static str {
        match self {
            PlanStatus::Draft => "草稿",
            PlanStatus::PendingCorrection => "待补正",
            PlanStatus::UnderReview => "复核中",
            PlanStatus::Completed => "办结",
            PlanStatus::Rejected => "已退回",
            PlanStatus::Overdue => "已逾期",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ExceptionType {
    Material,
    Permission,
    TimeLimit,
    Status,
    Version,
    Duplicate,
}

impl ExceptionType {
    pub fn as_str(&self) -> &'static str {
        match self {
            ExceptionType::Material => "material",
            ExceptionType::Permission => "permission",
            ExceptionType::TimeLimit => "time_limit",
            ExceptionType::Status => "status",
            ExceptionType::Version => "version",
            ExceptionType::Duplicate => "duplicate",
        }
    }

    pub fn display_name(&self) -> &'static str {
        match self {
            ExceptionType::Material => "材料问题",
            ExceptionType::Permission => "权限问题",
            ExceptionType::TimeLimit => "时限问题",
            ExceptionType::Status => "状态问题",
            ExceptionType::Version => "版本问题",
            ExceptionType::Duplicate => "重复提交",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserContext {
    pub user_id: String,
    pub user_name: String,
    pub role: Role,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaPlan {
    pub id: String,
    pub plan_no: String,
    pub client_name: String,
    pub brand_name: String,
    pub campaign_name: String,
    pub media_channels: String,
    pub budget: f64,
    pub plan_date: String,
    pub status: String,
    pub version: i32,
    pub current_handler: String,
    pub current_handler_role: String,
    pub registrant_id: String,
    pub registrant_name: String,
    pub auditor_id: Option<String>,
    pub auditor_name: Option<String>,
    pub reviewer_id: Option<String>,
    pub reviewer_name: Option<String>,
    pub correction_reason: Option<String>,
    pub reject_opinion: Option<String>,
    pub evidence_required: bool,
    pub time_limit: Option<String>,
    pub remark: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateMediaPlanRequest {
    pub plan_no: String,
    pub client_name: String,
    pub brand_name: String,
    pub campaign_name: String,
    pub media_channels: String,
    pub budget: f64,
    pub plan_date: String,
    pub time_limit: Option<String>,
    pub remark: Option<String>,
    pub operator_id: String,
    pub operator_name: String,
    pub operator_role: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessMediaPlanRequest {
    pub action: String,
    pub operator_id: String,
    pub operator_name: String,
    pub operator_role: String,
    pub version: i32,
    pub correction_reason: Option<String>,
    pub reject_opinion: Option<String>,
    pub evidence_ids: Option<Vec<String>>,
    pub evidence_descriptions: Option<Vec<String>>,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessingRecord {
    pub id: String,
    pub plan_id: String,
    pub action: String,
    pub action_display: String,
    pub operator_id: String,
    pub operator_name: String,
    pub operator_role: String,
    pub from_status: String,
    pub to_status: String,
    pub version: i32,
    pub correction_reason: Option<String>,
    pub reject_opinion: Option<String>,
    pub remark: Option<String>,
    pub processed_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditNote {
    pub id: String,
    pub plan_id: String,
    pub operator_id: String,
    pub operator_name: String,
    pub operator_role: String,
    pub note_type: String,
    pub content: String,
    pub exception_type: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Attachment {
    pub id: String,
    pub plan_id: String,
    pub file_name: String,
    pub file_type: String,
    pub file_size: i64,
    pub evidence_description: Option<String>,
    pub uploaded_by: String,
    pub uploaded_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExceptionRecord {
    pub id: String,
    pub plan_id: String,
    pub batch_id: Option<String>,
    pub exception_type: String,
    pub exception_type_display: String,
    pub description: String,
    pub operator_id: String,
    pub operator_name: String,
    pub resolved: bool,
    pub created_at: String,
    pub resolved_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportBatch {
    pub id: String,
    pub batch_no: String,
    pub source: String,
    pub total_count: i32,
    pub success_count: i32,
    pub fail_count: i32,
    pub import_by: String,
    pub import_by_name: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportRecord {
    pub id: String,
    pub batch_id: String,
    pub row_no: i32,
    pub plan_no: String,
    pub success: bool,
    pub error_message: Option<String>,
    pub is_duplicate: bool,
    pub is_conflict: bool,
    pub plan_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportItem {
    pub plan_no: String,
    pub client_name: String,
    pub brand_name: String,
    pub campaign_name: String,
    pub media_channels: String,
    pub budget: f64,
    pub plan_date: String,
    pub time_limit: Option<String>,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportRequest {
    pub source: String,
    pub items: Vec<BatchImportItem>,
    pub allow_overwrite: bool,
    pub operator_id: String,
    pub operator_name: String,
    pub operator_role: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchProcessItem {
    pub plan_id: String,
    pub action: String,
    pub correction_reason: Option<String>,
    pub reject_opinion: Option<String>,
    pub evidence_ids: Option<Vec<String>>,
    pub evidence_descriptions: Option<Vec<String>>,
    pub remark: Option<String>,
    pub version: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchProcessRequest {
    pub items: Vec<BatchProcessItem>,
    pub operator_id: String,
    pub operator_name: String,
    pub operator_role: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchProcessResultItem {
    pub plan_id: String,
    pub plan_no: String,
    pub success: bool,
    pub error_message: Option<String>,
    pub error_type: Option<String>,
    pub new_status: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiResponse<T> {
    pub success: bool,
    pub message: String,
    pub data: Option<T>,
    pub error_type: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ListQueryParams {
    pub status: Option<String>,
    pub role: Option<String>,
    pub user_id: Option<String>,
    pub keyword: Option<String>,
    pub client_name: Option<String>,
    pub page: Option<u32>,
    pub page_size: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaginatedResult<T> {
    pub items: Vec<T>,
    pub total: u64,
    pub page: u32,
    pub page_size: u32,
    pub total_pages: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Statistics {
    pub total: u64,
    pub draft: u64,
    pub pending_correction: u64,
    pub under_review: u64,
    pub completed: u64,
    pub overdue: u64,
    pub my_queue: u64,
}
