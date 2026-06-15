use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Role {
    RenewalRegistrar,
    RenewalAuditor,
    CsReviewLead,
    CustomerSuccessManager,
    DeliveryConsultant,
    CsHead,
}

impl Role {
    pub fn as_str(&self) -> &'static str {
        match self {
            Role::RenewalRegistrar => "renewal_registrar",
            Role::RenewalAuditor => "renewal_auditor",
            Role::CsReviewLead => "cs_review_lead",
            Role::CustomerSuccessManager => "customer_success_manager",
            Role::DeliveryConsultant => "delivery_consultant",
            Role::CsHead => "cs_head",
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "renewal_registrar" => Some(Role::RenewalRegistrar),
            "renewal_auditor" => Some(Role::RenewalAuditor),
            "cs_review_lead" => Some(Role::CsReviewLead),
            "customer_success_manager" => Some(Role::CustomerSuccessManager),
            "delivery_consultant" => Some(Role::DeliveryConsultant),
            "cs_head" => Some(Role::CsHead),
            _ => None,
        }
    }

    pub fn display_name(&self) -> &'static str {
        match self {
            Role::RenewalRegistrar => "续费登记员",
            Role::RenewalAuditor => "续费审核主管",
            Role::CsReviewLead => "复核负责人",
            Role::CustomerSuccessManager => "客户成功经理",
            Role::DeliveryConsultant => "交付顾问",
            Role::CsHead => "客户成功负责人",
        }
    }

    pub fn can_view_queue(&self) -> bool {
        matches!(
            self,
            Role::CustomerSuccessManager
                | Role::DeliveryConsultant
                | Role::CsHead
                | Role::RenewalRegistrar
                | Role::RenewalAuditor
                | Role::CsReviewLead
        )
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum TaskStatus {
    Draft,
    PendingVerification,
    VerificationFailed,
    Verified,
    PendingReview,
    ReviewFailed,
    Archived,
}

impl TaskStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            TaskStatus::Draft => "draft",
            TaskStatus::PendingVerification => "pending_verification",
            TaskStatus::VerificationFailed => "verification_failed",
            TaskStatus::Verified => "verified",
            TaskStatus::PendingReview => "pending_review",
            TaskStatus::ReviewFailed => "review_failed",
            TaskStatus::Archived => "archived",
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "draft" => Some(TaskStatus::Draft),
            "pending_verification" => Some(TaskStatus::PendingVerification),
            "verification_failed" => Some(TaskStatus::VerificationFailed),
            "verified" => Some(TaskStatus::Verified),
            "pending_review" => Some(TaskStatus::PendingReview),
            "review_failed" => Some(TaskStatus::ReviewFailed),
            "archived" => Some(TaskStatus::Archived),
            _ => None,
        }
    }

    pub fn display_name(&self) -> &'static str {
        match self {
            TaskStatus::Draft => "草稿",
            TaskStatus::PendingVerification => "待核验",
            TaskStatus::VerificationFailed => "核验失败",
            TaskStatus::Verified => "核验完成",
            TaskStatus::PendingReview => "待复核",
            TaskStatus::ReviewFailed => "复核退回",
            TaskStatus::Archived => "已归档",
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ExpiryGroup {
    Normal,
    Imminent,
    Overdue,
}

impl ExpiryGroup {
    pub fn display_name(&self) -> &'static str {
        match self {
            ExpiryGroup::Normal => "正常",
            ExpiryGroup::Imminent => "临期",
            ExpiryGroup::Overdue => "逾期",
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AnomalyCategory {
    Material,
    Permission,
    Timeline,
    Status,
}

impl AnomalyCategory {
    pub fn as_str(&self) -> &'static str {
        match self {
            AnomalyCategory::Material => "material",
            AnomalyCategory::Permission => "permission",
            AnomalyCategory::Timeline => "timeline",
            AnomalyCategory::Status => "status",
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "material" => Some(AnomalyCategory::Material),
            "permission" => Some(AnomalyCategory::Permission),
            "timeline" => Some(AnomalyCategory::Timeline),
            "status" => Some(AnomalyCategory::Status),
            _ => None,
        }
    }

    pub fn display_name(&self) -> &'static str {
        match self {
            AnomalyCategory::Material => "材料问题",
            AnomalyCategory::Permission => "权限问题",
            AnomalyCategory::Timeline => "时限问题",
            AnomalyCategory::Status => "状态问题",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: Uuid,
    pub username: String,
    pub display_name: String,
    pub role: Role,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenewalTask {
    pub id: Uuid,
    pub task_no: String,
    pub customer_name: String,
    pub contract_no: String,
    pub renewal_amount: f64,
    pub expiry_date: DateTime<Utc>,
    pub status: TaskStatus,
    pub current_handler: Option<String>,
    pub current_handler_role: Option<String>,
    pub assignee_csm: Option<String>,
    pub assignee_consultant: Option<String>,
    pub owner_dept: String,
    pub version: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub deadline: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenewalRisk {
    pub id: Uuid,
    pub task_id: Uuid,
    pub risk_level: String,
    pub risk_description: String,
    pub mitigation_plan: String,
    pub assessment_date: DateTime<Utc>,
    pub assessor: String,
    pub evidence_attachment_id: Option<Uuid>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FollowUpRecord {
    pub id: Uuid,
    pub task_id: Uuid,
    pub follow_up_date: DateTime<Utc>,
    pub content: String,
    pub customer_feedback: String,
    pub next_step: String,
    pub handler: String,
    pub handler_role: String,
    pub evidence_attachment_id: Option<Uuid>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BusinessConfirmation {
    pub id: Uuid,
    pub task_id: Uuid,
    pub confirmed: bool,
    pub confirmation_date: Option<DateTime<Utc>>,
    pub confirmer: Option<String>,
    pub renewal_terms: String,
    pub discount_rate: f64,
    pub signed_attachment_id: Option<Uuid>,
    pub remarks: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Attachment {
    pub id: Uuid,
    pub task_id: Uuid,
    pub file_name: String,
    pub file_type: String,
    pub file_size: i64,
    pub uploaded_by: String,
    pub uploaded_at: DateTime<Utc>,
    pub category: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessingRecord {
    pub id: Uuid,
    pub task_id: Uuid,
    pub action: String,
    pub from_status: String,
    pub to_status: String,
    pub handler: String,
    pub handler_role: String,
    pub opinion: String,
    pub processed_at: DateTime<Utc>,
    pub version_before: i64,
    pub version_after: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditNote {
    pub id: Uuid,
    pub task_id: Uuid,
    pub content: String,
    pub author: String,
    pub author_role: String,
    pub created_at: DateTime<Utc>,
    pub record_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnomalyRecord {
    pub id: Uuid,
    pub task_id: Uuid,
    pub category: AnomalyCategory,
    pub description: String,
    pub detected_at: DateTime<Utc>,
    pub detected_by: String,
    pub resolved: bool,
    pub resolved_at: Option<DateTime<Utc>>,
    pub resolver: Option<String>,
    pub resolution_note: Option<String>,
    pub batch_process_id: Option<Uuid>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskDetail {
    pub task: RenewalTask,
    pub risks: Vec<RenewalRisk>,
    pub follow_ups: Vec<FollowUpRecord>,
    pub business_confirmation: Option<BusinessConfirmation>,
    pub attachments: Vec<Attachment>,
    pub processing_records: Vec<ProcessingRecord>,
    pub audit_notes: Vec<AuditNote>,
    pub anomalies: Vec<AnomalyRecord>,
    pub last_opinion: Option<String>,
    pub last_handler: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskListItem {
    pub task: RenewalTask,
    pub expiry_group: ExpiryGroup,
    pub has_risk: bool,
    pub has_follow_up: bool,
    pub has_business_confirmation: bool,
    pub anomaly_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchResultItem {
    pub task_id: Uuid,
    pub task_no: String,
    pub customer_name: String,
    pub success: bool,
    pub error_category: Option<AnomalyCategory>,
    pub error_message: Option<String>,
}
