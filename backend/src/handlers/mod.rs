pub mod auth;
pub mod orders;

use crate::models::*;
use crate::handlers::auth::{AppState, get_current_user};
use crate::handlers::orders::{row_to_order, add_audit_remark, add_processing_record};
use actix_web::{web, HttpResponse, Responder, HttpRequest};
use rusqlite::params;
use chrono::Utc;
use uuid::Uuid;

pub async fn get_audit_remarks(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    let conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let id = match Uuid::parse_str(&order_id) {
        Ok(id) => id,
        Err(_) => return HttpResponse::BadRequest().json(serde_json::json!({"error": "无效的订单ID"})),
    };

    let mut stmt = conn.prepare(
        r#"SELECT id, order_id, action, from_status, to_status, remark,
                  operator_id, operator_name, created_at
           FROM audit_remarks
           WHERE order_id = ?1
           ORDER BY created_at DESC"#
    ).unwrap();

    let remarks: Vec<AuditRemark> = stmt
        .query_map(params![id.to_string()], |row| {
            Ok(AuditRemark {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                order_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                action: row.get(2)?,
                from_status: row.get(3)?,
                to_status: row.get(4)?,
                remark: row.get(5)?,
                operator_id: Uuid::parse_str(&row.get::<_, String>(6)?).unwrap(),
                operator_name: row.get(7)?,
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(8)?)
                    .map(|dt| dt.with_timezone(&Utc)).unwrap_or(Utc::now()),
            })
        })
        .unwrap()
        .filter_map(|r| r.ok())
        .collect();

    HttpResponse::Ok().json(remarks)
}

pub async fn add_remark(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
    body: web::Json<AddRemarkRequest>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    let conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let id = match Uuid::parse_str(&order_id) {
        Ok(id) => id,
        Err(_) => return HttpResponse::BadRequest().json(serde_json::json!({"error": "无效的订单ID"})),
    };

    let (current_status, current_version): (String, i32) = match conn.query_row(
        "SELECT status, version FROM medication_orders WHERE id = ?1",
        params![id.to_string()],
        |row| Ok((row.get::<_, String>(0)?, row.get::<_, i32>(1)?)),
    ) {
        Ok(v) => v,
        Err(_) => return HttpResponse::NotFound().json(serde_json::json!({"error": "会员用药单不存在"})),
    };

    if current_version != body.version {
        return HttpResponse::Conflict().json(serde_json::json!({"error": "并发冲突"})));
    }

    match add_audit_remark(
        &conn,
        &id,
        &body.action,
        Some(&current_status),
        Some(&current_status),
        &body.remark,
        &user.id,
        &user.name,
    ) {
        Ok(_) => HttpResponse::Ok().json(serde_json::json!({"message": "备注添加成功"})),
        Err(_) => HttpResponse::InternalServerError().json(serde_json::json!({"error": "添加失败"})),
    }
}

pub async fn get_processing_records(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    let conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let id = match Uuid::parse_str(&order_id) {
        Ok(id) => id,
        Err(_) => return HttpResponse::BadRequest().json(serde_json::json!({"error": "无效的订单ID"})),
    };

    let mut stmt = conn.prepare(
        r#"SELECT id, order_id, stage, action, operator_id, operator_name,
                  detail, created_at
           FROM processing_records
           WHERE order_id = ?1
           ORDER BY created_at ASC"#
    ).unwrap();

    let records: Vec<ProcessingRecord> = stmt
        .query_map(params![id.to_string()], |row| {
            Ok(ProcessingRecord {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                order_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                stage: row.get(2)?,
                action: row.get(3)?,
                operator_id: Uuid::parse_str(&row.get::<_, String>(4)?).unwrap(),
                operator_name: row.get(5)?,
                detail: row.get(6)?,
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(7)?)
                    .map(|dt| dt.with_timezone(&Utc)).unwrap_or(Utc::now()),
            })
        })
        .unwrap()
        .filter_map(|r| r.ok())
        .collect();

    HttpResponse::Ok().json(records)
}

