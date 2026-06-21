use crate::models::*;
use crate::db::DbPool;
use crate::auth::{AuthGuard, require_role, get_user_by_id, login as auth_login};
use rocket::serde::json::Json;
use rocket::{Route, State};
use rusqlite::params;
use uuid::Uuid;
use chrono::Utc;

pub fn api_routes() -> Vec<Route> {
    routes![
        login,
        create_order,
        get_orders,
        get_order_detail,
        correct_order,
        process_order,
        batch_process_orders,
        add_audit_note,
        get_statistics,
        history_trace,
        export_orders,
        get_notifications,
        mark_notification_read,
        upload_attachment,
        get_attachments,
    ]
}

fn parse_datetime(s: &str) -> chrono::DateTime<Utc> {
    chrono::DateTime::parse_from_rfc3339(s)
        .unwrap_or_default()
        .with_timezone(&Utc)
}

fn parse_optional_json<T: serde::de::DeserializeOwned>(s: Option<String>) -> Option<T> {
    s.and_then(|x| serde_json::from_str(&x).ok())
}

fn parse_json_vec<T: serde::de::DeserializeOwned>(s: &str) -> Vec<T> {
    serde_json::from_str::<Vec<T>>(s).unwrap_or_default()
}

#[post("/auth/login", data = "<body>")]
pub fn login(pool: &State<DbPool>, body: Json<LoginRequest>) -> Json<ApiResponse<LoginResponse>> {
    match auth_login(pool, body.into_inner()) {
        Ok(resp) => Json(ApiResponse::ok(resp)),
        Err(e) => Json(ApiResponse::err(401, &e)),
    }
}

fn get_user_info_from_db(conn: &rusqlite::Connection, user_id: &str) -> (String, String) {
    get_user_by_id(conn, user_id)
        .map(|u| (u.id.clone(), u.real_name.clone()))
        .unwrap_or((user_id.to_string(), "未知用户".to_string()))
}

#[post("/orders", data = "<body>")]
pub fn create_order(
    pool: &State<DbPool>,
    auth: AuthGuard,
    body: Json<CreateOrderRequest>,
) -> Json<ApiResponse<String>> {
    if let Err(e) = require_role(&auth, &[UserRole::Optometrist]) {
        return Json(ApiResponse::err(403, &e));
    }

    let conn = match pool.get() {
        Ok(c) => c,
        Err(e) => return Json(ApiResponse::err(500, &format!("数据库连接失败: {}", e))),
    };

    let req = body.into_inner();
    let (_user_id, user_name) = get_user_info_from_db(&conn, &auth.user_id);
    let order_id = format!("order_{}", Uuid::new_v4().simple());
    let now = Utc::now();
    let order_no = format!("ORD{}{}", now.format("%Y%m%d"), Uuid::new_v4().simple().to_string().chars().take(4).collect::<String>());

    if let Some(id_card) = &req.patient_id_card {
        let dup_check = check_duplicate(&conn, None, Some(id_card), None, None);
        if dup_check.blocked {
            let exc_id = format!("exc_{}", Uuid::new_v4().simple());
            let _ = conn.execute(
                "INSERT INTO exception_records (id, order_id, exception_type, reason, operation, operator, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![exc_id, order_id, ExceptionType::DuplicateRecord.to_string(), dup_check.reason, "create_order", auth.user_id, now.to_rfc3339()]
            );
            return Json(ApiResponse::err(409, &dup_check.reason));
        }
    }

    let exam_json = req.exam_record.as_ref().map(|e| serde_json::to_string(e).unwrap());
    let lens_json = req.lens_order.as_ref().map(|l| serde_json::to_string(l).unwrap());

    let init_status = if req.exam_record.is_none() || req.lens_order.is_none() {
        OrderStatus::PendingCorrection
    } else {
        OrderStatus::PendingCorrection
    };

    match conn.execute(
        "INSERT INTO glasses_orders (
            id, order_no, patient_name, patient_phone, patient_id_card,
            exam_record, lens_order, status,
            created_by, created_by_name, created_at, version
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 1)",
        params![
            order_id, order_no, req.patient_name, req.patient_phone, req.patient_id_card,
            exam_json, lens_json, init_status.to_string(),
            auth.user_id, user_name, now.to_rfc3339()
        ],
    ) {
        Ok(_) => {
            let rec_id = format!("proc_{}", Uuid::new_v4().simple());
            let _ = conn.execute(
                "INSERT INTO processing_records (id, order_id, processed_by, processed_by_name, action, previous_status, new_status, notes, processed_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![rec_id, order_id, auth.user_id, user_name, "create", "", init_status.to_string(), "验光师创建配镜订单", now.to_rfc3339()]
            );
            Json(ApiResponse::ok(order_id))
        }
        Err(e) => Json(ApiResponse::err(500, &format!("创建订单失败: {}", e))),
    }
}

#[get("/orders?<status>&<page>&<page_size>")]
pub fn get_orders(
    pool: &State<DbPool>,
    auth: AuthGuard,
    status: Option<String>,
    page: Option<i64>,
    page_size: Option<i64>,
) -> Json<ApiResponse<Vec<GlassesOrder>>> {
    let conn = match pool.get() {
        Ok(c) => c,
        Err(e) => return Json(ApiResponse::err(500, &format!("数据库连接失败: {}", e))),
    };

    let page = page.unwrap_or(1).max(1);
    let page_size = page_size.unwrap_or(50).min(200);
    let offset = (page - 1) * page_size;

    let sql = if let Some(s) = &status {
        format!(
            "SELECT id, order_no, patient_name, patient_phone, patient_id_card, exam_record, exam_evidence_attachments, lens_order, lens_order_evidence_attachments, pickup_notification, status, created_by, created_by_name, created_at, updated_by, updated_at, version, correction_notes FROM glasses_orders WHERE status = ?1 ORDER BY created_at DESC LIMIT ?2 OFFSET ?3"
        )
    } else {
        format!(
            "SELECT id, order_no, patient_name, patient_phone, patient_id_card, exam_record, exam_evidence_attachments, lens_order, lens_order_evidence_attachments, pickup_notification, status, created_by, created_by_name, created_at, updated_by, updated_at, version, correction_notes FROM glasses_orders ORDER BY created_at DESC LIMIT ?1 OFFSET ?2"
        )
    };

    let mut stmt = match conn.prepare(&sql) {
        Ok(s) => s,
        Err(e) => return Json(ApiResponse::err(500, &format!("查询失败: {}", e))),
    };

    let result = if let Some(s) = &status {
        stmt.query_map(params![s, page_size, offset], |row| map_order_row(row))
    } else {
        stmt.query_map(params![page_size, offset], |row| map_order_row(row))
    };

    match result {
        Ok(rows) => {
            let orders: Vec<GlassesOrder> = rows.filter_map(|r| r.ok()).collect();
            Json(ApiResponse::ok(orders))
        }
        Err(e) => Json(ApiResponse::err(500, &format!("映射失败: {}", e))),
    }
}

