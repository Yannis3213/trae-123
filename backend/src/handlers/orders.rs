use actix_web::{web, HttpResponse};
use rusqlite::params;
use chrono::{Local, NaiveDateTime};
use crate::db::AppState;
use crate::errors::AppError;
use crate::models::*;
use crate::auth::*;

pub async fn list_orders(
    state: web::Data<AppState>,
    auth_user: AuthUser,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> Result<HttpResponse, AppError> {
    let conn = state.db.lock().unwrap();
    let user = &auth_user.0;

    let mut sql = "SELECT id, order_no, customer_name, product_name, amount, priority, status, current_handler, assignee, due_time, return_application, quality_inspection, refund_confirmation, return_reason, processing_result, exception_tag, version, created_at, updated_at FROM return_orders WHERE 1=1".to_string();
    let mut param_values: Vec<String> = Vec::new();

    if user.role != ROLE_OPERATIONS {
        sql.push_str(" AND current_handler = ?");
        param_values.push(user.role.clone());
    }

    if let Some(status) = query.get("status") {
        if !status.is_empty() {
            sql.push_str(" AND status = ?");
            param_values.push(status.clone());
        }
    }

    if let Some(role_filter) = query.get("role") {
        if !role_filter.is_empty() {
            sql.push_str(" AND current_handler = ?");
            param_values.push(role_filter.clone());
        }
    }

    if let Some(priority) = query.get("priority") {
        if !priority.is_empty() {
            sql.push_str(" AND priority = ?");
            param_values.push(priority.clone());
        }
    }

    if let Some(exception) = query.get("exception") {
        if exception == "1" || exception == "true" {
            sql.push_str(" AND exception_tag IS NOT NULL AND exception_tag != ''");
        }
    }

    if let Some(keyword) = query.get("keyword") {
        if !keyword.is_empty() {
            sql.push_str(" AND (order_no LIKE ? OR customer_name LIKE ? OR product_name LIKE ?)");
            let kw = format!("%{}%", keyword);
            param_values.push(kw.clone());
            param_values.push(kw.clone());
            param_values.push(kw);
        }
    }

    sql.push_str(" ORDER BY CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, created_at DESC");

    let mut stmt = conn.prepare(&sql)?;
    let params_refs: Vec<&dyn rusqlite::ToSql> = param_values.iter().map(|v| v as &dyn rusqlite::ToSql).collect();
    let rows = stmt.query_map(params_refs.as_slice(), |row| {
        Ok(ReturnOrder {
            id: row.get(0)?,
            order_no: row.get(1)?,
            customer_name: row.get(2)?,
            product_name: row.get(3)?,
            amount: row.get(4)?,
            priority: row.get(5)?,
            status: row.get(6)?,
            current_handler: row.get(7)?,
            assignee: row.get(8)?,
            due_time: row.get(9)?,
            return_application: row.get::<_, i32>(10)? != 0,
            quality_inspection: row.get::<_, i32>(11)? != 0,
            refund_confirmation: row.get::<_, i32>(12)? != 0,
            return_reason: row.get(13)?,
            processing_result: row.get(14)?,
            exception_tag: row.get(15)?,
            version: row.get(16)?,
            created_at: row.get(17)?,
            updated_at: row.get(18)?,
        })
    })?;

    let mut orders: Vec<ReturnOrder> = Vec::new();
    for row in rows {
        orders.push(row?);
    }

    Ok(HttpResponse::Ok().json(ApiResponse::success(orders)))
}

pub async fn get_order_detail(
    state: web::Data<AppState>,
    auth_user: AuthUser,
    path: web::Path<i64>,
) -> Result<HttpResponse, AppError> {
    let conn = state.db.lock().unwrap();
    let user = &auth_user.0;
    let order_id = path.into_inner();

    let order = crate::db::get_order_by_id(&conn, order_id)?
        .ok_or_else(|| AppError::NotFound("退货单不存在".to_string()))?;

    if user.role != ROLE_OPERATIONS && order.current_handler != user.role {
        return Err(AppError::Forbidden("无权查看该退货单".to_string()));
    }

    let attachments = crate::db::get_order_attachments(&conn, order_id)?;
    let logs = crate::db::get_order_logs(&conn, order_id)?;
    let audit_notes = crate::db::get_order_notes(&conn, order_id)?;
    let exceptions = crate::db::get_order_exceptions(&conn, order_id)?;

    Ok(HttpResponse::Ok().json(ApiResponse::success(OrderDetailResponse {
        order,
        attachments,
        logs,
        audit_notes,
        exceptions,
    })))
}

pub async fn create_order(
    state: web::Data<AppState>,
    auth_user: AuthUser,
    req: web::Json<CreateOrderRequest>,
) -> Result<HttpResponse, AppError> {
    let conn = state.db.lock().unwrap();
    let user = &auth_user.0;

    if user.role != ROLE_OPERATIONS {
        return Err(AppError::Forbidden("只有运营专员可以创建退货单".to_string()));
    }

    if req.order_no.is_empty() {
        return Err(AppError::BadRequest("订单号不能为空".to_string()));
    }
    if req.customer_name.is_empty() {
        return Err(AppError::BadRequest("客户姓名不能为空".to_string()));
    }
    if req.product_name.is_empty() {
        return Err(AppError::BadRequest("商品名称不能为空".to_string()));
    }
    if req.amount <= 0.0 {
        return Err(AppError::BadRequest("金额必须大于0".to_string()));
    }
    if req.due_time.is_empty() {
        return Err(AppError::BadRequest("截止时间不能为空".to_string()));
    }

    let valid_priorities = ["high", "medium", "low"];
    if !valid_priorities.contains(&req.priority.as_str()) {
        return Err(AppError::BadRequest("优先级无效".to_string()));
    }

    let due_time = NaiveDateTime::parse_from_str(&req.due_time, "%Y-%m-%d %H:%M:%S")
        .or_else(|_| NaiveDateTime::parse_from_str(&req.due_time, "%Y-%m-%dT%H:%M:%S"))
        .map_err(|_| AppError::BadRequest("截止时间格式错误".to_string()))?;

    let now = Local::now().naive_local();

    conn.execute(
        "INSERT INTO return_orders (
            order_no, customer_name, product_name, amount, priority,
            status, current_handler, assignee, due_time,
            return_application, quality_inspection, refund_confirmation,
            return_reason, exception_tag,
            version, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, 1, ?15, ?15)",
        params![
            req.order_no,
            req.customer_name,
            req.product_name,
            req.amount,
            req.priority,
            STATUS_PENDING_ASSIGN,
            ROLE_OPERATIONS,
            Option::<String>::None,
            due_time,
            if req.return_application.unwrap_or(false) { 1 } else { 0 },
            if req.quality_inspection.unwrap_or(false) { 1 } else { 0 },
            if req.refund_confirmation.unwrap_or(false) { 1 } else { 0 },
            req.return_reason,
            req.exception_tag,
            now,
        ],
    ).map_err(|e| {
        if let rusqlite::Error::SqliteFailure(err, _) = &e {
            if err.code == rusqlite::ErrorCode::ConstraintViolation {
                return AppError::Conflict("订单号已存在".to_string());
            }
        }
        AppError::from(e)
    })?;

    let new_id = conn.last_insert_rowid();

    conn.execute(
        "INSERT INTO processing_logs (order_id, operator, action, from_status, to_status, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![new_id, user.name, "创建退货单", Option::<String>::None, Some(STATUS_PENDING_ASSIGN), Some("运营专员创建退货单"), now],
    )?;

    let order = crate::db::get_order_by_id(&conn, new_id)?
        .ok_or_else(|| AppError::InternalError("创建失败".to_string()))?;

    Ok(HttpResponse::Created().json(ApiResponse::success(order)))
}

