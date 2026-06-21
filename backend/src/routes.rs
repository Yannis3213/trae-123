use crate::models::*;
use crate::db::DbPool;
use crate::auth::{AuthGuard, require_role, get_user_by_id, login as auth_login};
use rocket::serde::json::Json;
use rocket::{Route, State};
use rusqlite::params;
use uuid::Uuid;
use chrono::{DateTime, Utc};

pub const ORDER_FIELDS: &str = "id, order_no, patient_name, patient_phone, patient_id_card, \
    exam_record, exam_evidence_attachments, lens_order, lens_order_evidence_attachments, \
    pickup_notification, status, created_by, created_by_name, created_at, updated_by, updated_at, version, correction_notes";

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
        delete_attachment,
    ]
}

fn now() -> DateTime<Utc> { Utc::now() }

fn parse_datetime(s: &str) -> DateTime<Utc> {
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

fn write_exception(conn: &rusqlite::Connection, order_id: &str, exc_type: ExceptionType, reason: &str, operation: &str, operator: &str) {
    let exc_id = format!("exc_{}", Uuid::new_v4().simple());
    let _ = conn.execute(
        "INSERT INTO exception_records (id, order_id, exception_type, reason, operation, operator, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![exc_id, order_id, exc_type.to_string(), reason, operation, operator, now().to_rfc3339()],
    );
}

fn write_processing_record(conn: &rusqlite::Connection, order_id: &str, processed_by: &str, processed_by_name: &str, action: &str, prev_status: &str, new_status: &str, notes: &str) {
    let rec_id = format!("proc_{}", Uuid::new_v4().simple());
    let _ = conn.execute(
        "INSERT INTO processing_records (id, order_id, processed_by, processed_by_name, action, previous_status, new_status, notes, processed_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![rec_id, order_id, processed_by, processed_by_name, action, prev_status, new_status, notes, now().to_rfc3339()],
    );
}

fn write_audit_note(conn: &rusqlite::Connection, order_id: &str, author: &str, author_name: &str, content: &str) {
    let note_id = format!("note_{}", Uuid::new_v4().simple());
    let _ = conn.execute(
        "INSERT INTO audit_notes (id, order_id, author, author_name, content, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![note_id, order_id, author, author_name, content, now().to_rfc3339()],
    );
}

fn category_to_column(category: &str) -> Option<&'static str> {
    match category {
        "exam_evidence" => Some("exam_evidence_attachments"),
        "lens_order_evidence" => Some("lens_order_evidence_attachments"),
        "pickup_evidence" => Some("pickup_notification"),
        _ => None,
    }
}

fn category_to_label(category: &str) -> &'static str {
    match category {
        "exam_evidence" => "验光档案证据",
        "lens_order_evidence" => "镜片订购证据",
        "pickup_evidence" => "取镜通知证据",
        _ => "附件",
    }
}

fn sync_attachments_for_order(conn: &rusqlite::Connection, order_id: &str, category: &str) -> Result<(), String> {
    let col = match category_to_column(category) {
        Some(c) => c,
        None => return Ok(()),
    };

    // 获取订单当前版本号和信息
    let (current_version, current_status) = conn.query_row(
        "SELECT version, status FROM glasses_orders WHERE id = ?1",
        params![order_id],
        |row| Ok((row.get::<_, i32>(0)?, row.get::<_, String>(1)?)),
    ).map_err(|e| e.to_string())?;

    // 从 attachments 表中拉取该类别下的全部附件
    let mut stmt = conn.prepare(
        "SELECT id, file_name, file_type, uploaded_at, uploaded_by FROM attachments WHERE order_id = ?1 AND category = ?2 ORDER BY uploaded_at ASC"
    ).map_err(|e| e.to_string())?;

    let atts_vec: Vec<AttachmentRef> = stmt.query_map(params![order_id, category], |row| {
        Ok(AttachmentRef {
            id: row.get(0)?,
            file_name: row.get(1)?,
            file_type: row.get(2)?,
            uploaded_at: parse_datetime(&row.get::<_, String>(3)?),
            uploaded_by: row.get(4)?,
        })
    }).map_err(|e| e.to_string())?
      .filter_map(|r| r.ok())
      .collect();

    let atts_json = serde_json::to_string(&atts_vec).map_err(|e| e.to_string())?;
    let new_version = current_version + 1;

    if category == "pickup_evidence" {
        // pickup_evidence 需要合并到 pickup_notification 的 JSON 中
        let (existing_json,): (Option<String>,) = conn.query_row(
            "SELECT pickup_notification FROM glasses_orders WHERE id = ?1",
            params![order_id],
            |row| Ok((row.get(0)?,)),
        ).map_err(|e| e.to_string())?;

        let mut pickup: PickupNotification = existing_json
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_else(|| PickupNotification {
                notified_at: None,
                notification_method: String::new(),
                notification_evidence: String::new(),
                picked_up_at: None,
                recipient_name: None,
                recipient_id: None,
            });

        // 取镜证据：把附件列表拼到 notification_evidence 字段的描述里（保持字符串格式）
        let file_list: Vec<String> = atts_vec.iter().map(|a| format!("[附件] {}", a.file_name)).collect();
        if !file_list.is_empty() {
            let base = if pickup.notification_evidence.is_empty() {
                String::new()
            } else {
                format!("{}；", pickup.notification_evidence.trim_end_matches('；'))
            };
            pickup.notification_evidence = format!("{}{}", base, file_list.join("；"));
        }

        let pickup_json = serde_json::to_string(&pickup).map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE glasses_orders SET pickup_notification = ?1, updated_by = ?2, updated_at = ?3, version = ?4 WHERE id = ?5",
            params![pickup_json, "system", now().to_rfc3339(), new_version, order_id],
        ).map_err(|e| e.to_string())?;
    } else {
        conn.execute(
            &format!("UPDATE glasses_orders SET {} = ?1, updated_by = ?2, updated_at = ?3, version = ?4 WHERE id = ?5", col),
            rusqlite::params![atts_json, "system", now().to_rfc3339(), new_version, order_id],
        ).map_err(|e| e.to_string())?;
    }

    // 写入处理记录（附件变更）
    let (user_id, user_name) = ("system".to_string(), "系统同步".to_string());
    write_processing_record(
        conn,
        order_id,
        &user_id,
        &user_name,
        &format!("sync_{}_attachments", category),
        &current_status,
        &current_status,
        &format!("同步{}：共 {} 个附件", category_to_label(category), atts_vec.len()),
    );

    Ok(())
}

