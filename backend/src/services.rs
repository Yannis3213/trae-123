use crate::auth::Claims;
use crate::db::DbPool;
use crate::error::{AppError, AppResult};
use crate::models::*;
use chrono::{DateTime, Duration, Utc};

pub async fn create_task(
    pool: &DbPool,
    claims: &Claims,
    req: CreateTaskRequest,
) -> AppResult<RoomTask> {
    let task_id = new_uuid();
    let now = now_iso();
    let task_type = req.task_type.unwrap_or_else(|| "cleaning".to_string());

    let supervisor = get_user_by_role(pool, "supervisor").await?;

    let (is_overdue, is_near_due) = if let Some(ref deadline) = req.deadline {
        calculate_overdue_status(deadline)
    } else {
        (0, 0)
    };

    sqlx::query(
        r#"
        INSERT INTO room_tasks
        (id, room_number, task_type, title, description, status, current_handler_role,
         created_by, created_by_name, assigned_to, assigned_to_name, deadline, version,
         has_cleaning_evidence, has_quality_evidence, has_status_evidence,
         is_overdue, is_near_due, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'pending_review', 'supervisor', ?, ?, ?, ?, ?, 1, 0, 0, 0, ?, ?, ?, ?)
        "#,
    )
    .bind(&task_id)
    .bind(&req.room_number)
    .bind(&task_type)
    .bind(&req.title)
    .bind(&req.description)
    .bind(&claims.sub)
    .bind(&claims.name)
    .bind(&supervisor.id)
    .bind(&supervisor.name)
    .bind(&req.deadline)
    .bind(is_overdue)
    .bind(is_near_due)
    .bind(&now)
    .bind(&now)
    .execute(pool)
    .await?;

    add_record(
        pool,
        &task_id,
        "创建任务",
        None,
        Some("pending_review".to_string()),
        claims,
        Some("任务已创建，待审核".to_string()),
        1,
    )
    .await?;

    let task = get_task_by_id(pool, &task_id).await?;
    Ok(task)
}

pub async fn list_tasks(
    pool: &DbPool,
    claims: &Claims,
    status: Option<&str>,
    overdue_type: Option<&str>,
    room_number: Option<&str>,
    page: i64,
    page_size: i64,
) -> AppResult<TaskListResponse> {
    let offset = (page - 1) * page_size;
    let mut conditions: Vec<String> = Vec::new();
    let mut params: Vec<String> = Vec::new();

    match claims.role.as_str() {
        "clerk" => {
            conditions.push("(created_by = ? OR (current_handler_role = 'clerk' AND assigned_to = ?))".to_string());
            params.push(claims.sub.clone());
            params.push(claims.sub.clone());
        }
        "supervisor" => {
            conditions.push("current_handler_role = 'supervisor' AND assigned_to = ?".to_string());
            params.push(claims.sub.clone());
        }
        "manager" => {
            conditions.push("current_handler_role = 'manager' AND assigned_to = ?".to_string());
            params.push(claims.sub.clone());
        }
        _ => {}
    }

    if let Some(s) = status {
        conditions.push("status = ?".to_string());
        params.push(s.to_string());
    }

    if let Some(o) = overdue_type {
        match o {
            "overdue" => conditions.push("is_overdue = 1".to_string()),
            "near_due" => conditions.push("is_near_due = 1 AND is_overdue = 0".to_string()),
            "normal" => conditions.push("is_overdue = 0 AND is_near_due = 0".to_string()),
            _ => {}
        }
    }

    if let Some(r) = room_number {
        conditions.push("room_number LIKE ?".to_string());
        params.push(format!("%{}%", r));
    }

    let where_clause = if conditions.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", conditions.join(" AND "))
    };

    let count_sql = format!("SELECT COUNT(*) as count FROM room_tasks {}", where_clause);
    let mut count_query = sqlx::query_scalar::<_, i64>(&count_sql);
    for p in &params {
        count_query = count_query.bind(p);
    }
    let total = count_query.fetch_one(pool).await?;

    let sql = format!(
        "SELECT * FROM room_tasks {} ORDER BY is_overdue DESC, is_near_due DESC, created_at DESC LIMIT ? OFFSET ?",
        where_clause
    );
    let mut query = sqlx::query_as::<_, RoomTask>(&sql);
    for p in &params {
        query = query.bind(p);
    }
    query = query.bind(page_size).bind(offset);

    let items = query.fetch_all(pool).await?;

    Ok(TaskListResponse { total, items })
}