pub async fn get_attachments(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    let conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let id = match Uuid::parse_str(&order_id) {
        Ok(id) => id,
        Err(_) => return HttpResponse::BadRequest().json(serde_json::json!({"error": "无效的订单ID"})),
    };

    let mut stmt = conn.prepare(
        r#"SELECT id, order_id, file_name, file_type, file_size,
                  uploaded_by, uploaded_by_name, created_at
           FROM attachments
           WHERE order_id = ?1
           ORDER BY created_at DESC"#
    ).unwrap();

    let attachments: Vec<Attachment> = stmt
        .query_map(params![id.to_string()], |row| {
            Ok(Attachment {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                order_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                file_name: row.get(2)?,
                file_type: row.get(3)?,
                file_size: row.get(4)?,
                uploaded_by: Uuid::parse_str(&row.get::<_, String>(5)?).unwrap(),
                uploaded_by_name: row.get(6)?,
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(7)?)
                    .map(|dt| dt.with_timezone(&Utc)).unwrap_or(Utc::now()),
            })
        })
        .unwrap()
        .filter_map(|r| r.ok())
        .collect();

    HttpResponse::Ok().json(attachments)
}

pub async fn get_exceptions(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    let conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let id = match Uuid::parse_str(&order_id) {
        Ok(id) => id,
        Err(_) => return HttpResponse::BadRequest().json(serde_json::json!({"error": "无效的订单ID"})),
    };

    let mut stmt = conn.prepare(
        r#"SELECT id, order_id, exception_type, description, reported_by,
                  reported_by_name, resolved, resolution, created_at, resolved_at
           FROM exception_records
           WHERE order_id = ?1
           ORDER BY created_at DESC"#
    ).unwrap();

    let exceptions: Vec<ExceptionRecord> = stmt
        .query_map(params![id.to_string()], |row| {
            Ok(ExceptionRecord {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                order_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                exception_type: row.get(2)?,
                description: row.get(3)?,
                reported_by: Uuid::parse_str(&row.get::<_, String>(4)?).unwrap(),
                reported_by_name: row.get(5)?,
                resolved: row.get::<_, i32>(6)? != 0,
                resolution: row.get(7)?,
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(8)?)
                    .map(|dt| dt.with_timezone(&Utc)).unwrap_or(Utc::now()),
                resolved_at: row.get::<_, Option<String>>(9)?.map(|s| {
                    chrono::DateTime::parse_from_rfc3339(&s).map(|dt| dt.with_timezone(&Utc)).unwrap_or(Utc::now())
                }),
            })
        })
        .unwrap()
        .filter_map(|r| r.ok())
        .collect();

    HttpResponse::Ok().json(exceptions)
}

pub async fn batch_operation(
    req: HttpRequest,
    state: web::Data<AppState>,
    body: web::Json<BatchOperationRequest>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    let conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let mut success_count = 0;
    let mut failed_orders: Vec<FailedOrder> = Vec::new();

    for order_id in &body.order_ids {
        let result = match body.action.as_str() {
            "submit" => {
                if !matches!(user.role, UserRole::RegistrationClerk) {
                    Err("无权限".to_string())
                } else {
                    batch_submit(&conn, order_id, &user, body.remark.as_deref().unwrap_or("批量提交"))
                }
            }
            "start_purchase" => {
                if !matches!(user.role, UserRole::AuditSupervisor | UserRole::StoreClerk) {
                    Err("无权限".to_string())
                } else {
                    batch_start_purchase(&conn, order_id, &user)
                }
            }
            "return" => {
                if !matches!(user.role, UserRole::AuditSupervisor | UserRole::ReviewManager) {
                    Err("无权限".to_string())
                } else {
                    batch_return(&conn, order_id, &user, body.remark.as_deref().unwrap_or("批量退回"))
                }
            }
            "archive" => {
                if !matches!(user.role, UserRole::ReviewManager) {
                    Err("无权限".to_string())
                } else {
                    batch_archive(&conn, order_id, &user, body.remark.as_deref().unwrap_or("批量归档"))
                }
            }
            _ => Err("不支持的操作".to_string()),
        };

        match result {
            Ok(_) => success_count += 1,
            Err(reason) => {
                let order_no = get_order_no(&conn, order_id).unwrap_or_else(|| "未知".to_string());
                failed_orders.push(FailedOrder {
                    order_id: *order_id,
                    order_no,
                    reason,
                });
            }
        }
    }

    HttpResponse::Ok().json(BatchOperationResult {
        success_count,
        failed_count: failed_orders.len(),
        failed_orders,
    })
}