fn map_order_row(row: &rusqlite::Row) -> rusqlite::Result<GlassesOrder> {
    let status_str: String = row.get(9)?;
    Ok(GlassesOrder {
        id: row.get(0)?,
        order_no: row.get(1)?,
        patient_name: row.get(2)?,
        patient_phone: row.get(3)?,
        patient_id_card: row.get(4)?,
        exam_record: parse_optional_json(row.get::<_, Option<String>>(5)?),
        exam_evidence_attachments: parse_json_vec::<AttachmentRef>(&row.get::<_, String>(6).unwrap_or_else(|_| "[]".to_string())),
        lens_order: parse_optional_json(row.get::<_, Option<String>>(7)?),
        lens_order_evidence_attachments: parse_json_vec::<AttachmentRef>(&row.get::<_, String>(8).unwrap_or_else(|_| "[]".to_string())),
        pickup_notification: parse_optional_json(row.get::<_, Option<String>>(10)?),
        status: status_str.parse().unwrap_or(OrderStatus::PendingCorrection),
        created_by: row.get(11)?,
        created_by_name: row.get(12)?,
        created_at: parse_datetime(&row.get::<_, String>(13)?),
        updated_by: row.get(14)?,
        updated_at: row.get::<_, Option<String>>(15)?.map(|s| parse_datetime(&s)),
        version: row.get(16)?,
        correction_notes: row.get(17)?,
    })
}

#[get("/orders/<order_id>")]
pub fn get_order_detail(
    pool: &State<DbPool>,
    auth: AuthGuard,
    order_id: &str,
) -> Json<ApiResponse<OrderDetail>> {
    let conn = match pool.get() {
        Ok(c) => c,
        Err(e) => return Json(ApiResponse::err(500, &format!("数据库连接失败: {}", e))),
    };

    let order = match conn.query_row(
        "SELECT id, order_no, patient_name, patient_phone, patient_id_card, exam_record, exam_evidence_attachments, lens_order, lens_order_evidence_attachments, pickup_notification, status, created_by, created_by_name, created_at, updated_by, updated_at, version, correction_notes FROM glasses_orders WHERE id = ?1",
        params![order_id],
        |row| map_order_row(row),
    ) {
        Ok(o) => o,
        Err(_) => return Json(ApiResponse::err(404, "订单不存在")),
    };

    let proc_records = get_processing_records(&conn, order_id);
    let audit_notes = get_audit_notes(&conn, order_id);
    let exceptions = get_exception_records(&conn, order_id);

    Json(ApiResponse::ok(OrderDetail {
        order,
        processing_records: proc_records,
        audit_notes,
        exceptions,
    }))
}

#[derive(Debug, serde::Serialize)]
pub struct OrderDetail {
    order: GlassesOrder,
    processing_records: Vec<ProcessingRecord>,
    audit_notes: Vec<AuditNote>,
    exceptions: Vec<ExceptionRecord>,
}

fn get_processing_records(conn: &rusqlite::Connection, order_id: &str) -> Vec<ProcessingRecord> {
    let mut stmt = match conn.prepare(
        "SELECT id, order_id, processed_by, processed_by_name, action, previous_status, new_status, notes, processed_at FROM processing_records WHERE order_id = ?1 ORDER BY processed_at DESC"
    ) {
        Ok(s) => s,
        Err(_) => return vec![],
    };
    stmt.query_map(params![order_id], |row| {
        Ok(ProcessingRecord {
            id: row.get(0)?,
            order_id: row.get(1)?,
            processed_by: row.get(2)?,
            processed_by_name: row.get(3)?,
            action: row.get(4)?,
            previous_status: row.get(5)?,
            new_status: row.get(6)?,
            notes: row.get(7)?,
            processed_at: parse_datetime(&row.get::<_, String>(8)?),
        })
    })
    .map(|rows| rows.filter_map(|r| r.ok()).collect())
    .unwrap_or_default()
}

fn get_audit_notes(conn: &rusqlite::Connection, order_id: &str) -> Vec<AuditNote> {
    let mut stmt = match conn.prepare(
        "SELECT id, order_id, author, author_name, content, created_at FROM audit_notes WHERE order_id = ?1 ORDER BY created_at DESC"
    ) {
        Ok(s) => s,
        Err(_) => return vec![],
    };
    stmt.query_map(params![order_id], |row| {
        Ok(AuditNote {
            id: row.get(0)?,
            order_id: row.get(1)?,
            author: row.get(2)?,
            author_name: row.get(3)?,
            content: row.get(4)?,
            created_at: parse_datetime(&row.get::<_, String>(5)?),
        })
    })
    .map(|rows| rows.filter_map(|r| r.ok()).collect())
    .unwrap_or_default()
}

fn get_exception_records(conn: &rusqlite::Connection, order_id: &str) -> Vec<ExceptionRecord> {
    let mut stmt = match conn.prepare(
        "SELECT id, order_id, exception_type, reason, operation, operator, created_at FROM exception_records WHERE order_id = ?1 ORDER BY created_at DESC"
    ) {
        Ok(s) => s,
        Err(_) => return vec![],
    };
    stmt.query_map(params![order_id], |row| {
        let type_str: String = row.get(2)?;
        Ok(ExceptionRecord {
            id: row.get(0)?,
            order_id: row.get(1)?,
            exception_type: type_str.parse().unwrap_or(ExceptionType::MissingEvidence),
            reason: row.get(3)?,
            operation: row.get(4)?,
            operator: row.get(5)?,
            created_at: parse_datetime(&row.get::<_, String>(6)?),
        })
    })
    .map(|rows| rows.filter_map(|r| r.ok()).collect())
    .unwrap_or_default()
}

