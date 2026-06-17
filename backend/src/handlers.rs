use actix_web::{web, HttpResponse, HttpRequest};
use rusqlite::params;
use uuid::Uuid;
use chrono::Utc;

use crate::db::{self, AppState};
use crate::models::*;
use crate::auth::*;

const CORRECT_FIELDS_WHITELIST: &[&str] = &[
    "title", "customer_name", "service_address", "device_model",
    "parts_name", "parts_quantity", "priority", "repair_note",
];

fn now_str() -> String {
    Utc::now().to_rfc3339()
}

fn map_err(e: impl std::fmt::Display) -> HttpResponse {
    HttpResponse::InternalServerError().json(ApiResponse::<()>::error(&e.to_string()))
}

pub async fn login(
    state: web::Data<AppState>,
    body: web::Json<LoginRequest>,
) -> HttpResponse {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error("数据库错误")),
    };

    let user: Result<User, _> = conn.query_row(
        "SELECT id, username, role, display_name FROM users WHERE username = ?1 AND password = ?2",
        params![body.username, body.password],
        |row| {
            Ok(User {
                id: row.get(0)?,
                username: row.get(1)?,
                role: row.get(2)?,
                display_name: row.get(3)?,
            })
        },
    );

    match user {
        Ok(u) => HttpResponse::Ok().json(LoginResponse {
            success: true,
            user: Some(u),
            message: "登录成功".to_string(),
        }),
        Err(_) => HttpResponse::Unauthorized().json(LoginResponse {
            success: false,
            user: None,
            message: "用户名或密码错误".to_string(),
        }),
    }
}

pub async fn list_users(state: web::Data<AppState>) -> HttpResponse {
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error("数据库错误")),
    };

    let mut stmt = match conn.prepare(
        "SELECT id, username, role, display_name FROM users ORDER BY id"
    ) {
        Ok(s) => s,
        Err(e) => return map_err(e),
    };

    let users: Vec<User> = match stmt.query_map([], |row| {
        Ok(User {
            id: row.get(0)?,
            username: row.get(1)?,
            role: row.get(2)?,
            display_name: row.get(3)?,
        })
    }) {
        Ok(rows) => rows.filter_map(|r| r.ok()).collect(),
        Err(e) => return map_err(e),
    };

    HttpResponse::Ok().json(ApiResponse::ok(users))
}

pub async fn list_parts_orders(
    req: HttpRequest,
    state: web::Data<AppState>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> HttpResponse {
    let user = get_current_user(&req, &state);
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error("数据库错误")),
    };

    let mut sql = "SELECT id, order_no, title, description, status, current_handler, owner,
        version, priority, warning_level, deadline, created_at, updated_at,
        customer_name, service_address, device_model, parts_name, parts_quantity, repair_note
        FROM parts_orders WHERE 1=1".to_string();
    let mut params_vec: Vec<String> = Vec::new();

    if let Some(status) = query.get("status") {
        sql.push_str(" AND status = ?");
        params_vec.push(status.clone());
    }
    if let Some(handler) = query.get("current_handler") {
        sql.push_str(" AND current_handler = ?");
        params_vec.push(handler.clone());
    }
    if let Some(level) = query.get("warning_level") {
        sql.push_str(" AND warning_level = ?");
        params_vec.push(level.clone());
    }

    sql.push_str(" ORDER BY CASE warning_level WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 WHEN 'low' THEN 4 END, deadline ASC NULLS LAST, created_at DESC");

    let mut stmt = match conn.prepare(&sql) {
        Ok(s) => s,
        Err(e) => return map_err(e),
    };

    let orders: Vec<PartsOrder> = {
        let param_refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|p| p as &dyn rusqlite::ToSql).collect();
        match stmt.query_map(param_refs.as_slice(), |row| {
            Ok(PartsOrder {
                id: row.get(0)?,
                order_no: row.get(1)?,
                title: row.get(2)?,
                description: row.get(3)?,
                status: row.get(4)?,
                current_handler: row.get(5)?,
                owner: row.get(6)?,
                version: row.get(7)?,
                priority: row.get(8)?,
                warning_level: row.get(9)?,
                deadline: row.get(10)?,
                created_at: row.get(11)?,
                updated_at: row.get(12)?,
                customer_name: row.get(13)?,
                service_address: row.get(14)?,
                device_model: row.get(15)?,
                parts_name: row.get(16)?,
                parts_quantity: row.get(17)?,
                repair_note: row.get(18)?,
            })
        }) {
            Ok(rows) => rows.filter_map(|r| r.ok()).collect(),
            Err(e) => return map_err(e),
        }
    };

    HttpResponse::Ok().json(ApiResponse::ok(orders))
}

