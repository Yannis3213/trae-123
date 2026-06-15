use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum Role {
    Dispatcher,
    PoliceOfficer,
    StationChief,
}

impl Role {
    pub fn as_str(&self) -> &'static str {
        match self {
            Role::Dispatcher => "dispatcher",
            Role::PoliceOfficer => "police_officer",
            Role::StationChief => "station_chief",
        }
    }

    pub fn display_name(&self) -> &'static str {
        match self {
            Role::Dispatcher => "接警员",
            Role::PoliceOfficer => "民警",
            Role::StationChief => "所队负责人",
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "dispatcher" => Some(Role::Dispatcher),
            "police_officer" => Some(Role::PoliceOfficer),
            "station_chief" => Some(Role::StationChief),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum VisitStatus {
    PendingDispatch,
    Processing,
    Closed,
}

impl VisitStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            VisitStatus::PendingDispatch => "pending_dispatch",
            VisitStatus::Processing => "processing",
            VisitStatus::Closed => "closed",
        }
    }

    pub fn display_name(&self) -> &'static str {
        match self {
            VisitStatus::PendingDispatch => "待派发",
            VisitStatus::Processing => "处理中",
            VisitStatus::Closed => "已关闭",
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "pending_dispatch" => Some(VisitStatus::PendingDispatch),
            "processing" => Some(VisitStatus::Processing),
            "closed" => Some(VisitStatus::Closed),
            _ => None,
        }
    }

    pub fn allowed_next(&self, role: Role) -> Vec<VisitStatus> {
        match (self, role) {
            (VisitStatus::PendingDispatch, Role::Dispatcher) => vec![VisitStatus::Processing],
            (VisitStatus::Processing, Role::PoliceOfficer) => vec![VisitStatus::Closed, VisitStatus::PendingDispatch],
            (VisitStatus::Closed, Role::StationChief) => vec![],
            _ => vec![],
        }
    }

    pub fn required_role(&self) -> Role {
        match self {
            VisitStatus::PendingDispatch => Role::Dispatcher,
            VisitStatus::Processing => Role::PoliceOfficer,
            VisitStatus::Closed => Role::StationChief,
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum RiskLevel {
    None,
    Low,
    Medium,
    High,
    Critical,
}

impl RiskLevel {
    pub fn as_str(&self) -> &'static str {
        match self {
            RiskLevel::None => "none",
            RiskLevel::Low => "low",
            RiskLevel::Medium => "medium",
            RiskLevel::High => "high",
            RiskLevel::Critical => "critical",
        }
    }

    pub fn display_name(&self) -> &'static str {
        match self {
            RiskLevel::None => "无风险",
            RiskLevel::Low => "低风险",
            RiskLevel::Medium => "中风险",
            RiskLevel::High => "高风险",
            RiskLevel::Critical => "紧急风险",
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "none" => Some(RiskLevel::None),
            "low" => Some(RiskLevel::Low),
            "medium" => Some(RiskLevel::Medium),
            "high" => Some(RiskLevel::High),
            "critical" => Some(RiskLevel::Critical),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum VerificationStatus {
    Pending,
    Verified,
    Rejected,
    NeedsRecheck,
}

impl VerificationStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            VerificationStatus::Pending => "pending",
            VerificationStatus::Verified => "verified",
            VerificationStatus::Rejected => "rejected",
            VerificationStatus::NeedsRecheck => "needs_recheck",
        }
    }

    pub fn display_name(&self) -> &'static str {
        match self {
            VerificationStatus::Pending => "待核验",
            VerificationStatus::Verified => "已核验",
            VerificationStatus::Rejected => "已驳回",
            VerificationStatus::NeedsRecheck => "需复查",
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "pending" => Some(VerificationStatus::Pending),
            "verified" => Some(VerificationStatus::Verified),
            "rejected" => Some(VerificationStatus::Rejected),
            "needs_recheck" => Some(VerificationStatus::NeedsRecheck),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: Uuid,
    pub username: String,
    pub display_name: String,
    pub role: Role,
    pub station: String,
    #[serde(skip_serializing)]
    pub password_hash: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VisitRecord {
    pub id: Uuid,
    pub batch_id: Option<String>,
    pub source: String,
    pub visit_date: DateTime<Utc>,
    pub visitor_name: String,
    pub visitor_id_card: String,
    pub visited_person: String,
    pub visited_address: String,
    pub visit_purpose: String,
    pub visit_content: String,
    pub status: VisitStatus,
    pub risk_level: RiskLevel,
    pub verification_status: VerificationStatus,
    pub current_handler_id: Option<Uuid>,
    pub current_handler_name: Option<String>,
    pub dispatcher_id: Option<Uuid>,
    pub officer_id: Option<Uuid>,
    pub chief_id: Option<Uuid>,
    pub version: i64,
    pub is_overdue: bool,
    pub has_missing_materials: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Attachment {
    pub id: Uuid,
    pub visit_record_id: Uuid,
    pub file_name: String,
    pub file_type: String,
    pub file_size: i64,
    pub evidence_type: String,
    pub uploaded_by: Uuid,
    pub uploaded_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessingRecord {
    pub id: Uuid,
    pub visit_record_id: Uuid,
    pub handler_id: Uuid,
    pub handler_name: String,
    pub handler_role: Role,
    pub action: String,
    pub from_status: VisitStatus,
    pub to_status: VisitStatus,
    pub comment: Option<String>,
    pub sequence: i32,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditNote {
    pub id: Uuid,
    pub visit_record_id: Uuid,
    pub note_type: String,
    pub operator_id: Uuid,
    pub operator_name: String,
    pub note: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExceptionReason {
    pub id: Uuid,
    pub visit_record_id: Uuid,
    pub reporter_id: Uuid,
    pub reporter_name: String,
    pub exception_type: String,
    pub reason: String,
    pub resolved: bool,
    pub resolved_by: Option<Uuid>,
    pub resolved_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub user_id: String,
    pub username: String,
    pub role: String,
    pub display_name: String,
    pub exp: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoginResponse {
    pub token: String,
    pub user: User,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateVisitRecordRequest {
    pub batch_id: Option<String>,
    pub source: Option<String>,
    pub visit_date: DateTime<Utc>,
    pub visitor_name: String,
    pub visitor_id_card: String,
    pub visited_person: String,
    pub visited_address: String,
    pub visit_purpose: String,
    pub visit_content: String,
    pub risk_level: Option<RiskLevel>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateStatusRequest {
    pub target_status: VisitStatus,
    pub expected_version: i64,
    pub comment: Option<String>,
    pub evidence_ids: Option<Vec<Uuid>>,
    pub exception_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportItem {
    pub visit_date: DateTime<Utc>,
    pub visitor_name: String,
    pub visitor_id_card: String,
    pub visited_person: String,
    pub visited_address: String,
    pub visit_purpose: String,
    pub visit_content: String,
    pub risk_level: Option<RiskLevel>,
    pub source: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportRequest {
    pub batch_id: Option<String>,
    pub items: Vec<BatchImportItem>,
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportResult {
    pub batch_id: String,
    pub total: usize,
    pub success: usize,
    pub failed: usize,
    pub results: Vec<BatchItemResult>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchItemResult {
    pub index: usize,
    pub success: bool,
    pub record_id: Option<Uuid>,
    pub error: Option<String>,
    pub error_type: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchProcessRequest {
    pub record_ids: Vec<Uuid>,
    pub target_status: VisitStatus,
    pub expected_versions: Vec<i64>,
    pub evidence_ids_per_record: Vec<Vec<Uuid>>,
    pub comment: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchProcessResult {
    pub total: usize,
    pub success: usize,
    pub failed: usize,
    pub results: Vec<BatchProcessItemResult>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchProcessItemResult {
    pub record_id: Uuid,
    pub success: bool,
    pub error: Option<String>,
    pub error_type: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VisitRecordQuery {
    pub status: Option<VisitStatus>,
    pub risk_level: Option<RiskLevel>,
    pub verification_status: Option<VerificationStatus>,
    pub handler_id: Option<Uuid>,
    pub keyword: Option<String>,
    pub batch_id: Option<String>,
    pub source: Option<String>,
    pub is_overdue: Option<bool>,
    pub has_missing_materials: Option<bool>,
    pub page: Option<i64>,
    pub page_size: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaginatedResponse<T> {
    pub items: Vec<T>,
    pub total: i64,
    pub page: i64,
    pub page_size: i64,
    pub total_pages: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatisticsResponse {
    pub total_records: i64,
    pub pending_dispatch: i64,
    pub processing: i64,
    pub closed: i64,
    pub overdue_count: i64,
    pub missing_materials: i64,
    pub risk_high: i64,
    pub risk_critical: i64,
    pub by_risk: std::collections::HashMap<String, i64>,
    pub by_status: std::collections::HashMap<String, i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VisitRecordDetail {
    pub record: VisitRecord,
    pub attachments: Vec<Attachment>,
    pub processing_history: Vec<ProcessingRecord>,
    pub audit_notes: Vec<AuditNote>,
    pub exceptions: Vec<ExceptionReason>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateAttachmentRequest {
    pub file_name: String,
    pub file_type: String,
    pub file_size: i64,
    pub evidence_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateAuditNoteRequest {
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateExceptionRequest {
    pub exception_type: String,
    pub reason: String,
}
