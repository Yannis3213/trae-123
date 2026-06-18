use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum UserRole {
    Clerk,
    Supervisor,
    StationChief,
}

impl UserRole {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "clerk" => Some(UserRole::Clerk),
            "supervisor" => Some(UserRole::Supervisor),
            "station_chief" => Some(UserRole::StationChief),
            _ => None,
        }
    }
    pub fn to_str(&self) -> &'static str {
        match self {
            UserRole::Clerk => "clerk",
            UserRole::Supervisor => "supervisor",
            UserRole::StationChief => "station_chief",
        }
    }
    pub fn display_name(&self) -> &'static str {
        match self {
            UserRole::Clerk => "消防文员",
            UserRole::Supervisor => "防火监督员",
            UserRole::StationChief => "站点负责人",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct User {
    pub id: String,
    pub username: String,
    pub password_hash: String,
    pub display_name: String,
    pub role: String,
    pub created_at: DateTime<Utc>,
}

impl User {
    pub fn role_enum(&self) -> UserRole {
        UserRole::from_str(&self.role).unwrap_or(UserRole::Clerk)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum InspectionStatus {
    PendingSign,
    ExceptionReturn,
    SignCompleted,
}

impl InspectionStatus {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "pending_sign" => Some(InspectionStatus::PendingSign),
            "exception_return" => Some(InspectionStatus::ExceptionReturn),
            "sign_completed" => Some(InspectionStatus::SignCompleted),
            _ => None,
        }
    }
    pub fn to_str(&self) -> &'static str {
        match self {
            InspectionStatus::PendingSign => "pending_sign",
            InspectionStatus::ExceptionReturn => "exception_return",
            InspectionStatus::SignCompleted => "sign_completed",
        }
    }
    pub fn display_name(&self) -> &'static str {
        match self {
            InspectionStatus::PendingSign => "待签收",
            InspectionStatus::ExceptionReturn => "异常回传",
            InspectionStatus::SignCompleted => "签收完成",
        }
    }
    pub fn tab_label(&self) -> &'static str {
        self.display_name()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum DataCategory {
    Smooth,
    MissingMaterial,
    Timeout,
    ReturnCorrection,
    StatusConflict,
}

impl DataCategory {
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "smooth" => Some(DataCategory::Smooth),
            "missing_material" => Some(DataCategory::MissingMaterial),
            "timeout" => Some(DataCategory::Timeout),
            "return_correction" => Some(DataCategory::ReturnCorrection),
            "status_conflict" => Some(DataCategory::StatusConflict),
            _ => None,
        }
    }
    pub fn to_str(&self) -> &'static str {
        match self {
            DataCategory::Smooth => "smooth",
            DataCategory::MissingMaterial => "missing_material",
            DataCategory::Timeout => "timeout",
            DataCategory::ReturnCorrection => "return_correction",
            DataCategory::StatusConflict => "status_conflict",
        }
    }
    pub fn display_name(&self) -> &'static str {
        match self {
            DataCategory::Smooth => "顺利",
            DataCategory::MissingMaterial => "缺料",
            DataCategory::Timeout => "超时",
            DataCategory::ReturnCorrection => "退回补正",
            DataCategory::StatusConflict => "状态冲突",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct UnitInspection {
    pub id: String,
    pub batch_no: String,
    pub unit_name: String,
    pub unit_address: String,
    pub unit_contact: String,
    pub unit_phone: String,
    pub inspection_type: String,
    pub import_source: String,
    pub status: String,
    pub data_category: String,
    pub evidence: Option<String>,
    pub exception_reason: Option<String>,
    pub correction_note: Option<String>,
    pub imported_record_json: Option<String>,
    pub online_record_json: Option<String>,
    pub created_by: String,
    pub handled_by: Option<String>,
    pub reviewed_by: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub submitted_at: Option<DateTime<Utc>>,
    pub handled_at: Option<DateTime<Utc>>,
    pub reviewed_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InspectionDiffField {
    pub field_name: String,
    pub field_label: String,
    pub imported_value: Option<String>,
    pub online_value: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct AuditLog {
    pub id: String,
    pub inspection_id: String,
    pub user_id: String,
    pub user_name: String,
    pub user_role: String,
    pub action: String,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub remark: Option<String>,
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
    pub user: UserInfo,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserInfo {
    pub id: String,
    pub username: String,
    pub display_name: String,
    pub role: String,
    pub role_display: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateInspectionRequest {
    pub batch_no: String,
    pub unit_name: String,
    pub unit_address: String,
    pub unit_contact: String,
    pub unit_phone: String,
    pub inspection_type: String,
    pub import_source: String,
    pub data_category: String,
    pub imported_record_json: Option<String>,
    pub online_record_json: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateInspectionRequest {
    pub batch_no: Option<String>,
    pub unit_name: Option<String>,
    pub unit_address: Option<String>,
    pub unit_contact: Option<String>,
    pub unit_phone: Option<String>,
    pub inspection_type: Option<String>,
    pub import_source: Option<String>,
    pub data_category: Option<String>,
    pub evidence: Option<String>,
    pub exception_reason: Option<String>,
    pub correction_note: Option<String>,
    pub imported_record_json: Option<String>,
    pub online_record_json: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatusTransitionRequest {
    pub target_status: String,
    pub evidence: Option<String>,
    pub exception_reason: Option<String>,
    pub correction_note: Option<String>,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaginatedResponse<T> {
    pub items: Vec<T>,
    pub total: i64,
    pub page: i64,
    pub page_size: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InspectionStatistics {
    pub total: i64,
    pub pending_sign: i64,
    pub exception_return: i64,
    pub sign_completed: i64,
    pub by_category: std::collections::HashMap<String, i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub username: String,
    pub role: String,
    pub exp: usize,
}

pub fn new_id() -> String {
    Uuid::new_v4().to_string()
}