pub async fn update_order_status(
    state: web::Data<AppState>,
    auth_user: AuthUser,
    path: web::Path<i64>,
    req: web::Json<UpdateStatusRequest>,
) -> Result<HttpResponse, AppError> {
    let conn = state.db.lock().unwrap();
    let user = &auth_user.0;
    let order_id = path.into_inner();

    let order = crate::db::get_order_by_id(&conn, order_id)?
        .ok_or_else(|| AppError::NotFound("退货单不存在".to_string()))?;

    if order.version != req.version {
        return Err(AppError::Conflict("版本冲突，数据已被他人修改，请刷新后重试".to_string()));
    }

    if user.role != ROLE_OPERATIONS && order.current_handler != user.role {
        return Err(AppError::Forbidden("您不是当前处理人，无权操作此单".to_string()));
    }

    let valid_transitions = get_valid_transitions(&order.status, &user.role);
    if !valid_transitions.contains(&req.target_status.as_str()) {
        return Err(AppError::BadRequest(format!(
            "无效的状态流转：{} -> {}，当前角色{}无此权限",
            get_status_name(&order.status),
            get_status_name(&req.target_status),
            get_role_name(&user.role)
        )));
    }

    let new_return_application = req.return_application.unwrap_or(order.return_application);
    let new_quality_inspection = req.quality_inspection.unwrap_or(order.quality_inspection);
    let new_refund_confirmation = req.refund_confirmation.unwrap_or(order.refund_confirmation);

    validate_required_evidence(
        &order.status,
        &req.target_status,
        new_return_application,
        new_quality_inspection,
        new_refund_confirmation,
    )?;

    let (new_current_handler, new_assignee) = match req.target_status.as_str() {
        STATUS_PENDING_ASSIGN => (ROLE_OPERATIONS.to_string(), None),
        STATUS_ASSIGNED => {
            let assignee = match &req.assignee {
                Some(a) if !a.is_empty() => Some(a.clone()),
                _ => match &order.assignee {
                    Some(a) if !a.is_empty() => Some(a.clone()),
                    _ => Some("仓配主管".to_string()),
                },
            };
            (ROLE_WAREHOUSE.to_string(), assignee)
        }
        STATUS_VISITED => {
            if order.status == STATUS_ASSIGNED {
                (ROLE_SHOP_OWNER.to_string(), Some("店铺负责人".to_string()))
            } else {
                (ROLE_SHOP_OWNER.to_string(), order.assignee.clone())
            }
        }
        _ => return Err(AppError::BadRequest("未知状态".to_string())),
    };

    let now = Local::now().naive_local();
    let new_version = order.version + 1;

    conn.execute(
        "UPDATE return_orders SET
            status = ?1,
            current_handler = ?2,
            assignee = ?3,
            return_application = ?4,
            quality_inspection = ?5,
            refund_confirmation = ?6,
            processing_result = ?7,
            version = ?8,
            updated_at = ?9
        WHERE id = ?10 AND version = ?11",
        params![
            req.target_status,
            new_current_handler,
            new_assignee,
            if new_return_application { 1 } else { 0 },
            if new_quality_inspection { 1 } else { 0 },
            if new_refund_confirmation { 1 } else { 0 },
            req.processing_result,
            new_version,
            now,
            order_id,
            order.version,
        ],
    )?;

    let action = if order.status == req.target_status {
        "更新处理结果"
    } else {
        "状态流转"
    };

    conn.execute(
        "INSERT INTO processing_logs (order_id, operator, action, from_status, to_status, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![order_id, user.name, action, Some(&order.status), Some(&req.target_status), req.remark, now],
    )?;

    let updated_order = crate::db::get_order_by_id(&conn, order_id)?
        .ok_or_else(|| AppError::InternalError("更新失败".to_string()))?;

    Ok(HttpResponse::Ok().json(ApiResponse::success(updated_order)))
}

