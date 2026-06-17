use rocket::serde::json::Json;
use rocket::State;
use crate::db::DbPool;
use crate::models::*;
use crate::services::order_service;
use rocket::http::Status;
use rocket::form::{FromForm, Form};
use rocket::fs::TempFile;
use tokio::io::AsyncReadExt;

#[derive(FromForm)]
pub struct AttachmentForm<'r> {
    pub file: TempFile<'r>,
    pub type_: &'r str,
    pub remark: Option<&'r str>,
    pub operator: Option<&'r str>,
    pub operator_role: Option<&'r str>,
}

#[get("/api/orders?<status>&<search>&<page>&<page_size>")]
pub async fn get_orders(
    pool: &State<DbPool>,
    status: Option<String>,
    search: Option<String>,
    page: Option<i64>,
    page_size: Option<i64>,
) -> Result<Json<PaginatedResponse<ServiceOrder>>, (Status, String)> {
    let page = page.unwrap_or(1);
    let page_size = page_size.unwrap_or(10);

    match order_service::get_orders(
        pool.inner(),
        status.as_deref(),
        search.as_deref(),
        page,
        page_size,
    ).await {
        Ok(resp) => Ok(Json(resp)),
        Err(e) => Err((Status::InternalServerError, e.to_string())),
    }
}

#[get("/api/orders/<id>")]
pub async fn get_order_detail(
    pool: &State<DbPool>,
    id: i64,
) -> Result<Json<ServiceOrderDetail>, (Status, String)> {
    match order_service::get_order_detail(pool.inner(), id).await {
        Ok(Some(detail)) => Ok(Json(detail)),
        Ok(None) => Err((Status::NotFound, "服务单不存在".to_string())),
        Err(e) => Err((Status::InternalServerError, e.to_string())),
    }
}

#[post("/api/orders", format = "json", data = "<data>")]
pub async fn create_order(
    pool: &State<DbPool>,
    data: Json<OrderCreate>,
) -> Result<Json<ServiceOrder>, (Status, String)> {
    let created_by = 1;
    let created_by_name = data.operator.clone().unwrap_or_else(|| "用户".to_string());
    let operator_role = data.operator_role.clone().unwrap_or_else(|| "service_advisor".to_string());

    match order_service::create_order(pool.inner(), data.into_inner(), created_by, &created_by_name, &operator_role).await {
        Ok(order) => Ok(Json(order)),
        Err(e) => Err((Status::BadRequest, e.to_string())),
    }
}

#[put("/api/orders/<id>", format = "json", data = "<data>")]
pub async fn update_order(
    pool: &State<DbPool>,
    id: i64,
    data: Json<OrderUpdate>,
) -> Result<Json<ServiceOrder>, (Status, String)> {
    let operator = data.operator.clone().unwrap_or_else(|| "用户".to_string());
    let operator_role = data.operator_role.clone().unwrap_or_else(|| "service_advisor".to_string());

    match order_service::update_order(pool.inner(), id, data.into_inner(), &operator, &operator_role).await {
        Ok(order) => Ok(Json(order)),
        Err(e) => Err((Status::BadRequest, e.to_string())),
    }
}

#[post("/api/orders/<id>/submit", format = "json", data = "<data>")]
pub async fn submit_order(
    pool: &State<DbPool>,
    id: i64,
    data: Json<RemarkRequest>,
) -> Result<Json<ServiceOrder>, (Status, String)> {
    let operator = data.operator.clone().unwrap_or_else(|| "用户".to_string());
    let role = data.operator_role.clone().unwrap_or_else(|| "service_advisor".to_string());
    let remark = data.remark.clone();

    match order_service::submit_order(pool.inner(), id, &operator, &role, remark.as_deref()).await {
        Ok(order) => Ok(Json(order)),
        Err(e) => Err((Status::BadRequest, e.to_string())),
    }
}

