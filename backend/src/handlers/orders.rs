use crate::models::*;
use crate::handlers::auth::{AppState, get_current_user};
use actix_web::{web, HttpResponse, Responder, HttpRequest};
use rusqlite::{params, Row, Connection, params_from_iter};
use chrono::{Utc, NaiveDate};
use uuid::Uuid;

pub fn row_to_order(row: &Row) -> Result<MedicationOrder, rusqlite::Error> {
    Ok(MedicationOrder {
        id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
        order_no: row.get(1)?,
        member_id: row.get(2)?,
        member_name: row.get(3)?,
        member_phone: row.get(4)?,
        store_id: row.get(5)?,
        store_name: row.get(6)?,
        area_id: row.get(7)?,
        area_name: row.get(8)?,
        diagnosis: row.get(9)?,
        medications: row.get(10)?,
        status: MedicationOrderStatus::from_str(&row.get::<_, String>(11)?).unwrap_or(MedicationOrderStatus::Draft),
        current_stage: row.get(12)?,
        created_by: Uuid::parse_str(&row.get::<_, String>(13)?).unwrap(),
        created_by_name: row.get(14)?,
        assigned_to: row.get::<_, Option<String>>(15)?.map(|s| Uuid::parse_str(&s).unwrap()),
        assigned_to_name: row.get(16)?,
        responsible_person_id: row.get::<_, Option<String>>(17)?.map(|s| Uuid::parse_str(&s).unwrap()),
        responsible_person_name: row.get(18)?,
        purchase_info: row.get(19)?,
        reminder_info: row.get(20)?,
        followup_info: row.get(21)?,
        due_date: NaiveDate::parse_from_str(&row.get::<_, String>(22)?, "%Y-%m-%d").unwrap_or_else(|_| Utc::now().date_naive()),
        stage_timeout_at: row.get::<_, Option<String>>(23)?.map(|s| {
            chrono::DateTime::parse_from_rfc3339(&s).map(|dt| dt.with_timezone(&Utc)).unwrap_or(Utc::now())
        }),
        warning_level: match row.get::<_, String>(24)?.as_str() {
            "near_due" => WarningLevel::NearDue,
            "overdue" => WarningLevel::Overdue,
            _ => WarningLevel::Normal,
        },
        version: row.get(25)?,
        created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(26)?)
            .map(|dt| dt.with_timezone(&Utc)).unwrap_or(Utc::now()),
        updated_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(27)?)
            .map(|dt| dt.with_timezone(&Utc)).unwrap_or(Utc::now()),
        submitted_at: row.get::<_, Option<String>>(28)?.map(|s| {
            chrono::DateTime::parse_from_rfc3339(&s).map(|dt| dt.with_timezone(&Utc)).unwrap_or(Utc::now())
        }),
        archived_at: row.get::<_, Option<String>>(29)?.map(|s| {
            chrono::DateTime::parse_from_rfc3339(&s).map(|dt| dt.with_timezone(&Utc)).unwrap_or(Utc::now())
        }),
    })
}

const ORDER_SELECT_SQL: &str = r#"SELECT id, order_no, member_id, member_name, member_phone,
        store_id, store_name, area_id, area_name,
        diagnosis, medications, status, current_stage,
        created_by, created_by_name, assigned_to, assigned_to_name,
        responsible_person_id, responsible_person_name,
        purchase_info, reminder_info, followup_info,
        due_date, stage_timeout_at, warning_level, version,
        created_at, updated_at, submitted_at, archived_at
   FROM medication_orders"#;

pub fn can_access_order(user: &User, order_store: &str, order_area: &str) -> bool {
    match user.role {
        UserRole::ReviewManager => true,
        UserRole::AreaManager => {
            user.area_id.as_ref().map(|a| a == order_area).unwrap_or(false)
        }
        UserRole::AuditSupervisor => {
            user.area_id.as_ref().map(|a| a == order_area).unwrap_or(false)
        }
        UserRole::StoreClerk | UserRole::Pharmacist | UserRole::RegistrationClerk => {
            user.store_id.as_ref().map(|s| s == order_store).unwrap_or(false)
        }
    }
}

pub fn apply_scope_filter(user: &User, clauses: &mut Vec<String>, params: &mut Vec<String>) {
    match user.role {
        UserRole::ReviewManager => {}
        UserRole::AreaManager | UserRole::AuditSupervisor => {
            if let Some(aid) = &user.area_id {
                clauses.push("area_id = ?".to_string());
                params.push(aid.clone());
            }
        }
        UserRole::StoreClerk | UserRole::Pharmacist | UserRole::RegistrationClerk => {
            if let Some(sid) = &user.store_id {
                clauses.push("store_id = ?".to_string());
                params.push(sid.clone());
            }
        }
    }
}

pub fn log_unauthorized_access(
    conn: &Connection,
    order_id: &Uuid,
    action: &str,
    user: &User,
    order_store: &str,
    order_area: &str,
) {
    let ctx = serde_json::json!({
        "attempted_action": action,
        "denied_reason": "门店/区域无权限",
        "user_role": user.role.to_string(),
        "order_scope": { "store_id": order_store, "area_id": order_area }
    }).to_string();
    let _ = conn.execute(
        r#"INSERT INTO audit_remarks
           (id, order_id, action, from_status, to_status, remark,
            operator_id, operator_name, context_info)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"#,
        params![
            Uuid::new_v4().to_string(),
            order_id.to_string(),
            "越权访问拒绝",
            None::<String>,
            None::<String>,
            format!("角色 {} 尝试 {}，被门店/区域权限边界拒绝", user.name, action),
            user.id.to_string(),
            user.name,
            Some(ctx),
        ],
    );
}

pub fn log_role_denied(
    conn: &Connection,
    order_id: &Uuid,
    action: &str,
    user: &User,
    order_store: &str,
    order_area: &str,
    required_roles: &str,
) {
    let ctx = serde_json::json!({
        "attempted_action": action,
        "denied_reason": "角色无权限",
        "user_role": user.role.to_string(),
        "order_scope": { "store_id": order_store, "area_id": order_area },
        "required_roles": required_roles
    }).to_string();
    let _ = conn.execute(
        r#"INSERT INTO audit_remarks
           (id, order_id, action, from_status, to_status, remark,
            operator_id, operator_name, context_info)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"#,
        params![
            Uuid::new_v4().to_string(),
            order_id.to_string(),
            "越权访问拒绝",
            None::<String>,
            None::<String>,
            format!("角色 {} 尝试 {}，被角色权限边界拒绝（需要{}）", user.name, action, required_roles),
            user.id.to_string(),
            user.name,
            Some(ctx),
        ],
    );
}