pub async fn get_parts_order(
    req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<String>,
) -> HttpResponse {
    let user = get_current_user(&req, &state);
    let id = path.into_inner();
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error("数据库错误")),
    };

    let order: Result<PartsOrder, _> = conn.query_row(
        "SELECT id, order_no, title, description, status, current_handler, owner,
            version, priority, warning_level, deadline, created_at, updated_at,
            customer_name, service_address, device_model, parts_name, parts_quantity, repair_note
         FROM parts_orders WHERE id = ?1",
        params![id],
        |row| {
            Ok(PartsOrder {
                id: row.get(0)?,
                order_no: row.get(1)?,
                title: row.get(2)?,
                description: row.get(3)?,
                status: row.get(4)?,
                current_handler: row.get(5)?,
                owner: row.get(6)?,
                version: row.get(7)?,
                priority: row.get(8)?,
                warning_level: row.get(9)?,
                deadline: row.get(10)?,
                created_at: row.get(11)?,
                updated_at: row.get(12)?,
                customer_name: row.get(13)?,
                service_address: row.get(14)?,
                device_model: row.get(15)?,
                parts_name: row.get(16)?,
                parts_quantity: row.get(17)?,
                repair_note: row.get(18)?,
            })
        },
    );

    match order {
        Ok(o) => HttpResponse::Ok().json(ApiResponse::ok(o)),
        Err(_) => HttpResponse::NotFound().json(ApiResponse::<()>::error("备件申请单不存在")),
    }
}

pub async fn create_parts_order(
    req: HttpRequest,
    state: web::Data<AppState>,
    body: web::Json<CreatePartsOrderRequest>,
) -> HttpResponse {
    let user = match get_current_user(&req, &state) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error("请先登录")),
    };

    if let Err(e) = require_role(&Some(user.clone()), &["customer_service"]) {
        return HttpResponse::Forbidden().json(ApiResponse::<()>::error(&e));
    }

    let mut conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error("数据库错误")),
    };

    let id = format!("po-{}", Uuid::new_v4().to_string().split('-').next().unwrap_or("new"));
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM parts_orders", [], |r| r.get(0)).unwrap_or(0);
    let order_no = format!("BJ-2026-{:04}", count + 100);
    let now = now_str();
    let priority = body.priority.clone().unwrap_or_else(|| "normal".to_string());
    let warning_level = if priority == "urgent" { "high" } else { "normal" };

    match conn.execute(
        "INSERT INTO parts_orders (id, order_no, title, description, status, current_handler,
            owner, version, priority, warning_level, deadline, created_at, updated_at,
            customer_name, service_address, device_model, parts_name, parts_quantity, repair_note)
         VALUES (?1, ?2, ?3, ?4, '待签收', '李调度', ?5, 1, ?6, ?7, ?8, ?9, ?9, ?10, ?11, ?12, ?13, ?14, ?15)",
        params![
            id, order_no, body.title, body.description, user.display_name,
            priority, warning_level, body.deadline, now,
            body.customer_name, body.service_address, body.device_model,
            body.parts_name, body.parts_quantity.unwrap_or(1), body.repair_note,
        ],
    ) {
        Ok(_) => {}
        Err(e) => return map_err(e),
    }

    let _ = conn.execute(
        "INSERT INTO audit_trail (parts_order_id, action, from_status, to_status,
            operator, operator_role, remark, version, created_at)
         VALUES (?1, '创建', NULL, '待签收', ?2, ?3, ?4, 1, ?5)",
        params![id, user.display_name, user.role, body.repair_note.clone().unwrap_or_else(|| "客服创建备件申请单".to_string()), now],
    );

    HttpResponse::Ok().json(ApiResponse::ok(serde_json::json!({"id": id, "order_no": order_no})))
}

