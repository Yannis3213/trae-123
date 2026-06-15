use rocket::serde::json::Json;
use rocket::State;
use rocket::http::Status;
use serde::{Deserialize, Serialize};
use sqlx::{SqlitePool, Row};
use std::sync::Arc;
use tokio::sync::Mutex;
use uuid::Uuid;
use chrono::{DateTime, Utc};

use crate::models::*;
use crate::services::auth::AuthService;
use crate::services::state_machine::find_transition;
use crate::services::seed::classify_expiry;
use crate::services::validator::*;
use crate::middleware::CurrentUser;
use super::auth_routes::ApiResponse;

pub fn row_to_task(row: &sqlx::sqlite::SqliteRow) -> Result<RenewalTask, sqlx::Error> {
    let status_str: String = row.try_get("status")?;
    Ok(RenewalTask {
        id: Uuid::parse_str(&row.try_get::<String, _>("id")?).unwrap(),
        task_no: row.try_get("task_no")?,
        customer_name: row.try_get("customer_name")?,
        contract_no: row.try_get("contract_no")?,
        renewal_amount: row.try_get("renewal_amount")?,
        expiry_date: DateTime::parse_from_rfc3339(&row.try_get::<String, _>("expiry_date")?)
            .unwrap().with_timezone(&Utc),
        status: TaskStatus::from_str(&status_str).unwrap_or(TaskStatus::Draft),
        current_handler: row.try_get("current_handler").ok(),
        current_handler_role: row.try_get("current_handler_role").ok(),
        assignee_csm: row.try_get("assignee_csm").ok(),
        assignee_consultant: row.try_get("assignee_consultant").ok(),
        owner_dept: row.try_get("owner_dept")?,
        version: row.try_get("version")?,
        created_at: DateTime::parse_from_rfc3339(&row.try_get::<String, _>("created_at")?)
            .unwrap().with_timezone(&Utc),
        updated_at: DateTime::parse_from_rfc3339(&row.try_get::<String, _>("updated_at")?)
            .unwrap().with_timezone(&Utc),
        deadline: DateTime::parse_from_rfc3339(&row.try_get::<String, _>("deadline")?)
            .unwrap().with_timezone(&Utc),
    })
}

pub fn build_role_filter(role: &Role, username: &str) -> (String, Vec<String>) {
    let mut sql = String::new();
    let mut params: Vec<String> = Vec::new();

    if !matches!(role, Role::CsHead) {
        match role {
            Role::CustomerSuccessManager => {
                sql.push_str(" AND (assignee_csm = ? OR owner_dept = '客户成功一部')");
                params.push(username.to_string());
            }
            Role::DeliveryConsultant => {
                sql.push_str(" AND assignee_consultant = ?");
                params.push(username.to_string());
            }
            Role::RenewalRegistrar | Role::RenewalAuditor | Role::CsReviewLead => {
                sql.push_str(" AND current_handler_role = ?");
                params.push(role.as_str().to_string());
            }
            _ => {}
        }
    }

    (sql, params)
}

pub fn can_view_task(task: &RenewalTask, role: &Role, username: &str) -> bool {
    if matches!(role, Role::CsHead) {
        return true;
    }
    match role {
        Role::CustomerSuccessManager => {
            task.assignee_csm.as_deref() == Some(username)
                || task.owner_dept == "客户成功一部"
        }
        Role::DeliveryConsultant => {
            task.assignee_consultant.as_deref() == Some(username)
        }
        Role::RenewalRegistrar | Role::RenewalAuditor | Role::CsReviewLead => {
            task.current_handler_role.as_deref() == Some(role.as_str())
        }
        _ => false,
    }
}

pub fn can_handle_task(task: &RenewalTask, role: &Role, username: &str) -> bool {
    if matches!(role, Role::CsHead) {
        return true;
    }
    match role {
        Role::RenewalRegistrar | Role::RenewalAuditor | Role::CsReviewLead => {
            task.current_handler.as_deref() == Some(username)
        }
        _ => can_view_task(task, role, username),
    }
}