pub fn calculate_warning_level(due_date: &NaiveDate) -> String {
    let today = Utc::now().date_naive();
    if due_date < &today {
        "overdue".to_string()
    } else if due_date <= &(today + chrono::Duration::days(3)) {
        "near_due".to_string()
    } else {
        "normal".to_string()
    }
}

pub fn add_audit_remark(
    conn: &Connection,
    order_id: &Uuid,
    action: &str,
    from_status: Option<&str>,
    to_status: Option<&str>,
    remark: &str,
    operator_id: &Uuid,
    operator_name: &str,
) -> Result<(), rusqlite::Error> {
    add_audit_remark_with_ctx(conn, order_id, action, from_status, to_status, remark, operator_id, operator_name, None)
}

pub fn add_audit_remark_with_ctx(
    conn: &Connection,
    order_id: &Uuid,
    action: &str,
    from_status: Option<&str>,
    to_status: Option<&str>,
    remark: &str,
    operator_id: &Uuid,
    operator_name: &str,
    context_info: Option<&str>,
) -> Result<(), rusqlite::Error> {
    let id = Uuid::new_v4().to_string();
    conn.execute(
        r#"INSERT INTO audit_remarks
           (id, order_id, action, from_status, to_status, remark, operator_id, operator_name, context_info)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"#,
        params![
            id,
            order_id.to_string(),
            action,
            from_status,
            to_status,
            remark,
            operator_id.to_string(),
            operator_name,
            context_info,
        ],
    )?;
    Ok(())
}

pub fn add_processing_record(
    conn: &Connection,
    order_id: &Uuid,
    stage: &str,
    action: &str,
    operator_id: &Uuid,
    operator_name: &str,
    detail: Option<&str>,
) -> Result<(), rusqlite::Error> {
    add_processing_record_with_ctx(conn, order_id, stage, action, operator_id, operator_name, detail, None)
}

pub fn add_processing_record_with_ctx(
    conn: &Connection,
    order_id: &Uuid,
    stage: &str,
    action: &str,
    operator_id: &Uuid,
    operator_name: &str,
    detail: Option<&str>,
    context_info: Option<&str>,
) -> Result<(), rusqlite::Error> {
    let id = Uuid::new_v4().to_string();
    conn.execute(
        r#"INSERT INTO processing_records
           (id, order_id, stage, action, operator_id, operator_name, detail, context_info)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"#,
        params![
            id,
            order_id.to_string(),
            stage,
            action,
            operator_id.to_string(),
            operator_name,
            detail,
            context_info,
        ],
    )?;
    Ok(())
}

pub fn add_exception_record(
    conn: &Connection,
    order_id: &Uuid,
    exception_type: &str,
    description: &str,
    reported_by: &Uuid,
    reported_by_name: &str,
) -> Result<(), rusqlite::Error> {
    add_exception_record_with_responsible(conn, order_id, exception_type, description, reported_by, reported_by_name, None, None)
}

pub fn add_exception_record_with_responsible(
    conn: &Connection,
    order_id: &Uuid,
    exception_type: &str,
    description: &str,
    reported_by: &Uuid,
    reported_by_name: &str,
    responsible_person_id: Option<&Uuid>,
    responsible_person_name: Option<&str>,
) -> Result<(), rusqlite::Error> {
    let id = Uuid::new_v4().to_string();
    let rid_str = responsible_person_id.map(|u| u.to_string());
    conn.execute(
        r#"INSERT INTO exception_records
           (id, order_id, exception_type, description, reported_by, reported_by_name,
            responsible_person_id, responsible_person_name)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"#,
        params![
            id,
            order_id.to_string(),
            exception_type,
            description,
            reported_by.to_string(),
            reported_by_name,
            rid_str,
            responsible_person_name,
        ],
    )?;
    Ok(())
}

fn check_version_and_get_status(
    conn: &Connection,
    order_id: &Uuid,
    expected_version: i32,
) -> Result<(String, i32), HttpResponse> {
    let result: Result<(String, i32), rusqlite::Error> = conn.query_row(
        "SELECT status, version FROM medication_orders WHERE id = ?1",
        params![order_id.to_string()],
        |row| Ok((row.get::<_, String>(0)?, row.get::<_, i32>(1)?)),
    );

    match result {
        Ok((status, version)) => {
            if version != expected_version {
                Err(HttpResponse::Conflict().json(serde_json::json!({
                    "error": "并发冲突：数据已被修改，请刷新后重试"
                })))
            } else {
                Ok((status, version))
            }
        }
        Err(_) => Err(HttpResponse::NotFound().json(serde_json::json!({
            "error": "会员用药单不存在"
        }))),
    }
}

fn get_order_scope(
    conn: &Connection,
    order_id: &Uuid,
) -> Result<(String, String), HttpResponse> {
    let r: Result<(String, String), rusqlite::Error> = conn.query_row(
        "SELECT store_id, area_id FROM medication_orders WHERE id = ?1",
        params![order_id.to_string()],
        |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)),
    );
    r.map_err(|_| HttpResponse::NotFound().json(serde_json::json!({"error": "会员用药单不存在"})))
}

fn check_scope_access(
    conn: &Connection,
    order_id: &Uuid,
    user: &User,
    action: &str,
) -> Result<(String, String), HttpResponse> {
    let (store, area) = get_order_scope(conn, order_id)?;
    if !can_access_order(user, &store, &area) {
        log_unauthorized_access(conn, order_id, action, user, &store, &area);
        return Err(HttpResponse::Forbidden().json(serde_json::json!({
            "error": format!("无权对该门店/区域的单据执行{}", action)
        })));
    }
    Ok((store, area))
}