#[put("/orders/correct", data = "<body>")]
pub fn correct_order(
    pool: &State<DbPool>,
    auth: AuthGuard,
    body: Json<CorrectionRequest>,
) -> Json<ApiResponse<String>> {
    if let Err(e) = require_role(&auth, &[UserRole::Optometrist]) {
        return Json(ApiResponse::err(403, &e));
    }

    let conn = match pool.get() {
        Ok(c) => c,
        Err(e) => return Json(ApiResponse::err(500, &format!("数据库连接失败: {}", e))),
    };

    let req = body.into_inner();
    let now = Utc::now();
    let (_user_id, user_name) = get_user_info_from_db(&conn, &auth.user_id);

    let (current_status, current_version): (String, i32) = match conn.query_row(
        "SELECT status, version FROM glasses_orders WHERE id = ?1",
        params![req.order_id],
        |row| Ok((row.get::<_, String>(0)?, row.get::<_, i32>(1)?)),
    ) {
        Ok(r) => r,
        Err(_) => return Json(ApiResponse::err(404, "订单不存在")),
    };

    let curr_status: OrderStatus = current_status.parse().unwrap_or(OrderStatus::PendingCorrection);
    if curr_status != OrderStatus::PendingCorrection && curr_status != OrderStatus::Rejected {
        let exc_id = format!("exc_{}", Uuid::new_v4().simple());
        let _ = conn.execute(
            "INSERT INTO exception_records (id, order_id, exception_type, reason, operation, operator, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![exc_id, req.order_id, ExceptionType::StatusConflict.to_string(), "当前订单状态不允许补正操作，仅待补正或已退回状态可补正", "correct_order", auth.user_id, now.to_rfc3339()]
        );
        return Json(ApiResponse::err(409, "当前订单状态不允许补正操作"));
    }

    if current_version != req.expected_version {
        let exc_id = format!("exc_{}", Uuid::new_v4().simple());
        let _ = conn.execute(
            "INSERT INTO exception_records (id, order_id, exception_type, reason, operation, operator, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![exc_id, req.order_id, ExceptionType::VersionConflict.to_string(), format!("版本冲突：期望版本{}，当前版本{}", req.expected_version, current_version), "correct_order", auth.user_id, now.to_rfc3339()]
        );
        return Json(ApiResponse::err(409, "订单已被他人修改，请刷新后重试"));
    }

    let new_version = current_version + 1;
    let mut updates: Vec<String> = vec![];
    let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = vec![];

    if let Some(name) = &req.patient_name {
        updates.push("patient_name = ?".to_string());
        params_vec.push(Box::new(name.clone()));
    }
    if let Some(phone) = &req.patient_phone {
        updates.push("patient_phone = ?".to_string());
        params_vec.push(Box::new(phone.clone()));
    }
    if let Some(exam) = &req.exam_record {
        updates.push("exam_record = ?".to_string());
        params_vec.push(Box::new(serde_json::to_string(exam).unwrap()));
    }
    if let Some(lens) = &req.lens_order {
        updates.push("lens_order = ?".to_string());
        params_vec.push(Box::new(serde_json::to_string(lens).unwrap()));
    }
    if let Some(pickup) = &req.pickup_notification {
        updates.push("pickup_notification = ?".to_string());
        params_vec.push(Box::new(serde_json::to_string(pickup).unwrap()));
    }

    updates.push("correction_notes = ?".to_string());
    params_vec.push(Box::new(req.correction_notes.clone()));

    updates.push("updated_by = ?".to_string());
    params_vec.push(Box::new(auth.user_id.clone()));

    updates.push("updated_at = ?".to_string());
    params_vec.push(Box::new(now.to_rfc3339()));

    updates.push("version = ?".to_string());
    params_vec.push(Box::new(new_version));

    let sql = format!("UPDATE glasses_orders SET {} WHERE id = ?", updates.join(", "));
    params_vec.push(Box::new(req.order_id.clone()));

    let params_refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|p| p.as_ref()).collect();

    match conn.execute(&sql, params_refs.as_slice()) {
        Ok(_) => {
            let rec_id = format!("proc_{}", Uuid::new_v4().simple());
            let _ = conn.execute(
                "INSERT INTO processing_records (id, order_id, processed_by, processed_by_name, action, previous_status, new_status, notes, processed_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![rec_id, req.order_id, auth.user_id, user_name, "correct", current_status, OrderStatus::PendingCorrection.to_string(), format!("验光师补正：{}", req.correction_notes), now.to_rfc3339()]
            );
            Json(ApiResponse::ok(req.order_id))
        }
        Err(e) => Json(ApiResponse::err(500, &format!("补正失败: {}", e))),
    }
}

