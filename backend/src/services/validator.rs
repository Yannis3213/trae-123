use crate::models::{AnomalyCategory, RenewalTask, TaskStatus};
use chrono::Utc;
use sqlx::SqlitePool;

pub struct MaterialCheckResult {
    pub complete: bool,
    pub missing_fields: Vec<String>,
    pub anomalies: Vec<(AnomalyCategory, String)>,
}

pub async fn check_material_completeness(
    pool: &SqlitePool,
    task: &RenewalTask,
) -> MaterialCheckResult {
    let mut missing = Vec::new();
    let mut anomalies = Vec::new();

    let risk_count: Option<i64> = sqlx::query_scalar(
        "SELECT COUNT(*) FROM renewal_risks WHERE task_id = ?"
    )
    .bind(task.id.to_string())
    .fetch_optional(pool)
    .await
    .unwrap_or(None);

    if risk_count.unwrap_or(0) == 0 {
        missing.push("续费风险评估".to_string());
        anomalies.push((AnomalyCategory::Material, "缺少续费风险评估记录".to_string()));
    }

    let followup_count: Option<i64> = sqlx::query_scalar(
        "SELECT COUNT(*) FROM follow_up_records WHERE task_id = ?"
    )
    .bind(task.id.to_string())
    .fetch_optional(pool)
    .await
    .unwrap_or(None);

    if followup_count.unwrap_or(0) == 0 {
        missing.push("客户跟进记录".to_string());
        anomalies.push((AnomalyCategory::Material, "缺少客户跟进记录".to_string()));
    }

    let bc_exists: Option<i64> = sqlx::query_scalar(
        "SELECT COUNT(*) FROM business_confirmations WHERE task_id = ? AND confirmed = 1"
    )
    .bind(task.id.to_string())
    .fetch_optional(pool)
    .await
    .unwrap_or(None);

    if bc_exists.unwrap_or(0) == 0 {
        missing.push("商务确认".to_string());
        anomalies.push((AnomalyCategory::Material, "缺少已确认的商务确认信息".to_string()));
    }

    MaterialCheckResult {
        complete: missing.is_empty(),
        missing_fields: missing,
        anomalies,
    }
}

pub fn check_timeliness(task: &RenewalTask) -> Option<(AnomalyCategory, String)> {
    let now = Utc::now();

    if now > task.expiry_date {
        return Some((
            AnomalyCategory::Timeline,
            format!(
                "合同已于 {} 过期，当前状态为「{}」",
                task.expiry_date.format("%Y-%m-%d"),
                task.status.display_name()
            ),
        ));
    }

    if now > task.deadline && !matches!(task.status, TaskStatus::Archived) {
        return Some((
            AnomalyCategory::Timeline,
            format!(
                "办理截止日 {} 已过，任务仍未归档",
                task.deadline.format("%Y-%m-%d")
            ),
        ));
    }

    None
}

pub fn check_version(request_version: i64, current_version: i64) -> Option<(AnomalyCategory, String)> {
    if request_version < current_version {
        return Some((
            AnomalyCategory::Status,
            format!(
                "版本冲突：您使用的是 v{}，当前已更新至 v{}，请刷新后重试",
                request_version, current_version
            ),
        ));
    }
    None
}

pub fn check_handler_permission(
    task: &RenewalTask,
    current_user: &str,
    allowed_handlers: &[String],
) -> Option<(AnomalyCategory, String)> {
    if !allowed_handlers.contains(&current_user.to_string())
        && !matches!(task.current_handler.as_deref(), Some(h) if h == current_user)
    {
        return Some((
            AnomalyCategory::Permission,
            format!("当前处理人是 {:?}，您（{}）无权操作此任务", task.current_handler, current_user),
        ));
    }
    None
}
