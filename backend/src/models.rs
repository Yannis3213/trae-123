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
    pub responsible_person: String,
    pub abnormal_tags: Vec<String>,
    pub import_source: String,
    pub online_data: serde_json::Value,
    pub import_data: serde_json::Value,
    pub difference_fields: Vec<String>,
    pub result: Option<String>,
    pub reject_reason: Option<String>,
    pub audit_remark: Option<String>,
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
    pub action: String,
    pub old_status: Option<String>,
    pub new_status: Option<String>,
    pub remark: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchResult {
    pub total: i32,
    pub success: i32,
    pub failed: i32,
    pub items: Vec<BatchResultItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchResultItem {
    pub order_id: Uuid,
    pub order_no: String,
    pub status: String,
    pub message: String,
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
    pub new_status: String,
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
