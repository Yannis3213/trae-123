use rocket::serde::json::Json;
use rocket::State;
use rocket::http::Status;
use serde::Deserialize;
use sqlx::{SqlitePool, Row};
use uuid::Uuid;
use chrono::Utc;

use crate::models::*;
use crate::middleware::CurrentUser;
use crate::services::validator::check_version;
use super::auth_routes::ApiResponse;
use super::task_routes::{row_to_task, can_view_task, can_handle_task};

async fn validate_task_access(
    pool: &SqlitePool,
    task_id: &str,
    role: &Role,
    user: &str,
    request_version: Option<i64>,
    require_handler: bool,
) -> Result<RenewalTask, (AnomalyCategory, String)> {
    let task_uuid = Uuid::parse_str(task_id)
        .map_err(|_| (AnomalyCategory::Material, "任务ID格式错误".to_string()))?;

    let row = sqlx::query("SELECT * FROM renewal_tasks WHERE id = ?")
        .bind(task_uuid.to_string())
        .fetch_one(pool)
        .await
        .map_err(|_| (AnomalyCategory::Material, "任务不存在".to_string()))?;

    let task = row_to_task(&row)
        .map_err(|_| (AnomalyCategory::Status, "任务数据解析失败".to_string()))?;

    if !can_view_task(&task, role, user) {
        return Err((AnomalyCategory::Permission, "当前角色无权查看此任务".to_string()));
    }

    if matches!(task.status, TaskStatus::Archived) {
        return Err((AnomalyCategory::Status, "任务已归档，不能再修改".to_string()));
    }

    if let Some(rv) = request_version {
        if let Some((cat, msg)) = check_version(rv, task.version) {
            return Err((cat, msg));
        }
    }

    if require_handler && !can_handle_task(&task, role, user) {
        return Err((
            AnomalyCategory::Permission,
            format!(
                "当前处理人是 {:?}，您（{}）无权补正此任务的材料",
                task.current_handler, user
            ),
        ));
    }

    Ok(task)
}

async fn record_material_anomaly(
    pool: &SqlitePool,
    task_id: &str,
    category: &AnomalyCategory,
    description: &str,
    user: &str,
) {
    let an_id = Uuid::new_v4();
    sqlx::query(
        "INSERT INTO anomaly_records (id, task_id, category, description, detected_at, detected_by, resolved)
         VALUES (?, ?, ?, ?, ?, ?, 0)"
    )
    .bind(an_id.to_string())
    .bind(task_id)
    .bind(category.as_str())
    .bind(description)
    .bind(Utc::now().to_rfc3339())
    .bind(user)
    .execute(pool)
    .await.ok();
}

async fn bump_task_version(pool: &SqlitePool, task_id: &str) -> Option<i64> {
    let row: Result<sqlx::sqlite::SqliteRow, _> = sqlx::query(
        "SELECT version FROM renewal_tasks WHERE id = ?"
    )
    .bind(task_id)
    .fetch_one(pool)
    .await;
    let cur: i64 = match row {
        Ok(r) => r.try_get("version").unwrap_or(0),
        Err(_) => return None,
    };
    let new_ver = cur + 1;
    let _ = sqlx::query(
        "UPDATE renewal_tasks SET version = ?, updated_at = ? WHERE id = ?"
    )
    .bind(new_ver)
    .bind(Utc::now().to_rfc3339())
    .bind(task_id)
    .execute(pool)
    .await;
    Some(new_ver)
}

#[derive(Deserialize)]
pub struct RiskInput {
    pub risk_level: String,
    pub risk_description: String,
    pub mitigation_plan: String,
    pub version: i64,
}