pub async fn get_task_detail(
    pool: &DbPool,
    claims: &Claims,
    task_id: &str,
) -> AppResult<TaskDetail> {
    let task = get_task_by_id(pool, task_id).await?;

    if !can_access_task(claims, &task) {
        let was_handler: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM task_records WHERE task_id = ? AND operator_id = ?",
        )
        .bind(task_id)
        .bind(&claims.sub)
        .fetch_one(pool)
        .await
        .unwrap_or(0);

        if was_handler == 0 {
            return Err(AppError::Forbidden("你没有权限查看该任务".to_string()));
        }
    }

    let attachments = sqlx::query_as::<_, Attachment>(
        "SELECT * FROM attachments WHERE task_id = ? ORDER BY created_at DESC",
    )
    .bind(task_id)
    .fetch_all(pool)
    .await?;

    let records = sqlx::query_as::<_, TaskRecord>(
        "SELECT * FROM task_records WHERE task_id = ? ORDER BY created_at DESC",
    )
    .bind(task_id)
    .fetch_all(pool)
    .await?;

    let audit_notes = sqlx::query_as::<_, AuditNote>(
        "SELECT * FROM audit_notes WHERE task_id = ? ORDER BY created_at DESC",
    )
    .bind(task_id)
    .fetch_all(pool)
    .await?;

    let exceptions = sqlx::query_as::<_, ExceptionReason>(
        "SELECT * FROM exception_reasons WHERE task_id = ? ORDER BY created_at DESC",
    )
    .bind(task_id)
    .fetch_all(pool)
    .await?;

    let is_assigned = is_assigned_handler(claims, &task);
    let handover_hint = if !is_assigned {
        match task.assigned_to_name.as_deref() {
            Some(name) => Some(format!("已交接给{}处理", name)),
            None => Some("已交接处理".to_string()),
        }
    } else {
        None
    };

    Ok(TaskDetail {
        task,
        attachments,
        records,
        audit_notes,
        exceptions,
        track_only: !is_assigned,
        handover_hint,
    })
}

pub async fn get_task_by_id(pool: &DbPool, task_id: &str) -> AppResult<RoomTask> {
    sqlx::query_as::<_, RoomTask>("SELECT * FROM room_tasks WHERE id = ?")
        .bind(task_id)
        .fetch_one(pool)
        .await
        .map_err(|_| AppError::NotFound("任务不存在".to_string()))
}

