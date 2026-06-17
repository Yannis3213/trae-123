use crate::models::*;
use crate::handlers::auth::{AppState, get_current_user};
use actix_web::{web, HttpResponse, Responder, HttpRequest};
use rusqlite::{params, Row};
use chrono::{Utc, NaiveDate};
use uuid::Uuid;

fn row_to_order(row: &Row) -> Result<MedicationOrder, rusqlite::Error> {
    Ok(MedicationOrder {
        id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
        order_no: row.get(1)?,
        member_id: row.get(2)?,
        member_name: row.get(3)?,
        member_phone: row.get(4)?,
        store_id: row.get(5)?,
        store_name: row.get(6)?,
        diagnosis: row.get(7)?,
        medications: row.get(8)?,
        status: MedicationOrderStatus::from_str(&row.get::<_, String>(9)?).unwrap_or(MedicationOrderStatus::Draft),
        current_stage: row.get(10)?,
        created_by: Uuid::parse_str(&row.get::<_, String>(11)?).unwrap(),
        created_by_name: row.get(12)?,
        assigned_to: row.get::<_, Option<String>>(13)?.map(|s| Uuid::parse_str(&s).unwrap()),
        assigned_to_name: row.get(14)?,
        purchase_info: row.get(15)?,
        reminder_info: row.get(16)?,
        followup_info: row.get(17)?,
        due_date: NaiveDate::parse_from_str(&row.get::<_, String>(18)?, "%Y-%m-%d").unwrap_or_else(|_| Utc::now().date_naive()),
        warning_level: match row.get::<_, String>(19)?.as_str() {
            "near_due" => WarningLevel::NearDue,
            "overdue" => WarningLevel::Overdue,
            _ => WarningLevel::Normal,
        },
        version: row.get(20)?,
        created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(21)?)
            .map(|dt| dt.with_timezone(&Utc)).unwrap_or(Utc::now()),
        updated_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(22)?)
            .map(|dt| dt.with_timezone(&Utc)).unwrap_or(Utc::now()),
        submitted_at: row.get::<_, Option<String>>(23)?.map(|s| {
            chrono::DateTime::parse_from_rfc3339(&s).map(|dt| dt.with_timezone(&Utc)).unwrap_or(Utc::now())
        }),
        archived_at: row.get::<_, Option<String>>(24)?.map(|s| {
            chrono::DateTime::parse_from_rfc3339(&s).map(|dt| dt.with_timezone(&Utc)).unwrap_or(Utc::now())
        }),
    })
}

fn calculate_warning_level(due_date: &NaiveDate) -> String {
    let today = Utc::now().date_naive();
    if due_date < &today {
        "overdue".to_string()
    } else if due_date <= &(today + chrono::Duration::days(3)) {
        "near_due".to_string()
    } else {
        "normal".to_string()
    }
}

fn add_audit_remark(
    conn: &rusqlite::Connection,
    order_id: &Uuid,
    action: &str,
    from_status: Option<&str>,
    to_status: Option<&str>,
    remark: &str,
    operator_id: &Uuid,
    operator_name: &str,
) -> Result<(), rusqlite::Error> {
    let id = Uuid::new_v4().to_string();
    conn.execute(
        r#"INSERT INTO audit_remarks
           (id, order_id, action, from_status, to_status, remark, operator_id, operator_name)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"#,
        params![
            id,
            order_id.to_string(),
            action,
            from_status,
            to_status,
            remark,
            operator_id.to_string(),
            operator_name,
        ],
    )?;
    Ok(())
}

fn add_processing_record(
    conn: &rusqlite::Connection,
    order_id: &Uuid,
    stage: &str,
    action: &str,
    operator_id: &Uuid,
    operator_name: &str,
    detail: Option<&str>,
) -> Result<(), rusqlite::Error> {
    let id = Uuid::new_v4().to_string();
    conn.execute(
        r#"INSERT INTO processing_records
           (id, order_id, stage, action, operator_id, operator_name, detail)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)"#,
        params![
            id,
            order_id.to_string(),
            stage,
            action,
            operator_id.to_string(),
            operator_name,
            detail,
        ],
    )?;
    Ok(())
}

