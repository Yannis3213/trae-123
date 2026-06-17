use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: Uuid,
    pub username: String,
    pub role: UserRole,
    pub display_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum UserRole {
    CheckInAgent,
    BaggageSupervisor,
    StationManager,
}

impl UserRole {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "check_in_agent" => Some(UserRole::CheckInAgent),
            "baggage_supervisor" => Some(UserRole::BaggageSupervisor),
            "station_manager" => Some(UserRole::StationManager),
            _ => None,
        }
    }

    pub fn as_str(&self) -> &str {
        match self {
            UserRole::CheckInAgent => "check_in_agent",
            UserRole::BaggageSupervisor => "baggage_supervisor",
            UserRole::StationManager => "station_manager",
        }
    }

    pub fn display_name(&self) -> &str {
        match self {
            UserRole::CheckInAgent => "值机员",
            UserRole::BaggageSupervisor => "行李主管",
            UserRole::StationManager => "站点经理",
        }
    }

    pub fn next_handler_display_name(&self) -> &str {
        match self {
            UserRole::CheckInAgent => "行李主管-待办理",
            UserRole::BaggageSupervisor => "站点经理-待复核",
            UserRole::StationManager => "已完成",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum OrderStatus {
    PendingVerification,
    VerificationFailed,
    VerificationCompleted,
}

impl OrderStatus {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "pending_verification" => Some(OrderStatus::PendingVerification),
            "verification_failed" => Some(OrderStatus::VerificationFailed),
            "verification_completed" => Some(OrderStatus::VerificationCompleted),
            _ => None,
        }
    }

    pub fn as_str(&self) -> &str {
        match self {
            OrderStatus::PendingVerification => "pending_verification",
            OrderStatus::VerificationFailed => "verification_failed",
            OrderStatus::VerificationCompleted => "verification_completed",
        }
    }

    pub fn display_name(&self) -> &str {
        match self {
            OrderStatus::PendingVerification => "待核验",
            OrderStatus::VerificationFailed => "核验失败",
            OrderStatus::VerificationCompleted => "核验完成",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum ServiceType {
    SpecialPassenger,
    ServiceReservation,
    ArrivalTransfer,
}

impl ServiceType {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "special_passenger" => Some(ServiceType::SpecialPassenger),
            "service_reservation" => Some(ServiceType::ServiceReservation),
            "arrival_transfer" => Some(ServiceType::ArrivalTransfer),
            _ => None,
        }
    }

    pub fn as_str(&self) -> &str {
        match self {
            ServiceType::SpecialPassenger => "special_passenger",
            ServiceType::ServiceReservation => "service_reservation",
            ServiceType::ArrivalTransfer => "arrival_transfer",
        }
    }

    pub fn display_name(&self) -> &str {
        match self {
            ServiceType::SpecialPassenger => "特殊旅客",
            ServiceType::ServiceReservation => "服务预约",
            ServiceType::ArrivalTransfer => "到达交接",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Priority {
    High,
    Medium,
    Low,
}

impl Priority {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "high" => Some(Priority::High),
            "medium" => Some(Priority::Medium),
            "low" => Some(Priority::Low),
            _ => None,
        }
    }

    pub fn as_str(&self) -> &str {
        match self {
            Priority::High => "high",
            Priority::Medium => "medium",
            Priority::Low => "low",
        }
    }

    pub fn display_name(&self) -> &str {
        match self {
            Priority::High => "高",
            Priority::Medium => "中",
            Priority::Low => "低",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum ActionPhase {
    Correction,
    Processing,
    Review,
    Reject,
}

impl ActionPhase {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "correction" => Some(ActionPhase::Correction),
            "processing" => Some(ActionPhase::Processing),
            "review" => Some(ActionPhase::Review),
            "reject" => Some(ActionPhase::Reject),
            _ => None,
        }
    }

    pub fn as_str(&self) -> &str {
        match self {
            ActionPhase::Correction => "correction",
            ActionPhase::Processing => "processing",
            ActionPhase::Review => "review",
            ActionPhase::Reject => "reject",
        }
    }

    pub fn display_name(&self) -> &str {
        match self {
            ActionPhase::Correction => "补正",
            ActionPhase::Processing => "办理",
            ActionPhase::Review => "复核",
            ActionPhase::Reject => "退回",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthToken {
    pub token: String,
    pub user_id: Uuid,
    pub username: String,
    pub role: UserRole,
    pub display_name: String,
    pub created_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpecialServiceOrder {
    pub id: Uuid,
    pub order_no: String,
    pub passenger_name: String,
    pub passenger_id: String,
    pub flight_no: String,
    pub flight_date: String,
    pub service_type: ServiceType,
    pub priority: Priority,
    pub deadline: DateTime<Utc>,
    pub status: OrderStatus,
    pub current_handler: String,
    pub current_handler_role: String,
    pub responsible_person: String,
    pub abnormal_tags: Vec<String>,
    pub import_source: String,
    pub online_data: serde_json::Value,
    pub import_data: serde_json::Value,
    pub difference_fields: Vec<String>,
    pub result: Option<String>,
    pub reject_reason: Option<String>,
    pub audit_remark: Option<String>,
    pub last_action_phase: Option<String>,
    pub last_action_by: Option<String>,
    pub last_action_at: Option<String>,
    pub version: i32,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrderAttachment {
    pub id: Uuid,
    pub order_id: Uuid,
    pub file_name: String,
    pub file_type: String,
    pub file_size: i64,
    pub uploaded_by: String,
    pub uploaded_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditLog {
    pub id: Uuid,
    pub order_id: Uuid,
    pub operator: String,
    pub operator_role: String,
    pub operator_id: String,
    pub action: String,
    pub action_phase: Option<String>,
    pub old_status: Option<String>,
    pub new_status: Option<String>,
    pub old_handler: Option<String>,
    pub new_handler: Option<String>,
    pub remark: Option<String>,
    pub reject_reason: Option<String>,
    pub process_result: Option<String>,
    pub difference_fields_snapshot: Option<serde_json::Value>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchOperationRecord {
    pub id: Uuid,
    pub batch_no: String,
    pub operator: String,
    pub operator_role: String,
    pub action_phase: String,
    pub new_status: String,
    pub total_count: i32,
    pub success_count: i32,
    pub failed_count: i32,
    pub remark: Option<String>,
    pub created_at: DateTime<Utc>,
    pub items: Vec<BatchOperationItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchOperationItem {
    pub id: Uuid,
    pub batch_id: Uuid,
    pub order_id: Uuid,
    pub order_no: String,
    pub status: String,
    pub message: String,
    pub reject_reason: Option<String>,
    pub process_result: Option<String>,
    pub difference_fields: Option<Vec<String>>,
    pub operator: String,
    pub operator_role: String,
    pub action_phase: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchResult {
    pub batch_id: String,
    pub batch_no: String,
    pub total: i32,
    pub success: i32,
    pub failed: i32,
    pub operator: String,
    pub operator_role: String,
    pub action_phase: String,
    pub created_at: String,
    pub items: Vec<BatchResultItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchResultItem {
    pub order_id: Uuid,
    pub order_no: String,
    pub status: String,
    pub message: String,
    pub reject_reason: Option<String>,
    pub process_result: Option<String>,
    pub difference_fields: Vec<String>,
    pub operator: String,
    pub operator_role: String,
    pub action_phase: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct OrderListQuery {
    pub status: Option<String>,
    pub service_type: Option<String>,
    pub priority: Option<String>,
    pub keyword: Option<String>,
    pub page: Option<i32>,
    pub page_size: Option<i32>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct StatusUpdateRequest {
    pub action_type: String,
    pub remark: Option<String>,
    pub reject_reason: Option<String>,
    pub result: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct BatchUpdateRequest {
    pub order_ids: Vec<String>,
    pub action_type: String,
    pub remark: Option<String>,
    pub reject_reason: Option<String>,
    pub result: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct LoginResponse {
    pub user: User,
    pub token: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}
