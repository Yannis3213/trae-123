use axum::{
    extract::{Path, Query, State},
    routing::{get, patch, post, put},
    Json, Router,
};
use serde::Deserialize;
use sqlx::SqlitePool;

use crate::{
    errors::{AppError, AppResult},
    middleware::{require_roles, AuthUser},
    models::{
        AssetItem, Attachment, AttachmentInput, AuditNote, BatchDetail,
        BatchImportRequest, BatchItem, BatchItemEnriched, BatchRecord, CreateAuditNoteRequest,
        CreateFormRequest, DiffField, ExceptionReason, FormStats, HandoffItem, ListResponse,
        ProcessRecord, ResignForm, ResignFormDetail, RetryBatchItemRequest,
        RetryBatchItemResponse, StatusUpdateRequest, SupplementRequest, User,
    },
};

#[derive(Debug, Deserialize)]
pub struct ListQuery {
    pub status: Option<String>,
    pub business_line: Option<String>,
    pub keyword: Option<String>,
    pub page: Option<i64>,
    pub page_size: Option<i64>,
}

pub fn router() -> Router<SqlitePool> {
    Router::new()
        .route("/api/forms", get(list_forms))
        .route("/api/forms/stats", get(get_stats))
        .route("/api/forms", post(create_form))
        .route("/api/forms/batch", post(batch_import))
        .route("/api/forms/batch/:batch_id", get(get_batch_detail))
        .route(
            "/api/forms/batch/:batch_id/audit-notes",
            get(get_batch_audit_notes),
        )
        .route("/api/forms/:id", get(get_form_detail))
        .route("/api/forms/:id/status", patch(update_status))
        .route("/api/forms/:id/supplement", put(submit_supplement))
        .route("/api/forms/:id/attachments", get(list_attachments))
        .route("/api/forms/:id/attachments", post(add_attachment))
        .route(
            "/api/forms/:id/process-records",
            get(list_process_records),
        )
        .route("/api/forms/:id/audit-notes", get(list_audit_notes))
        .route("/api/forms/:id/audit-notes", post(add_audit_note))
        .route("/api/forms/:id/exceptions", get(list_exceptions))
        .route(
            "/api/forms/:id/exceptions/:ex_id/resolve",
            patch(resolve_exception),
        )
        .route(
            "/api/forms/batch/:batch_id/items/:item_id/retry",
            post(retry_batch_item),
        )
}

fn build_role_filter(user: &AuthUser) -> (String, Vec<String>) {
    match user.role.as_str() {
        "hr_specialist" => (
            "AND (current_handler_id = ? OR created_by = ?)".to_string(),
            vec![user.id.to_string(), user.id.to_string()],
        ),
        "salary_supervisor" => (
            "AND current_handler_id = ? AND status IN ('pending_review')".to_string(),
            vec![user.id.to_string()],
        ),
        "hrbp_lead" => (
            "AND current_handler_id = ? AND status IN ('pending_review', 'review_passed', 'synced')"
                .to_string(),
            vec![user.id.to_string()],
        ),
        _ => ("".to_string(), vec![]),
    }
}

