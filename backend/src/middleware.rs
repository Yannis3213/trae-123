use crate::error::{AppError, Result};
use crate::models::*;
use chrono::Utc;
use uuid::Uuid;

pub fn validate_role(role: &str) -> Result<Role> {
    Role::from_str(role).ok_or_else(|| {
        AppError::Permission(format!("无效的角色: {}", role))
    })
}

pub fn validate_permission_for_action(
    plan: &MediaPlan,
    operator_role: &Role,
    operator_id: &str,
    action: &str,
) -> Result<()> {
    let status = PlanStatus::from_str(&plan.status)
        .ok_or_else(|| AppError::StatusConflict(format!("未知状态: {}", plan.status)))?;

    if plan.current_handler_role != operator_role.as_str() {
        return Err(AppError::Permission(format!(
            "当前岗位不匹配：该计划单当前处理岗位为[{}]，您的岗位是[{}]",
            Role::from_str(&plan.current_handler_role)
                .map(|r| r.display_name())
                .unwrap_or(&plan.current_handler_role),
            operator_role.display_name()
        )));
    }

    if plan.current_handler != operator_id {
        return Err(AppError::Permission(format!(
            "您不是分配到的处理人，本计划单分配给 [{}]，您登录的是 [{}]",
            plan.current_handler, operator_id
        )));
    }

    match action {
        "create" => {
            if !matches!(operator_role, Role::Registrant) {
                return Err(AppError::Permission(
                    "只有媒介计划登记员可以创建媒介计划单".to_string()
                ));
            }
        }
        "submit" => {
            if !matches!(operator_role, Role::Registrant) {
                return Err(AppError::Permission(
                    "只有媒介计划登记员可以提交媒介计划单".to_string()
                ));
            }
            if !matches!(status, PlanStatus::Draft | PlanStatus::PendingCorrection) {
                return Err(AppError::StatusConflict(format!(
                    "当前状态[{}]不允许提交操作，请检查是否已流转到下一环节",
                    status.display_name()
                )));
            }
        }
        "correct" => {
            if !matches!(operator_role, Role::Registrant) {
                return Err(AppError::Permission(
                    "只有媒介计划登记员可以补正媒介计划单".to_string()
                ));
            }
            if !matches!(status, PlanStatus::PendingCorrection) {
                return Err(AppError::StatusConflict(format!(
                    "当前状态[{}]不允许补正操作；仅「待补正」状态下可补正",
                    status.display_name()
                )));
            }
        }
        "audit" => {
            if !matches!(operator_role, Role::Auditor) {
                return Err(AppError::Permission(
                    "只有媒介计划审核主管可以核验媒介计划单".to_string()
                ));
            }
            if !matches!(status, PlanStatus::UnderReview) {
                return Err(AppError::StatusConflict(format!(
                    "当前状态[{}]不允许核验操作；仅「复核中」状态下可核验",
                    status.display_name()
                )));
            }
            if plan.reviewer_id.is_some() {
                return Err(AppError::StatusConflict(
                    "该计划单已流转至复核负责人环节，审核主管无权再次操作".to_string()
                ));
            }
        }
        "reject_to_correct" => {
            if !matches!(operator_role, Role::Auditor) {
                return Err(AppError::Permission(
                    "只有媒介计划审核主管可以退回补正".to_string()
                ));
            }
            if !matches!(status, PlanStatus::UnderReview) {
                return Err(AppError::StatusConflict(format!(
                    "当前状态[{}]不允许退回补正操作",
                    status.display_name()
                )));
            }
            if plan.reviewer_id.is_some() {
                return Err(AppError::StatusConflict(
                    "该计划单已流转至复核负责人，应由复核负责人退回核验而非审核主管退回补正".to_string()
                ));
            }
        }
        "review" => {
            if !matches!(operator_role, Role::Reviewer) {
                return Err(AppError::Permission(
                    "只有广告代理公司复核负责人可以复核归档".to_string()
                ));
            }
            if !matches!(status, PlanStatus::UnderReview) {
                return Err(AppError::StatusConflict(format!(
                    "当前状态[{}]不允许复核归档操作",
                    status.display_name()
                )));
            }
            if plan.auditor_id.is_none() {
                return Err(AppError::StatusConflict(
                    "该计划单尚未经审核主管核验通过，不得直接复核归档".to_string()
                ));
            }
        }
        "reject_to_audit" => {
            if !matches!(operator_role, Role::Reviewer) {
                return Err(AppError::Permission(
                    "只有广告代理公司复核负责人可以退回核验".to_string()
                ));
            }
            if !matches!(status, PlanStatus::UnderReview) {
                return Err(AppError::StatusConflict(format!(
                    "当前状态[{}]不允许退回核验操作",
                    status.display_name()
                )));
            }
            if plan.auditor_id.is_none() {
                return Err(AppError::StatusConflict(
                    "该计划单尚未分配审核主管，无法退回核验".to_string()
                ));
            }
        }
        _ => {
            return Err(AppError::Validation(format!("未知操作: {}", action)));
        }
    }

    Ok(())
}

