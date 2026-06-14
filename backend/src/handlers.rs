use std::sync::Arc;
use axum::{
    extract::{Path, Query, State},
    response::IntoResponse,
    Json,
};
use std::sync::Mutex;
use rusqlite::params;
use serde_json::json;
use uuid::Uuid;
use chrono::Utc;

use crate::db::*;
use crate::error::{AppError, Result};
use crate::middleware::*;
use crate::models::*;

pub type AppState = Arc<Mutex<rusqlite::Connection>>;

fn ok<T: serde::Serialize>(data: T, message: &str) -> impl IntoResponse {
    Json(json!({
        "success": true,
        "message": message,
        "data": data,
        "error_type": null as Option<String>
    }))
}

pub async fn health_check() -> impl IntoResponse {
    ok(json!({"status": "ok", "time": Utc::now().to_rfc3339()}), "服务运行正常")
}

pub async fn list_media_plans(
    State(state): State<AppState>,
    Query(query): Query<ListQueryParams>,
) -> Result<impl IntoResponse> {
    let conn = state.lock().unwrap();
    let page = query.page.unwrap_or(1).max(1);
    let page_size = query.page_size.unwrap_or(20).min(100);
    let offset = (page - 1) * page_size;

    let mut conditions: Vec<String> = Vec::new();
    let mut sql_params: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();
    let mut param_index = 1;

    if let Some(status) = &query.status {
        let parts: Vec<&str> = status.split(',').collect();
        let placeholders: Vec<String> = parts.iter().map(|_| {
            let idx = param_index;
            param_index += 1;
            format!("?{}", idx)
        }).collect();
        conditions.push(format!("status IN ({})", placeholders.join(",")));
        for p in parts {
            sql_params.push(Box::new(p.to_string()));
        }
    }

    if let Some(user_id) = &query.user_id {
        conditions.push(format!("current_handler = ?{}", param_index));
        param_index += 1;
        sql_params.push(Box::new(user_id.to_string()));
    }

    if let Some(role) = &query.role {
        conditions.push(format!("current_handler_role = ?{}", param_index));
        param_index += 1;
        sql_params.push(Box::new(role.to_string()));
    }

    if let Some(keyword) = &query.keyword {
        if !keyword.trim().is_empty() {
            let kw = format!("%{}%", keyword.trim());
            conditions.push(format!(
                "(plan_no LIKE ?{0} OR campaign_name LIKE ?{0} OR brand_name LIKE ?{0})",
                param_index
            ));
            sql_params.push(Box::new(kw));
        }
    }

    if let Some(client_name) = &query.client_name {
        if !client_name.trim().is_empty() {
            conditions.push(format!("client_name = ?{}", param_index));
            param_index += 1;
            sql_params.push(Box::new(client_name.trim().to_string()));
        }
    }

    let where_clause = if conditions.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", conditions.join(" AND "))
    };

    let count_sql = format!(
        "SELECT COUNT(*) FROM media_plans {}",
        where_clause
    );
    let count_refs: Vec<&dyn rusqlite::ToSql> = sql_params.iter().map(|b| b.as_ref()).collect();
    let total: u64 = conn.query_row(&count_sql, count_refs.as_slice(), |row| row.get(0))?;

    let list_sql = format!(
        "SELECT * FROM media_plans {} ORDER BY updated_at DESC LIMIT ?{} OFFSET ?{}",
        where_clause,
        param_index,
        param_index + 1
    );
    let p_refs: Vec<&dyn rusqlite::ToSql> = {
        let mut all: Vec<&dyn rusqlite::ToSql> = sql_params.iter().map(|b| b.as_ref()).collect();
        all.push(&page_size);
        all.push(&offset);
        all
    };

    let mut stmt = conn.prepare(&list_sql)?;
    let items: Vec<MediaPlan> = stmt
        .query_map(p_refs.as_slice(), row_to_media_plan)?
        .filter_map(|r| r.ok())
        .collect();

    let total_pages = (total as f64 / page_size as f64).ceil() as u32;

    let stats_sql = "SELECT status, COUNT(*) as cnt FROM media_plans GROUP BY status";
    let mut stats_stmt = conn.prepare(stats_sql)?;
    let mut stats_rows = stats_stmt.query([])?;
    let mut statistics = Statistics {
        total,
        draft: 0,
        pending_correction: 0,
        under_review: 0,
        completed: 0,
        overdue: 0,
        my_queue: 0,
    };
    while let Some(row) = stats_rows.next()? {
        let s: String = row.get(0)?;
        let c: u64 = row.get(1)?;
        match s.as_str() {
            "draft" => statistics.draft = c,
            "pending_correction" => statistics.pending_correction = c,
            "under_review" => statistics.under_review = c,
            "completed" => statistics.completed = c,
            "overdue" => statistics.overdue = c,
            _ => {}
        }
    }

    if let Some(uid) = &query.user_id {
        let my_sql = "SELECT COUNT(*) FROM media_plans WHERE current_handler = ?1";
        statistics.my_queue = conn.query_row(my_sql, params![uid], |row| row.get(0))?;
    }

    Ok(ok(
        json!({
            "items": items,
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": total_pages,
            "statistics": statistics
        }),
        "查询成功"
    ))
}

