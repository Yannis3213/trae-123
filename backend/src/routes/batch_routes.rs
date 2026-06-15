use rocket::serde::json::Json;
use rocket::State;
use rocket::http::Status;
use serde::Deserialize;
use sqlx::SqlitePool;
use std::sync::Arc;
use tokio::sync::Mutex;
use uuid::Uuid;
use chrono::Utc;

use crate::models::*;
use crate::services::auth::AuthService;
use crate::services::state_machine::find_transition;
use crate::services::validator::*;
use crate::middleware::CurrentUser;
use super::auth_routes::ApiResponse;
use super::task_routes::{row_to_task, can_handle_task};

#[derive(Deserialize)]
pub struct BatchRequest {
    pub task_ids: Vec<String>,
    pub action: String,
    pub opinion: String,
    pub version_map: std::collections::HashMap<String, i64>,
}

#[post("/api/batch/process", data = "<body>")]
pub async fn batch_process(
    pool: &State<SqlitePool>,
    auth: &State<Arc<Mutex<AuthService>>>,
    current_user: CurrentUser,
    body: Json<BatchRequest>,
) -> Result<Json<ApiResponse<Vec<BatchResultItem>>>, Status> {
    let user = current_user.username.ok_or(Status::Unauthorized)?;
    let role = current_user.role.clone().ok_or(Status::Unauthorized)?;

    let batch_id = Uuid::new_v4();
    let mut results = Vec::new();

    for task_id_str in &body.task_ids {
        let task_uuid = match Uuid::parse_str(task_id_str) {
            Ok(u) => u,
            Err(_) => {
                results.push(BatchResultItem {
                    task_id: Uuid::nil(),
                    task_no: "无效ID".to_string(),
                    customer_name: "未知".to_string(),
                    success: false,
                    error_category: Some(AnomalyCategory::Material),
                    error_message: Some("任务ID格式错误".to_string()),
                });
                continue;
            }
        };
        let task_id = task_uuid.to_string();

        let row = match sqlx::query("SELECT * FROM renewal_tasks WHERE id = ?")
            .bind(&task_id)
            .fetch_one(&**pool)
            .await
        {
            Ok(r) => r,
            Err(_) => {
                results.push(BatchResultItem {
                    task_id: task_uuid,
                    task_no: "未知".to_string(),
                    customer_name: "未知".to_string(),
                    success: false,
                    error_category: Some(AnomalyCategory::Material),
                    error_message: Some("任务不存在".to_string()),
                });
                continue;
            }
        };
        let task = match row_to_task(&row) {
            Ok(t) => t,
            Err(_) => {
                results.push(BatchResultItem {
                    task_id: task_uuid,
                    task_no: "未知".to_string(),
                    customer_name: "未知".to_string(),
                    success: false,
                    error_category: Some(AnomalyCategory::Status),
                    error_message: Some("任务数据解析失败".to_string()),
                });
                continue;
            }
        };

        let result = process_single_task(
            &**pool,
            &**auth,
            &task,
            &task_id,
            &batch_id,
            &body.action,
            &body.opinion,
            *body.version_map.get(task_id_str).unwrap_or(&1),
            &user,
            &role,
        ).await;

        let (success, err_cat, err_msg) = match result {
            Ok(()) => (true, None, None),
            Err((c, m)) => (false, Some(c), Some(m)),
        };
        results.push(BatchResultItem {
            task_id: task_uuid,
            task_no: task.task_no.clone(),
            customer_name: task.customer_name.clone(),
            success,
            error_category: err_cat,
            error_message: err_msg,
        });
    }

    Ok(Json(ApiResponse {
        success: true,
        data: Some(results),
        error: None,
    }))
}