pub async fn update_parts_order(
    req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<String>,
    body: web::Json<UpdatePartsOrderRequest>,
) -> HttpResponse {
    let user = match get_current_user(&req, &state) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error("请先登录")),
    };

    let id = path.into_inner();
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error("数据库错误")),
    };

    let now = now_str();

    // 1. 先查出单据信息（无论权限如何，都要写回执）
    let current: Result<(i64, String, String, String), _> = conn.query_row(
        "SELECT version, status, current_handler, order_no FROM parts_orders WHERE id = ?1",
        params![id],
        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
    );
    let (cur_version, cur_status, _cur_handler, order_no) = match current {
        Ok(v) => v,
        Err(_) => {
            let _ = db::insert_outcome(&conn, &id, None, "correct", false,
                Some("not_found"), Some("单据不存在"),
                &user.display_name, &user.role, Some(body.version), None, None, None, &now);
            return HttpResponse::NotFound().json(ApiResponse::<()>::error("备件申请单不存在"));
        }
    };

    // 2. 角色校验
    if !can_correct_order(&user.role) {
        let msg = format!("越权操作：只有客服专员可以补正申请单，您的角色是 [{}]", user.role);
        let _ = db::insert_outcome(&conn, &id, Some(&order_no), "correct", false,
            Some("permission_denied"), Some(&msg),
            &user.display_name, &user.role, Some(body.version), Some(cur_version), None, None, &now);
        return HttpResponse::Forbidden().json(ApiResponse::<()>::error(&msg));
    }

    // 3. 状态校验
    if cur_status != "待签收" {
        let msg = format!("状态冲突：只有「待签收」状态的申请单可以补正，当前状态是 [{}]", cur_status);
        let _ = db::insert_outcome(&conn, &id, Some(&order_no), "correct", false,
            Some("status_conflict"), Some(&msg),
            &user.display_name, &user.role, Some(body.version), Some(cur_version), None, None, &now);
        return HttpResponse::Forbidden().json(ApiResponse::<()>::error(&msg));
    }

    // 4. 版本校验
    if cur_version != body.version {
        let msg = format!("版本冲突：当前版本为 v{}，您提交的是 v{}，请刷新后重试", cur_version, body.version);
        let _ = db::insert_outcome(&conn, &id, Some(&order_no), "correct", false,
            Some("version_conflict"), Some(&msg),
            &user.display_name, &user.role, Some(body.version), Some(cur_version), None, None, &now);
        return HttpResponse::Conflict().json(ApiResponse::<()>::error(&msg));
    }

    // 5. 字段白名单过滤（客服只能改 8 个字段）
    let new_version = cur_version + 1;
    let mut sets: Vec<String> = Vec::new();
    let mut p: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();

    if let Some(v) = &body.title { if CORRECT_FIELDS_WHITELIST.contains(&"title") { sets.push("title = ?".to_string()); p.push(Box::new(v.clone())); } }
    if let Some(v) = &body.customer_name { if CORRECT_FIELDS_WHITELIST.contains(&"customer_name") { sets.push("customer_name = ?".to_string()); p.push(Box::new(v.clone())); } }
    if let Some(v) = &body.service_address { if CORRECT_FIELDS_WHITELIST.contains(&"service_address") { sets.push("service_address = ?".to_string()); p.push(Box::new(v.clone())); } }
    if let Some(v) = &body.device_model { if CORRECT_FIELDS_WHITELIST.contains(&"device_model") { sets.push("device_model = ?".to_string()); p.push(Box::new(v.clone())); } }
    if let Some(v) = &body.parts_name { if CORRECT_FIELDS_WHITELIST.contains(&"parts_name") { sets.push("parts_name = ?".to_string()); p.push(Box::new(v.clone())); } }
    if let Some(v) = body.parts_quantity { if CORRECT_FIELDS_WHITELIST.contains(&"parts_quantity") { sets.push("parts_quantity = ?".to_string()); p.push(Box::new(v)); } }
    if let Some(v) = &body.priority { if CORRECT_FIELDS_WHITELIST.contains(&"priority") { sets.push("priority = ?".to_string()); p.push(Box::new(v.clone())); } }
    if let Some(v) = &body.repair_note { if CORRECT_FIELDS_WHITELIST.contains(&"repair_note") { sets.push("repair_note = ?".to_string()); p.push(Box::new(v.clone())); } }

    if sets.is_empty() {
        let msg = "没有提供任何可更新的字段（客服白名单：title/customer_name/service_address/device_model/parts_name/parts_quantity/priority/repair_note）";
        let _ = db::insert_outcome(&conn, &id, Some(&order_no), "correct", false,
            Some("invalid_action"), Some(msg),
            &user.display_name, &user.role, Some(body.version), Some(cur_version), None, None, &now);
        return HttpResponse::BadRequest().json(ApiResponse::<()>::error(msg));
    }

    sets.push("version = ?".to_string()); p.push(Box::new(new_version));
    sets.push("updated_at = ?".to_string()); p.push(Box::new(now.clone()));

    let sql = format!("UPDATE parts_orders SET {} WHERE id = ? AND version = ?", sets.join(", "));
    p.push(Box::new(id.clone()));
    p.push(Box::new(cur_version));

    let refs: Vec<&dyn rusqlite::ToSql> = p.iter().map(|x| x.as_ref()).collect();
    match conn.execute(&sql, refs.as_slice()) {
        Ok(n) if n > 0 => {}
        Ok(_) => {
            let msg = "版本冲突：单据已被其他人修改，请刷新";
            let _ = db::insert_outcome(&conn, &id, Some(&order_no), "correct", false,
                Some("version_conflict"), Some(msg),
                &user.display_name, &user.role, Some(body.version), Some(cur_version), None, None, &now);
            return HttpResponse::Conflict().json(ApiResponse::<()>::error(msg));
        }
        Err(e) => {
            let msg = e.to_string();
            let _ = db::insert_outcome(&conn, &id, Some(&order_no), "correct", false,
                Some("db_error"), Some(&msg),
                &user.display_name, &user.role, Some(body.version), Some(cur_version), None, None, &now);
            return map_err(e);
        }
    }

    let action_remark = body.remark.clone().unwrap_or_else(|| "客服专员补正申请单信息".to_string());

    let _ = conn.execute(
        "INSERT INTO audit_trail (parts_order_id, action, from_status, to_status,
            operator, operator_role, remark, version, created_at)
         VALUES (?1, '补正更新', ?2, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![id, cur_status, user.display_name, user.role, action_remark, new_version, now],
    );

    let audit_id = conn.last_insert_rowid();

    let _ = db::insert_outcome(&conn, &id, Some(&order_no), "correct", true,
        None, None,
        &user.display_name, &user.role, Some(body.version), Some(new_version), Some(audit_id), None, &now);

    HttpResponse::Ok().json(ApiResponse::ok(serde_json::json!({
        "id": id, "order_no": order_no, "version": new_version,
        "action": "补正更新", "outcome_id": audit_id
    })))
}

