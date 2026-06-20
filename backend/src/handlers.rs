use axum::{
    extract::{Extension, Path, Query, State},
    Json,
};
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;
use std::collections::HashMap;

use crate::{
    auth::{encode_jwt, require_role, verify_password, AuthUser},
    db,
    error::AppError,
    models::{
        BatchImportRequest, BatchImportResponse, CorrectionRequest, CreateOrderRequest,
        LoginRequest, LoginResponse, OrderDetailView, OrderWithOwner, ReviewRequest,
        SideSummaryFlat, SignoffRequest, SubmitCorrectionRequest, UserInfo,
    },
};

#[derive(Debug, Deserialize)]
pub struct OrderQuery {
    pub status: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct MessageResponse {
    pub message: String,
    pub success: bool,
}

#[derive(Debug, Serialize)]
pub struct ActionSuccessResponse {
    pub ok: bool,
    pub order_id: String,
    pub trace_id: Option<String>,
}

pub async fn login(
    State(pool): State<SqlitePool>,
    Json(req): Json<LoginRequest>,
) -> Result<Json<LoginResponse>, AppError> {
    let user = db::get_user_by_username(&pool, &req.username)
        .await?
        .ok_or_else(|| AppError::Auth("用户名或密码错误".to_string()))?;
    if !verify_password(&req.password, &user.password)? {
        return Err(AppError::Auth("用户名或密码错误".to_string()));
    }
    let token = encode_jwt(user.id.clone(), user.username.clone(), user.role.clone())?;
    Ok(Json(LoginResponse {
        token,
        user: UserInfo::from(user),
    }))
}

pub async fn me(
    State(pool): State<SqlitePool>,
    AuthUser { id, .. }: AuthUser,
) -> Result<Json<UserInfo>, AppError> {
    let user = db::get_user_by_id(&pool, &id)
        .await?
        .ok_or_else(|| AppError::Auth("用户不存在".to_string()))?;
    Ok(Json(UserInfo::from(user)))
}

pub async fn list_orders(
    State(pool): State<SqlitePool>,
    AuthUser { id, role, .. }: AuthUser,
    Query(query): Query<OrderQuery>,
) -> Result<Json<Vec<OrderWithOwner>>, AppError> {
    let orders = db::query_orders_by_role(&pool, &role, &id, query.status).await?;
    Ok(Json(orders))
}

pub async fn get_order(
    State(pool): State<SqlitePool>,
    AuthUser { .. }: AuthUser,
    Path(id): Path<String>,
) -> Result<Json<OrderDetailView>, AppError> {
    let detail = db::get_order_detail(&pool, &id).await?;
    Ok(Json(detail))
}

pub async fn create_order(
    State(pool): State<SqlitePool>,
    AuthUser { id, role, .. }: AuthUser,
    Json(req): Json<CreateOrderRequest>,
) -> Result<Json<crate::models::AnnualFeeOrder>, AppError> {
    require_role(&AuthUser { id: id.clone(), username: String::new(), role: role.clone() }, &["registrar", "supervisor"])?;
    let order = db::create_order(&pool, &id, req).await?;
    Ok(Json(order))
}

pub async fn signoff_order(
    State(pool): State<SqlitePool>,
    AuthUser { id, role, .. }: AuthUser,
    Path(order_id): Path<String>,
    Json(req): Json<SignoffRequest>,
) -> Result<Json<ActionSuccessResponse>, AppError> {
    require_role(&AuthUser { id: id.clone(), username: String::new(), role: role.clone() }, &["supervisor"])?;
    db::signoff_order(&pool, &order_id, &id, &req.opinion, req.audit_note.as_deref()).await?;
    Ok(Json(ActionSuccessResponse {
        ok: true,
        order_id: order_id.clone(),
        trace_id: None,
    }))
}

pub async fn return_order(
    State(pool): State<SqlitePool>,
    AuthUser { id, role, .. }: AuthUser,
    Path(order_id): Path<String>,
    Json(req): Json<CorrectionRequest>,
) -> Result<Json<ActionSuccessResponse>, AppError> {
    require_role(&AuthUser { id: id.clone(), username: String::new(), role: role.clone() }, &["supervisor"])?;
    let deadline = NaiveDate::parse_from_str(&req.correction_deadline, "%Y-%m-%d")
        .map_err(|_| AppError::BadRequest("截止日期格式错误，应为YYYY-MM-DD".to_string()))?;
    db::return_correction(&pool, &order_id, &id, &req.correction_reason, deadline, &req.opinion).await?;
    Ok(Json(ActionSuccessResponse {
        ok: true,
        order_id: order_id.clone(),
        trace_id: None,
    }))
}

pub async fn correct_order(
    State(pool): State<SqlitePool>,
    AuthUser { id, role, .. }: AuthUser,
    Path(order_id): Path<String>,
    Json(req): Json<SubmitCorrectionRequest>,
) -> Result<Json<ActionSuccessResponse>, AppError> {
    require_role(&AuthUser { id: id.clone(), username: String::new(), role: role.clone() }, &["registrar"])?;
    let pay_date = match req.pay_date {
        Some(d) => Some(
            NaiveDate::parse_from_str(&d, "%Y-%m-%d")
                .map_err(|_| AppError::BadRequest("缴费日期格式错误".to_string()))?,
        ),
        None => None,
    };
    db::submit_correction(
        &pool,
        &order_id,
        &req.correction_id,
        &id,
        &req.correction_content,
        req.voucher_no.as_deref(),
        pay_date,
        req.pay_amount,
    )
    .await?;
    Ok(Json(ActionSuccessResponse {
        ok: true,
        order_id: order_id.clone(),
        trace_id: None,
    }))
}

pub async fn review_order(
    State(pool): State<SqlitePool>,
    AuthUser { id, role, .. }: AuthUser,
    Path(order_id): Path<String>,
    Json(req): Json<ReviewRequest>,
) -> Result<Json<ActionSuccessResponse>, AppError> {
    require_role(&AuthUser { id: id.clone(), username: String::new(), role: role.clone() }, &["reviewer"])?;
    db::review_order(&pool, &order_id, &id, &req.review_opinion, &req.review_result).await?;
    Ok(Json(ActionSuccessResponse {
        ok: true,
        order_id: order_id.clone(),
        trace_id: None,
    }))
}

pub async fn batch_import(
    State(pool): State<SqlitePool>,
    AuthUser { id, role, .. }: AuthUser,
    Json(req): Json<BatchImportRequest>,
) -> Result<Json<BatchImportResponse>, AppError> {
    require_role(&AuthUser { id: id.clone(), username: String::new(), role: role.clone() }, &["registrar", "supervisor"])?;
    let results = db::batch_import(&pool, &id, req).await?;
    Ok(Json(results))
}

pub async fn get_summary(
    State(pool): State<SqlitePool>,
    AuthUser { .. }: AuthUser,
) -> Result<Json<SideSummaryFlat>, AppError> {
    let summary = db::get_side_summary(&pool).await?;
    Ok(Json(summary))
}

pub async fn get_order_traces(
    State(pool): State<SqlitePool>,
    AuthUser { .. }: AuthUser,
    Path(id): Path<String>,
) -> Result<Json<Vec<crate::models::ProcessingTrace>>, AppError> {
    let traces = db::get_order_traces(&pool, &id).await?;
    Ok(Json(traces))
}

pub async fn get_order_failures(
    State(pool): State<SqlitePool>,
    AuthUser { .. }: AuthUser,
    Path(id): Path<String>,
) -> Result<Json<Vec<crate::models::FailureRecord>>, AppError> {
    let failures = db::get_failure_records(&pool, &id).await?;
    Ok(Json(failures))
}

pub async fn get_batch_items(
    State(pool): State<SqlitePool>,
    AuthUser { .. }: AuthUser,
    Path(batch_id): Path<String>,
) -> Result<Json<BatchItemsResponse>, AppError> {
    let _ = db::get_batch(&pool, &batch_id)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("批次 {} 不存在", batch_id)))?;
    let items = db::get_batch_items(&pool, &batch_id).await?;
    let batch = db::get_batch(&pool, &batch_id).await?.unwrap();
    Ok(Json(BatchItemsResponse { batch, items }))
}

#[derive(Debug, Serialize)]
pub struct BatchItemsResponse {
    pub batch: crate::models::ImportBatch,
    pub items: Vec<crate::models::ImportBatchItem>,
}

#[allow(dead_code)]
fn _unused_params(_: Extension<HashMap<String, String>>) {}