async fn process_single_task(
    pool: &SqlitePool,
    auth_service: &Arc<Mutex<AuthService>>,
    task: &RenewalTask,
    task_id: &str,
    batch_id: &Uuid,
    action: &str,
    opinion: &str,
    request_version: i64,
    user: &str,
    role: &Role,
) -> Result<(), (AnomalyCategory, String)> {
    let mut tx = pool.begin().await.map_err(|_| (AnomalyCategory::Status, "数据库事务启动失败".to_string()))?;

    if !can_handle_task(task, role, user) {
        let msg = format!(
            "当前处理人是 {:?}，您（{}）无权操作此任务",
            task.current_handler, user
        );
        record_anomaly(pool, task_id, batch_id, &AnomalyCategory::Permission, &msg, user).await;
        tx.rollback().await.ok();
        return Err((AnomalyCategory::Permission, msg));
    }

    if let Some((cat, msg)) = check_version(request_version, task.version) {
        record_anomaly(pool, task_id, batch_id, &cat, &msg, user).await;
        tx.rollback().await.ok();
        return Err((cat, msg));
    }

    if let Some((cat, msg)) = check_timeliness(task) {
        record_anomaly(pool, task_id, batch_id, &cat, &msg, user).await;
        tx.rollback().await.ok();
        return Err((cat, msg));
    }

    let material = check_material_completeness(pool, task).await;

    let transition = match find_transition(&task.status, action, role) {
        Some(t) => t,
        None => {
            let msg = format!(
                "角色「{}」无权对状态为「{}」的任务执行「{}」操作",
                role.display_name(), task.status.display_name(), action
            );
            record_anomaly(pool, task_id, batch_id, &AnomalyCategory::Permission, &msg, user).await;
            tx.rollback().await.ok();
            return Err((AnomalyCategory::Permission, msg));
        }
    };

    if transition.requires_complete_material && !material.complete {
        for (cat, msg) in &material.anomalies {
            record_anomaly(pool, task_id, batch_id, cat, msg, user).await;
        }
        tx.rollback().await.ok();
        return Err((
            AnomalyCategory::Material,
            format!("缺少必填材料：{}", material.missing_fields.join("、"))
        ));
    }

    let next_handler_role = match transition.to {
        TaskStatus::PendingVerification => Some(Role::RenewalAuditor),
        TaskStatus::VerificationFailed => Some(Role::RenewalRegistrar),
        TaskStatus::Verified => Some(Role::RenewalAuditor),
        TaskStatus::PendingReview => Some(Role::CsReviewLead),
        TaskStatus::ReviewFailed => Some(Role::RenewalAuditor),
        TaskStatus::Archived => None,
        _ => None,
    };

    let next_handler = if let Some(ref r) = next_handler_role {
        let auth_guard = auth_service.lock().await;
        auth_guard.users.values()
            .find(|u| &u.role == r)
            .map(|u| u.username.clone())
    } else { None };

    let new_version = task.version + 1;
    let now = Utc::now();

    let result = sqlx::query(
        "UPDATE renewal_tasks
         SET status = ?, current_handler = ?, current_handler_role = ?,
             version = ?, updated_at = ?
         WHERE id = ? AND version = ?"
    )
    .bind(transition.to.as_str())
    .bind(next_handler.as_deref())
    .bind(next_handler_role.as_ref().map(|r| r.as_str()))
    .bind(new_version)
    .bind(now.to_rfc3339())
    .bind(task_id)
    .bind(task.version)
    .execute(&mut *tx)
    .await;

    if result.is_err() {
        let msg = "版本冲突或更新失败，请刷新后重试".to_string();
        record_anomaly(pool, task_id, batch_id, &AnomalyCategory::Status, &msg, user).await;
        tx.rollback().await.ok();
        return Err((AnomalyCategory::Status, msg));
    }

    let pr_id = Uuid::new_v4();
    let pr_result = sqlx::query(
        "INSERT INTO processing_records
         (id, task_id, action, from_status, to_status, handler, handler_role,
          opinion, processed_at, version_before, version_after)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(pr_id.to_string())
    .bind(task_id)
    .bind(action)
    .bind(task.status.as_str())
    .bind(transition.to.as_str())
    .bind(user)
    .bind(role.as_str())
    .bind(opinion)
    .bind(now.to_rfc3339())
    .bind(task.version)
    .bind(new_version)
    .execute(&mut *tx)
    .await;

    if pr_result.is_err() {
        let msg = "处理记录写入失败".to_string();
        record_anomaly(pool, task_id, batch_id, &AnomalyCategory::Status, &msg, user).await;
        tx.rollback().await.ok();
        return Err((AnomalyCategory::Status, msg));
    }

    let audit_id = Uuid::new_v4();
    let rec_type = if transition.to.as_str().contains("failed") {
        "reject"
    } else if transition.to == TaskStatus::Archived {
        "archive"
    } else {
        "forward"
    };
    let au_result = sqlx::query(
        "INSERT INTO audit_notes
         (id, task_id, content, author, author_role, created_at, record_type)
         VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(audit_id.to_string())
    .bind(task_id)
    .bind(format!("[批量处理] {}: {} → {} | 批次: {} | 意见: {}",
        action, task.status.display_name(), transition.to.display_name(),
        batch_id, opinion))
    .bind(user)
    .bind(role.as_str())
    .bind(now.to_rfc3339())
    .bind(rec_type)
    .execute(&mut *tx)
    .await;

    if au_result.is_err() {
        let msg = "审计记录写入失败".to_string();
        record_anomaly(pool, task_id, batch_id, &AnomalyCategory::Status, &msg, user).await;
        tx.rollback().await.ok();
        return Err((AnomalyCategory::Status, msg));
    }

    tx.commit().await.map_err(|_| (AnomalyCategory::Status, "事务提交失败".to_string()))?;

    Ok(())
}

async fn record_anomaly(
    pool: &SqlitePool,
    task_id: &str,
    batch_id: &Uuid,
    category: &AnomalyCategory,
    description: &str,
    user: &str,
) {
    let an_id = Uuid::new_v4();
    sqlx::query(
        "INSERT INTO anomaly_records
         (id, task_id, category, description, detected_at, detected_by, resolved, batch_process_id)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)"
    )
    .bind(an_id.to_string())
    .bind(task_id)
    .bind(category.as_str())
    .bind(description)
    .bind(Utc::now().to_rfc3339())
    .bind(user)
    .bind(batch_id.to_string())
    .execute(pool)
    .await.ok();
}