pub async fn update_status(
    req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<String>,
    body: web::Json<UpdateStatusRequest>,
) -> HttpResponse {
    let user = match get_current_user(&req, &state) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error("请先登录")),
    };

    let id = path.into_inner();
    let mut conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error("数据库错误")),
    };

    let now = now_str();
    let op_type = format!("status:{}", body.action);

    let current: Result<(i64, String, String, String), _> = conn.query_row(
        "SELECT version, status, current_handler, order_no FROM parts_orders WHERE id = ?1",
        params![id],
        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
    );
    let (cur_version, cur_status, cur_handler, order_no) = match current {
        Ok(v) => v,
        Err(_) => {
            let _ = db::insert_outcome(&conn, &id, None, &op_type, false,
                Some("not_found"), Some("单据不存在"),
                &user.display_name, &user.role, Some(body.version), None, None, None, &now);
            return HttpResponse::NotFound().json(ApiResponse::<()>::error("备件申请单不存在"));
        }
    };

    if cur_version != body.version {
        let msg = format!("旧版本冲突：当前版本 v{}，请刷新后重试", cur_version);
        let _ = db::insert_outcome(&conn, &id, Some(&order_no), &op_type, false,
            Some("version_conflict"), Some(&msg),
            &user.display_name, &user.role, Some(body.version), Some(cur_version), None, None, &now);
        return HttpResponse::Conflict().json(ApiResponse::<()>::error(&msg));
    }

    let action = body.action.as_str();

    if user.role == "dispatcher" && cur_handler != user.display_name && cur_status != "待签收" {
        let msg = "越权操作：此单据当前不由您处理";
        let _ = db::insert_outcome(&conn, &id, Some(&order_no), &op_type, false,
            Some("permission_denied"), Some(msg),
            &user.display_name, &user.role, Some(body.version), Some(cur_version), None, None, &now);
        return HttpResponse::Forbidden().json(ApiResponse::<()>::error(msg));
    }
    if can_review_order(&user.role) && cur_status != "异常回传" {
        let msg = format!("状态冲突：当前状态 [{}] 不允许复核操作，仅 [异常回传] 可复核", cur_status);
        let _ = db::insert_outcome(&conn, &id, Some(&order_no), &op_type, false,
            Some("status_conflict"), Some(&msg),
            &user.display_name, &user.role, Some(body.version), Some(cur_version), None, None, &now);
        return HttpResponse::Forbidden().json(ApiResponse::<()>::error(&msg));
    }

    let evidence_count: i64 = match conn.query_row(
        "SELECT COUNT(*) FROM evidence WHERE parts_order_id = ?1",
        params![id],
        |r| r.get(0),
    ) {
        Ok(v) => v,
        Err(_) => 0,
    };

    if (action == "approve" || action == "complete_review") && evidence_count < 2 {
        let msg = format!("证据不足：至少需要 2 份证据材料（当前 {} 份），请补充备件申请、仓库出库或使用核销凭证", evidence_count);
        let _ = db::insert_outcome(&conn, &id, Some(&order_no), &op_type, false,
            Some("evidence_insufficient"), Some(&msg),
            &user.display_name, &user.role, Some(body.version), Some(cur_version), None, None, &now);
        return HttpResponse::BadRequest().json(ApiResponse::<()>::error(&msg));
    }

    let next_status = match get_next_status(action, &cur_status, &user.role) {
        Ok(s) => s,
        Err(e) => {
            let _ = db::insert_outcome(&conn, &id, Some(&order_no), &op_type, false,
                Some("status_conflict"), Some(&e),
                &user.display_name, &user.role, Some(body.version), Some(cur_version), None, None, &now);
            return HttpResponse::BadRequest().json(ApiResponse::<()>::error(&e));
        }
    };

    let new_version = cur_version + 1;
    let new_handler = get_handler_for_next_status(&next_status).to_string();

    match conn.execute(
        "UPDATE parts_orders SET status = ?1, current_handler = ?2, version = ?3, updated_at = ?4 WHERE id = ?5 AND version = ?6",
        params![next_status, new_handler, new_version, now, id, cur_version],
    ) {
        Ok(n) if n > 0 => {}
        Ok(_) => {
            let msg = "版本冲突：单据已被其他人修改，请刷新";
            let _ = db::insert_outcome(&conn, &id, Some(&order_no), &op_type, false,
                Some("version_conflict"), Some(msg),
                &user.display_name, &user.role, Some(body.version), Some(cur_version), None, None, &now);
            return HttpResponse::Conflict().json(ApiResponse::<()>::error(msg));
        }
        Err(e) => {
            let msg = e.to_string();
            let _ = db::insert_outcome(&conn, &id, Some(&order_no), &op_type, false,
                Some("db_error"), Some(&msg),
                &user.display_name, &user.role, Some(body.version), Some(cur_version), None, None, &now);
            return map_err(e);
        }
    }

    let action_name = match (action, user.role.as_str()) {
        ("process", "dispatcher") => "调度处理",
        ("complete", "dispatcher") => "调度处理完成转复核",
        ("return", "service_manager") => "【经理复核】退回补正",
        ("return", "reviewer") => "【复核员】退回补正",
        ("approve", "service_manager") => "【经理复核】复核通过",
        ("approve", "reviewer") => "【复核员】复核通过",
        ("complete_review", "service_manager") => "【经理复核】复核完成",
        ("complete_review", "reviewer") => "【复核员】复核完成",
        ("correct", "customer_service") => "补正更新",
        _ => action,
    };

    let remark = body.remark.clone().unwrap_or_else(|| format!("{} 执行 {}", user.display_name, action_name));

    let _ = conn.execute(
        "INSERT INTO audit_trail (parts_order_id, action, from_status, to_status,
            operator, operator_role, remark, version, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![id, action_name, cur_status, next_status, user.display_name, user.role, remark, new_version, now],
    );

    let audit_id = conn.last_insert_rowid();

    let _ = db::insert_outcome(&conn, &id, Some(&order_no), &op_type, true,
        None, None,
        &user.display_name, &user.role, Some(body.version), Some(new_version), Some(audit_id), None, &now);

    HttpResponse::Ok().json(ApiResponse::ok(serde_json::json!({
        "id": id,
        "order_no": order_no,
        "status": next_status,
        "current_handler": new_handler,
        "version": new_version
    })))
}

