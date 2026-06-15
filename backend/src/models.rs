use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};
use uuid::Uuid;

pub const ROLE_REGISTRAR: &str = "complaint_registrar";
pub const ROLE_SUPERVISOR: &str = "complaint_supervisor";
pub const ROLE_REVIEWER: &str = "platform_reviewer";
pub const ROLE_DISPATCH: &str = "dispatch_customer_service";
pub const ROLE_INSPECTOR: &str = "service_inspector";
pub const ROLE_CITY_MANAGER: &str = "city_manager";

pub const STATUS_PENDING_DISPATCH: &str = "pending_dispatch";
pub const STATUS_PROCESSING: &str = "processing";
pub const STATUS_CLOSED: &str = "closed";
pub const STATUS_RETURNED: &str = "returned_for_correction";
pub const STATUS_OVERDUE: &str = "overdue";
pub const STATUS_INSPECTION: &str = "inspection";
pub const STATUS_REVIEW: &str = "review";

pub const STAGE_REGISTRATION: &str = "registration";
pub const STAGE_DISPATCHED: &str = "dispatched";
pub const STAGE_INSPECTION: &str = "inspection";
pub const STAGE_CITY_MANAGER_CONFIRM: &str = "city_manager_confirm";
pub const STAGE_REVIEW: &str = "review";
pub const STAGE_ARCHIVED: &str = "archived";

pub const REVIEW_STATUS_PENDING: &str = "pending_review";
pub const REVIEW_STATUS_PASSED: &str = "review_passed";
pub const REVIEW_STATUS_REJECTED: &str = "review_rejected";

pub const SOURCE_ONLINE: &str = "online";
pub const SOURCE_OFFLINE: &str = "offline";
pub const SOURCE_BATCH_IMPORT: &str = "batch_import";

pub const EVIDENCE_TYPE_COMPLAINT: &str = "complaint_material";
pub const EVIDENCE_TYPE_INSPECTION: &str = "inspection_report";
pub const EVIDENCE_TYPE_PROCESSING: &str = "processing_evidence";
pub const EVIDENCE_TYPE_RESOLUTION: &str = "resolution_proof";

pub const CONFLICT_TYPE_NONE: &str = "none";
pub const CONFLICT_TYPE_OFFLINE_EXISTS: &str = "offline_exists";
pub const CONFLICT_TYPE_DUPLICATE: &str = "duplicate_ticket";
pub const CONFLICT_TYPE_OVERWRITE: &str = "overwrite_request";