pub async fn get_order_list(
    req: HttpRequest,
    state: web::Data<AppState>,
    query: web::Query<OrderListQuery>,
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

    let page = query.page.unwrap_or(1);
    let page_size = query.page_size.unwrap_or(20);
    let offset = (page - 1) * page_size;

    let mut where_clauses: Vec<String> = Vec::new();
    let mut params_vec: Vec<String> = Vec::new();

    if let Some(status) = &query.status {
        if !status.is_empty() {
            where_clauses.push("status = ?".to_string());
            params_vec.push(status.clone());
        }
    }

    if let Some(stage) = &query.stage {
        if !stage.is_empty() {
            where_clauses.push("current_stage = ?".to_string());
            params_vec.push(stage.clone());
        }
    }

    if let Some(store_id) = &query.store_id {
        if !store_id.is_empty() {
            where_clauses.push("store_id = ?".to_string());
            params_vec.push(store_id.clone());
        }
    }

    if let Some(member_name) = &query.member_name {
        if !member_name.is_empty() {
            where_clauses.push("member_name LIKE ?".to_string());
            params_vec.push(format!("%{}%", member_name));
        }
    }

    if let Some(warning_level) = &query.warning_level {
        if !warning_level.is_empty() {
            where_clauses.push("warning_level = ?".to_string());
            params_vec.push(warning_level.clone());
        }
    }

    apply_scope_filter(&user, &mut where_clauses, &mut params_vec);

    let where_sql = if where_clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", where_clauses.join(" AND "))
    };

    let count_sql = format!("SELECT COUNT(*) FROM medication_orders {}", where_sql);
    let count_params: Vec<&str> = params_vec.iter().map(|s| s.as_str()).collect();
    let total: i64 = conn.query_row(&count_sql, params_from_iter(count_params.iter().copied()), |row| row.get(0)).unwrap_or(0);

    let sql = format!(
        "{}
         {}
         ORDER BY CASE warning_level
             WHEN 'overdue' THEN 0
             WHEN 'near_due' THEN 1
             ELSE 2
         END, due_date ASC, created_at DESC
         LIMIT ? OFFSET ?",
        ORDER_SELECT_SQL,
        where_sql
    );

    let mut params_final: Vec<String> = params_vec.clone();
    params_final.push(page_size.to_string());
    params_final.push(offset.to_string());
    let params_refs: Vec<&str> = params_final.iter().map(|s| s.as_str()).collect();

    let mut stmt = match conn.prepare(&sql) {
        Ok(s) => s,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "查询失败"})),
    };

    let orders: Vec<MedicationOrder> = stmt
        .query_map(params_from_iter(params_refs.iter().copied()), |row| row_to_order(row))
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

pub async fn get_my_queue(
    req: HttpRequest,
    state: web::Data<AppState>,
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

    let (status_in, stage_in): (Option<Vec<&str>>, Option<Vec<&str>>) = match user.role {
        UserRole::RegistrationClerk => {
            (Some(vec!["pending_submit", "returned", "draft"]), None)
        }
        UserRole::StoreClerk => {
            (Some(vec!["submitted", "in_purchase", "reminder_completed", "in_followup"]), None)
        }
        UserRole::Pharmacist => {
            (Some(vec!["purchase_completed", "in_reminder"]), None)
        }
        UserRole::AuditSupervisor => {
            (None, None)
        }
        UserRole::ReviewManager => {
            (Some(vec!["followup_completed", "reviewing"]), None)
        }
        UserRole::AreaManager => {
            (None, None)
        }
    };

    let mut where_clauses: Vec<String> = vec!["status != 'archived'".to_string()];
    let mut params_vec: Vec<String> = Vec::new();

    if let Some(statuses) = status_in {
        let placeholders: Vec<String> = statuses.iter().enumerate().map(|(i, _)| format!("?{}", params_vec.len() + i + 1)).collect();
        where_clauses.push(format!("status IN ({})", placeholders.join(", ")));
        params_vec.extend(statuses.iter().map(|s| s.to_string()));
    }

    if let Some(stages) = stage_in {
        let placeholders: Vec<String> = stages.iter().enumerate().map(|(i, _)| format!("?{}", params_vec.len() + i + 1)).collect();
        where_clauses.push(format!("current_stage IN ({})", placeholders.join(", ")));
        params_vec.extend(stages.iter().map(|s| s.to_string()));
    }

    apply_scope_filter(&user, &mut where_clauses, &mut params_vec);

    let where_sql = format!("WHERE {}", where_clauses.join(" AND "));

    let sql = format!(
        "{}
         {}
         ORDER BY CASE warning_level
             WHEN 'overdue' THEN 0
             WHEN 'near_due' THEN 1
             ELSE 2
         END, due_date ASC, created_at DESC
         LIMIT 100",
        ORDER_SELECT_SQL,
        where_sql
    );

    let params_refs: Vec<&str> = params_vec.iter().map(|s| s.as_str()).collect();

    let mut stmt = match conn.prepare(&sql) {
        Ok(s) => s,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "查询失败"})),
    };

    let orders: Vec<MedicationOrder> = stmt
        .query_map(params_from_iter(params_refs.iter().copied()), |row| row_to_order(row))
        .unwrap()
        .filter_map(|r| r.ok())
        .collect();

    HttpResponse::Ok().json(orders)
}

pub async fn get_order_detail(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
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

    let result: Result<(String, String), rusqlite::Error> = conn.query_row(
        "SELECT store_id, area_id FROM medication_orders WHERE id = ?1",
        params![id.to_string()],
        |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)),
    );

    let (order_store, order_area) = match result {
        Ok(v) => v,
        Err(_) => return HttpResponse::NotFound().json(serde_json::json!({"error": "会员用药单不存在"})),
    };

    if !can_access_order(&user, &order_store, &order_area) {
        log_unauthorized_access(&conn, &id, "查看详情", &user, &order_store, &order_area);
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权访问该门店/区域的会员用药单"}));
    }

    let result = conn.query_row(
        &format!("{} WHERE id = ?1", ORDER_SELECT_SQL),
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
        req.headers().get("Authorization").and_then(|h| h.to_str().ok()).unwrap_or(""),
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

    if body.member_id.is_empty() || body.member_name.is_empty() || body.medications.is_empty() || body.diagnosis.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "缺少必要信息：会员编号、姓名、诊断和用药信息不能为空"}));
    }

    let user_store = match &user.store_id {
        Some(s) if !s.is_empty() => s.clone(),
        _ => return HttpResponse::BadRequest().json(serde_json::json!({"error": "登记员账号未绑定门店"})),
    };
    if body.store_id != user_store {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "只能为本门店创建用药单"}));
    }

    let region_result: Result<(String, String), rusqlite::Error> = conn.query_row(
        "SELECT area_id, area_name FROM store_regions WHERE store_id = ?1",
        params![body.store_id],
        |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)),
    );
    let (area_id, area_name) = match region_result {
        Ok(v) => v,
        Err(_) => return HttpResponse::BadRequest().json(serde_json::json!({"error": "无效的门店ID"})),
    };

    let id = Uuid::new_v4();
    let order_no = format!("HYD{}", Utc::now().format("%Y%m%d%H%M%S"));
    let due_date = match NaiveDate::parse_from_str(&body.due_date, "%Y-%m-%d") {
        Ok(d) => d,
        Err(_) => return HttpResponse::BadRequest().json(serde_json::json!({"error": "日期格式错误，应为 YYYY-MM-DD"})),
    };
    let warning_level = calculate_warning_level(&due_date);

    let tx = match conn.transaction() {
        Ok(tx) => tx,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "事务启动失败"})),
    };

    let result = tx.execute(
        r#"INSERT INTO medication_orders
           (id, order_no, member_id, member_name, member_phone,
            store_id, store_name, area_id, area_name,
            diagnosis, medications, status, current_stage,
            created_by, created_by_name, responsible_person_id, responsible_person_name,
            due_date, warning_level)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19)"#,
        params![
            id.to_string(),
            order_no,
            body.member_id,
            body.member_name,
            body.member_phone,
            body.store_id,
            body.store_name,
            area_id,
            area_name,
            body.diagnosis,
            body.medications,
            "pending_submit",
            "registration",
            user.id.to_string(),
            user.name,
            user.id.to_string(),
            user.name,
            body.due_date,
            warning_level,
        ],
    );

    if result.is_err() {
        tx.rollback().ok();
        return HttpResponse::InternalServerError().json(serde_json::json!({"error": "创建失败，可能是订单号重复"}));
    }

    add_audit_remark(
        &tx,
        &id,
        "创建",
        None,
        Some("pending_submit"),
        "创建会员用药单，状态为待提交",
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

    match tx.commit() {
        Ok(_) => HttpResponse::Created().json(serde_json::json!({
            "id": id.to_string(),
            "order_no": order_no,
            "message": "创建成功"
        })),
        Err(_) => HttpResponse::InternalServerError().json(serde_json::json!({"error": "提交事务失败"})),
    }
}