#[post("/orders/process", data = "<body>")]
pub fn process_order(
    pool: &State<DbPool>,
    auth: AuthGuard,
    body: Json<ProcessRequest>,
) -> Json<ApiResponse<String>> {
    let allowed_roles = match &body.action {
        ProcessAction::SubmitForReview | ProcessAction::SendBackForCorrection => {
            &[UserRole::Optometrist, UserRole::Ophthalmologist][..]
        }
        ProcessAction::Approve | ProcessAction::Reject => {
            &[UserRole::Ophthalmologist][..]
        }
        ProcessAction::Complete => {
            &[UserRole::OperationsManager][..]
        }
    };

    if let Err(e) = require_role(&auth, allowed_roles) {
        return Json(ApiResponse::err(403, &e));
    }

    let conn = match pool.get() {
        Ok(c) => c,
        Err(e) => return Json(ApiResponse::err(500, &format!("数据库连接失败: {}", e))),
    };

    let req = body.into_inner();
    let now = Utc::now();
    let (_user_id, user_name) = get_user_info_from_db(&conn, &auth.user_id);

    let order: GlassesOrder = match conn.query_row(
        "SELECT id, order_no, patient_name, patient_phone, patient_id_card, exam_record, exam_evidence_attachments, lens_order, lens_order_evidence_attachments, pickup_notification, status, created_by, created_by_name, created_at, updated_by, updated_at, version, correction_notes FROM glasses_orders WHERE id = ?1",
        params![req.order_id],
        |row| map_order_row(row),
    ) {
        Ok(o) => o,
        Err(_) => return Json(ApiResponse::err(404, "订单不存在")),
    };

    if order.version != req.expected_version {
        let exc_id = format!("exc_{}", Uuid::new_v4().simple());
        let _ = conn.execute(
            "INSERT INTO exception_records (id, order_id, exception_type, reason, operation, operator, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![exc_id, req.order_id, ExceptionType::VersionConflict.to_string(), format!("版本冲突：期望版本{}，当前版本{}", req.expected_version, order.version), "process_order", auth.user_id, now.to_rfc3339()]
        );
        return Json(ApiResponse::err(409, "订单已被他人修改，请刷新后重试"));
    }

    let (valid, exception_type, reason) = validate_before_process(&order, &req.action, &req);
    if !valid {
        let exc_id = format!("exc_{}", Uuid::new_v4().simple());
        let _ = conn.execute(
            "INSERT INTO exception_records (id, order_id, exception_type, reason, operation, operator, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![exc_id, req.order_id, exception_type.clone().to_string(), reason.clone(), "process_order", auth.user_id, now.to_rfc3339()]
        );
        if exception_type == ExceptionType::StatusConflict {
            return Json(ApiResponse::err(409, &reason));
        }
        if exception_type == ExceptionType::PermissionDenied {
            return Json(ApiResponse::err(403, &reason));
        }
        return Json(ApiResponse::err(422, &reason));
    }

    let new_status = determine_next_status(&order.status, &req.action);
    let new_version = order.version + 1;

    match conn.execute(
        "UPDATE glasses_orders SET status = ?1, updated_by = ?2, updated_at = ?3, version = ?4 WHERE id = ?5",
        params![new_status.to_string(), auth.user_id, now.to_rfc3339(), new_version, req.order_id],
    ) {
        Ok(_) => {
            let rec_id = format!("proc_{}", Uuid::new_v4().simple());
            let _ = conn.execute(
                "INSERT INTO processing_records (id, order_id, processed_by, processed_by_name, action, previous_status, new_status, notes, processed_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![rec_id, req.order_id, auth.user_id, user_name, req.action.to_string(), order.status.to_string(), new_status.to_string(), req.notes, now.to_rfc3339()]
            );
            create_notification_for_next_step(&conn, &req.order_id, &new_status, &order.order_no);
            Json(ApiResponse::ok(req.order_id))
        }
        Err(e) => Json(ApiResponse::err(500, &format!("处理失败: {}", e))),
    }
}

fn validate_before_process(order: &GlassesOrder, action: &ProcessAction, req: &ProcessRequest) -> (bool, Option<ExceptionType>, String) {
    match action {
        ProcessAction::SubmitForReview => {
            if order.status != OrderStatus::PendingCorrection {
                return (false, Some(ExceptionType::StatusConflict), "仅待补正状态的订单可提交复核".to_string());
            }
            if order.exam_record.is_none() {
                return (false, Some(ExceptionType::MissingEvidence), "缺少验光档案记录，无法提交复核".to_string());
            }
            if req.exam_evidence_ok != Some(true) {
                return (false, Some(ExceptionType::MissingEvidence), "请先确认验光档案材料已齐全并勾选确认".to_string());
            }
            if order.lens_order.is_none() {
                return (false, Some(ExceptionType::MissingEvidence), "缺少镜片订购信息，无法提交复核".to_string());
            }
            (true, None, String::new())
        }
        ProcessAction::Approve => {
            if order.status != OrderStatus::UnderReview {
                return (false, Some(ExceptionType::StatusConflict), "仅复核中状态的订单可通过".to_string());
            }
            if let Some(lens) = &order.lens_order {
                if now() > lens.order_deadline {
                    return (false, Some(ExceptionType::DeadlineExceeded), format!("镜片订购已超过时限（截止：{}）", lens.order_deadline.format("%Y-%m-%d")));
                }
            }
            if req.lens_order_time_ok != Some(true) {
                return (false, Some(ExceptionType::MissingEvidence), "请确认镜片订购时限符合要求".to_string());
            }
            (true, None, String::new())
        }
        ProcessAction::Complete => {
            if order.status != OrderStatus::UnderReview {
                return (false, Some(ExceptionType::StatusConflict), "仅复核中（医生已通过）的订单可办结".to_string());
            }
            if order.pickup_notification.is_none() {
                return (false, Some(ExceptionType::MissingEvidence), "缺少取镜通知记录，无法办结".to_string());
            }
            if req.pickup_evidence_ok != Some(true) {
                return (false, Some(ExceptionType::MissingEvidence), "请确认取镜通知证据已齐全并勾选确认".to_string());
            }
            (true, None, String::new())
        }
        ProcessAction::Reject | ProcessAction::SendBackForCorrection => {
            (true, None, String::new())
        }
    }
}

fn now() -> chrono::DateTime<Utc> {
    Utc::now()
}

fn determine_next_status(current: &OrderStatus, action: &ProcessAction) -> OrderStatus {
    match (current, action) {
        (OrderStatus::PendingCorrection, ProcessAction::SubmitForReview) => OrderStatus::UnderReview,
        (OrderStatus::UnderReview, ProcessAction::Approve) => OrderStatus::UnderReview,
        (OrderStatus::UnderReview, ProcessAction::Reject) => OrderStatus::Rejected,
        (OrderStatus::UnderReview, ProcessAction::Complete) => OrderStatus::Completed,
        (OrderStatus::Rejected, ProcessAction::SendBackForCorrection) => OrderStatus::PendingCorrection,
        (OrderStatus::PendingCorrection, ProcessAction::SendBackForCorrection) => OrderStatus::PendingCorrection,
        _ => current.clone(),
    }
}