pub const IMPORT_STATUS_SUCCESS: &str = "success";
pub const IMPORT_STATUS_FAILED: &str = "failed";
pub const IMPORT_STATUS_CONFLICT: &str = "conflict";
pub const IMPORT_STATUS_SKIPPED: &str = "skipped";

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct User {
    pub id: Uuid,
    pub username: String,
    pub name: String,
    pub role: String,
    pub role_name: String,
    pub department: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct UserWithPassword {
    pub user: User,
    pub password_hash: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct LoginResponse {
    pub token: String,
    pub user: User,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ComplaintTicket {
    pub id: Uuid,
    pub ticket_no: String,
    pub title: String,
    pub content: String,
    pub customer_name: String,
    pub customer_phone: String,
    pub service_type: String,
    pub status: String,
    pub status_name: String,
    pub current_handler: Option<Uuid>,
    pub current_handler_name: Option<String>,
    pub current_handler_role: Option<String>,
    pub priority: String,
    pub version: i32,
    pub deadline: Option<DateTime<Utc>>,
    pub is_overdue: bool,
    pub source: String,
    pub source_name: String,
    pub batch_id: Option<Uuid>,
    pub batch_no: Option<String>,
    pub offline_ticket_no: Option<String>,
    pub has_offline_record: bool,
    pub online_offline_conflict: bool,
    pub conflict_details: Option<String>,
    pub created_by: Uuid,
    pub created_by_name: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub closed_at: Option<DateTime<Utc>>,
    pub processing_stage: Option<String>,
    pub processing_stage_name: Option<String>,
    pub review_status: Option<String>,
    pub reviewed_by: Option<Uuid>,
    pub reviewed_by_name: Option<String>,
    pub reviewed_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CreateTicketRequest {
    pub title: String,
    pub content: String,
    pub customer_name: String,
    pub customer_phone: String,
    pub service_type: String,
    pub priority: Option<String>,
    pub deadline: Option<DateTime<Utc>>,
    pub source: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct UpdateTicketRequest {
    pub title: Option<String>,
    pub content: Option<String>,
    pub customer_name: Option<String>,
    pub customer_phone: Option<String>,
    pub service_type: Option<String>,
    pub priority: Option<String>,
    pub deadline: Option<DateTime<Utc>>,
    pub version: i32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AssignTicketRequest {
    pub handler_id: Uuid,
    pub remark: Option<String>,
    pub version: i32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ProcessTicketRequest {
    pub action: String,
    pub remark: Option<String>,
    pub version: i32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ReturnTicketRequest {
    pub reason: String,
    pub required_evidence: Option<Vec<String>>,
    pub version: i32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CloseTicketRequest {
    pub resolution: String,
    pub version: i32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ReopenTicketRequest {
    pub reason: String,
    pub version: i32,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Attachment {
    pub id: Uuid,
    pub ticket_id: Uuid,
    pub file_name: String,
    pub file_path: String,
    pub file_type: String,
    pub file_size: i64,
    pub evidence_type: String,
    pub evidence_name: String,
    pub uploaded_by: Uuid,
    pub uploaded_by_name: String,
    pub uploaded_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProcessingRecord {
    pub id: Uuid,
    pub ticket_id: Uuid,
    pub action: String,
    pub action_name: String,
    pub from_status: String,
    pub to_status: String,
    pub operator: Uuid,
    pub operator_name: String,
    pub operator_role: String,
    pub operator_role_name: String,
    pub remark: Option<String>,
    pub sequence: i32,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AuditNote {
    pub id: Uuid,
    pub ticket_id: Uuid,
    pub content: String,
    pub author: Uuid,
    pub author_name: String,
    pub author_role: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AddNoteRequest {
    pub content: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TicketListQuery {
    pub page: Option<u32>,
    pub page_size: Option<u32>,
    pub status: Option<String>,
    pub priority: Option<String>,
    pub service_type: Option<String>,
    pub keyword: Option<String>,
    pub source: Option<String>,
    pub is_overdue: Option<bool>,
    pub my_tickets: Option<bool>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct PaginatedResponse<T> {
    pub items: Vec<T>,
    pub total: i64,
    pub page: u32,
    pub page_size: u32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct TicketStats {
    pub total: i64,
    pub pending_dispatch: i64,
    pub processing: i64,
    pub closed: i64,
    pub returned: i64,
    pub overdue: i64,
    pub my_todo: i64,
    pub evidence_pending_count: i64,
    pub inspection_pending_count: i64,
    pub resolution_pending_count: i64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ImportBatch {
    pub id: Uuid,
    pub batch_no: String,
    pub file_name: String,
    pub total_count: i32,
    pub success_count: i32,
    pub fail_count: i32,
    pub status: String,
    pub imported_by: Uuid,
    pub imported_by_name: String,
    pub imported_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ImportRecord {
    pub id: Uuid,
    pub batch_id: Uuid,
    pub row_no: i32,
    pub ticket_no: Option<String>,
    pub ticket_id: Option<Uuid>,
    pub status: String,
    pub error_message: Option<String>,
    pub raw_data: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchImportResult {
    pub batch_id: Uuid,
    pub batch_no: String,
    pub total: i32,
    pub success: i32,
    pub fail: i32,
    pub results: Vec<BatchImportItemResult>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchImportItemResult {
    pub row_no: i32,
    pub success: bool,
    pub ticket_no: Option<String>,
    pub ticket_id: Option<Uuid>,
    pub error_message: Option<String>,
    pub error_type: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchProcessRequest {
    pub ticket_ids: Vec<Uuid>,
    pub action: String,
    pub remark: Option<String>,
    pub handler_id: Option<Uuid>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchProcessResult {
    pub total: i32,
    pub success: i32,
    pub fail: i32,
    pub results: Vec<BatchProcessItemResult>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BatchProcessItemResult {
    pub ticket_id: Uuid,
    pub ticket_no: String,
    pub success: bool,
    pub error_message: Option<String>,
    pub error_type: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ErrorResponse {
    pub error: String,
    pub error_code: String,
    pub details: Option<serde_json::Value>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub user_id: String,
    pub username: String,
    pub role: String,
    pub exp: usize,
}

pub fn role_name(role: &str) -> &str {
    match role {
        ROLE_REGISTRAR => "投诉登记员",
        ROLE_SUPERVISOR => "投诉审核主管",
        ROLE_REVIEWER => "平台复核负责人",
        ROLE_DISPATCH => "派单客服",
        ROLE_INSPECTOR => "服务督导",
        ROLE_CITY_MANAGER => "城市经理",
        _ => "未知角色",
    }
}

pub fn status_name(status: &str) -> &str {
    match status {
        STATUS_PENDING_DISPATCH => "待派发",
        STATUS_PROCESSING => "处理中",
        STATUS_INSPECTION => "核查中",
        STATUS_REVIEW => "复核中",
        STATUS_CLOSED => "已关闭",
        STATUS_RETURNED => "退回补正",
        STATUS_OVERDUE => "已逾期",
        _ => "未知状态",
    }
}

pub fn processing_stage_name(stage: &str) -> &str {
    match stage {
        STAGE_REGISTRATION => "登记阶段",
        STAGE_DISPATCHED => "已派发",
        STAGE_INSPECTION => "督导核查",
        STAGE_CITY_MANAGER_CONFIRM => "城市经理确认",
        STAGE_REVIEW => "复核归档",
        STAGE_ARCHIVED => "已归档",
        _ => "未知阶段",
    }
}

pub fn review_status_name(status: &str) -> &str {
    match status {
        REVIEW_STATUS_PENDING => "待复核",
        REVIEW_STATUS_PASSED => "复核通过",
        REVIEW_STATUS_REJECTED => "复核驳回",
        _ => "未知",
    }
}

pub fn source_name(source: &str) -> &str {
    match source {
        SOURCE_ONLINE => "线上",
        SOURCE_OFFLINE => "线下台账",
        SOURCE_BATCH_IMPORT => "批量导入",
        _ => "未知来源",
    }
}

pub fn evidence_type_name(etype: &str) -> &str {
    match etype {
        EVIDENCE_TYPE_COMPLAINT => "投诉材料",
        EVIDENCE_TYPE_INSPECTION => "核查报告",
        EVIDENCE_TYPE_PROCESSING => "处理凭证",
        EVIDENCE_TYPE_RESOLUTION => "办结证明",
        _ => "未知类型",
    }
}

pub fn action_name(action: &str) -> &str {
    match action {
        "create" => "创建工单",
        "assign" => "派单",
        "accept" => "接单处理",
        "process" => "处理中更新",
        "inspect" => "证据核查",
        "submit_to_city_manager" => "提交城市经理确认",
        "city_manager_confirm" => "城市经理确认",
        "review_archive" => "复核归档",
        "review_reject" => "复核驳回",
        "close" => "关闭工单",
        "return" => "退回补正",
        "reopen" => "重新打开",
        "update" => "更新信息",
        "upload_evidence" => "上传证据",
        "review" => "复核归档",
        "batch_import" => "批量导入",
        "batch_dispatch" => "批量派单",
        "batch_close" => "批量关闭",
        "batch_return" => "批量退回",
        _ => action,
    }
}

pub fn priority_name(priority: &str) -> &str {
    match priority {
        "high" => "高",
        "medium" => "中",
        "low" => "低",
        _ => "普通",
    }
}