pub async fn create_media_plan(
    State(state): State<AppState>,
    Json(req): Json<CreateMediaPlanRequest>,
) -> Result<impl IntoResponse> {
    let conn = state.lock().unwrap();

    let role = validate_role(&req.operator_role)?;
    if !matches!(role, Role::Registrant) {
        return Err(AppError::Permission("只有媒介计划登记员可以创建计划单".to_string()));
    }

    if req.plan_no.trim().is_empty() {
        return Err(AppError::Validation("媒介计划单编号不能为空".to_string()));
    }
    if req.client_name.trim().is_empty() {
        return Err(AppError::Validation("客户名称不能为空".to_string()));
    }
    if req.campaign_name.trim().is_empty() {
        return Err(AppError::Validation("活动名称不能为空".to_string()));
    }

    if let Some(_) = get_media_plan_by_no(&conn, &req.plan_no)? {
        return Err(AppError::Duplicate(format!(
            "计划单编号[{}]已存在，请勿重复创建", req.plan_no
        )));
    }

    let now = Utc::now().to_rfc3339();
    let plan_id = Uuid::new_v4().to_string();

    conn.execute(
        "INSERT INTO media_plans (
            id, plan_no, client_name, brand_name, campaign_name, media_channels,
            budget, plan_date, status, version, current_handler, current_handler_role,
            registrant_id, registrant_name, time_limit, remark, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)",
        params![
            plan_id,
            req.plan_no.trim(),
            req.client_name.trim(),
            req.brand_name.trim(),
            req.campaign_name.trim(),
            req.media_channels.trim(),
            req.budget,
            req.plan_date,
            "draft",
            1,
            req.operator_id,
            role.as_str(),
            req.operator_id,
            req.operator_name,
            req.time_limit.as_deref(),
            req.remark.as_deref(),
            now,
            now
        ],
    )?;

    let proc_record = create_processing_record(
        &plan_id, "create",
        &req.operator_id, &req.operator_name, &req.operator_role,
        "", "draft", 1, None, None, None
    );
    insert_processing_record(&conn, &proc_record)?;

    let audit_note = create_audit_note(
        &plan_id, &req.operator_id, &req.operator_name, &req.operator_role,
        "create",
        format!("创建媒介计划单：{}", req.plan_no),
        None
    );
    insert_audit_note(&conn, &audit_note)?;

    let plan = get_media_plan(&conn, &plan_id)?
        .ok_or_else(|| AppError::NotFound("计划单创建失败".to_string()))?;

    Ok(ok(plan, "媒介计划单创建成功"))
}

