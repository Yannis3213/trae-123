use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum UserRole {
    Optometrist,
    Ophthalmologist,
    OperationsManager,
}

impl std::str::FromStr for UserRole {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s {
            "optometrist" => Ok(UserRole::Optometrist),
            "ophthalmologist" => Ok(UserRole::Ophthalmologist),
            "operations_manager" => Ok(UserRole::OperationsManager),
            _ => Err(format!("Invalid role: {}", s)),
        }
    }
}

impl std::fmt::Display for UserRole {
    fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        match self {
            UserRole::Optometrist => write!(f, "optometrist"),
            UserRole::Ophthalmologist => write!(f, "ophthalmologist"),
            UserRole::OperationsManager => write!(f, "operations_manager"),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: String,
    pub username: String,
    pub password_hash: String,
    pub real_name: String,
    pub role: UserRole,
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
    pub real_name: String,
    pub role: UserRole,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum OrderStatus {
    PendingCorrection,
    UnderReview,
    DoctorApproved,
    Completed,
    Rejected,
}

impl std::str::FromStr for OrderStatus {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s {
            "pending_correction" => Ok(OrderStatus::PendingCorrection),
            "under_review" => Ok(OrderStatus::UnderReview),
            "doctor_approved" => Ok(OrderStatus::DoctorApproved),
            "completed" => Ok(OrderStatus::Completed),
            "rejected" => Ok(OrderStatus::Rejected),
            _ => Err(format!("Invalid status: {}", s)),
        }
    }
}

impl std::fmt::Display for OrderStatus {
    fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        match self {
            OrderStatus::PendingCorrection => write!(f, "pending_correction"),
            OrderStatus::UnderReview => write!(f, "under_review"),
            OrderStatus::DoctorApproved => write!(f, "doctor_approved"),
            OrderStatus::Completed => write!(f, "completed"),
            OrderStatus::Rejected => write!(f, "rejected"),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EyeExamRecord {
    pub left_sphere: f32,
    pub left_cylinder: f32,
    pub left_axis: i32,
    pub right_sphere: f32,
    pub right_cylinder: f32,
    pub right_axis: i32,
    pub pd: f32,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LensOrderInfo {
    pub left_lens_type: String,
    pub right_lens_type: String,
    pub left_lens_material: String,
    pub right_lens_material: String,
    pub frame_model: String,
    pub frame_color: String,
    pub order_deadline: DateTime<Utc>,
    pub ordered_at: Option<DateTime<Utc>>,
    pub supplier_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PickupNotification {
    pub notified_at: Option<DateTime<Utc>>,
    pub notification_method: String,
    pub notification_evidence: String,
    pub picked_up_at: Option<DateTime<Utc>>,
    pub recipient_name: Option<String>,
    pub recipient_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GlassesOrder {
    pub id: String,
    pub order_no: String,
    pub patient_name: String,
    pub patient_phone: String,
    pub patient_id_card: Option<String>,
    pub exam_record: Option<EyeExamRecord>,
    pub exam_evidence_attachments: Vec<AttachmentRef>,
    pub lens_order: Option<LensOrderInfo>,
    pub lens_order_evidence_attachments: Vec<AttachmentRef>,
    pub pickup_notification: Option<PickupNotification>,
    pub pickup_evidence_attachments: Vec<AttachmentRef>,
    pub status: OrderStatus,
    pub created_by: String,
    pub created_by_name: String,
    pub created_at: DateTime<Utc>,
    pub updated_by: Option<String>,
    pub updated_at: Option<DateTime<Utc>>,
    pub version: i32,
    pub correction_notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AttachmentRef {
    pub id: String,
    pub file_name: String,
    pub file_type: String,
    pub uploaded_at: DateTime<Utc>,
    pub uploaded_by: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateOrderRequest {
    pub patient_name: String,
    pub patient_phone: String,
    pub patient_id_card: Option<String>,
    pub exam_record: Option<EyeExamRecord>,
    pub lens_order: Option<LensOrderInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CorrectionRequest {
    pub order_id: String,
    pub patient_name: Option<String>,
    pub patient_phone: Option<String>,
    pub exam_record: Option<EyeExamRecord>,
    pub lens_order: Option<LensOrderInfo>,
    pub pickup_notification: Option<PickupNotification>,
    pub correction_notes: String,
    pub expected_version: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessRequest {
    pub order_id: String,
    pub action: ProcessAction,
    pub notes: String,
    pub expected_version: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum ProcessAction {
    SubmitForReview,
    Approve,
    Reject,
    Complete,
    SendBackForCorrection,
}

impl std::str::FromStr for ProcessAction {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s {
            "submit_for_review" => Ok(ProcessAction::SubmitForReview),
            "approve" => Ok(ProcessAction::Approve),
            "reject" => Ok(ProcessAction::Reject),
            "complete" => Ok(ProcessAction::Complete),
            "send_back_for_correction" => Ok(ProcessAction::SendBackForCorrection),
            _ => Err(format!("Invalid action: {}", s)),
        }
    }
}

impl std::fmt::Display for ProcessAction {
    fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        match self {
            ProcessAction::SubmitForReview => write!(f, "submit_for_review"),
            ProcessAction::Approve => write!(f, "approve"),
            ProcessAction::Reject => write!(f, "reject"),
            ProcessAction::Complete => write!(f, "complete"),
            ProcessAction::SendBackForCorrection => write!(f, "send_back_for_correction"),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessingRecord {
    pub id: String,
    pub order_id: String,
    pub processed_by: String,
    pub processed_by_name: String,
    pub action: String,
    pub previous_status: String,
    pub new_status: String,
    pub notes: String,
    pub processed_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditNote {
    pub id: String,
    pub order_id: String,
    pub author: String,
    pub author_name: String,
    pub content: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExceptionRecord {
    pub id: String,
    pub order_id: String,
    pub exception_type: ExceptionType,
    pub reason: String,
    pub operation: String,
    pub operator: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum ExceptionType {
    MissingEvidence,
    PermissionDenied,
    VersionConflict,
    StatusConflict,
    DuplicateRecord,
    OverwriteAttempt,
    DeadlineExceeded,
}

impl std::str::FromStr for ExceptionType {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s {
            "missing_evidence" => Ok(ExceptionType::MissingEvidence),
            "permission_denied" => Ok(ExceptionType::PermissionDenied),
            "version_conflict" => Ok(ExceptionType::VersionConflict),
            "status_conflict" => Ok(ExceptionType::StatusConflict),
            "duplicate_record" => Ok(ExceptionType::DuplicateRecord),
            "overwrite_attempt" => Ok(ExceptionType::OverwriteAttempt),
            "deadline_exceeded" => Ok(ExceptionType::DeadlineExceeded),
            _ => Err(format!("Invalid exception type: {}", s)),
        }
    }
}

impl std::fmt::Display for ExceptionType {
    fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        match self {
            ExceptionType::MissingEvidence => write!(f, "missing_evidence"),
            ExceptionType::PermissionDenied => write!(f, "permission_denied"),
            ExceptionType::VersionConflict => write!(f, "version_conflict"),
            ExceptionType::StatusConflict => write!(f, "status_conflict"),
            ExceptionType::DuplicateRecord => write!(f, "duplicate_record"),
            ExceptionType::OverwriteAttempt => write!(f, "overwrite_attempt"),
            ExceptionType::DeadlineExceeded => write!(f, "deadline_exceeded"),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchProcessItem {
    pub order_id: String,
    pub expected_version: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchProcessResult {
    pub total: usize,
    pub success_count: usize,
    pub failed_count: usize,
    pub success_ids: Vec<String>,
    pub failures: Vec<BatchFailure>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchFailure {
    pub order_id: String,
    pub exception_type: ExceptionType,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrderStatistics {
    pub pending_correction: i64,
    pub under_review: i64,
    pub doctor_approved: i64,
    pub completed: i64,
    pub total: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HistoryTraceQuery {
    pub order_no: Option<String>,
    pub patient_name: Option<String>,
    pub patient_phone: Option<String>,
    pub patient_id_card: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DuplicateBlockResult {
    pub blocked: bool,
    pub reason: String,
    pub existing_order_id: Option<String>,
    pub existing_order_no: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiResponse<T: Serialize> {
    pub success: bool,
    pub code: i32,
    pub message: String,
    pub data: Option<T>,
}

impl<T: Serialize> ApiResponse<T> {
    pub fn ok(data: T) -> Self {
        ApiResponse {
            success: true,
            code: 200,
            message: "操作成功".to_string(),
            data: Some(data),
        }
    }

    pub fn ok_no_data(msg: &str) -> Self {
        ApiResponse {
            success: true,
            code: 200,
            message: msg.to_string(),
            data: None,
        }
    }

    pub fn err(code: i32, msg: &str) -> Self {
        ApiResponse {
            success: false,
            code,
            message: msg.to_string(),
            data: None,
        }
    }
}