pub async fn batch_process(
    req: HttpRequest,
    state: web::Data<AppState>,
    body: web::Json<BatchProcessRequest>,
) -> HttpResponse {
    let user = match get_current_user(&req, &state) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error("请先登录")),
    };

    let mut conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error("数据库错误")),
    };

    let batch_id = format!("batch-{}", Uuid::new_v4().simple());
    let now = now_str();
    let op_type = format!("batch:{}", body.action);

    let mut results: Vec<BatchResultItem> = Vec::new();
    let action = body.action.as_str();

    for item in &body.items {
        let current: Result<(i64, String, String, String), _> = conn.query_row(
            "SELECT version, status, current_handler, order_no FROM parts_orders WHERE id = ?1",
            params![item.id],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
        );

        let (cur_version, cur_status, cur_handler, order_no) = match current {
            Ok(v) => v,
            Err(_) => {
                let _ = db::insert_outcome(&conn, &item.id, None, &op_type, false,
                    Some("not_found"), Some("单据不存在"),
                    &user.display_name, &user.role, Some(item.version), None, None, Some(&batch_id), &now);
                results.push(BatchResultItem {
                    id: item.id.clone(),
                    order_no: "未知".to_string(),
                    success: false,
                    reason: Some("单据不存在".to_string()),
                    reason_code: Some("not_found".to_string()),
                });
                continue;
            }
        };

        if item.version != cur_version {
            let msg = format!("旧版本冲突：当前版本 v{}，您提交 v{}", cur_version, item.version);
            let _ = db::insert_outcome(&conn, &item.id, Some(&order_no), &op_type, false,
                Some("version_conflict"), Some(&msg),
                &user.display_name, &user.role, Some(item.version), Some(cur_version), None, Some(&batch_id), &now);
            results.push(BatchResultItem {
                id: item.id.clone(),
                order_no: order_no.clone(),
                success: false,
                reason: Some(msg),
                reason_code: Some("version_conflict".to_string()),
            });
            continue;
        }

        let status_allowed = match user.role.as_str() {
            "dispatcher" => cur_status == "待签收",
            "service_manager" | "reviewer" => cur_status == "异常回传",
            "customer_service" => cur_status == "待签收",
            _ => false,
        };

        if !status_allowed {
            let msg = format!("状态冲突：当前状态 [{}] 不允许角色 [{}] 执行此操作", cur_status, user.role);
            let _ = db::insert_outcome(&conn, &item.id, Some(&order_no), &op_type, false,
                Some("status_conflict"), Some(&msg),
                &user.display_name, &user.role, Some(item.version), Some(cur_version), None, Some(&batch_id), &now);
            results.push(BatchResultItem {
                id: item.id.clone(),
                order_no: order_no.clone(),
                success: false,
                reason: Some(msg),
                reason_code: Some("status_conflict".to_string()),
            });
            continue;
        }

        if user.role == "dispatcher" && cur_handler != user.display_name {
            let msg = format!("越权操作：当前处理人是 [{}]，不是您", cur_handler);
            let _ = db::insert_outcome(&conn, &item.id, Some(&order_no), &op_type, false,
                Some("permission_denied"), Some(&msg),
                &user.display_name, &user.role, Some(item.version), Some(cur_version), None, Some(&batch_id), &now);
            results.push(BatchResultItem {
                id: item.id.clone(),
                order_no: order_no.clone(),
                success: false,
                reason: Some(msg),
                reason_code: Some("permission_denied".to_string()),
            });
            continue;
        }

        let evidence_count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM evidence WHERE parts_order_id = ?1",
            params![item.id],
            |r| r.get(0),
        ).unwrap_or(0);

        if (action == "approve" || action == "complete_review") && evidence_count < 2 {
            let msg = format!("证据不足：需要至少 2 份证据（当前 {} 份）", evidence_count);
            let _ = db::insert_outcome(&conn, &item.id, Some(&order_no), &op_type, false,
                Some("evidence_insufficient"), Some(&msg),
                &user.display_name, &user.role, Some(item.version), Some(cur_version), None, Some(&batch_id), &now);
            results.push(BatchResultItem {
                id: item.id.clone(),
                order_no: order_no.clone(),
                success: false,
                reason: Some(msg),
                reason_code: Some("evidence_insufficient".to_string()),
            });
            continue;
        }

        let next_status = match get_next_status(action, &cur_status, &user.role) {
            Ok(s) => s,
            Err(e) => {
                let _ = db::insert_outcome(&conn, &item.id, Some(&order_no), &op_type, false,
                    Some("status_conflict"), Some(&e),
                    &user.display_name, &user.role, Some(item.version), Some(cur_version), None, Some(&batch_id), &now);
                results.push(BatchResultItem {
                    id: item.id.clone(),
                    order_no: order_no.clone(),
                    success: false,
                    reason: Some(e),
                    reason_code: Some("status_conflict".to_string()),
                });
                continue;
            }
        };

        let item_now = now_str();
        let new_version = cur_version + 1;
        let new_handler = get_handler_for_next_status(&next_status).to_string();

        match conn.execute(
            "UPDATE parts_orders SET status = ?1, current_handler = ?2, version = ?3, updated_at = ?4 WHERE id = ?5 AND version = ?6",
            params![next_status, new_handler, new_version, item_now, item.id, cur_version],
        ) {
            Ok(n) if n > 0 => {
                let action_name = match (action, user.role.as_str()) {
                    ("process", "dispatcher") => "【批量】调度处理",
                    ("complete", "dispatcher") => "【批量】调度处理完成转复核",
                    ("return", "service_manager") => "【批量·经理复核】退回补正",
                    ("return", "reviewer") => "【批量·复核员】退回补正",
                    ("approve", "service_manager") => "【批量·经理复核】复核通过",
                    ("approve", "reviewer") => "【批量·复核员】复核通过",
                    ("complete_review", "service_manager") => "【批量·经理复核】复核完成",
                    ("complete_review", "reviewer") => "【批量·复核员】复核完成",
                    ("correct", "customer_service") => "【批量】补正更新",
                    _ => action,
                };
                let remark = body.remark.clone().unwrap_or_else(|| format!("{} {}", user.display_name, action_name));
                let _ = conn.execute(
                    "INSERT INTO audit_trail (parts_order_id, action, from_status, to_status,
                        operator, operator_role, remark, version, created_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                    params![item.id, action_name, cur_status, next_status, user.display_name, user.role, remark, new_version, item_now],
                );
                let audit_id = conn.last_insert_rowid();
                let _ = db::insert_outcome(&conn, &item.id, Some(&order_no), &op_type, true,
                    None, None,
                    &user.display_name, &user.role, Some(item.version), Some(new_version), Some(audit_id), Some(&batch_id), &item_now);
                results.push(BatchResultItem {
                    id: item.id.clone(),
                    order_no: order_no.clone(),
                    success: true,
                    reason: None,
                    reason_code: None,
                });
            }
            Ok(_) => {
                let msg = "版本冲突：单据已被其他人修改，请刷新";
                let _ = db::insert_outcome(&conn, &item.id, Some(&order_no), &op_type, false,
                    Some("version_conflict"), Some(msg),
                    &user.display_name, &user.role, Some(item.version), Some(cur_version), None, Some(&batch_id), &now);
                results.push(BatchResultItem {
                    id: item.id.clone(),
                    order_no: order_no.clone(),
                    success: false,
                    reason: Some(msg.to_string()),
                    reason_code: Some("version_conflict".to_string()),
                });
            }
            Err(e) => {
                let msg = e.to_string();
                let _ = db::insert_outcome(&conn, &item.id, Some(&order_no), &op_type, false,
                    Some("db_error"), Some(&msg),
                    &user.display_name, &user.role, Some(item.version), Some(cur_version), None, Some(&batch_id), &now);
                results.push(BatchResultItem {
                    id: item.id.clone(),
                    order_no: order_no.clone(),
                    success: false,
                    reason: Some(msg),
                    reason_code: Some("db_error".to_string()),
                });
            }
        }
    }

    let success_count = results.iter().filter(|r| r.success).count();
    let failed_count = results.len() - success_count;

    HttpResponse::Ok().json(ApiResponse::ok(serde_json::json!({
        "total": results.len(),
        "success_count": success_count,
        "failed_count": failed_count,
        "batch_id": batch_id,
        "results": results,
    })))
}