pub async fn get_order_list(
    req: HttpRequest,
    state: web::Data<AppState>,
    query: web::Query<OrderListQuery>,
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

    let page = query.page.unwrap_or(1);
    let page_size = query.page_size.unwrap_or(20);
    let offset = (page - 1) * page_size;

    let mut where_clauses: Vec<String> = Vec::new();
    let mut params_vec: Vec<String> = Vec::new();

    if let Some(status) = &query.status {
        where_clauses.push("status = ?".to_string());
        params_vec.push(status.clone());
    }

    if let Some(stage) = &query.stage {
        where_clauses.push("current_stage = ?".to_string());
        params_vec.push(stage.clone());
    }

    if let Some(store_id) = &query.store_id {
        where_clauses.push("store_id = ?".to_string());
        params_vec.push(store_id.clone());
    }

    if let Some(member_name) = &query.member_name {
        where_clauses.push("member_name LIKE ?".to_string());
        params_vec.push(format!("%{}%", member_name));
    }

    if let Some(warning_level) = &query.warning_level {
        where_clauses.push("warning_level = ?".to_string());
        params_vec.push(warning_level.clone());
    }

    match user.role {
        UserRole::StoreClerk | UserRole::Pharmacist => {
            if let Some(store_id) = &user.store_id {
                where_clauses.push("store_id = ?".to_string());
                params_vec.push(store_id.clone());
            }
        }
        UserRole::AreaManager => {
            if let Some(area_id) = &user.area_id {
                // In a real system, we'd join with stores table
                // For now, we'll just show all stores in this demo
            }
        }
        _ => {}
    }

    let where_sql = if where_clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", where_clauses.join(" AND "))
    };

    let count_sql = format!("SELECT COUNT(*) FROM medication_orders {}", where_sql);
    let total: i64 = conn.query_row(&count_sql, params_vec.iter().map(|s| s.as_str()).collect::<Vec<&str>>().as_slice(), |row| row.get(0)).unwrap_or(0);

    let sql = format!(
        "SELECT id, order_no, member_id, member_name, member_phone,
                store_id, store_name, diagnosis, medications, status,
                current_stage, created_by, created_by_name, assigned_to,
                assigned_to_name, purchase_info, reminder_info, followup_info,
                due_date, warning_level, version, created_at, updated_at,
                submitted_at, archived_at
         FROM medication_orders
         {}
         ORDER BY created_at DESC
         LIMIT ? OFFSET ?",
        where_sql
    );

    let mut params_final: Vec<&str> = params_vec.iter().map(|s| s.as_str()).collect();
    params_final.push(&page_size.to_string());
    params_final.push(&offset.to_string());

    let mut stmt = conn.prepare(&sql).unwrap();
    let orders: Vec<MedicationOrder> = stmt
        .query_map(params_final.as_slice(), |row| row_to_order(row))
        .unwrap()
        .filter_map(|r| r.ok())
        .collect();

    let total_pages = (total as f64 / page_size as f64).ceil() as u32;

    HttpResponse::Ok().json(PaginatedResponse {
        items: orders,
        total,
        page,
        page_size,
        total_pages,
    })
}

pub async fn get_order_detail(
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

    let result = conn.query_row(
        r#"SELECT id, order_no, member_id, member_name, member_phone,
                  store_id, store_name, diagnosis, medications, status,
                  current_stage, created_by, created_by_name, assigned_to,
                  assigned_to_name, purchase_info, reminder_info, followup_info,
                  due_date, warning_level, version, created_at, updated_at,
                  submitted_at, archived_at
           FROM medication_orders WHERE id = ?1"#,
        params![id.to_string()],
        |row| row_to_order(row),
    );

    match result {
        Ok(order) => HttpResponse::Ok().json(order),
        Err(_) => HttpResponse::NotFound().json(serde_json::json!({"error": "会员用药单不存在"})),
    }
}

