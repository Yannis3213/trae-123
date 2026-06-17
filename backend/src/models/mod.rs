use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc, NaiveDate};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum UserRole {
    RegistrationClerk,
    AuditSupervisor,
    ReviewManager,
    StoreClerk,
    Pharmacist,
    AreaManager,
}

impl UserRole {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "registration_clerk" => Some(UserRole::RegistrationClerk),
            "audit_supervisor" => Some(UserRole::AuditSupervisor),
            "review_manager" => Some(UserRole::ReviewManager),
            "store_clerk" => Some(UserRole::StoreClerk),
            "pharmacist" => Some(UserRole::Pharmacist),
            "area_manager" => Some(UserRole::AreaManager),
            _ => None,
        }
    }

    pub fn to_string(&self) -> String {
        match self {
            UserRole::RegistrationClerk => "registration_clerk".to_string(),
            UserRole::AuditSupervisor => "audit_supervisor".to_string(),
            UserRole::ReviewManager => "review_manager".to_string(),
            UserRole::StoreClerk => "store_clerk".to_string(),
            UserRole::Pharmacist => "pharmacist".to_string(),
            UserRole::AreaManager => "area_manager".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: Uuid,
    pub username: String,
    pub name: String,
    pub role: UserRole,
    pub store_id: Option<String>,
    pub area_id: Option<String>,
    pub created_at: DateTime<Utc>,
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

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum MedicationOrderStatus {
    Draft,
    PendingSubmit,
    Submitted,
    InPurchase,
    PurchaseCompleted,
    InReminder,
    ReminderCompleted,
    InFollowup,
    FollowupCompleted,
    Returned,
    Reviewing,
    Archived,
    Overdue,
}

impl MedicationOrderStatus {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "draft" => Some(MedicationOrderStatus::Draft),
            "pending_submit" => Some(MedicationOrderStatus::PendingSubmit),
            "submitted" => Some(MedicationOrderStatus::Submitted),
            "in_purchase" => Some(MedicationOrderStatus::InPurchase),
            "purchase_completed" => Some(MedicationOrderStatus::PurchaseCompleted),
            "in_reminder" => Some(MedicationOrderStatus::InReminder),
            "reminder_completed" => Some(MedicationOrderStatus::ReminderCompleted),
            "in_followup" => Some(MedicationOrderStatus::InFollowup),
            "followup_completed" => Some(MedicationOrderStatus::FollowupCompleted),
            "returned" => Some(MedicationOrderStatus::Returned),
            "reviewing" => Some(MedicationOrderStatus::Reviewing),
            "archived" => Some(MedicationOrderStatus::Archived),
            "overdue" => Some(MedicationOrderStatus::Overdue),
            _ => None,
        }
    }

    pub fn to_string(&self) -> String {
        match self {
            MedicationOrderStatus::Draft => "draft".to_string(),
            MedicationOrderStatus::PendingSubmit => "pending_submit".to_string(),
            MedicationOrderStatus::Submitted => "submitted".to_string(),
            MedicationOrderStatus::InPurchase => "in_purchase".to_string(),
            MedicationOrderStatus::PurchaseCompleted => "purchase_completed".to_string(),
            MedicationOrderStatus::InReminder => "in_reminder".to_string(),
            MedicationOrderStatus::ReminderCompleted => "reminder_completed".to_string(),
            MedicationOrderStatus::InFollowup => "in_followup".to_string(),
            MedicationOrderStatus::FollowupCompleted => "followup_completed".to_string(),
            MedicationOrderStatus::Returned => "returned".to_string(),
            MedicationOrderStatus::Reviewing => "reviewing".to_string(),
            MedicationOrderStatus::Archived => "archived".to_string(),
            MedicationOrderStatus::Overdue => "overdue".to_string(),
        }
    }

    pub fn label(&self) -> String {
        match self {
            MedicationOrderStatus::Draft => "草稿".to_string(),
            MedicationOrderStatus::PendingSubmit => "待提交".to_string(),
            MedicationOrderStatus::Submitted => "已提交".to_string(),
            MedicationOrderStatus::InPurchase => "购药中".to_string(),
            MedicationOrderStatus::PurchaseCompleted => "购药完成".to_string(),
            MedicationOrderStatus::InReminder => "用药提醒中".to_string(),
            MedicationOrderStatus::ReminderCompleted => "用药提醒完成".to_string(),
            MedicationOrderStatus::InFollowup => "回访登记中".to_string(),
            MedicationOrderStatus::FollowupCompleted => "回访完成".to_string(),
            MedicationOrderStatus::Returned => "已退回".to_string(),
            MedicationOrderStatus::Reviewing => "复核中".to_string(),
            MedicationOrderStatus::Archived => "已归档".to_string(),
            MedicationOrderStatus::Overdue => "已逾期".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum WarningLevel {
    Normal,
    NearDue,
    Overdue,
}

impl WarningLevel {
    pub fn to_string(&self) -> String {
        match self {
            WarningLevel::Normal => "normal".to_string(),
            WarningLevel::NearDue => "near_due".to_string(),
            WarningLevel::Overdue => "overdue".to_string(),
        }
    }

    pub fn label(&self) -> String {
        match self {
            WarningLevel::Normal => "正常".to_string(),
            WarningLevel::NearDue => "临期".to_string(),
            WarningLevel::Overdue => "逾期".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoreRegion {
    pub store_id: String,
    pub store_name: String,
    pub area_id: String,
    pub area_name: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MedicationOrder {
    pub id: Uuid,
    pub order_no: String,
    pub member_id: String,
    pub member_name: String,
    pub member_phone: String,
    pub store_id: String,
    pub store_name: String,
    pub area_id: String,
    pub area_name: String,
    pub diagnosis: String,
    pub medications: String,
    pub status: MedicationOrderStatus,
    pub current_stage: String,
    pub created_by: Uuid,
    pub created_by_name: String,
    pub assigned_to: Option<Uuid>,
    pub assigned_to_name: Option<String>,
    pub responsible_person_id: Option<Uuid>,
    pub responsible_person_name: Option<String>,
    pub purchase_info: Option<String>,
    pub reminder_info: Option<String>,
    pub followup_info: Option<String>,
    pub due_date: NaiveDate,
    pub stage_timeout_at: Option<DateTime<Utc>>,
    pub warning_level: WarningLevel,
    pub version: i32,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub submitted_at: Option<DateTime<Utc>>,
    pub archived_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateMedicationOrderRequest {
    pub member_id: String,
    pub member_name: String,
    pub member_phone: String,
    pub store_id: String,
    pub store_name: String,
    pub diagnosis: String,
    pub medications: String,
    pub due_date: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateMedicationOrderRequest {
    pub diagnosis: Option<String>,
    pub medications: Option<String>,
    pub member_phone: Option<String>,
    pub due_date: Option<String>,
    pub version: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatusTransitionRequest {
    pub remark: String,
    pub version: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PurchaseInfoRequest {
    pub purchase_info: String,
    pub version: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReminderInfoRequest {
    pub reminder_info: String,
    pub version: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FollowupInfoRequest {
    pub followup_info: String,
    pub version: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditRemark {
    pub id: Uuid,
    pub order_id: Uuid,
    pub action: String,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub remark: String,
    pub operator_id: Uuid,
    pub operator_name: String,
    pub context_info: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AddRemarkRequest {
    pub action: String,
    pub remark: String,
    pub version: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Attachment {
    pub id: Uuid,
    pub order_id: Uuid,
    pub file_name: String,
    pub file_type: String,
    pub file_size: i64,
    pub uploaded_by: Uuid,
    pub uploaded_by_name: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessingRecord {
    pub id: Uuid,
    pub order_id: Uuid,
    pub stage: String,
    pub action: String,
    pub operator_id: Uuid,
    pub operator_name: String,
    pub detail: Option<String>,
    pub context_info: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExceptionRecord {
    pub id: Uuid,
    pub order_id: Uuid,
    pub exception_type: String,
    pub description: String,
    pub reported_by: Uuid,
    pub reported_by_name: String,
    pub responsible_person_id: Option<Uuid>,
    pub responsible_person_name: Option<String>,
    pub resolved: bool,
    pub resolution: Option<String>,
    pub created_at: DateTime<Utc>,
    pub resolved_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchOperationRequest {
    pub order_ids: Vec<Uuid>,
    pub action: String,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchOperationResult {
    pub success_count: usize,
    pub failed_count: usize,
    pub failed_orders: Vec<FailedOrder>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FailedOrder {
    pub order_id: Uuid,
    pub order_no: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrderListQuery {
    pub status: Option<String>,
    pub stage: Option<String>,
    pub store_id: Option<String>,
    pub member_name: Option<String>,
    pub warning_level: Option<String>,
    pub page: Option<u32>,
    pub page_size: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaginatedResponse<T> {
    pub items: Vec<T>,
    pub total: i64,
    pub page: u32,
    pub page_size: u32,
    pub total_pages: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JwtClaims {
    pub sub: String,
    pub user_id: String,
    pub username: String,
    pub role: String,
    pub exp: usize,
}
