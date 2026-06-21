use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: i64,
    pub username: String,
    pub role: String,
    pub display_name: String,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Serialize)]
pub struct LoginResponse {
    pub token: String,
    pub user: User,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InspectionForm {
    pub id: i64,
    pub form_no: String,
    pub station_name: String,
    pub pile_id: String,
    pub pile_type: String,
    pub inspector_id: i64,
    pub status: String,
    pub priority: String,
    pub version: i64,
    pub previous_handler_result: Option<String>,
    pub review_conclusion: Option<String>,
    pub anomaly_stop_reason: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InspectionItem {
    pub id: i64,
    pub form_id: i64,
    pub item_name: String,
    pub item_category: String,
    pub check_result: Option<String>,
    pub check_value: Option<String>,
    pub standard_value: Option<String>,
    pub is_abnormal: i64,
    pub remark: Option<String>,
    pub original_item_id: Option<i64>,
    pub is_supplement: i64,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FormStatusLog {
    pub id: i64,
    pub form_id: i64,
    pub from_status: String,
    pub to_status: String,
    pub operator_id: i64,
    pub operator_name: String,
    pub action_type: String,
    pub action_remark: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SupplementRecord {
    pub id: i64,
    pub form_id: i64,
    pub item_id: Option<i64>,
    pub supplement_type: String,
    pub original_value: Option<String>,
    pub supplement_value: Option<String>,
    pub supplement_reason: String,
    pub operator_id: i64,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnomalyRecord {
    pub id: i64,
    pub form_id: i64,
    pub anomaly_type: String,
    pub anomaly_reason: String,
    pub handler_id: i64,
    pub handler_result: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Notification {
    pub id: i64,
    pub form_id: i64,
    pub user_id: i64,
    pub message: String,
    pub is_read: i64,
    pub created_at: String,
}

#[derive(Debug, Serialize)]
pub struct InspectionDetail {
    pub form: InspectionForm,
    pub items: Vec<ItemGroup>,
    pub supplements: Vec<SupplementPair>,
    pub status_history: Vec<FormStatusLog>,
    pub anomaly_records: Vec<AnomalyRecord>,
}

#[derive(Debug, Serialize)]
pub struct ItemGroup {
    pub original: InspectionItem,
    pub supplements: Vec<InspectionItem>,
}

#[derive(Debug, Serialize)]
pub struct SupplementPair {
    pub original: Option<SupplementRecord>,
    pub supplement: SupplementRecord,
}

#[derive(Debug, Deserialize)]
pub struct CreateInspectionRequest {
    pub station_name: String,
    pub pile_id: String,
    pub pile_type: String,
    pub inspector_id: i64,
    pub items: Vec<CreateItemInput>,
}

#[derive(Debug, Deserialize)]
pub struct CreateItemInput {
    pub item_name: String,
    pub item_category: String,
    pub standard_value: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ActionRequest {
    pub action: String,
    pub data: Option<serde_json::Value>,
    pub version: Option<i64>,
}

#[derive(Debug, Deserialize)]
pub struct BatchActionRequest {
    pub ids: Vec<i64>,
    pub action: String,
    pub data: Option<serde_json::Value>,
    pub versions: Option<std::collections::HashMap<i64, i64>>,
}

#[derive(Debug, Serialize)]
pub struct BatchResult {
    pub id: i64,
    pub success: bool,
    pub error: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct BatchActionResponse {
    pub results: Vec<BatchResult>,
}

#[derive(Debug, Deserialize)]
pub struct SupplementRequest {
    pub supplement_type: String,
    pub item_id: Option<i64>,
    pub supplement_value: Option<String>,
    pub supplement_reason: String,
}

#[derive(Debug, Serialize)]
pub struct InspectionListResponse {
    pub list: Vec<InspectionForm>,
    pub total: i64,
}

#[derive(Debug, Serialize)]
pub struct StatisticsResponse {
    pub by_status: serde_json::Value,
    pub by_station: serde_json::Value,
    pub recent_anomalies: Vec<AnomalyRecord>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Claims {
    pub user_id: i64,
    pub role: String,
    pub exp: usize,
}