pub async fn update_evidence(
    state: web::Data<AppState>,
    auth_user: AuthUser,
    path: web::Path<i64>,
    req: web::Json<UpdateEvidenceRequest>,
) -> Result<HttpResponse, AppError> {
    let conn = state.db.lock().unwrap();
    let user = &auth_user.0;
    let order_id = path.into_inner();

    let order = crate::db::get_order_by_id(&conn, order_id)?
        .ok_or_else(|| AppError::NotFound("退货单不存在".to_string()))?;

    if user.role != ROLE_OPERATIONS && order.current_handler != user.role {
        return Err(AppError::Forbidden("您不是当前处理人，无权补证".to_string()));
    }

    if order.version != req.version {
        return Err(AppError::Conflict("版本冲突，数据已被他人修改，请刷新后重试".to_string()));
    }

    let new_return_application = req.return_application.unwrap_or(order.return_application);
    let new_quality_inspection = req.quality_inspection.unwrap_or(order.quality_inspection);
    let new_refund_confirmation = req.refund_confirmation.unwrap_or(order.refund_confirmation);

    let now = Local::now().naive_local();
    let new_version = order.version + 1;

    let mut changes: Vec<String> = Vec::new();
    if new_return_application != order.return_application {
        changes.push(format!("退货申请: {} → {}", order.return_application, new_return_application));
    }
    if new_quality_inspection != order.quality_inspection {
        changes.push(format!("质检入库: {} → {}", order.quality_inspection, new_quality_inspection));
    }
    if new_refund_confirmation != order.refund_confirmation {
        changes.push(format!("退款确认: {} → {}", order.refund_confirmation, new_refund_confirmation));
    }

    conn.execute(
        "UPDATE return_orders SET
            return_application = ?1,
            quality_inspection = ?2,
            refund_confirmation = ?3,
            version = ?4,
            updated_at = ?5
        WHERE id = ?6 AND version = ?7",
        params![
            if new_return_application { 1 } else { 0 },
            if new_quality_inspection { 1 } else { 0 },
            if new_refund_confirmation { 1 } else { 0 },
            new_version,
            now,
            order_id,
            order.version,
        ],
    )?;

    let remark = if changes.is_empty() {
        "补证操作（无变更）".to_string()
    } else {
        format!("补证：{}", changes.join("；"))
    };

    conn.execute(
        "INSERT INTO processing_logs (order_id, operator, action, from_status, to_status, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![order_id, user.name, "补证", Some(&order.status), Some(&order.status), Some(remark), now],
    )?;

    let updated_order = crate::db::get_order_by_id(&conn, order_id)?
        .ok_or_else(|| AppError::InternalError("更新失败".to_string()))?;

    Ok(HttpResponse::Ok().json(ApiResponse::success(updated_order)))
}