fn create_notification_for_next_step(conn: &rusqlite::Connection, order_id: &str, new_status: &OrderStatus, order_no: &str) {
    let now = Utc::now().to_rfc3339();
    let target_role = match new_status {
        OrderStatus::UnderReview => "ophthalmologist",
        OrderStatus::PendingCorrection => "optometrist",
        OrderStatus::Completed => "operations_manager",
        _ => return,
    };

    let (title, content) = match new_status {
        OrderStatus::UnderReview => ("新配镜订单待处理".to_string(), format!("配镜订单 {} 已提交，请眼科医生处理", order_no)),
        OrderStatus::PendingCorrection => ("配镜订单需补正".to_string(), format!("配镜订单 {} 已退回，请验光师补正", order_no)),
        OrderStatus::Completed => ("配镜订单待办结复核".to_string(), format!("配镜订单 {} 待运营主管办结复核", order_no)),
        _ => return,
    };

    let user_ids: Vec<String> = {
        let mut stmt = match conn.prepare("SELECT id FROM users WHERE role = ?1") {
            Ok(s) => s,
            Err(_) => return,
        };
        stmt.query_map(params![target_role], |row| row.get::<_, String>(0))
            .map(|rows| rows.filter_map(|r| r.ok()).collect())
            .unwrap_or_default()
    };

    for uid in user_ids {
        let notif_id = format!("notif_{}", Uuid::new_v4().simple());
        let _ = conn.execute(
            "INSERT INTO notifications (id, user_id, order_id, title, content, is_read, created_at) VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6)",
            params![notif_id, uid, order_id, title, content, now]
        );
    }
}

#[post("/orders/batch-process", data = "<body>")]
pub fn batch_process_orders(
    pool: &State<DbPool>,
    auth: AuthGuard,
    body: Json<BatchProcessRequest>,
) -> Json<ApiResponse<BatchProcessResult>> {
    let allowed_roles = match &body.action {
        ProcessAction::SubmitForReview => &[UserRole::Optometrist][..],
        ProcessAction::Approve | ProcessAction::Reject => &[UserRole::Ophthalmologist][..],
        ProcessAction::Complete => &[UserRole::OperationsManager][..],
        ProcessAction::SendBackForCorrection => &[UserRole::Ophthalmologist, UserRole::OperationsManager][..],
    };

    if let Err(e) = require_role(&auth, allowed_roles) {
        return Json(ApiResponse::err(403, &e));
    }

    let conn = match pool.get() {
        Ok(c) => c,
        Err(e) => return Json(ApiResponse::err(500, &format!("数据库连接失败: {}", e))),
    };

    let req = body.into_inner();
    let now = Utc::now();
    let (_user_id, user_name) = get_user_info_from_db(&conn, &auth.user_id);

    let mut success_ids: Vec<String> = vec![];
    let mut failures: Vec<BatchFailure> = vec![];

    for item in &req.items {
        let order: Option<GlassesOrder> = conn.query_row(
            "SELECT id, order_no, patient_name, patient_phone, patient_id_card, exam_record, exam_evidence_attachments, lens_order, lens_order_evidence_attachments, pickup_notification, status, created_by, created_by_name, created_at, updated_by, updated_at, version, correction_notes FROM glasses_orders WHERE id = ?1",
            params![item.order_id],
            |row| map_order_row(row),
        ).ok();

        let order = match order {
            Some(o) => o,
            None => {
                failures.push(BatchFailure {
                    order_id: item.order_id.clone(),
                    exception_type: ExceptionType::MissingEvidence,
                    reason: "订单不存在".to_string(),
                });
                continue;
            }
        };

        if order.version != item.expected_version {
            let exc_id = format!("exc_{}", Uuid::new_v4().simple());
            let _ = conn.execute(
                "INSERT INTO exception_records (id, order_id, exception_type, reason, operation, operator, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![exc_id, item.order_id, ExceptionType::VersionConflict.to_string(), format!("版本冲突：期望版本{}，当前版本{}", item.expected_version, order.version), "batch_process", auth.user_id, now.to_rfc3339()]
            );
            failures.push(BatchFailure {
                order_id: item.order_id.clone(),
                exception_type: ExceptionType::VersionConflict,
                reason: format!("版本冲突：期望{}，当前{}", item.expected_version, order.version),
            });
            continue;
        }

        let fake_req = ProcessRequest {
            order_id: order.id.clone(),
            action: req.action.clone(),
            notes: req.notes.clone(),
            expected_version: order.version,
            exam_evidence_ok: Some(true),
            lens_order_time_ok: Some(true),
            pickup_evidence_ok: Some(true),
        };

        let (valid, exc_type, reason) = validate_before_process(&order, &req.action, &fake_req);
        if !valid {
            let exc_id = format!("exc_{}", Uuid::new_v4().simple());
            let _ = conn.execute(
                "INSERT INTO exception_records (id, order_id, exception_type, reason, operation, operator, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![exc_id, item.order_id, exc_type.clone().unwrap_or(ExceptionType::MissingEvidence).to_string(), reason.clone(), "batch_process", auth.user_id, now.to_rfc3339()]
            );
            failures.push(BatchFailure {
                order_id: item.order_id.clone(),
                exception_type: exc_type.unwrap_or(ExceptionType::MissingEvidence),
                reason,
            });
            continue;
        }

        let new_status = determine_next_status(&order.status, &req.action);
        let new_version = order.version + 1;

        match conn.execute(
            "UPDATE glasses_orders SET status = ?1, updated_by = ?2, updated_at = ?3, version = ?4 WHERE id = ?5",
            params![new_status.to_string(), auth.user_id, now.to_rfc3339(), new_version, item.order_id],
        ) {
            Ok(_) => {
                let rec_id = format!("proc_{}", Uuid::new_v4().simple());
                let _ = conn.execute(
                    "INSERT INTO processing_records (id, order_id, processed_by, processed_by_name, action, previous_status, new_status, notes, processed_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                    params![rec_id, item.order_id, auth.user_id, user_name, req.action.to_string(), order.status.to_string(), new_status.to_string(), req.notes.clone(), now.to_rfc3339()]
                );
                create_notification_for_next_step(&conn, &item.order_id, &new_status, &order.order_no);
                success_ids.push(item.order_id.clone());
            }
            Err(e) => {
                failures.push(BatchFailure {
                    order_id: item.order_id.clone(),
                    exception_type: ExceptionType::MissingEvidence,
                    reason: format!("数据库错误: {}", e),
                });
            }
        }
    }

    Json(ApiResponse::ok(BatchProcessResult {
        total: req.items.len(),
        success_count: success_ids.len(),
        failed_count: failures.len(),
        success_ids,
        failures,
    }))
}

