use poem::handler;
use poem::web::{Data, Json, Path, Query};
use poem::{IntoResponse, Response};
use serde::Deserialize;
use sqlx::SqlitePool;

use crate::models::*;
use crate::services::Service;

#[derive(Deserialize)]
pub struct ListQuery {
    pub status: Option<String>,
    pub role: Option<String>,
    pub page: Option<i64>,
    pub page_size: Option<i64>,
    pub keyword: Option<String>,
}

#[derive(Deserialize)]
pub struct AuditTrailQuery {
    pub order_id: Option<String>,
    pub role: Option<String>,
    pub action: Option<String>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub page: Option<i64>,
    pub page_size: Option<i64>,
}

fn extract_role(req: &poem::Request) -> String {
    req.headers()
        .get("X-Role")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("unknown")
        .to_string()
}

fn extract_user_id(req: &poem::Request) -> String {
    req.headers()
        .get("X-User-Id")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("anonymous")
        .to_string()
}

#[handler]
pub async fn list_orders(
    pool: Data<&SqlitePool>,
    Query(params): Query<ListQuery>,
) -> Response {
    let page = params.page.unwrap_or(1);
    let page_size = params.page_size.unwrap_or(20);
    match Service::list_orders(
        &pool,
        params.status.as_deref(),
        params.role.as_deref(),
        params.keyword.as_deref(),
        page,
        page_size,
    )
    .await
    {
        Ok(data) => Json(data).into_response(),
        Err(e) => Json(e).with_status(poem::http::StatusCode::INTERNAL_SERVER_ERROR).into_response(),
    }
}

#[handler]
pub async fn get_order(pool: Data<&SqlitePool>, Path(id): Path<String>) -> Response {
    match Service::get_order_detail(&pool, &id).await {
        Ok(data) => Json(data).into_response(),
        Err(e) => {
            let status = if e.code == "NOT_FOUND" {
                poem::http::StatusCode::NOT_FOUND
            } else {
                poem::http::StatusCode::INTERNAL_SERVER_ERROR
            };
            Json(e).with_status(status).into_response()
        }
    }
}

#[handler]
pub async fn create_order(
    pool: Data<&SqlitePool>,
    Json(req): Json<CreateOrderRequest>,
    raw_req: &poem::Request,
) -> Response {
    let role = extract_role(raw_req);
    let user_id = extract_user_id(raw_req);

    match Service::create_order(&pool, &req, &user_id, &role).await {
        Ok(order) => Json(order).with_status(poem::http::StatusCode::CREATED).into_response(),
        Err(e) => Json(e).with_status(poem::http::StatusCode::INTERNAL_SERVER_ERROR).into_response(),
    }
}

#[handler]
pub async fn process_order(
    pool: Data<&SqlitePool>,
    Path(id): Path<String>,
    Json(req): Json<ProcessOrderRequest>,
    raw_req: &poem::Request,
) -> Response {
    let role = extract_role(raw_req);
    let user_id = extract_user_id(raw_req);

    match Service::process_order(&pool, &id, &req, &user_id, &role).await {
        Ok(order) => Json(order).into_response(),
        Err(e) => {
            let status = match e.code.as_str() {
                "NOT_FOUND" => poem::http::StatusCode::NOT_FOUND,
                "VERSION_MISMATCH" | "DUPLICATE_SUBMISSION" => poem::http::StatusCode::CONFLICT,
                "ROLE_UNAUTHORIZED" | "NOT_CURRENT_HANDLER" => {
                    poem::http::StatusCode::FORBIDDEN
                }
                "STATUS_CONFLICT" | "MISSING_EVIDENCE" => {
                    poem::http::StatusCode::BAD_REQUEST
                }
                _ => poem::http::StatusCode::BAD_REQUEST,
            };
            Json(e).with_status(status).into_response()
        }
    }
}

#[handler]
pub async fn batch_process(
    pool: Data<&SqlitePool>,
    Json(req): Json<BatchProcessRequest>,
    raw_req: &poem::Request,
) -> Response {
    let role = extract_role(raw_req);
    let user_id = extract_user_id(raw_req);

    let result = Service::batch_process(&pool, &req, &user_id, &role).await;
    Json(result).into_response()
}

#[handler]
pub async fn import_orders(
    pool: Data<&SqlitePool>,
    Json(req): Json<ImportRequest>,
    raw_req: &poem::Request,
) -> Response {
    let user_id = extract_user_id(raw_req);

    match Service::import_orders(&pool, &req, &user_id).await {
        Ok(resp) => Json(resp).into_response(),
        Err(e) => Json(e).with_status(poem::http::StatusCode::INTERNAL_SERVER_ERROR).into_response(),
    }
}

#[handler]
pub async fn get_import_batch(pool: Data<&SqlitePool>, Path(batch_id): Path<String>) -> Response {
    match Service::get_import_batch_detail(&pool, &batch_id).await {
        Ok(data) => Json(data).into_response(),
        Err(e) => {
            let status = if e.code == "NOT_FOUND" {
                poem::http::StatusCode::NOT_FOUND
            } else {
                poem::http::StatusCode::INTERNAL_SERVER_ERROR
            };
            Json(e).with_status(status).into_response()
        }
    }
}

#[handler]
pub async fn get_audit_trail(
    pool: Data<&SqlitePool>,
    Query(params): Query<AuditTrailQuery>,
) -> Response {
    let page = params.page.unwrap_or(1);
    let page_size = params.page_size.unwrap_or(20);
    match Service::get_audit_trail(
        &pool,
        params.order_id.as_deref(),
        params.role.as_deref(),
        params.action.as_deref(),
        params.start_date.as_deref(),
        params.end_date.as_deref(),
        page,
        page_size,
    )
    .await
    {
        Ok(data) => Json(data).into_response(),
        Err(e) => Json(e).with_status(poem::http::StatusCode::INTERNAL_SERVER_ERROR).into_response(),
    }
}

#[handler]
pub async fn add_attachment(
    pool: Data<&SqlitePool>,
    Path(id): Path<String>,
    Json(req): Json<CreateAttachmentRequest>,
    raw_req: &poem::Request,
) -> Response {
    let user_id = extract_user_id(raw_req);

    match Service::add_attachment(&pool, &id, &req, &user_id).await {
        Ok(att) => Json(att).with_status(poem::http::StatusCode::CREATED).into_response(),
        Err(e) => {
            let status = if e.code == "NOT_FOUND" {
                poem::http::StatusCode::NOT_FOUND
            } else {
                poem::http::StatusCode::INTERNAL_SERVER_ERROR
            };
            Json(e).with_status(status).into_response()
        }
    }
}

#[handler]
pub async fn get_attachments(pool: Data<&SqlitePool>, Path(id): Path<String>) -> Response {
    match Service::get_order_attachments(&pool, &id).await {
        Ok(data) => Json(data).into_response(),
        Err(e) => Json(e).with_status(poem::http::StatusCode::INTERNAL_SERVER_ERROR).into_response(),
    }
}