pub async fn get_media_plan(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<impl IntoResponse> {
    let conn = state.lock().unwrap();

    let plan = get_media_plan(&conn, &id)?
        .ok_or_else(|| AppError::NotFound(format!("媒介计划单不存在: {}", id)))?;

    let mut att_stmt = conn.prepare(
        "SELECT * FROM attachments WHERE plan_id = ?1 ORDER BY uploaded_at DESC"
    )?;
    let attachments: Vec<Attachment> = att_stmt
        .query_map(params![id], |row| {
            Ok(Attachment {
                id: row.get(0)?,
                plan_id: row.get(1)?,
                file_name: row.get(2)?,
                file_type: row.get(3)?,
                file_size: row.get(4)?,
                evidence_description: row.get(5)?,
                uploaded_by: row.get(6)?,
                uploaded_at: row.get(7)?,
            })
        })?
        .filter_map(|r| r.ok())
        .collect();

    let mut proc_stmt = conn.prepare(
        "SELECT * FROM processing_records WHERE plan_id = ?1 ORDER BY processed_at DESC"
    )?;
    let processing_records: Vec<ProcessingRecord> = proc_stmt
        .query_map(params![id], |row| {
            Ok(ProcessingRecord {
                id: row.get(0)?,
                plan_id: row.get(1)?,
                action: row.get(2)?,
                action_display: row.get(3)?,
                operator_id: row.get(4)?,
                operator_name: row.get(5)?,
                operator_role: row.get(6)?,
                from_status: row.get(7)?,
                to_status: row.get(8)?,
                version: row.get(9)?,
                correction_reason: row.get(10)?,
                reject_opinion: row.get(11)?,
                remark: row.get(12)?,
                processed_at: row.get(13)?,
            })
        })?
        .filter_map(|r| r.ok())
        .collect();

    let mut exc_stmt = conn.prepare(
        "SELECT * FROM exception_records WHERE plan_id = ?1 ORDER BY created_at DESC"
    )?;
    let exceptions: Vec<ExceptionRecord> = exc_stmt
        .query_map(params![id], |row| {
            Ok(ExceptionRecord {
                id: row.get(0)?,
                plan_id: row.get(1)?,
                batch_id: row.get(2)?,
                exception_type: row.get(3)?,
                exception_type_display: row.get(4)?,
                description: row.get(5)?,
                operator_id: row.get(6)?,
                operator_name: row.get(7)?,
                resolved: row.get::<_, i32>(8)? != 0,
                created_at: row.get(9)?,
                resolved_at: row.get(10)?,
            })
        })?
        .filter_map(|r| r.ok())
        .collect();

    let mut audit_stmt = conn.prepare(
        "SELECT * FROM audit_notes WHERE plan_id = ?1 ORDER BY created_at DESC"
    )?;
    let audit_notes: Vec<AuditNote> = audit_stmt
        .query_map(params![id], |row| {
            Ok(AuditNote {
                id: row.get(0)?,
                plan_id: row.get(1)?,
                operator_id: row.get(2)?,
                operator_name: row.get(3)?,
                operator_role: row.get(4)?,
                note_type: row.get(5)?,
                content: row.get(6)?,
                exception_type: row.get(7)?,
                created_at: row.get(8)?,
            })
        })?
        .filter_map(|r| r.ok())
        .collect();

    Ok(ok(
        json!({
            "plan": plan,
            "attachments": attachments,
            "processing_records": processing_records,
            "audit_notes": audit_notes,
            "exceptions": exceptions
        }),
        "查询成功"
    ))
}

pub async fn update_media_plan(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(req): Json<CreateMediaPlanRequest>,
) -> Result<impl IntoResponse> {
    let conn = state.lock().unwrap();
    let role = validate_role(&req.operator_role)?;

    if !matches!(role, Role::Registrant) {
        return Err(AppError::Permission("只有媒介计划登记员可以编辑计划单".to_string()));
    }

    let plan = get_media_plan(&conn, &id)?
        .ok_or_else(|| AppError::NotFound(format!("计划单不存在: {}", id)))?;

    if !matches!(
        PlanStatus::from_str(&plan.status),
        Some(PlanStatus::Draft) | Some(PlanStatus::PendingCorrection)
    ) {
        return Err(AppError::StatusConflict(format!(
            "当前状态[{}]不允许编辑",
            PlanStatus::from_str(&plan.status).unwrap().display_name()
        )));
    }

    if plan.current_handler != req.operator_id {
        return Err(AppError::Permission("您不是当前处理人，无法编辑".to_string()));
    }

    let now = Utc::now().to_rfc3339();

    conn.execute(
        "UPDATE media_plans SET
            plan_no = ?1, client_name = ?2, brand_name = ?3,
            campaign_name = ?4, media_channels = ?5, budget = ?6,
            plan_date = ?7, time_limit = ?8, remark = ?9, updated_at = ?10
        WHERE id = ?11",
        params![
            req.plan_no.trim(),
            req.client_name.trim(),
            req.brand_name.trim(),
            req.campaign_name.trim(),
            req.media_channels.trim(),
            req.budget,
            req.plan_date,
            req.time_limit.as_deref(),
            req.remark.as_deref(),
            now,
            id
        ],
    )?;

    let updated = get_media_plan(&conn, &id)?
        .ok_or_else(|| AppError::NotFound("更新失败".to_string()))?;

    Ok(ok(updated, "计划单更新成功"))
}

pub async fn process_media_plan(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(req): Json<ProcessMediaPlanRequest>,
) -> Result<impl IntoResponse> {
    let mut conn = state.lock().unwrap();
    let operator_role = validate_role(&req.operator_role)?;

    let tx = conn.transaction()?;

    let plan: MediaPlan = {
        let mut stmt = tx.prepare("SELECT * FROM media_plans WHERE id = ?1")?;
        stmt.query_row(params![id], row_to_media_plan)
            .map_err(|_| AppError::NotFound(format!("计划单不存在: {}", id)))?
    };

    let current_status = PlanStatus::from_str(&plan.status)
        .ok_or_else(|| AppError::StatusConflict(format!("未知状态: {}", plan.status)))?;

    validate_permission_for_action(&plan, &operator_role, &req.operator_id, &req.action)?;
    validate_version(&plan, req.version)?;
    check_time_limit(&plan.time_limit)?;
    validate_batch_action_prerequisites(&req.correction_reason, &req.reject_opinion, &req.action)?;

    let has_evidence = req.evidence_descriptions.as_ref().map_or(false, |v| !v.is_empty())
        || req.evidence_ids.as_ref().map_or(false, |v| !v.is_empty());
    validate_evidence(&req.action, has_evidence, plan.evidence_required)?;

    let next_status = get_next_status(&current_status, &req.action)?;

    let now = Utc::now().to_rfc3339();
    let new_version = plan.version + 1;

    let target = compute_transition_target(
        &plan,
        &req.operator_id,
        &req.operator_name,
        &operator_role,
        &req.action
    );
    let next_handler_id = target.handler_id;
    let next_handler_role = target.handler_role;
    let auditor_id = target.auditor_id;
    let auditor_name = target.auditor_name;
    let reviewer_id = target.reviewer_id;
    let reviewer_name = target.reviewer_name;

    let correction_reason = req.correction_reason.clone();
    let reject_opinion = req.reject_opinion.clone();

    let update_count = tx.execute(
        "UPDATE media_plans SET
            status = ?1, version = ?2, current_handler = ?3, current_handler_role = ?4,
            auditor_id = ?5, auditor_name = ?6, reviewer_id = ?7, reviewer_name = ?8,
            correction_reason = ?9, reject_opinion = ?10, updated_at = ?11
        WHERE id = ?12 AND version = ?13",
        params![
            next_status.as_str(),
            new_version,
            next_handler_id,
            next_handler_role,
            auditor_id.as_deref(),
            auditor_name.as_deref(),
            reviewer_id.as_deref(),
            reviewer_name.as_deref(),
            correction_reason.as_deref(),
            reject_opinion.as_deref(),
            now,
            id,
            req.version
        ],
    )?;
    if update_count == 0 {
        drop(tx);
        return Err(AppError::VersionConflict(
            format!("版本冲突，提交v{}与当前不一致，请刷新后重试", req.version)
        ));
    }

    if let Some(evidence_descs) = req.evidence_descriptions.clone() {
        for (idx, desc) in evidence_descs.iter().enumerate() {
            if !desc.trim().is_empty() {
                let att_id = Uuid::new_v4().to_string();
                let fname = format!("证据说明_{}.txt", idx + 1);
                tx.execute(
                    "INSERT INTO attachments (
                        id, plan_id, file_name, file_type, file_size,
                        evidence_description, uploaded_by, uploaded_at
                    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                    params![
                        att_id, id, fname, "text/plain",
                        desc.len() as i64, desc, req.operator_id, now
                    ],
                )?;
            }
        }
    }

    let proc_record = create_processing_record(
        &id, &req.action,
        &req.operator_id, &req.operator_name, &req.operator_role,
        &plan.status, next_status.as_str(), new_version,
        correction_reason.clone(), reject_opinion.clone(),
        req.remark.clone()
    );

    tx.execute(
        "INSERT INTO processing_records (
            id, plan_id, action, action_display, operator_id, operator_name, operator_role,
            from_status, to_status, version, correction_reason, reject_opinion, remark, processed_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
        params![
            proc_record.id, proc_record.plan_id, proc_record.action, proc_record.action_display,
            proc_record.operator_id, proc_record.operator_name, proc_record.operator_role,
            proc_record.from_status, proc_record.to_status, proc_record.version,
            proc_record.correction_reason, proc_record.reject_opinion,
            proc_record.remark, proc_record.processed_at
        ],
    )?;

    let note_content = format!(
        "{}，由[{}]执行，状态从[{}]变为[{}]{}",
        proc_record.action_display,
        proc_record.operator_name,
        PlanStatus::from_str(&proc_record.from_status).map(|s| s.display_name()).unwrap_or(&proc_record.from_status),
        PlanStatus::from_str(&proc_record.to_status).map(|s| s.display_name()).unwrap_or(&proc_record.to_status),
        req.remark.as_ref().map(|r| format!("，备注：{}", r)).unwrap_or_default()
    );
    let audit_note = create_audit_note(
        &id, &req.operator_id, &req.operator_name, &req.operator_role,
        "process", note_content, None
    );

    tx.execute(
        "INSERT INTO audit_notes (
            id, plan_id, operator_id, operator_name, operator_role, note_type, content, exception_type, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            audit_note.id, audit_note.plan_id, audit_note.operator_id, audit_note.operator_name,
            audit_note.operator_role, audit_note.note_type, audit_note.content,
            audit_note.exception_type, audit_note.created_at
        ],
    )?;

    tx.commit()?;

    let final_plan: MediaPlan = {
        let mut stmt = conn.prepare("SELECT * FROM media_plans WHERE id = ?1")?;
        stmt.query_row(params![id], row_to_media_plan)?
    };

    Ok(ok(
        json!({
            "plan": final_plan,
            "action": req.action,
            "action_display": get_action_display(&req.action),
            "version_incremented": true
        }),
        format!("{}成功", get_action_display(&req.action))
    ))
}