#[derive(Debug, serde::Deserialize)]
pub struct BatchProcessRequest {
    pub items: Vec<BatchProcessItem>,
    pub action: ProcessAction,
    pub notes: String,
}

#[post("/orders/<order_id>/audit-notes", data = "<body>")]
pub fn add_audit_note(
    pool: &State<DbPool>,
    auth: AuthGuard,
    order_id: &str,
    body: Json<AddAuditNoteRequest>,
) -> Json<ApiResponse<String>> {
    let conn = match pool.get() {
        Ok(c) => c,
        Err(e) => return Json(ApiResponse::err(500, &format!("数据库连接失败: {}", e))),
    };

    let (_user_id, user_name) = get_user_info_from_db(&conn, &auth.user_id);
    let now = Utc::now();
    let note_id = format!("audit_{}", Uuid::new_v4().simple());

    match conn.execute(
        "INSERT INTO audit_notes (id, order_id, author, author_name, content, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![note_id, order_id, auth.user_id, user_name, body.content, now.to_rfc3339()],
    ) {
        Ok(_) => Json(ApiResponse::ok(note_id)),
        Err(e) => Json(ApiResponse::err(500, &format!("添加备注失败: {}", e))),
    }
}

#[derive(Debug, serde::Deserialize)]
pub struct AddAuditNoteRequest {
    pub content: String,
}

#[get("/statistics")]
pub fn get_statistics(
    pool: &State<DbPool>,
    auth: AuthGuard,
) -> Json<ApiResponse<OrderStatistics>> {
    let conn = match pool.get() {
        Ok(c) => c,
        Err(e) => return Json(ApiResponse::err(500, &format!("数据库连接失败: {}", e))),
    };

    let get_count = |status: &str| -> i64 {
        conn.query_row(
            "SELECT COUNT(*) FROM glasses_orders WHERE status = ?1",
            params![status],
            |row| row.get(0),
        )
        .unwrap_or(0)
    };

    let pending = get_count(&OrderStatus::PendingCorrection.to_string());
    let review = get_count(&OrderStatus::UnderReview.to_string());
    let completed = get_count(&OrderStatus::Completed.to_string());
    let rejected = get_count(&OrderStatus::Rejected.to_string());

    Json(ApiResponse::ok(OrderStatistics {
        pending_correction: pending,
        under_review: review,
        completed,
        total: pending + review + completed + rejected,
    }))
}

#[post("/history/trace", data = "<body>")]
pub fn history_trace(
    pool: &State<DbPool>,
    auth: AuthGuard,
    body: Json<HistoryTraceQuery>,
) -> Json<ApiResponse<HistoryTraceResult>> {
    let conn = match pool.get() {
        Ok(c) => c,
        Err(e) => return Json(ApiResponse::err(500, &format!("数据库连接失败: {}", e))),
    };

    let req = body.into_inner();
    let mut conditions: Vec<String> = vec![];
    let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = vec![];

    if let Some(order_no) = &req.order_no {
        conditions.push("order_no LIKE ?".to_string());
        params_vec.push(Box::new(format!("%{}%", order_no)));
    }
    if let Some(name) = &req.patient_name {
        conditions.push("patient_name LIKE ?".to_string());
        params_vec.push(Box::new(format!("%{}%", name)));
    }
    if let Some(phone) = &req.patient_phone {
        conditions.push("patient_phone LIKE ?".to_string());
        params_vec.push(Box::new(format!("%{}%", phone)));
    }
    if let Some(id_card) = &req.patient_id_card {
        conditions.push("patient_id_card = ?".to_string());
        params_vec.push(Box::new(id_card.clone()));

        let dup_check = check_duplicate(&conn, None, Some(id_card), None, None);
        if dup_check.blocked {
            let trace_existing = dup_check.existing_order_id.clone();
            let (exc_count, conflicts): (i64, Vec<(String, String, String, String)>) = {
                let ex: i64 = conn.query_row(
                    "SELECT COUNT(*) FROM exception_records WHERE exception_type IN ('duplicate_record', 'overwrite_attempt') AND order_id = ?1",
                    params![dup_check.existing_order_id.clone().unwrap_or_default()],
                    |row| row.get(0),
                ).unwrap_or(0);

                let conf: Vec<(String, String, String, String)> = if let Some(eoid) = &dup_check.existing_order_id {
                    let mut stmt = conn.prepare(
                        "SELECT id, exception_type, reason, created_at FROM exception_records WHERE order_id = ?1 AND exception_type IN ('duplicate_record', 'overwrite_attempt') ORDER BY created_at DESC LIMIT 10"
                    ).unwrap();
                    stmt.query_map(params![eoid], |row| {
                        Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?, row.get::<_, String>(2)?, row.get::<_, String>(3)?))
                    })
                    .map(|rows| rows.filter_map(|r| r.ok()).collect())
                    .unwrap_or_default()
                } else { vec![] };
                (ex, conf)
            };

            if conditions.is_empty() {
                conditions.push("1=1".to_string());
            }
            let sql = format!(
                "SELECT id, order_no, patient_name, patient_phone, patient_id_card, exam_record, exam_evidence_attachments, lens_order, lens_order_evidence_attachments, pickup_notification, status, created_by, created_by_name, created_at, updated_by, updated_at, version, correction_notes FROM glasses_orders WHERE {} ORDER BY created_at DESC",
                conditions.join(" AND ")
            );
            let params_refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|p| p.as_ref()).collect();
            let mut stmt = conn.prepare(&sql).unwrap();
            let orders: Vec<GlassesOrder> = stmt.query_map(params_refs.as_slice(), |row| map_order_row(row))
                .map(|rows| rows.filter_map(|r| r.ok()).collect())
                .unwrap_or_default();

            return Json(ApiResponse::ok(HistoryTraceResult {
                orders,
                duplicate_block: Some(dup_check),
                duplicate_existing_order_id: trace_existing,
                exception_count: exc_count,
                conflict_exceptions: conflicts.into_iter().map(|(id, t, r, c)| ConflictException {
                    id, exception_type: t, reason: r, created_at: c,
                }).collect(),
            }));
        }
    }

    if conditions.is_empty() {
        conditions.push("1=1".to_string());
    }

    let sql = format!(
        "SELECT id, order_no, patient_name, patient_phone, patient_id_card, exam_record, exam_evidence_attachments, lens_order, lens_order_evidence_attachments, pickup_notification, status, created_by, created_by_name, created_at, updated_by, updated_at, version, correction_notes FROM glasses_orders WHERE {} ORDER BY created_at DESC LIMIT 100",
        conditions.join(" AND ")
    );
    let params_refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|p| p.as_ref()).collect();
    let mut stmt = match conn.prepare(&sql) {
        Ok(s) => s,
        Err(e) => return Json(ApiResponse::err(500, &format!("查询失败: {}", e))),
    };
    let orders: Vec<GlassesOrder> = stmt.query_map(params_refs.as_slice(), |row| map_order_row(row))
        .map(|rows| rows.filter_map(|r| r.ok()).collect())
        .unwrap_or_default();

    Json(ApiResponse::ok(HistoryTraceResult {
        orders,
        duplicate_block: None,
        duplicate_existing_order_id: None,
        exception_count: 0,
        conflict_exceptions: vec![],
    }))
}