pub async fn add_evidence(
    pool: &DbPool,
    claims: &Claims,
    req: AddEvidenceRequest,
) -> AppResult<RoomTask> {
    let evidence_type = req.evidence_type.as_str();
    if !["cleaning", "quality", "status"].contains(&evidence_type) {
        return Err(AppError::Validation("无效的证据类型".to_string()));
    }

    if !["clerk", "supervisor"].contains(&claims.role.as_str()) {
        return Err(AppError::Forbidden("没有权限添加证据".to_string()));
    }

    let task = get_task_by_id(pool, &req.task_id).await?;

    if !is_assigned_handler(claims, &task) {
        return Err(AppError::Forbidden("你不是该任务的指定处理人".to_string()));
    }

    if task.status == "synced" {
        return Err(AppError::StatusConflict("已同步的任务不能添加证据".to_string()));
    }

    if task.version != req.version {
        return Err(AppError::VersionConflict(
            "版本冲突，请刷新后重试".to_string(),
        ));
    }

    let new_version = task.version + 1;
    let now = now_iso();
    let att_id = new_uuid();
    let file_url = format!("/attachments/{}.png", att_id);

    sqlx::query(
        r#"
        INSERT INTO attachments (id, task_id, type, file_name, file_url, description,
                                 uploaded_by, uploaded_by_name, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#,
    )
    .bind(&att_id)
    .bind(&req.task_id)
    .bind(evidence_type)
    .bind(&req.file_name)
    .bind(&file_url)
    .bind(&req.description)
    .bind(&claims.sub)
    .bind(&claims.name)
    .bind(&now)
    .execute(pool)
    .await?;

    let (has_clean, has_quality, has_status) = match evidence_type {
        "cleaning" => (1, task.has_quality_evidence, task.has_status_evidence),
        "quality" => (task.has_cleaning_evidence, 1, task.has_status_evidence),
        "status" => (task.has_cleaning_evidence, task.has_quality_evidence, 1),
        _ => (
            task.has_cleaning_evidence,
            task.has_quality_evidence,
            task.has_status_evidence,
        ),
    };

    sqlx::query(
        r#"
        UPDATE room_tasks SET
            has_cleaning_evidence = ?,
            has_quality_evidence = ?,
            has_status_evidence = ?,
            version = ?,
            updated_at = ?
        WHERE id = ? AND version = ?
        "#,
    )
    .bind(has_clean)
    .bind(has_quality)
    .bind(has_status)
    .bind(new_version)
    .bind(&now)
    .bind(&req.task_id)
    .bind(task.version)
    .execute(pool)
    .await?;

    let action = match evidence_type {
        "cleaning" => "添加清扫证据",
        "quality" => "添加质检证据",
        "status" => "添加房态证据",
        _ => "添加证据",
    };

    add_record(
        pool,
        &req.task_id,
        action,
        Some(task.status.clone()),
        Some(task.status.clone()),
        claims,
        req.description.clone(),
        new_version,
    )
    .await?;

    let updated_task = get_task_by_id(pool, &req.task_id).await?;
    Ok(updated_task)
}

pub async fn audit_task(
    pool: &DbPool,
    claims: &Claims,
    req: AuditRequest,
) -> AppResult<RoomTask> {
    if claims.role != "supervisor" {
        return Err(AppError::Forbidden("只有主管可以审核".to_string()));
    }

    let task = get_task_by_id(pool, &req.task_id).await?;

    if !is_assigned_handler(claims, &task) {
        return Err(AppError::Forbidden("你不是该任务的指定处理人".to_string()));
    }

    if task.status != "pending_review" {
        return Err(AppError::StatusConflict(format!(
            "当前状态为{}，不能审核",
            task.status
        )));
    }

    if task.version != req.version {
        return Err(AppError::VersionConflict(
            "版本冲突，请刷新后重试".to_string(),
        ));
    }

    if !req.passed {
        return process_return(pool, claims, &task, req.remark, "supervisor").await;
    }

    if task.has_cleaning_evidence == 0 {
        add_exception(
            pool,
            &req.task_id,
            "missing_evidence",
            "缺少客房清扫证据",
            claims,
        )
        .await?;
        return Err(AppError::MissingEvidence(
            "缺少客房清扫证据，请先上传清扫记录".to_string(),
        ));
    }
    if task.has_quality_evidence == 0 {
        add_exception(
            pool,
            &req.task_id,
            "missing_evidence",
            "缺少质检复核证据",
            claims,
        )
        .await?;
        return Err(AppError::MissingEvidence(
            "缺少质检复核证据，请先上传质检记录".to_string(),
        ));
    }
    if task.has_status_evidence == 0 {
        add_exception(
            pool,
            &req.task_id,
            "missing_evidence",
            "缺少房态更新证据",
            claims,
        )
        .await?;
        return Err(AppError::MissingEvidence(
            "缺少房态更新证据，请先上传房态记录".to_string(),
        ));
    }

    let manager = get_user_by_role(pool, "manager").await?;
    let new_version = task.version + 1;
    let now = now_iso();

    sqlx::query(
        r#"
        UPDATE room_tasks SET
            status = 'reviewed',
            current_handler_role = 'manager',
            assigned_to = ?,
            assigned_to_name = ?,
            version = ?,
            updated_at = ?
        WHERE id = ? AND version = ?
        "#,
    )
    .bind(&manager.id)
    .bind(&manager.name)
    .bind(new_version)
    .bind(&now)
    .bind(&req.task_id)
    .bind(task.version)
    .execute(pool)
    .await?;

    let handover_remark = match &req.remark {
        Some(r) if !r.is_empty() => format!("{}, 已交接给{}", r, manager.name),
        _ => format!("审核通过，已交接给{}", manager.name),
    };
    add_record(
        pool,
        &req.task_id,
        "审核通过",
        Some("pending_review".to_string()),
        Some("reviewed".to_string()),
        claims,
        Some(handover_remark),
        new_version,
    )
    .await?;

    let updated_task = get_task_by_id(pool, &req.task_id).await?;
    Ok(updated_task)
}

pub async fn review_task(
    pool: &DbPool,
    claims: &Claims,
    req: ReviewRequest,
) -> AppResult<RoomTask> {
    if claims.role != "manager" {
        return Err(AppError::Forbidden("只有经理可以复核".to_string()));
    }

    let task = get_task_by_id(pool, &req.task_id).await?;

    if !is_assigned_handler(claims, &task) {
        return Err(AppError::Forbidden("你不是该任务的指定处理人".to_string()));
    }

    if task.status != "reviewed" {
        return Err(AppError::StatusConflict(format!(
            "当前状态为{}，不能复核",
            task.status
        )));
    }

    if task.version != req.version {
        return Err(AppError::VersionConflict(
            "版本冲突，请刷新后重试".to_string(),
        ));
    }

    if !req.passed {
        return process_return(pool, claims, &task, req.remark, "manager").await;
    }

    if task.has_cleaning_evidence == 0 {
        add_exception(
            pool,
            &req.task_id,
            "missing_evidence",
            "缺少客房清扫证据",
            claims,
        )
        .await?;
        return Err(AppError::MissingEvidence(
            "缺少客房清扫证据，无法归档".to_string(),
        ));
    }
    if task.has_quality_evidence == 0 {
        add_exception(
            pool,
            &req.task_id,
            "missing_evidence",
            "缺少质检复核证据",
            claims,
        )
        .await?;
        return Err(AppError::MissingEvidence(
            "缺少质检复核证据，无法归档".to_string(),
        ));
    }
    if task.has_status_evidence == 0 {
        add_exception(
            pool,
            &req.task_id,
            "missing_evidence",
            "缺少房态更新证据",
            claims,
        )
        .await?;
        return Err(AppError::MissingEvidence(
            "缺少房态更新证据，无法归档".to_string(),
        ));
    }

    let new_version = task.version + 1;
    let now = now_iso();

    sqlx::query(
        r#"
        UPDATE room_tasks SET
            status = 'synced',
            current_handler_role = 'manager',
            version = ?,
            updated_at = ?,
            completed_at = ?
        WHERE id = ? AND version = ?
        "#,
    )
    .bind(new_version)
    .bind(&now)
    .bind(&now)
    .bind(&req.task_id)
    .bind(task.version)
    .execute(pool)
    .await?;

    let handover_remark = match &req.remark {
        Some(r) if !r.is_empty() => format!("{}, 归档完成", r),
        _ => "复核通过，归档完成".to_string(),
    };
    add_record(
        pool,
        &req.task_id,
        "复核归档",
        Some("reviewed".to_string()),
        Some("synced".to_string()),
        claims,
        Some(handover_remark),
        new_version,
    )
    .await?;

    let updated_task = get_task_by_id(pool, &req.task_id).await?;
    Ok(updated_task)
}

async fn process_return(
    pool: &DbPool,
    claims: &Claims,
    task: &RoomTask,
    remark: Option<String>,
    return_from_role: &str,
) -> AppResult<RoomTask> {
    let new_version = task.version + 1;
    let now = now_iso();

    sqlx::query(
        r#"
        UPDATE room_tasks SET
            status = 'returned',
            current_handler_role = 'clerk',
            assigned_to = ?,
            assigned_to_name = ?,
            version = ?,
            updated_at = ?
        WHERE id = ? AND version = ?
        "#,
    )
    .bind(&task.created_by)
    .bind(&task.created_by_name)
    .bind(new_version)
    .bind(&now)
    .bind(&task.id)
    .bind(task.version)
    .execute(pool)
    .await?;

    let action_name = if return_from_role == "manager" {
        "复核退回"
    } else {
        "审核退回"
    };
    let handover_remark = match &remark {
        Some(r) if !r.is_empty() => format!("{}, 已退回给{}补正", r, task.created_by_name),
        _ => format!("已退回给{}补正", task.created_by_name),
    };
    add_record(
        pool,
        &task.id,
        action_name,
        Some(task.status.clone()),
        Some("returned".to_string()),
        claims,
        Some(handover_remark),
        new_version,
    )
    .await?;

    let ex_id = new_uuid();
    sqlx::query(
        r#"
        INSERT INTO exception_reasons (id, task_id, type, reason, operator_id, operator_name, created_at)
        VALUES (?, ?, 'returned', ?, ?, ?, ?)
        "#,
    )
    .bind(&ex_id)
    .bind(&task.id)
    .bind(remark.clone().unwrap_or_else(|| "退回补正".to_string()))
    .bind(&claims.sub)
    .bind(&claims.name)
    .bind(&now)
    .execute(pool)
    .await?;

    let updated_task = get_task_by_id(pool, &task.id).await?;
    Ok(updated_task)
}

pub async fn resubmit_task(
    pool: &DbPool,
    claims: &Claims,
    task_id: &str,
    version: i64,
) -> AppResult<RoomTask> {
    if claims.role != "clerk" {
        return Err(AppError::Forbidden("只有登记员可以重新提交".to_string()));
    }

    let task = get_task_by_id(pool, task_id).await?;

    if !is_assigned_handler(claims, &task) {
        return Err(AppError::Forbidden("你不是该任务的指定处理人".to_string()));
    }

    if task.status != "returned" {
        return Err(AppError::StatusConflict(format!(
            "当前状态为{}，不能重新提交",
            task.status
        )));
    }

    if task.version != version {
        return Err(AppError::VersionConflict(
            "版本冲突，请刷新后重试".to_string(),
        ));
    }

    let supervisor = get_user_by_role(pool, "supervisor").await?;
    let new_version = task.version + 1;
    let now = now_iso();

    sqlx::query(
        r#"
        UPDATE room_tasks SET
            status = 'pending_review',
            current_handler_role = 'supervisor',
            assigned_to = ?,
            assigned_to_name = ?,
            version = ?,
            updated_at = ?
        WHERE id = ? AND version = ?
        "#,
    )
    .bind(&supervisor.id)
    .bind(&supervisor.name)
    .bind(new_version)
    .bind(&now)
    .bind(task_id)
    .bind(task.version)
    .execute(pool)
    .await?;

    add_record(
        pool,
        task_id,
        "补正重新提交",
        Some("returned".to_string()),
        Some("pending_review".to_string()),
        claims,
        Some(format!("补正完成，已重新提交给{}审核", supervisor.name)),
        new_version,
    )
    .await?;

    let updated_task = get_task_by_id(pool, task_id).await?;
    Ok(updated_task)
}

pub async fn add_audit_note(
    pool: &DbPool,
    claims: &Claims,
    req: AddAuditNoteRequest,
) -> AppResult<AuditNote> {
    let note_id = new_uuid();
    let now = now_iso();

    sqlx::query(
        r#"
        INSERT INTO audit_notes (id, task_id, content, author_id, author_name, author_role, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        "#,
    )
    .bind(&note_id)
    .bind(&req.task_id)
    .bind(&req.content)
    .bind(&claims.sub)
    .bind(&claims.name)
    .bind(&claims.role)
    .bind(&now)
    .execute(pool)
    .await?;

    let note = sqlx::query_as::<_, AuditNote>("SELECT * FROM audit_notes WHERE id = ?")
        .bind(&note_id)
        .fetch_one(pool)
        .await?;

    Ok(note)
}

async fn add_record(
    pool: &DbPool,
    task_id: &str,
    action: &str,
    from_status: Option<String>,
    to_status: Option<String>,
    claims: &Claims,
    remark: Option<String>,
    version_after: i64,
) -> AppResult<()> {
    let record_id = new_uuid();
    let now = now_iso();

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#,
    )
    .bind(&record_id)
    .bind(task_id)
    .bind(action)
    .bind(from_status)
    .bind(to_status)
    .bind(&claims.sub)
    .bind(&claims.name)
    .bind(&claims.role)
    .bind(remark)
    .bind(version_after)
    .bind(&now)
    .execute(pool)
    .await?;

    Ok(())
}

async fn add_exception(
    pool: &DbPool,
    task_id: &str,
    ex_type: &str,
    reason: &str,
    claims: &Claims,
) -> AppResult<()> {
    let ex_id = new_uuid();
    let now = now_iso();

    sqlx::query(
        r#"
        INSERT INTO exception_reasons (id, task_id, type, reason, operator_id, operator_name, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        "#,
    )
    .bind(&ex_id)
    .bind(task_id)
    .bind(ex_type)
    .bind(reason)
    .bind(&claims.sub)
    .bind(&claims.name)
    .bind(&now)
    .execute(pool)
    .await?;

    Ok(())
}

pub async fn batch_audit(
    pool: &DbPool,
    claims: &Claims,
    req: BatchAuditRequest,
) -> AppResult<BatchResponse> {
    if claims.role != "supervisor" {
        return Err(AppError::Forbidden("只有主管可以批量审核".to_string()));
    }

    let mut results = Vec::new();
    let mut success_count = 0;

    for task_id in &req.task_ids {
        let task = match get_task_by_id(pool, task_id).await {
            Ok(t) => t,
            Err(e) => {
                results.push(BatchResultItem {
                    task_id: task_id.clone(),
                    room_number: String::new(),
                    handler_name: String::new(),
                    success: false,
                    message: format!("获取任务失败: {}", e),
                });
                continue;
            }
        };

        if task.status != "pending_review" {
            add_exception(
                pool,
                task_id,
                "batch_failed",
                &format!("批量审核失败：状态冲突，当前为{}", task.status),
                claims,
            )
            .await
            .ok();
            results.push(BatchResultItem {
                task_id: task_id.clone(),
                room_number: task.room_number.clone(),
                handler_name: task.assigned_to_name.clone().unwrap_or_else(|| task.created_by_name.clone()),
                success: false,
                message: format!("状态冲突: 当前为{}", task.status),
            });
            continue;
        }

        if !is_assigned_handler(claims, &task) {
            add_exception(
                pool,
                task_id,
                "batch_failed",
                "批量审核失败：非指定处理人",
                claims,
            )
            .await
            .ok();
            results.push(BatchResultItem {
                task_id: task_id.clone(),
                room_number: task.room_number.clone(),
                handler_name: task.assigned_to_name.clone().unwrap_or_else(|| task.created_by_name.clone()),
                success: false,
                message: "你不是该任务的指定处理人".to_string(),
            });
            continue;
        }

        if task.has_cleaning_evidence == 0
            || task.has_quality_evidence == 0
            || task.has_status_evidence == 0
        {
            let reason = format!(
                "批量审核失败：缺少必要证据(清扫:{},质检:{},房态:{})",
                if task.has_cleaning_evidence == 1 { "有" } else { "缺" },
                if task.has_quality_evidence == 1 { "有" } else { "缺" },
                if task.has_status_evidence == 1 { "有" } else { "缺" }
            );
            add_exception(pool, task_id, "missing_evidence", &reason, claims)
                .await
                .ok();
            results.push(BatchResultItem {
                task_id: task_id.clone(),
                room_number: task.room_number.clone(),
                handler_name: task.assigned_to_name.clone().unwrap_or_else(|| task.created_by_name.clone()),
                success: false,
                message: format!("缺少必要证据(清扫:{},质检:{},房态:{})",
                    if task.has_cleaning_evidence == 1 { "有" } else { "缺" },
                    if task.has_quality_evidence == 1 { "有" } else { "缺" },
                    if task.has_status_evidence == 1 { "有" } else { "缺" }),
            });
            continue;
        }

        let audit_req = AuditRequest {
            task_id: task_id.clone(),
            passed: true,
            remark: req.remark.clone(),
            version: task.version,
        };

        match audit_task(pool, claims, audit_req).await {
            Ok(_) => {
                success_count += 1;
                results.push(BatchResultItem {
                    task_id: task_id.clone(),
                    room_number: task.room_number.clone(),
                    handler_name: task.assigned_to_name.clone().unwrap_or_else(|| task.created_by_name.clone()),
                    success: true,
                    message: "审核通过".to_string(),
                });
            }
            Err(e) => {
                results.push(BatchResultItem {
                    task_id: task_id.clone(),
                    room_number: task.room_number.clone(),
                    handler_name: task.assigned_to_name.clone().unwrap_or_else(|| task.created_by_name.clone()),
                    success: false,
                    message: e.to_string(),
                });
            }
        }
    }

    Ok(BatchResponse {
        total: results.len(),
        success_count,
        failure_count: results.len() - success_count,
        results,
    })
}

pub async fn get_stats(pool: &DbPool) -> AppResult<StatsResponse> {
    let total: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM room_tasks")
        .fetch_one(pool)
        .await?;

    let pending_review: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM room_tasks WHERE status = 'pending_review'")
            .fetch_one(pool)
            .await?;

    let reviewed: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM room_tasks WHERE status = 'reviewed'")
            .fetch_one(pool)
            .await?;

    let synced: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM room_tasks WHERE status = 'synced'")
            .fetch_one(pool)
            .await?;

    let returned: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM room_tasks WHERE status = 'returned'")
            .fetch_one(pool)
            .await?;

    let overdue: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM room_tasks WHERE is_overdue = 1")
            .fetch_one(pool)
            .await?;

    let near_due: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM room_tasks WHERE is_near_due = 1 AND is_overdue = 0",
    )
    .fetch_one(pool)
    .await?;

    Ok(StatsResponse {
        total,
        pending_review,
        reviewed,
        synced,
        returned,
        overdue,
        near_due,
    })
}

pub async fn update_overdue_status(pool: &DbPool) -> AppResult<()> {
    let tasks: Vec<RoomTask> =
        sqlx::query_as::<_, RoomTask>("SELECT * FROM room_tasks WHERE deadline IS NOT NULL")
            .fetch_all(pool)
            .await?;

    for task in tasks {
        if let Some(ref deadline) = task.deadline {
            let (is_overdue, is_near_due) = calculate_overdue_status(deadline);
            if is_overdue != task.is_overdue || is_near_due != task.is_near_due {
                let now = now_iso();
                sqlx::query(
                    "UPDATE room_tasks SET is_overdue = ?, is_near_due = ?, updated_at = ? WHERE id = ?",
                )
                .bind(is_overdue)
                .bind(is_near_due)
                .bind(&now)
                .bind(&task.id)
                .execute(pool)
                .await?;

                if is_overdue == 1 && task.is_overdue == 0 {
                    let responsible_person = match task.current_handler_role.as_str() {
                        "clerk" => task.created_by_name.as_str(),
                        "supervisor" => task.assigned_to_name.as_deref().unwrap_or("客房审核主管"),
                        "manager" => task.assigned_to_name.as_deref().unwrap_or("值班经理"),
                        _ => "未知",
                    };
                    let reason = format!("任务已逾期，当前责任人：{}", responsible_person);
                    let ex_id = new_uuid();
                    sqlx::query(
                        r#"
                        INSERT INTO exception_reasons (id, task_id, type, reason, operator_id, operator_name, created_at)
                        VALUES (?, ?, 'overdue', ?, 'system', '系统', ?)
                        "#,
                    )
                    .bind(&ex_id)
                    .bind(&task.id)
                    .bind(&reason)
                    .bind(&now)
                    .execute(pool)
                    .await?;
                }
            }
        }
    }

    Ok(())
}

fn calculate_overdue_status(deadline: &str) -> (i64, i64) {
    let deadline_dt = match DateTime::parse_from_rfc3339(deadline) {
        Ok(d) => d.with_timezone(&Utc),
        Err(_) => return (0, 0),
    };

    let now = Utc::now();
    let diff = deadline_dt - now;

    let is_overdue = if diff < Duration::zero() { 1 } else { 0 };
    let is_near_due = if diff >= Duration::zero() && diff <= Duration::hours(24) {
        1
    } else {
        0
    };

    (is_overdue, is_near_due)
}

pub async fn list_users(pool: &DbPool) -> AppResult<Vec<UserInfo>> {
    let users: Vec<User> = sqlx::query_as::<_, User>("SELECT * FROM users ORDER BY created_at")
        .fetch_all(pool)
        .await?;

    Ok(users.into_iter().map(UserInfo::from).collect())
}

pub async fn get_user_by_role(pool: &DbPool, role: &str) -> AppResult<User> {
    sqlx::query_as::<_, User>("SELECT * FROM users WHERE role = ? LIMIT 1")
        .bind(role)
        .fetch_one(pool)
        .await
        .map_err(|_| AppError::Internal(format!("找不到角色为{}的用户", role)))
}

fn can_access_task(claims: &Claims, task: &RoomTask) -> bool {
    if claims.role == "admin" {
        return true;
    }
    if claims.role == "clerk" {
        return task.created_by == claims.sub
            || (task.current_handler_role == "clerk"
                && task.assigned_to.as_deref() == Some(&claims.sub));
    }
    if claims.role == "supervisor" {
        return task.current_handler_role == "supervisor"
            && task.assigned_to.as_deref() == Some(&claims.sub);
    }
    if claims.role == "manager" {
        return task.current_handler_role == "manager"
            && task.assigned_to.as_deref() == Some(&claims.sub);
    }
    false
}

fn is_assigned_handler(claims: &Claims, task: &RoomTask) -> bool {
    if claims.role != task.current_handler_role {
        return false;
    }
    task.assigned_to.as_deref() == Some(&claims.sub)
}