pub fn validate_version(plan: &MediaPlan, provided_version: i32) -> Result<()> {
    if provided_version < plan.version {
        return Err(AppError::VersionConflict(format!(
            "版本冲突：您提交的版本v{}已过期，当前最新版本为v{}",
            provided_version, plan.version
        )));
    }
    if provided_version > plan.version {
        return Err(AppError::VersionConflict(format!(
            "版本冲突：您提交的版本v{}不合法，当前最新版本为v{}",
            provided_version, plan.version
        )));
    }
    Ok(())
}

pub fn validate_evidence(
    action: &str,
    has_evidence: bool,
    evidence_required: bool,
) -> Result<()> {
    let needs_evidence = matches!(action, "submit" | "correct" | "audit" | "review");
    if needs_evidence && evidence_required && !has_evidence {
        return Err(AppError::MaterialMissing(
            "该操作必须上传证据材料（附件或证据说明）".to_string()
        ));
    }
    Ok(())
}

pub fn validate_batch_action_prerequisites(
    correction_reason: &Option<String>,
    reject_opinion: &Option<String>,
    action: &str,
) -> Result<()> {
    let is_reject = action.starts_with("reject");
    let is_correct = action == "correct";

    if is_reject && reject_opinion.as_ref().map_or(true, |s| s.trim().is_empty()) {
        return Err(AppError::MaterialMissing(
            "退回操作必须填写退回意见".to_string()
        ));
    }
    if is_correct && correction_reason.as_ref().map_or(true, |s| s.trim().is_empty()) {
        return Err(AppError::MaterialMissing(
            "补正操作必须填写补正说明".to_string()
        ));
    }
    Ok(())
}

pub fn check_time_limit(time_limit: &Option<String>) -> Result<()> {
    if let Some(limit) = time_limit {
        if let Ok(limit_dt) = chrono::DateTime::parse_from_rfc3339(limit) {
            let now = Utc::now();
            if now > limit_dt.with_timezone(&Utc) {
                return Err(AppError::TimeLimit(
                    "处理已超时，该媒介计划单已过处理时限".to_string()
                ));
            }
        }
    }
    Ok(())
}

pub fn classify_exception(err: &AppError) -> ExceptionType {
    match err {
        AppError::MaterialMissing(_) => ExceptionType::Material,
        AppError::Permission(_) => ExceptionType::Permission,
        AppError::TimeLimit(_) => ExceptionType::TimeLimit,
        AppError::StatusConflict(_) => ExceptionType::Status,
        AppError::VersionConflict(_) => ExceptionType::Version,
        AppError::Duplicate(_) => ExceptionType::Duplicate,
        _ => ExceptionType::Status,
    }
}

pub fn get_action_display(action: &str) -> &'static str {
    match action {
        "create" => "创建登记",
        "submit" => "提交核验",
        "correct" => "补正提交",
        "audit" => "核验通过",
        "reject_to_correct" => "退回补正",
        "review" => "复核归档",
        "reject_to_audit" => "退回核验",
        "import" => "批量导入",
        "import_overwrite" => "覆盖导入",
        _ => "未知操作",
    }
}