#[derive(Debug, serde::Serialize)]
pub struct HistoryTraceResult {
    pub orders: Vec<GlassesOrder>,
    pub duplicate_block: Option<DuplicateBlockResult>,
    pub duplicate_existing_order_id: Option<String>,
    pub exception_count: i64,
    pub conflict_exceptions: Vec<ConflictException>,
}

#[derive(Debug, serde::Serialize)]
pub struct ConflictException {
    pub id: String,
    pub exception_type: String,
    pub reason: String,
    pub created_at: String,
}

fn check_duplicate(
    conn: &rusqlite::Connection,
    exclude_id: Option<&str>,
    patient_id_card: Option<&str>,
    patient_name: Option<&str>,
    patient_phone: Option<&str>,
) -> DuplicateBlockResult {
    let mut conditions: Vec<String> = vec!["status IN ('pending_correction', 'under_review')".to_string()];
    let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = vec![];

    if let Some(id) = exclude_id {
        conditions.push("id != ?".to_string());
        params_vec.push(Box::new(id.to_string()));
    }

    if let Some(id_card) = patient_id_card {
        conditions.push("patient_id_card = ?".to_string());
        params_vec.push(Box::new(id_card.to_string()));
    } else if let (Some(name), Some(phone)) = (patient_name, patient_phone) {
        conditions.push("patient_name = ? AND patient_phone = ?".to_string());
        params_vec.push(Box::new(name.to_string()));
        params_vec.push(Box::new(phone.to_string()));
    } else {
        return DuplicateBlockResult {
            blocked: false,
            reason: String::new(),
            existing_order_id: None,
            existing_order_no: None,
        };
    }

    let sql = format!(
        "SELECT id, order_no, patient_name, patient_id_card, status FROM glasses_orders WHERE {} ORDER BY created_at DESC LIMIT 1",
        conditions.join(" AND ")
    );
    let params_refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|p| p.as_ref()).collect();

    let result: Option<(String, String, String, Option<String>, String)> = conn.query_row(
        &sql,
        params_refs.as_slice(),
        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?)),
    ).ok();

    match result {
        Some((id, order_no, pname, pid_card, status)) => {
            let status_label = match status.as_str() {
                "pending_correction" => "待补正",
                "under_review" => "复核中",
                _ => &status,
            };
            let reason = format!(
                "检测到重复补录拦截：患者{}（身份证号：{}）已存在处于[{}]状态的配镜订单（订单号：{}），同一患者在未办结前不允许重复创建新订单，请在历史追溯中查找并处理已有订单。",
                pname,
                pid_card.unwrap_or_else(|| "未提供".to_string()),
                status_label,
                order_no
            );
            DuplicateBlockResult {
                blocked: true,
                reason,
                existing_order_id: Some(id),
                existing_order_no: Some(order_no),
            }
        }
        None => DuplicateBlockResult {
            blocked: false,
            reason: String::new(),
            existing_order_id: None,
            existing_order_no: None,
        },
    }
}

#[get("/export?<status>")]
pub fn export_orders(
    pool: &State<DbPool>,
    auth: AuthGuard,
    status: Option<String>,
) -> Json<ApiResponse<Vec<u8>>> {
    let conn = match pool.get() {
        Ok(c) => c,
        Err(e) => return Json(ApiResponse::err(500, &format!("数据库连接失败: {}", e))),
    };

    let sql = if let Some(s) = &status {
        format!(
            "SELECT order_no, patient_name, patient_phone, status, created_by_name, created_at, updated_at FROM glasses_orders WHERE status = ?1 ORDER BY created_at DESC"
        )
    } else {
        format!(
            "SELECT order_no, patient_name, patient_phone, status, created_by_name, created_at, updated_at FROM glasses_orders ORDER BY created_at DESC"
        )
    };

    let mut stmt = match conn.prepare(&sql) {
        Ok(s) => s,
        Err(e) => return Json(ApiResponse::err(500, &format!("查询失败: {}", e))),
    };

    let rows: Vec<(String, String, String, String, String, String, Option<String>)> = if let Some(s) = &status {
        stmt.query_map(params![s], |row| {
            Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?, row.get(5)?, row.get(6)?))
        })
    } else {
        stmt.query_map([], |row| {
            Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?, row.get(5)?, row.get(6)?))
        })
    }
    .map(|iter| iter.filter_map(|r| r.ok()).collect())
    .unwrap_or_default();

    let mut wtr = csv::Writer::from_writer(vec![]);
    if let Err(e) = wtr.write_record(&["订单号", "患者姓名", "联系电话", "状态", "创建人", "创建时间", "更新时间"]) {
        return Json(ApiResponse::err(500, &format!("CSV写入失败: {}", e)));
    }
    for (order_no, name, phone, status, creator, created, updated) in rows {
        let status_label = match status.as_str() {
            "pending_correction" => "待补正",
            "under_review" => "复核中",
            "completed" => "办结",
            "rejected" => "已退回",
            _ => &status,
        }.to_string();
        if let Err(e) = wtr.write_record(&[&order_no, &name, &phone, &status_label, &creator, &created, &updated.unwrap_or_default()]) {
            return Json(ApiResponse::err(500, &format!("CSV写入失败: {}", e)));
        }
    }
    let data = wtr.into_inner().unwrap_or_default();
    Json(ApiResponse::ok(data))
}