fn create_notification_for_next_step(conn: &rusqlite::Connection, order_id: &str, new_status: &OrderStatus, order_no: &str) {
    let target_role = match new_status {
        OrderStatus::UnderReview => "ophthalmologist",
        OrderStatus::DoctorApproved => "operations_manager",
        OrderStatus::PendingCorrection => "optometrist",
        OrderStatus::Completed => "operations_manager",
        _ => return,
    };
    let (title, content) = match new_status {
        OrderStatus::UnderReview => ("新配镜订单待处理".to_string(), format!("配镜订单 {} 已提交，请眼科医生处理", order_no)),
        OrderStatus::DoctorApproved => ("配镜订单待办结".to_string(), format!("配镜订单 {} 医生已通过，请运营主管办结", order_no)),
        OrderStatus::PendingCorrection => ("配镜订单需补正".to_string(), format!("配镜订单 {} 已退回，请验光师补正", order_no)),
        OrderStatus::Completed => ("配镜订单已办结".to_string(), format!("配镜订单 {} 已办结归档", order_no)),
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
    let ts = now().to_rfc3339();
    for uid in user_ids {
        let notif_id = format!("notif_{}", Uuid::new_v4().simple());
        let _ = conn.execute(
            "INSERT INTO notifications (id, user_id, order_id, title, content, is_read, created_at) VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6)",
            params![notif_id, uid, order_id, title, content, ts],
        );
    }
}

fn map_order_row(row: &rusqlite::Row) -> rusqlite::Result<GlassesOrder> {
    let pickup_json: Option<String> = row.get(9)?;
    let status_str: String = row.get(10)?;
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
        pickup_notification: parse_optional_json(pickup_json),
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

fn fetch_order(conn: &rusqlite::Connection, order_id: &str) -> Option<GlassesOrder> {
    conn.query_row(
        &format!("SELECT {} FROM glasses_orders WHERE id = ?1", ORDER_FIELDS),
        params![order_id],
        |row| map_order_row(row),
    ).ok()
}

fn check_and_load_current(conn: &rusqlite::Connection, order_id: &str, expected_version: i32, operation: &str, operator: &str) -> Result<GlassesOrder, (i32, String)> {
    let order = match fetch_order(conn, order_id) {
        Some(o) => o,
        None => return Err((404, "订单不存在".to_string())),
    };
    if order.version != expected_version {
        let reason = format!("版本冲突：期望版本{}，当前版本{}", expected_version, order.version);
        write_exception(conn, order_id, ExceptionType::VersionConflict, &reason, operation, operator);
        return Err((409, reason));
    }
    Ok(order)
}

fn get_user_info(conn: &rusqlite::Connection, user_id: &str) -> (String, String) {
    get_user_by_id(conn, user_id)
        .map(|u| (u.id.clone(), u.real_name.clone()))
        .unwrap_or_else(|_| (user_id.to_string(), "未知用户".to_string()))
}

#[post("/auth/login", data = "<body>")]
pub fn login(pool: &State<DbPool>, body: Json<LoginRequest>) -> Json<ApiResponse<LoginResponse>> {
    match auth_login(pool, body.into_inner()) {
        Ok(resp) => Json(ApiResponse::ok(resp)),
        Err(e) => Json(ApiResponse::err(401, &e)),
    }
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
    let (_, user_name) = get_user_info(&conn, &auth.user_id);
    let order_id = format!("order_{}", Uuid::new_v4().simple());
    let ts = now();
    let order_no = format!("ORD{}{}", ts.format("%Y%m%d"), Uuid::new_v4().simple().to_string().chars().take(4).collect::<String>());

    if let Some(id_card) = &req.patient_id_card {
        let dup = check_duplicate(&conn, None, Some(id_card), None, None);
        if dup.blocked {
            write_exception(&conn, &order_id, ExceptionType::DuplicateRecord, &dup.reason, "create_order", &auth.user_id);
            return Json(ApiResponse::err(409, &dup.reason));
        }
    }

    let exam_json = req.exam_record.as_ref().map(|e| serde_json::to_string(e).unwrap());
    let lens_json = req.lens_order.as_ref().map(|l| serde_json::to_string(l).unwrap());
    let init_status = if req.exam_record.is_some() && req.lens_order.is_some() {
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
            auth.user_id, user_name, ts.to_rfc3339()
        ],
    ) {
        Ok(_) => {
            write_processing_record(&conn, &order_id, &auth.user_id, &user_name, "create", "", &init_status.to_string(), "验光师创建配镜订单");
            Json(ApiResponse::ok(order_id))
        }
        Err(e) => Json(ApiResponse::err(500, &format!("创建订单失败: {}", e))),
    }
}

#[get("/orders?<status>&<page>&<page_size>")]
pub fn get_orders(
    pool: &State<DbPool>,
    _auth: AuthGuard,
    status: Option<String>,
    page: Option<i64>,
    page_size: Option<i64>,
) -> Json<ApiResponse<Vec<GlassesOrder>>> {
    let conn = match pool.get() { Ok(c) => c, Err(e) => return Json(ApiResponse::err(500, &format!("{}", e))) };
    let page = page.unwrap_or(1).max(1);
    let page_size = page_size.unwrap_or(50).min(200);
    let offset = (page - 1) * page_size;
    let result: Result<Vec<GlassesOrder>, String> = if let Some(s) = &status {
        let sql = format!("SELECT {} FROM glasses_orders WHERE status = ?1 ORDER BY created_at DESC LIMIT ?2 OFFSET ?3", ORDER_FIELDS);
        match conn.prepare(&sql) {
            Ok(mut stmt) => match stmt.query_map(params![s, page_size, offset], |row| map_order_row(row)) {
                Ok(rows) => Ok(rows.filter_map(|r| r.ok()).collect()),
                Err(e) => Err(e.to_string()),
            },
            Err(e) => Err(e.to_string()),
        }
    } else {
        let sql = format!("SELECT {} FROM glasses_orders ORDER BY created_at DESC LIMIT ?1 OFFSET ?2", ORDER_FIELDS);
        match conn.prepare(&sql) {
            Ok(mut stmt) => match stmt.query_map(params![page_size, offset], |row| map_order_row(row)) {
                Ok(rows) => Ok(rows.filter_map(|r| r.ok()).collect()),
                Err(e) => Err(e.to_string()),
            },
            Err(e) => Err(e.to_string()),
        }
    };
    match result {
        Ok(list) => Json(ApiResponse::ok(list)),
        Err(e) => Json(ApiResponse::err(500, &e)),
    }
}

#[derive(Debug, serde::Serialize)]
pub struct OrderDetail {
    pub order: GlassesOrder,
    pub processing_records: Vec<ProcessingRecord>,
    pub audit_notes: Vec<AuditNote>,
    pub exceptions: Vec<ExceptionRecord>,
}

fn get_processing_records(conn: &rusqlite::Connection, order_id: &str) -> Vec<ProcessingRecord> {
    let mut stmt = match conn.prepare(
        "SELECT id, order_id, processed_by, processed_by_name, action, previous_status, new_status, notes, processed_at FROM processing_records WHERE order_id = ?1 ORDER BY processed_at DESC"
    ) { Ok(s) => s, Err(_) => return vec![] };
    stmt.query_map(params![order_id], |row| {
        Ok(ProcessingRecord {
            id: row.get(0)?, order_id: row.get(1)?, processed_by: row.get(2)?, processed_by_name: row.get(3)?,
            action: row.get(4)?, previous_status: row.get(5)?, new_status: row.get(6)?,
            notes: row.get(7)?, processed_at: parse_datetime(&row.get::<_, String>(8)?),
        })
    }).map(|rows| rows.filter_map(|r| r.ok()).collect()).unwrap_or_default()
}

fn get_audit_notes(conn: &rusqlite::Connection, order_id: &str) -> Vec<AuditNote> {
    let mut stmt = match conn.prepare(
        "SELECT id, order_id, author, author_name, content, created_at FROM audit_notes WHERE order_id = ?1 ORDER BY created_at DESC"
    ) { Ok(s) => s, Err(_) => return vec![] };
    stmt.query_map(params![order_id], |row| {
        Ok(AuditNote {
            id: row.get(0)?, order_id: row.get(1)?, author: row.get(2)?,
            author_name: row.get(3)?, content: row.get(4)?,
            created_at: parse_datetime(&row.get::<_, String>(5)?),
        })
    }).map(|rows| rows.filter_map(|r| r.ok()).collect()).unwrap_or_default()
}

fn get_exception_records(conn: &rusqlite::Connection, order_id: &str) -> Vec<ExceptionRecord> {
    let mut stmt = match conn.prepare(
        "SELECT id, order_id, exception_type, reason, operation, operator, created_at FROM exception_records WHERE order_id = ?1 ORDER BY created_at DESC"
    ) { Ok(s) => s, Err(_) => return vec![] };
    stmt.query_map(params![order_id], |row| {
        let t: String = row.get(2)?;
        Ok(ExceptionRecord {
            id: row.get(0)?, order_id: row.get(1)?,
            exception_type: t.parse().unwrap_or(ExceptionType::MissingEvidence),
            reason: row.get(3)?, operation: row.get(4)?, operator: row.get(5)?,
            created_at: parse_datetime(&row.get::<_, String>(6)?),
        })
    }).map(|rows| rows.filter_map(|r| r.ok()).collect()).unwrap_or_default()
}

#[get("/orders/<order_id>")]
pub fn get_order_detail(
    pool: &State<DbPool>,
    _auth: AuthGuard,
    order_id: &str,
) -> Json<ApiResponse<OrderDetail>> {
    let conn = match pool.get() { Ok(c) => c, Err(e) => return Json(ApiResponse::err(500, &format!("{}", e))) };
    let order = match fetch_order(&conn, order_id) {
        Some(o) => o, None => return Json(ApiResponse::err(404, "订单不存在")),
    };
    Json(ApiResponse::ok(OrderDetail {
        order,
        processing_records: get_processing_records(&conn, order_id),
        audit_notes: get_audit_notes(&conn, order_id),
        exceptions: get_exception_records(&conn, order_id),
    }))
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
    let conn = match pool.get() { Ok(c) => c, Err(e) => return Json(ApiResponse::err(500, &format!("{}", e))) };
    let req = body.into_inner();
    let ts = now();
    let (_, user_name) = get_user_info(&conn, &auth.user_id);

    let order = match check_and_load_current(&conn, &req.order_id, req.expected_version, "correct_order", &auth.user_id) {
        Ok(o) => o,
        Err((code, msg)) => return Json(ApiResponse::err(code, &msg)),
    };

    if order.status != OrderStatus::PendingCorrection && order.status != OrderStatus::Rejected {
        let reason = "当前订单状态不允许补正操作，仅待补正或已退回状态可补正".to_string();
        write_exception(&conn, &req.order_id, ExceptionType::StatusConflict, &reason, "correct_order", &auth.user_id);
        return Json(ApiResponse::err(409, &reason));
    }

    let new_version = order.version + 1;
    let mut updates: Vec<String> = vec![];
    let mut pv: Vec<Box<dyn rusqlite::ToSql>> = vec![];

    if let Some(name) = &req.patient_name { updates.push("patient_name = ?".into()); pv.push(Box::new(name.clone())); }
    if let Some(phone) = &req.patient_phone { updates.push("patient_phone = ?".into()); pv.push(Box::new(phone.clone())); }
    if let Some(exam) = &req.exam_record { updates.push("exam_record = ?".into()); pv.push(Box::new(serde_json::to_string(exam).unwrap())); }
    if let Some(lens) = &req.lens_order { updates.push("lens_order = ?".into()); pv.push(Box::new(serde_json::to_string(lens).unwrap())); }
    if let Some(pickup) = &req.pickup_notification { updates.push("pickup_notification = ?".into()); pv.push(Box::new(serde_json::to_string(pickup).unwrap())); }
    updates.push("correction_notes = ?".into()); pv.push(Box::new(req.correction_notes.clone()));
    updates.push("updated_by = ?".into()); pv.push(Box::new(auth.user_id.clone()));
    updates.push("updated_at = ?".into()); pv.push(Box::new(ts.to_rfc3339()));
    updates.push("version = ?".into()); pv.push(Box::new(new_version));

    let sql = format!("UPDATE glasses_orders SET {} WHERE id = ?", updates.join(", "));
    pv.push(Box::new(req.order_id.clone()));
    let refs: Vec<&dyn rusqlite::ToSql> = pv.iter().map(|p| p.as_ref()).collect();

    match conn.execute(&sql, refs.as_slice()) {
        Ok(_) => {
            write_processing_record(&conn, &req.order_id, &auth.user_id, &user_name, "correct", &order.status.to_string(), &OrderStatus::PendingCorrection.to_string(), &format!("验光师补正：{}", req.correction_notes));
            Json(ApiResponse::ok(req.order_id))
        }
        Err(e) => Json(ApiResponse::err(500, &format!("补正失败: {}", e))),
    }
}

#[derive(Debug, serde::Deserialize)]
pub struct BatchProcessRequest {
    pub items: Vec<BatchProcessItem>,
    pub action: ProcessAction,
    pub notes: String,
}

struct ValidationResult {
    ok: bool,
    exc_type: ExceptionType,
    reason: String,
}

fn validate_optometrist_submit(order: &GlassesOrder, _req: &ProcessRequest) -> ValidationResult {
    if order.status != OrderStatus::PendingCorrection {
        return ValidationResult { ok: false, exc_type: ExceptionType::StatusConflict, reason: "仅待补正状态的订单可提交复核".into() };
    }
    if order.exam_record.is_none() {
        return ValidationResult { ok: false, exc_type: ExceptionType::MissingEvidence, reason: "缺少验光档案记录，无法提交复核".into() };
    }
    if order.exam_evidence_attachments.is_empty() {
        return ValidationResult { ok: false, exc_type: ExceptionType::MissingEvidence, reason: "缺少验光档案附件证据，请上传验光单等材料".into() };
    }
    if order.lens_order.is_none() {
        return ValidationResult { ok: false, exc_type: ExceptionType::MissingEvidence, reason: "缺少镜片订购信息，无法提交复核".into() };
    }
    if order.lens_order_evidence_attachments.is_empty() {
        return ValidationResult { ok: false, exc_type: ExceptionType::MissingEvidence, reason: "缺少镜片订购证据附件，请上传订购确认单等材料".into() };
    }
    ValidationResult { ok: true, exc_type: ExceptionType::MissingEvidence, reason: String::new() }
}

fn validate_ophthalmologist_approve(order: &GlassesOrder, _req: &ProcessRequest) -> ValidationResult {
    if order.status != OrderStatus::UnderReview {
        return ValidationResult { ok: false, exc_type: ExceptionType::StatusConflict, reason: "仅复核中状态的订单可通过处理".into() };
    }
    if order.exam_record.is_none() {
        return ValidationResult { ok: false, exc_type: ExceptionType::MissingEvidence, reason: "缺少验光档案记录，医生无法通过".into() };
    }
    if order.exam_evidence_attachments.is_empty() {
        return ValidationResult { ok: false, exc_type: ExceptionType::MissingEvidence, reason: "缺少验光档案附件证据，请确认验光单等材料已上传".into() };
    }
    match &order.lens_order {
        Some(lens) => {
            if lens.order_deadline < Utc::now() {
                return ValidationResult { ok: false, exc_type: ExceptionType::DeadlineExceeded, reason: format!("镜片订购已超过截止日期（{}），请先确认供应商是否能按期交货", lens.order_deadline.format("%Y-%m-%d")) };
            }
        },
        None => return ValidationResult { ok: false, exc_type: ExceptionType::MissingEvidence, reason: "缺少镜片订购信息".into() },
    }
    if order.lens_order_evidence_attachments.is_empty() {
        return ValidationResult { ok: false, exc_type: ExceptionType::MissingEvidence, reason: "缺少镜片订购证据附件，请确认订购单等材料已上传".into() };
    }
    ValidationResult { ok: true, exc_type: ExceptionType::MissingEvidence, reason: String::new() }
}

fn validate_ophthalmologist_reject(order: &GlassesOrder, _req: &ProcessRequest) -> ValidationResult {
    if order.status != OrderStatus::UnderReview {
        return ValidationResult { ok: false, exc_type: ExceptionType::StatusConflict, reason: "仅复核中状态的订单可拒绝处理".into() };
    }
    ValidationResult { ok: true, exc_type: ExceptionType::MissingEvidence, reason: String::new() }
}

fn validate_manager_complete(order: &GlassesOrder, _req: &ProcessRequest) -> ValidationResult {
    if order.status != OrderStatus::DoctorApproved {
        return ValidationResult { ok: false, exc_type: ExceptionType::StatusConflict, reason: "仅医生已通过的订单可由主管办结".into() };
    }
    match &order.pickup_notification {
        Some(pickup) => {
            if pickup.notification_evidence.is_empty() {
                return ValidationResult { ok: false, exc_type: ExceptionType::MissingEvidence, reason: "取镜通知缺少证据记录（如通话录音、短信回执、签收回执等）".into() };
            }
            if pickup.picked_up_at.is_none() {
                return ValidationResult { ok: false, exc_type: ExceptionType::MissingEvidence, reason: "患者尚未取镜，无法办结".into() };
            }
        },
        None => return ValidationResult { ok: false, exc_type: ExceptionType::MissingEvidence, reason: "缺少取镜通知记录，无法办结".into() },
    }
    ValidationResult { ok: true, exc_type: ExceptionType::MissingEvidence, reason: String::new() }
}

fn validate_send_back(order: &GlassesOrder, _req: &ProcessRequest) -> ValidationResult {
    if order.status != OrderStatus::UnderReview
        && order.status != OrderStatus::DoctorApproved
        && order.status != OrderStatus::Rejected {
        return ValidationResult { ok: false, exc_type: ExceptionType::StatusConflict, reason: "仅复核中、医生已通过或已退回状态的订单可退回补正".into() };
    }
    ValidationResult { ok: true, exc_type: ExceptionType::MissingEvidence, reason: String::new() }
}

fn validate_by_role_and_action(order: &GlassesOrder, auth: &AuthGuard, action: &ProcessAction, req: &ProcessRequest) -> ValidationResult {
    match (action, &auth.role) {
        (ProcessAction::SubmitForReview, UserRole::Optometrist) => validate_optometrist_submit(order, req),
        (ProcessAction::Approve, UserRole::Ophthalmologist) => validate_ophthalmologist_approve(order, req),
        (ProcessAction::Reject, UserRole::Ophthalmologist) => validate_ophthalmologist_reject(order, req),
        (ProcessAction::Complete, UserRole::OperationsManager) => validate_manager_complete(order, req),
        (ProcessAction::SendBackForCorrection, UserRole::Ophthalmologist) |
        (ProcessAction::SendBackForCorrection, UserRole::OperationsManager) => validate_send_back(order, req),
        _ => ValidationResult { ok: false, exc_type: ExceptionType::PermissionDenied, reason: "当前角色无权执行此操作".into() },
    }
}

fn next_status(current: &OrderStatus, action: &ProcessAction) -> OrderStatus {
    match (current, action) {
        (OrderStatus::PendingCorrection, ProcessAction::SubmitForReview) => OrderStatus::UnderReview,
        (OrderStatus::UnderReview, ProcessAction::Approve) => OrderStatus::DoctorApproved,
        (OrderStatus::UnderReview, ProcessAction::Reject) => OrderStatus::Rejected,
        (OrderStatus::DoctorApproved, ProcessAction::Complete) => OrderStatus::Completed,
        (OrderStatus::DoctorApproved, ProcessAction::SendBackForCorrection) => OrderStatus::PendingCorrection,
        (OrderStatus::Rejected, ProcessAction::SendBackForCorrection) => OrderStatus::PendingCorrection,
        (OrderStatus::UnderReview, ProcessAction::SendBackForCorrection) => OrderStatus::PendingCorrection,
        _ => current.clone(),
    }
}

fn apply_order_status(conn: &rusqlite::Connection, order: &GlassesOrder, new_status: &OrderStatus, operator_id: &str, operator_name: &str, action: &str, notes: &str) -> Result<(), String> {
    let new_version = order.version + 1;
    let ts = now();
    conn.execute(
        "UPDATE glasses_orders SET status = ?1, updated_by = ?2, updated_at = ?3, version = ?4 WHERE id = ?5",
        params![new_status.to_string(), operator_id, ts.to_rfc3339(), new_version, order.id],
    ).map_err(|e| e.to_string())?;
    write_processing_record(conn, &order.id, operator_id, operator_name, action, &order.status.to_string(), &new_status.to_string(), notes);
    create_notification_for_next_step(conn, &order.id, new_status, &order.order_no);
    Ok(())
}

#[post("/orders/process", data = "<body>")]
pub fn process_order(
    pool: &State<DbPool>,
    auth: AuthGuard,
    body: Json<ProcessRequest>,
) -> Json<ApiResponse<String>> {
    let conn = match pool.get() { Ok(c) => c, Err(e) => return Json(ApiResponse::err(500, &format!("{}", e))) };
    let req = body.into_inner();
    let (_, user_name) = get_user_info(&conn, &auth.user_id);

    let order = match check_and_load_current(&conn, &req.order_id, req.expected_version, "process_order", &auth.user_id) {
        Ok(o) => o,
        Err((code, msg)) => return Json(ApiResponse::err(code, &msg)),
    };

    let vr = validate_by_role_and_action(&order, &auth, &req.action, &req);
    if !vr.ok {
        write_exception(&conn, &req.order_id, vr.exc_type.clone(), &vr.reason, "process_order", &auth.user_id);
        let code = match vr.exc_type {
            ExceptionType::StatusConflict => 409,
            ExceptionType::PermissionDenied => 403,
            ExceptionType::VersionConflict => 409,
            _ => 422,
        };
        return Json(ApiResponse::err(code, &vr.reason));
    }

    let ns = next_status(&order.status, &req.action);
    match apply_order_status(&conn, &order, &ns, &auth.user_id, &user_name, &req.action.to_string(), &req.notes) {
        Ok(()) => Json(ApiResponse::ok(req.order_id)),
        Err(e) => Json(ApiResponse::err(500, &format!("处理失败: {}", e))),
    }
}

#[post("/orders/batch-process", data = "<body>")]
pub fn batch_process_orders(
    pool: &State<DbPool>,
    auth: AuthGuard,
    body: Json<BatchProcessRequest>,
) -> Json<ApiResponse<BatchProcessResult>> {
    let allowed = match &body.action {
        ProcessAction::SubmitForReview => &[UserRole::Optometrist][..],
        ProcessAction::Approve | ProcessAction::Reject => &[UserRole::Ophthalmologist][..],
        ProcessAction::Complete => &[UserRole::OperationsManager][..],
        ProcessAction::SendBackForCorrection => &[UserRole::Ophthalmologist, UserRole::OperationsManager][..],
    };
    if let Err(e) = require_role(&auth, allowed) {
        return Json(ApiResponse::err(403, &e));
    }
    let conn = match pool.get() { Ok(c) => c, Err(e) => return Json(ApiResponse::err(500, &format!("{}", e))) };
    let req = body.into_inner();
    let (_, user_name) = get_user_info(&conn, &auth.user_id);

    let mut success_ids: Vec<String> = vec![];
    let mut failures: Vec<BatchFailure> = vec![];

    for item in &req.items {
        let order = match fetch_order(&conn, &item.order_id) {
            Some(o) => o,
            None => {
                failures.push(BatchFailure { order_id: item.order_id.clone(), exception_type: ExceptionType::MissingEvidence, reason: "订单不存在".into() });
                continue;
            }
        };
        if order.version != item.expected_version {
            let r = format!("版本冲突：期望{}，当前{}", item.expected_version, order.version);
            write_exception(&conn, &item.order_id, ExceptionType::VersionConflict, &r, "batch_process", &auth.user_id);
            failures.push(BatchFailure { order_id: item.order_id.clone(), exception_type: ExceptionType::VersionConflict, reason: r });
            continue;
        }
        let fake_req = ProcessRequest {
            order_id: order.id.clone(),
            action: req.action.clone(),
            notes: req.notes.clone(),
            expected_version: order.version,
        };
        let vr = validate_by_role_and_action(&order, &auth, &req.action, &fake_req);
        if !vr.ok {
            write_exception(&conn, &item.order_id, vr.exc_type.clone(), &vr.reason, "batch_process", &auth.user_id);
            failures.push(BatchFailure { order_id: item.order_id.clone(), exception_type: vr.exc_type, reason: vr.reason });
            continue;
        }
        let ns = next_status(&order.status, &req.action);
        match apply_order_status(&conn, &order, &ns, &auth.user_id, &user_name, &req.action.to_string(), &req.notes) {
            Ok(()) => success_ids.push(item.order_id.clone()),
            Err(e) => failures.push(BatchFailure { order_id: item.order_id.clone(), exception_type: ExceptionType::MissingEvidence, reason: format!("DB error: {}", e) }),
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
pub struct AddAuditNoteRequest { pub content: String }

#[post("/orders/<order_id>/audit-notes", data = "<body>")]
pub fn add_audit_note(
    pool: &State<DbPool>,
    auth: AuthGuard,
    order_id: &str,
    body: Json<AddAuditNoteRequest>,
) -> Json<ApiResponse<String>> {
    let conn = match pool.get() { Ok(c) => c, Err(e) => return Json(ApiResponse::err(500, &format!("{}", e))) };
    let (_, user_name) = get_user_info(&conn, &auth.user_id);
    let note_id = format!("audit_{}", Uuid::new_v4().simple());
    match conn.execute(
        "INSERT INTO audit_notes (id, order_id, author, author_name, content, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![note_id, order_id, auth.user_id, user_name, body.content, now().to_rfc3339()],
    ) {
        Ok(_) => Json(ApiResponse::ok(note_id)),
        Err(e) => Json(ApiResponse::err(500, &format!("{}", e))),
    }
}

#[get("/statistics")]
pub fn get_statistics(pool: &State<DbPool>, _auth: AuthGuard) -> Json<ApiResponse<OrderStatistics>> {
    let conn = match pool.get() { Ok(c) => c, Err(e) => return Json(ApiResponse::err(500, &format!("{}", e))) };
    let get_count = |s: &str| -> i64 { conn.query_row("SELECT COUNT(*) FROM glasses_orders WHERE status = ?1", params![s], |row| row.get(0)).unwrap_or(0) };
    let pending = get_count(&OrderStatus::PendingCorrection.to_string());
    let review = get_count(&OrderStatus::UnderReview.to_string());
    let approved = get_count(&OrderStatus::DoctorApproved.to_string());
    let completed = get_count(&OrderStatus::Completed.to_string());
    let rejected = get_count(&OrderStatus::Rejected.to_string());
    Json(ApiResponse::ok(OrderStatistics {
        pending_correction: pending,
        under_review: review,
        doctor_approved: approved,
        completed,
        total: pending + review + approved + completed + rejected,
    }))
}

#[derive(Debug, serde::Serialize)]
pub struct ConflictException {
    pub id: String,
    pub exception_type: String,
    pub reason: String,
    pub created_at: String,
}

#[derive(Debug, serde::Serialize)]
pub struct HistoryTraceResult {
    pub orders: Vec<GlassesOrder>,
    pub duplicate_block: Option<DuplicateBlockResult>,
    pub duplicate_existing_order_id: Option<String>,
    pub exception_count: i64,
    pub conflict_exceptions: Vec<ConflictException>,
}

fn check_duplicate(conn: &rusqlite::Connection, exclude_id: Option<&str>, patient_id_card: Option<&str>, patient_name: Option<&str>, patient_phone: Option<&str>) -> DuplicateBlockResult {
    let mut conds: Vec<String> = vec!["status IN ('pending_correction', 'under_review', 'doctor_approved', 'rejected')".into()];
    let mut pv: Vec<Box<dyn rusqlite::ToSql>> = vec![];
    if let Some(id) = exclude_id { conds.push("id != ?".into()); pv.push(Box::new(id.to_string())); }
    if let Some(id_card) = patient_id_card {
        conds.push("patient_id_card = ?".into()); pv.push(Box::new(id_card.to_string()));
    } else if let (Some(n), Some(p)) = (patient_name, patient_phone) {
        conds.push("patient_name = ? AND patient_phone = ?".into()); pv.push(Box::new(n.to_string())); pv.push(Box::new(p.to_string()));
    } else {
        return DuplicateBlockResult { blocked: false, reason: String::new(), existing_order_id: None, existing_order_no: None };
    }
    let sql = format!("SELECT id, order_no, patient_name, patient_id_card, status FROM glasses_orders WHERE {} ORDER BY created_at DESC LIMIT 1", conds.join(" AND "));
    let refs: Vec<&dyn rusqlite::ToSql> = pv.iter().map(|p| p.as_ref()).collect();
    let found: Option<(String, String, String, Option<String>, String)> = conn.query_row(&sql, refs.as_slice(), |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?))).ok();
    match found {
        Some((eid, eno, pname, pid, status)) => {
            let sl = match status.as_str() {
                "pending_correction" => "待补正",
                "under_review" => "复核中",
                "rejected" => "已退回",
                _ => &status,
            };
            DuplicateBlockResult {
                blocked: true,
                reason: format!(
                    "检测到重复补录拦截：患者{}（身份证号：{}）已存在处于[{}]状态的配镜订单（订单号：{}），同一患者在未办结前不允许重复创建新订单，请在历史追溯中查找并处理已有订单。",
                    pname, pid.unwrap_or_else(|| "未提供".into()), sl, eno
                ),
                existing_order_id: Some(eid),
                existing_order_no: Some(eno),
            }
        }
        None => DuplicateBlockResult { blocked: false, reason: String::new(), existing_order_id: None, existing_order_no: None },
    }
}

fn get_conflict_exceptions(conn: &rusqlite::Connection, oid: &str) -> (i64, Vec<ConflictException>) {
    let c: i64 = conn.query_row(
        "SELECT COUNT(*) FROM exception_records WHERE exception_type IN ('duplicate_record', 'overwrite_attempt') AND order_id = ?1",
        params![oid], |row| row.get(0)
    ).unwrap_or(0);
    let mut stmt = match conn.prepare(
        "SELECT id, exception_type, reason, created_at FROM exception_records WHERE order_id = ?1 AND exception_type IN ('duplicate_record', 'overwrite_attempt') ORDER BY created_at DESC LIMIT 10"
    ) { Ok(s) => s, Err(_) => return (c, vec![]) };
    let list: Vec<ConflictException> = stmt.query_map(params![oid], |row| {
        Ok(ConflictException {
            id: row.get(0)?, exception_type: row.get(1)?,
            reason: row.get(2)?, created_at: row.get(3)?,
        })
    }).map(|rows| rows.filter_map(|r| r.ok()).collect()).unwrap_or_default();
    (c, list)
}

#[post("/history/trace", data = "<body>")]
pub fn history_trace(
    pool: &State<DbPool>,
    _auth: AuthGuard,
    body: Json<HistoryTraceQuery>,
) -> Json<ApiResponse<HistoryTraceResult>> {
    let conn = match pool.get() { Ok(c) => c, Err(e) => return Json(ApiResponse::err(500, &format!("{}", e))) };
    let req = body.into_inner();
    let mut conds: Vec<String> = vec![];
    let mut pv: Vec<Box<dyn rusqlite::ToSql>> = vec![];
    if let Some(v) = &req.order_no { conds.push("order_no LIKE ?".into()); pv.push(Box::new(format!("%{}%", v))); }
    if let Some(v) = &req.patient_name { conds.push("patient_name LIKE ?".into()); pv.push(Box::new(format!("%{}%", v))); }
    if let Some(v) = &req.patient_phone { conds.push("patient_phone LIKE ?".into()); pv.push(Box::new(format!("%{}%", v))); }
    if let Some(v) = &req.patient_id_card { conds.push("patient_id_card = ?".into()); pv.push(Box::new(v.clone())); }

    let dup = if let Some(idc) = &req.patient_id_card {
        let d = check_duplicate(&conn, None, Some(idc), None, None);
        if d.blocked {
            let eid = d.existing_order_id.clone();
            let (exc_count, conflicts) = if let Some(ref oid) = eid {
                get_conflict_exceptions(&conn, oid)
            } else { (0, vec![]) };
            Some((d, eid, exc_count, conflicts))
        } else { None }
    } else { None };

    if conds.is_empty() { conds.push("1=1".into()); }
    let sql = format!("SELECT {} FROM glasses_orders WHERE {} ORDER BY created_at DESC LIMIT 100", ORDER_FIELDS, conds.join(" AND "));
    let refs: Vec<&dyn rusqlite::ToSql> = pv.iter().map(|p| p.as_ref()).collect();
    let orders: Vec<GlassesOrder> = {
        let mut stmt = match conn.prepare(&sql) { Ok(s) => s, Err(e) => return Json(ApiResponse::err(500, &format!("{}", e))) };
        stmt.query_map(refs.as_slice(), |row| map_order_row(row))
            .map(|rows| rows.filter_map(|r| r.ok()).collect()).unwrap_or_default()
    };

    if let Some((d, eid, ec, confs)) = dup {
        return Json(ApiResponse::ok(HistoryTraceResult {
            orders, duplicate_block: Some(d), duplicate_existing_order_id: eid, exception_count: ec, conflict_exceptions: confs,
        }));
    }
    Json(ApiResponse::ok(HistoryTraceResult { orders, duplicate_block: None, duplicate_existing_order_id: None, exception_count: 0, conflict_exceptions: vec![] }))
}

#[get("/export?<status>")]
pub fn export_orders(
    pool: &State<DbPool>,
    _auth: AuthGuard,
    status: Option<String>,
) -> Json<ApiResponse<Vec<u8>>> {
    let conn = match pool.get() { Ok(c) => c, Err(e) => return Json(ApiResponse::err(500, &format!("{}", e))) };
    let rows: Vec<(String, String, String, String, String, String, Option<String>)> = if let Some(s) = &status {
        let sql = "SELECT order_no, patient_name, patient_phone, status, created_by_name, created_at, updated_at FROM glasses_orders WHERE status = ?1 ORDER BY created_at DESC";
        let mut stmt = match conn.prepare(sql) { Ok(s) => s, Err(e) => return Json(ApiResponse::err(500, &format!("{}", e))) };
        stmt.query_map(params![s], |row| {
            Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?, row.get(5)?, row.get(6)?))
        }).map(|iter| iter.filter_map(|r| r.ok()).collect()).unwrap_or_default()
    } else {
        let sql = "SELECT order_no, patient_name, patient_phone, status, created_by_name, created_at, updated_at FROM glasses_orders ORDER BY created_at DESC";
        let mut stmt = match conn.prepare(sql) { Ok(s) => s, Err(e) => return Json(ApiResponse::err(500, &format!("{}", e))) };
        stmt.query_map([], |row| {
            Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?, row.get(5)?, row.get(6)?))
        }).map(|iter| iter.filter_map(|r| r.ok()).collect()).unwrap_or_default()
    };
    let mut wtr = csv::Writer::from_writer(vec![]);
    if wtr.write_record(&["订单号", "患者姓名", "联系电话", "状态", "创建人", "创建时间", "更新时间"]).is_err() {
        return Json(ApiResponse::err(500, "CSV写入失败"));
    }
    for (ono, name, phone, st, creator, created, updated) in rows {
        let sl = match st.as_str() {
            "pending_correction" => "待补正",
            "under_review" => "复核中",
            "completed" => "办结",
            "rejected" => "已退回",
            _ => &st,
        }.to_string();
        if wtr.write_record(&[&ono, &name, &phone, &sl, &creator, &created, &updated.unwrap_or_default()]).is_err() {
            return Json(ApiResponse::err(500, "CSV写入失败"));
        }
    }
    let data = wtr.into_inner().unwrap_or_default();
    Json(ApiResponse::ok(data))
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