async fn get_form_by_id(pool: &SqlitePool, id: i64) -> AppResult<ResignForm> {
    sqlx::query_as::<_, ResignForm>("SELECT * FROM resign_forms WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("离职办理单 {} 不存在", id)))
}

async fn get_form_by_param(pool: &SqlitePool, param: &str) -> AppResult<ResignForm> {
    if let Ok(id) = param.parse::<i64>() {
        get_form_by_id(pool, id).await
    } else {
        sqlx::query_as::<_, ResignForm>("SELECT * FROM resign_forms WHERE form_no = ?")
            .bind(param)
            .fetch_optional(pool)
            .await?
            .ok_or_else(|| AppError::NotFound(format!("离职办理单 {} 不存在", param)))
    }
}

fn check_form_access(user: &AuthUser, form: &ResignForm) -> AppResult<()> {
    match user.role.as_str() {
        "hr_specialist" => {
            if form.current_handler_id == Some(user.id) || form.created_by == Some(user.id) {
                Ok(())
            } else {
                Err(AppError::Forbidden("🔒 不可办理".to_string()))
            }
        }
        "salary_supervisor" => {
            if form.current_handler_id == Some(user.id) {
                Ok(())
            } else {
                Err(AppError::Forbidden("🔒 不可办理".to_string()))
            }
        }
        "hrbp_lead" => {
            if form.current_handler_id == Some(user.id) {
                Ok(())
            } else {
                Err(AppError::Forbidden("🔒 不可办理".to_string()))
            }
        }
        _ => Ok(()),
    }
}

async fn list_forms(
    State(pool): State<SqlitePool>,
    user: AuthUser,
    Query(q): Query<ListQuery>,
) -> AppResult<Json<ListResponse<ResignForm>>> {
    let page = q.page.unwrap_or(1).max(1);
    let page_size = q.page_size.unwrap_or(20).min(100);
    let offset = (page - 1) * page_size;

    let (role_filter, role_params) = build_role_filter(&user);
    let mut conditions: Vec<String> = vec![];
    let mut params: Vec<String> = vec![];

    if let Some(status) = &q.status {
        conditions.push("status = ?".to_string());
        params.push(status.clone());
    }
    if let Some(bl) = &q.business_line {
        conditions.push("business_line = ?".to_string());
        params.push(bl.clone());
    }
    if let Some(kw) = &q.keyword {
        conditions.push("(form_no LIKE ? OR employee_name LIKE ? OR employee_id LIKE ?)".to_string());
        params.push(format!("%{}%", kw));
        params.push(format!("%{}%", kw));
        params.push(format!("%{}%", kw));
    }

    let where_clause = if conditions.is_empty() {
        role_filter.clone()
    } else {
        format!("AND {} {}", conditions.join(" AND "), role_filter)
    };

    params.extend(role_params);

    let sql_total = format!("SELECT COUNT(*) as cnt FROM resign_forms WHERE 1=1 {}", where_clause);
    let mut query_total = sqlx::query_scalar::<_, i64>(&sql_total);
    for p in &params {
        query_total = query_total.bind(p);
    }
    let total = query_total.fetch_one(&pool).await.unwrap_or(0);

    let sql = format!(
        "SELECT * FROM resign_forms WHERE 1=1 {} ORDER BY created_at DESC LIMIT ? OFFSET ?",
        where_clause
    );
    let mut query = sqlx::query_as::<_, ResignForm>(&sql);
    for p in &params {
        query = query.bind(p);
    }
    query = query.bind(page_size).bind(offset);
    let data = query.fetch_all(&pool).await?;

    Ok(Json(ListResponse { data, total }))
}

async fn get_stats(
    State(pool): State<SqlitePool>,
    user: AuthUser,
) -> AppResult<Json<FormStats>> {
    let (role_filter, role_params) = build_role_filter(&user);

    let sql = format!(
        "SELECT
            COALESCE(SUM(CASE WHEN status = 'pending_review' THEN 1 ELSE 0 END), 0) as pending_review,
            COALESCE(SUM(CASE WHEN status = 'review_passed' THEN 1 ELSE 0 END), 0) as review_passed,
            COALESCE(SUM(CASE WHEN status = 'synced' THEN 1 ELSE 0 END), 0) as synced,
            COUNT(*) as total,
            COALESCE(SUM(CASE WHEN has_exception = 1 THEN 1 ELSE 0 END), 0) as has_exception,
            COALESCE(SUM(CASE WHEN has_overdue = 1 THEN 1 ELSE 0 END), 0) as has_overdue
         FROM resign_forms WHERE 1=1 {}",
        role_filter
    );

    let mut query = sqlx::query_as::<_, FormStats>(&sql);
    for p in &role_params {
        query = query.bind(p);
    }
    let stats = query.fetch_one(&pool).await.unwrap_or(FormStats {
        pending_review: 0,
        review_passed: 0,
        synced: 0,
        total: 0,
        has_exception: 0,
        has_overdue: 0,
    });

    Ok(Json(stats))
}

async fn create_form(
    State(pool): State<SqlitePool>,
    user: AuthUser,
    Json(req): Json<CreateFormRequest>,
) -> AppResult<Json<ResignForm>> {
    require_roles(&user, &["hr_specialist", "demo_admin"])?;

    let form_no = format!(
        "LZ-{}-{:03}",
        chrono::Utc::now().format("%Y%m%d"),
        rand::random::<u16>() % 1000
    );

    let business_line = req.business_line.unwrap_or_else(|| "registration".to_string());
    let current_handler_id: Option<i64> = Some(user.id);
    let current_handler = Some(user.real_name.clone());

    let result = sqlx::query(
        r#"INSERT INTO resign_forms
           (form_no, employee_name, employee_id, department, position, resign_date, last_working_date, reason,
            status, current_handler, current_handler_id, business_line, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', ?, ?, ?, ?)"#,
    )
    .bind(&form_no)
    .bind(&req.employee_name)
    .bind(&req.employee_id)
    .bind(&req.department)
    .bind(&req.position)
    .bind(&req.resign_date)
    .bind(&req.last_working_date)
    .bind(&req.reason)
    .bind(&current_handler)
    .bind(current_handler_id)
    .bind(&business_line)
    .bind(user.id)
    .execute(&pool)
    .await?;

    let id = result.last_insert_rowid();

    sqlx::query(
        r#"INSERT INTO process_records
           (form_id, action, operator_id, operator_name, operator_role, from_status, to_status, remark)
           VALUES (?, 'create', ?, ?, ?, NULL, 'pending_review', ?)"#,
    )
    .bind(id)
    .bind(user.id)
    .bind(&user.real_name)
    .bind(&user.role)
    .bind("人事专员创建离职办理单")
    .execute(&pool)
    .await?;

    let form = get_form_by_id(&pool, id).await?;
    Ok(Json(form))
}

async fn get_form_detail(
    State(pool): State<SqlitePool>,
    user: AuthUser,
    Path(id_param): Path<String>,
) -> AppResult<Json<ResignFormDetail>> {
    let form = get_form_by_param(&pool, &id_param).await?;
    check_form_access(&user, &form)?;
    let form_id = form.id;

    let attachments =
        sqlx::query_as::<_, Attachment>("SELECT * FROM attachments WHERE form_id = ? ORDER BY created_at DESC")
            .bind(form_id)
            .fetch_all(&pool)
            .await?;

    let process_records = sqlx::query_as::<_, ProcessRecord>(
        "SELECT * FROM process_records WHERE form_id = ? ORDER BY created_at ASC",
    )
    .bind(form_id)
    .fetch_all(&pool)
    .await?;

    let audit_notes = sqlx::query_as::<_, AuditNote>(
        "SELECT * FROM audit_notes WHERE target_type = 'form' AND target_id = ? ORDER BY created_at DESC",
    )
    .bind(form_id)
    .fetch_all(&pool)
    .await?;

    let exceptions = sqlx::query_as::<_, ExceptionReason>(
        "SELECT * FROM exception_reasons WHERE form_id = ? ORDER BY created_at DESC",
    )
    .bind(form_id)
    .fetch_all(&pool)
    .await?;

    let handoff_items = sqlx::query_as::<_, HandoffItem>(
        "SELECT * FROM handoff_items WHERE form_id = ? ORDER BY id ASC",
    )
    .bind(form_id)
    .fetch_all(&pool)
    .await?;

    let asset_items = sqlx::query_as::<_, AssetItem>(
        "SELECT * FROM asset_items WHERE form_id = ? ORDER BY id ASC",
    )
    .bind(form_id)
    .fetch_all(&pool)
    .await?;

    let diff_fields_parsed = form
        .diff_fields
        .as_ref()
        .and_then(|s| serde_json::from_str::<Vec<DiffField>>(s).ok());

    Ok(Json(ResignFormDetail {
        form,
        attachments,
        process_records,
        audit_notes,
        exceptions,
        handoff_items,
        asset_items,
        diff_fields_parsed,
    }))
}

async fn add_process_record(
    pool: &SqlitePool,
    form_id: i64,
    action: &str,
    user: &AuthUser,
    from_status: Option<&str>,
    to_status: Option<&str>,
    remark: Option<&str>,
) -> AppResult<()> {
    sqlx::query(
        r#"INSERT INTO process_records
           (form_id, action, operator_id, operator_name, operator_role, from_status, to_status, remark)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)"#,
    )
    .bind(form_id)
    .bind(action)
    .bind(user.id)
    .bind(&user.real_name)
    .bind(&user.role)
    .bind(from_status)
    .bind(to_status)
    .bind(remark)
    .execute(pool)
    .await?;
    Ok(())
}

async fn find_user_by_role(pool: &SqlitePool, role: &str) -> AppResult<Option<User>> {
    let user = sqlx::query_as::<_, User>("SELECT * FROM users WHERE role = ? LIMIT 1")
        .bind(role)
        .fetch_optional(pool)
        .await?;
    Ok(user)
}

async fn update_status(
    State(pool): State<SqlitePool>,
    user: AuthUser,
    Path(id): Path<i64>,
    Json(req): Json<StatusUpdateRequest>,
) -> AppResult<Json<ResignForm>> {
    let form = get_form_by_id(&pool, id).await?;
    check_form_access(&user, &form)?;

    let old_status = form.status.clone();
    let (new_status, action_name, next_handler_role) = match (user.role.as_str(), req.action.as_str(), old_status.as_str()) {
        ("hr_specialist", "submit", "pending_review") => ("pending_review", "人事专员提交", Some("salary_supervisor")),
        ("salary_supervisor", "process_pass", "pending_review") => ("review_passed", "薪酬主管处理通过", Some("hrbp_lead")),
        ("salary_supervisor", "process_fail", "pending_review") => ("pending_review", "薪酬主管退回补正", Some("hr_specialist")),
        ("salary_supervisor", "request_supplement", "pending_review") => ("pending_review", "薪酬主管发起补正要求", Some("hr_specialist")),
        ("hrbp_lead", "review_pass", "review_passed") => ("synced", "HRBP复核通过已同步", None),
        ("hrbp_lead", "review_fail", "review_passed") => ("pending_review", "HRBP复核退回补正", Some("hr_specialist")),
        ("hrbp_lead", "review_pass", "pending_review") => ("review_passed", "HRBP复核处理", Some("hrbp_lead")),
        _ => {
            return Err(AppError::BadRequest(format!(
                "非法状态变更: 角色={}, 动作={}, 当前状态={}",
                user.role, req.action, old_status
            )))
        }
    };

    let mut next_handler: Option<String> = None;
    let mut next_handler_id: Option<i64> = None;
    if let Some(role) = next_handler_role {
        if let Some(u) = find_user_by_role(&pool, role).await? {
            next_handler = Some(u.real_name.clone());
            next_handler_id = Some(u.id);
        }
    }

    let has_exception = if action_name.contains("退回") || action_name.contains("补正要求") {
        1
    } else {
        0
    };

    sqlx::query(
        "UPDATE resign_forms SET status = ?, current_handler = ?, current_handler_id = ?, has_exception = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    )
    .bind(new_status)
    .bind(&next_handler)
    .bind(next_handler_id)
    .bind(has_exception)
    .bind(id)
    .execute(&pool)
    .await?;

    add_process_record(
        &pool,
        id,
        &req.action,
        &user,
        Some(&old_status),
        Some(new_status),
        req.remark.as_deref().or(Some(action_name)),
    )
    .await?;

    if action_name.contains("退回") || action_name.contains("补正要求") {
        let exception_type = if action_name.contains("材料") {
            "missing_material"
        } else if action_name.contains("超时") || action_name.contains("逾期") {
            "overdue"
        } else if action_name.contains("冲突") {
            "status_conflict"
        } else {
            "need_supplement"
        };
        sqlx::query(
            "INSERT INTO exception_reasons (form_id, exception_type, reason) VALUES (?, ?, ?)",
        )
        .bind(id)
        .bind(exception_type)
        .bind(req.remark.as_deref().unwrap_or(action_name))
        .execute(&pool)
        .await?;
    }

    let form = get_form_by_id(&pool, id).await?;
    Ok(Json(form))
}

async fn submit_supplement(
    State(pool): State<SqlitePool>,
    user: AuthUser,
    Path(id): Path<i64>,
    Json(req): Json<SupplementRequest>,
) -> AppResult<Json<ResignForm>> {
    require_roles(&user, &["hr_specialist", "demo_admin"])?;
    let form = get_form_by_id(&pool, id).await?;
    check_form_access(&user, &form)?;

    let old_status = form.status.clone();

    if let Some(attachments) = req.attachments {
        for att in attachments {
            sqlx::query(
                "INSERT INTO attachments (form_id, file_name, file_type, file_size, source, uploaded_by) VALUES (?, ?, ?, ?, ?, ?)",
            )
            .bind(id)
            .bind(&att.file_name)
            .bind(&att.file_type)
            .bind(att.file_size)
            .bind(att.source.as_deref().unwrap_or("supplement"))
            .bind(user.id)
            .execute(&pool)
            .await?;
        }
    }

    sqlx::query(
        "UPDATE exception_reasons SET resolved = 1, resolved_at = CURRENT_TIMESTAMP, resolved_by = ? WHERE form_id = ? AND resolved = 0",
    )
    .bind(user.id)
    .bind(id)
    .execute(&pool)
    .await?;

    let supervisor = find_user_by_role(&pool, "salary_supervisor").await?;
    let (next_handler, next_handler_id) = if let Some(u) = supervisor {
        (Some(u.real_name.clone()), Some(u.id))
    } else {
        (None, None)
    };

    let new_status = "pending_review";
    sqlx::query(
        "UPDATE resign_forms SET status = ?, has_exception = 0, current_handler = ?, current_handler_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    )
    .bind(new_status)
    .bind(&next_handler)
    .bind(next_handler_id)
    .bind(id)
    .execute(&pool)
    .await?;

    add_process_record(
        &pool,
        id,
        "supplement",
        &user,
        Some(&old_status),
        Some(new_status),
        Some(&format!("提交补正: {}", req.remark)),
    )
    .await?;

    let form = get_form_by_id(&pool, id).await?;
    Ok(Json(form))
}

async fn list_attachments(
    State(pool): State<SqlitePool>,
    user: AuthUser,
    Path(id): Path<i64>,
) -> AppResult<Json<Vec<Attachment>>> {
    let form = get_form_by_id(&pool, id).await?;
    check_form_access(&user, &form)?;
    let items =
        sqlx::query_as::<_, Attachment>("SELECT * FROM attachments WHERE form_id = ? ORDER BY created_at DESC")
            .bind(id)
            .fetch_all(&pool)
            .await?;
    Ok(Json(items))
}

async fn add_attachment(
    State(pool): State<SqlitePool>,
    user: AuthUser,
    Path(id): Path<i64>,
    Json(att): Json<AttachmentInput>,
) -> AppResult<Json<Attachment>> {
    let form = get_form_by_id(&pool, id).await?;
    check_form_access(&user, &form)?;
    let result = sqlx::query(
        "INSERT INTO attachments (form_id, file_name, file_type, file_size, source, uploaded_by) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(id)
    .bind(&att.file_name)
    .bind(&att.file_type)
    .bind(att.file_size)
    .bind(att.source.as_deref().unwrap_or("online"))
    .bind(user.id)
    .execute(&pool)
    .await?;

    let att_id = result.last_insert_rowid();
    let item = sqlx::query_as::<_, Attachment>("SELECT * FROM attachments WHERE id = ?")
        .bind(att_id)
        .fetch_one(&pool)
        .await?;
    Ok(Json(item))
}

async fn list_process_records(
    State(pool): State<SqlitePool>,
    user: AuthUser,
    Path(id): Path<i64>,
) -> AppResult<Json<Vec<ProcessRecord>>> {
    let form = get_form_by_id(&pool, id).await?;
    check_form_access(&user, &form)?;
    let items = sqlx::query_as::<_, ProcessRecord>(
        "SELECT * FROM process_records WHERE form_id = ? ORDER BY created_at ASC",
    )
    .bind(id)
    .fetch_all(&pool)
    .await?;
    Ok(Json(items))
}

async fn list_audit_notes(
    State(pool): State<SqlitePool>,
    user: AuthUser,
    Path(id): Path<i64>,
) -> AppResult<Json<Vec<AuditNote>>> {
    let form = get_form_by_id(&pool, id).await?;
    check_form_access(&user, &form)?;
    let items = sqlx::query_as::<_, AuditNote>(
        "SELECT * FROM audit_notes WHERE target_type = 'form' AND target_id = ? ORDER BY created_at DESC",
    )
    .bind(id)
    .fetch_all(&pool)
    .await?;
    Ok(Json(items))
}

async fn add_audit_note(
    State(pool): State<SqlitePool>,
    user: AuthUser,
    Path(id): Path<i64>,
    Json(req): Json<CreateAuditNoteRequest>,
) -> AppResult<Json<AuditNote>> {
    let form = get_form_by_id(&pool, id).await?;
    check_form_access(&user, &form)?;
    let result = sqlx::query(
        "INSERT INTO audit_notes (target_type, target_id, note, created_by, created_by_name, created_by_role) VALUES ('form', ?, ?, ?, ?, ?)",
    )
    .bind(id)
    .bind(&req.note)
    .bind(user.id)
    .bind(&user.real_name)
    .bind(&user.role)
    .execute(&pool)
    .await?;

    let note_id = result.last_insert_rowid();
    let note = sqlx::query_as::<_, AuditNote>("SELECT * FROM audit_notes WHERE id = ?")
        .bind(note_id)
        .fetch_one(&pool)
        .await?;
    Ok(Json(note))
}

async fn list_exceptions(
    State(pool): State<SqlitePool>,
    user: AuthUser,
    Path(id): Path<i64>,
) -> AppResult<Json<Vec<ExceptionReason>>> {
    let form = get_form_by_id(&pool, id).await?;
    check_form_access(&user, &form)?;
    let items = sqlx::query_as::<_, ExceptionReason>(
        "SELECT * FROM exception_reasons WHERE form_id = ? ORDER BY created_at DESC",
    )
    .bind(id)
    .fetch_all(&pool)
    .await?;
    Ok(Json(items))
}

async fn resolve_exception(
    State(pool): State<SqlitePool>,
    user: AuthUser,
    Path((id, ex_id)): Path<(i64, i64)>,
) -> AppResult<Json<ExceptionReason>> {
    let form = get_form_by_id(&pool, id).await?;
    check_form_access(&user, &form)?;

    sqlx::query(
        "UPDATE exception_reasons SET resolved = 1, resolved_at = CURRENT_TIMESTAMP, resolved_by = ? WHERE id = ? AND form_id = ?",
    )
    .bind(user.id)
    .bind(ex_id)
    .bind(id)
    .execute(&pool)
    .await?;

    let ex = sqlx::query_as::<_, ExceptionReason>("SELECT * FROM exception_reasons WHERE id = ?")
        .bind(ex_id)
        .fetch_one(&pool)
        .await?;
    Ok(Json(ex))
}

fn parse_batch_id_param(id: &str) -> (Option<i64>, Option<String>) {
    if let Ok(numeric_id) = id.parse::<i64>() {
        (Some(numeric_id), None)
    } else {
        (None, Some(id.to_string()))
    }
}

async fn get_batch_by_param(pool: &SqlitePool, id_param: &str) -> AppResult<BatchRecord> {
    let (numeric_id, batch_no) = parse_batch_id_param(id_param);
    let batch = if let Some(nid) = numeric_id {
        sqlx::query_as::<_, BatchRecord>("SELECT * FROM batch_records WHERE id = ?")
            .bind(nid)
            .fetch_optional(pool)
            .await?
    } else if let Some(bno) = batch_no {
        sqlx::query_as::<_, BatchRecord>("SELECT * FROM batch_records WHERE batch_no = ?")
            .bind(bno)
            .fetch_optional(pool)
            .await?
    } else {
        None
    };
    batch.ok_or_else(|| AppError::NotFound(format!("批次 {} 不存在", id_param)))
}

fn check_batch_access(user: &AuthUser, batch: &BatchRecord) -> AppResult<()> {
    match user.role.as_str() {
        "demo_admin" | "hr_admin" => Ok(()),
        _ => {
            if batch.created_by == Some(user.id) {
                Ok(())
            } else {
                Err(AppError::Forbidden("无权查看此批次".to_string()))
            }
        }
    }
}

fn enrich_batch_item(item: BatchItem, user: &AuthUser) -> BatchItemEnriched {
    let is_success = item.status.as_deref() == Some("success");
    let error_type = item.error_type.as_deref();

    let (rule_description, action_type) = if is_success {
        let result = item.result.as_deref().unwrap_or("");
        if result.contains("覆盖") {
            (
                "单据号已存在且状态为待审核，按覆盖模式更新了离职办理单".to_string(),
                Some("overwrite".to_string()),
            )
        } else {
            (
                "单据号不存在，按新增模式创建了离职办理单".to_string(),
                Some("new".to_string()),
            )
        }
    } else {
        match error_type {
            Some("missing_evidence") => (
                "缺少必填字段（员工姓名、员工工号），需补正后重试".to_string(),
                Some("fail_missing_evidence".to_string()),
            ),
            Some("old_version") => (
                "导入模板版本过旧（_version < 2），请使用最新模板后重试".to_string(),
                Some("fail_old_version".to_string()),
            ),
            Some("status_conflict") => (
                "单据号已存在且状态非待审核，与线上记录冲突".to_string(),
                Some("fail_status_conflict".to_string()),
            ),
            Some("unauthorized") => (
                "当前角色无权处理此类人员数据，需 HRBP 负责人处理".to_string(),
                Some("fail_unauthorized".to_string()),
            ),
            _ => (
                "导入失败，建议查看错误信息后重试或联系管理员".to_string(),
                Some("fail_unknown".to_string()),
            ),
        }
    };

    let can_retry = !is_success
        && matches!(
            user.role.as_str(),
            "hr_specialist" | "demo_admin" | "hr_admin"
        );
    let can_supplement = matches!(error_type, Some("missing_evidence"))
        && matches!(
            user.role.as_str(),
            "hr_specialist" | "demo_admin" | "hr_admin"
        );

    BatchItemEnriched {
        item,
        rule_description: Some(rule_description),
        action_type,
        can_retry,
        can_supplement,
    }
}

async fn get_batch_detail(
    State(pool): State<SqlitePool>,
    user: AuthUser,
    Path(batch_id): Path<String>,
) -> AppResult<Json<BatchDetail>> {
    let batch = get_batch_by_param(&pool, &batch_id).await?;
    check_batch_access(&user, &batch)?;

    let items_raw =
        sqlx::query_as::<_, BatchItem>("SELECT * FROM batch_items WHERE batch_id = ? ORDER BY row_index ASC")
            .bind(batch.id)
            .fetch_all(&pool)
            .await?;
    let items: Vec<BatchItemEnriched> = items_raw
        .into_iter()
        .map(|it| enrich_batch_item(it, &user))
        .collect();

    let audit_notes = sqlx::query_as::<_, AuditNote>(
        "SELECT * FROM audit_notes WHERE target_type = 'batch' AND target_id = ? ORDER BY created_at DESC",
    )
    .bind(batch.id)
    .fetch_all(&pool)
    .await?;

    let role_retry_allowed = matches!(
        user.role.as_str(),
        "hr_specialist" | "demo_admin" | "hr_admin"
    );
    let role_supplement_allowed = matches!(
        user.role.as_str(),
        "hr_specialist" | "demo_admin" | "hr_admin"
    );

    Ok(Json(BatchDetail {
        batch,
        items,
        audit_notes,
        role_retry_allowed,
        role_supplement_allowed,
    }))
}

async fn get_batch_audit_notes(
    State(pool): State<SqlitePool>,
    user: AuthUser,
    Path(batch_id): Path<String>,
) -> AppResult<Json<Vec<AuditNote>>> {
    let batch = get_batch_by_param(&pool, &batch_id).await?;
    check_batch_access(&user, &batch)?;
    let notes = sqlx::query_as::<_, AuditNote>(
        "SELECT * FROM audit_notes WHERE target_type = 'batch' AND target_id = ? ORDER BY created_at DESC",
    )
    .bind(batch.id)
    .fetch_all(&pool)
    .await?;
    Ok(Json(notes))
}

async fn batch_import(
    State(pool): State<SqlitePool>,
    user: AuthUser,
    Json(req): Json<BatchImportRequest>,
) -> AppResult<Json<BatchRecord>> {
    require_roles(&user, &["hr_specialist", "demo_admin"])?;

    let batch_no = format!(
        "PC-{}-{:03}",
        chrono::Utc::now().format("%Y%m%d"),
        rand::random::<u16>() % 1000
    );

    let result = sqlx::query(
        "INSERT INTO batch_records (batch_no, created_by, created_by_name) VALUES (?, ?, ?)",
    )
    .bind(&batch_no)
    .bind(user.id)
    .bind(&user.real_name)
    .execute(&pool)
    .await?;
    let batch_id = result.last_insert_rowid();

    let mut success_count: i64 = 0;
    let mut fail_count: i64 = 0;
    let mut conflict_count: i64 = 0;
    let mut overwrite_count: i64 = 0;
    let mut new_count: i64 = 0;

    for (idx, item) in req.items.iter().enumerate() {
        let row_idx = (idx + 1) as i64;
        let raw_data = serde_json::to_string(&item).ok();
        let mode = item._mode.clone().unwrap_or_else(|| "auto".to_string());

        if item._version.unwrap_or(2) < 2 {
            sqlx::query(
                "INSERT INTO batch_items (batch_id, row_index, form_no, status, result, error_type, error_message, raw_data) VALUES (?, ?, ?, 'fail', '导入失败', 'old_version', ?, ?)",
            )
            .bind(batch_id)
            .bind(row_idx)
            .bind(&item.form_no)
            .bind("数据版本过旧，请使用最新模板")
            .bind(&raw_data)
            .execute(&pool)
            .await?;
            fail_count += 1;
            continue;
        }

        let has_required = item.employee_name.is_some()
            && item.employee_id.is_some()
            && !item.employee_name.as_ref().unwrap().is_empty()
            && !item.employee_id.as_ref().unwrap().is_empty();
        if !has_required {
            sqlx::query(
                "INSERT INTO batch_items (batch_id, row_index, form_no, status, result, error_type, error_message, raw_data) VALUES (?, ?, ?, 'fail', '导入失败', 'missing_evidence', ?, ?)",
            )
            .bind(batch_id)
            .bind(row_idx)
            .bind(&item.form_no)
            .bind("缺少必填字段：员工姓名、员工工号")
            .bind(&raw_data)
            .execute(&pool)
            .await?;
            fail_count += 1;
            continue;
        }

        if let Some(form_no) = &item.form_no {
            let existing: Option<ResignForm> =
                sqlx::query_as::<_, ResignForm>("SELECT * FROM resign_forms WHERE form_no = ?")
                    .bind(form_no)
                    .fetch_optional(&pool)
                    .await?;

            if let Some(existing_form) = existing {
                if mode == "conflict" || (mode == "auto" && existing_form.status != "pending_review") {
                    sqlx::query(
                        "INSERT INTO batch_items (batch_id, row_index, form_no, status, result, error_type, error_message, raw_data) VALUES (?, ?, ?, 'fail', '导入失败', 'status_conflict', ?, ?)",
                    )
                    .bind(batch_id)
                    .bind(row_idx)
                    .bind(form_no)
                    .bind(format!("单据号 {} 已存在且状态冲突", form_no))
                    .bind(&raw_data)
                    .execute(&pool)
                    .await?;
                    fail_count += 1;
                    conflict_count += 1;
                    continue;
                }

                sqlx::query(
                    "UPDATE resign_forms SET employee_name = ?, employee_id = ?, department = ?, position = ?, resign_date = ?, last_working_date = ?, reason = ?, updated_at = CURRENT_TIMESTAMP WHERE form_no = ?",
                )
                .bind(item.employee_name.as_deref())
                .bind(item.employee_id.as_deref())
                .bind(item.department.as_deref())
                .bind(item.position.as_deref())
                .bind(item.resign_date.as_deref())
                .bind(item.last_working_date.as_deref())
                .bind(item.reason.as_deref())
                .bind(form_no)
                .execute(&pool)
                .await?;

                sqlx::query(
                    "INSERT INTO batch_items (batch_id, row_index, form_no, status, result, raw_data) VALUES (?, ?, ?, 'success', '覆盖更新', ?)",
                )
                .bind(batch_id)
                .bind(row_idx)
                .bind(form_no)
                .bind(&raw_data)
                .execute(&pool)
                .await?;
                success_count += 1;
                overwrite_count += 1;
                continue;
            }
        }

        let form_no = item
            .form_no
            .clone()
            .unwrap_or_else(|| format!("LZ-{}-{:03}", chrono::Utc::now().format("%Y%m%d"), idx + 1));
        let business_line = item
            .business_line
            .clone()
            .unwrap_or_else(|| "registration".to_string());

        let insert_result = sqlx::query(
            r#"INSERT INTO resign_forms
               (form_no, employee_name, employee_id, department, position, resign_date, last_working_date, reason,
                status, current_handler, current_handler_id, business_line, batch_id, created_by)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', ?, ?, ?, ?, ?)"#,
        )
        .bind(&form_no)
        .bind(item.employee_name.as_deref())
        .bind(item.employee_id.as_deref())
        .bind(item.department.as_deref())
        .bind(item.position.as_deref())
        .bind(item.resign_date.as_deref())
        .bind(item.last_working_date.as_deref())
        .bind(item.reason.as_deref())
        .bind(&user.real_name)
        .bind(user.id)
        .bind(&business_line)
        .bind(batch_id)
        .bind(user.id)
        .execute(&pool)
        .await?;
        let new_form_id = insert_result.last_insert_rowid();

        sqlx::query(
            r#"INSERT INTO process_records
               (form_id, action, operator_id, operator_name, operator_role, from_status, to_status, remark)
               VALUES (?, 'batch_import', ?, ?, ?, NULL, 'pending_review', ?)"#,
        )
        .bind(new_form_id)
        .bind(user.id)
        .bind(&user.real_name)
        .bind(&user.role)
        .bind("批量导入创建")
        .execute(&pool)
        .await?;

        sqlx::query(
            "INSERT INTO batch_items (batch_id, row_index, form_no, status, result, raw_data) VALUES (?, ?, ?, 'success', '新增成功', ?)",
        )
        .bind(batch_id)
        .bind(row_idx)
        .bind(&form_no)
        .bind(&raw_data)
        .execute(&pool)
        .await?;
        success_count += 1;
        new_count += 1;
    }

    let total = success_count + fail_count;
    sqlx::query(
        "UPDATE batch_records SET total_count = ?, success_count = ?, fail_count = ?, conflict_count = ?, overwrite_count = ?, new_count = ? WHERE id = ?",
    )
    .bind(total)
    .bind(success_count)
    .bind(fail_count)
    .bind(conflict_count)
    .bind(overwrite_count)
    .bind(new_count)
    .bind(batch_id)
    .execute(&pool)
    .await?;

    sqlx::query(
        "INSERT INTO audit_notes (target_type, target_id, note, created_by, created_by_name, created_by_role) VALUES ('batch', ?, ?, ?, ?, ?)",
    )
    .bind(batch_id)
    .bind(format!(
        "批量导入完成: 共 {} 条，成功 {} 条，失败 {} 条",
        total, success_count, fail_count
    ))
    .bind(user.id)
    .bind(&user.real_name)
    .bind(&user.role)
    .execute(&pool)
    .await?;

    let batch = sqlx::query_as::<_, BatchRecord>("SELECT * FROM batch_records WHERE id = ?")
        .bind(batch_id)
        .fetch_one(&pool)
        .await?;

    Ok(Json(batch))
}

async fn retry_batch_item(
    State(pool): State<SqlitePool>,
    user: AuthUser,
    Path((batch_id_param, item_id)): Path<(String, i64)>,
    Json(req): Json<RetryBatchItemRequest>,
) -> AppResult<Json<RetryBatchItemResponse>> {
    require_roles(&user, &["hr_specialist", "demo_admin"])?;

    let batch = get_batch_by_param(&pool, &batch_id_param).await?;
    check_batch_access(&user, &batch)?;

    let item: BatchItem = sqlx::query_as::<_, BatchItem>(
        "SELECT * FROM batch_items WHERE id = ? AND batch_id = ?",
    )
    .bind(item_id)
    .bind(batch.id)
    .fetch_optional(&pool)
    .await?
    .ok_or_else(|| AppError::NotFound(format!("批次明细 {} 不存在", item_id)))?;

    if item.status.as_deref() == Some("success") {
        return Err(AppError::BadRequest("已成功的明细无需重试".to_string()));
    }

    let raw_data = item.raw_data.clone().unwrap_or_default();
    let parsed: Option<crate::models::BatchImportItem> = serde_json::from_str(&raw_data).ok();
    let mut parsed = parsed.ok_or_else(|| AppError::BadRequest("原始数据无法解析，无法重试".to_string()))?;

    if let Some(name) = req.employee_name.clone() {
        if !name.is_empty() {
            parsed.employee_name = Some(name);
        }
    }
    if let Some(eid) = req.employee_id.clone() {
        if !eid.is_empty() {
            parsed.employee_id = Some(eid);
        }
    }
    if let Some(supp) = req.supplement_fields {
        for (k, v) in supp.iter() {
            match k.as_str() {
                "department" => parsed.department = v.as_str().map(|s| s.to_string()),
                "position" => parsed.position = v.as_str().map(|s| s.to_string()),
                "resign_date" => parsed.resign_date = v.as_str().map(|s| s.to_string()),
                "last_working_date" => parsed.last_working_date = v.as_str().map(|s| s.to_string()),
                "reason" => parsed.reason = v.as_str().map(|s| s.to_string()),
                "business_line" => parsed.business_line = v.as_str().map(|s| s.to_string()),
                "form_no" => parsed.form_no = v.as_str().map(|s| s.to_string()),
                "_version" => parsed._version = v.as_i64(),
                "_mode" => parsed._mode = v.as_str().map(|s| s.to_string()),
                _ => {}
            }
        }
    }
    parsed._version = parsed._version.or(Some(2));

    if let Some(ref remark_val) = req.remark {
        if !remark_val.is_empty() {
            sqlx::query(
                "INSERT INTO audit_notes (target_type, target_id, note, created_by, created_by_name, created_by_role) VALUES ('batch', ?, ?, ?, ?, ?)",
            )
            .bind(batch.id)
            .bind(format!(
                "批量明细补正说明（行 {}）：{}",
                item.row_index.unwrap_or(0),
                remark_val,
            ))
            .bind(user.id)
            .bind(&user.real_name)
            .bind(&user.role)
            .execute(&pool)
            .await?;
        }
    }

    let updated_raw = serde_json::to_string(&parsed).unwrap_or_default();
    if !updated_raw.is_empty() {
        sqlx::query("UPDATE batch_items SET raw_data = ? WHERE id = ?")
            .bind(&updated_raw)
            .bind(item_id)
            .execute(&pool)
            .await?;
    }

    let new_retry_count = item.retry_count.unwrap_or(0) + 1;

    let mode = parsed._mode.clone().unwrap_or_else(|| "auto".to_string());

    let (new_status, new_result, new_error_type, new_error_message, form_no_out): (&str, &str, Option<String>, Option<String>, Option<String>) =
        if parsed._version.unwrap_or(2) < 2 {
            ("fail", "导入失败", Some("old_version".to_string()), Some("数据版本过旧，请使用最新模板".to_string()), item.form_no.clone())
        } else {
            let has_required = parsed.employee_name.as_ref().map_or(false, |v| !v.is_empty())
                && parsed.employee_id.as_ref().map_or(false, |v| !v.is_empty());
            if !has_required {
                ("fail", "导入失败", Some("missing_evidence".to_string()), Some("缺少必填字段：员工姓名、员工工号".to_string()), item.form_no.clone())
            } else if let Some(form_no) = &parsed.form_no {
                let existing: Option<ResignForm> =
                    sqlx::query_as::<_, ResignForm>("SELECT * FROM resign_forms WHERE form_no = ?")
                        .bind(form_no)
                        .fetch_optional(&pool)
                        .await?;
                if let Some(existing_form) = existing {
                    if mode == "conflict" || (mode == "auto" && existing_form.status != "pending_review") {
                        let conflict_msg = format!("单据号 {} 已存在且状态冲突", form_no);
                        ("fail", "导入失败", Some("status_conflict".to_string()), Some(conflict_msg), Some(form_no.clone()))
                    } else {
                        sqlx::query(
                            "UPDATE resign_forms SET employee_name = ?, employee_id = ?, department = ?, position = ?, resign_date = ?, last_working_date = ?, reason = ?, updated_at = CURRENT_TIMESTAMP WHERE form_no = ?",
                        )
                        .bind(parsed.employee_name.as_deref())
                        .bind(parsed.employee_id.as_deref())
                        .bind(parsed.department.as_deref())
                        .bind(parsed.position.as_deref())
                        .bind(parsed.resign_date.as_deref())
                        .bind(parsed.last_working_date.as_deref())
                        .bind(parsed.reason.as_deref())
                        .bind(form_no)
                        .execute(&pool)
                        .await?;
                        ("success", "覆盖更新", None, None, Some(form_no.clone()))
                    }
                } else {
                    let business_line = parsed.business_line.clone().unwrap_or_else(|| "registration".to_string());
                    let insert_result = sqlx::query(
                        r#"INSERT INTO resign_forms
                           (form_no, employee_name, employee_id, department, position, resign_date, last_working_date, reason,
                            status, current_handler, current_handler_id, business_line, batch_id, created_by)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', ?, ?, ?, ?, ?)"#,
                    )
                    .bind(form_no)
                    .bind(parsed.employee_name.as_deref())
                    .bind(parsed.employee_id.as_deref())
                    .bind(parsed.department.as_deref())
                    .bind(parsed.position.as_deref())
                    .bind(parsed.resign_date.as_deref())
                    .bind(parsed.last_working_date.as_deref())
                    .bind(parsed.reason.as_deref())
                    .bind(&user.real_name)
                    .bind(user.id)
                    .bind(&business_line)
                    .bind(batch.id)
                    .bind(user.id)
                    .execute(&pool)
                    .await?;
                    let new_form_id = insert_result.last_insert_rowid();
                    sqlx::query(
                        r#"INSERT INTO process_records
                           (form_id, action, operator_id, operator_name, operator_role, from_status, to_status, remark)
                           VALUES (?, 'batch_retry', ?, ?, ?, NULL, 'pending_review', ?)"#,
                    )
                    .bind(new_form_id)
                    .bind(user.id)
                    .bind(&user.real_name)
                    .bind(&user.role)
                    .bind("批量重试创建")
                    .execute(&pool)
                    .await?;
                    ("success", "新增成功", None, None, Some(form_no.clone()))
                }
            } else {
                let auto_form_no = format!("LZ-{}-{:03}", chrono::Utc::now().format("%Y%m%d"), item.row_index.unwrap_or(1));
                let business_line = parsed.business_line.clone().unwrap_or_else(|| "registration".to_string());
                let insert_result = sqlx::query(
                    r#"INSERT INTO resign_forms
                       (form_no, employee_name, employee_id, department, position, resign_date, last_working_date, reason,
                        status, current_handler, current_handler_id, business_line, batch_id, created_by)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', ?, ?, ?, ?, ?)"#,
                )
                .bind(&auto_form_no)
                .bind(parsed.employee_name.as_deref())
                .bind(parsed.employee_id.as_deref())
                .bind(parsed.department.as_deref())
                .bind(parsed.position.as_deref())
                .bind(parsed.resign_date.as_deref())
                .bind(parsed.last_working_date.as_deref())
                .bind(parsed.reason.as_deref())
                .bind(&user.real_name)
                .bind(user.id)
                .bind(&business_line)
                .bind(batch.id)
                .bind(user.id)
                .execute(&pool)
                .await?;
                let new_form_id = insert_result.last_insert_rowid();
                sqlx::query(
                    r#"INSERT INTO process_records
                       (form_id, action, operator_id, operator_name, operator_role, from_status, to_status, remark)
                       VALUES (?, 'batch_retry', ?, ?, ?, NULL, 'pending_review', ?)"#,
                )
                .bind(new_form_id)
                .bind(user.id)
                .bind(&user.real_name)
                .bind(&user.role)
                .bind("批量重试创建")
                .execute(&pool)
                .await?;
                ("success", "新增成功", None, None, Some(auto_form_no))
            }
        };

    let was_success = new_status == "success";

    let new_error_type_str = new_error_type.as_deref();
    let new_error_message_str = new_error_message.as_deref();
    let form_no_str = form_no_out.as_deref();

    sqlx::query(
        r#"UPDATE batch_items SET
           status = ?, result = ?, error_type = ?, error_message = ?, form_no = ?,
           retry_count = ?, last_retry_at = CURRENT_TIMESTAMP
           WHERE id = ?"#,
    )
    .bind(new_status)
    .bind(new_result)
    .bind(new_error_type_str)
    .bind(new_error_message_str)
    .bind(form_no_str)
    .bind(new_retry_count)
    .bind(item_id)
    .execute(&pool)
    .await?;

    let old_success = batch.success_count.unwrap_or(0);
    let old_fail = batch.fail_count.unwrap_or(0);
    let old_conflict = batch.conflict_count.unwrap_or(0);
    let old_overwrite = batch.overwrite_count.unwrap_or(0);
    let old_new = batch.new_count.unwrap_or(0);

    let (new_success, new_fail_count, new_conflict, new_overwrite, new_new_count) = if was_success {
        let is_overwrite = new_result == "覆盖更新";
        (
            old_success + 1,
            old_fail - 1,
            old_conflict,
            if is_overwrite { old_overwrite + 1 } else { old_overwrite },
            if !is_overwrite { old_new + 1 } else { old_new },
        )
    } else {
        (
            old_success,
            old_fail,
            old_conflict,
            old_overwrite,
            old_new,
        )
    };

    sqlx::query(
        "UPDATE batch_records SET success_count = ?, fail_count = ?, conflict_count = ?, overwrite_count = ?, new_count = ? WHERE id = ?",
    )
    .bind(new_success)
    .bind(new_fail_count)
    .bind(new_conflict)
    .bind(new_overwrite)
    .bind(new_new_count)
    .bind(batch.id)
    .execute(&pool)
    .await?;

    let retry_outcome = if was_success { "成功" } else { "仍失败" };
    sqlx::query(
        "INSERT INTO audit_notes (target_type, target_id, note, created_by, created_by_name, created_by_role) VALUES ('batch', ?, ?, ?, ?, ?)",
    )
    .bind(batch.id)
    .bind(format!(
        "重试行 {}（原错误: {}）→ {}，第 {} 次重试",
        item.row_index.unwrap_or(0),
        item.error_type.as_deref().unwrap_or("-"),
        retry_outcome,
        new_retry_count,
    ))
    .bind(user.id)
    .bind(&user.real_name)
    .bind(&user.role)
    .execute(&pool)
    .await?;

    let updated = sqlx::query_as::<_, BatchItem>("SELECT * FROM batch_items WHERE id = ?")
        .bind(item_id)
        .fetch_one(&pool)
        .await?;

    let enriched = enrich_batch_item(updated.clone(), &user);

    let action_type_out = if was_success {
        if new_result == "覆盖更新" {
            "overwrite".to_string()
        } else {
            "new".to_string()
        }
    } else {
        format!(
            "fail_{}",
            new_error_type.as_deref().unwrap_or("unknown")
        )
    };

    let rule_description_out = enriched.rule_description.clone().unwrap_or_default();
    let message = if was_success {
        if action_type_out == "overwrite" {
            format!("重试成功，已覆盖更新单据 {}", form_no_out.as_deref().unwrap_or(""))
        } else {
            format!("重试成功，已新增单据 {}", form_no_out.as_deref().unwrap_or(""))
        }
    } else {
        format!(
            "重试仍失败：{}",
            new_error_message.as_deref().unwrap_or("未知错误")
        )
    };

    Ok(Json(RetryBatchItemResponse {
        item: enriched,
        rule_description: rule_description_out,
        action_type: action_type_out,
        success: was_success,
        message,
    }))
}
