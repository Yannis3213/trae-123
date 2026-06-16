use actix_web::{web, HttpResponse, HttpRequest, Responder, HttpMessage};
use serde::{Deserialize, Serialize};
use validator::Validate;
use crate::models::*;
use crate::services::OrderService;
use crate::utils::{AppResult, Claims, DbPool};

async fn extract_claims(req: &HttpRequest) -> AppResult<Claims> {
    req.extensions()
        .get::<Claims>()
        .cloned()
        .ok_or_else(|| crate::utils::AppError::AuthenticationError("未授权访问".to_string()))
}

pub async fn get_orders(
    pool: web::Data<DbPool>,
    req: HttpRequest,
    params: web::Query<OrderQueryParams>,
) -> AppResult<impl Responder> {
    let claims = extract_claims(&req).await?;
    let result = OrderService::get_orders(pool.get_ref(), params.into_inner(), &claims).await?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(result)))
}

pub async fn get_order_detail(
    pool: web::Data<DbPool>,
    req: HttpRequest,
    order_id: web::Path<i64>,
) -> AppResult<impl Responder> {
    let claims = extract_claims(&req).await?;
    let result = OrderService::get_order_detail(pool.get_ref(), order_id.into_inner(), &claims).await?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(result)))
}

pub async fn create_order(
    pool: web::Data<DbPool>,
    req: HttpRequest,
    body: web::Json<CreateOrderRequest>,
) -> AppResult<impl Responder> {
    let claims = extract_claims(&req).await?;
    body.validate()?;
    let result = OrderService::create_order(pool.get_ref(), body.into_inner(), &claims).await?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(result)))
}

pub async fn submit_order(
    pool: web::Data<DbPool>,
    req: HttpRequest,
    order_id: web::Path<i64>,
    body: web::Json<AuditTrailRequest>,
) -> AppResult<impl Responder> {
    let claims = extract_claims(&req).await?;
    let result = OrderService::submit_order(pool.get_ref(), order_id.into_inner(), &claims, body.into_inner()).await?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(result)))
}

pub async fn return_order(
    pool: web::Data<DbPool>,
    req: HttpRequest,
    order_id: web::Path<i64>,
    body: web::Json<AuditTrailRequest>,
) -> AppResult<impl Responder> {
    let claims = extract_claims(&req).await?;
    let result = OrderService::return_order(pool.get_ref(), order_id.into_inner(), &claims, body.into_inner()).await?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(result)))
}

pub async fn approve_order(
    pool: web::Data<DbPool>,
    req: HttpRequest,
    order_id: web::Path<i64>,
    body: web::Json<AuditTrailRequest>,
) -> AppResult<impl Responder> {
    let claims = extract_claims(&req).await?;
    let result = OrderService::approve_order(pool.get_ref(), order_id.into_inner(), &claims, body.into_inner()).await?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(result)))
}

pub async fn review_order(
    pool: web::Data<DbPool>,
    req: HttpRequest,
    order_id: web::Path<i64>,
    body: web::Json<AuditTrailRequest>,
) -> AppResult<impl Responder> {
    let claims = extract_claims(&req).await?;
    let result = OrderService::review_order(pool.get_ref(), order_id.into_inner(), &claims, body.into_inner()).await?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(result)))
}

pub async fn archive_order(
    pool: web::Data<DbPool>,
    req: HttpRequest,
    order_id: web::Path<i64>,
    body: web::Json<AuditTrailRequest>,
) -> AppResult<impl Responder> {
    let claims = extract_claims(&req).await?;
    let result = OrderService::archive_order(pool.get_ref(), order_id.into_inner(), &claims, body.into_inner()).await?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(result)))
}

pub async fn correct_order(
    pool: web::Data<DbPool>,
    req: HttpRequest,
    order_id: web::Path<i64>,
    body: web::Json<CorrectOrderRequest>,
) -> AppResult<impl Responder> {
    let claims = extract_claims(&req).await?;
    body.order.validate()?;
    let result = OrderService::correct_order(
        pool.get_ref(),
        order_id.into_inner(),
        body.order.clone(),
        &claims,
        body.audit.clone(),
    ).await?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(result)))
}

pub async fn get_audit_trails(
    pool: web::Data<DbPool>,
    req: HttpRequest,
    order_id: web::Path<i64>,
) -> AppResult<impl Responder> {
    let claims = extract_claims(&req).await?;
    let result = OrderService::get_audit_trails(pool.get_ref(), order_id.into_inner(), &claims).await?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(result)))
}

pub fn order_routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/replenishment-orders")
            .route("", web::get().to(get_orders))
            .route("", web::post().to(create_order))
            .route("/{id}", web::get().to(get_order_detail))
            .route("/{id}/submit", web::put().to(submit_order))
            .route("/{id}/return", web::put().to(return_order))
            .route("/{id}/approve", web::put().to(approve_order))
            .route("/{id}/review", web::put().to(review_order))
            .route("/{id}/archive", web::put().to(archive_order))
            .route("/{id}/correct", web::put().to(correct_order))
            .route("/{id}/audit-trails", web::get().to(get_audit_trails))
    );
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CorrectOrderRequest {
    pub order: CreateOrderRequest,
    pub audit: AuditTrailRequest,
}