pub async fn update_order(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
    body: web::Json<UpdateMedicationOrderRequest>,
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

    let (order_store, order_area) = match get_order_scope(&conn, &id) {
        Ok(v) => v,
        Err(resp) => return resp,
    };

    if !matches!(user.role, UserRole::RegistrationClerk) {
        log_role_denied(&conn, &id, "修改补正", &user, &order_store, &order_area, "登记员");
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限修改会员用药单"}));
    }

    if let Err(resp) = check_scope_access(&conn, &id, &user, "修改补正") {
        return resp;
    }

    let current_status = match check_version_and_get_status(&conn, &id, body.version) {
        Ok((s, _)) => s,
        Err(resp) => return resp,
    };

    if current_status != "pending_submit" && current_status != "returned" && current_status != "draft" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可修改，仅待提交和已退回可修改"}));
    }

    let mut updates: Vec<String> = Vec::new();
    let mut params_vec: Vec<String> = Vec::new();

    if let Some(diagnosis) = &body.diagnosis {
        if !diagnosis.is_empty() {
            updates.push("diagnosis = ?".to_string());
            params_vec.push(diagnosis.clone());
        }
    }
    if let Some(medications) = &body.medications {
        if !medications.is_empty() {
            updates.push("medications = ?".to_string());
            params_vec.push(medications.clone());
        }
    }
    if let Some(member_phone) = &body.member_phone {
        updates.push("member_phone = ?".to_string());
        params_vec.push(member_phone.clone());
    }
    if let Some(due_date) = &body.due_date {
        if !due_date.is_empty() {
            updates.push("due_date = ?".to_string());
            params_vec.push(due_date.clone());
            let d = NaiveDate::parse_from_str(due_date, "%Y-%m-%d").unwrap_or(Utc::now().date_naive());
            updates.push("warning_level = ?".to_string());
            params_vec.push(calculate_warning_level(&d));
        }
    }

    if updates.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "没有需要更新的字段"}));
    }

    updates.push("version = version + 1".to_string());
    updates.push("updated_at = datetime('now')".to_string());
    params_vec.push(id.to_string());

    let _placeholders: Vec<String> = (1..params_vec.len()).map(|i| format!("?{}", i)).collect();
    let mut sql_parts: Vec<String> = Vec::new();
    for (i, update) in updates.iter().enumerate() {
        if update.contains("version") || update.contains("updated_at") {
            sql_parts.push(update.clone());
        } else {
            sql_parts.push(update.replace("?", &format!("?{}", i + 1)));
        }
    }

    let sql = format!(
        "UPDATE medication_orders SET {} WHERE id = ?{}",
        updates.join(", "),
        params_vec.len()
    );

    let params_refs: Vec<&str> = params_vec.iter().map(|s| s.as_str()).collect();

    let result = conn.execute(&sql, params_from_iter(params_refs.iter().copied()));

    match result {
        Ok(_) => {
            let action = if current_status == "returned" { "补正修改" } else { "修改" };
            add_audit_remark(
                &conn,
                &id,
                action,
                Some(&current_status),
                Some(&current_status),
                "修改会员用药单信息",
                &user.id,
                &user.name,
            ).ok();

            add_processing_record(
                &conn,
                &id,
                "registration",
                "update",
                &user.id,
                &user.name,
                Some("修改会员用药单信息"),
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": "更新成功"}))
        }
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({"error": format!("更新失败: {}", e)})),
    }
}

