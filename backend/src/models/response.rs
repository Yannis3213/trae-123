use serde::Serialize;

#[derive(Debug, Serialize)]
pub struct ApiResponse<T: Serialize> {
    pub code: i32,
    pub message: String,
    pub data: Option<T>,
}

impl<T: Serialize> ApiResponse<T> {
    pub fn success(data: T) -> Self {
        Self {
            code: 0,
            message: "success".to_string(),
            data: Some(data),
        }
    }

    pub fn success_with_msg(data: T, msg: &str) -> Self {
        Self {
            code: 0,
            message: msg.to_string(),
            data: Some(data),
        }
    }

    pub fn error(code: i32, message: &str) -> Self {
        Self {
            code,
            message: message.to_string(),
            data: None,
        }
    }
}

#[derive(Debug, Serialize)]
pub struct DashboardSummary {
    pub pending_confirm: i64,
    pub exception: i64,
    pub reviewed: i64,
    pub overdue: i64,
    pub missing_docs: i64,
}

#[derive(Debug, Serialize)]
pub struct EvidenceDocRef {
    pub doc_id: String,
    pub doc_no: String,
    pub customer_name: String,
    pub status: String,
    pub display_status: String,
}

#[derive(Debug, Serialize)]
pub struct EvidenceSummary {
    pub corporate_docs: i64,
    pub corporate_doc_list: Vec<EvidenceDocRef>,
    pub annual_reminders: i64,
    pub annual_reminder_list: Vec<EvidenceDocRef>,
    pub correction_archives: i64,
    pub correction_archive_list: Vec<EvidenceDocRef>,
}