pub fn get_next_handler_role(
    current_status: &PlanStatus,
    action: &str,
) -> Option<(Role, &'static str)> {
    match (current_status, action) {
        (PlanStatus::Draft, "submit") => {
            Some((Role::Auditor, "aud001"))
        }
        (PlanStatus::PendingCorrection, "correct") => {
            Some((Role::Auditor, "aud001"))
        }
        (PlanStatus::UnderReview, "audit") => {
            Some((Role::Reviewer, "rev001"))
        }
        (PlanStatus::UnderReview, "reject_to_correct") => {
            None
        }
        (PlanStatus::UnderReview, "reject_to_audit") => {
            Some((Role::Auditor, "aud001"))
        }
        (PlanStatus::UnderReview, "review") => {
            None
        }
        _ => None,
    }
}

#[derive(Debug, Clone)]
pub struct TransitionTarget {
    pub handler_id: String,
    pub handler_role: String,
    pub auditor_id: Option<String>,
    pub auditor_name: Option<String>,
    pub reviewer_id: Option<String>,
    pub reviewer_name: Option<String>,
}

pub fn compute_transition_target(
    plan: &MediaPlan,
    operator_id: &str,
    operator_name: &str,
    operator_role: &Role,
    action: &str,
) -> TransitionTarget {
    let current_status = PlanStatus::from_str(&plan.status);
    let next_opt = current_status.and_then(|s| get_next_handler_role(&s, action));

    match (operator_role, action, next_opt) {
        (Role::Registrant, "submit", Some((Role::Auditor, aud_id))) => {
            TransitionTarget {
                handler_id: aud_id.to_string(),
                handler_role: "auditor".to_string(),
                auditor_id: Some(aud_id.to_string()),
                auditor_name: Some("李四".to_string()),
                reviewer_id: plan.reviewer_id.clone(),
                reviewer_name: plan.reviewer_name.clone(),
            }
        }
        (Role::Registrant, "correct", Some((Role::Auditor, aud_id))) => {
            TransitionTarget {
                handler_id: plan.auditor_id.clone().unwrap_or_else(|| aud_id.to_string()),
                handler_role: "auditor".to_string(),
                auditor_id: Some(plan.auditor_id.clone().unwrap_or_else(|| aud_id.to_string())),
                auditor_name: Some(plan.auditor_name.clone().unwrap_or_else(|| "李四".to_string())),
                reviewer_id: plan.reviewer_id.clone(),
                reviewer_name: plan.reviewer_name.clone(),
            }
        }
        (Role::Auditor, "audit", Some((Role::Reviewer, rev_id))) => {
            TransitionTarget {
                handler_id: rev_id.to_string(),
                handler_role: "reviewer".to_string(),
                auditor_id: Some(operator_id.to_string()),
                auditor_name: Some(operator_name.to_string()),
                reviewer_id: Some(rev_id.to_string()),
                reviewer_name: Some("王五".to_string()),
            }
        }
        (Role::Auditor, "reject_to_correct", None) => {
            TransitionTarget {
                handler_id: plan.registrant_id.clone(),
                handler_role: "registrant".to_string(),
                auditor_id: Some(operator_id.to_string()),
                auditor_name: Some(operator_name.to_string()),
                reviewer_id: plan.reviewer_id.clone(),
                reviewer_name: plan.reviewer_name.clone(),
            }
        }
        (Role::Reviewer, "reject_to_audit", Some((Role::Auditor, aud_id))) => {
            TransitionTarget {
                handler_id: plan.auditor_id.clone().unwrap_or_else(|| aud_id.to_string()),
                handler_role: "auditor".to_string(),
                auditor_id: Some(plan.auditor_id.clone().unwrap_or_else(|| aud_id.to_string())),
                auditor_name: Some(plan.auditor_name.clone().unwrap_or_else(|| "李四".to_string())),
                reviewer_id: Some(operator_id.to_string()),
                reviewer_name: Some(operator_name.to_string()),
            }
        }
        (Role::Reviewer, "review", None) => {
            TransitionTarget {
                handler_id: operator_id.to_string(),
                handler_role: "reviewer".to_string(),
                auditor_id: plan.auditor_id.clone(),
                auditor_name: plan.auditor_name.clone(),
                reviewer_id: Some(operator_id.to_string()),
                reviewer_name: Some(operator_name.to_string()),
            }
        }
        _ => {
            TransitionTarget {
                handler_id: plan.current_handler.clone(),
                handler_role: plan.current_handler_role.clone(),
                auditor_id: plan.auditor_id.clone(),
                auditor_name: plan.auditor_name.clone(),
                reviewer_id: plan.reviewer_id.clone(),
                reviewer_name: plan.reviewer_name.clone(),
            }
        }
    }
}

