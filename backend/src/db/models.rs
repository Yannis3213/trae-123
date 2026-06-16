use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use chrono::{DateTime, Utc};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct User {
    pub id: String,
    pub username: String,
    pub password_hash: String,
    pub real_name: String,
    pub role: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserDto {
    pub id: String,
    pub username: String,
    pub real_name: String,
    pub role: String,
}

impl From<User> for UserDto {
    fn from(u: User) -> Self {
        Self {
            id: u.id,
            username: u.username,
            real_name: u.real_name,
            role: u.role,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct TherapyServiceOrder {
    pub id: String,
    pub order_no: String,
    pub patient_name: String,
    pub patient_gender: String,
    pub patient_age: i32,
    pub diagnosis: String,
    pub therapy_items: String,
    pub schedule_date: String,
    pub schedule_time: String,
    pub registrar_id: Option<String>,
    pub supervisor_id: Option<String>,
    pub reviewer_id: Option<String>,
    pub status: String,
    pub remark: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TherapyServiceOrderItem {
    #[serde(flatten)]
    pub order: TherapyServiceOrder,
    pub registrar_name: Option<String>,
    pub supervisor_name: Option<String>,
    pub reviewer_name: Option<String>,
    pub current_role: Option<String>,
    pub current_handler: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TherapyServiceOrderDetail {
    #[serde(flatten)]
    pub order: TherapyServiceOrder,
    pub registrar_name: Option<String>,
    pub supervisor_name: Option<String>,
    pub reviewer_name: Option<String>,
    pub audit_trails: Vec<AuditTrail>,
    pub consultation_records: Vec<ConsultationRecord>,
    pub current_role: Option<String>,
    pub current_handler: Option<String>,
    pub available_actions: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct AuditTrail {
    pub id: String,
    pub order_id: String,
    pub action: String,
    pub operator_id: String,
    pub operator_name: String,
    pub operator_role: String,
    pub remark: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ImportBatch {
    pub id: String,
    pub batch_no: String,
    pub total_count: i32,
    pub success_count: i32,
    pub failed_count: i32,
    pub conflict_count: i32,
    pub overwrite_count: i32,
    pub new_count: i32,
    pub operator_id: String,
    pub operator_name: String,
    pub status: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ImportRecord {
    pub id: String,
    pub batch_id: String,
    pub row_index: i32,
    pub order_no: String,
    pub status: String,
    pub error_message: Option<String>,
    pub conflict_order_id: Option<String>,
    pub retry_count: i32,
    pub raw_data: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ConsultationRecord {
    pub id: String,
    pub order_id: String,
    pub assistant_name: String,
    pub physician_name: String,
    pub chief_complaint: Option<String>,
    pub present_illness: Option<String>,
    pub tongue_condition: Option<String>,
    pub pulse_condition: Option<String>,
    pub treatment_plan: Option<String>,
    pub prescription: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Notification {
    pub id: String,
    pub user_id: String,
    pub title: String,
    pub content: String,
    pub order_id: Option<String>,
    pub is_read: bool,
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
    pub user: UserDto,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub username: String,
    pub role: String,
    pub exp: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateOrderRequest {
    pub patient_name: String,
    pub patient_gender: String,
    pub patient_age: i32,
    pub diagnosis: String,
    pub therapy_items: String,
    pub schedule_date: String,
    pub schedule_time: String,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateOrderRequest {
    pub patient_name: Option<String>,
    pub patient_gender: Option<String>,
    pub patient_age: Option<i32>,
    pub diagnosis: Option<String>,
    pub therapy_items: Option<String>,
    pub schedule_date: Option<String>,
    pub schedule_time: Option<String>,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessOrderRequest {
    pub action: String,
    pub remark: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportResult {
    pub batch_id: String,
    pub batch_no: String,
    pub total: i32,
    pub success: i32,
    pub failed: i32,
    pub new_count: i32,
    pub overwrite_count: i32,
    pub conflict_count: i32,
    pub records: Vec<ImportRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatisticsResponse {
    pub total_orders: i64,
    pub pending_assignment: i64,
    pub transferred: i64,
    pub visited: i64,
    pub today_orders: i64,
    pub this_week_orders: i64,
    pub this_month_orders: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct PageQuery {
    pub page: Option<u32>,
    pub page_size: Option<u32>,
    pub status: Option<String>,
    pub keyword: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct PageResult<T> {
    pub items: Vec<T>,
    pub total: i64,
    pub page: u32,
    pub page_size: u32,
}
