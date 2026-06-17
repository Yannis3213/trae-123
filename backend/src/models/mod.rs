use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use validator::Validate;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum UserRole {
    #[serde(rename = "clerk")]
    Clerk,
    #[serde(rename = "supervisor")]
    Supervisor,
    #[serde(rename = "reviewer")]
    Reviewer,
}

impl std::fmt::Display for UserRole {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            UserRole::Clerk => write!(f, "clerk"),
            UserRole::Supervisor => write!(f, "supervisor"),
            UserRole::Reviewer => write!(f, "reviewer"),
        }
    }
}

impl std::str::FromStr for UserRole {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.to_lowercase().as_str() {
            "clerk" => Ok(UserRole::Clerk),
            "supervisor" => Ok(UserRole::Supervisor),
            "reviewer" => Ok(UserRole::Reviewer),
            _ => Err(format!("Invalid role: {}", s)),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct User {
    pub id: i64,
    pub username: String,
    pub password_hash: String,
    pub role: String,
    pub real_name: String,
    pub created_at: Option<DateTime<Utc>>,
    pub updated_at: Option<DateTime<Utc>>,
}

impl User {
    pub fn role_enum(&self) -> UserRole {
        self.role.parse().unwrap_or(UserRole::Clerk)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Validate)]
pub struct LoginRequest {
    #[validate(length(min = 1, message = "用户名不能为空"))]
    pub username: String,
    #[validate(length(min = 1, message = "密码不能为空"))]
    pub password: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoginResponse {
    pub token: String,
    pub user: UserInfo,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserInfo {
    pub id: i64,
    pub username: String,
    pub role: UserRole,
    pub real_name: String,
}

impl From<User> for UserInfo {
    fn from(user: User) -> Self {
        let role = user.role_enum();
        UserInfo {
            id: user.id,
            username: user.username,
            role,
            real_name: user.real_name,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum OrderStatus {
    #[serde(rename = "draft")]
    Draft,
    #[serde(rename = "submitted")]
    Submitted,
    #[serde(rename = "returned")]
    Returned,
    #[serde(rename = "corrected")]
    Corrected,
    #[serde(rename = "approved")]
    Approved,
    #[serde(rename = "reviewed")]
    Reviewed,
    #[serde(rename = "archived")]
    Archived,
}

impl std::fmt::Display for OrderStatus {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            OrderStatus::Draft => write!(f, "draft"),
            OrderStatus::Submitted => write!(f, "submitted"),
            OrderStatus::Returned => write!(f, "returned"),
            OrderStatus::Corrected => write!(f, "corrected"),
            OrderStatus::Approved => write!(f, "approved"),
            OrderStatus::Reviewed => write!(f, "reviewed"),
            OrderStatus::Archived => write!(f, "archived"),
        }
    }
}

impl std::str::FromStr for OrderStatus {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.to_lowercase().as_str() {
            "draft" => Ok(OrderStatus::Draft),
            "submitted" => Ok(OrderStatus::Submitted),
            "returned" => Ok(OrderStatus::Returned),
            "corrected" => Ok(OrderStatus::Corrected),
            "approved" => Ok(OrderStatus::Approved),
            "reviewed" => Ok(OrderStatus::Reviewed),
            "archived" => Ok(OrderStatus::Archived),
            _ => Err(format!("Invalid status: {}", s)),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ReplenishmentOrder {
    pub id: i64,
    pub order_no: String,
    pub batch_no: Option<String>,
    pub source: String,
    pub status: String,
    pub total_amount: Option<f64>,
    pub total_quantity: Option<i64>,
    pub overseas_warehouse: String,
    pub customs_declaration_no: Option<String>,
    pub remarks: Option<String>,
    pub created_by: i64,
    pub created_at: Option<DateTime<Utc>>,
    pub updated_at: Option<DateTime<Utc>>,
    pub submitted_at: Option<DateTime<Utc>>,
    pub returned_at: Option<DateTime<Utc>>,
    pub corrected_at: Option<DateTime<Utc>>,
    pub approved_at: Option<DateTime<Utc>>,
    pub reviewed_at: Option<DateTime<Utc>>,
    pub archived_at: Option<DateTime<Utc>>,
}

impl ReplenishmentOrder {
    pub fn status_enum(&self) -> OrderStatus {
        self.status.parse().unwrap_or(OrderStatus::Draft)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Validate)]
pub struct CreateOrderRequest {
    #[validate(length(min = 1, message = "补货计划单号不能为空"))]
    pub order_no: String,
    pub batch_no: Option<String>,
    #[validate(length(min = 1, message = "来源不能为空"))]
    pub source: String,
    #[validate(length(min = 1, message = "海外仓不能为空"))]
    pub overseas_warehouse: String,
    pub customs_declaration_no: Option<String>,
    pub remarks: Option<String>,
    #[validate(length(min = 1, message = "补货明细不能为空"))]
    pub items: Vec<CreateOrderItemRequest>,
    pub overseas_info: Option<CreateOverseasInfoRequest>,
    pub customs_info: Option<CreateCustomsInfoRequest>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct OrderItem {
    pub id: i64,
    pub replenishment_order_id: i64,
    pub sku: String,
    pub product_name: String,
    pub quantity: i64,
    pub unit_price: f64,
    pub amount: f64,
    pub currency: Option<String>,
    pub origin_country: Option<String>,
    pub hs_code: Option<String>,
    pub weight_per_unit: Option<f64>,
    pub volume_per_unit: Option<f64>,
    pub remarks: Option<String>,
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Validate)]
pub struct CreateOrderItemRequest {
    #[validate(length(min = 1, message = "SKU不能为空"))]
    pub sku: String,
    #[validate(length(min = 1, message = "商品名称不能为空"))]
    pub product_name: String,
    #[validate(range(min = 1, message = "数量必须大于0"))]
    pub quantity: i64,
    #[validate(range(min = 0.01, message = "单价必须大于0"))]
    pub unit_price: f64,
    pub currency: Option<String>,
    pub origin_country: Option<String>,
    pub hs_code: Option<String>,
    pub weight_per_unit: Option<f64>,
    pub volume_per_unit: Option<f64>,
    pub remarks: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct OverseasWarehouseInfo {
    pub id: i64,
    pub replenishment_order_id: i64,
    pub warehouse_code: String,
    pub warehouse_name: String,
    pub expected_delivery_date: Option<String>,
    pub actual_delivery_date: Option<String>,
    pub logistics_provider: Option<String>,
    pub tracking_no: Option<String>,
    pub shipping_method: Option<String>,
    pub insurance_amount: Option<f64>,
    pub status: Option<String>,
    pub exception_reason: Option<String>,
    pub created_at: Option<DateTime<Utc>>,
    pub updated_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Validate)]
pub struct CreateOverseasInfoRequest {
    #[validate(length(min = 1, message = "仓库编码不能为空"))]
    pub warehouse_code: String,
    #[validate(length(min = 1, message = "仓库名称不能为空"))]
    pub warehouse_name: String,
    pub expected_delivery_date: Option<String>,
    pub logistics_provider: Option<String>,
    pub shipping_method: Option<String>,
    pub insurance_amount: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct CustomsDocument {
    pub id: i64,
    pub replenishment_order_id: i64,
    pub declaration_no: Option<String>,
    pub declaration_date: Option<String>,
    pub customs_broker: Option<String>,
    pub declaration_type: Option<String>,
    pub tax_amount: Option<f64>,
    pub duty_amount: Option<f64>,
    pub vat_amount: Option<f64>,
    pub status: Option<String>,
    pub documents: Option<String>,
    pub rejection_reason: Option<String>,
    pub cleared_at: Option<DateTime<Utc>>,
    pub created_at: Option<DateTime<Utc>>,
    pub updated_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Validate)]
pub struct CreateCustomsInfoRequest {
    pub declaration_no: Option<String>,
    pub customs_broker: Option<String>,
    pub declaration_type: Option<String>,
    pub documents: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct AuditTrail {
    pub id: i64,
    pub replenishment_order_id: i64,
    pub operation_type: String,
    pub old_status: Option<String>,
    pub new_status: String,
    pub operator_id: i64,
    pub operator_name: String,
    pub evidence: Option<String>,
    pub exception_reason: Option<String>,
    pub remarks: Option<String>,
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditTrailRequest {
    pub operation_type: String,
    pub evidence: Option<String>,
    pub exception_reason: Option<String>,
    pub remarks: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct BatchImport {
    pub id: i64,
    pub batch_no: String,
    pub source: String,
    pub file_name: String,
    pub total_count: i64,
    pub success_count: i64,
    pub failed_count: i64,
    pub duplicate_count: i64,
    pub imported_by: i64,
    pub imported_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ImportError {
    pub id: i64,
    pub batch_import_id: i64,
    pub row_number: i64,
    pub order_no: Option<String>,
    pub error_code: String,
    pub error_message: String,
    pub field_name: Option<String>,
    pub field_value: Option<String>,
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportResult {
    pub batch: BatchImport,
    pub errors: Vec<ImportError>,
    pub success_orders: Vec<ReplenishmentOrder>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DashboardStatistics {
    pub total_orders: i64,
    pub draft_count: i64,
    pub submitted_count: i64,
    pub approved_count: i64,
    pub archived_count: i64,
    pub returned_count: i64,
    pub pending_review_count: i64,
    pub today_import_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct OfflineLedger {
    pub id: i64,
    pub replenishment_order_id: i64,
    pub batch_no: String,
    pub source: String,
    pub original_data: String,
    pub current_data: Option<String>,
    pub diff_data: Option<String>,
    pub is_duplicate: i64,
    pub duplicate_order_no: Option<String>,
    pub diff_amount: f64,
    pub diff_quantity: i64,
    pub version: i64,
    pub created_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrderDetailResponse {
    pub order: ReplenishmentOrder,
    pub items: Vec<OrderItem>,
    pub overseas_info: Option<OverseasWarehouseInfo>,
    pub customs_info: Option<CustomsDocument>,
    pub audit_trails: Vec<AuditTrail>,
    pub offline_ledger: Option<OfflineLedger>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrderQueryParams {
    pub status: Option<String>,
    pub order_no: Option<String>,
    pub batch_no: Option<String>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub page: Option<i64>,
    pub page_size: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaginatedResponse<T> {
    pub data: Vec<T>,
    pub total: i64,
    pub page: i64,
    pub page_size: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiResponse<T> {
    pub code: i32,
    pub message: String,
    pub data: Option<T>,
}

impl<T> ApiResponse<T> {
    pub fn success(data: T) -> Self {
        ApiResponse {
            code: 0,
            message: "success".to_string(),
            data: Some(data),
        }
    }

    pub fn error(code: i32, message: String) -> Self {
        ApiResponse {
            code,
            message,
            data: None,
        }
    }
}