pub async fn submit_order(
    req: HttpRequest,
    state: web::Data<AppState>,
    order_id: web::Path<String>,
    body: web::Json<StatusTransitionRequest>,
) -> impl Responder {
    let user = match get_current_user(
        req.headers().get("Authorization").and_then(|h| h.to_str().ok()).unwrap_or(""),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::RegistrationClerk) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限提交，请使用登记员账号"}));
    }

    let conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let id = match Uuid::parse_str(&order_id) {
        Ok(id) => id,
        Err(_) => return HttpResponse::BadRequest().json(serde_json::json!({"error": "无效的订单ID"})),
    };

    if let Err(resp) = check_scope_access(&conn, &id, &user, "提交") {
        return resp;
    }

    let current_status = match check_version_and_get_status(&conn, &id, body.version) {
        Ok((s, _)) => s,
        Err(resp) => return resp,
    };

    if current_status != "pending_submit" && current_status != "returned" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可提交"}));
    }

    if body.remark.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "请填写提交备注"}));
    }

    let new_status = "submitted";
    let new_stage = "purchase";

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2, version = version + 1,
               updated_at = datetime('now'), submitted_at = COALESCE(submitted_at, datetime('now')),
               responsible_person_id = ?3, responsible_person_name = ?4
           WHERE id = ?5"#,
        params![new_status, new_stage, user.id.to_string(), user.name, id.to_string()],
    );

    match result {
        Ok(_) => {
            let is_resubmit = current_status == "returned";
            let action = if is_resubmit { "重新提交" } else { "提交" };
            let ctx = if is_resubmit {
                Some(serde_json::json!({
                    "resubmit": true,
                    "previous_status": "returned",
                    "submitter": user.name,
                    "remark": body.remark
                }).to_string())
            } else {
                Some(serde_json::json!({
                    "submitter": user.name,
                    "remark": body.remark,
                    "initial_version": body.version
                }).to_string())
            };

            add_audit_remark_with_ctx(
                &conn,
                &id,
                action,
                Some(&current_status),
                Some(new_status),
                &body.remark,
                &user.id,
                &user.name,
                ctx.as_deref(),
            ).ok();

            add_processing_record(
                &conn,
                &id,
                "registration",
                if is_resubmit { "resubmit" } else { "submit" },
                &user.id,
                &user.name,
                Some(&format!("{}：{}", action, body.remark)),
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": format!("{}成功", action)}))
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
        req.headers().get("Authorization").and_then(|h| h.to_str().ok()).unwrap_or(""),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::AuditSupervisor | UserRole::StoreClerk) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限办理购药，请使用审核主管或门店店员账号"}));
    }

    let conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let id = match Uuid::parse_str(&order_id) {
        Ok(id) => id,
        Err(_) => return HttpResponse::BadRequest().json(serde_json::json!({"error": "无效的订单ID"})),
    };

    if let Err(resp) = check_scope_access(&conn, &id, &user, "开始购药") {
        return resp;
    }

    let current_status = match check_version_and_get_status(&conn, &id, body.version) {
        Ok((s, _)) => s,
        Err(resp) => return resp,
    };

    if current_status != "submitted" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可开始购药，仅已提交状态可开始"}));
    }

    let new_status = "in_purchase";
    let new_stage = "purchase";
    let timeout_at = (Utc::now() + chrono::Duration::hours(24)).to_rfc3339();

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2, assigned_to = ?3,
               assigned_to_name = ?4, responsible_person_id = ?5, responsible_person_name = ?6,
               stage_timeout_at = ?7, version = version + 1, updated_at = datetime('now')
           WHERE id = ?8"#,
        params![new_status, new_stage, user.id.to_string(), user.name,
                user.id.to_string(), user.name, timeout_at, id.to_string()],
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
                Some(&format!("开始办理购药：{}", body.remark)),
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": "已开始购药阶段"}))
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
        req.headers().get("Authorization").and_then(|h| h.to_str().ok()).unwrap_or(""),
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

    if let Err(resp) = check_scope_access(&conn, &id, &user, "完成购药") {
        return resp;
    }

    let current_status = match check_version_and_get_status(&conn, &id, body.version) {
        Ok((s, _)) => s,
        Err(resp) => return resp,
    };

    if current_status != "in_purchase" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可完成购药"}));
    }

    if body.purchase_info.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "请填写购药信息"}));
    }

    let new_status = "purchase_completed";
    let new_stage = "reminder";
    let timeout_at = (Utc::now() + chrono::Duration::hours(12)).to_rfc3339();

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2, purchase_info = ?3,
               responsible_person_id = ?4, responsible_person_name = ?5,
               stage_timeout_at = ?6, version = version + 1, updated_at = datetime('now')
           WHERE id = ?7"#,
        params![new_status, new_stage, body.purchase_info,
                user.id.to_string(), user.name, timeout_at, id.to_string()],
    );

    match result {
        Ok(_) => {
            add_audit_remark(
                &conn,
                &id,
                "完成购药",
                Some(&current_status),
                Some(new_status),
                "购药办理完成，进入用药提醒阶段",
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
                Some(&body.purchase_info),
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": "购药已完成，进入用药提醒阶段"}))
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
        req.headers().get("Authorization").and_then(|h| h.to_str().ok()).unwrap_or(""),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::Pharmacist | UserRole::AuditSupervisor) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限进行用药提醒，请使用执业药师或审核主管账号"}));
    }

    let conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let id = match Uuid::parse_str(&order_id) {
        Ok(id) => id,
        Err(_) => return HttpResponse::BadRequest().json(serde_json::json!({"error": "无效的订单ID"})),
    };

    if let Err(resp) = check_scope_access(&conn, &id, &user, "开始用药提醒") {
        return resp;
    }

    let current_status = match check_version_and_get_status(&conn, &id, body.version) {
        Ok((s, _)) => s,
        Err(resp) => return resp,
    };

    if current_status != "purchase_completed" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可开始用药提醒，仅购药完成状态可开始"}));
    }

    let new_status = "in_reminder";
    let new_stage = "reminder";
    let timeout_at = (Utc::now() + chrono::Duration::hours(12)).to_rfc3339();

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2, assigned_to = ?3,
               assigned_to_name = ?4, responsible_person_id = ?5, responsible_person_name = ?6,
               stage_timeout_at = ?7, version = version + 1, updated_at = datetime('now')
           WHERE id = ?8"#,
        params![new_status, new_stage, user.id.to_string(), user.name,
                user.id.to_string(), user.name, timeout_at, id.to_string()],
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

            HttpResponse::Ok().json(serde_json::json!({"message": "已开始用药提醒阶段"}))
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
        req.headers().get("Authorization").and_then(|h| h.to_str().ok()).unwrap_or(""),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::Pharmacist | UserRole::AuditSupervisor) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限完成用药提醒"}));
    }

    let conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let id = match Uuid::parse_str(&order_id) {
        Ok(id) => id,
        Err(_) => return HttpResponse::BadRequest().json(serde_json::json!({"error": "无效的订单ID"})),
    };

    if let Err(resp) = check_scope_access(&conn, &id, &user, "完成用药提醒") {
        return resp;
    }

    let current_status = match check_version_and_get_status(&conn, &id, body.version) {
        Ok((s, _)) => s,
        Err(resp) => return resp,
    };

    if current_status != "in_reminder" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可完成用药提醒"}));
    }

    if body.reminder_info.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "请填写用药提醒记录"}));
    }

    let new_status = "reminder_completed";
    let new_stage = "followup";

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2, reminder_info = ?3,
               responsible_person_id = ?4, responsible_person_name = ?5,
               version = version + 1, updated_at = datetime('now')
           WHERE id = ?6"#,
        params![new_status, new_stage, body.reminder_info,
                user.id.to_string(), user.name, id.to_string()],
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
                Some(&body.reminder_info),
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": "用药提醒已完成，进入回访登记阶段"}))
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
        req.headers().get("Authorization").and_then(|h| h.to_str().ok()).unwrap_or(""),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::AuditSupervisor | UserRole::StoreClerk) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限进行回访登记，请使用审核主管或门店店员账号"}));
    }

    let conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let id = match Uuid::parse_str(&order_id) {
        Ok(id) => id,
        Err(_) => return HttpResponse::BadRequest().json(serde_json::json!({"error": "无效的订单ID"})),
    };

    if let Err(resp) = check_scope_access(&conn, &id, &user, "开始回访") {
        return resp;
    }

    let current_status = match check_version_and_get_status(&conn, &id, body.version) {
        Ok((s, _)) => s,
        Err(resp) => return resp,
    };

    if current_status != "reminder_completed" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可开始回访，仅用药提醒完成状态可开始"}));
    }

    let new_status = "in_followup";
    let new_stage = "followup";
    let timeout_at = (Utc::now() + chrono::Duration::hours(24)).to_rfc3339();

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2, assigned_to = ?3,
               assigned_to_name = ?4, responsible_person_id = ?5, responsible_person_name = ?6,
               stage_timeout_at = ?7, version = version + 1, updated_at = datetime('now')
           WHERE id = ?8"#,
        params![new_status, new_stage, user.id.to_string(), user.name,
                user.id.to_string(), user.name, timeout_at, id.to_string()],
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

            HttpResponse::Ok().json(serde_json::json!({"message": "已开始回访登记阶段"}))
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
        req.headers().get("Authorization").and_then(|h| h.to_str().ok()).unwrap_or(""),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::AuditSupervisor | UserRole::StoreClerk) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限完成回访"}));
    }

    let conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let id = match Uuid::parse_str(&order_id) {
        Ok(id) => id,
        Err(_) => return HttpResponse::BadRequest().json(serde_json::json!({"error": "无效的订单ID"})),
    };

    if let Err(resp) = check_scope_access(&conn, &id, &user, "完成回访") {
        return resp;
    }

    let current_status = match check_version_and_get_status(&conn, &id, body.version) {
        Ok((s, _)) => s,
        Err(resp) => return resp,
    };

    if current_status != "in_followup" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可完成回访"}));
    }

    if body.followup_info.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "请填写回访登记记录"}));
    }

    let new_status = "followup_completed";
    let new_stage = "review";

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2, followup_info = ?3,
               responsible_person_id = ?4, responsible_person_name = ?5,
               version = version + 1, updated_at = datetime('now')
           WHERE id = ?6"#,
        params![new_status, new_stage, body.followup_info,
                user.id.to_string(), user.name, id.to_string()],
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
                Some(&body.followup_info),
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": "回访已完成，等待复核归档"}))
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
        req.headers().get("Authorization").and_then(|h| h.to_str().ok()).unwrap_or(""),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::AuditSupervisor | UserRole::ReviewManager) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限退回，请使用审核主管或复核负责人账号"}));
    }

    let conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let id = match Uuid::parse_str(&order_id) {
        Ok(id) => id,
        Err(_) => return HttpResponse::BadRequest().json(serde_json::json!({"error": "无效的订单ID"})),
    };

    if let Err(resp) = check_scope_access(&conn, &id, &user, "退回") {
        return resp;
    }

    let current_status = match check_version_and_get_status(&conn, &id, body.version) {
        Ok((s, _)) => s,
        Err(resp) => return resp,
    };

    let can_return = matches!(
        current_status.as_str(),
        "submitted" | "in_purchase" | "purchase_completed" |
        "in_reminder" | "reminder_completed" | "in_followup" |
        "followup_completed" | "reviewing"
    );

    if !can_return {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可退回"}));
    }

    if body.remark.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "请填写退回原因"}));
    }

    let new_status = "returned";
    let new_stage = "registration";
    let return_ctx = serde_json::json!({
        "return_reason": body.remark,
        "returned_by": user.name,
        "returned_from_status": current_status,
        "return_time": Utc::now().to_rfc3339()
    }).to_string();

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2,
               responsible_person_id = ?3, responsible_person_name = ?4,
               version = version + 1, updated_at = datetime('now')
           WHERE id = ?5"#,
        params![new_status, new_stage,
                user.id.to_string(), user.name, id.to_string()],
    );

    match result {
        Ok(_) => {
            add_audit_remark_with_ctx(
                &conn,
                &id,
                "退回",
                Some(&current_status),
                Some(new_status),
                &body.remark,
                &user.id,
                &user.name,
                Some(&return_ctx),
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

            add_exception_record_with_responsible(
                &conn,
                &id,
                "returned",
                &body.remark,
                &user.id,
                &user.name,
                Some(&user.id),
                Some(&user.name),
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": "已退回登记员补正"}))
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
        req.headers().get("Authorization").and_then(|h| h.to_str().ok()).unwrap_or(""),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::ReviewManager) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限复核，请使用复核负责人账号"}));
    }

    let conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let id = match Uuid::parse_str(&order_id) {
        Ok(id) => id,
        Err(_) => return HttpResponse::BadRequest().json(serde_json::json!({"error": "无效的订单ID"})),
    };

    if let Err(resp) = check_scope_access(&conn, &id, &user, "复核") {
        return resp;
    }

    let current_status = match check_version_and_get_status(&conn, &id, body.version) {
        Ok((s, _)) => s,
        Err(resp) => return resp,
    };

    if current_status != "followup_completed" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可开始复核，仅回访完成状态可复核"}));
    }

    let new_status = "reviewing";
    let new_stage = "review";

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2, assigned_to = ?3,
               assigned_to_name = ?4, responsible_person_id = ?5, responsible_person_name = ?6,
               version = version + 1, updated_at = datetime('now')
           WHERE id = ?7"#,
        params![new_status, new_stage, user.id.to_string(), user.name,
                user.id.to_string(), user.name, id.to_string()],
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

            add_processing_record(
                &conn,
                &id,
                "review",
                "start",
                &user.id,
                &user.name,
                Some("开始复核流程"),
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": "已开始复核"}))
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
        req.headers().get("Authorization").and_then(|h| h.to_str().ok()).unwrap_or(""),
        &state,
    ) {
        Some(u) => u,
        None => return HttpResponse::Unauthorized().json(serde_json::json!({"error": "未登录"})),
    };

    if !matches!(user.role, UserRole::ReviewManager) {
        return HttpResponse::Forbidden().json(serde_json::json!({"error": "无权限归档，请使用复核负责人账号"}));
    }

    let conn = match state.db.lock() {
        Ok(conn) => conn,
        Err(_) => return HttpResponse::InternalServerError().json(serde_json::json!({"error": "数据库连接失败"})),
    };

    let id = match Uuid::parse_str(&order_id) {
        Ok(id) => id,
        Err(_) => return HttpResponse::BadRequest().json(serde_json::json!({"error": "无效的订单ID"})),
    };

    if let Err(resp) = check_scope_access(&conn, &id, &user, "归档") {
        return resp;
    }

    let current_status = match check_version_and_get_status(&conn, &id, body.version) {
        Ok((s, _)) => s,
        Err(resp) => return resp,
    };

    if current_status != "reviewing" {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "当前状态不可归档，仅复核中状态可归档"}));
    }

    let new_status = "archived";
    let new_stage = "archived";

    let result = conn.execute(
        r#"UPDATE medication_orders
           SET status = ?1, current_stage = ?2,
               responsible_person_id = ?3, responsible_person_name = ?4,
               version = version + 1, updated_at = datetime('now'), archived_at = datetime('now')
           WHERE id = ?5"#,
        params![new_status, new_stage,
                user.id.to_string(), user.name, id.to_string()],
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
                Some("复核通过，完成归档"),
            ).ok();

            HttpResponse::Ok().json(serde_json::json!({"message": "复核通过，已归档"}))
        }
        Err(_) => HttpResponse::InternalServerError().json(serde_json::json!({"error": "操作失败"})),
    }
}