#[get("/notifications")]
pub fn get_notifications(pool: &State<DbPool>, auth: AuthGuard) -> Json<ApiResponse<Vec<NotificationData>>> {
    let conn = match pool.get() { Ok(c) => c, Err(e) => return Json(ApiResponse::err(500, &format!("{}", e))) };
    let mut stmt = match conn.prepare("SELECT id, user_id, order_id, title, content, is_read, created_at FROM notifications WHERE user_id = ?1 ORDER BY created_at DESC LIMIT 50") {
        Ok(s) => s, Err(e) => return Json(ApiResponse::err(500, &format!("{}", e))),
    };
    let result: Vec<NotificationData> = stmt.query_map(params![auth.user_id], |row| {
        Ok(NotificationData {
            id: row.get(0)?, user_id: row.get(1)?, order_id: row.get(2)?,
            title: row.get(3)?, content: row.get(4)?,
            is_read: row.get::<_, i32>(5)? == 1, created_at: row.get(6)?,
        })
    }).map(|rows| rows.filter_map(|r| r.ok()).collect()).unwrap_or_default();
    Json(ApiResponse::ok(result))
}

#[put("/notifications/<notif_id>/read")]
pub fn mark_notification_read(pool: &State<DbPool>, auth: AuthGuard, notif_id: &str) -> Json<ApiResponse<String>> {
    let conn = match pool.get() { Ok(c) => c, Err(e) => return Json(ApiResponse::err(500, &format!("{}", e))) };
    match conn.execute("UPDATE notifications SET is_read = 1 WHERE id = ?1 AND user_id = ?2", params![notif_id, auth.user_id]) {
        Ok(_) => Json(ApiResponse::ok(notif_id.to_string())),
        Err(e) => Json(ApiResponse::err(500, &format!("{}", e))),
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

fn b64_decode(s: &str) -> Result<Vec<u8>, Box<dyn std::error::Error>> {
    use base64::{engine::general_purpose::STANDARD, Engine as _};
    Ok(STANDARD.decode(s)?)
}

#[post("/attachments", data = "<body>")]
pub fn upload_attachment(pool: &State<DbPool>, auth: AuthGuard, body: Json<UploadAttachmentRequest>) -> Json<ApiResponse<String>> {
    let conn = match pool.get() { Ok(c) => c, Err(e) => return Json(ApiResponse::err(500, &format!("{}", e))) };
    let req = body.into_inner();

    // 校验 category
    if category_to_column(&req.category).is_none() {
        return Json(ApiResponse::err(400, "不支持的附件类别"));
    }

    let data = match b64_decode(&req.file_data_base64) { Ok(d) => d, Err(_) => return Json(ApiResponse::err(400, "文件编码错误")) };
    let size = data.len() as i64;
    let aid = format!("att_{}", Uuid::new_v4().simple());
    let ts = now().to_rfc3339();

    match conn.execute(
        "INSERT INTO attachments (id, order_id, file_name, file_type, file_data, file_size, uploaded_at, uploaded_by, category) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        rusqlite::params![aid, req.order_id, req.file_name, req.file_type, data, size, ts, auth.user_id, req.category],
    ) {
        Ok(_) => {
            // 同步到订单表
            if let Err(e) = sync_attachments_for_order(&conn, &req.order_id, &req.category) {
                let _ = write_exception(&conn, &req.order_id, ExceptionType::MissingEvidence, &format!("同步附件失败: {}", e), "upload_attachment", &auth.user_id);
            }
            // 写入审计备注
            let (_, user_name) = get_user_info(&conn, &auth.user_id);
            write_audit_note(
                &conn,
                &req.order_id,
                &auth.user_id,
                &user_name,
                &format!("上传{}：{}", category_to_label(&req.category), req.file_name),
            );
            Json(ApiResponse::ok(aid))
        }
        Err(e) => Json(ApiResponse::err(500, &format!("{}", e))),
    }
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

#[get("/attachments/<order_id>?<category>")]
pub fn get_attachments(pool: &State<DbPool>, _auth: AuthGuard, order_id: &str, category: Option<String>) -> Json<ApiResponse<Vec<AttachmentListData>>> {
    let conn = match pool.get() { Ok(c) => c, Err(e) => return Json(ApiResponse::err(500, &format!("{}", e))) };
    let (sql, args_vec) = match category.as_ref().filter(|c| !c.is_empty()) {
        Some(cat) => (
            "SELECT id, file_name, file_type, file_size, uploaded_at, uploaded_by, category FROM attachments WHERE order_id = ?1 AND category = ?2 ORDER BY uploaded_at DESC".to_string(),
            vec![order_id.to_string(), cat.clone()],
        ),
        None => (
            "SELECT id, file_name, file_type, file_size, uploaded_at, uploaded_by, category FROM attachments WHERE order_id = ?1 ORDER BY uploaded_at DESC".to_string(),
            vec![order_id.to_string()],
        ),
    };
    let mut stmt = match conn.prepare(&sql) {
        Ok(s) => s, Err(e) => return Json(ApiResponse::err(500, &format!("{}", e))),
    };
    let params_ref: Vec<&dyn rusqlite::ToSql> = args_vec.iter().map(|s| s as &dyn rusqlite::ToSql).collect();
    let result: Vec<AttachmentListData> = stmt.query_map(rusqlite::params_from_iter(params_ref), |row| {
        Ok(AttachmentListData {
            id: row.get(0)?, file_name: row.get(1)?, file_type: row.get(2)?, file_size: row.get(3)?,
            uploaded_at: row.get(4)?, uploaded_by: row.get(5)?, category: row.get(6)?,
        })
    }).map(|rows| rows.filter_map(|r| r.ok()).collect()).unwrap_or_default();
    Json(ApiResponse::ok(result))
}

#[delete("/attachments/<att_id>")]
pub fn delete_attachment(pool: &State<DbPool>, auth: AuthGuard, att_id: &str) -> Json<ApiResponse<String>> {
    let conn = match pool.get() { Ok(c) => c, Err(e) => return Json(ApiResponse::err(500, &format!("{}", e))) };
    // 查询附件信息
    let (order_id, category) = match conn.query_row(
        "SELECT order_id, category FROM attachments WHERE id = ?1",
        params![att_id],
        |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)),
    ) {
        Ok(v) => v,
        Err(_) => return Json(ApiResponse::err(404, "附件不存在")),
    };
    match conn.execute("DELETE FROM attachments WHERE id = ?1", params![att_id]) {
        Ok(_) => {
            // 同步回写
            if let Err(e) = sync_attachments_for_order(&conn, &order_id, &category) {
                let _ = write_exception(&conn, &order_id, ExceptionType::MissingEvidence, &format!("同步删除附件失败: {}", e), "delete_attachment", &auth.user_id);
            }
            let (_, user_name) = get_user_info(&conn, &auth.user_id);
            write_audit_note(
                &conn,
                &order_id,
                &auth.user_id,
                &user_name,
                &format!("删除{}", category_to_label(&category)),
            );
            Json(ApiResponse::ok(att_id.to_string()))
        }
        Err(e) => Json(ApiResponse::err(500, &format!("{}", e))),
    }
}