#[derive(Deserialize)]
pub struct ListQuery {
    pub status: Option<String>,
    pub expiry_group: Option<String>,
    pub keyword: Option<String>,
}

#[get("/api/tasks?<status>&<expiry_group>&<keyword>")]
pub async fn list_tasks(
    pool: &State<SqlitePool>,
    auth: &State<Arc<Mutex<AuthService>>>,
    current_user: CurrentUser,
    status: Option<String>,
    expiry_group: Option<String>,
    keyword: Option<String>,
) -> Result<Json<ApiResponse<Vec<TaskListItem>>>, Status> {
    let _auth_service = auth.lock().await;

    let role = current_user.role.clone().ok_or(Status::Unauthorized)?;
    let user = current_user.username.clone().unwrap_or_default();

    let (role_filter, role_params) = build_role_filter(&role, &user);
    let mut sql = format!("SELECT * FROM renewal_tasks WHERE 1=1{}", role_filter);
    let mut params = role_params;

    if let Some(s) = &status {
        sql.push_str(" AND status = ?");
        params.push(s.clone());
    }

    if let Some(kw) = &keyword {
        if !kw.is_empty() {
            sql.push_str(" AND (customer_name LIKE ? OR task_no LIKE ? OR contract_no LIKE ?)");
            let like = format!("%{}%", kw);
            params.push(like.clone());
            params.push(like.clone());
            params.push(like);
        }
    }

    sql.push_str(" ORDER BY created_at DESC");

    let mut query = sqlx::query(&sql);
    for p in &params {
        query = query.bind(p);
    }

    let rows: Vec<sqlx::sqlite::SqliteRow> = query
        .fetch_all(&**pool)
        .await
        .map_err(|_| Status::InternalServerError)?;

    let mut items = Vec::new();

    for row in rows {
        let task = row_to_task(&row).map_err(|_| Status::InternalServerError)?;
        let group = classify_expiry(task.expiry_date);

        if let Some(eg) = &expiry_group {
            let matches = match eg.as_str() {
                "normal" => matches!(group, ExpiryGroup::Normal),
                "imminent" => matches!(group, ExpiryGroup::Imminent),
                "overdue" => matches!(group, ExpiryGroup::Overdue),
                _ => true,
            };
            if !matches {
                continue;
            }
        }

        let task_id = task.id.to_string();

        let risk_cnt: Option<i64> = sqlx::query_scalar(
            "SELECT COUNT(*) FROM renewal_risks WHERE task_id = ?"
        )
        .bind(&task_id)
        .fetch_optional(&**pool)
        .await.unwrap_or(None);

        let fu_cnt: Option<i64> = sqlx::query_scalar(
            "SELECT COUNT(*) FROM follow_up_records WHERE task_id = ?"
        )
        .bind(&task_id)
        .fetch_optional(&**pool)
        .await.unwrap_or(None);

        let bc_cnt: Option<i64> = sqlx::query_scalar(
            "SELECT COUNT(*) FROM business_confirmations WHERE task_id = ? AND confirmed = 1"
        )
        .bind(&task_id)
        .fetch_optional(&**pool)
        .await.unwrap_or(None);

        let an_cnt: Option<i64> = sqlx::query_scalar(
            "SELECT COUNT(*) FROM anomaly_records WHERE task_id = ? AND resolved = 0"
        )
        .bind(&task_id)
        .fetch_optional(&**pool)
        .await.unwrap_or(None);

        items.push(TaskListItem {
            task,
            expiry_group: group,
            has_risk: risk_cnt.unwrap_or(0) > 0,
            has_follow_up: fu_cnt.unwrap_or(0) > 0,
            has_business_confirmation: bc_cnt.unwrap_or(0) > 0,
            anomaly_count: an_cnt.unwrap_or(0),
        });
    }

    Ok(Json(ApiResponse {
        success: true,
        data: Some(items),
        error: None,
    }))
}

