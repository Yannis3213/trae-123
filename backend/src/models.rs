use chrono::{Local, NaiveDate, NaiveDateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct User {
    pub id: i64,
    pub username: String,
    pub password: String,
    pub real_name: String,
    pub role: String,
    pub created_at: Option<NaiveDateTime>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoginRequest {
    pub username: String,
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
    pub real_name: String,
    pub role: String,
    pub role_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ImmunizationPlan {
    pub id: i64,
    pub plan_no: String,
    pub plan_name: String,
    pub vaccine_type: String,
    pub target_animal: String,
    pub plan_date: NaiveDate,
    pub dosage: String,
    pub operator: String,
    pub status: String,
    pub created_by: i64,
    pub created_at: Option<NaiveDateTime>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreatePlanRequest {
    pub plan_no: String,
    pub plan_name: String,
    pub vaccine_type: String,
    pub target_animal: String,
    pub plan_date: String,
    pub dosage: String,
    pub operator: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ImmunizationRecord {
    pub id: i64,
    pub record_no: String,
    pub plan_id: Option<i64>,
    pub vaccine_type: String,
    pub vaccine_batch: String,
    pub animal_type: String,
    pub animal_count: i64,
    pub inoculation_date: NaiveDate,
    pub operator: String,
    pub status: String,
    pub current_stage: String,
    pub warning_level: String,
    pub is_abnormal: bool,
    pub abnormal_reason: Option<String>,
    pub material_shortage: bool,
    pub timeout: bool,
    pub timeout_reason: Option<String>,
    pub correction_reason: Option<String>,
    pub correction_count: i64,
    pub registrar_id: Option<i64>,
    pub auditor_id: Option<i64>,
    pub reviewer_id: Option<i64>,
    pub registered_at: Option<NaiveDateTime>,
    pub audited_at: Option<NaiveDateTime>,
    pub reviewed_at: Option<NaiveDateTime>,
    pub due_date: NaiveDate,
    pub created_at: Option<NaiveDateTime>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecordDetailResponse {
    #[serde(flatten)]
    pub record: ImmunizationRecord,
    pub inoculation: Option<InoculationRegistration>,
    pub abnormal_review: Option<AbnormalReview>,
    pub operation_logs: Vec<OperationLog>,
    pub allowed_operations: Vec<String>,
    pub registrar_name: Option<String>,
    pub auditor_name: Option<String>,
    pub reviewer_name: Option<String>,
    pub warning_level: String,
    pub warning_days: i64,
    pub next_owner_role: Option<String>,
    pub next_action_label: Option<String>,
    pub role_scope: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecordListResponse {
    #[serde(flatten)]
    pub record: ImmunizationRecord,
    pub plan_name: Option<String>,
    pub registrar_name: Option<String>,
    pub auditor_name: Option<String>,
    pub reviewer_name: Option<String>,
    pub allowed_operations: Vec<String>,
    pub warning_level: String,
    pub warning_days: i64,
    pub next_owner_role: Option<String>,
    pub next_action_label: Option<String>,
    pub role_scope: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateRecordRequest {
    pub record_no: String,
    pub plan_id: Option<i64>,
    pub vaccine_type: String,
    pub vaccine_batch: String,
    pub animal_type: String,
    pub animal_count: i64,
    pub inoculation_date: String,
    pub operator: String,
    pub due_date: String,
    pub is_abnormal: Option<bool>,
    pub abnormal_reason: Option<String>,
    pub material_shortage: Option<bool>,
    pub timeout: Option<bool>,
    pub timeout_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateRecordRequest {
    pub vaccine_type: Option<String>,
    pub vaccine_batch: Option<String>,
    pub animal_type: Option<String>,
    pub animal_count: Option<i64>,
    pub inoculation_date: Option<String>,
    pub operator: Option<String>,
    pub due_date: Option<String>,
    pub is_abnormal: Option<bool>,
    pub abnormal_reason: Option<String>,
    pub material_shortage: Option<bool>,
    pub timeout: Option<bool>,
    pub timeout_reason: Option<String>,
    pub correction_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubmitRegistrationRequest {
    pub actual_count: i64,
    pub vaccination_site: String,
    pub vaccine_manufacturer: String,
    pub operator_signature: String,
    pub remarks: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReviewRequest {
    pub result: String,
    pub remark: Option<String>,
    pub correction_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AbnormalReviewRequest {
    pub abnormal_type: String,
    pub abnormal_count: i64,
    pub handling_measures: String,
    pub review_result: String,
    pub reviewer_signature: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct InoculationRegistration {
    pub id: i64,
    pub record_id: i64,
    pub actual_count: i64,
    pub vaccination_site: String,
    pub vaccine_manufacturer: String,
    pub operator_signature: String,
    pub remarks: Option<String>,
    pub created_at: Option<NaiveDateTime>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct AbnormalReview {
    pub id: i64,
    pub record_id: i64,
    pub abnormal_type: String,
    pub abnormal_count: i64,
    pub handling_measures: String,
    pub review_result: String,
    pub reviewer_signature: String,
    pub created_at: Option<NaiveDateTime>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct OperationLog {
    pub id: i64,
    pub record_id: i64,
    pub operator_id: i64,
    pub operation: String,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub remark: Option<String>,
    pub created_at: Option<NaiveDateTime>,
    pub operator_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Claims {
    pub sub: i64,
    pub username: String,
    pub role: String,
    pub exp: usize,
}

impl Claims {
    pub fn new(id: i64, username: String, role: String) -> Self {
        let exp = (Utc::now() + chrono::Duration::hours(24)).timestamp() as usize;
        Self { sub: id, username, role, exp }
    }
}

pub fn get_role_name(role: &str) -> &str {
    match role {
        "registrar" => "免疫登记员",
        "auditor" => "免疫审核主管",
        "reviewer" => "场长复核负责人",
        _ => "未知角色",
    }
}

pub fn get_status_name(status: &str) -> &str {
    match status {
        "pending_correction" => "待补正",
        "reviewing" => "复核中",
        "completed" => "办结",
        _ => "未知状态",
    }
}

pub fn get_stage_name(stage: &str) -> &str {
    match stage {
        "plan" => "免疫计划",
        "registration" => "接种登记",
        "review" => "异常复查",
        _ => "未知阶段",
    }
}

pub fn get_warning_name(level: &str) -> &str {
    match level {
        "normal" => "正常",
        "approaching" => "临期",
        "overdue" => "逾期",
        _ => "未知",
    }
}

pub fn calculate_warning(due_date: NaiveDate) -> (String, i64) {
    let today = Local::now().date_naive();
    let days = due_date.signed_duration_since(today).num_days();
    
    if days > 3 {
        ("normal".to_string(), days)
    } else if days >= 1 {
        ("approaching".to_string(), days)
    } else {
        ("overdue".to_string(), days)
    }
}

pub fn get_next_owner(status: &str, auditor_id: Option<i64>, is_abnormal: bool, _current_stage: &str) -> (Option<String>, Option<String>, String) {
    match status {
        "pending_correction" => {
            (
                Some("registrar".to_string()),
                Some("待补正提交".to_string()),
                "registrar".to_string(),
            )
        }
        "reviewing" => {
            if auditor_id.is_none() {
                let action_label = if is_abnormal {
                    "待异常复查并办理".to_string()
                } else {
                    "待办理".to_string()
                };
                (
                    Some("auditor".to_string()),
                    Some(action_label),
                    "auditor".to_string(),
                )
            } else {
                (
                    Some("reviewer".to_string()),
                    Some("待复核".to_string()),
                    "auditor>reviewer".to_string(),
                )
            }
        }
        "completed" => {
            (
                None,
                Some("已办结".to_string()),
                "completed".to_string(),
            )
        }
        _ => {
            (None, None, "unknown".to_string())
        }
    }
}

pub fn get_allowed_operations(status: &str, current_stage: &str, role: &str, has_abnormal: bool, auditor_id: Option<i64>) -> Vec<String> {
    let mut ops = Vec::new();
    
    match role {
        "registrar" => {
            if status == "pending_correction" {
                ops.push("edit".to_string());
                ops.push("delete".to_string());
                ops.push("submit".to_string());
                if current_stage == "registration" {
                    ops.push("inoculate".to_string());
                }
                if has_abnormal {
                    ops.push("abnormal_review".to_string());
                }
            }
            if status == "reviewing" && current_stage == "registration" {
                ops.push("inoculate".to_string());
            }
        }
        "auditor" => {
            if status == "reviewing" && auditor_id.is_none() {
                ops.push("audit_pass".to_string());
                ops.push("audit_reject".to_string());
                if has_abnormal {
                    ops.push("abnormal_review".to_string());
                }
            }
        }
        "reviewer" => {
            if status == "reviewing" && auditor_id.is_some() {
                ops.push("review_pass".to_string());
                ops.push("review_reject".to_string());
            }
        }
        _ => {}
    }
    
    ops.push("view".to_string());
    ops.push("view_logs".to_string());
    
    ops
}