#[post("/api/orders/<id>/verify-pass", format = "json", data = "<data>")]
pub async fn verify_pass(
    pool: &State<DbPool>,
    id: i64,
    data: Json<RemarkRequest>,
) -> Result<Json<ServiceOrder>, (Status, String)> {
    let operator = data.operator.clone().unwrap_or_else(|| "用户".to_string());
    let operator_role = data.operator_role.clone().unwrap_or_else(|| "technician".to_string());
    let remark = data.remark.clone();

    match order_service::verify_pass(pool.inner(), id, &operator, &operator_role, remark.as_deref()).await {
        Ok(order) => Ok(Json(order)),
        Err(e) => Err((Status::BadRequest, e.to_string())),
    }
}

#[post("/api/orders/<id>/verify-reject", format = "json", data = "<data>")]
pub async fn verify_reject(
    pool: &State<DbPool>,
    id: i64,
    data: Json<RejectRequest>,
) -> Result<Json<ServiceOrder>, (Status, String)> {
    let operator = data.operator.clone().unwrap_or_else(|| "用户".to_string());
    let operator_role = data.operator_role.clone().unwrap_or_else(|| "technician".to_string());
    let reject_reason = data.reject_reason.clone();
    let remark = data.remark.clone();

    match order_service::verify_reject(pool.inner(), id, &reject_reason, &operator, &operator_role, remark.as_deref()).await {
        Ok(order) => Ok(Json(order)),
        Err(e) => Err((Status::BadRequest, e.to_string())),
    }
}

#[post("/api/orders/<id>/approve-pass", format = "json", data = "<data>")]
pub async fn approve_pass(
    pool: &State<DbPool>,
    id: i64,
    data: Json<RemarkRequest>,
) -> Result<Json<ServiceOrder>, (Status, String)> {
    let operator = data.operator.clone().unwrap_or_else(|| "用户".to_string());
    let operator_role = data.operator_role.clone().unwrap_or_else(|| "aftersales_manager".to_string());
    let remark = data.remark.clone();

    match order_service::approve_pass(pool.inner(), id, &operator, &operator_role, remark.as_deref()).await {
        Ok(order) => Ok(Json(order)),
        Err(e) => Err((Status::BadRequest, e.to_string())),
    }
}

#[post("/api/orders/<id>/approve-reject", format = "json", data = "<data>")]
pub async fn approve_reject(
    pool: &State<DbPool>,
    id: i64,
    data: Json<RejectRequest>,
) -> Result<Json<ServiceOrder>, (Status, String)> {
    let operator = data.operator.clone().unwrap_or_else(|| "用户".to_string());
    let operator_role = data.operator_role.clone().unwrap_or_else(|| "aftersales_manager".to_string());
    let reject_reason = data.reject_reason.clone();
    let remark = data.remark.clone();

    match order_service::approve_reject(pool.inner(), id, &reject_reason, &operator, &operator_role, remark.as_deref()).await {
        Ok(order) => Ok(Json(order)),
        Err(e) => Err((Status::BadRequest, e.to_string())),
    }
}

#[post("/api/orders/<id>/correct", format = "json", data = "<data>")]
pub async fn correct_order(
    pool: &State<DbPool>,
    id: i64,
    data: Json<CorrectRequest>,
) -> Result<Json<ServiceOrder>, (Status, String)> {
    let operator = data.operator.clone().unwrap_or_else(|| "用户".to_string());
    let operator_role = data.operator_role.clone().unwrap_or_else(|| "service_advisor".to_string());
    let correct_content = data.correct_content.clone();
    let remark = data.remark.clone();

    match order_service::correct_order(pool.inner(), id, &correct_content, &operator, &operator_role, remark.as_deref()).await {
        Ok(order) => Ok(Json(order)),
        Err(e) => Err((Status::BadRequest, e.to_string())),
    }
}

#[post("/api/orders/batch-action", format = "json", data = "<data>")]
pub async fn batch_action(
    pool: &State<DbPool>,
    data: Json<BatchActionRequest>,
) -> Result<Json<BatchActionResult>, (Status, String)> {
    let operator = data.operator.clone().unwrap_or_else(|| "用户".to_string());
    let role = data.operator_role.clone().unwrap_or_else(|| "service_advisor".to_string());
    let ids = data.ids.clone();
    let action = data.action.clone();
    let remark = data.remark.clone();

    match order_service::batch_action(pool.inner(), &ids, &action, &operator, &role, remark.as_deref()).await {
        Ok(result) => Ok(Json(result)),
        Err(e) => Err((Status::BadRequest, e.to_string())),
    }
}

