use axum::{
    extract::{Path, Query, State},
    http::HeaderMap,
    Json,
    Router,
    routing::{get, post},
};
use crate::db::Db;
use crate::models;

fn get_current_user(headers: &HeaderMap, db: &Db) -> Result<models::User, String> {
    let user_id: i64 = headers
        .get("x-user-id")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse().ok())
        .ok_or("未提供用户身份，请先登录")?;
    let conn = db.lock().map_err(|_| "数据库锁定")?;
    crate::db::get_user_by_id(&conn, user_id)?.ok_or("用户不存在".into())
}

pub fn build_router(db: Db) -> Router {
    Router::new()
        .route("/api/auth/login", post(login))
        .route("/api/auth/me", get(me))
        .route("/api/records", get(list_records).post(create_record))
        .route("/api/records/:id", get(get_record).put(update_record))
        .route("/api/records/:id/process", post(process_record))
        .route("/api/records/:id/return", post(return_record_handler))
        .route("/api/records/:id/complete-materials", post(complete_materials_handler))
        .route("/api/records/batch-process", post(batch_process))
        .route("/api/records/:id/attachments", get(get_attachments).post(add_attachment))
        .route("/api/records/:id/processing-records", get(get_processing_records))
        .route("/api/records/:id/audit-notes", get(get_audit_notes).post(add_audit_note))
        .route("/api/records/:id/exception-reasons", get(get_exception_reasons).post(add_exception_reason))
        .route("/api/stats/overview", get(stats_overview))
        .route("/api/stats/due-warnings", get(due_warnings))
        .with_state(db)
}

async fn login(
    State(db): State<Db>,
    Json(req): Json<models::LoginRequest>,
) -> Json<models::ApiResponse<models::LoginResponse>> {
    let conn = match db.lock() {
        Ok(c) => c,
        Err(_) => return Json(models::ApiResponse::err("数据库锁定")),
    };
    let valid = match crate::db::verify_password(&conn, &req.username, &req.password) {
        Ok(v) => v,
        Err(e) => return Json(models::ApiResponse::err(e)),
    };
    if !valid {
        return Json(models::ApiResponse::err("用户名或密码错误"));
    }
    match crate::db::get_user_by_username(&conn, &req.username) {
        Ok(Some(u)) => Json(models::ApiResponse::ok(models::LoginResponse {
            token: u.id.to_string(),
            user: u,
        })),
        _ => Json(models::ApiResponse::err("用户不存在")),
    }
}

async fn me(
    State(db): State<Db>,
    headers: HeaderMap,
) -> Json<models::ApiResponse<models::User>> {
    match get_current_user(&headers, &db) {
        Ok(user) => Json(models::ApiResponse::ok(user)),
        Err(e) => Json(models::ApiResponse::err(e)),
    }
}

async fn list_records(
    State(db): State<Db>,
    Query(query): Query<models::RecordListQuery>,
) -> Json<models::ApiResponse<Vec<models::MeterReadingRecord>>> {
    let conn = match db.lock() {
        Ok(c) => c,
        Err(_) => return Json(models::ApiResponse::err("数据库锁定")),
    };
    match crate::db::list_records(&conn, &query) {
        Ok(records) => Json(models::ApiResponse::ok(records)),
        Err(e) => Json(models::ApiResponse::err(e)),
    }
}

async fn get_record(
    State(db): State<Db>,
    Path(id): Path<i64>,
) -> Json<models::ApiResponse<models::RecordDetail>> {
    let conn = match db.lock() {
        Ok(c) => c,
        Err(_) => return Json(models::ApiResponse::err("数据库锁定")),
    };
    match crate::db::get_record_by_id(&conn, id) {
        Ok(Some(record)) => {
            let attachments = crate::db::get_attachments(&conn, id).unwrap_or_default();
            let processing_records = crate::db::get_processing_records(&conn, id).unwrap_or_default();
            let audit_notes = crate::db::get_audit_notes(&conn, id).unwrap_or_default();
            let exception_reasons = crate::db::get_exception_reasons(&conn, id).unwrap_or_default();
            Json(models::ApiResponse::ok(models::RecordDetail {
                record,
                attachments,
                processing_records,
                audit_notes,
                exception_reasons,
            }))
        }
        Ok(None) => Json(models::ApiResponse::err("记录不存在")),
        Err(e) => Json(models::ApiResponse::err(e)),
    }
}

