use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: i32,
    pub username: String,
    pub password_hash: String,
    pub role: String,
    pub display_name: String,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Deserialize)]
pub struct SwitchRoleRequest {
    pub role: String,
}

#[derive(Debug, Serialize)]
pub struct LoginResponse {
    pub token: String,
    pub user: UserInfo,
}

#[derive(Debug, Serialize, Clone)]
pub struct UserInfo {
    pub id: i32,
    pub username: String,
    pub role: String,
    pub display_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PartItem {
    pub part_name: String,
    pub part_no: String,
    pub quantity: i32,
    pub unit_price: f64,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SparePartOrder {
    pub id: i32,
    pub order_no: String,
    pub status: String,
    pub order_type: String,
    pub customer_name: String,
    pub vehicle_model: String,
    pub plate_number: String,
    pub vin: Option<String>,
    pub parts_list: Vec<PartItem>,
    pub total_amount: f64,
    pub module: String,
    pub current_handler_id: Option<i32>,
    pub current_handler_role: Option<String>,
    pub service_advisor_id: Option<i32>,
    pub repair_tech_id: Option<i32>,
    pub after_sales_manager_id: Option<i32>,
    pub deadline: Option<String>,
    pub version: i32,
    pub remark: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    pub closed_at: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CreateOrderRequest {
    pub customer_name: String,
    pub vehicle_model: String,
    pub plate_number: String,
    pub vin: Option<String>,
    pub parts_list: Vec<PartItem>,
    pub deadline: Option<String>,
    pub remark: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateOrderStatusRequest {
    pub version: i32,
    pub remark: Option<String>,
    pub evidence: Option<serde_json::Value>,
    pub return_reason: Option<String>,
    pub module: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrderProcessingRecord {
    pub id: i32,
    pub order_id: i32,
    pub operator_id: Option<i32>,
    pub operator_role: String,
    pub action: String,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub module: Option<String>,
    pub remark: Option<String>,
    pub evidence: Option<serde_json::Value>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditLog {
    pub id: i32,
    pub order_id: Option<i32>,
    pub operator_id: Option<i32>,
    pub operator_role: Option<String>,
    pub action: String,
    pub old_status: Option<String>,
    pub new_status: Option<String>,
    pub old_version: Option<i32>,
    pub new_version: Option<i32>,
    pub detail: Option<serde_json::Value>,
    pub failure_reason: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExceptionReason {
    pub id: i32,
    pub order_id: i32,
    pub record_id: Option<i32>,
    pub reason_type: String,
    pub reason_detail: String,
    pub resolved: i32,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrderAttachment {
    pub id: i32,
    pub order_id: i32,
    pub file_name: String,
    pub uploaded_by: Option<i32>,
    pub uploaded_at: String,
}

#[derive(Debug, Deserialize)]
pub struct BatchProcessItem {
    pub order_id: i32,
    pub action: String,
    pub remark: Option<String>,
    pub evidence: Option<serde_json::Value>,
    pub version: Option<i32>,
    pub return_reason: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct BatchProcessRequest {
    pub items: Vec<BatchProcessItem>,
}

#[derive(Debug, Serialize)]
pub struct BatchProcessResult {
    pub order_id: i32,
    pub success: bool,
    pub failure_reason: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct OrderFilter {
    pub status: Option<String>,
    pub order_type: Option<String>,
    pub module: Option<String>,
    pub keyword: Option<String>,
    pub overdue_group: Option<String>,
    pub handler_id: Option<i32>,
    pub page: Option<u32>,
    pub page_size: Option<u32>,
}

#[derive(Debug, Serialize)]
pub struct OrderListResponse {
    pub orders: Vec<SparePartOrder>,
    pub total: i32,
    pub page: u32,
    pub page_size: u32,
}

#[derive(Debug, Serialize)]
pub struct OrderDetailResponse {
    pub order: SparePartOrder,
    pub processing_records: Vec<OrderProcessingRecord>,
    pub audit_logs: Vec<AuditLog>,
    pub attachments: Vec<OrderAttachment>,
    pub exception_reasons: Vec<ExceptionReason>,
}

#[derive(Debug, Serialize)]
pub struct OverdueAlertResponse {
    pub normal: Vec<SparePartOrder>,
    pub near_due: Vec<SparePartOrder>,
    pub overdue: Vec<SparePartOrder>,
}

#[derive(Debug, Serialize)]
pub struct StatsOverview {
    pub total_orders: i32,
    pub pending_count: i32,
    pub processing_count: i32,
    pub closed_count: i32,
    pub normal_type_count: i32,
    pub shortage_type_count: i32,
    pub overdue_type_count: i32,
    pub return_type_count: i32,
    pub overdue_count: i32,
    pub my_pending: i32,
    pub my_processing: i32,
}
