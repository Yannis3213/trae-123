use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: String,
    pub username: String,
    pub password: String,
    pub role: String,
    pub display_name: String,
    pub created_at: String,
}

impl User {
    pub fn new(username: &str, password: &str, role: &str, display_name: &str) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            username: username.to_string(),
            password: password.to_string(),
            role: role.to_string(),
            display_name: display_name.to_string(),
            created_at: chrono::Utc::now().to_rfc3339(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServiceTicket {
    pub id: String,
    pub ticket_no: String,
    pub customer_name: String,
    pub customer_contact: String,
    pub service_type: String,
    pub priority: String,
    pub description: String,
    pub status: String,
    pub evidence: Option<String>,
    pub exception_reason: Option<String>,
    pub assigned_to: Option<String>,
    pub created_by: Option<String>,
    pub reviewed_by: Option<String>,
    pub registered_at: String,
    pub processed_at: Option<String>,
    pub verified_at: Option<String>,
    pub archived_at: Option<String>,
    pub due_at: String,
    pub retry_count: i64,
    pub last_retry_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditTrail {
    pub id: String,
    pub ticket_id: String,
    pub action: String,
    pub old_status: Option<String>,
    pub new_status: Option<String>,
    pub operator_id: Option<String>,
    pub operator_name: String,
    pub remark: Option<String>,
    pub evidence: Option<String>,
    pub created_at: String,
}

impl AuditTrail {
    pub fn new(
        ticket_id: &str,
        action: &str,
        old_status: Option<&str>,
        new_status: Option<&str>,
        operator_id: Option<&str>,
        operator_name: &str,
        remark: Option<&str>,
        evidence: Option<&str>,
    ) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            ticket_id: ticket_id.to_string(),
            action: action.to_string(),
            old_status: old_status.map(|s| s.to_string()),
            new_status: new_status.map(|s| s.to_string()),
            operator_id: operator_id.map(|s| s.to_string()),
            operator_name: operator_name.to_string(),
            remark: remark.map(|s| s.to_string()),
            evidence: evidence.map(|s| s.to_string()),
            created_at: chrono::Utc::now().to_rfc3339(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImport {
    pub id: String,
    pub batch_no: String,
    pub file_name: String,
    pub total_count: i64,
    pub success_count: i64,
    pub new_count: i64,
    pub overwrite_count: i64,
    pub conflict_count: i64,
    pub fail_count: i64,
    pub status: String,
    pub imported_by: Option<String>,
    pub imported_at: String,
    pub error_log: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportItem {
    pub id: String,
    pub batch_id: String,
    pub ticket_no: String,
    pub row_index: i64,
    pub action: String,
    pub status: String,
    pub ticket_id: Option<String>,
    pub error_message: Option<String>,
    pub retry_count: i64,
    pub last_retry_at: Option<String>,
    pub raw_data: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportDetail {
    pub batch: BatchImport,
    pub items: Vec<BatchImportItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateTicketRequest {
    pub ticket_no: String,
    pub customer_name: String,
    pub customer_contact: String,
    pub service_type: String,
    pub priority: String,
    pub description: String,
    pub due_at: String,
    pub assigned_to: Option<String>,
    pub created_by: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateTicketRequest {
    pub customer_name: Option<String>,
    pub customer_contact: Option<String>,
    pub service_type: Option<String>,
    pub priority: Option<String>,
    pub description: Option<String>,
    pub due_at: Option<String>,
    pub assigned_to: Option<String>,
    pub status: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessRequest {
    pub evidence: String,
    pub operator_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VerifyRequest {
    pub remark: Option<String>,
    pub operator_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReturnRequest {
    pub exception_reason: String,
    pub operator_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CorrectRequest {
    pub description: Option<String>,
    pub customer_contact: Option<String>,
    pub remark: String,
    pub operator_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportRow {
    pub ticket_no: String,
    pub customer_name: String,
    pub customer_contact: String,
    pub service_type: String,
    pub priority: String,
    pub description: String,
    pub due_at: String,
    pub assigned_to: Option<String>,
    pub overwrite: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportRequest {
    pub file_name: String,
    pub rows: Vec<BatchImportRow>,
    pub imported_by: Option<String>,
    pub overwrite: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RetryRequest {
    pub overwrite: Option<bool>,
    pub operator_id: Option<String>,
}