async fn create_record(
    State(db): State<Db>,
    headers: HeaderMap,
    Json(req): Json<models::CreateRecordRequest>,
) -> Json<models::ApiResponse<models::MeterReadingRecord>> {
    let user = match get_current_user(&headers, &db) {
        Ok(u) => u,
        Err(e) => return Json(models::ApiResponse::err(e)),
    };
    if user.role != "window_staff" {
        return Json(models::ApiResponse::err("仅窗口人员可新建抄表记录"));
    }
    let conn = match db.lock() {
        Ok(c) => c,
        Err(_) => return Json(models::ApiResponse::err("数据库锁定")),
    };
    match crate::db::create_record(&conn, &req, &user) {
        Ok(record) => Json(models::ApiResponse::ok(record)),
        Err(e) => Json(models::ApiResponse::err(e)),
    }
}

async fn update_record(
    State(db): State<Db>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(req): Json<models::UpdateRecordRequest>,
) -> Json<models::ApiResponse<models::MeterReadingRecord>> {
    let user = match get_current_user(&headers, &db) {
        Ok(u) => u,
        Err(e) => return Json(models::ApiResponse::err(e)),
    };
    let conn = match db.lock() {
        Ok(c) => c,
        Err(_) => return Json(models::ApiResponse::err("数据库锁定")),
    };
    match crate::db::update_record(&conn, id, &req, &user) {
        Ok(record) => Json(models::ApiResponse::ok(record)),
        Err(e) => Json(models::ApiResponse::err(e)),
    }
}

async fn process_record(
    State(db): State<Db>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(req): Json<models::ProcessRecordRequest>,
) -> Json<models::ApiResponse<models::MeterReadingRecord>> {
    let user = match get_current_user(&headers, &db) {
        Ok(u) => u,
        Err(e) => return Json(models::ApiResponse::err(e)),
    };
    let conn = match db.lock() {
        Ok(c) => c,
        Err(_) => return Json(models::ApiResponse::err("数据库锁定")),
    };
    match crate::db::process_record(&conn, id, &req, &user) {
        Ok(record) => Json(models::ApiResponse::ok(record)),
        Err(e) => Json(models::ApiResponse::err(e)),
    }
}

async fn return_record_handler(
    State(db): State<Db>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(req): Json<models::ReturnRecordRequest>,
) -> Json<models::ApiResponse<models::MeterReadingRecord>> {
    let user = match get_current_user(&headers, &db) {
        Ok(u) => u,
        Err(e) => return Json(models::ApiResponse::err(e)),
    };
    let conn = match db.lock() {
        Ok(c) => c,
        Err(_) => return Json(models::ApiResponse::err("数据库锁定")),
    };
    match crate::db::return_record(&conn, id, &req, &user) {
        Ok(record) => Json(models::ApiResponse::ok(record)),
        Err(e) => Json(models::ApiResponse::err(e)),
    }
}

async fn complete_materials_handler(
    State(db): State<Db>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(req): Json<models::UpdateRecordRequest>,
) -> Json<models::ApiResponse<models::MeterReadingRecord>> {
    let user = match get_current_user(&headers, &db) {
        Ok(u) => u,
        Err(e) => return Json(models::ApiResponse::err(e)),
    };
    let conn = match db.lock() {
        Ok(c) => c,
        Err(_) => return Json(models::ApiResponse::err("数据库锁定")),
    };
    match crate::db::complete_materials(&conn, id, &req, &user) {
        Ok(record) => Json(models::ApiResponse::ok(record)),
        Err(e) => Json(models::ApiResponse::err(e)),
    }
}

async fn batch_process(
    State(db): State<Db>,
    headers: HeaderMap,
    Json(req): Json<models::BatchProcessRequest>,
) -> Json<models::ApiResponse<models::BatchProcessResponse>> {
    let user = match get_current_user(&headers, &db) {
        Ok(u) => u,
        Err(e) => return Json(models::ApiResponse::err(e)),
    };
    let conn = match db.lock() {
        Ok(c) => c,
        Err(_) => return Json(models::ApiResponse::err("数据库锁定")),
    };
    match crate::db::batch_process(&conn, &req, &user) {
        Ok(results) => Json(models::ApiResponse::ok(models::BatchProcessResponse { results })),
        Err(e) => Json(models::ApiResponse::err(e)),
    }
}

async fn get_attachments(
    State(db): State<Db>,
    Path(id): Path<i64>,
) -> Json<models::ApiResponse<Vec<models::Attachment>>> {
    let conn = match db.lock() {
        Ok(c) => c,
        Err(_) => return Json(models::ApiResponse::err("数据库锁定")),
    };
    match crate::db::get_attachments(&conn, id) {
        Ok(items) => Json(models::ApiResponse::ok(items)),
        Err(e) => Json(models::ApiResponse::err(e)),
    }
}

