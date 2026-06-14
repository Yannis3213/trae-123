use serde::{Deserialize, Serialize};
use chrono::NaiveDateTime;
use sqlx::FromRow;
use uuid::Uuid;
use crate::models::attachment::AttachmentInfo;
use crate::models::audit::AuditLogInfo;

#[derive(Debug, Serialize, Deserialize, Clone, FromRow)]
pub struct DocumentInspection {
    pub id: String,
    pub doc_no: String,
    pub customer_name: String,
    pub customer_no: String,
    pub doc_type: String,
    pub doc_year: i32,
    pub status: String,
    pub current_handler: Option<String>,
    pub created_by: String,
    pub handler_role: String,
    pub exception_reason: Option<String>,
    pub next_action: Option<String>,
    pub overdue_flag: i32,
    pub missing_docs: Option<String>,
    pub evidence_ids: Option<String>,
    pub remark: Option<String>,
    pub version: i32,
    pub deadline: Option<NaiveDateTime>,
    pub created_at: NaiveDateTime,
    pub updated_at: NaiveDateTime,
}

#[derive(Debug, Deserialize)]
pub struct CreateDocRequest {
    pub customer_name: String,
    pub customer_no: String,
    pub doc_type: String,
    pub doc_year: i32,
    pub deadline: Option<NaiveDateTime>,
    pub remark: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ProcessDocRequest {
    pub doc_id: String,
    pub action: String,
    pub target_status: Option<String>,
    pub target_display_status: Option<String>,
    pub exception_reason: Option<String>,
    pub next_action: Option<String>,
    pub missing_docs: Option<String>,
    pub remark: Option<String>,
    pub evidence_ids: Option<Vec<String>>,
    pub version: i32,
}

#[derive(Debug, Deserialize)]
pub struct BatchProcessRequest {
    pub items: Vec<ProcessDocRequest>,
}

#[derive(Debug, Serialize)]
pub struct BatchProcessResultItem {
    pub doc_id: String,
    pub doc_no: String,
    pub success: bool,
    pub reason: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct BatchProcessResponse {
    pub total: usize,
    pub success_count: usize,
    pub fail_count: usize,
    pub items: Vec<BatchProcessResultItem>,
}

#[derive(Debug, Deserialize)]
pub struct DocQueryParams {
    pub status: Option<String>,
    pub role: Option<String>,
    pub keyword: Option<String>,
    pub page: Option<i32>,
    pub page_size: Option<i32>,
}

#[derive(Debug, Serialize)]
pub struct DocListResponse {
    pub total: i64,
    pub list: Vec<DocDetail>,
}

#[derive(Debug, Serialize, Clone)]
pub struct ActionOption {
    pub action: String,
    pub label: String,
    pub target_display_status: String,
    pub need_evidence: bool,
}

#[derive(Debug, Serialize, Clone)]
pub struct DocDetail {
    pub id: String,
    pub doc_no: String,
    pub customer_name: String,
    pub customer_no: String,
    pub doc_type: String,
    pub doc_year: i32,
    pub status: String,
    pub display_status: String,
    pub current_handler: Option<String>,
    pub current_handler_name: Option<String>,
    pub created_by: String,
    pub creator_name: String,
    pub handler_role: String,
    pub exception_reason: Option<String>,
    pub next_action: Option<String>,
    pub overdue_flag: i32,
    pub missing_docs: Option<String>,
    pub evidence_ids: Option<String>,
    pub remark: Option<String>,
    pub version: i32,
    pub deadline: Option<NaiveDateTime>,
    pub created_at: NaiveDateTime,
    pub updated_at: NaiveDateTime,
    pub attachments: Vec<AttachmentInfo>,
    pub audit_logs: Vec<AuditLogInfo>,
    pub allowed_actions: Vec<ActionOption>,
}

impl DocumentInspection {
    pub fn new(
        doc_no: String,
        customer_name: String,
        customer_no: String,
        doc_type: String,
        doc_year: i32,
        created_by: String,
        deadline: Option<NaiveDateTime>,
        remark: Option<String>,
    ) -> Self {
        let now = chrono::Utc::now().naive_utc();
        Self {
            id: Uuid::new_v4().to_string(),
            doc_no,
            customer_name,
            customer_no,
            doc_type,
            doc_year,
            status: "待确认".to_string(),
            current_handler: None,
            created_by,
            handler_role: "运营主管".to_string(),
            exception_reason: None,
            next_action: None,
            overdue_flag: 0,
            missing_docs: None,
            evidence_ids: None,
            remark,
            version: 1,
            deadline,
            created_at: now,
            updated_at: now,
        }
    }
}

pub fn internal_to_display_status(internal: &str) -> String {
    match internal {
        "待补录" | "待复核" | "待确认" => "待确认".to_string(),
        "异常" => "异常".to_string(),
        "已复查" => "已复查".to_string(),
        _ => "待确认".to_string(),
    }
}

pub fn compute_allowed_actions(role: &str, internal_status: &str, user_id: &str, doc: &DocumentInspection) -> Vec<ActionOption> {
    let mut actions: Vec<ActionOption> = Vec::new();
    let is_creator = doc.created_by == user_id;
    let is_current_handler = doc.current_handler.as_deref() == Some(user_id);

    let display_status = internal_to_display_status(internal_status);

    match role {
        "客户经理" => {
            if internal_status == "待补录" && (is_creator || is_current_handler) {
                actions.push(ActionOption {
                    action: "补录".to_string(),
                    label: "补录提交".to_string(),
                    target_display_status: "待确认".to_string(),
                    need_evidence: true,
                });
            }
            if internal_status == "待确认" && is_creator {
                // 客户经理作为创建人可查看自己建的单，但不能修改
            }
        }
        "运营主管" => {
            if internal_status == "待确认" {
                actions.push(ActionOption {
                    action: "推进".to_string(),
                    label: "推进至支行行长复核".to_string(),
                    target_display_status: "待确认".to_string(),
                    need_evidence: true,
                });
                actions.push(ActionOption {
                    action: "标记补录".to_string(),
                    label: "退回客户经理补录".to_string(),
                    target_display_status: "待确认".to_string(),
                    need_evidence: false,
                });
                actions.push(ActionOption {
                    action: "标记异常".to_string(),
                    label: "标记异常".to_string(),
                    target_display_status: "异常".to_string(),
                    need_evidence: false,
                });
            }
            if internal_status == "待补录" {
                actions.push(ActionOption {
                    action: "推进".to_string(),
                    label: "补录后推进复核".to_string(),
                    target_display_status: "待确认".to_string(),
                    need_evidence: true,
                });
                actions.push(ActionOption {
                    action: "标记异常".to_string(),
                    label: "标记异常".to_string(),
                    target_display_status: "异常".to_string(),
                    need_evidence: false,
                });
            }
            if internal_status == "异常" {
                actions.push(ActionOption {
                    action: "解除异常".to_string(),
                    label: "解除异常".to_string(),
                    target_display_status: "待确认".to_string(),
                    need_evidence: true,
                });
                actions.push(ActionOption {
                    action: "标记补录".to_string(),
                    label: "退回补录".to_string(),
                    target_display_status: "待确认".to_string(),
                    need_evidence: false,
                });
            }
        }
        "支行行长" => {
            if internal_status == "待复核" {
                actions.push(ActionOption {
                    action: "复核".to_string(),
                    label: "复核通过".to_string(),
                    target_display_status: "已复查".to_string(),
                    need_evidence: true,
                });
                actions.push(ActionOption {
                    action: "退回".to_string(),
                    label: "退回补录".to_string(),
                    target_display_status: "待确认".to_string(),
                    need_evidence: false,
                });
                actions.push(ActionOption {
                    action: "标记异常".to_string(),
                    label: "标记异常".to_string(),
                    target_display_status: "异常".to_string(),
                    need_evidence: false,
                });
            }
            if internal_status == "异常" {
                actions.push(ActionOption {
                    action: "复查".to_string(),
                    label: "复查通过".to_string(),
                    target_display_status: "已复查".to_string(),
                    need_evidence: true,
                });
            }
        }
        _ => {}
    }

    actions.push(ActionOption {
        action: "查看".to_string(),
        label: "查看详情".to_string(),
        target_display_status: display_status.clone(),
        need_evidence: false,
    });
    actions
}

pub fn resolve_target_internal_status(
    action: &str,
    current_internal: &str,
    role: &str,
    target_display: Option<&str>,
    explicit_target: Option<&str>,
) -> String {
    if let Some(ts) = explicit_target {
        return ts.to_string();
    }
    if let Some(display) = target_display {
        match (action, current_internal, role, display) {
            ("补录", "待补录", _, "待确认") => return "待确认".to_string(),
            ("推进", "待确认", "运营主管", "待确认") => return "待复核".to_string(),
            ("推进", "待补录", "运营主管", "待确认") => return "待复核".to_string(),
            ("标记补录", _, "运营主管", "待确认") => return "待补录".to_string(),
            ("标记异常", _, _, "异常") => return "异常".to_string(),
            ("解除异常", "异常", _, "待确认") => return "待确认".to_string(),
            ("复核", "待复核", "支行行长", "已复查") => return "已复查".to_string(),
            ("复查", "异常", "支行行长", "已复查") => return "已复查".to_string(),
            ("退回", "待复核", "支行行长", "待确认") => return "待补录".to_string(),
            (_, _, _, d) if d == "待确认" => return "待确认".to_string(),
            (_, _, _, d) if d == "异常" => return "异常".to_string(),
            (_, _, _, d) if d == "已复查" => return "已复查".to_string(),
            _ => {}
        }
    }
    match action {
        "推进" => "待复核".to_string(),
        "标记补录" | "退回" => "待补录".to_string(),
        "标记异常" => "异常".to_string(),
        "解除异常" => "待确认".to_string(),
        "复核" | "复查" => "已复查".to_string(),
        "补录" => "待确认".to_string(),
        _ => current_internal.to_string(),
    }
}
