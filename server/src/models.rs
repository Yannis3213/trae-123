use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct User {
    pub id: String,
    pub username: String,
    pub password_hash: String,
    pub role: String,
    pub display_name: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LoginResponse {
    pub user: UserInfo,
    pub token: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct UserInfo {
    pub id: String,
    pub username: String,
    pub role: String,
    pub display_name: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct WorkOrder {
    pub id: String,
    pub order_no: String,
    pub merchant_name: String,
    pub merchant_id: String,
    pub order_amount: f64,
    pub dispute_type: String,
    pub status: String,
    pub current_handler_id: String,
    pub current_handler_role: String,
    pub stage: String,
    pub after_sale_arbitration: Option<String>,
    pub evidence_collection: Option<String>,
    pub compensation_confirm: Option<String>,
    pub import_source: Option<String>,
    pub online_record: Option<String>,
    pub has_diff: bool,
    pub diff_fields: Option<String>,
    pub deadline: Option<String>,
    pub is_overdue: bool,
    pub missing_evidence: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DiffField {
    pub field: String,
    pub import_value: serde_json::Value,
    pub online_value: serde_json::Value,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct StatusFlowLog {
    pub id: String,
    pub work_order_id: String,
    pub from_status: String,
    pub to_status: String,
    pub operator_id: String,
    pub operator_name: String,
    pub operator_role: String,
    pub remark: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AuditNote {
    pub id: String,
    pub work_order_id: String,
    pub note_type: String,
    pub content: String,
    pub operator_id: String,
    pub operator_name: String,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct VersionControl {
    pub id: String,
    pub work_order_id: String,
    pub version: i32,
    pub snapshot: String,
    pub operator_id: String,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct StatusTransitionRequest {
    pub work_order_id: String,
    pub to_status: String,
    pub operator_id: String,
    pub remark: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct UpdateEvidenceRequest {
    pub after_sale_arbitration: Option<String>,
    pub evidence_collection: Option<String>,
    pub compensation_confirm: Option<String>,
    pub operator_id: String,
    pub remark: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ApproveRequest {
    pub operator_id: String,
    pub remark: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ArchiveRequest {
    pub operator_id: String,
    pub remark: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BatchImportItem {
    pub order_no: String,
    pub merchant_name: String,
    pub merchant_id: String,
    pub order_amount: f64,
    pub dispute_type: String,
    pub after_sale_arbitration: Option<String>,
    pub evidence_collection: Option<String>,
    pub compensation_confirm: Option<String>,
    pub import_source: Option<String>,
    pub deadline: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BatchImportRequest {
    pub items: Vec<BatchImportItem>,
    pub operator_id: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BatchImportResult {
    pub success_count: i32,
    pub fail_count: i32,
    pub errors: Vec<ImportError>,
    pub diff_orders: Vec<WorkOrder>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ImportError {
    pub order_no: String,
    pub reason: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct WorkOrderListQuery {
    pub role: Option<String>,
    pub handler_id: Option<String>,
    pub status: Option<String>,
    pub stage: Option<String>,
    pub keyword: Option<String>,
}