pub async fn audit_order(
    state: web::Data<AppState>,
    auth_user: AuthUser,
    path: web::Path<i64>,
    req: web::Json<AuditRequest>,
) -> Result<HttpResponse, AppError> {
    let conn = state.db.lock().unwrap();
    let user = &auth_user.0;
    let order_id = path.into_inner();

    if user.role != ROLE_OPERATIONS {
        return Err(AppError::Forbidden("只有运营专员可以执行复核".to_string()));
    }

    let order = crate::db::get_order_by_id(&conn, order_id)?
        .ok_or_else(|| AppError::NotFound("退货单不存在".to_string()))?;

    let now = Local::now().naive_local();
    let is_overdue_flag = is_overdue(order.due_time);

    let mut missing_items: Vec<String> = Vec::new();
    if !order.return_application {
        missing_items.push("缺少退货申请单".to_string());
    }
    if !order.quality_inspection {
        missing_items.push("缺少质检入库记录".to_string());
    }
    if !order.refund_confirmation {
        missing_items.push("缺少退款确认凭证".to_string());
    }

    let has_missing = !missing_items.is_empty();
    let needs_further_action = is_overdue_flag || has_missing;

    let audit_result = if is_overdue_flag && has_missing {
        format!("复核发现：单据已逾期且资料不完整（{}）", missing_items.join("；"))
    } else if is_overdue_flag {
        "复核发现：单据已逾期，需要立即跟进处理".to_string()
    } else if has_missing {
        format!("复核发现：资料不完整（{}），请补充相关材料", missing_items.join("；"))
    } else {
        "复核通过：资料完整，流程合规".to_string()
    };

    conn.execute(
        "INSERT INTO audit_notes (order_id, operator, content, created_at) VALUES (?1, ?2, ?3, ?4)",
        params![order_id, user.name, format!("{}；备注：{}", audit_result, req.content), now],
    )?;

    conn.execute(
        "INSERT INTO processing_logs (order_id, operator, action, from_status, to_status, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![order_id, user.name, "运营复核", Some(&order.status), Some(&order.status), Some(format!("{}；{}", audit_result, req.content)), now],
    )?;

    if needs_further_action {
        let reason_type = if is_overdue_flag { "复核拦截-逾期" } else { "复核拦截-缺材料" };
        conn.execute(
            "INSERT INTO exception_reasons (order_id, reason_type, description, reported_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![order_id, reason_type, &audit_result, user.name, now],
        )?;
    }

    #[derive(serde::Serialize)]
    struct AuditResult {
        order_id: i64,
        audit_passed: bool,
        audit_result: String,
        is_overdue: bool,
        missing_items: Vec<String>,
    }

    Ok(HttpResponse::Ok().json(ApiResponse::success(AuditResult {
        order_id,
        audit_passed: !needs_further_action,
        audit_result,
        is_overdue: is_overdue_flag,
        missing_items,
    })))
}