fn get_order_no(conn: &rusqlite::Connection, order_id: &Uuid) -> Option<String> {
    conn.query_row(
        "SELECT order_no FROM medication_orders WHERE id = ?1",
        params![order_id.to_string()],
        |row| row.get(0),
    ).ok()
}

fn batch_submit(conn: &rusqlite::Connection, order_id: &Uuid, user: &User, remark: &str) -> Result<(), String> {
    let (current_status, current_version): (String, i32) = conn.query_row(
        "SELECT status, version FROM medication_orders WHERE id = ?1",
        params![order_id.to_string()],
        |row| Ok((row.get::<_, String>(0)?, row.get::<_, i32>(1)?)),
    ).map_err(|_| "单据不存在".to_string())?;

    if current_status != "pending_submit" && current_status != "returned" {
        return Err("当前状态不可提交".to_string());
    }

    conn.execute(
        r#"UPDATE medication_orders
           SET status = 'submitted', current_stage = 'purchase',
               version = version + 1, updated_at = datetime('now'),
               submitted_at = datetime('now')
           WHERE id = ?1"#,
        params![order_id.to_string()],
    ).map_err(|_| "更新失败".to_string())?;

    add_audit_remark(conn, order_id, "批量提交", Some(&current_status), Some("submitted"), remark, &user.id, &user.name)
        .map_err(|_| "审计记录失败".to_string())?;

    Ok(())
}

fn batch_start_purchase(conn: &rusqlite::Connection, order_id: &Uuid, user: &User) -> Result<(), String> {
    let (current_status, _): (String, i32) = conn.query_row(
        "SELECT status, version FROM medication_orders WHERE id = ?1",
        params![order_id.to_string()],
        |row| Ok((row.get::<_, String>(0)?, row.get::<_, i32>(1)?)),
    ).map_err(|_| "单据不存在".to_string())?;

    if current_status != "submitted" {
        return Err("当前状态不可开始购药".to_string());
    }

    conn.execute(
        r#"UPDATE medication_orders
           SET status = 'in_purchase', current_stage = 'purchase',
               assigned_to = ?1, assigned_to_name = ?2,
               version = version + 1, updated_at = datetime('now')
           WHERE id = ?3"#,
        params![user.id.to_string(), user.name, order_id.to_string()],
    ).map_err(|_| "更新失败".to_string())?;

    add_audit_remark(conn, order_id, "批量开始购药", Some(&current_status), Some("in_purchase"), "批量分配购药任务", &user.id, &user.name)
        .map_err(|_| "审计记录失败".to_string())?;

    Ok(())
}

fn batch_return(conn: &rusqlite::Connection, order_id: &Uuid, user: &User, remark: &str) -> Result<(), String> {
    let (current_status, _): (String, i32) = conn.query_row(
        "SELECT status, version FROM medication_orders WHERE id = ?1",
        params![order_id.to_string()],
        |row| Ok((row.get::<_, String>(0)?, row.get::<_, i32>(1)?)),
    ).map_err(|_| "单据不存在".to_string())?;

    let can_return = matches!(
        current_status.as_str(),
        "submitted" | "in_purchase" | "purchase_completed" |
        "in_reminder" | "reminder_completed" | "in_followup" |
        "followup_completed" | "reviewing"
    );

    if !can_return {
        return Err("当前状态不可退回".to_string());
    }

    conn.execute(
        r#"UPDATE medication_orders
           SET status = 'returned', current_stage = 'registration',
               version = version + 1, updated_at = datetime('now')
           WHERE id = ?1"#,
        params![order_id.to_string()],
    ).map_err(|_| "更新失败".to_string())?;

    add_audit_remark(conn, order_id, "批量退回", Some(&current_status), Some("returned"), remark, &user.id, &user.name)
        .map_err(|_| "审计记录失败".to_string())?;

    Ok(())
}

