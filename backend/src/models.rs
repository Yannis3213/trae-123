use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ReservationStatus {
    #[serde(rename = "待派发")]
    PendingDispatch,
    #[serde(rename = "处理中")]
    Processing,
    #[serde(rename = "已关闭")]
    Closed,
}

impl ReservationStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            ReservationStatus::PendingDispatch => "待派发",
            ReservationStatus::Processing => "处理中",
            ReservationStatus::Closed => "已关闭",
        }
    }

    pub fn from_str(s: &str) -> Self {
        match s {
            "处理中" => ReservationStatus::Processing,
            "已关闭" => ReservationStatus::Closed,
            _ => ReservationStatus::PendingDispatch,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum UserRole {
    #[serde(rename = "实验助教")]
    TA,
    #[serde(rename = "实验室管理员")]
    Admin,
    #[serde(rename = "学院负责人")]
    Dean,
}

impl UserRole {
    pub fn as_str(&self) -> &'static str {
        match self {
            UserRole::TA => "实验助教",
            UserRole::Admin => "实验室管理员",
            UserRole::Dean => "学院负责人",
        }
    }

    pub fn from_str(s: &str) -> Self {
        match s {
            "实验室管理员" => UserRole::Admin,
            "学院负责人" => UserRole::Dean,
            _ => UserRole::TA,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum RecordSource {
    #[serde(rename = "原始记录")]
    Original,
    #[serde(rename = "补录记录")]
    Supplemental,
}

impl RecordSource {
    pub fn as_str(&self) -> &'static str {
        match self {
            RecordSource::Original => "原始记录",
            RecordSource::Supplemental => "补录记录",
        }
    }

    pub fn from_str(s: &str) -> Self {
        match s {
            "补录记录" => RecordSource::Supplemental,
            _ => RecordSource::Original,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: String,
    pub username: String,
    pub name: String,
    pub role: UserRole,
    pub college: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MaterialItem {
    pub name: String,
    pub spec: String,
    pub quantity: i32,
    pub unit: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SafetyConfirmation {
    pub safety_briefing: bool,
    pub equipment_check: bool,
    pub emergency_kit_check: bool,
    pub operator_name: String,
    pub operator_id: String,
    pub confirmed_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExperimentReservation {
    pub id: String,
    pub reservation_no: String,
    pub course_name: String,
    pub experiment_name: String,
    pub lab_room: String,
    pub class_name: String,
    pub student_count: i32,
    pub ta_name: String,
    pub ta_id: String,
    pub scheduled_date: String,
    pub scheduled_time_slot: String,
    pub status: ReservationStatus,
    pub handler_id: Option<String>,
    pub handler_name: Option<String>,
    pub version: i32,
    pub audit_remark: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub materials: Vec<MaterialItem>,
    pub safety: SafetyConfirmation,
    pub experiment_purpose: String,
    pub experiment_content: String,
    pub dean_opinion: Option<String>,
    pub close_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReservationRecord {
    pub id: String,
    pub reservation_id: String,
    pub source: RecordSource,
    pub submitted_by: String,
    pub submitted_by_id: String,
    pub submitted_at: DateTime<Utc>,
    pub record_data: serde_json::Value,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditLog {
    pub id: String,
    pub reservation_id: String,
    pub operator_id: String,
    pub operator_name: String,
    pub operator_role: String,
    pub action: String,
    pub previous_status: String,
    pub new_status: String,
    pub failure_reason: Option<String>,
    pub remark: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BulkResultItem {
    pub reservation_id: String,
    pub reservation_no: String,
    pub success: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BulkResult {
    pub total: i32,
    pub success_count: i32,
    pub failure_count: i32,
    pub results: Vec<BulkResultItem>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateReservationRequest {
    pub operator_id: String,
    pub course_name: String,
    pub experiment_name: String,
    pub lab_room: String,
    pub class_name: String,
    pub student_count: i32,
    pub ta_name: String,
    pub ta_id: String,
    pub scheduled_date: String,
    pub scheduled_time_slot: String,
    pub materials: Vec<MaterialItem>,
    pub safety: SafetyConfirmation,
    pub experiment_purpose: String,
    pub experiment_content: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateReservationRequest {
    pub reservation_id: String,
    pub version: i32,
    pub operator_id: String,
    pub course_name: Option<String>,
    pub experiment_name: Option<String>,
    pub lab_room: Option<String>,
    pub class_name: Option<String>,
    pub student_count: Option<i32>,
    pub scheduled_date: Option<String>,
    pub scheduled_time_slot: Option<String>,
    pub materials: Option<Vec<MaterialItem>>,
    pub safety: Option<SafetyConfirmation>,
    pub experiment_purpose: Option<String>,
    pub experiment_content: Option<String>,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct StatusTransitionRequest {
    pub reservation_id: String,
    pub version: i32,
    pub operator_id: String,
    pub new_status: String,
    pub remark: Option<String>,
    pub dean_opinion: Option<String>,
    pub close_reason: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct BulkStatusTransitionRequest {
    pub reservation_ids: Vec<String>,
    pub versions: Vec<i32>,
    pub operator_id: String,
    pub new_status: String,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SupplementalRecordRequest {
    pub reservation_id: String,
    pub operator_id: String,
    pub record_data: serde_json::Value,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ExportRequest {
    pub status_filter: Option<String>,
    pub date_from: Option<String>,
    pub date_to: Option<String>,
    pub keyword: Option<String>,
}