pub async fn get_audit_trail(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<impl IntoResponse> {
    let conn = state.lock().unwrap();

    let _ = get_media_plan(&conn, &id)?
        .ok_or_else(|| AppError::NotFound(format!("计划单不存在: {}", id)))?;

    let mut audit_stmt = conn.prepare(
        "SELECT * FROM audit_notes WHERE plan_id = ?1 ORDER BY created_at DESC"
    )?;
    let audit_notes: Vec<AuditNote> = audit_stmt
        .query_map(params![id], |row| {
            Ok(AuditNote {
                id: row.get(0)?,
                plan_id: row.get(1)?,
                operator_id: row.get(2)?,
                operator_name: row.get(3)?,
                operator_role: row.get(4)?,
                note_type: row.get(5)?,
                content: row.get(6)?,
                exception_type: row.get(7)?,
                created_at: row.get(8)?,
            })
        })?
        .filter_map(|r| r.ok())
        .collect();

    let mut proc_stmt = conn.prepare(
        "SELECT * FROM processing_records WHERE plan_id = ?1 ORDER BY processed_at DESC"
    )?;
    let processing_records: Vec<ProcessingRecord> = proc_stmt
        .query_map(params![id], |row| {
            Ok(ProcessingRecord {
                id: row.get(0)?,
                plan_id: row.get(1)?,
                action: row.get(2)?,
                action_display: row.get(3)?,
                operator_id: row.get(4)?,
                operator_name: row.get(5)?,
                operator_role: row.get(6)?,
                from_status: row.get(7)?,
                to_status: row.get(8)?,
                version: row.get(9)?,
                correction_reason: row.get(10)?,
                reject_opinion: row.get(11)?,
                remark: row.get(12)?,
                processed_at: row.get(13)?,
            })
        })?
        .filter_map(|r| r.ok())
        .collect();

    Ok(ok(
        json!({
            "audit_notes": audit_notes,
            "processing_records": processing_records
        }),
        "审计轨迹查询成功"
    ))
}

pub async fn batch_import(
    State(state): State<AppState>,
    Json(req): Json<BatchImportRequest>,
) -> Result<impl IntoResponse> {
    let mut conn = state.lock().unwrap();
    let operator_role = validate_role(&req.operator_role)?;

    if !matches!(operator_role, Role::Registrant) {
        return Err(AppError::Permission("只有媒介计划登记员可以批量导入".to_string()));
    }

    let tx = conn.transaction()?;
    let now = Utc::now().to_rfc3339();

    let batch_id = Uuid::new_v4().to_string();
    let batch_no = format!("BATCH{}{:06}",
        chrono::Local::now().format("%Y%m%d"),
        rand_like()
    );

    let total_count = req.items.len() as i32;
    let mut success_count = 0i32;
    let mut fail_count = 0i32;
    let mut import_results: Vec<ImportRecord> = Vec::new();

    for (idx, item) in req.items.iter().enumerate() {
        let row_no = (idx + 1) as i32;
        let mut error_message: Option<String> = None;
        let mut is_duplicate = false;
        let mut is_conflict = false;
        let mut success = true;
        let mut plan_id: Option<String> = None;
        let mut wrote_proc_record = false;

        if item.plan_no.trim().is_empty() {
            success = false;
            error_message = Some("计划单编号不能为空".to_string());
        } else if item.client_name.trim().is_empty() {
            success = false;
            error_message = Some("客户名称不能为空".to_string());
        } else if item.campaign_name.trim().is_empty() {
            success = false;
            error_message = Some("活动名称不能为空".to_string());
        }

        if success {
            let exists: Option<String> = {
                let mut stmt = tx.prepare("SELECT id FROM media_plans WHERE plan_no = ?1")?;
                stmt.query_row(params![item.plan_no.trim()], |row| row.get::<_, String>(0))
                    .optional()?
            };

            if let Some(existing_id) = exists {
                is_duplicate = true;
                if !req.allow_overwrite {
                    success = false;
                    is_conflict = true;
                    error_message = Some(format!(
                        "计划单编号[{}]已存在且未启用覆盖模式（ID:{}）",
                        item.plan_no, existing_id
                    ));
                    let ex = create_exception_record(
                        Some(&existing_id), Some(&batch_id), &ExceptionType::Duplicate,
                        format!("批量导入时计划单[{}]重复，拦截覆盖请求", item.plan_no),
                        &req.operator_id, &req.operator_name
                    );
                    tx.execute(
                        "INSERT INTO exception_records VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)",
                        params![
                            ex.id, ex.plan_id, ex.batch_id, ex.exception_type, ex.exception_type_display,
                            ex.description, ex.operator_id, ex.operator_name,
                            ex.resolved as i32, ex.created_at, ex.resolved_at
                        ],
                    )?;
                } else {
                    plan_id = Some(existing_id.clone());
                    let (original_status, original_version): (String, i32) = {
                        let mut stmt = tx.prepare(
                            "SELECT status, version FROM media_plans WHERE id = ?1"
                        )?;
                        stmt.query_row(params![existing_id], |r| {
                            Ok((r.get::<_, String>(0)?, r.get::<_, i32>(1)?))
                        })?
                    };
                    tx.execute(
                        "UPDATE media_plans SET
                            client_name = ?1, brand_name = ?2, campaign_name = ?3,
                            media_channels = ?4, budget = ?5, plan_date = ?6,
                            time_limit = ?7, remark = ?8, updated_at = ?9,
                            version = version + 1
                        WHERE id = ?10",
                        params![
                            item.client_name.trim(),
                            item.brand_name.trim(),
                            item.campaign_name.trim(),
                            item.media_channels.trim(),
                            item.budget,
                            item.plan_date,
                            item.time_limit.as_deref(),
                            item.remark.as_deref(),
                            now,
                            existing_id
                        ],
                    )?;
                    let proc_ov = create_processing_record(
                        &existing_id, "import_overwrite",
                        &req.operator_id, &req.operator_name, operator_role.as_str(),
                        &original_status, &original_status, original_version + 1, None, None,
                        Some(format!("批量导入-覆盖更新（原v{}→v{}），批次号：{}", original_version, original_version + 1, batch_no))
                    );
                    tx.execute(
                        "INSERT INTO processing_records VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14)",
                        params![
                            proc_ov.id, proc_ov.plan_id, proc_ov.action, proc_ov.action_display,
                            proc_ov.operator_id, proc_ov.operator_name, proc_ov.operator_role,
                            proc_ov.from_status, proc_ov.to_status, proc_ov.version,
                            proc_ov.correction_reason, proc_ov.reject_opinion,
                            proc_ov.remark, proc_ov.processed_at
                        ],
                    )?;
                    wrote_proc_record = true;
                    let audit_ov = create_audit_note(
                        &existing_id, &req.operator_id, &req.operator_name, operator_role.as_str(),
                        "batch_import",
                        format!(
                            "批量导入覆盖更新（批次{}，原v{}→v{}）：客户={}，品牌={}，活动={}，原状态={}",
                            batch_no, original_version, original_version + 1,
                            item.client_name, item.brand_name, item.campaign_name, original_status
                        ),
                        None
                    );
                    tx.execute(
                        "INSERT INTO audit_notes VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
                        params![
                            audit_ov.id, audit_ov.plan_id, audit_ov.operator_id, audit_ov.operator_name,
                            audit_ov.operator_role, audit_ov.note_type, audit_ov.content,
                            audit_ov.exception_type, audit_ov.created_at
                        ],
                    )?;
                }
            } else {
                let pid = Uuid::new_v4().to_string();
                plan_id = Some(pid.clone());
                tx.execute(
                    "INSERT INTO media_plans (
                        id, plan_no, client_name, brand_name, campaign_name, media_channels,
                        budget, plan_date, status, version, current_handler, current_handler_role,
                        registrant_id, registrant_name, time_limit, remark, created_at, updated_at
                    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)",
                    params![
                        pid,
                        item.plan_no.trim(),
                        item.client_name.trim(),
                        item.brand_name.trim(),
                        item.campaign_name.trim(),
                        item.media_channels.trim(),
                        item.budget,
                        item.plan_date,
                        "draft",
                        1,
                        req.operator_id,
                        operator_role.as_str(),
                        req.operator_id,
                        req.operator_name,
                        item.time_limit.as_deref(),
                        item.remark.as_deref(),
                        now, now
                    ],
                )?;
            }
        }

        if success {
            success_count += 1;
            if let Some(ref pid) = plan_id {
                if !wrote_proc_record {
                    let proc = create_processing_record(
                        pid, "import",
                        &req.operator_id, &req.operator_name, operator_role.as_str(),
                        "", "draft", 1, None, None,
                        Some(format!("批量导入，批次号：{}", batch_no))
                    );
                    tx.execute(
                        "INSERT INTO processing_records VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14)",
                        params![
                            proc.id, proc.plan_id, proc.action, proc.action_display,
                            proc.operator_id, proc.operator_name, proc.operator_role,
                            proc.from_status, proc.to_status, proc.version,
                            proc.correction_reason, proc.reject_opinion,
                            proc.remark, proc.processed_at
                        ],
                    )?;
                    let audit_ind = create_audit_note(
                        pid, &req.operator_id, &req.operator_name, operator_role.as_str(),
                        "import",
                        format!(
                            "批量导入单条（批次{}）：编号={}，客户={}，品牌={}",
                            batch_no, item.plan_no, item.client_name, item.brand_name
                        ),
                        None
                    );
                    tx.execute(
                        "INSERT INTO audit_notes VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
                        params![
                            audit_ind.id, audit_ind.plan_id, audit_ind.operator_id, audit_ind.operator_name,
                            audit_ind.operator_role, audit_ind.note_type, audit_ind.content,
                            audit_ind.exception_type, audit_ind.created_at
                        ],
                    )?;
                }
            }
        } else {
            fail_count += 1;
        }

        let import_rec = ImportRecord {
            id: Uuid::new_v4().to_string(),
            batch_id: batch_id.clone(),
            row_no,
            plan_no: item.plan_no.clone(),
            success,
            error_message,
            is_duplicate,
            is_conflict,
            plan_id,
        };
        tx.execute(
            "INSERT INTO import_records VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
            params![
                import_rec.id, import_rec.batch_id, import_rec.row_no, import_rec.plan_no,
                import_rec.success as i32, import_rec.error_message,
                import_rec.is_duplicate as i32, import_rec.is_conflict as i32, import_rec.plan_id
            ],
        )?;
        import_results.push(import_rec);
    }

    let batch = ImportBatch {
        id: batch_id.clone(),
        batch_no: batch_no.clone(),
        source: req.source.clone(),
        total_count,
        success_count,
        fail_count,
        import_by: req.operator_id.clone(),
        import_by_name: req.operator_name.clone(),
        created_at: now.clone(),
    };
    tx.execute(
        "INSERT INTO import_batches VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
        params![
            batch.id, batch.batch_no, batch.source, batch.total_count,
            batch.success_count, batch.fail_count,
            batch.import_by, batch.import_by_name, batch.created_at
        ],
    )?;

    let audit_note = create_audit_note(
        &batch_id, &req.operator_id, &req.operator_name, &req.operator_role,
        "batch_import",
        format!(
            "批量导入批次[{}]，来源：{}，共{}条，成功{}条，失败{}条",
            batch_no, req.source, total_count, success_count, fail_count
        ),
        None
    );
    tx.execute(
        "INSERT INTO audit_notes VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
        params![
            audit_note.id, audit_note.plan_id, audit_note.operator_id, audit_note.operator_name,
            audit_note.operator_role, audit_note.note_type, audit_note.content,
            audit_note.exception_type, audit_note.created_at
        ],
    )?;

    tx.commit()?;

    Ok(ok(
        json!({
            "batch": {
                "id": batch_id,
                "batch_no": batch_no,
                "source": req.source,
                "total_count": total_count,
                "success_count": success_count,
                "fail_count": fail_count,
                "created_at": now
            },
            "results": import_results
        }),
        format!("批量导入完成：成功{}条，失败{}条", success_count, fail_count)
    ))
}