pub fn get_next_status(
    current_status: &PlanStatus,
    action: &str,
) -> Result<PlanStatus> {
    let next = match (current_status, action) {
        (PlanStatus::Draft, "submit") => PlanStatus::UnderReview,
        (PlanStatus::PendingCorrection, "correct") => PlanStatus::UnderReview,
        (PlanStatus::UnderReview, "audit") => PlanStatus::UnderReview,
        (PlanStatus::UnderReview, "reject_to_correct") => PlanStatus::PendingCorrection,
        (PlanStatus::UnderReview, "reject_to_audit") => PlanStatus::UnderReview,
        (PlanStatus::UnderReview, "review") => PlanStatus::Completed,
        _ => {
            return Err(AppError::StatusConflict(format!(
                "状态流转不合法：从[{}]执行[{}]",
                current_status.display_name(),
                get_action_display(action)
            )));
        }
    };
    Ok(next)
}

pub fn create_processing_record(
    plan_id: &str,
    action: &str,
    operator_id: &str,
    operator_name: &str,
    operator_role: &str,
    from_status: &str,
    to_status: &str,
    version: i32,
    correction_reason: Option<String>,
    reject_opinion: Option<String>,
    remark: Option<String>,
) -> ProcessingRecord {
    ProcessingRecord {
        id: Uuid::new_v4().to_string(),
        plan_id: plan_id.to_string(),
        action: action.to_string(),
        action_display: get_action_display(action).to_string(),
        operator_id: operator_id.to_string(),
        operator_name: operator_name.to_string(),
        operator_role: operator_role.to_string(),
        from_status: from_status.to_string(),
        to_status: to_status.to_string(),
        version,
        correction_reason,
        reject_opinion,
        remark,
        processed_at: Utc::now().to_rfc3339(),
    }
}

pub fn create_audit_note(
    plan_id: &str,
    operator_id: &str,
    operator_name: &str,
    operator_role: &str,
    note_type: &str,
    content: String,
    exception_type: Option<&ExceptionType>,
) -> AuditNote {
    AuditNote {
        id: Uuid::new_v4().to_string(),
        plan_id: plan_id.to_string(),
        operator_id: operator_id.to_string(),
        operator_name: operator_name.to_string(),
        operator_role: operator_role.to_string(),
        note_type: note_type.to_string(),
        content,
        exception_type: exception_type.map(|e| e.as_str().to_string()),
        created_at: Utc::now().to_rfc3339(),
    }
}

pub fn create_exception_record(
    plan_id: Option<&str>,
    batch_id: Option<&str>,
    ex_type: &ExceptionType,
    description: String,
    operator_id: &str,
    operator_name: &str,
) -> ExceptionRecord {
    ExceptionRecord {
        id: Uuid::new_v4().to_string(),
        plan_id: plan_id.map(|s| s.to_string()),
        batch_id: batch_id.map(|s| s.to_string()),
        exception_type: ex_type.as_str().to_string(),
        exception_type_display: ex_type.display_name().to_string(),
        description,
        operator_id: operator_id.to_string(),
        operator_name: operator_name.to_string(),
        resolved: false,
        created_at: Utc::now().to_rfc3339(),
        resolved_at: None,
    }
}