#[derive(Serialize)]
struct QueueStats {
    total: i64,
    pending_verification: i64,
    verification_failed: i64,
    verified: i64,
    pending_review: i64,
    review_failed: i64,
    archived: i64,
    normal: i64,
    imminent: i64,
    overdue: i64,
}

#[get("/api/stats")]
pub async fn get_stats(
    pool: &State<SqlitePool>,
    current_user: CurrentUser,
) -> Result<Json<ApiResponse<QueueStats>>, Status> {
    let role = current_user.role.clone().ok_or(Status::Unauthorized)?;
    let user = current_user.username.clone().unwrap_or_default();

    let (role_filter, role_params) = build_role_filter(&role, &user);
    let sql = format!("SELECT status, expiry_date FROM renewal_tasks WHERE 1=1{}", role_filter);

    let mut query = sqlx::query(&sql);
    for p in &role_params {
        query = query.bind(p);
    }

    let rows: Vec<sqlx::sqlite::SqliteRow> = query
        .fetch_all(&**pool)
        .await
        .map_err(|_| Status::InternalServerError)?;

    let mut stats = QueueStats {
        total: 0, pending_verification: 0, verification_failed: 0,
        verified: 0, pending_review: 0, review_failed: 0, archived: 0,
        normal: 0, imminent: 0, overdue: 0,
    };

    for row in rows {
        stats.total += 1;
        let status_str: String = row.try_get("status").unwrap_or_default();
        let expiry_str: String = row.try_get("expiry_date").unwrap_or_default();
        let expiry = DateTime::parse_from_rfc3339(&expiry_str)
            .unwrap_or(Utc::now().into()).with_timezone(&Utc);

        match TaskStatus::from_str(&status_str).unwrap_or(TaskStatus::Draft) {
            TaskStatus::PendingVerification => stats.pending_verification += 1,
            TaskStatus::VerificationFailed => stats.verification_failed += 1,
            TaskStatus::Verified => stats.verified += 1,
            TaskStatus::PendingReview => stats.pending_review += 1,
            TaskStatus::ReviewFailed => stats.review_failed += 1,
            TaskStatus::Archived => stats.archived += 1,
            _ => {}
        }

        match classify_expiry(expiry) {
            ExpiryGroup::Normal => stats.normal += 1,
            ExpiryGroup::Imminent => stats.imminent += 1,
            ExpiryGroup::Overdue => stats.overdue += 1,
        }
    }

    Ok(Json(ApiResponse {
        success: true,
        data: Some(stats),
        error: None,
    }))
}

