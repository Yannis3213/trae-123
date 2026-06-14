use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: String,
    pub username: String,
    pub password: String,
    pub real_name: String,
    pub role: String,
    pub kindergarten_id: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserInfo {
    pub id: String,
    pub username: String,
    pub real_name: String,
    pub role: String,
    pub role_name: String,
    pub kindergarten_id: Option<String>,
    pub kindergarten_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Kindergarten {
    pub id: String,
    pub name: String,
    pub address: Option<String>,
    pub phone: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Child {
    pub id: String,
    pub name: String,
    pub gender: Option<String>,
    pub birthday: Option<String>,
    pub class: String,
    pub kindergarten_id: String,
    pub head_teacher: Option<String>,
    pub health_teacher: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthorizedPerson {
    pub id: String,
    pub name: String,
    pub relationship: String,
    pub phone: String,
    pub id_card: Option<String>,
    pub photo_url: Option<String>,
    pub child_id: String,
    pub is_primary: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PickupRecord {
    pub id: String,
    pub record_no: String,
    pub child_id: String,
    pub child_name: Option<String>,
    pub child_class: Option<String>,
    pub kindergarten_id: String,
    pub kindergarten_name: Option<String>,
    pub pickup_date: String,
    pub pickup_type: String,
    pub authorized_person_id: Option<String>,
    pub authorized_person_name: Option<String>,
    pub actual_pickup_person: Option<String>,
    pub actual_pickup_phone: Option<String>,
    pub actual_pickup_relationship: Option<String>,
    pub authorization_evidence: Option<String>,
    pub pickup_time: Option<String>,
    pub confirm_time: Option<String>,
    pub status: String,
    pub status_name: Option<String>,
    pub current_handler_role: Option<String>,
    pub current_handler_id: Option<String>,
    pub current_handler_name: Option<String>,
    pub deadline: Option<String>,
    pub deadline_status: Option<String>,
    pub head_teacher_record: Option<String>,
    pub health_teacher_record: Option<String>,
    pub version: i32,
    pub created_by: String,
    pub created_by_name: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Attachment {
    pub id: String,
    pub pickup_record_id: String,
    pub file_name: String,
    pub file_type: Option<String>,
    pub file_size: Option<i64>,
    pub file_url: String,
    pub uploaded_by: String,
    pub upload_time: String,
    pub category: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessingRecord {
    pub id: String,
    pub pickup_record_id: String,
    pub action: String,
    pub action_name: Option<String>,
    pub from_status: Option<String>,
    pub from_status_name: Option<String>,
    pub to_status: String,
    pub to_status_name: Option<String>,
    pub handler_id: String,
    pub handler_role: String,
    pub handler_role_name: Option<String>,
    pub handler_name: String,
    pub processing_time: String,
    pub opinion: String,
    pub evidence_required: Option<String>,
    pub evidence_provided: Option<String>,
    pub version_before: Option<i32>,
    pub version_after: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditRemark {
    pub id: String,
    pub pickup_record_id: String,
    pub remark: String,
    pub remark_type: String,
    pub created_by: Option<String>,
    pub created_by_name: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AbnormalReason {
    pub id: String,
    pub pickup_record_id: String,
    pub reason_type: String,
    pub reason_type_name: Option<String>,
    pub description: String,
    pub reported_by: String,
    pub reported_by_name: Option<String>,
    pub reported_time: String,
    pub resolved: bool,
    pub resolved_by: Option<String>,
    pub resolved_by_name: Option<String>,
    pub resolved_time: Option<String>,
    pub resolution_note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchOperation {
    pub id: String,
    pub batch_no: String,
    pub operation_type: String,
    pub operation_type_name: Option<String>,
    pub total_count: i32,
    pub success_count: i32,
    pub fail_count: i32,
    pub operator_id: String,
    pub operator_role: String,
    pub operator_name: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchResult {
    pub id: String,
    pub batch_operation_id: String,
    pub pickup_record_id: String,
    pub record_no: String,
    pub success: bool,
    pub reason: Option<String>,
}

// 请求 DTOs
#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Deserialize)]
pub struct RecordListQuery {
    pub page: Option<u32>,
    pub page_size: Option<u32>,
    pub status: Option<String>,
    pub deadline_status: Option<String>,
    pub pickup_type: Option<String>,
    pub pickup_date_start: Option<String>,
    pub pickup_date_end: Option<String>,
    pub keyword: Option<String>,
    pub class: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct PaginatedResponse<T> {
    pub list: Vec<T>,
    pub total: i64,
    pub page: u32,
    pub page_size: u32,
}

#[derive(Debug, Deserialize)]
pub struct CreatePickupRecordRequest {
    pub child_id: String,
    pub pickup_date: String,
    pub pickup_type: String,
    pub authorized_person_id: Option<String>,
    pub actual_pickup_person: Option<String>,
    pub actual_pickup_phone: Option<String>,
    pub actual_pickup_relationship: Option<String>,
    pub authorization_evidence: Option<String>,
    pub pickup_time: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ReviewRecordRequest {
    pub record_ids: Option<Vec<String>>,
    pub version: Option<i32>,
    pub version_map: Option<std::collections::HashMap<String, i32>>,
    pub opinion: String,
    pub evidence: Option<String>,
    pub pass: bool,
    pub return_reason: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ConfirmDepartureRequest {
    pub version: i32,
    pub opinion: String,
    pub confirm_time: String,
    pub evidence: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct AbnormalTraceRequest {
    pub version: i32,
    pub opinion: String,
    pub abnormal_reasons: Vec<AbnormalReasonInput>,
    pub head_teacher_record: Option<String>,
    pub health_teacher_record: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct AbnormalReasonInput {
    pub reason_type: String,
    pub description: String,
}

#[derive(Debug, Deserialize)]
pub struct CorrectRecordRequest {
    pub version: i32,
    pub opinion: String,
    pub actual_pickup_person: Option<String>,
    pub actual_pickup_phone: Option<String>,
    pub actual_pickup_relationship: Option<String>,
    pub authorization_evidence: Option<String>,
    pub attachments: Option<Vec<AttachmentInput>>,
}

#[derive(Debug, Deserialize)]
pub struct AttachmentInput {
    pub file_name: String,
    pub file_type: Option<String>,
    pub file_url: String,
    pub category: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ArchiveRecordsRequest {
    pub record_ids: Option<Vec<String>>,
    pub opinion: String,
    pub version_map: Option<std::collections::HashMap<String, i32>>,
}

#[derive(Debug, Deserialize)]
pub struct SyncRecordsRequest {
    pub record_ids: Option<Vec<String>>,
    pub opinion: String,
    pub version_map: Option<std::collections::HashMap<String, i32>>,
}

#[derive(Debug, Deserialize)]
pub struct OverduePushRequest {
    pub record_ids: Option<Vec<String>>,
    pub opinion: String,
    pub version_map: Option<std::collections::HashMap<String, i32>>,
}

#[derive(Debug, Deserialize)]
pub struct BatchSubmitRequest {
    pub record_ids: Option<Vec<String>>,
    pub version_map: Option<std::collections::HashMap<String, i32>>,
    pub opinion: String,
}

#[derive(Debug, Deserialize)]
pub struct ResolveAbnormalReasonRequest {
    pub resolution_note: String,
}

#[derive(Debug, Deserialize)]
pub struct AddAuditRemarkRequest {
    pub remark: String,
}

#[derive(Debug, Serialize)]
pub struct StatisticsSummary {
    pub total_count: i64,
    pub pending_count: i64,
    pub passed_count: i64,
    pub returned_count: i64,
    pub abnormal_count: i64,
    pub synced_count: i64,
    pub archived_count: i64,
    pub overdue_count: i64,
    pub normal_count: i64,
    pub approaching_count: i64,
    pub overdue_warning_count: i64,
}

#[derive(Debug, Serialize)]
pub struct BatchProcessResult {
    pub batch_no: String,
    pub total: i32,
    pub success: i32,
    pub fail: i32,
    pub results: Vec<BatchResult>,
}