pub async fn get_operation_outcomes(
    _req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<String>,
) -> HttpResponse {
    let id = path.into_inner();
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error("数据库错误")),
    };

    let mut stmt = match conn.prepare(
        "SELECT id, parts_order_id, order_no, operation_type, success, reason_code, reason,
            operator, operator_role, version_submitted, version_current, audit_trail_id, batch_id, created_at
         FROM operation_outcomes
         WHERE parts_order_id = ?1
         ORDER BY created_at DESC, id DESC
         LIMIT 50"
    ) {
        Ok(s) => s,
        Err(e) => return map_err(e),
    };

    let rows = stmt.query_map(params![id], |row| Ok(OperationOutcome {
        id: row.get(0)?,
        parts_order_id: row.get(1)?,
        order_no: row.get(2)?,
        operation_type: row.get(3)?,
        success: row.get::<_, i64>(4)? == 1,
        reason_code: row.get(5)?,
        reason: row.get(6)?,
        operator: row.get(7)?,
        operator_role: row.get(8)?,
        version_submitted: row.get(9)?,
        version_current: row.get(10)?,
        audit_trail_id: row.get(11)?,
        batch_id: row.get(12)?,
        created_at: row.get(13)?,
    }));

    match rows {
        Ok(iter) => {
            let list: Vec<OperationOutcome> = iter.filter_map(|r| r.ok()).collect();
            HttpResponse::Ok().json(ApiResponse::ok(list))
        }
        Err(e) => map_err(e),
    }
}