pub async fn get_warning_stats(
    req: HttpRequest,
    state: web::Data<AppState>,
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

    let mut clauses: Vec<String> = vec!["status != 'archived'".to_string()];
    let mut params_vec: Vec<String> = Vec::new();

    apply_scope_filter(&user, &mut clauses, &mut params_vec);

    let where_sql = format!("WHERE {}", clauses.join(" AND "));

    let normal: i64 = {
        let sql = format!("SELECT COUNT(*) FROM medication_orders {} AND warning_level = 'normal'", where_sql);
        let params_refs: Vec<&str> = params_vec.iter().map(|s| s.as_str()).collect();
        conn.query_row(&sql, params_from_iter(params_refs.iter().copied()), |row| row.get(0)).unwrap_or(0)
    };

    let near_due: i64 = {
        let sql = format!("SELECT COUNT(*) FROM medication_orders {} AND warning_level = 'near_due'", where_sql);
        let params_refs: Vec<&str> = params_vec.iter().map(|s| s.as_str()).collect();
        conn.query_row(&sql, params_from_iter(params_refs.iter().copied()), |row| row.get(0)).unwrap_or(0)
    };

    let overdue: i64 = {
        let sql = format!("SELECT COUNT(*) FROM medication_orders {} AND warning_level = 'overdue'", where_sql);
        let params_refs: Vec<&str> = params_vec.iter().map(|s| s.as_str()).collect();
        conn.query_row(&sql, params_from_iter(params_refs.iter().copied()), |row| row.get(0)).unwrap_or(0)
    };

    HttpResponse::Ok().json(serde_json::json!({
        "normal": normal,
        "near_due": near_due,
        "overdue": overdue,
        "total": normal + near_due + overdue,
    }))
}

