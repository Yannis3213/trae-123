use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct User {
    pub id: String,
    pub username: String,
    pub password: String,
    pub role: String,
    pub real_name: String,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LoginResponse {
    pub token: String,
    pub user: UserInfo,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct UserInfo {
    pub id: String,
    pub username: String,
    pub role: String,
    pub real_name: String,
}

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum ApplicationStatus {
    PendingSign,
    AbnormalReturn,
    Signed,
}

impl ApplicationStatus {
    pub fn as_str(&self) -> &str {
        match self {
            ApplicationStatus::PendingSign => "pending_sign",
            ApplicationStatus::AbnormalReturn => "abnormal_return",
            ApplicationStatus::Signed => "signed",
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "pending_sign" => Some(ApplicationStatus::PendingSign),
            "abnormal_return" => Some(ApplicationStatus::AbnormalReturn),
            "signed" => Some(ApplicationStatus::Signed),
            _ => None,
        }
    }

    pub fn display(&self) -> &str {
        match self {
            ApplicationStatus::PendingSign => "待签收",
            ApplicationStatus::AbnormalReturn => "异常回传",
            ApplicationStatus::Signed => "签收完成",
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FosterApplication {
    pub id: String,
    pub clue_no: String,
    pub owner_name: String,
    pub owner_phone: String,
    pub pet_name: String,
    pub pet_type: String,
    pub pet_breed: String,
    pub pet_age: i32,
    pub pet_gender: String,
    pub appointment_date: String,
    pub start_date: String,
    pub end_date: String,
    pub status: String,
    pub health_check_status: String,
    pub pickup_confirm_status: String,
    pub current_handler: Option<String>,
    pub current_handler_name: Option<String>,
    pub deadline: Option<String>,
    pub is_overdue: i32,
    pub last_conflict_reason: Option<String>,
    pub last_correction_target: Option<String>,
    pub last_preserved_status: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CreateApplicationRequest {
    pub clue_no: String,
    pub owner_name: String,
    pub owner_phone: String,
    pub pet_name: String,
    pub pet_type: String,
    pub pet_breed: String,
    pub pet_age: i32,
    pub pet_gender: String,
    pub appointment_date: String,
    pub start_date: String,
    pub end_date: String,
    pub handler_id: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct UpdateStatusRequest {
    pub operator_id: String,
    pub to_status: String,
    pub correction_reason: Option<String>,
    pub return_opinion: Option<String>,
    pub previous_handler_result: Option<String>,
    pub evidence: Option<serde_json::Value>,
    pub health_check_status: Option<String>,
    pub pickup_confirm_status: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct UpdateStatusResponse {
    pub success: bool,
    pub conflict: bool,
    pub message: String,
    pub need_correction_from: Option<String>,
    pub preserved_status: Option<String>,
    pub conflict_reason: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AuditLog {
    pub id: String,
    pub application_id: Option<String>,
    pub clue_no: Option<String>,
    pub operator_id: String,
    pub operator_name: String,
    pub action: String,
    pub action_type: String,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub reason: Option<String>,
    pub evidence: Option<String>,
    pub correction_target: Option<String>,
    pub previous_handler_id: Option<String>,
    pub previous_result: Option<String>,
    pub status_conflict: i32,
    pub preserved_status: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CorrectionRequest {
    pub id: String,
    pub application_id: String,
    pub clue_no: String,
    pub requester_id: String,
    pub requester_name: String,
    pub target_handler: String,
    pub target_handler_id: Option<String>,
    pub reason: String,
    pub field_list: String,
    pub conflict_type: String,
    pub status: String,
    pub created_at: String,
    pub resolved_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BatchImportItem {
    pub row_index: i32,
    pub clue_no: Option<String>,
    pub owner_name: String,
    pub owner_phone: String,
    pub pet_name: String,
    pub pet_type: String,
    pub pet_breed: String,
    pub pet_age: i32,
    pub pet_gender: String,
    pub appointment_date: String,
    pub start_date: String,
    pub end_date: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BatchImportRequest {
    pub operator_id: String,
    pub operator_name: String,
    pub filename: String,
    pub items: Vec<BatchImportItem>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BatchImportResultItem {
    pub row_index: i32,
    pub clue_no: Option<String>,
    pub success: bool,
    pub error_message: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BatchImportResponse {
    pub batch_id: String,
    pub total_count: i32,
    pub success_count: i32,
    pub failed_count: i32,
    pub items: Vec<BatchImportResultItem>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BatchImportRecord {
    pub id: String,
    pub filename: String,
    pub operator_id: String,
    pub operator_name: String,
    pub total_count: i32,
    pub success_count: i32,
    pub failed_count: i32,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ApplicationQueryParams {
    pub clue_no: Option<String>,
    pub status: Option<String>,
    pub owner_name: Option<String>,
    pub handler_id: Option<String>,
    pub overdue_only: Option<bool>,
    pub health_check_status: Option<String>,
    pub pickup_confirm_status: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SystemConfig {
    pub frontend_port: String,
    pub backend_port: String,
    pub api_base_url: String,
    pub allowed_origins: Vec<String>,
    pub data_version: String,
    pub db_path: String,
    pub initialized_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CorsMatchInfo {
    pub request_origin: Option<String>,
    pub is_allowed: bool,
    pub matched_origin: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SystemConfigDetail {
    pub config: SystemConfig,
    pub init_audit: Option<AuditLog>,
    pub cors_match: CorsMatchInfo,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ApiResponse<T: Serialize> {
    pub code: i32,
    pub message: String,
    pub data: Option<T>,
}

impl<T: Serialize> ApiResponse<T> {
    pub fn ok(data: T) -> Self {
        ApiResponse {
            code: 0,
            message: "success".to_string(),
            data: Some(data),
        }
    }

    pub fn error(message: &str) -> Self {
        ApiResponse {
            code: -1,
            message: message.to_string(),
            data: None,
        }
    }
}