pub async fn batch_process(
    State(state): State<AppState>,
    Json(req): Json<BatchProcessRequest>,
) -> Result<impl IntoResponse> {
    let conn = state.lock().unwrap();
    let operator_role = validate_role(&req.operator_role)?;
    let now = Utc::now().to_rfc3339();

    let batch_id = Uuid::new_v4().to_string();
    let batch_no = format!("BATCH{}{:06}",
        chrono::Local::now().format("%Y%m%d"),
        rand_like()
    );

    let mut results: Vec<BatchProcessResultItem> = Vec::new();
    let mut plan_no_cache: std::collections::HashMap<String, String> = std::collections::HashMap::new();

    for item in &req.items {
        let (success, error_message, error_type, new_status) =
            process_single_plan(&conn, item, &req, &operator_role, &batch_id);

        let plan_no = if let Some(cached) = plan_no_cache.get(&item.plan_id) {
            cached.clone()
        } else if let Ok(Some(p)) = get_media_plan_ref(&conn, &item.plan_id) {
            let n = p.plan_no.clone();
            plan_no_cache.insert(item.plan_id.clone(), n.clone());
            n
        } else {
            format!("(未知:{})", item.plan_id)
        };

        results.push(BatchProcessResultItem {
            plan_id: item.plan_id.clone(),
            plan_no,
            success,
            error_message,
            error_type,
            new_status,
        });
    }

    let success_count = results.iter().filter(|r| r.success).count();
    let fail_count = results.len() - success_count;

    let audit_note = create_audit_note(
        &batch_id, &req.operator_id, &req.operator_name, &req.operator_role,
        "batch_process",
        format!(
            "批量处理批次[{}]，共{}条，成功{}条，失败{}条",
            batch_no, results.len(), success_count, fail_count
        ),
        None
    );
    insert_audit_note(&conn, &audit_note)?;

    Ok(ok(
        json!({
            "batch_id": batch_id,
            "batch_no": batch_no,
            "total_count": results.len(),
            "success_count": success_count,
            "fail_count": fail_count,
            "created_at": now,
            "results": results
        }),
        format!("批量处理完成：成功{}条，失败{}条", success_count, fail_count)
    ))
}