#[get("/api/orders/<id>/records")]
pub async fn get_records(
    pool: &State<DbPool>,
    id: i64,
) -> Result<Json<Vec<ProcessRecord>>, (Status, String)> {
    match order_service::get_records(pool.inner(), id).await {
        Ok(records) => Ok(Json(records)),
        Err(e) => Err((Status::InternalServerError, e.to_string())),
    }
}

#[get("/api/orders/<id>/audit-notes")]
pub async fn get_audit_notes(
    pool: &State<DbPool>,
    id: i64,
) -> Result<Json<Vec<AuditNote>>, (Status, String)> {
    match order_service::get_audit_notes(pool.inner(), id).await {
        Ok(notes) => Ok(Json(notes)),
        Err(e) => Err((Status::InternalServerError, e.to_string())),
    }
}

#[post("/api/orders/<id>/audit-notes", format = "json", data = "<data>")]
pub async fn add_audit_note(
    pool: &State<DbPool>,
    id: i64,
    data: Json<AuditNoteCreate>,
) -> Result<Json<AuditNote>, (Status, String)> {
    let operator = data.operator.clone().unwrap_or_else(|| "用户".to_string());
    let operator_role = data.operator_role.clone().unwrap_or_else(|| "service_advisor".to_string());
    match order_service::add_audit_note(pool.inner(), id, &data.content, &operator, &operator_role).await {
        Ok(note) => Ok(Json(note)),
        Err(e) => Err((Status::BadRequest, e.to_string())),
    }
}

#[get("/api/orders/<id>/attachments")]
pub async fn get_attachments(
    pool: &State<DbPool>,
    id: i64,
) -> Result<Json<Vec<Attachment>>, (Status, String)> {
    match order_service::get_attachments(pool.inner(), id).await {
        Ok(attachments) => Ok(Json(attachments)),
        Err(e) => Err((Status::InternalServerError, e.to_string())),
    }
}

#[delete("/api/attachments/<id>")]
pub async fn delete_attachment(
    pool: &State<DbPool>,
    id: i64,
) -> Result<Json<serde_json::Value>, (Status, String)> {
    match order_service::delete_attachment(pool.inner(), id).await {
        Ok(success) => Ok(Json(serde_json::json!({ "success": success }))),
        Err(e) => Err((Status::InternalServerError, e.to_string())),
    }
}

#[post("/api/orders/<id>/attachments", format = "multipart/form-data", data = "<form>")]
pub async fn upload_attachment(
    pool: &State<DbPool>,
    id: i64,
    form: Form<AttachmentForm<'_>>,
) -> Result<Json<Attachment>, (Status, String)> {
    let operator = form.operator.unwrap_or("用户");
    let operator_role = form.operator_role.unwrap_or("service_advisor");

    let file_name = form.file.name().unwrap_or("unnamed").to_string();
    let file_size_u64 = form.file.len() as u64;

    let mut reader = form.file.open().await
        .map_err(|e| (Status::BadRequest, format!("读取文件失败: {}", e)))?;

    let max_size: u64 = 20 * 1024 * 1024; // 20MB
    let cap: usize = max_size.min(file_size_u64) as usize;
    let mut buf: Vec<u8> = Vec::with_capacity(cap);
    let bytes_read: usize = reader.read_to_end(&mut buf).await
        .map_err(|e| (Status::BadRequest, format!("读取文件失败: {}", e)))?;

    if bytes_read as u64 > max_size {
        return Err((Status::BadRequest, "文件超过大小限制(20MB)".to_string()));
    }

    let type_ = form.type_.to_string();
    let remark = form.remark.map(|s| s.to_string());

    match order_service::upload_attachment(
        pool.inner(),
        id,
        &type_,
        &file_name,
        file_size_u64 as i64,
        &buf,
        operator,
        operator_role,
        remark.as_deref(),
    ).await {
        Ok(att) => Ok(Json(att)),
        Err(e) => Err((Status::BadRequest, e.to_string())),
    }
}