pub async fn create_order(
    req: HttpRequest,
    state: web::Data<AppState>,
    body: web::Json<CreateMedicationOrderRequest>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::RegistrationClerk) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限创建会员用药单"}));
    }

    let mut conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let id = Uuid::new_v4();
    let order_no = format!("HYD{}", Utc::now().format("%Y%m%d%H%M%S"));
    let due_date = match NaiveDate::parse_from_str(&body.due_date, "%Y-%m-%d") {
        Ok(d) => d,
        Err(_) => return HttpResponse::BadRequest().json(serde_json::json!({"error": "日期格式错误"})),
    };
    let warning_level = calculate_warning_level(&due_date);

    let tx = conn.transaction().unwrap();

    let result = tx.execute(
        r#"INSERT INTO medication_orders
           (id, order_no, member_id, member_name, member_phone,
            store_id, store_name, diagnosis, medications, status,
            current_stage, created_by, created_by_name, due_date, warning_level)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)"#,
        params![
            id.to_string(),
            order_no,
            body.member_id,
            body.member_name,
            body.member_phone,
            body.store_id,
            body.store_name,
            body.diagnosis,
            body.medications,
            "pending_submit",
            "registration",
            user.id.to_string(),
            user.name,
            body.due_date,
            warning_level,
        ],
    );

    if result.is_err() {
        tx.rollback().unwrap();
        return HttpResponse::InternalServerError().json(serde_json::json!({"error": "创建失败"}));
    }

    add_audit_remark(
        &tx,
        &id,
        "创建",
        None,
        Some("pending_submit"),
        "创建会员用药单",
        &user.id,
        &user.name,
    ).ok();

    add_processing_record(
        &tx,
        &id,
        "registration",
        "create",
        &user.id,
        &user.name,
        Some("创建会员用药单"),
    ).ok();

    tx.commit().unwrap();

    HttpResponse::Created().json(serde_json::json!({
        "id": id,
        "order_no": order_no,
        "message": "创建成功"
    }))
}

pub async fn update_order(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
    body: web::Json<UpdateMedicationOrderRequest>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::RegistrationClerk) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限修改会员用药单"}));
    }

    let conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let id = match Uuid::parse_str(&order_id) {
        Ok(id) => id,
        Err(_) => return HttpResponse::BadRequest().json(serde_json::json!({"error": "无效的订单ID"})),
    };

    let current_version: i32 = match conn.query_row(
        "SELECT version FROM medication_orders WHERE id = ?1",
        params![id.to_string()],
        |row| row.get(0),
    ) {
        Ok(v) => v,
        Err(_) => return HttpResponse::NotFound().json(serde_json::json!({"error": "会员用药单不存在"})),
    };

    if current_version != body.version {
        return HttpResponse::Conflict().json(serde_json::json!({
            "error": "并发冲突：数据已被修改，请刷新后重试",
            "current_version": current_version
        }));
    }

    let current_status: String = match conn.query_row(
        "SELECT status FROM medication_orders WHERE id = ?1",
        params![id.to_string()],
        |row| row.get(0),
    ) {
        Ok(s) => s,
        Err(_) => return HttpResponse::NotFound().json(serde_json::json!({"error": "会员用药单不存在"})),
    };

    if current_status != "pending_submit" && current_status != "returned" && current_status != "draft" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可修改"}));
    }

    let mut updates: Vec<String> = Vec::new();
    let mut params_vec: Vec<String> = Vec::new();

    if let Some(diagnosis) = &body.diagnosis {
        updates.push("diagnosis = ?".to_string());
        params_vec.push(diagnosis.clone());
    }
    if let Some(medications) = &body.medications {
        updates.push("medications = ?".to_string());
        params_vec.push(medications.clone());
    }
    if let Some(member_phone) = &body.member_phone {
        updates.push("member_phone = ?".to_string());
        params_vec.push(member_phone.clone());
    }
    if let Some(due_date) = &body.due_date {
        updates.push("due_date = ?".to_string());
        params_vec.push(due_date.clone());
        let d = NaiveDate::parse_from_str(due_date, "%Y-%m-%d").unwrap_or(Utc::now().date_naive());
        updates.push("warning_level = ?".to_string());
        params_vec.push(calculate_warning_level(&d));
    }

    if updates.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "没有需要更新的字段"})));
    }

    updates.push("version = version + 1".to_string());
    updates.push("updated_at = datetime('now')".to_string());

    params_vec.push(id.to_string());

    let sql = format!(
        "UPDATE medication_orders SET {} WHERE id = ?{}",
        updates.join(", "),
        params_vec.len()
    );

    let result = conn.execute(
        &sql,
        params_vec.iter().map(|s| s.as_str()).collect::<Vec<&str>>().as_slice(),
    );

    match result {
        Ok(_) => {
            add_audit_remark(
                &conn,
                &id,
                "修改",
                Some(&current_status),
                Some(&current_status),
                "修改会员用药单信息",
                &user.id,
                &user.name,
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": "更新成功"}))
        }
        Err(_) => HttpResponse::InternalServerError().json(serde_json::json!({"error": "更新失败"})),
    }
}