fn process_single_plan(
    conn: &rusqlite::Connection,
    item: &BatchProcessItem,
    req: &BatchProcessRequest,
    operator_role: &Role,
    batch_id: &str,
) -> (bool, Option<String>, Option<String>, Option<String>) {
    let plan = match get_media_plan_ref(conn, &item.plan_id) {
        Ok(Some(p)) => p,
        Ok(None) => {
            return (false, Some(format!("计划单[{}]不存在", item.plan_id)),
                Some("not_found".to_string()), None);
        }
        Err(e) => {
            return (false, Some(format!("数据库错误: {}", e)),
                Some("database".to_string()), None);
        }
    };

    let plan_no = plan.plan_no.clone();

    let current_status = match PlanStatus::from_str(&plan.status) {
        Some(s) => s,
        None => {
            return (false, Some(format!("未知状态: {}", plan.status)),
                Some("status".to_string()), None);
        }
    };

    // ========= 阶段一：校验（在事务外，异常记录直接写库留痕） =========
    if let Err(e) = validate_permission_for_action(&plan, operator_role, &req.operator_id, &item.action) {
        let ex = create_exception_record(
            Some(&plan.id), Some(batch_id), &classify_exception(&e),
            format!("批量处理校验失败：{}", e),
            &req.operator_id, &req.operator_name
        );
        let _ = insert_exception_record_internal(conn, &ex);
        return (false, Some(e.to_string()), Some(e.error_type().to_string()), None);
    }
    if let Err(e) = validate_version(&plan, item.version) {
        let ex = create_exception_record(
            Some(&plan.id), Some(batch_id), &classify_exception(&e),
            format!("批量处理校验失败：{}", e),
            &req.operator_id, &req.operator_name
        );
        let _ = insert_exception_record_internal(conn, &ex);
        return (false, Some(e.to_string()), Some(e.error_type().to_string()), None);
    }
    if let Err(e) = check_time_limit(&plan.time_limit) {
        let ex = create_exception_record(
            Some(&plan.id), Some(batch_id), &classify_exception(&e),
            format!("批量处理校验失败：{}", e),
            &req.operator_id, &req.operator_name
        );
        let _ = insert_exception_record_internal(conn, &ex);
        return (false, Some(e.to_string()), Some(e.error_type().to_string()), None);
    }
    if let Err(e) = validate_batch_action_prerequisites(&item.correction_reason, &item.reject_opinion, &item.action) {
        let ex = create_exception_record(
            Some(&plan.id), Some(batch_id), &classify_exception(&e),
            format!("批量处理校验失败：{}", e),
            &req.operator_id, &req.operator_name
        );
        let _ = insert_exception_record_internal(conn, &ex);
        return (false, Some(e.to_string()), Some(e.error_type().to_string()), None);
    }
    let has_evidence = item.evidence_descriptions.as_ref().map_or(false, |v| !v.is_empty());
    if let Err(e) = validate_evidence(&item.action, has_evidence, plan.evidence_required) {
        let ex = create_exception_record(
            Some(&plan.id), Some(batch_id), &classify_exception(&e),
            format!("批量处理校验失败：{}", e),
            &req.operator_id, &req.operator_name
        );
        let _ = insert_exception_record_internal(conn, &ex);
        return (false, Some(e.to_string()), Some(e.error_type().to_string()), None);
    }

    let next_status = match get_next_status(&current_status, &item.action) {
        Ok(s) => s,
        Err(e) => {
            return (false, Some(e.to_string()), Some(e.error_type().to_string()), None);
        }
    };

    let new_version = plan.version + 1;
    let target = compute_transition_target(
        &plan,
        &req.operator_id,
        &req.operator_name,
        operator_role,
        &item.action
    );
    let next_handler_id = target.handler_id;
    let next_handler_role = target.handler_role;

    // ========= 阶段二：事务原子执行（附件 + UPDATE plan + processing_record + audit_note） =========
    let tx = match conn.unchecked_transaction() {
        Ok(t) => t,
        Err(e) => {
            return (false, Some(format!("开启事务失败: {}", e)),
                Some("database".to_string()), None);
        }
    };

    let do_work = || -> rusqlite::Result<(bool, Option<String>)> {
        // 2.1 写附件（在事务内，若后续 UPDATE 失败会自动回滚）
        let ev_descs: Vec<String> = item.evidence_descriptions
            .as_ref()
            .map(|evs| evs.iter().filter(|s| !s.trim().is_empty()).cloned().collect())
            .unwrap_or_default();
        for (idx, desc) in ev_descs.iter().enumerate() {
            let att_id = Uuid::new_v4().to_string();
            let fname = format!("批量证据_{}.txt", idx + 1);
            tx.execute(
                "INSERT INTO attachments (
                    id, plan_id, file_name, file_type, file_size,
                    evidence_description, uploaded_by, uploaded_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![
                    att_id, plan.id, fname, "text/plain",
                    desc.len() as i64, desc, req.operator_id,
                    Utc::now().to_rfc3339()
                ],
            )?;
        }

        // 2.2 UPDATE 计划单（带版本乐观锁）
        let update_count = tx.execute(
            "UPDATE media_plans SET
                status = ?1, version = ?2, current_handler = ?3, current_handler_role = ?4,
                auditor_id = ?5, auditor_name = ?6, reviewer_id = ?7, reviewer_name = ?8,
                correction_reason = ?9, reject_opinion = ?10, updated_at = ?11
            WHERE id = ?12 AND version = ?13",
            params![
                next_status.as_str(),
                new_version,
                next_handler_id,
                next_handler_role,
                target.auditor_id.as_deref(),
                target.auditor_name.as_deref(),
                target.reviewer_id.as_deref(),
                target.reviewer_name.as_deref(),
                item.correction_reason.as_deref(),
                item.reject_opinion.as_deref(),
                Utc::now().to_rfc3339(),
                plan.id,
                item.version
            ],
        )?;

        if update_count == 0 {
            return Ok((false, Some("版本冲突".to_string())));
        }

        // 2.3 写处理记录
        let proc = create_processing_record(
            &plan.id, &item.action,
            &req.operator_id, &req.operator_name, operator_role.as_str(),
            &plan.status, next_status.as_str(), new_version,
            item.correction_reason.clone(), item.reject_opinion.clone(),
            item.remark.clone()
        );
        insert_processing_record_internal(&tx, &proc)?;

        // 2.4 写审计备注
        let audit = create_audit_note(
            &plan.id, &req.operator_id, &req.operator_name, operator_role.as_str(),
            "batch_process",
            format!(
                "批量处理：{} → {}，{}（批次）",
                current_status.display_name(),
                next_status.display_name(),
                get_action_display(&item.action)
            ),
            None
        );
        insert_audit_note_internal(&tx, &audit)?;

        Ok((true, None))
    };

    match do_work() {
        Ok((true, _)) => {
            if let Err(e) = tx.commit() {
                return (false, Some(format!("提交事务失败: {}", e)),
                    Some("database".to_string()), None);
            }
            (true, None, None, Some(next_status.as_str().to_string()))
        }
        Ok((false, reason)) => {
            let _ = tx.rollback();
            let ex = create_exception_record(
                Some(&plan.id), Some(batch_id), &ExceptionType::Version,
                format!("版本冲突，提交版本v{}与实际不一致；{}",
                    item.version, reason.unwrap_or_default()),
                &req.operator_id, &req.operator_name
            );
            let _ = insert_exception_record_internal(conn, &ex);
            (false, Some("更新失败，可能存在版本冲突或并发问题".to_string()),
                Some("version".to_string()), None)
        }
        Err(e) => {
            let _ = tx.rollback();
            (false, Some(format!("数据库错误: {}", e)),
                Some("database".to_string()), None)
        }
    }
}