#[get("/api/tasks/<id>")]
pub async fn get_task_detail(
    pool: &State<SqlitePool>,
    current_user: CurrentUser,
    id: &str,
) -> Result<Json<ApiResponse<TaskDetail>>, Status> {
    let role = current_user.role.clone().ok_or(Status::Unauthorized)?;
    let user = current_user.username.clone().unwrap_or_default();

    let task_uuid = Uuid::parse_str(id).map_err(|_| Status::BadRequest)?;
    let task_id = task_uuid.to_string();

    let row = sqlx::query("SELECT * FROM renewal_tasks WHERE id = ?")
        .bind(&task_id)
        .fetch_one(&**pool)
        .await
        .map_err(|e| {
            eprintln!("task query err: {:?}", e);
            Status::NotFound
        })?;
    let task = row_to_task(&row).map_err(|_| Status::InternalServerError)?;

    if !can_view_task(&task, &role, &user) {
        return Ok(Json(ApiResponse {
            success: false,
            data: None,
            error: Some(format!(
                "{}: 当前角色无权查看此任务详情",
                AnomalyCategory::Permission.display_name()
            )),
        }));
    }

    let risk_rows: Vec<sqlx::sqlite::SqliteRow> = sqlx::query(
        "SELECT * FROM renewal_risks WHERE task_id = ? ORDER BY assessment_date DESC"
    )
    .bind(&task_id)
    .fetch_all(&**pool)
    .await.unwrap_or_default();

    let mut risks = Vec::new();
    for r in risk_rows {
        risks.push(RenewalRisk {
            id: Uuid::parse_str(&r.try_get::<String, _>("id").unwrap()).unwrap(),
            task_id: task_uuid,
            risk_level: r.try_get("risk_level").unwrap(),
            risk_description: r.try_get("risk_description").unwrap(),
            mitigation_plan: r.try_get("mitigation_plan").unwrap(),
            assessment_date: DateTime::parse_from_rfc3339(&r.try_get::<String, _>("assessment_date").unwrap()).unwrap().with_timezone(&Utc),
            assessor: r.try_get("assessor").unwrap(),
            evidence_attachment_id: r.try_get::<Option<String>, _>("evidence_attachment_id")
                .ok().flatten().and_then(|s| Uuid::parse_str(&s).ok()),
        });
    }

    let fu_rows: Vec<sqlx::sqlite::SqliteRow> = sqlx::query(
        "SELECT * FROM follow_up_records WHERE task_id = ? ORDER BY follow_up_date DESC"
    )
    .bind(&task_id)
    .fetch_all(&**pool)
    .await.unwrap_or_default();

    let mut follow_ups = Vec::new();
    for r in fu_rows {
        follow_ups.push(FollowUpRecord {
            id: Uuid::parse_str(&r.try_get::<String, _>("id").unwrap()).unwrap(),
            task_id: task_uuid,
            follow_up_date: DateTime::parse_from_rfc3339(&r.try_get::<String, _>("follow_up_date").unwrap()).unwrap().with_timezone(&Utc),
            content: r.try_get("content").unwrap(),
            customer_feedback: r.try_get("customer_feedback").unwrap(),
            next_step: r.try_get("next_step").unwrap(),
            handler: r.try_get("handler").unwrap(),
            handler_role: r.try_get("handler_role").unwrap(),
            evidence_attachment_id: r.try_get::<Option<String>, _>("evidence_attachment_id")
                .ok().flatten().and_then(|s| Uuid::parse_str(&s).ok()),
        });
    }

    let bc_row = sqlx::query(
        "SELECT * FROM business_confirmations WHERE task_id = ?"
    )
    .bind(&task_id)
    .fetch_optional(&**pool)
    .await
    .ok()
    .flatten();

    let business_confirmation = bc_row.map(|r| {
        let confirmed_i: i64 = r.try_get("confirmed").unwrap_or(0);
        BusinessConfirmation {
            id: Uuid::parse_str(&r.try_get::<String, _>("id").unwrap()).unwrap(),
            task_id: task_uuid,
            confirmed: confirmed_i > 0,
            confirmation_date: r.try_get::<Option<String>, _>("confirmation_date")
                .ok().flatten().and_then(|s| DateTime::parse_from_rfc3339(&s).ok().map(|d| d.with_timezone(&Utc))),
            confirmer: r.try_get("confirmer").ok(),
            renewal_terms: r.try_get("renewal_terms").unwrap_or_default(),
            discount_rate: r.try_get("discount_rate").unwrap_or(0.0),
            signed_attachment_id: r.try_get::<Option<String>, _>("signed_attachment_id")
                .ok().flatten().and_then(|s| Uuid::parse_str(&s).ok()),
            remarks: r.try_get("remarks").unwrap_or_default(),
        }
    });

    let attach_rows: Vec<sqlx::sqlite::SqliteRow> = sqlx::query(
        "SELECT * FROM attachments WHERE task_id = ? ORDER BY uploaded_at DESC"
    )
    .bind(&task_id)
    .fetch_all(&**pool)
    .await.unwrap_or_default();

    let mut attachments = Vec::new();
    for r in attach_rows {
        attachments.push(Attachment {
            id: Uuid::parse_str(&r.try_get::<String, _>("id").unwrap()).unwrap(),
            task_id: task_uuid,
            file_name: r.try_get("file_name").unwrap(),
            file_type: r.try_get("file_type").unwrap(),
            file_size: r.try_get("file_size").unwrap(),
            uploaded_by: r.try_get("uploaded_by").unwrap(),
            uploaded_at: DateTime::parse_from_rfc3339(&r.try_get::<String, _>("uploaded_at").unwrap()).unwrap().with_timezone(&Utc),
            category: r.try_get("category").unwrap(),
        });
    }

    let pr_rows: Vec<sqlx::sqlite::SqliteRow> = sqlx::query(
        "SELECT * FROM processing_records WHERE task_id = ? ORDER BY processed_at DESC"
    )
    .bind(&task_id)
    .fetch_all(&**pool)
    .await.unwrap_or_default();

    let mut processing_records = Vec::new();
    let mut last_opinion: Option<String> = None;
    let mut last_handler: Option<String> = None;

    for (idx, r) in pr_rows.iter().enumerate() {
        let opinion: String = r.try_get("opinion").unwrap_or_default();
        let handler: String = r.try_get("handler").unwrap_or_default();
        if idx == 0 {
            last_opinion = Some(opinion.clone());
            last_handler = Some(handler.clone());
        }
        processing_records.push(ProcessingRecord {
            id: Uuid::parse_str(&r.try_get::<String, _>("id").unwrap()).unwrap(),
            task_id: task_uuid,
            action: r.try_get("action").unwrap(),
            from_status: r.try_get("from_status").unwrap(),
            to_status: r.try_get("to_status").unwrap(),
            handler,
            handler_role: r.try_get("handler_role").unwrap(),
            opinion,
            processed_at: DateTime::parse_from_rfc3339(&r.try_get::<String, _>("processed_at").unwrap()).unwrap().with_timezone(&Utc),
            version_before: r.try_get("version_before").unwrap(),
            version_after: r.try_get("version_after").unwrap(),
        });
    }

    let an_rows: Vec<sqlx::sqlite::SqliteRow> = sqlx::query(
        "SELECT * FROM anomaly_records WHERE task_id = ? ORDER BY detected_at DESC"
    )
    .bind(&task_id)
    .fetch_all(&**pool)
    .await.unwrap_or_default();

    let mut anomalies = Vec::new();
    for r in an_rows {
        let resolved_i: i64 = r.try_get("resolved").unwrap_or(0);
        let cat_str: String = r.try_get("category").unwrap();
        anomalies.push(AnomalyRecord {
            id: Uuid::parse_str(&r.try_get::<String, _>("id").unwrap()).unwrap(),
            task_id: task_uuid,
            category: AnomalyCategory::from_str(&cat_str).unwrap_or(AnomalyCategory::Material),
            description: r.try_get("description").unwrap(),
            detected_at: DateTime::parse_from_rfc3339(&r.try_get::<String, _>("detected_at").unwrap()).unwrap().with_timezone(&Utc),
            detected_by: r.try_get("detected_by").unwrap(),
            resolved: resolved_i > 0,
            resolved_at: r.try_get::<Option<String>, _>("resolved_at")
                .ok().flatten().and_then(|s| DateTime::parse_from_rfc3339(&s).ok().map(|d| d.with_timezone(&Utc))),
            resolver: r.try_get("resolver").ok(),
            resolution_note: r.try_get("resolution_note").ok(),
            batch_process_id: r.try_get::<Option<String>, _>("batch_process_id")
                .ok().flatten().and_then(|s| Uuid::parse_str(&s).ok()),
        });
    }

    let audit_rows: Vec<sqlx::sqlite::SqliteRow> = sqlx::query(
        "SELECT * FROM audit_notes WHERE task_id = ? ORDER BY created_at DESC"
    )
    .bind(&task_id)
    .fetch_all(&**pool)
    .await.unwrap_or_default();

    let mut audit_notes = Vec::new();
    for r in audit_rows {
        audit_notes.push(AuditNote {
            id: Uuid::parse_str(&r.try_get::<String, _>("id").unwrap()).unwrap(),
            task_id: task_uuid,
            content: r.try_get("content").unwrap(),
            author: r.try_get("author").unwrap(),
            author_role: r.try_get("author_role").unwrap(),
            created_at: DateTime::parse_from_rfc3339(&r.try_get::<String, _>("created_at").unwrap()).unwrap().with_timezone(&Utc),
            record_type: r.try_get("record_type").unwrap(),
        });
    }

    Ok(Json(ApiResponse {
        success: true,
        data: Some(TaskDetail {
            task,
            risks,
            follow_ups,
            business_confirmation,
            attachments,
            processing_records,
            audit_notes,
            anomalies,
            last_opinion,
            last_handler,
        }),
        error: None,
    }))
}