async fn add_attachment(
    State(db): State<Db>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(req): Json<models::AddAttachmentRequest>,
) -> Json<models::ApiResponse<models::Attachment>> {
    let user = match get_current_user(&headers, &db) {
        Ok(u) => u,
        Err(e) => return Json(models::ApiResponse::err(e)),
    };
    let conn = match db.lock() {
        Ok(c) => c,
        Err(_) => return Json(models::ApiResponse::err("数据库锁定")),
    };
    match crate::db::add_attachment(&conn, id, &req, &user) {
        Ok(item) => Json(models::ApiResponse::ok(item)),
        Err(e) => Json(models::ApiResponse::err(e)),
    }
}

async fn get_processing_records(
    State(db): State<Db>,
    Path(id): Path<i64>,
) -> Json<models::ApiResponse<Vec<models::ProcessingRecord>>> {
    let conn = match db.lock() {
        Ok(c) => c,
        Err(_) => return Json(models::ApiResponse::err("数据库锁定")),
    };
    match crate::db::get_processing_records(&conn, id) {
        Ok(items) => Json(models::ApiResponse::ok(items)),
        Err(e) => Json(models::ApiResponse::err(e)),
    }
}

async fn get_audit_notes(
    State(db): State<Db>,
    Path(id): Path<i64>,
) -> Json<models::ApiResponse<Vec<models::AuditNote>>> {
    let conn = match db.lock() {
        Ok(c) => c,
        Err(_) => return Json(models::ApiResponse::err("数据库锁定")),
    };
    match crate::db::get_audit_notes(&conn, id) {
        Ok(items) => Json(models::ApiResponse::ok(items)),
        Err(e) => Json(models::ApiResponse::err(e)),
    }
}

async fn add_audit_note(
    State(db): State<Db>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(req): Json<models::AddAuditNoteRequest>,
) -> Json<models::ApiResponse<models::AuditNote>> {
    let user = match get_current_user(&headers, &db) {
        Ok(u) => u,
        Err(e) => return Json(models::ApiResponse::err(e)),
    };
    let conn = match db.lock() {
        Ok(c) => c,
        Err(_) => return Json(models::ApiResponse::err("数据库锁定")),
    };
    match crate::db::add_audit_note(&conn, id, &req, &user) {
        Ok(item) => Json(models::ApiResponse::ok(item)),
        Err(e) => Json(models::ApiResponse::err(e)),
    }
}

async fn get_exception_reasons(
    State(db): State<Db>,
    Path(id): Path<i64>,
) -> Json<models::ApiResponse<Vec<models::ExceptionReason>>> {
    let conn = match db.lock() {
        Ok(c) => c,
        Err(_) => return Json(models::ApiResponse::err("数据库锁定")),
    };
    match crate::db::get_exception_reasons(&conn, id) {
        Ok(items) => Json(models::ApiResponse::ok(items)),
        Err(e) => Json(models::ApiResponse::err(e)),
    }
}

async fn add_exception_reason(
    State(db): State<Db>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(req): Json<models::AddExceptionReasonRequest>,
) -> Json<models::ApiResponse<models::ExceptionReason>> {
    let user = match get_current_user(&headers, &db) {
        Ok(u) => u,
        Err(e) => return Json(models::ApiResponse::err(e)),
    };
    let conn = match db.lock() {
        Ok(c) => c,
        Err(_) => return Json(models::ApiResponse::err("数据库锁定")),
    };
    match crate::db::add_exception_reason(&conn, id, &req.reason, &user) {
        Ok(()) => {
            let reasons = crate::db::get_exception_reasons(&conn, id).unwrap_or_default();
            match reasons.into_iter().last() {
                Some(r) => Json(models::ApiResponse::ok(r)),
                None => Json(models::ApiResponse::err("添加失败")),
            }
        }
        Err(e) => Json(models::ApiResponse::err(e)),
    }
}

async fn stats_overview(
    State(db): State<Db>,
) -> Json<models::ApiResponse<models::StatsOverview>> {
    let conn = match db.lock() {
        Ok(c) => c,
        Err(_) => return Json(models::ApiResponse::err("数据库锁定")),
    };
    match crate::db::get_stats_overview(&conn) {
        Ok(stats) => Json(models::ApiResponse::ok(stats)),
        Err(e) => Json(models::ApiResponse::err(e)),
    }
}

async fn due_warnings(
    State(db): State<Db>,
) -> Json<models::ApiResponse<Vec<models::DueWarningItem>>> {
    let conn = match db.lock() {
        Ok(c) => c,
        Err(_) => return Json(models::ApiResponse::err("数据库锁定")),
    };
    match crate::db::get_due_warnings(&conn) {
        Ok(items) => Json(models::ApiResponse::ok(items)),
        Err(e) => Json(models::ApiResponse::err(e)),
    }
}