fn batch_archive(conn: &rusqlite::Connection, order_id: &Uuid, user: &User, remark: &str) -> Result<(), String> {
    let (current_status, _): (String, i32) = conn.query_row(
        "SELECT status, version FROM medication_orders WHERE id = ?1",
        params![order_id.to_string()],
        |row| Ok((row.get::<_, String>(0)?, row.get::<_, i32>(1)?)),
    ).map_err(|_| "单据不存在".to_string())?;

    if current_status != "reviewing" {
        return Err("当前状态不可归档".to_string());
    }

    conn.execute(
        r#"UPDATE medication_orders
           SET status = 'archived', current_stage = 'archived',
               version = version + 1, updated_at = datetime('now'),
               archived_at = datetime('now')
           WHERE id = ?1"#,
        params![order_id.to_string()],
    ).map_err(|_| "更新失败".to_string())?;

    add_audit_remark(conn, order_id, "批量归档", Some(&current_status), Some("archived"), remark, &user.id, &user.name)
        .map_err(|_| "审计记录失败".to_string())?;

    Ok(())
}

pub async fn get_warning_stats(
    req: HttpRequest,
    state: web::Data<AppState>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    let conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let mut where_clause = String::new();
    if let Some(store_id) = &user.store_id {
        if matches!(user.role, UserRole::StoreClerk | UserRole::Pharmacist) {
            where_clause = format!("WHERE store_id = '{}'", store_id);
        }
    }

    let normal: i64 = conn.query_row(
        &format!("SELECT COUNT(*) FROM medication_orders {} AND warning_level = 'normal' AND status != 'archived'", where_clause),
        [],
        |row| row.get(0),
    ).unwrap_or(0);

    let near_due: i64 = conn.query_row(
        &format!("SELECT COUNT(*) FROM medication_orders {} AND warning_level = 'near_due' AND status != 'archived'", where_clause),
        [],
        |row| row.get(0),
    ).unwrap_or(0);

    let overdue: i64 = conn.query_row(
        &format!("SELECT COUNT(*) FROM medication_orders {} AND warning_level = 'overdue' AND status != 'archived'", where_clause),
        [],
        |row| row.get(0),
    ).unwrap_or(0);

    HttpResponse::Ok().json(serde_json::json!({
        "normal": normal,
        "near_due": near_due,
        "overdue": overdue,
        "total": normal + near_due + overdue,
    }))
}

pub async fn get_my_queue(
    req: HttpRequest,
    state: web::Data<AppState>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    let conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let (status_filter, stage_filter) = match user.role {
        UserRole::RegistrationClerk => {
            (Some("'pending_submit', 'returned', 'draft'"), Some("'registration'"))
        }
        UserRole::StoreClerk => {
            (Some("'submitted', 'in_purchase', 'in_followup'"), None)
        }
        UserRole::Pharmacist => {
            (Some("'purchase_completed', 'in_reminder'"), Some("'reminder'"))
        }
        UserRole::AuditSupervisor => {
            (None, None)
        }
        UserRole::ReviewManager => {
            (Some("'followup_completed', 'reviewing'"), Some("'review'"))
        }
        UserRole::AreaManager => {
            (None, None)
        }
    };

    let mut sql = r#"SELECT id, order_no, member_id, member_name, member_phone,
                     store_id, store_name, diagnosis, medications, status,
                     current_stage, created_by, created_by_name, assigned_to,
                     assigned_to_name, purchase_info, reminder_info, followup_info,
                     due_date, warning_level, version, created_at, updated_at,
                     submitted_at, archived_at
              FROM medication_orders WHERE status != 'archived'"#.to_string();

    let mut params_vec: Vec<String> = Vec::new();

    if let Some(statuses) = status_filter {
        sql.push_str(&format!(" AND status IN ({})", statuses));
    }

    if let Some(stages) = stage_filter {
        sql.push_str(&format!(" AND current_stage IN ({})", stages));
    }

    if let Some(store_id) = &user.store_id {
        if matches!(user.role, UserRole::StoreClerk | UserRole::Pharmacist | UserRole::RegistrationClerk) {
            sql.push_str(" AND store_id = ?");
            params_vec.push(store_id.clone());
        }
    }

    sql.push_str(" ORDER BY due_date ASC, created_at DESC LIMIT 50");

    let mut stmt = conn.prepare(&sql).unwrap();
    let orders: Vec<MedicationOrder> = stmt
        .query_map(params_vec.iter().map(|s| s.as_str()).collect::<Vec<&str>>().as_slice(), |row| row_to_order(row))
        .unwrap()
        .filter_map(|r| r.ok())
        .collect();

    HttpResponse::Ok().json(orders)
}