pub async fn submit_order(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
    body: web::Json<StatusTransitionRequest>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::RegistrationClerk) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限提交"}));
    }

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
        return HttpResponse::Conflict().json(serde_json::json!({
            "error": "并发冲突：数据已被修改，请刷新后重试"
        }));
    }

    if current_status != "pending_submit" && current_status != "returned" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可提交"})));
    }

    let new_status = "submitted";
    let new_stage = "purchase";

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2, version = version + 1,
               updated_at = datetime('now'), submitted_at = datetime('now')
           WHERE id = ?3"#,
        params![new_status, new_stage, id.to_string()],
    );

    match result {
        Ok(_) => {
            add_audit_remark(
                &conn,
                &id,
                "提交",
                Some(&current_status),
                Some(new_status),
                &body.remark,
                &user.id,
                &user.name,
            ).ok();

            add_processing_record(
                &conn,
                &id,
                "registration",
                "submit",
                &user.id,
                &user.name,
                Some(&format!("提交会员用药单：{}", body.remark)),
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": "提交成功"}))
        }
        Err(_) => HttpResponse::InternalServerError().json(serde_json::json!({"error": "提交失败"})),
    }
}

pub async fn start_purchase(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
    body: web::Json<StatusTransitionRequest>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::AuditSupervisor | UserRole::StoreClerk) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限办理购药"}));
    }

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

    if current_status != "submitted" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可开始购药"})));
    }

    let new_status = "in_purchase";
    let new_stage = "purchase";

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2, assigned_to = ?3,
               assigned_to_name = ?4, version = version + 1, updated_at = datetime('now')
           WHERE id = ?5"#,
        params![new_status, new_stage, user.id.to_string(), user.name, id.to_string()],
    );

    match result {
        Ok(_) => {
            add_audit_remark(
                &conn,
                &id,
                "开始购药",
                Some(&current_status),
                Some(new_status),
                &body.remark,
                &user.id,
                &user.name,
            ).ok();

            add_processing_record(
                &conn,
                &id,
                "purchase",
                "start",
                &user.id,
                &user.name,
                Some(&format!("开始购药办理：{}", body.remark)),
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": "开始购药"}))
        }
        Err(_) => HttpResponse::InternalServerError().json(serde_json::json!({"error": "操作失败"})),
    }
}

pub async fn complete_purchase(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
    body: web::Json<PurchaseInfoRequest>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::AuditSupervisor | UserRole::StoreClerk) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限完成购药"}));
    }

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

    if current_status != "in_purchase" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可完成购药"})));
    }

    let new_status = "purchase_completed";
    let new_stage = "reminder";

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2, purchase_info = ?3,
               version = version + 1, updated_at = datetime('now')
           WHERE id = ?4"#,
        params![new_status, new_stage, body.purchase_info, id.to_string()],
    );

    match result {
        Ok(_) => {
            add_audit_remark(
                &conn,
                &id,
                "完成购药",
                Some(&current_status),
                Some(new_status),
                "购药完成，进入用药提醒阶段",
                &user.id,
                &user.name,
            ).ok();

            add_processing_record(
                &conn,
                &id,
                "purchase",
                "complete",
                &user.id,
                &user.name,
                Some(&format!("购药完成：{}", body.purchase_info)),
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": "购药完成"}))
        }
        Err(_) => HttpResponse::InternalServerError().json(serde_json::json!({"error": "操作失败"})),
    }
}