pub async fn get_audit_trail(
    _req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<String>,
) -> HttpResponse {
    let id = path.into_inner();
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error("数据库错误")),
    };

    let mut stmt = match conn.prepare(
        "SELECT id, parts_order_id, action, from_status, to_status, operator,
            operator_role, remark, version, created_at
         FROM audit_trail WHERE parts_order_id = ?1 ORDER BY created_at DESC, id DESC"
    ) {
        Ok(s) => s,
        Err(e) => return map_err(e),
    };

    let trails: Vec<AuditTrail> = match stmt.query_map(params![id], |row| {
        Ok(AuditTrail {
            id: row.get(0)?,
            parts_order_id: row.get(1)?,
            action: row.get(2)?,
            from_status: row.get(3)?,
            to_status: row.get(4)?,
            operator: row.get(5)?,
            operator_role: row.get(6)?,
            remark: row.get(7)?,
            version: row.get(8)?,
            created_at: row.get(9)?,
        })
    }) {
        Ok(rows) => rows.filter_map(|r| r.ok()).collect(),
        Err(e) => return map_err(e),
    };

    HttpResponse::Ok().json(ApiResponse::ok(trails))
}

pub async fn get_evidence(
    _req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<String>,
) -> HttpResponse {
    let id = path.into_inner();
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error("数据库错误")),
    };

    let mut stmt = match conn.prepare(
        "SELECT id, parts_order_id, evidence_type, title, description, url,
            uploaded_by, created_at
         FROM evidence WHERE parts_order_id = ?1 ORDER BY created_at DESC"
    ) {
        Ok(s) => s,
        Err(e) => return map_err(e),
    };

    let evs: Vec<Evidence> = match stmt.query_map(params![id], |row| {
        Ok(Evidence {
            id: row.get(0)?,
            parts_order_id: row.get(1)?,
            evidence_type: row.get(2)?,
            title: row.get(3)?,
            description: row.get(4)?,
            url: row.get(5)?,
            uploaded_by: row.get(6)?,
            created_at: row.get(7)?,
        })
    }) {
        Ok(rows) => rows.filter_map(|r| r.ok()).collect(),
        Err(e) => return map_err(e),
    };

    HttpResponse::Ok().json(ApiResponse::ok(evs))
}