#[post("/api/tasks/<id>/risk", data = "<body>")]
pub async fn add_risk(
    pool: &State<SqlitePool>,
    current_user: CurrentUser,
    id: &str,
    body: Json<RiskInput>,
) -> Result<Json<ApiResponse<String>>, Status> {
    let user = current_user.username.ok_or(Status::Unauthorized)?;
    let role = current_user.role.clone().ok_or(Status::Unauthorized)?;

    if !matches!(role, Role::RenewalRegistrar | Role::CustomerSuccessManager | Role::CsHead) {
        return Ok(Json(ApiResponse {
            success: false,
            data: None,
            error: Some(format!("{}: 当前角色无权补正续费风险", AnomalyCategory::Permission.display_name())),
        }));
    }

    let task = match validate_task_access(&**pool, id, &role, &user, Some(body.version), true).await {
        Ok(t) => t,
        Err((cat, msg)) => {
            record_material_anomaly(&**pool, id, &cat, &msg, &user).await;
            return Ok(Json(ApiResponse {
                success: false,
                data: None,
                error: Some(format!("{}: {}", cat.display_name(), msg)),
            }));
        }
    };

    let task_id = task.id.to_string();
    let now = Utc::now();

    sqlx::query(
        "INSERT INTO renewal_risks (id, task_id, risk_level, risk_description, mitigation_plan, assessment_date, assessor, evidence_attachment_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL)"
    )
    .bind(Uuid::new_v4().to_string())
    .bind(&task_id)
    .bind(&body.risk_level)
    .bind(&body.risk_description)
    .bind(&body.mitigation_plan)
    .bind(now.to_rfc3339())
    .bind(&user)
    .execute(&**pool)
    .await
    .map_err(|_| Status::InternalServerError)?;

    let _ = bump_task_version(&**pool, &task_id).await;

    let audit_id = Uuid::new_v4();
    sqlx::query(
        "INSERT INTO audit_notes (id, task_id, content, author, author_role, created_at, record_type)
         VALUES (?, ?, ?, ?, ?, ?, 'material')"
    )
    .bind(audit_id.to_string())
    .bind(&task_id)
    .bind(format!("[补正] 新增续费风险评估：{}级 - {}", body.risk_level, body.risk_description))
    .bind(&user)
    .bind(role.as_str())
    .bind(now.to_rfc3339())
    .execute(&**pool)
    .await.ok();

    Ok(Json(ApiResponse {
        success: true,
        data: Some("续费风险评估已添加".to_string()),
        error: None,
    }))
}

#[derive(Deserialize)]
pub struct FollowUpInput {
    pub content: String,
    pub customer_feedback: String,
    pub next_step: String,
    pub version: i64,
}

#[post("/api/tasks/<id>/followup", data = "<body>")]
pub async fn add_followup(
    pool: &State<SqlitePool>,
    current_user: CurrentUser,
    id: &str,
    body: Json<FollowUpInput>,
) -> Result<Json<ApiResponse<String>>, Status> {
    let user = current_user.username.ok_or(Status::Unauthorized)?;
    let role = current_user.role.clone().ok_or(Status::Unauthorized)?;

    if !matches!(role, Role::RenewalRegistrar | Role::CustomerSuccessManager | Role::DeliveryConsultant | Role::CsHead) {
        return Ok(Json(ApiResponse {
            success: false,
            data: None,
            error: Some(format!("{}: 当前角色无权补正跟进记录", AnomalyCategory::Permission.display_name())),
        }));
    }

    let task = match validate_task_access(&**pool, id, &role, &user, Some(body.version), true).await {
        Ok(t) => t,
        Err((cat, msg)) => {
            record_material_anomaly(&**pool, id, &cat, &msg, &user).await;
            return Ok(Json(ApiResponse {
                success: false,
                data: None,
                error: Some(format!("{}: {}", cat.display_name(), msg)),
            }));
        }
    };

    let task_id = task.id.to_string();
    let now = Utc::now();

    sqlx::query(
        "INSERT INTO follow_up_records (id, task_id, follow_up_date, content, customer_feedback, next_step, handler, handler_role, evidence_attachment_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)"
    )
    .bind(Uuid::new_v4().to_string())
    .bind(&task_id)
    .bind(now.to_rfc3339())
    .bind(&body.content)
    .bind(&body.customer_feedback)
    .bind(&body.next_step)
    .bind(&user)
    .bind(role.as_str())
    .execute(&**pool)
    .await
    .map_err(|_| Status::InternalServerError)?;

    let _ = bump_task_version(&**pool, &task_id).await;

    let audit_id = Uuid::new_v4();
    sqlx::query(
        "INSERT INTO audit_notes (id, task_id, content, author, author_role, created_at, record_type)
         VALUES (?, ?, ?, ?, ?, ?, 'material')"
    )
    .bind(audit_id.to_string())
    .bind(&task_id)
    .bind(format!("[补正] 新增跟进记录：{}", body.content))
    .bind(&user)
    .bind(role.as_str())
    .bind(now.to_rfc3339())
    .execute(&**pool).await.ok();

    Ok(Json(ApiResponse {
        success: true,
        data: Some("跟进记录已添加".to_string()),
        error: None,
    }))
}

#[derive(Deserialize)]
pub struct ConfirmationInput {
    pub confirmed: bool,
    pub renewal_terms: String,
    pub discount_rate: f64,
    pub remarks: String,
    pub version: i64,
}

