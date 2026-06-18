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

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum CurrentStep {
    Draft,
    PendingSupervisor,
    CorrectionResubmitted,
    PendingChief,
    CorrectionPending,
    Completed,
}

impl CurrentStep {
    pub fn from_inspection(inspection: &UnitInspection) -> Self {
        let status = InspectionStatus::from_str(&inspection.status);
        match status {
            Some(InspectionStatus::ExceptionReturn) => CurrentStep::CorrectionPending,
            Some(InspectionStatus::SignCompleted) => CurrentStep::Completed,
            Some(InspectionStatus::PendingSign) => {
                if inspection.reviewed_by.is_some() {
                    CurrentStep::PendingChief
                } else if inspection.handled_by.is_some() {
                    CurrentStep::PendingChief
                } else if inspection.data_category == DataCategory::ReturnCorrection.to_str()
                    && inspection.submitted_at.is_some()
                {
                    CurrentStep::CorrectionResubmitted
                } else if inspection.submitted_at.is_some() {
                    CurrentStep::PendingSupervisor
                } else {
                    CurrentStep::Draft
                }
            }
            None => CurrentStep::Draft,
        }
    }

    pub fn to_str(&self) -> &'static str {
        match self {
            CurrentStep::Draft => "draft",
            CurrentStep::PendingSupervisor => "pending_supervisor",
            CurrentStep::CorrectionResubmitted => "correction_resubmitted",
            CurrentStep::PendingChief => "pending_chief",
            CurrentStep::CorrectionPending => "correction_pending",
            CurrentStep::Completed => "completed",
        }
    }

    pub fn display_name(&self) -> &'static str {
        match self {
            CurrentStep::Draft => "草稿",
            CurrentStep::PendingSupervisor => "待监督员办理",
            CurrentStep::CorrectionResubmitted => "补正重提",
            CurrentStep::PendingChief => "待负责人复核",
            CurrentStep::CorrectionPending => "待文员补正",
            CurrentStep::Completed => "已完成",
        }
    }

    pub fn get_assignee(&self, inspection: &UnitInspection) -> AssigneeInfo {
        match self {
            CurrentStep::Draft => AssigneeInfo {
                role: UserRole::Clerk.to_str().to_string(),
                role_display: UserRole::Clerk.display_name().to_string(),
                user_id: Some(inspection.created_by.clone()),
                user_name: None,
            },
            CurrentStep::PendingSupervisor | CurrentStep::CorrectionResubmitted => AssigneeInfo {
                role: UserRole::Supervisor.to_str().to_string(),
                role_display: UserRole::Supervisor.display_name().to_string(),
                user_id: None,
                user_name: None,
            },
            CurrentStep::PendingChief => AssigneeInfo {
                role: UserRole::StationChief.to_str().to_string(),
                role_display: UserRole::StationChief.display_name().to_string(),
                user_id: None,
                user_name: None,
            },
            CurrentStep::CorrectionPending => AssigneeInfo {
                role: UserRole::Clerk.to_str().to_string(),
                role_display: UserRole::Clerk.display_name().to_string(),
                user_id: Some(inspection.created_by.clone()),
                user_name: None,
            },
            CurrentStep::Completed => AssigneeInfo {
                role: "".to_string(),
                role_display: "".to_string(),
                user_id: None,
                user_name: None,
            },
        }
    }

    pub fn get_available_actions(&self, _inspection: &UnitInspection) -> Vec<ActionInfo> {
        let mut actions: Vec<AvailableAction> = Vec::new();
        match self {
            CurrentStep::Draft => {
                actions.push(AvailableAction::ClerkSubmit);
            }
            CurrentStep::PendingSupervisor | CurrentStep::CorrectionResubmitted => {
                actions.push(AvailableAction::SupervisorVerifyPass);
                actions.push(AvailableAction::SupervisorExceptionReturn);
            }
            CurrentStep::PendingChief => {
                actions.push(AvailableAction::ChiefConfirm);
            }
            CurrentStep::CorrectionPending => {
                actions.push(AvailableAction::ClerkCorrectionSubmit);
            }
            CurrentStep::Completed => {}
        }
        actions.iter().map(ActionInfo::from_enum).collect()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum AvailableAction {
    ClerkSubmit,
    ClerkCorrectionSubmit,
    SupervisorVerifyPass,
    SupervisorExceptionReturn,
    ChiefConfirm,
}

impl AvailableAction {
    pub fn to_str(&self) -> &'static str {
        match self {
            AvailableAction::ClerkSubmit => "clerk_submit",
            AvailableAction::ClerkCorrectionSubmit => "clerk_correction_submit",
            AvailableAction::SupervisorVerifyPass => "supervisor_verify_pass",
            AvailableAction::SupervisorExceptionReturn => "supervisor_exception_return",
            AvailableAction::ChiefConfirm => "chief_confirm",
        }
    }

    pub fn display_name(&self) -> &'static str {
        match self {
            AvailableAction::ClerkSubmit => "提交检查单",
            AvailableAction::ClerkCorrectionSubmit => "补正后重新提交",
            AvailableAction::SupervisorVerifyPass => "核验通过",
            AvailableAction::SupervisorExceptionReturn => "异常回传",
            AvailableAction::ChiefConfirm => "确认归档",
        }
    }

    pub fn required_role(&self) -> UserRole {
        match self {
            AvailableAction::ClerkSubmit => UserRole::Clerk,
            AvailableAction::ClerkCorrectionSubmit => UserRole::Clerk,
            AvailableAction::SupervisorVerifyPass => UserRole::Supervisor,
            AvailableAction::SupervisorExceptionReturn => UserRole::Supervisor,
            AvailableAction::ChiefConfirm => UserRole::StationChief,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActionInfo {
    pub action: String,
    pub action_display: String,
    pub required_role: String,
    pub required_role_display: String,
}

impl ActionInfo {
    pub fn from_enum(action: &AvailableAction) -> Self {
        ActionInfo {
            action: action.to_str().to_string(),
            action_display: action.display_name().to_string(),
            required_role: action.required_role().to_str().to_string(),
            required_role_display: action.required_role().display_name().to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssigneeInfo {
    pub role: String,
    pub role_display: String,
    pub user_id: Option<String>,
    pub user_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InspectionDetailResponse {
    pub id: String,
    pub batch_no: String,
    pub unit_name: String,
    pub unit_address: String,
    pub unit_contact: String,
    pub unit_phone: String,
    pub inspection_type: String,
    pub import_source: String,
    pub status: String,
    pub status_display: String,
    pub data_category: String,
    pub data_category_display: String,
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
    pub diff_fields: Vec<InspectionDiffField>,
    pub has_diff: bool,
    pub current_step: String,
    pub current_step_display: String,
    pub current_assignee: AssigneeInfo,
    pub available_actions: Vec<ActionInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InspectionSummaryResponse {
    pub id: String,
    pub batch_no: String,
    pub unit_name: String,
    pub unit_address: String,
    pub unit_contact: String,
    pub unit_phone: String,
    pub inspection_type: String,
    pub import_source: String,
    pub status: String,
    pub status_display: String,
    pub data_category: String,
    pub data_category_display: String,
    pub created_by: String,
    pub handled_by: Option<String>,
    pub reviewed_by: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub submitted_at: Option<DateTime<Utc>>,
    pub handled_at: Option<DateTime<Utc>>,
    pub reviewed_at: Option<DateTime<Utc>>,
    pub current_step: String,
    pub current_step_display: String,
    pub current_assignee: AssigneeInfo,
    pub available_actions: Vec<ActionInfo>,
}

pub fn build_detail_response(
    inspection: UnitInspection,
    diff_fields: Vec<InspectionDiffField>,
) -> InspectionDetailResponse {
    let has_diff = !diff_fields.is_empty();
    let status = InspectionStatus::from_str(&inspection.status)
        .unwrap_or(InspectionStatus::PendingSign);
    let data_category = DataCategory::from_str(&inspection.data_category)
        .unwrap_or(DataCategory::Smooth);
    let current_step = CurrentStep::from_inspection(&inspection);
    let current_assignee = current_step.get_assignee(&inspection);
    let available_actions = current_step.get_available_actions(&inspection);

    InspectionDetailResponse {
        id: inspection.id,
        batch_no: inspection.batch_no,
        unit_name: inspection.unit_name,
        unit_address: inspection.unit_address,
        unit_contact: inspection.unit_contact,
        unit_phone: inspection.unit_phone,
        inspection_type: inspection.inspection_type,
        import_source: inspection.import_source,
        status: inspection.status,
        status_display: status.display_name().to_string(),
        data_category: inspection.data_category,
        data_category_display: data_category.display_name().to_string(),
        evidence: inspection.evidence,
        exception_reason: inspection.exception_reason,
        correction_note: inspection.correction_note,
        imported_record_json: inspection.imported_record_json,
        online_record_json: inspection.online_record_json,
        created_by: inspection.created_by,
        handled_by: inspection.handled_by,
        reviewed_by: inspection.reviewed_by,
        created_at: inspection.created_at,
        updated_at: inspection.updated_at,
        submitted_at: inspection.submitted_at,
        handled_at: inspection.handled_at,
        reviewed_at: inspection.reviewed_at,
        diff_fields,
        has_diff,
        current_step: current_step.to_str().to_string(),
        current_step_display: current_step.display_name().to_string(),
        current_assignee,
        available_actions,
    }
}

pub fn build_summary_response(inspection: UnitInspection) -> InspectionSummaryResponse {
    let status = InspectionStatus::from_str(&inspection.status)
        .unwrap_or(InspectionStatus::PendingSign);
    let data_category = DataCategory::from_str(&inspection.data_category)
        .unwrap_or(DataCategory::Smooth);
    let current_step = CurrentStep::from_inspection(&inspection);
    let current_assignee = current_step.get_assignee(&inspection);
    let available_actions = current_step.get_available_actions(&inspection);

    InspectionSummaryResponse {
        id: inspection.id,
        batch_no: inspection.batch_no,
        unit_name: inspection.unit_name,
        unit_address: inspection.unit_address,
        unit_contact: inspection.unit_contact,
        unit_phone: inspection.unit_phone,
        inspection_type: inspection.inspection_type,
        import_source: inspection.import_source,
        status: inspection.status,
        status_display: status.display_name().to_string(),
        data_category: inspection.data_category,
        data_category_display: data_category.display_name().to_string(),
        created_by: inspection.created_by,
        handled_by: inspection.handled_by,
        reviewed_by: inspection.reviewed_by,
        created_at: inspection.created_at,
        updated_at: inspection.updated_at,
        submitted_at: inspection.submitted_at,
        handled_at: inspection.handled_at,
        reviewed_at: inspection.reviewed_at,
        current_step: current_step.to_str().to_string(),
        current_step_display: current_step.display_name().to_string(),
        current_assignee,
        available_actions,
    }
}