pub async fn create_evidence(
    req: HttpRequest,
    state: web::Data<AppState>,
    body: web::Json<CreateEvidenceRequest>,
) -> HttpResponse {
    let user = match get_current_user(&req, &state) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error("请先登录")),
    };

    let mut conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error("数据库错误")),
    };

    let exists: i64 = match conn.query_row(
        "SELECT COUNT(*) FROM parts_orders WHERE id = ?1",
        params![body.parts_order_id],
        |r| r.get(0),
    ) {
        Ok(v) => v,
        Err(_) => 0,
    };
    if exists == 0 {
        return HttpResponse::NotFound().json(ApiResponse::<()>::error("关联的备件申请单不存在"));
    }

    let now = now_str();
    match conn.execute(
        "INSERT INTO evidence (parts_order_id, evidence_type, title, description,
            url, uploaded_by, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![body.parts_order_id, body.evidence_type, body.title, body.description,
            body.url, user.display_name, now],
    ) {
        Ok(_) => HttpResponse::Ok().json(ApiResponse::ok(serde_json::json!({"status": "created"}))),
        Err(e) => map_err(e),
    }
}

pub async fn get_month_end_queue(
    req: HttpRequest,
    state: web::Data<AppState>,
) -> HttpResponse {
    let user = get_current_user(&req, &state);
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error("数据库错误")),
    };

    let mut stmt = match conn.prepare(
        "SELECT id, order_no, title, status, current_handler, owner, warning_level,
            priority, deadline, customer_name, parts_name
         FROM parts_orders
         ORDER BY CASE warning_level WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 WHEN 'low' THEN 4 END,
                  deadline ASC NULLS LAST, created_at DESC"
    ) {
        Ok(s) => s,
        Err(e) => return map_err(e),
    };

    let now_ts = Utc::now().timestamp();
    let items: Vec<QueueItem> = match stmt.query_map([], |row| {
        let deadline: Option<String> = row.get(8)?;
        let overdue_days = deadline.as_ref().and_then(|d| {
            chrono::DateTime::parse_from_rfc3339(d).ok()
                .map(|dt| (now_ts - dt.timestamp()) / 86400)
        }).unwrap_or(0);

        Ok(QueueItem {
            id: row.get(0)?,
            order_no: row.get(1)?,
            title: row.get(2)?,
            status: row.get(3)?,
            current_handler: row.get(4)?,
            owner: row.get(5)?,
            warning_level: row.get(6)?,
            priority: row.get(7)?,
            deadline,
            customer_name: row.get(9)?,
            parts_name: row.get(10)?,
            overdue_days,
        })
    }) {
        Ok(rows) => rows.filter_map(|r| r.ok()).collect(),
        Err(e) => return map_err(e),
    };

    HttpResponse::Ok().json(ApiResponse::ok(items))
}

pub async fn get_outcomes_summary(
    req: HttpRequest,
    state: web::Data<AppState>,
    body: web::Json<OutcomeSummaryRequest>,
) -> HttpResponse {
    let user = get_current_user(&req, &state);
    let conn = match state.db.lock() {
        Ok(c) => c,
        Err(_) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error("数据库错误")),
    };

    match db::get_latest_outcome_summaries(&conn, &body.ids, user.as_ref()) {
        Ok(summaries) => {
            use std::collections::HashMap;
            let mut map: HashMap<String, LatestOutcomeSummary> = HashMap::new();
            for s in summaries {
                map.insert(s.parts_order_id.clone(), s);
            }
            HttpResponse::Ok().json(ApiResponse::ok(map))
        }
        Err(e) => map_err(e),
    }
}
