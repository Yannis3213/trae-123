use crate::auth::{AuthUser, generate_token, verify_password};
use crate::db::{compute_diff, DbPool};
use crate::models::*;
use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::{IntoResponse, Json},
    Json as JsonResponse,
};
use chrono::Utc;
use serde::Deserialize;

#[derive(Debug, Deserialize)]
pub struct ListQuery {
    pub status: Option<String>,
    pub page: Option<i64>,
    pub page_size: Option<i64>,
    pub search: Option<String>,
}

type AppError = (StatusCode, String);

fn err(code: StatusCode, msg: impl Into<String>) -> AppError {
    (code, msg.into())
}

pub async fn login(
    State(pool): State<DbPool>,
    Json(req): Json<LoginRequest>,
) -> Result<impl IntoResponse, AppError> {
    let user = sqlx::query_as::<_, User>("SELECT * FROM users WHERE username = ?")
        .bind(&req.username)
        .fetch_optional(&pool)
        .await
        .map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .ok_or(err(StatusCode::UNAUTHORIZED, "用户名或密码错误"))?;

    if !verify_password(&req.password, &user.password_hash) {
        return Err(err(StatusCode::UNAUTHORIZED, "用户名或密码错误"));
    }

    let token = generate_token(&user).map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let role = user.role_enum();

    Ok(JsonResponse(LoginResponse {
        token,
        user: UserInfo {
            id: user.id,
            username: user.username,
            display_name: user.display_name,
            role: user.role,
            role_display: role.display_name().to_string(),
        },
    }))
}

pub async fn me(
    State(pool): State<DbPool>,
    auth: AuthUser,
) -> Result<impl IntoResponse, AppError> {
    let user = sqlx::query_as::<_, User>("SELECT * FROM users WHERE id = ?")
        .bind(&auth.user_id)
        .fetch_one(&pool)
        .await
        .map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let role = user.role_enum();
    Ok(JsonResponse(UserInfo {
        id: user.id,
        username: user.username,
        display_name: user.display_name,
        role: user.role,
        role_display: role.display_name().to_string(),
    }))
}

pub async fn list_inspections(
    State(pool): State<DbPool>,
    _auth: AuthUser,
    Query(q): Query<ListQuery>,
) -> Result<impl IntoResponse, AppError> {
    let page = q.page.unwrap_or(1).max(1);
    let page_size = q.page_size.unwrap_or(20).min(100);
    let offset = (page - 1) * page_size;

    let status_filter = q.status.clone();
    let search_kw = q.search.clone();
    let like_str = search_kw.as_ref().map(|kw| format!("%{}%", kw));

    let total: i64 = if let Some(like) = &like_str {
        if status_filter.is_some() {
            sqlx::query_scalar("SELECT COUNT(*) FROM unit_inspections WHERE status = ? AND (unit_name LIKE ? OR batch_no LIKE ?)")
                .bind(status_filter.as_deref())
                .bind(like)
                .bind(like)
                .fetch_one(&pool)
                .await
        } else {
            sqlx::query_scalar("SELECT COUNT(*) FROM unit_inspections WHERE unit_name LIKE ? OR batch_no LIKE ?")
                .bind(like)
                .bind(like)
                .fetch_one(&pool)
                .await
        }
    } else if let Some(st) = status_filter.as_deref() {
        sqlx::query_scalar("SELECT COUNT(*) FROM unit_inspections WHERE status = ?")
            .bind(st)
            .fetch_one(&pool)
            .await
    } else {
        sqlx::query_scalar("SELECT COUNT(*) FROM unit_inspections")
            .fetch_one(&pool)
            .await
    }
    .map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let items: Vec<UnitInspection> = if let Some(like) = &like_str {
        if status_filter.is_some() {
            sqlx::query_as("SELECT * FROM unit_inspections WHERE status = ? AND (unit_name LIKE ? OR batch_no LIKE ?) ORDER BY created_at DESC LIMIT ? OFFSET ?")
                .bind(status_filter.as_deref())
                .bind(like)
                .bind(like)
                .bind(page_size)
                .bind(offset)
                .fetch_all(&pool)
                .await
        } else {
            sqlx::query_as("SELECT * FROM unit_inspections WHERE unit_name LIKE ? OR batch_no LIKE ? ORDER BY created_at DESC LIMIT ? OFFSET ?")
                .bind(like)
                .bind(like)
                .bind(page_size)
                .bind(offset)
                .fetch_all(&pool)
                .await
        }
    } else if let Some(st) = status_filter.as_deref() {
        sqlx::query_as("SELECT * FROM unit_inspections WHERE status = ? ORDER BY created_at DESC LIMIT ? OFFSET ?")
            .bind(st)
            .bind(page_size)
            .bind(offset)
            .fetch_all(&pool)
            .await
    } else {
        sqlx::query_as("SELECT * FROM unit_inspections ORDER BY created_at DESC LIMIT ? OFFSET ?")
            .bind(page_size)
            .bind(offset)
            .fetch_all(&pool)
            .await
    }
    .map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let summary_items: Vec<InspectionSummaryResponse> = items
        .into_iter()
        .map(build_summary_response)
        .collect();

    Ok(JsonResponse(PaginatedResponse {
        items: summary_items,
        total,
        page,
        page_size,
    }))
}