#[derive(Deserialize)]
pub struct TransitionRequest {
    pub action: String,
    pub opinion: String,
    pub version: i64,
}

#[post("/api/tasks/<id>/transition", data = "<body>")]
pub async fn transition_task(
    pool: &State<SqlitePool>,
    auth: &State<Arc<Mutex<AuthService>>>,
    current_user: CurrentUser,
    id: &str,
    body: Json<TransitionRequest>,
) -> Result<Json<ApiResponse<TaskDetail>>, Status> {
    let user = current_user.username.clone().ok_or(Status::Unauthorized)?;
    let role = current_user.role.clone().ok_or(Status::Unauthorized)?;

    let task_uuid = Uuid::parse_str(id).map_err(|_| Status::BadRequest)?;
    let task_id = task_uuid.to_string();

    let mut tx = pool.begin().await.map_err(|_| Status::InternalServerError)?;

    let row = sqlx::query("SELECT * FROM renewal_tasks WHERE id = ?")
        .bind(&task_id)
        .fetch_one(&mut *tx)
        .await
        .map_err(|_| Status::NotFound)?;
    let task = row_to_task(&row).map_err(|_| Status::InternalServerError)?;

    if !can_handle_task(&task, &role, &user) {
        let an_id = Uuid::new_v4();
        let msg = format!(
            "当前处理人是 {:?}，您（{}）无权操作此任务",
            task.current_handler, user
        );
        sqlx::query(
            "INSERT INTO anomaly_records (id, task_id, category, description, detected_at, detected_by, resolved)
             VALUES (?, ?, ?, ?, ?, ?, 0)"
        )
        .bind(an_id.to_string())
        .bind(&task_id)
        .bind(AnomalyCategory::Permission.as_str())
        .bind(&msg)
        .bind(Utc::now().to_rfc3339())
        .bind(&user)
        .execute(&**pool)
        .await.ok();

        tx.rollback().await.ok();
        return Ok(Json(ApiResponse {
            success: false,
            data: None,
            error: Some(format!("{}: {}", AnomalyCategory::Permission.display_name(), msg)),
        }));
    }

    if let Some((cat, msg)) = check_version(body.version, task.version) {
        let an_id = Uuid::new_v4();
        sqlx::query(
            "INSERT INTO anomaly_records (id, task_id, category, description, detected_at, detected_by, resolved)
             VALUES (?, ?, ?, ?, ?, ?, 0)"
        )
        .bind(an_id.to_string())
        .bind(&task_id)
        .bind(cat.as_str())
        .bind(&msg)
        .bind(Utc::now().to_rfc3339())
        .bind(&user)
        .execute(&**pool)
        .await.ok();

        tx.rollback().await.ok();
        return Ok(Json(ApiResponse {
            success: false,
            data: None,
            error: Some(format!("{}: {}", cat.display_name(), msg)),
        }));
    }

    if let Some((cat, msg)) = check_timeliness(&task) {
        let an_id = Uuid::new_v4();
        sqlx::query(
            "INSERT INTO anomaly_records (id, task_id, category, description, detected_at, detected_by, resolved)
             VALUES (?, ?, ?, ?, ?, ?, 0)"
        )
        .bind(an_id.to_string())
        .bind(&task_id)
        .bind(cat.as_str())
        .bind(&msg)
        .bind(Utc::now().to_rfc3339())
        .bind(&user)
        .execute(&**pool)
        .await.ok();
    }

    let material = check_material_completeness(&**pool, &task).await;

    let transition = find_transition(&task.status, &body.action, &role);
    if transition.is_none() {
        let msg = format!(
            "当前角色「{}」无权对状态为「{}」的任务执行「{}」操作",
            role.display_name(),
            task.status.display_name(),
            body.action
        );
        let an_id = Uuid::new_v4();
        sqlx::query(
            "INSERT INTO anomaly_records (id, task_id, category, description, detected_at, detected_by, resolved)
             VALUES (?, ?, ?, ?, ?, ?, 0)"
        )
        .bind(an_id.to_string())
        .bind(&task_id)
        .bind(AnomalyCategory::Permission.as_str())
        .bind(&msg)
        .bind(Utc::now().to_rfc3339())
        .bind(&user)
        .execute(&**pool)
        .await.ok();

        tx.rollback().await.ok();
        return Ok(Json(ApiResponse {
            success: false,
            data: None,
            error: Some(format!("{}: {}", AnomalyCategory::Permission.display_name(), msg)),
        }));
    }
    let transition = transition.unwrap();

    if transition.requires_complete_material && !material.complete {
        for (cat, msg) in &material.anomalies {
            let an_id = Uuid::new_v4();
            sqlx::query(
                "INSERT INTO anomaly_records (id, task_id, category, description, detected_at, detected_by, resolved)
                 VALUES (?, ?, ?, ?, ?, ?, 0)"
            )
            .bind(an_id.to_string())
            .bind(&task_id)
            .bind(cat.as_str())
            .bind(msg)
            .bind(Utc::now().to_rfc3339())
            .bind(&user)
            .execute(&**pool)
            .await.ok();
        }

        tx.rollback().await.ok();
        return Ok(Json(ApiResponse {
            success: false,
            data: None,
            error: Some(format!(
                "{}: 缺少必填材料 - {}",
                AnomalyCategory::Material.display_name(),
                material.missing_fields.join("、")
            )),
        }));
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
        let auth_guard = auth.lock().await;
        Some(auth_guard.users.values()
            .find(|u| &u.role == r)
            .map(|u| u.username.clone())
            .unwrap_or_default())
    } else { None };

    let new_version = task.version + 1;
    let now = Utc::now();

    sqlx::query(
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
    .bind(&task_id)
    .bind(task.version)
    .execute(&mut *tx)
    .await
    .map_err(|_| Status::Conflict)?;

    let pr_id = Uuid::new_v4();
    sqlx::query(
        "INSERT INTO processing_records
         (id, task_id, action, from_status, to_status, handler, handler_role,
          opinion, processed_at, version_before, version_after)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(pr_id.to_string())
    .bind(&task_id)
    .bind(&body.action)
    .bind(task.status.as_str())
    .bind(transition.to.as_str())
    .bind(&user)
    .bind(role.as_str())
    .bind(&body.opinion)
    .bind(now.to_rfc3339())
    .bind(task.version)
    .bind(new_version)
    .execute(&mut *tx)
    .await
    .map_err(|_| Status::InternalServerError)?;

    let audit_id = Uuid::new_v4();
    let rec_type = if transition.to.as_str().contains("failed") || transition.to.as_str().contains("fail") {
        "reject"
    } else if transition.to == TaskStatus::Archived {
        "archive"
    } else {
        "forward"
    };
    sqlx::query(
        "INSERT INTO audit_notes
         (id, task_id, content, author, author_role, created_at, record_type)
         VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(audit_id.to_string())
    .bind(&task_id)
    .bind(format!("[状态流转] {}: {} → {} | 意见: {}", body.action, task.status.display_name(), transition.to.display_name(), body.opinion))
    .bind(&user)
    .bind(role.as_str())
    .bind(now.to_rfc3339())
    .bind(rec_type)
    .execute(&mut *tx)
    .await
    .map_err(|_| Status::InternalServerError)?;

    tx.commit().await.map_err(|_| Status::InternalServerError)?;

    get_task_detail(pool, current_user, id).await
}

#[options("/api/<_path..>")]
pub async fn options_catch_all(_path: std::path::PathBuf) -> Status {
    Status::NoContent
}
