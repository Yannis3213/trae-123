use serde::{Deserialize, Serialize};
use chrono::{DateTime, Local};

pub const ROLE_REGISTRAR: &str = "REGISTRAR";
pub const ROLE_SUPERVISOR: &str = "SUPERVISOR";
pub const ROLE_REVIEWER: &str = "REVIEWER";
pub const ROLE_RECEPTION: &str = "RECEPTION";
pub const ROLE_PHYSICIAN: &str = "PHYSICIAN";
pub const ROLE_PHARMACY: &str = "PHARMACY";

pub const STATUS_DRAFT: &str = "DRAFT";
pub const STATUS_PENDING_REVIEW: &str = "PENDING_REVIEW";
pub const STATUS_PENDING_APPROVAL: &str = "PENDING_APPROVAL";
pub const STATUS_RETURNED: &str = "RETURNED";
pub const STATUS_RESUBMITTED: &str = "RESUBMITTED";
pub const STATUS_ARCHIVED: &str = "ARCHIVED";
pub const STATUS_OVERDUE: &str = "OVERDUE";

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct FollowUpRecord {
    pub id: String,
    pub patient_name: String,
    pub patient_id_card: Option<String>,
    pub contact_phone: Option<String>,
    pub initial_diagnosis: String,
    pub follow_up_plan: String,
    pub next_follow_up_date: String,
    pub status: String,
    pub version: i64,
    pub current_handler: Option<String>,
    pub current_responsible_role: Option<String>,
    pub created_by: String,
    pub created_at: DateTime<Local>,
    pub updated_at: DateTime<Local>,
    pub review_deadline: Option<String>,
    pub approval_deadline: Option<String>,
    pub return_count: i64,
    pub resubmit_count: i64,
    pub clinic_area: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct Attachment {
    pub id: String,
    pub record_id: String,
    pub category: String,
    pub file_name: String,
    pub file_url: String,
    pub uploaded_by: String,
    pub uploaded_at: DateTime<Local>,
    pub expire_date: Option<String>,
}

pub const ATCH_APPOINTMENT: &str = "APPOINTMENT";
pub const ATCH_COURSE: &str = "COURSE";
pub const ATCH_FOLLOWUP_EFFECT: &str = "FOLLOWUP_EFFECT";
pub const ATCH_PRESCRIPTION: &str = "PRESCRIPTION";
pub const ATCH_MEDICAL: &str = "MEDICAL";

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct ProcessRecord {
    pub id: String,
    pub record_id: String,
    pub step_order: i64,
    pub action: String,
    pub from_status: String,
    pub to_status: String,
    pub operator_id: String,
    pub operator_name: String,
    pub operator_role: String,
    pub comment: Option<String>,
    pub created_at: DateTime<Local>,
}

pub const ACTION_CREATE: &str = "CREATE";
pub const ACTION_SUBMIT: &str = "SUBMIT";
pub const ACTION_REVIEW_PASS: &str = "REVIEW_PASS";
pub const ACTION_REVIEW_RETURN: &str = "REVIEW_RETURN";
pub const ACTION_APPROVE_PASS: &str = "APPROVE_PASS";
pub const ACTION_APPROVE_RETURN: &str = "APPROVE_RETURN";
pub const ACTION_RESUBMIT: &str = "RESUBMIT";
pub const ACTION_ARCHIVE: &str = "ARCHIVE";
pub const ACTION_MARK_OVERDUE: &str = "MARK_OVERDUE";
pub const ACTION_OVERDUE_PUSH: &str = "OVERDUE_PUSH";

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct AuditNote {
    pub id: String,
    pub record_id: String,
    pub note_type: String,
    pub content: String,
    pub operator_id: String,
    pub created_at: DateTime<Local>,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct ExceptionLog {
    pub id: String,
    pub record_id: String,
    pub error_code: String,
    pub error_message: String,
    pub operator_id: String,
    pub operator_role: String,
    pub attempted_action: String,
    pub created_at: DateTime<Local>,
    pub batch_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: String,
    pub name: String,
    pub role: String,
}

pub fn all_users() -> Vec<User> {
    vec![
        User { id: "u_reg_01".into(), name: "李登记".into(), role: ROLE_REGISTRAR.into() },
        User { id: "u_sup_01".into(), name: "王主管".into(), role: ROLE_SUPERVISOR.into() },
        User { id: "u_sup_02".into(), name: "赵主管".into(), role: ROLE_SUPERVISOR.into() },
        User { id: "u_rev_01".into(), name: "陈主任".into(), role: ROLE_REVIEWER.into() },
        User { id: "u_rev_02".into(), name: "刘主任".into(), role: ROLE_REVIEWER.into() },
        User { id: "u_rec_01".into(), name: "张助理".into(), role: ROLE_RECEPTION.into() },
        User { id: "u_phy_01".into(), name: "刘医师".into(), role: ROLE_PHYSICIAN.into() },
        User { id: "u_phm_01".into(), name: "赵药房".into(), role: ROLE_PHARMACY.into() },
    ]
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RoleInfo {
    pub key: String,
    pub name: String,
    pub description: String,
}

pub fn all_roles() -> Vec<RoleInfo> {
    vec![
        RoleInfo { key: ROLE_REGISTRAR.into(), name: "复诊登记员".into(), description: "发起/补正复诊记录".into() },
        RoleInfo { key: ROLE_SUPERVISOR.into(), name: "复诊审核主管".into(), description: "办理复诊审核".into() },
        RoleInfo { key: ROLE_REVIEWER.into(), name: "中医馆复核负责人".into(), description: "复核归档".into() },
        RoleInfo { key: ROLE_RECEPTION.into(), name: "接诊助理".into(), description: "查看预约队列".into() },
        RoleInfo { key: ROLE_PHYSICIAN.into(), name: "坐诊医师".into(), description: "查看疗程队列".into() },
        RoleInfo { key: ROLE_PHARMACY.into(), name: "药房管理员".into(), description: "查看处方队列".into() },
    ]
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecordDetail {
    pub record: FollowUpRecord,
    pub attachments: Option<Vec<Attachment>>,
    pub process_records: Option<Vec<ProcessRecord>>,
    pub audit_notes: Option<Vec<AuditNote>>,
    pub exceptions: Option<Vec<ExceptionLog>>,
    pub evidence_summary: Option<EvidenceSummary>,
    pub permission: PermissionResult,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PermissionResult {
    pub can_view: bool,
    pub can_act: bool,
    pub denied_reason: Option<String>,
    pub allowed_actions: Vec<String>,
}

impl Default for PermissionResult {
    fn default() -> Self {
        PermissionResult { can_view: true, can_act: false, denied_reason: None, allowed_actions: vec![] }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct EvidenceItem {
    pub has: bool,
    pub note: String,
    pub ok: bool,
    pub uploaded_at: Option<String>,
    pub expire_date: Option<String>,
    pub days_remaining: Option<i64>,
    pub days_since_upload: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct EvidenceSummary {
    pub has_appointment: bool,
    pub appointment_note: String,
    pub appointment: EvidenceItem,
    pub has_course: bool,
    pub course_deadline_ok: bool,
    pub course_note: String,
    pub course: EvidenceItem,
    pub has_followup_effect: bool,
    pub followup_note: String,
    pub followup_effect: EvidenceItem,
    pub has_prescription: bool,
    pub prescription_note: String,
    pub prescription: EvidenceItem,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvidenceValidateResult {
    pub ok: bool,
    pub failed_items: Vec<String>,
    pub details: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WarnInfo {
    pub level: String,
    pub label: String,
    pub days_left: i64,
    pub deadline_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecordListItem {
    pub record: FollowUpRecord,
    pub warn: Option<WarnInfo>,
    pub evidence: EvidenceSummary,
    pub can_act: bool,
    pub denied_reason: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ListQuery {
    pub role: Option<String>,
    pub user_id: Option<String>,
    pub status: Option<String>,
    pub keyword: Option<String>,
    pub warn_level: Option<String>,
    pub page: Option<u32>,
    pub page_size: Option<u32>,
}

#[derive(Debug, Deserialize)]
pub struct CreateRecordReq {
    pub patient_name: String,
    pub patient_id_card: Option<String>,
    pub contact_phone: Option<String>,
    pub initial_diagnosis: String,
    pub follow_up_plan: String,
    pub next_follow_up_date: String,
    pub clinic_area: Option<String>,
    pub operator_id: String,
    pub attachments: Option<Vec<AttachmentReq>>,
}

#[derive(Debug, Deserialize, Clone)]
pub struct AttachmentReq {
    pub category: String,
    pub file_name: String,
    pub file_url: String,
}

#[derive(Debug, Deserialize)]
pub struct ActionReq {
    pub operator_id: String,
    pub expected_version: i64,
    pub comment: Option<String>,
    pub attachments: Option<Vec<AttachmentReq>>,
}

#[derive(Debug, Deserialize)]
pub struct BatchReq {
    pub operator_id: String,
    pub record_ids: Vec<String>,
    pub action: String,
    pub comment: Option<String>,
    pub attachments: Option<Vec<AttachmentReq>>,
}

#[derive(Debug, Deserialize)]
pub struct BatchOverduePushReq {
    pub operator_id: String,
    pub record_ids: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct BatchResultItem {
    pub record_id: String,
    pub patient_name: String,
    pub success: bool,
    pub result: Option<String>,
    pub error: Option<String>,
    pub version: Option<i64>,
}

#[derive(Debug, Serialize)]
pub struct ApiResp<T: Serialize> {
    pub code: i32,
    pub message: String,
    pub data: Option<T>,
}

impl<T: Serialize> ApiResp<T> {
    pub fn ok(data: T) -> Self {
        ApiResp { code: 0, message: "ok".into(), data: Some(data) }
    }
    pub fn err(code: i32, message: &str) -> Self {
        ApiResp { code, message: message.into(), data: None }
    }
}

#[derive(Debug, Serialize)]
pub struct StatsResult {
    pub total: i64,
    pub draft: i64,
    pub pending_review: i64,
    pub pending_approval: i64,
    pub returned: i64,
    pub resubmitted: i64,
    pub archived: i64,
    pub overdue: i64,
    pub warn_normal: i64,
    pub warn_near: i64,
    pub warn_overdue: i64,
}