pub async fn get_inspection(
    State(pool): State<DbPool>,
    _auth: AuthUser,
    Path(id): Path<String>,
) -> Result<impl IntoResponse, AppError> {
    let inspection = sqlx::query_as::<_, UnitInspection>("SELECT * FROM unit_inspections WHERE id = ?")
        .bind(&id)
        .fetch_optional(&pool)
        .await
        .map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .ok_or(err(StatusCode::NOT_FOUND, "单位检查单不存在"))?;

    let diffs = compute_diff(
        inspection.imported_record_json.as_deref(),
        inspection.online_record_json.as_deref(),
    );

    let response = build_detail_response(inspection, diffs);
    Ok(JsonResponse(response))
}

pub async fn create_inspection(
    State(pool): State<DbPool>,
    auth: AuthUser,
    Json(req): Json<CreateInspectionRequest>,
) -> Result<impl IntoResponse, AppError> {
    if auth.role != UserRole::Clerk {
        return Err(err(
            StatusCode::FORBIDDEN,
            "仅消防文员可创建单位检查单",
        ));
    }

    if DataCategory::from_str(&req.data_category).is_none() {
        return Err(err(StatusCode::BAD_REQUEST, "无效的数据类别"));
    }

    let now = Utc::now().to_rfc3339();
    let id = new_id();

    sqlx::query(
        r#"
        INSERT INTO unit_inspections (
            id, batch_no, unit_name, unit_address, unit_contact, unit_phone,
            inspection_type, import_source, status, data_category,
            imported_record_json, online_record_json,
            created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#,
    )
    .bind(&id)
    .bind(&req.batch_no)
    .bind(&req.unit_name)
    .bind(&req.unit_address)
    .bind(&req.unit_contact)
    .bind(&req.unit_phone)
    .bind(&req.inspection_type)
    .bind(&req.import_source)
    .bind(InspectionStatus::PendingSign.to_str())
    .bind(&req.data_category)
    .bind(&req.imported_record_json)
    .bind(&req.online_record_json)
    .bind(&auth.user_id)
    .bind(&now)
    .bind(&now)
    .execute(&pool)
    .await
    .map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    insert_audit_log(
        &pool,
        &id,
        &auth.user_id,
        &auth.username,
        &auth.role,
        "create",
        None,
        Some(InspectionStatus::PendingSign.to_str()),
        Some("创建单位检查单"),
    )
    .await;

    let inspection = sqlx::query_as::<_, UnitInspection>("SELECT * FROM unit_inspections WHERE id = ?")
        .bind(&id)
        .fetch_one(&pool)
        .await
        .map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let diffs = compute_diff(
        inspection.imported_record_json.as_deref(),
        inspection.online_record_json.as_deref(),
    );

    let response = build_detail_response(inspection, diffs);
    Ok((StatusCode::CREATED, JsonResponse(response)))
}

pub async fn update_inspection(
    State(pool): State<DbPool>,
    auth: AuthUser,
    Path(id): Path<String>,
    Json(req): Json<UpdateInspectionRequest>,
) -> Result<impl IntoResponse, AppError> {
    let _ = sqlx::query_as::<_, UnitInspection>("SELECT * FROM unit_inspections WHERE id = ?")
        .bind(&id)
        .fetch_optional(&pool)
        .await
        .map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .ok_or(err(StatusCode::NOT_FOUND, "单位检查单不存在"))?;

    let now = Utc::now().to_rfc3339();

    sqlx::query(
        r#"
        UPDATE unit_inspections SET
            batch_no = COALESCE(?, batch_no),
            unit_name = COALESCE(?, unit_name),
            unit_address = COALESCE(?, unit_address),
            unit_contact = COALESCE(?, unit_contact),
            unit_phone = COALESCE(?, unit_phone),
            inspection_type = COALESCE(?, inspection_type),
            import_source = COALESCE(?, import_source),
            data_category = COALESCE(?, data_category),
            evidence = COALESCE(?, evidence),
            exception_reason = COALESCE(?, exception_reason),
            correction_note = COALESCE(?, correction_note),
            imported_record_json = COALESCE(?, imported_record_json),
            online_record_json = COALESCE(?, online_record_json),
            updated_at = ?
        WHERE id = ?
        "#,
    )
    .bind(req.batch_no)
    .bind(req.unit_name)
    .bind(req.unit_address)
    .bind(req.unit_contact)
    .bind(req.unit_phone)
    .bind(req.inspection_type)
    .bind(req.import_source)
    .bind(req.data_category)
    .bind(req.evidence)
    .bind(req.exception_reason)
    .bind(req.correction_note)
    .bind(req.imported_record_json)
    .bind(req.online_record_json)
    .bind(&now)
    .bind(&id)
    .execute(&pool)
    .await
    .map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    insert_audit_log(
        &pool,
        &id,
        &auth.user_id,
        &auth.username,
        &auth.role,
        "update",
        None,
        None,
        Some("更新单位检查单信息"),
    )
    .await;

    let inspection = sqlx::query_as::<_, UnitInspection>("SELECT * FROM unit_inspections WHERE id = ?")
        .bind(&id)
        .fetch_one(&pool)
        .await
        .map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let diffs = compute_diff(
        inspection.imported_record_json.as_deref(),
        inspection.online_record_json.as_deref(),
    );

    let response = build_detail_response(inspection, diffs);
    Ok(JsonResponse(response))
}

pub async fn transition_status(
    State(pool): State<DbPool>,
    auth: AuthUser,
    Path(id): Path<String>,
    Json(req): Json<StatusTransitionRequest>,
) -> Result<impl IntoResponse, AppError> {
    let inspection = sqlx::query_as::<_, UnitInspection>("SELECT * FROM unit_inspections WHERE id = ?")
        .bind(&id)
        .fetch_optional(&pool)
        .await
        .map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .ok_or(err(StatusCode::NOT_FOUND, "单位检查单不存在"))?;

    let from_status = InspectionStatus::from_str(&inspection.status)
        .ok_or(err(StatusCode::BAD_REQUEST, "当前状态无效"))?;
    let to_status = InspectionStatus::from_str(&req.target_status)
        .ok_or(err(StatusCode::BAD_REQUEST, "目标状态无效"))?;

    validate_transition(&auth.role, &from_status, &to_status, &inspection, &auth.user_id)?;

    let now = Utc::now();
    let now_str = now.to_rfc3339();

    let submitted_at_s = inspection.submitted_at.map(|d| d.to_rfc3339());

    let (handled_by, reviewed_by, submitted_at, handled_at, reviewed_at): (
        Option<String>,
        Option<String>,
        Option<String>,
        Option<String>,
        Option<String>,
    ) = match (&auth.role, &from_status, &to_status) {
        (UserRole::Clerk, InspectionStatus::ExceptionReturn, InspectionStatus::PendingSign) => (
            None,
            None,
            Some(now_str.clone()),
            None,
            None,
        ),
        (UserRole::Clerk, _, InspectionStatus::PendingSign) => (
            inspection.handled_by.clone(),
            inspection.reviewed_by.clone(),
            Some(now_str.clone()),
            inspection.handled_at.map(|d| d.to_rfc3339()),
            inspection.reviewed_at.map(|d| d.to_rfc3339()),
        ),
        (UserRole::Supervisor, _, InspectionStatus::ExceptionReturn) => (
            Some(auth.user_id.clone()),
            inspection.reviewed_by.clone(),
            submitted_at_s,
            Some(now_str.clone()),
            inspection.reviewed_at.map(|d| d.to_rfc3339()),
        ),
        (UserRole::Supervisor, _, InspectionStatus::PendingSign) => (
            Some(auth.user_id.clone()),
            inspection.reviewed_by.clone(),
            submitted_at_s,
            Some(now_str.clone()),
            inspection.reviewed_at.map(|d| d.to_rfc3339()),
        ),
        (UserRole::StationChief, _, InspectionStatus::SignCompleted) => (
            inspection.handled_by.clone(),
            Some(auth.user_id.clone()),
            submitted_at_s,
            inspection.handled_at.map(|d| d.to_rfc3339()),
            Some(now_str.clone()),
        ),
        _ => (
            inspection.handled_by.clone(),
            inspection.reviewed_by.clone(),
            submitted_at_s,
            inspection.handled_at.map(|d| d.to_rfc3339()),
            inspection.reviewed_at.map(|d| d.to_rfc3339()),
        ),
    };

    sqlx::query(
        r#"
        UPDATE unit_inspections SET
            status = ?,
            evidence = COALESCE(?, evidence),
            exception_reason = COALESCE(?, exception_reason),
            correction_note = COALESCE(?, correction_note),
            handled_by = ?,
            reviewed_by = ?,
            submitted_at = COALESCE(?, submitted_at),
            handled_at = ?,
            reviewed_at = ?,
            updated_at = ?
        WHERE id = ?
        "#,
    )
    .bind(to_status.to_str())
    .bind(&req.evidence)
    .bind(&req.exception_reason)
    .bind(&req.correction_note)
    .bind(&handled_by)
    .bind(&reviewed_by)
    .bind(&submitted_at)
    .bind(&handled_at)
    .bind(&reviewed_at)
    .bind(&now)
    .bind(&id)
    .execute(&pool)
    .await
    .map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    insert_audit_log(
        &pool,
        &id,
        &auth.user_id,
        &auth.username,
        &auth.role,
        "status_change",
        Some(from_status.to_str()),
        Some(to_status.to_str()),
        req.remark.as_deref(),
    )
    .await;

    let inspection = sqlx::query_as::<_, UnitInspection>("SELECT * FROM unit_inspections WHERE id = ?")
        .bind(&id)
        .fetch_one(&pool)
        .await
        .map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let diffs = compute_diff(
        inspection.imported_record_json.as_deref(),
        inspection.online_record_json.as_deref(),
    );

    let response = build_detail_response(inspection, diffs);
    Ok(JsonResponse(response))
}

fn validate_transition(
    role: &UserRole,
    from: &InspectionStatus,
    to: &InspectionStatus,
    inspection: &UnitInspection,
    user_id: &str,
) -> Result<(), AppError> {
    match (role, from, to) {
        (UserRole::Clerk, InspectionStatus::PendingSign, InspectionStatus::PendingSign) => {
            if inspection.created_by != user_id {
                return Err(err(StatusCode::FORBIDDEN, "仅创建该检查单的文员可提交"));
            }
            if inspection.handled_by.is_some() {
                return Err(err(
                    StatusCode::FORBIDDEN,
                    "该检查单已进入监督员办理阶段，文员不可再次提交",
                ));
            }
            Ok(())
        }
        (UserRole::Clerk, InspectionStatus::ExceptionReturn, InspectionStatus::PendingSign) => {
            if inspection.created_by != user_id {
                return Err(err(StatusCode::FORBIDDEN, "仅创建该检查单的文员可补正重提"));
            }
            Ok(())
        }
        (UserRole::Supervisor, InspectionStatus::PendingSign, InspectionStatus::ExceptionReturn) => {
            if inspection.submitted_at.is_none() {
                return Err(err(
                    StatusCode::FORBIDDEN,
                    "文员尚未提交，监督员不可办理",
                ));
            }
            if inspection.reviewed_by.is_some() {
                return Err(err(
                    StatusCode::FORBIDDEN,
                    "该检查单已进入站点负责人复核阶段",
                ));
            }
            if let Some(h) = &inspection.handled_by {
                if h != user_id {
                    return Err(err(
                        StatusCode::FORBIDDEN,
                        "该检查单已由其他监督员办理",
                    ));
                }
            }
            Ok(())
        }
        (UserRole::Supervisor, InspectionStatus::PendingSign, InspectionStatus::PendingSign) => {
            if inspection.submitted_at.is_none() {
                return Err(err(
                    StatusCode::FORBIDDEN,
                    "文员尚未提交，监督员不可办理",
                ));
            }
            if inspection.reviewed_by.is_some() {
                return Err(err(
                    StatusCode::FORBIDDEN,
                    "该检查单已进入站点负责人复核阶段",
                ));
            }
            if let Some(h) = &inspection.handled_by {
                if h != user_id {
                    return Err(err(
                        StatusCode::FORBIDDEN,
                        "该检查单已由其他监督员办理",
                    ));
                }
            }
            Ok(())
        }
        (UserRole::StationChief, InspectionStatus::PendingSign, InspectionStatus::SignCompleted) => {
            if inspection.handled_by.is_none() || inspection.handled_at.is_none() {
                return Err(err(
                    StatusCode::FORBIDDEN,
                    "监督员尚未核验通过，站点负责人不可确认",
                ));
            }
            if let Some(r) = &inspection.reviewed_by {
                if r != user_id {
                    return Err(err(
                        StatusCode::FORBIDDEN,
                        "该检查单已由其他站点负责人确认",
                    ));
                }
            }
            Ok(())
        }
        _ => Err(err(
            StatusCode::FORBIDDEN,
            format!(
                "无权从 {} 转为 {}",
                from.display_name(),
                to.display_name()
            ),
        )),
    }
}

pub async fn list_audit_logs(
    State(pool): State<DbPool>,
    _auth: AuthUser,
    Path(id): Path<String>,
) -> Result<impl IntoResponse, AppError> {
    let logs = sqlx::query_as::<_, AuditLog>(
        "SELECT * FROM audit_logs WHERE inspection_id = ? ORDER BY created_at DESC",
    )
    .bind(&id)
    .fetch_all(&pool)
    .await
    .map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    Ok(JsonResponse(logs))
}

pub async fn get_statistics(
    State(pool): State<DbPool>,
    _auth: AuthUser,
) -> Result<impl IntoResponse, AppError> {
    let total: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM unit_inspections")
        .fetch_one(&pool)
        .await
        .map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let pending_sign: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM unit_inspections WHERE status = ?",
    )
    .bind(InspectionStatus::PendingSign.to_str())
    .fetch_one(&pool)
    .await
    .map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let exception_return: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM unit_inspections WHERE status = ?",
    )
    .bind(InspectionStatus::ExceptionReturn.to_str())
    .fetch_one(&pool)
    .await
    .map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let sign_completed: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM unit_inspections WHERE status = ?",
    )
    .bind(InspectionStatus::SignCompleted.to_str())
    .fetch_one(&pool)
    .await
    .map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let cats = vec![
        DataCategory::Smooth,
        DataCategory::MissingMaterial,
        DataCategory::Timeout,
        DataCategory::ReturnCorrection,
        DataCategory::StatusConflict,
    ];
    let mut hm = std::collections::HashMap::new();
    for cat in cats {
        let count: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM unit_inspections WHERE data_category = ?",
        )
        .bind(cat.to_str())
        .fetch_one(&pool)
        .await
        .map_err(|e| err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        hm.insert(cat.display_name().to_string(), count);
    }

    Ok(JsonResponse(InspectionStatistics {
        total,
        pending_sign,
        exception_return,
        sign_completed,
        by_category: hm,
    }))
}

async fn insert_audit_log(
    pool: &DbPool,
    inspection_id: &str,
    user_id: &str,
    user_name: &str,
    user_role: &UserRole,
    action: &str,
    from_status: Option<&str>,
    to_status: Option<&str>,
    remark: Option<&str>,
) {
    let id = new_id();
    let now = Utc::now().to_rfc3339();
    let _ = sqlx::query(
        r#"
        INSERT INTO audit_logs (
            id, inspection_id, user_id, user_name, user_role, action, from_status, to_status, remark, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#,
    )
    .bind(&id)
    .bind(inspection_id)
    .bind(user_id)
    .bind(user_name)
    .bind(user_role.to_str())
    .bind(action)
    .bind(from_status)
    .bind(to_status)
    .bind(remark)
    .bind(&now)
    .execute(pool)
    .await;
}