pub async fn start_reminder(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
    body: web::Json<StatusTransitionRequest>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::Pharmacist | UserRole::AuditSupervisor) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限进行用药提醒"}));
    }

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

    if current_status != "purchase_completed" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可开始用药提醒"})));
    }

    let new_status = "in_reminder";
    let new_stage = "reminder";

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2, assigned_to = ?3,
               assigned_to_name = ?4, version = version + 1, updated_at = datetime('now')
           WHERE id = ?5"#,
        params![new_status, new_stage, user.id.to_string(), user.name, id.to_string()],
    );

    match result {
        Ok(_) => {
            add_audit_remark(
                &conn,
                &id,
                "开始用药提醒",
                Some(&current_status),
                Some(new_status),
                &body.remark,
                &user.id,
                &user.name,
            ).ok();

            add_processing_record(
                &conn,
                &id,
                "reminder",
                "start",
                &user.id,
                &user.name,
                Some("开始用药提醒阶段"),
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": "开始用药提醒"}))
        }
        Err(_) => HttpResponse::InternalServerError().json(serde_json::json!({"error": "操作失败"})),
    }
}

pub async fn complete_reminder(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
    body: web::Json<ReminderInfoRequest>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::Pharmacist | UserRole::AuditSupervisor) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限完成用药提醒"})));
    }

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

    if current_status != "in_reminder" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可完成用药提醒"})));
    }

    let new_status = "reminder_completed";
    let new_stage = "followup";

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2, reminder_info = ?3,
               version = version + 1, updated_at = datetime('now')
           WHERE id = ?4"#,
        params![new_status, new_stage, body.reminder_info, id.to_string()],
    );

    match result {
        Ok(_) => {
            add_audit_remark(
                &conn,
                &id,
                "完成用药提醒",
                Some(&current_status),
                Some(new_status),
                "用药提醒完成，进入回访登记阶段",
                &user.id,
                &user.name,
            ).ok();

            add_processing_record(
                &conn,
                &id,
                "reminder",
                "complete",
                &user.id,
                &user.name,
                Some(&format!("用药提醒完成：{}", body.reminder_info)),
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": "用药提醒完成"}))
        }
        Err(_) => HttpResponse::InternalServerError().json(serde_json::json!({"error": "操作失败"})),
    }
}

pub async fn start_followup(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
    body: web::Json<StatusTransitionRequest>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::AuditSupervisor | UserRole::StoreClerk) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限进行回访登记"})));
    }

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

    if current_status != "reminder_completed" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可开始回访"})));
    }

    let new_status = "in_followup";
    let new_stage = "followup";

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2, assigned_to = ?3,
               assigned_to_name = ?4, version = version + 1, updated_at = datetime('now')
           WHERE id = ?5"#,
        params![new_status, new_stage, user.id.to_string(), user.name, id.to_string()],
    );

    match result {
        Ok(_) => {
            add_audit_remark(
                &conn,
                &id,
                "开始回访",
                Some(&current_status),
                Some(new_status),
                &body.remark,
                &user.id,
                &user.name,
            ).ok();

            add_processing_record(
                &conn,
                &id,
                "followup",
                "start",
                &user.id,
                &user.name,
                Some("开始回访登记阶段"),
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": "开始回访登记"}))
        }
        Err(_) => HttpResponse::InternalServerError().json(serde_json::json!({"error": "操作失败"})),
    }
}