fn get_order_no(conn: &Connection, order_id: &Uuid) -> Option<String> {
    conn.query_row(
        "SELECT order_no FROM medication_orders WHERE id = ?1",
        params![order_id.to_string()],
        |row| row.get(0),
    ).ok()
}

fn batch_op_submit(
    conn: &Connection,
    order_id: &Uuid,
    user: &User,
    remark: &str,
) -> Result<(), String> {
    let (current_status, _, order_store, order_area): (String, i32, String, String) = conn.query_row(
        "SELECT status, version, store_id, area_id FROM medication_orders WHERE id = ?1",
        params![order_id.to_string()],
        |row| Ok((row.get::<_, String>(0)?, row.get::<_, i32>(1)?, row.get::<_, String>(2)?, row.get::<_, String>(3)?)),
    ).map_err(|_| "单据不存在".to_string())?;

    if !matches!(user.role, UserRole::RegistrationClerk) {
        log_role_denied(conn, order_id, "批量提交", user, &order_store, &order_area, "登记员");
        return Err("角色无权限，需要登记员".to_string());
    }

    if !can_access_order(user, &order_store, &order_area) {
        log_unauthorized_access(conn, order_id, "批量提交", user, &order_store, &order_area);
        return Err("无门店/区域权限".to_string());
    }

    if current_status != "pending_submit" && current_status != "returned" {
        return Err("当前状态不可提交".to_string());
    }

    conn.execute(
        r#"UPDATE medication_orders
           SET status = 'submitted', current_stage = 'purchase',
               responsible_person_id = ?1, responsible_person_name = ?2,
               version = version + 1, updated_at = datetime('now'),
               submitted_at = COALESCE(submitted_at, datetime('now'))
           WHERE id = ?3"#,
        params![user.id.to_string(), user.name, order_id.to_string()],
    ).map_err(|_| "更新失败".to_string())?;

    let is_resubmit = current_status == "returned";
    let action = if is_resubmit { "批量重新提交" } else { "批量提交" };
    let ctx = if is_resubmit {
        Some(serde_json::json!({
            "resubmit": true,
            "batch": true,
            "previous_status": "returned",
            "remark": remark
        }).to_string())
    } else {
        Some(serde_json::json!({
            "batch": true,
            "remark": remark
        }).to_string())
    };
    add_audit_remark_with_ctx(conn, order_id, action, Some(&current_status), Some("submitted"), remark, &user.id, &user.name, ctx.as_deref())
        .map_err(|_| "审计记录失败".to_string())?;
    add_processing_record(conn, order_id, "registration", "batch_submit", &user.id, &user.name, Some(remark))
        .ok();

    Ok(())
}

fn batch_op_start_purchase(
    conn: &Connection,
    order_id: &Uuid,
    user: &User,
) -> Result<(), String> {
    let (current_status, _, order_store, order_area): (String, i32, String, String) = conn.query_row(
        "SELECT status, version, store_id, area_id FROM medication_orders WHERE id = ?1",
        params![order_id.to_string()],
        |row| Ok((row.get::<_, String>(0)?, row.get::<_, i32>(1)?, row.get::<_, String>(2)?, row.get::<_, String>(3)?)),
    ).map_err(|_| "单据不存在".to_string())?;

    if !matches!(user.role, UserRole::AuditSupervisor | UserRole::StoreClerk) {
        log_role_denied(conn, order_id, "批量开始购药", user, &order_store, &order_area, "审核主管或门店店员");
        return Err("角色无权限，需要审核主管或门店店员".to_string());
    }

    if !can_access_order(user, &order_store, &order_area) {
        log_unauthorized_access(conn, order_id, "批量开始购药", user, &order_store, &order_area);
        return Err("无门店/区域权限".to_string());
    }

    if current_status != "submitted" {
        return Err("当前状态不可开始购药".to_string());
    }

    let timeout_at = (Utc::now() + chrono::Duration::hours(24)).to_rfc3339();
    let ctx = serde_json::json!({
        "batch": true,
        "assigned_to": user.name
    }).to_string();

    conn.execute(
        r#"UPDATE medication_orders
           SET status = 'in_purchase', current_stage = 'purchase',
               assigned_to = ?1, assigned_to_name = ?2,
               responsible_person_id = ?3, responsible_person_name = ?4,
               stage_timeout_at = ?5,
               version = version + 1, updated_at = datetime('now')
           WHERE id = ?6"#,
        params![user.id.to_string(), user.name,
                user.id.to_string(), user.name,
                timeout_at, order_id.to_string()],
    ).map_err(|_| "更新失败".to_string())?;

    add_audit_remark_with_ctx(conn, order_id, "批量开始购药", Some(&current_status), Some("in_purchase"), "批量分配购药任务", &user.id, &user.name, Some(&ctx))
        .map_err(|_| "审计记录失败".to_string())?;
    add_processing_record(conn, order_id, "purchase", "batch_start", &user.id, &user.name, Some("批量分配购药"))
        .ok();

    Ok(())
}