pub async fn upload_attachment(
    state: web::Data<AppState>,
    auth_user: AuthUser,
    path: web::Path<i64>,
    req: web::Json<AttachmentRequest>,
) -> Result<HttpResponse, AppError> {
    let conn = state.db.lock().unwrap();
    let user = &auth_user.0;
    let order_id = path.into_inner();

    let order = crate::db::get_order_by_id(&conn, order_id)?
        .ok_or_else(|| AppError::NotFound("退货单不存在".to_string()))?;

    if user.role != ROLE_OPERATIONS && order.current_handler != user.role {
        return Err(AppError::Forbidden("无权为该退货单上传附件".to_string()));
    }

    if req.file_name.is_empty() {
        return Err(AppError::BadRequest("文件名不能为空".to_string()));
    }
    if req.file_url.is_empty() {
        return Err(AppError::BadRequest("文件URL不能为空".to_string()));
    }

    let now = Local::now().naive_local();

    conn.execute(
        "INSERT INTO attachments (order_id, file_name, file_url, uploaded_by, uploaded_at) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![order_id, req.file_name, req.file_url, user.name, now],
    )?;

    let new_id = conn.last_insert_rowid();

    conn.execute(
        "INSERT INTO processing_logs (order_id, operator, action, from_status, to_status, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![order_id, user.name, "上传附件", Some(&order.status), Some(&order.status), Some(format!("上传文件：{}", req.file_name)), now],
    )?;

    let attachment: Attachment = conn.query_row(
        "SELECT id, order_id, file_name, file_url, uploaded_by, uploaded_at FROM attachments WHERE id = ?1",
        params![new_id],
        |row| {
            Ok(Attachment {
                id: row.get(0)?,
                order_id: row.get(1)?,
                file_name: row.get(2)?,
                file_url: row.get(3)?,
                uploaded_by: row.get(4)?,
                uploaded_at: row.get(5)?,
            })
        },
    )?;

    Ok(HttpResponse::Created().json(ApiResponse::success(attachment)))
}

