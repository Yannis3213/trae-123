use crate::models::*;
use crate::handlers::auth::{AppState, get_current_user};
use actix_web::{web, HttpResponse, Responder, HttpRequest};
use rusqlite::params;
use chrono::Utc;
use uuid::Uuid;

pub async fn get_audit_remarks(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
) -> impl Responder {
    let _user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().ok()).unwrap_or(""),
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

    let mut stmt = match conn.prepare(
        r#"SELECT id, order_id, action, from_status, to_status, remark,
                  operator_id, operator_name, created_at
           FROM audit_remarks
           WHERE order_id = ?1
           ORDER BY created_at DESC"#
    ) {
        Ok(s) => s,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "查询失败"})),
    };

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
        req.headers().get("Authorization").and_then(|h| h.to_str().ok()).unwrap_or(""),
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
        return HttpResponse::Conflict().json(serde_json::json!({"error": "并发冲突"}));
    }

    let audit_id = Uuid::new_v4().to_string();
    let result = conn.execute(
        r#"INSERT INTO audit_remarks
           (id, order_id, action, from_status, to_status, remark,
            operator_id, operator_name)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"#,
        params![
            audit_id,
            id.to_string(),
            body.action,
            Some(&current_status),
            Some(&current_status),
            body.remark,
            user.id.to_string(),
            user.name,
        ],
    );

    match result {
        Ok(_) => HttpResponse::Ok().json(serde_json::json!({"message": "备注添加成功"})),
        Err(_) => HttpResponse::InternalServerError().json(serde_json::json!({"error": "添加失败"})),
    }
}

pub async fn get_processing_records(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
) -> impl Responder {
    let _user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().ok()).unwrap_or(""),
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

    let mut stmt = match conn.prepare(
        r#"SELECT id, order_id, stage, action, operator_id, operator_name,
                  detail, created_at
           FROM processing_records
           WHERE order_id = ?1
           ORDER BY created_at ASC"#
    ) {
        Ok(s) => s,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "查询失败"})),
    };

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
    let _user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().ok()).unwrap_or(""),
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

    let mut stmt = match conn.prepare(
        r#"SELECT id, order_id, file_name, file_type, file_size,
                  uploaded_by, uploaded_by_name, created_at
           FROM attachments
           WHERE order_id = ?1
           ORDER BY created_at DESC"#
    ) {
        Ok(s) => s,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "查询失败"})),
    };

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
    let _user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().ok()).unwrap_or(""),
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

    let mut stmt = match conn.prepare(
        r#"SELECT id, order_id, exception_type, description, reported_by,
                  reported_by_name, resolved, resolution, created_at, resolved_at
           FROM exception_records
           WHERE order_id = ?1
           ORDER BY created_at DESC"#
    ) {
        Ok(s) => s,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "查询失败"})),
    };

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