fn batch_op_return(
    conn: &Connection,
    order_id: &Uuid,
    user: &User,
    remark: &str,
) -> Result<(), String> {
    let (current_status, _, order_store, order_area): (String, i32, String, String) = conn.query_row(
        "SELECT status, version, store_id, area_id FROM medication_orders WHERE id = ?1",
        params![order_id.to_string()],
        |row| Ok((row.get::<_, String>(0)?, row.get::<_, i32>(1)?, row.get::<_, String>(2)?, row.get::<_, String>(3)?)),
    ).map_err(|_| "单据不存在".to_string())?;

    if !matches!(user.role, UserRole::AuditSupervisor | UserRole::ReviewManager) {
        log_role_denied(conn, order_id, "批量退回", user, &order_store, &order_area, "审核主管或复核负责人");
        return Err("角色无权限，需要审核主管或复核负责人".to_string());
    }

    if !can_access_order(user, &order_store, &order_area) {
        log_unauthorized_access(conn, order_id, "批量退回", user, &order_store, &order_area);
        return Err("无门店/区域权限".to_string());
    }

    let can_return = matches!(
        current_status.as_str(),
        "submitted" | "in_purchase" | "purchase_completed" |
        "in_reminder" | "reminder_completed" | "in_followup" |
        "followup_completed" | "reviewing"
    );

    if !can_return {
        return Err("当前状态不可退回".to_string());
    }

    let ctx = serde_json::json!({
        "batch": true,
        "return_reason": remark,
        "returned_by_id": user.id.to_string(),
        "returned_by_name": user.name
    }).to_string();

    conn.execute(
        r#"UPDATE medication_orders
           SET status = 'returned', current_stage = 'registration',
               version = version + 1, updated_at = datetime('now')
           WHERE id = ?1"#,
        params![order_id.to_string()],
    ).map_err(|_| "更新失败".to_string())?;

    add_audit_remark_with_ctx(conn, order_id, "批量退回", Some(&current_status), Some("returned"), remark, &user.id, &user.name, Some(&ctx))
        .map_err(|_| "审计记录失败".to_string())?;
    add_processing_record_with_ctx(conn, order_id, "registration", "batch_return", &user.id, &user.name, Some(remark), Some(&ctx))
        .ok();
    add_exception_record_with_responsible(conn, order_id, "returned", remark, &user.id, &user.name, Some(&user.id), Some(&user.name))
        .ok();

    Ok(())
}

fn batch_op_archive(
    conn: &Connection,
    order_id: &Uuid,
    user: &User,
    remark: &str,
) -> Result<(), String> {
    let (current_status, _, order_store, order_area): (String, i32, String, String) = conn.query_row(
        "SELECT status, version, store_id, area_id FROM medication_orders WHERE id = ?1",
        params![order_id.to_string()],
        |row| Ok((row.get::<_, String>(0)?, row.get::<_, i32>(1)?, row.get::<_, String>(2)?, row.get::<_, String>(3)?)),
    ).map_err(|_| "单据不存在".to_string())?;

    if !matches!(user.role, UserRole::ReviewManager) {
        log_role_denied(conn, order_id, "批量归档", user, &order_store, &order_area, "复核负责人");
        return Err("角色无权限，需要复核负责人".to_string());
    }

    if !can_access_order(user, &order_store, &order_area) {
        log_unauthorized_access(conn, order_id, "批量归档", user, &order_store, &order_area);
        return Err("无门店/区域权限".to_string());
    }

    if current_status != "reviewing" {
        return Err("当前状态不可归档".to_string());
    }

    let ctx = serde_json::json!({
        "batch": true,
        "archived_by": user.name
    }).to_string();

    conn.execute(
        r#"UPDATE medication_orders
           SET status = 'archived', current_stage = 'archived',
               responsible_person_id = ?1, responsible_person_name = ?2,
               version = version + 1, updated_at = datetime('now'),
               archived_at = datetime('now')
           WHERE id = ?3"#,
        params![user.id.to_string(), user.name, order_id.to_string()],
    ).map_err(|_| "更新失败".to_string())?;

    add_audit_remark_with_ctx(conn, order_id, "批量归档", Some(&current_status), Some("archived"), remark, &user.id, &user.name, Some(&ctx))
        .map_err(|_| "审计记录失败".to_string())?;
    add_processing_record(conn, order_id, "review", "batch_archive", &user.id, &user.name, Some(remark))
        .ok();

    Ok(())
}

pub async fn batch_operation(
    req: HttpRequest,
    state: web::Data<AppState>,
    body: web::Json<BatchOperationRequest>,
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

    if body.order_ids.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "请选择要操作的单据"}));
    }

    let mut success_count = 0;
    let mut failed_orders: Vec<FailedOrder> = Vec::new();
    let default_remark = "";

    for order_id in &body.order_ids {
        let result: Result<(), String> = match body.action.as_str() {
            "submit" => {
                batch_op_submit(&conn, order_id, &user, body.remark.as_deref().unwrap_or(default_remark))
            }
            "start_purchase" => {
                batch_op_start_purchase(&conn, order_id, &user)
            }
            "return" => {
                batch_op_return(&conn, order_id, &user, body.remark.as_deref().unwrap_or(default_remark))
            }
            "archive" => {
                batch_op_archive(&conn, order_id, &user, body.remark.as_deref().unwrap_or(default_remark))
            }
            _ => Err(format!("不支持的操作: {}", body.action)),
        };

        match result {
            Ok(_) => success_count += 1,
            Err(reason) => {
                let order_no = get_order_no(&conn, order_id).unwrap_or_else(|| "未知编号".to_string());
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