pub async fn add_note(
    state: web::Data<AppState>,
    auth_user: AuthUser,
    path: web::Path<i64>,
    req: web::Json<NoteRequest>,
) -> Result<HttpResponse, AppError> {
    let conn = state.db.lock().unwrap();
    let user = &auth_user.0;
    let order_id = path.into_inner();

    let order = crate::db::get_order_by_id(&conn, order_id)?
        .ok_or_else(|| AppError::NotFound("退货单不存在".to_string()))?;

    if user.role != ROLE_OPERATIONS && order.current_handler != user.role {
        return Err(AppError::Forbidden("无权为该退货单添加备注".to_string()));
    }

    if req.content.is_empty() {
        return Err(AppError::BadRequest("备注内容不能为空".to_string()));
    }

    // 统一用同一个时间戳，保证备注和处理记录可追踪
    let shared_created_at = Local::now().naive_local();
    let trace_id = format!("NOTE-{}-{}-{}", order_id, shared_created_at.and_utc().timestamp(), shared_created_at.timestamp_subsec_millis());

    // 阶段一：写入 audit_notes，立即捕获新备注 id
    let note_insert_result = conn.execute(
        "INSERT INTO audit_notes (order_id, operator, content, created_at) VALUES (?1, ?2, ?3, ?4)",
        params![order_id, user.name, req.content, shared_created_at],
    );

    if let Err(e) = note_insert_result {
        return Err(AppError::InternalError(format!("写入备注失败: {}", e)));
    }

    let note_id = conn.last_insert_rowid();

    // 阶段二：写入 processing_logs，并记录 audit_note_id 关联
    let log_content = format!("[备注#{}] {}", note_id, &req.content);
    let log_insert_result = conn.execute(
        "INSERT INTO processing_logs (order_id, operator, action, from_status, to_status, remark, audit_note_id, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![order_id, user.name, "添加备注", Some(&order.status), Some(&order.status), Some(&log_content), Some(note_id), shared_created_at],
    );

    let (log_success, log_id, log_error_msg) = match log_insert_result {
        Ok(_) => (true, conn.last_insert_rowid(), None),
        Err(e) => {
            let msg = format!("写入处理记录失败: {}", e);
            eprintln!("[WARN] audit_notes 已成功写入 (id={}, trace={}) 但 processing_logs 写入失败: {}", note_id, trace_id, msg);
            (false, -1, Some(msg))
        }
    };

    // 按 note_id 回查，确保返回的是刚写入的备注
    let note: AuditNote = conn.query_row(
        "SELECT id, order_id, operator, content, created_at FROM audit_notes WHERE id = ?1",
        params![note_id],
        |row| {
            Ok(AuditNote {
                id: row.get(0)?,
                order_id: row.get(1)?,
                operator: row.get(2)?,
                content: row.get(3)?,
                created_at: row.get(4)?,
            })
        },
    ).map_err(|e| AppError::InternalError(format!("回查备注失败: {}", e)))?;

    if let Some(err) = log_error_msg {
        return Ok(HttpResponse::Ok().json(ApiResponse::<NoteWithLogResponse> {
            code: 0,
            message: format!("备注已保存，但处理记录写入失败：{}", err),
            data: Some(NoteWithLogResponse { note, log_id, log_success, shared_created_at, trace_id }),
        }));
    }

    Ok(HttpResponse::Created().json(ApiResponse::success(NoteWithLogResponse {
        note,
        log_id,
        log_success,
        shared_created_at,
        trace_id,
    })))
}

pub async fn add_exception(
    state: web::Data<AppState>,
    auth_user: AuthUser,
    path: web::Path<i64>,
    req: web::Json<ExceptionRequest>,
) -> Result<HttpResponse, AppError> {
    let conn = state.db.lock().unwrap();
    let user = &auth_user.0;
    let order_id = path.into_inner();

    let order = crate::db::get_order_by_id(&conn, order_id)?
        .ok_or_else(|| AppError::NotFound("退货单不存在".to_string()))?;

    if user.role != ROLE_OPERATIONS && order.current_handler != user.role {
        return Err(AppError::Forbidden("无权为该退货单记录异常".to_string()));
    }

    if req.reason_type.is_empty() {
        return Err(AppError::BadRequest("异常类型不能为空".to_string()));
    }
    if req.description.is_empty() {
        return Err(AppError::BadRequest("异常描述不能为空".to_string()));
    }

    let now = Local::now().naive_local();

    conn.execute(
        "INSERT INTO exception_reasons (order_id, reason_type, description, reported_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![order_id, req.reason_type, req.description, user.name, now],
    )?;

    let new_id = conn.last_insert_rowid();

    conn.execute(
        "UPDATE return_orders SET exception_tag = ?1, updated_at = ?2 WHERE id = ?3",
        params![req.reason_type, now, order_id],
    )?;

    conn.execute(
        "INSERT INTO processing_logs (order_id, operator, action, from_status, to_status, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![order_id, user.name, "记录异常", Some(&order.status), Some(&order.status), Some(format!("异常类型：{}，描述：{}", req.reason_type, req.description)), now],
    )?;

    let exception: ExceptionReason = conn.query_row(
        "SELECT id, order_id, reason_type, description, reported_by, created_at FROM exception_reasons WHERE id = ?1",
        params![new_id],
        |row| {
            Ok(ExceptionReason {
                id: row.get(0)?,
                order_id: row.get(1)?,
                reason_type: row.get(2)?,
                description: row.get(3)?,
                reported_by: row.get(4)?,
                created_at: row.get(5)?,
            })
        },
    )?;

    Ok(HttpResponse::Created().json(ApiResponse::success(exception)))
}