#[post("/api/tasks/<id>/confirmation", data = "<body>")]
pub async fn save_confirmation(
    pool: &State<SqlitePool>,
    current_user: CurrentUser,
    id: &str,
    body: Json<ConfirmationInput>,
) -> Result<Json<ApiResponse<String>>, Status> {
    let user = current_user.username.ok_or(Status::Unauthorized)?;
    let role = current_user.role.clone().ok_or(Status::Unauthorized)?;

    if !matches!(role, Role::RenewalRegistrar | Role::RenewalAuditor | Role::CsHead) {
        return Ok(Json(ApiResponse {
            success: false,
            data: None,
            error: Some(format!("{}: 当前角色无权维护商务确认", AnomalyCategory::Permission.display_name())),
        }));
    }

    let task = match validate_task_access(&**pool, id, &role, &user, Some(body.version), true).await {
        Ok(t) => t,
        Err((cat, msg)) => {
            record_material_anomaly(&**pool, id, &cat, &msg, &user).await;
            return Ok(Json(ApiResponse {
                success: false,
                data: None,
                error: Some(format!("{}: {}", cat.display_name(), msg)),
            }));
        }
    };

    let task_id = task.id.to_string();
    let now = Utc::now();

    let existing: Option<i64> = sqlx::query_scalar("SELECT COUNT(*) FROM business_confirmations WHERE task_id = ?")
        .bind(&task_id)
        .fetch_optional(&**pool)
        .await
        .unwrap_or(None);

    let confirmed_i = if body.confirmed { 1 } else { 0 };
    let confirm_date = if body.confirmed { Some(now.to_rfc3339()) } else { None };
    let confirmer = if body.confirmed { Some(user.clone()) } else { None };

    if existing.unwrap_or(0) > 0 {
        sqlx::query(
            "UPDATE business_confirmations SET confirmed = ?, confirmation_date = ?, confirmer = ?,
             renewal_terms = ?, discount_rate = ?, remarks = ? WHERE task_id = ?"
        )
        .bind(confirmed_i)
        .bind(confirm_date)
        .bind(confirmer)
        .bind(&body.renewal_terms)
        .bind(body.discount_rate)
        .bind(&body.remarks)
        .bind(&task_id)
        .execute(&**pool)
        .await
        .map_err(|_| Status::InternalServerError)?;
    } else {
        sqlx::query(
            "INSERT INTO business_confirmations (id, task_id, confirmed, confirmation_date, confirmer, renewal_terms, discount_rate, remarks)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(Uuid::new_v4().to_string())
        .bind(&task_id)
        .bind(confirmed_i)
        .bind(confirm_date)
        .bind(confirmer)
        .bind(&body.renewal_terms)
        .bind(body.discount_rate)
        .bind(&body.remarks)
        .execute(&**pool)
        .await
        .map_err(|_| Status::InternalServerError)?;
    }

    let _ = bump_task_version(&**pool, &task_id).await;

    let audit_id = Uuid::new_v4();
    sqlx::query(
        "INSERT INTO audit_notes (id, task_id, content, author, author_role, created_at, record_type)
         VALUES (?, ?, ?, ?, ?, ?, 'material')"
    )
    .bind(audit_id.to_string())
    .bind(&task_id)
    .bind(format!("[补正] 商务确认{}：条款 - {}", if body.confirmed { "已确认" } else { "保存草稿" }, body.renewal_terms))
    .bind(&user)
    .bind(role.as_str())
    .bind(now.to_rfc3339())
    .execute(&**pool).await.ok();

    Ok(Json(ApiResponse {
        success: true,
        data: Some("商务确认信息已保存".to_string()),
        error: None,
    }))
}

#[derive(Deserialize)]
pub struct AuditNoteInput {
    pub content: String,
    pub version: Option<i64>,
}

#[post("/api/tasks/<id>/audit-note", data = "<body>")]
pub async fn add_audit_note(
    pool: &State<SqlitePool>,
    current_user: CurrentUser,
    id: &str,
    body: Json<AuditNoteInput>,
) -> Result<Json<ApiResponse<String>>, Status> {
    let user = current_user.username.ok_or(Status::Unauthorized)?;
    let role = current_user.role.clone().ok_or(Status::Unauthorized)?;

    let task = match validate_task_access(&**pool, id, &role, &user, body.version, false).await {
        Ok(t) => t,
        Err((cat, msg)) => {
            record_material_anomaly(&**pool, id, &cat, &msg, &user).await;
            return Ok(Json(ApiResponse {
                success: false,
                data: None,
                error: Some(format!("{}: {}", cat.display_name(), msg)),
            }));
        }
    };

    let task_id = task.id.to_string();
    let now = Utc::now();

    let audit_id = Uuid::new_v4();
    sqlx::query(
        "INSERT INTO audit_notes (id, task_id, content, author, author_role, created_at, record_type)
         VALUES (?, ?, ?, ?, ?, ?, 'comment')"
    )
    .bind(audit_id.to_string())
    .bind(&task_id)
    .bind(&body.content)
    .bind(&user)
    .bind(role.as_str())
    .bind(now.to_rfc3339())
    .execute(&**pool)
    .await
    .map_err(|_| Status::InternalServerError)?;

    Ok(Json(ApiResponse {
        success: true,
        data: Some("审计备注已添加".to_string()),
        error: None,
    }))
}