#[get("/notifications")]
pub fn get_notifications(
    pool: &State<DbPool>,
    auth: AuthGuard,
) -> Json<ApiResponse<Vec<NotificationData>>> {
    let conn = match pool.get() {
        Ok(c) => c,
        Err(e) => return Json(ApiResponse::err(500, &format!("数据库连接失败: {}", e))),
    };

    let mut stmt = match conn.prepare(
        "SELECT id, user_id, order_id, title, content, is_read, created_at FROM notifications WHERE user_id = ?1 ORDER BY created_at DESC LIMIT 50"
    ) {
        Ok(s) => s,
        Err(e) => return Json(ApiResponse::err(500, &format!("查询失败: {}", e))),
    };

    let result: Vec<NotificationData> = stmt.query_map(params![auth.user_id], |row| {
        Ok(NotificationData {
            id: row.get(0)?,
            user_id: row.get(1)?,
            order_id: row.get(2)?,
            title: row.get(3)?,
            content: row.get(4)?,
            is_read: row.get::<_, i32>(5)? == 1,
            created_at: row.get(6)?,
        })
    })
    .map(|rows| rows.filter_map(|r| r.ok()).collect())
    .unwrap_or_default();

    Json(ApiResponse::ok(result))
}

#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct NotificationData {
    pub id: String,
    pub user_id: String,
    pub order_id: Option<String>,
    pub title: String,
    pub content: String,
    pub is_read: bool,
    pub created_at: String,
}

#[put("/notifications/<notif_id>/read")]
pub fn mark_notification_read(
    pool: &State<DbPool>,
    auth: AuthGuard,
    notif_id: &str,
) -> Json<ApiResponse<String>> {
    let conn = match pool.get() {
        Ok(c) => c,
        Err(e) => return Json(ApiResponse::err(500, &format!("数据库连接失败: {}", e))),
    };

    match conn.execute(
        "UPDATE notifications SET is_read = 1 WHERE id = ?1 AND user_id = ?2",
        params![notif_id, auth.user_id],
    ) {
        Ok(_) => Json(ApiResponse::ok(notif_id.to_string())),
        Err(e) => Json(ApiResponse::err(500, &format!("更新失败: {}", e))),
    }
}

#[derive(Debug, serde::Deserialize)]
pub struct UploadAttachmentRequest {
    pub order_id: String,
    pub file_name: String,
    pub file_type: String,
    pub file_data_base64: String,
    pub category: String,
}

#[post("/attachments", data = "<body>")]
pub fn upload_attachment(
    pool: &State<DbPool>,
    auth: AuthGuard,
    body: Json<UploadAttachmentRequest>,
) -> Json<ApiResponse<String>> {
    let conn = match pool.get() {
        Ok(c) => c,
        Err(e) => return Json(ApiResponse::err(500, &format!("数据库连接失败: {}", e))),
    };

    let req = body.into_inner();
    let file_data = match base64_decode(&req.file_data_base64) {
        Ok(d) => d,
        Err(_) => return Json(ApiResponse::err(400, "文件编码错误")),
    };
    let file_size = file_data.len() as i64;

    let attach_id = format!("att_{}", Uuid::new_v4().simple());
    let now = Utc::now();

    match conn.execute(
        "INSERT INTO attachments (id, order_id, file_name, file_type, file_data, file_size, uploaded_at, uploaded_by, category) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        rusqlite::params![attach_id, req.order_id, req.file_name, req.file_type, file_data, file_size, now.to_rfc3339(), auth.user_id, req.category],
    ) {
        Ok(_) => Json(ApiResponse::ok(attach_id)),
        Err(e) => Json(ApiResponse::err(500, &format!("上传失败: {}", e))),
    }
}

fn base64_decode(s: &str) -> Result<Vec<u8>, Box<dyn std::error::Error>> {
    use base64::{engine::general_purpose::STANDARD, Engine as _};
    Ok(STANDARD.decode(s)?)
}

#[get("/attachments/<order_id>")]
pub fn get_attachments(
    pool: &State<DbPool>,
    auth: AuthGuard,
    order_id: &str,
) -> Json<ApiResponse<Vec<AttachmentListData>>> {
    let conn = match pool.get() {
        Ok(c) => c,
        Err(e) => return Json(ApiResponse::err(500, &format!("数据库连接失败: {}", e))),
    };

    let mut stmt = match conn.prepare(
        "SELECT id, file_name, file_type, file_size, uploaded_at, uploaded_by, category FROM attachments WHERE order_id = ?1 ORDER BY uploaded_at DESC"
    ) {
        Ok(s) => s,
        Err(e) => return Json(ApiResponse::err(500, &format!("查询失败: {}", e))),
    };

    let result: Vec<AttachmentListData> = stmt.query_map(params![order_id], |row| {
        Ok(AttachmentListData {
            id: row.get(0)?,
            file_name: row.get(1)?,
            file_type: row.get(2)?,
            file_size: row.get(3)?,
            uploaded_at: row.get(4)?,
            uploaded_by: row.get(5)?,
            category: row.get(6)?,
        })
    })
    .map(|rows| rows.filter_map(|r| r.ok()).collect())
    .unwrap_or_default();

    Json(ApiResponse::ok(result))
}

#[derive(Debug, serde::Serialize)]
pub struct AttachmentListData {
    pub id: String,
    pub file_name: String,
    pub file_type: String,
    pub file_size: i64,
    pub uploaded_at: String,
    pub uploaded_by: String,
    pub category: String,
}