pub async fn batch_operations(
    state: web::Data<AppState>,
    auth_user: AuthUser,
    req: web::Json<BatchRequest>,
) -> Result<HttpResponse, AppError> {
    let conn = state.db.lock().unwrap();
    let user = &auth_user.0;
    let mut results: Vec<BatchResultItem> = Vec::new();

    for op in &req.operations {
        let result = process_single_operation(&conn, user, op);
        results.push(result);
    }

    Ok(HttpResponse::Ok().json(ApiResponse::success(results)))
}

fn process_single_operation(
    conn: &rusqlite::Connection,
    user: &crate::models::User,
    op: &BatchOperationItem,
) -> BatchResultItem {
    let order_id = op.order_id;
    let now = Local::now().naive_local();

    let order = match crate::db::get_order_by_id(conn, order_id) {
        Ok(Some(o)) => o,
        Ok(None) => {
            let msg = "退货单不存在".to_string();
            let _ = conn.execute(
                "INSERT INTO processing_logs (order_id, operator, action, from_status, to_status, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![order_id, user.name, "批量操作失败", Option::<String>::None, Option::<String>::None, Some(&msg), now],
            );
            return BatchResultItem { order_id, success: false, message: msg };
        }
        Err(e) => {
            let msg = format!("数据库错误: {}", e);
            return BatchResultItem { order_id, success: false, message: msg };
        }
    };

    if is_overdue(order.due_time) {
        let msg = format!("单据已逾期（截止：{}），不允许批量推进", order.due_time);
        let _ = conn.execute(
            "INSERT INTO processing_logs (order_id, operator, action, from_status, to_status, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![order_id, user.name, "批量操作拦截-逾期", Some(&order.status), Some(&op.target_status), Some(&msg), now],
        );
        let _ = conn.execute(
            "INSERT INTO exception_reasons (order_id, reason_type, description, reported_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![order_id, "批量拦截-逾期", &msg, user.name, now],
        );
        return BatchResultItem { order_id, success: false, message: msg };
    }

    if user.role != ROLE_OPERATIONS && order.current_handler != user.role {
        let msg = format!("您不是当前处理人（当前：{}），无权操作", get_role_name(&order.current_handler));
        let _ = conn.execute(
            "INSERT INTO processing_logs (order_id, operator, action, from_status, to_status, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![order_id, user.name, "批量操作拦截-角色不匹配", Some(&order.status), Some(&op.target_status), Some(&msg), now],
        );
        return BatchResultItem { order_id, success: false, message: msg };
    }

    if order.version != op.version {
        let msg = "版本冲突，数据已被修改".to_string();
        let _ = conn.execute(
            "INSERT INTO processing_logs (order_id, operator, action, from_status, to_status, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![order_id, user.name, "批量操作拦截-版本冲突", Some(&order.status), Some(&op.target_status), Some(&msg), now],
        );
        return BatchResultItem { order_id, success: false, message: msg };
    }

    let valid_transitions = get_valid_transitions(&order.status, &user.role);
    if !valid_transitions.contains(&op.target_status.as_str()) {
        let msg = format!("状态流转非法：{}（{}角色）不允许流转到{}", get_status_name(&order.status), get_role_name(&user.role), get_status_name(&op.target_status));
        let _ = conn.execute(
            "INSERT INTO processing_logs (order_id, operator, action, from_status, to_status, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![order_id, user.name, "批量操作拦截-状态冲突", Some(&order.status), Some(&op.target_status), Some(&msg), now],
        );
        let _ = conn.execute(
            "INSERT INTO exception_reasons (order_id, reason_type, description, reported_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![order_id, "批量拦截-状态冲突", &msg, user.name, now],
        );
        return BatchResultItem { order_id, success: false, message: msg };
    }

    let new_return_application = op.return_application.unwrap_or(order.return_application);
    let new_quality_inspection = op.quality_inspection.unwrap_or(order.quality_inspection);
    let new_refund_confirmation = op.refund_confirmation.unwrap_or(order.refund_confirmation);

    if let Err(e) = validate_required_evidence(
        &order.status,
        &op.target_status,
        new_return_application,
        new_quality_inspection,
        new_refund_confirmation,
    ) {
        let msg = e.to_string();
        let _ = conn.execute(
            "INSERT INTO processing_logs (order_id, operator, action, from_status, to_status, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![order_id, user.name, "批量操作拦截-缺证据", Some(&order.status), Some(&op.target_status), Some(&msg), now],
        );
        let _ = conn.execute(
            "INSERT INTO exception_reasons (order_id, reason_type, description, reported_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![order_id, "批量拦截-缺证据", &msg, user.name, now],
        );
        return BatchResultItem { order_id, success: false, message: msg };
    }

    let (new_current_handler, new_assignee) = match op.target_status.as_str() {
        STATUS_PENDING_ASSIGN => (ROLE_OPERATIONS.to_string(), None),
        STATUS_ASSIGNED => {
            let assignee = match &op.assignee {
                Some(a) if !a.is_empty() => Some(a.clone()),
                _ => match &order.assignee {
                    Some(a) if !a.is_empty() => Some(a.clone()),
                    _ => Some("仓配主管".to_string()),
                },
            };
            (ROLE_WAREHOUSE.to_string(), assignee)
        }
        STATUS_VISITED => {
            if order.status == STATUS_ASSIGNED {
                (ROLE_SHOP_OWNER.to_string(), Some("店铺负责人".to_string()))
            } else {
                (ROLE_SHOP_OWNER.to_string(), order.assignee.clone())
            }
        }
        _ => return BatchResultItem { order_id, success: false, message: "未知状态".to_string() },
    };

    let new_version = order.version + 1;

    match conn.execute(
        "UPDATE return_orders SET
            status = ?1,
            current_handler = ?2,
            assignee = ?3,
            return_application = ?4,
            quality_inspection = ?5,
            refund_confirmation = ?6,
            processing_result = ?7,
            version = ?8,
            updated_at = ?9
        WHERE id = ?10 AND version = ?11",
        params![
            op.target_status,
            new_current_handler,
            new_assignee,
            if new_return_application { 1 } else { 0 },
            if new_quality_inspection { 1 } else { 0 },
            if new_refund_confirmation { 1 } else { 0 },
            op.processing_result,
            new_version,
            now,
            order_id,
            order.version,
        ],
    ) {
        Ok(_) => {
            let _ = conn.execute(
                "INSERT INTO processing_logs (order_id, operator, action, from_status, to_status, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![order_id, user.name, "批量状态流转", Some(&order.status), Some(&op.target_status), op.remark, now],
            );
            BatchResultItem { order_id, success: true, message: "操作成功".to_string() }
        }
        Err(e) => {
            let msg = format!("更新失败: {}", e);
            let _ = conn.execute(
                "INSERT INTO processing_logs (order_id, operator, action, from_status, to_status, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![order_id, user.name, "批量操作失败", Some(&order.status), Some(&op.target_status), Some(&msg), now],
            );
            BatchResultItem { order_id, success: false, message: msg }
        }
    }
}