fn insert_processing_record_internal(conn: &rusqlite::Connection, r: &ProcessingRecord) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO processing_records VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14)",
        params![
            r.id, r.plan_id, r.action, r.action_display,
            r.operator_id, r.operator_name, r.operator_role,
            r.from_status, r.to_status, r.version,
            r.correction_reason, r.reject_opinion, r.remark, r.processed_at
        ],
    ).map(|_| ())
}

fn insert_audit_note_internal(conn: &rusqlite::Connection, n: &AuditNote) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO audit_notes VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
        params![
            n.id, n.plan_id, n.operator_id, n.operator_name,
            n.operator_role, n.note_type, n.content, n.exception_type, n.created_at
        ],
    ).map(|_| ())
}

fn insert_exception_record_internal(conn: &rusqlite::Connection, e: &ExceptionRecord) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO exception_records VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)",
        params![
            e.id, e.plan_id, e.batch_id, e.exception_type, e.exception_type_display,
            e.description, e.operator_id, e.operator_name,
            e.resolved as i32, e.created_at, e.resolved_at
        ],
    ).map(|_| ())
}

pub async fn get_batch_result(
    State(state): State<AppState>,
    Path(batch_id): Path<String>,
) -> Result<impl IntoResponse> {
    let conn = state.lock().unwrap();

    let batch_opt: Option<ImportBatch> = {
        let mut stmt = conn.prepare("SELECT * FROM import_batches WHERE id = ?1 OR batch_no = ?1")?;
        stmt.query_row(params![batch_id], |row| {
            Ok(ImportBatch {
                id: row.get(0)?,
                batch_no: row.get(1)?,
                source: row.get(2)?,
                total_count: row.get(3)?,
                success_count: row.get(4)?,
                fail_count: row.get(5)?,
                import_by: row.get(6)?,
                import_by_name: row.get(7)?,
                created_at: row.get(8)?,
            })
        }).optional()?
    };

    if batch_opt.is_none() {
        return Err(AppError::NotFound(format!("批次不存在: {}", batch_id)));
    }
    let batch = batch_opt.unwrap();

    let mut rec_stmt = conn.prepare(
        "SELECT * FROM import_records WHERE batch_id = ?1 ORDER BY row_no ASC"
    )?;
    let records: Vec<ImportRecord> = rec_stmt
        .query_map(params![batch.id], |row| {
            Ok(ImportRecord {
                id: row.get(0)?,
                batch_id: row.get(1)?,
                row_no: row.get(2)?,
                plan_no: row.get(3)?,
                success: row.get::<_, i32>(4)? != 0,
                error_message: row.get(5)?,
                is_duplicate: row.get::<_, i32>(6)? != 0,
                is_conflict: row.get::<_, i32>(7)? != 0,
                plan_id: row.get(8)?,
            })
        })?
        .filter_map(|r| r.ok())
        .collect();

    let mut exc_stmt = conn.prepare(
        "SELECT * FROM exception_records WHERE batch_id = ?1 ORDER BY created_at DESC"
    )?;
    let exceptions: Vec<ExceptionRecord> = exc_stmt
        .query_map(params![batch.id], |row| {
            Ok(ExceptionRecord {
                id: row.get(0)?,
                plan_id: row.get(1)?,
                batch_id: row.get(2)?,
                exception_type: row.get(3)?,
                exception_type_display: row.get(4)?,
                description: row.get(5)?,
                operator_id: row.get(6)?,
                operator_name: row.get(7)?,
                resolved: row.get::<_, i32>(8)? != 0,
                created_at: row.get(9)?,
                resolved_at: row.get(10)?,
            })
        })?
        .filter_map(|r| r.ok())
        .collect();

    Ok(ok(
        json!({
            "batch": batch,
            "records": records,
            "exceptions": exceptions
        }),
        "批次结果查询成功"
    ))
}

pub async fn get_attachment(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<impl IntoResponse> {
    let conn = state.lock().unwrap();

    let mut stmt = conn.prepare("SELECT * FROM attachments WHERE id = ?1")?;
    let attachment: Attachment = stmt.query_row(params![id], |row| {
        Ok(Attachment {
            id: row.get(0)?,
            plan_id: row.get(1)?,
            file_name: row.get(2)?,
            file_type: row.get(3)?,
            file_size: row.get(4)?,
            evidence_description: row.get(5)?,
            uploaded_by: row.get(6)?,
            uploaded_at: row.get(7)?,
        })
    }).map_err(|_| AppError::NotFound(format!("附件不存在: {}", id)))?;

    Ok(ok(attachment, "附件查询成功"))
}

fn rand_like() -> u32 {
    let now = std::time::SystemTime::now();
    let dur = now.duration_since(std::time::UNIX_EPOCH).unwrap_or_default();
    (dur.subsec_micros() % 900000) + 100000
}