pub async fn complete_followup(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
    body: web::Json<FollowupInfoRequest>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::AuditSupervisor | UserRole::StoreClerk) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限完成回访"})));
    }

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

    if current_status != "in_followup" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可完成回访"})));
    }

    let new_status = "followup_completed";
    let new_stage = "review";

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2, followup_info = ?3,
               version = version + 1, updated_at = datetime('now')
           WHERE id = ?4"#,
        params![new_status, new_stage, body.followup_info, id.to_string()],
    );

    match result {
        Ok(_) => {
            add_audit_remark(
                &conn,
                &id,
                "完成回访",
                Some(&current_status),
                Some(new_status),
                "回访完成，等待复核归档",
                &user.id,
                &user.name,
            ).ok();

            add_processing_record(
                &conn,
                &id,
                "followup",
                "complete",
                &user.id,
                &user.name,
                Some(&format!("回访完成：{}", body.followup_info)),
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": "回访完成"}))
        }
        Err(_) => HttpResponse::InternalServerError().json(serde_json::json!({"error": "操作失败"})),
    }
}

pub async fn return_order(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
    body: web::Json<StatusTransitionRequest>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::AuditSupervisor | UserRole::ReviewManager) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限退回"})));
    }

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

    let can_return = matches!(
        current_status.as_str(),
        "submitted" | "in_purchase" | "purchase_completed" |
        "in_reminder" | "reminder_completed" | "in_followup" |
        "followup_completed" | "reviewing"
    );

    if !can_return {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可退回"})));
    }

    let new_status = "returned";
    let new_stage = "registration";

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2, version = version + 1,
               updated_at = datetime('now')
           WHERE id = ?3"#,
        params![new_status, new_stage, id.to_string()],
    );

    match result {
        Ok(_) => {
            add_audit_remark(
                &conn,
                &id,
                "退回",
                Some(&current_status),
                Some(new_status),
                &body.remark,
                &user.id,
                &user.name,
            ).ok();

            add_processing_record(
                &conn,
                &id,
                "registration",
                "return",
                &user.id,
                &user.name,
                Some(&format!("退回原因：{}", body.remark)),
            ).ok();

            let exception_id = Uuid::new_v4();
            conn.execute(
                r#"INSERT INTO exception_records
                   (id, order_id, exception_type, description, reported_by, reported_by_name)
                   VALUES (?1, ?2, ?3, ?4, ?5, ?6)"#,
                params![
                    exception_id.to_string(),
                    id.to_string(),
                    "returned",
                    &body.remark,
                    user.id.to_string(),
                    user.name,
                ],
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": "已退回"}))
        }
        Err(_) => HttpResponse::InternalServerError().json(serde_json::json!({"error": "操作失败"})),
    }
}

pub async fn review_order(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
    body: web::Json<StatusTransitionRequest>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::ReviewManager) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限复核"})));
    }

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

    if current_status != "followup_completed" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可复核"})));
    }

    let new_status = "reviewing";
    let new_stage = "review";

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2, version = version + 1,
               updated_at = datetime('now')
           WHERE id = ?3"#,
        params![new_status, new_stage, id.to_string()],
    );

    match result {
        Ok(_) => {
            add_audit_remark(
                &conn,
                &id,
                "开始复核",
                Some(&current_status),
                Some(new_status),
                &body.remark,
                &user.id,
                &user.name,
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": "开始复核"}))
        }
        Err(_) => HttpResponse::InternalServerError().json(serde_json::json!({"error": "操作失败"})),
    }
}

pub async fn archive_order(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
    body: web::Json<StatusTransitionRequest>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().unwrap_or("")),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::ReviewManager) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限归档"})));
    }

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

    if current_status != "reviewing" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可归档"})));
    }

    let new_status = "archived";
    let new_stage = "archived";

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2, version = version + 1,
               updated_at = datetime('now'), archived_at = datetime('now')
           WHERE id = ?3"#,
        params![new_status, new_stage, id.to_string()],
    );

    match result {
        Ok(_) => {
            add_audit_remark(
                &conn,
                &id,
                "归档",
                Some(&current_status),
                Some(new_status),
                &body.remark,
                &user.id,
                &user.name,
            ).ok();

            add_processing_record(
                &conn,
                &id,
                "review",
                "archive",
                &user.id,
                &user.name,
                Some("复核完成，已归档"),
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": "已归档"}))
        }
        Err(_) => HttpResponse::InternalServerError().json(serde_json::json!({"error": "操作失败"})),
    }
}
