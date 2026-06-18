use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TicketStatus {
    PendingCorrection,
    UnderReview,
    Completed,
}

impl TicketStatus {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "pending_correction" => Some(TicketStatus::PendingCorrection),
            "under_review" => Some(TicketStatus::UnderReview),
            "completed" => Some(TicketStatus::Completed),
            _ => None,
        }
    }

    pub fn to_str(&self) -> &'static str {
        match self {
            TicketStatus::PendingCorrection => "pending_correction",
            TicketStatus::UnderReview => "under_review",
            TicketStatus::Completed => "completed",
        }
    }

    pub fn to_display(&self) -> &'static str {
        match self {
            TicketStatus::PendingCorrection => "待补正",
            TicketStatus::UnderReview => "复核中",
            TicketStatus::Completed => "办结",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ProcessModule {
    ProductionOrder,
    ProcessInspection,
    FinishedWarehousing,
}

impl ProcessModule {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "production_order" => Some(ProcessModule::ProductionOrder),
            "process_inspection" => Some(ProcessModule::ProcessInspection),
            "finished_warehousing" => Some(ProcessModule::FinishedWarehousing),
            _ => None,
        }
    }

    pub fn to_str(&self) -> &'static str {
        match self {
            ProcessModule::ProductionOrder => "production_order",
            ProcessModule::ProcessInspection => "process_inspection",
            ProcessModule::FinishedWarehousing => "finished_warehousing",
        }
    }

    pub fn to_display(&self) -> &'static str {
        match self {
            ProcessModule::ProductionOrder => "工单投产",
            ProcessModule::ProcessInspection => "制程巡检",
            ProcessModule::FinishedWarehousing => "完工入库",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum WarningLevel {
    Normal,
    Attention,
    Urgent,
    Critical,
}

impl WarningLevel {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "normal" => Some(WarningLevel::Normal),
            "attention" => Some(WarningLevel::Attention),
            "urgent" => Some(WarningLevel::Urgent),
            "critical" => Some(WarningLevel::Critical),
            _ => None,
        }
    }

    pub fn to_str(&self) -> &'static str {
        match self {
            WarningLevel::Normal => "normal",
            WarningLevel::Attention => "attention",
            WarningLevel::Urgent => "urgent",
            WarningLevel::Critical => "critical",
        }
    }

    pub fn to_display(&self) -> &'static str {
        match self {
            WarningLevel::Normal => "正常",
            WarningLevel::Attention => "注意",
            WarningLevel::Urgent => "紧急",
            WarningLevel::Critical => "特急",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum Role {
    MaterialClerk,
    QualityEngineer,
    ProductionManager,
}

impl Role {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "material_clerk" => Some(Role::MaterialClerk),
            "quality_engineer" => Some(Role::QualityEngineer),
            "production_manager" => Some(Role::ProductionManager),
            _ => None,
        }
    }

    pub fn to_str(&self) -> &'static str {
        match self {
            Role::MaterialClerk => "material_clerk",
            Role::QualityEngineer => "quality_engineer",
            Role::ProductionManager => "production_manager",
        }
    }

    pub fn to_display(&self) -> &'static str {
        match self {
            Role::MaterialClerk => "物料员",
            Role::QualityEngineer => "品质工程师",
            Role::ProductionManager => "生产经理",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProductionTicket {
    pub id: Uuid,
    pub ticket_no: String,
    pub product_name: String,
    pub product_model: String,
    pub batch_no: String,
    pub quantity: i32,
    pub process_module: String,
    pub status: String,
    pub current_handler: String,
    pub responsible_person: String,
    pub deadline: DateTime<Utc>,
    pub warning_level: String,
    pub version: i32,
    pub audit_remark: Option<String>,
    pub correction_required: bool,
    pub correction_note: Option<String>,
    pub last_correction_type: Option<String>,
    pub last_correction_operator: Option<String>,
    pub last_correction_version: Option<i32>,
    pub last_correction_version_from: Option<i32>,
    pub last_correction_audit_id: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditLog {
    pub id: Uuid,
    pub ticket_id: Uuid,
    pub ticket_no: String,
    pub operator: String,
    pub operator_role: String,
    pub action: String,
    pub from_status: String,
    pub to_status: String,
    pub failure_reason: Option<String>,
    pub remark: Option<String>,
    pub correction_type: Option<String>,
    pub version_from: Option<i32>,
    pub version_to: Option<i32>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct TicketQuery {
    pub status: Option<String>,
    pub process_module: Option<String>,
    pub warning_level: Option<String>,
    pub responsible_person: Option<String>,
    pub keyword: Option<String>,
    pub page: Option<u32>,
    pub page_size: Option<u32>,
}

#[derive(Debug, Serialize)]
pub struct TicketListResponse {
    pub tickets: Vec<ProductionTicket>,
    pub total: i64,
    pub page: u32,
    pub page_size: u32,
}

#[derive(Debug, Deserialize)]
pub struct TicketUpdateRequest {
    pub status: Option<String>,
    pub correction_note: Option<String>,
    pub remark: Option<String>,
    pub operator: String,
    pub operator_role: String,
}

#[derive(Debug, Deserialize)]
pub struct BatchUpdateRequest {
    pub ticket_ids: Vec<Uuid>,
    pub status: String,
    pub remark: Option<String>,
    pub operator: String,
    pub operator_role: String,
}

#[derive(Debug, Serialize)]
pub struct BatchUpdateResult {
    pub success_count: usize,
    pub failed_count: usize,
    pub failures: Vec<BatchFailure>,
}

#[derive(Debug, Serialize)]
pub struct BatchFailure {
    pub ticket_id: Uuid,
    pub ticket_no: String,
    pub reason: String,
}

#[derive(Debug, Serialize)]
pub struct AuditLogListResponse {
    pub logs: Vec<AuditLog>,
    pub total: i64,
    pub page: u32,
    pub page_size: u32,
}

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub role: String,
}

#[derive(Debug, Serialize)]
pub struct UserInfo {
    pub username: String,
    pub role: String,
    pub role_display: String,
}
