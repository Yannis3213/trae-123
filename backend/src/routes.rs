use axum::{
    Json, Router,
    routing::{get, post, put},
    extract::{Path, Query, State},
};
use sqlx::SqlitePool;

use crate::error::AppResult;
use crate::middleware::{AppState, AuthUser};
use crate::db::{
    LoginRequest, LoginResponse, UserDto,
    TherapyServiceOrder, TherapyServiceOrderItem, TherapyServiceOrderDetail,
    CreateOrderRequest, UpdateOrderRequest, ProcessOrderRequest,
    ImportBatch, ImportRecord, ImportResult,
    StatisticsResponse, PageQuery, PageResult, Notification, ConsultationRecord,
};
use crate::services::{UserService, OrderService, ImportService, NotificationService};

pub fn create_router(state: AppState) -> Router {
    Router::new()
        .route("/auth/login", post(login))
        .route("/auth/me", get(get_current_user))
        .route("/orders", get(list_orders))
        .route("/orders", post(create_order))
        .route("/orders/:id", get(get_order_detail))
        .route("/orders/:id", put(update_order))
        .route("/orders/:id/process", post(process_order))
        .route("/import", post(import_orders))
        .route("/import/batches", get(list_batches))
        .route("/import/records/:batch_id", get(get_batch_records))
        .route("/import/retry/:record_id", post(retry_import))
        .route("/notifications", get(list_notifications))
        .route("/notifications/:id/read", put(mark_notification_read))
        .route("/notifications/read-all", put(mark_all_read))
        .route("/notifications/unread-count", get(unread_count))
        .route("/statistics", get(get_statistics))
        .with_state(state)
}

async fn login(
    State(pool): State<SqlitePool>,
    Json(req): Json<LoginRequest>,
) -> AppResult<LoginResponse> {
    UserService::login(&pool, req).await
}

async fn get_current_user(
    State(pool): State<SqlitePool>,
    auth: AuthUser,
) -> AppResult<UserDto> {
    let user = UserService::get_user_by_id(&pool, &auth.user_id).await?;
    Ok(UserDto::from(user).into())
}

async fn list_orders(
    State(pool): State<SqlitePool>,
    auth: AuthUser,
    Query(query): Query<PageQuery>,
) -> AppResult<PageResult<TherapyServiceOrderItem>> {
    OrderService::list_orders(&pool, query, &auth.role, &auth.user_id).await
}

async fn get_order_detail(
    State(pool): State<SqlitePool>,
    auth: AuthUser,
    Path(id): Path<String>,
) -> AppResult<TherapyServiceOrderDetail> {
    OrderService::get_order_detail(&pool, &id, &auth.role).await
}

async fn create_order(
    State(pool): State<SqlitePool>,
    auth: AuthUser,
    Json(req): Json<CreateOrderRequest>,
) -> AppResult<TherapyServiceOrder> {
    let user = UserService::get_user_by_id(&pool, &auth.user_id).await?;
    OrderService::create_order(&pool, req, &auth.user_id, &user.real_name, &auth.role).await
}

async fn update_order(
    State(pool): State<SqlitePool>,
    auth: AuthUser,
    Path(id): Path<String>,
    Json(req): Json<UpdateOrderRequest>,
) -> AppResult<TherapyServiceOrder> {
    let user = UserService::get_user_by_id(&pool, &auth.user_id).await?;
    OrderService::update_order(&pool, &id, req, &auth.user_id, &user.real_name, &auth.role).await
}

async fn process_order(
    State(pool): State<SqlitePool>,
    auth: AuthUser,
    Path(id): Path<String>,
    Json(req): Json<ProcessOrderRequest>,
) -> AppResult<TherapyServiceOrder> {
    let user = UserService::get_user_by_id(&pool, &auth.user_id).await?;
    OrderService::process_order(&pool, &id, req, &auth.user_id, &user.real_name, &auth.role).await
}

async fn import_orders(
    State(pool): State<SqlitePool>,
    auth: AuthUser,
    Json(records): Json<Vec<CreateOrderRequest>>,
) -> AppResult<ImportResult> {
    let user = UserService::get_user_by_id(&pool, &auth.user_id).await?;
    ImportService::import_orders(&pool, records, &auth.user_id, &user.real_name, &auth.role).await
}

async fn list_batches(
    State(pool): State<SqlitePool>,
    auth: AuthUser,
    Query(query): Query<PageQuery>,
) -> AppResult<PageResult<ImportBatch>> {
    let page = query.page.unwrap_or(1);
    let page_size = query.page_size.unwrap_or(20);
    ImportService::list_batches(&pool, page, page_size).await
}

async fn get_batch_records(
    State(pool): State<SqlitePool>,
    auth: AuthUser,
    Path(batch_id): Path<String>,
) -> AppResult<Vec<ImportRecord>> {
    ImportService::get_batch_records(&pool, &batch_id).await
}

async fn retry_import(
    State(pool): State<SqlitePool>,
    auth: AuthUser,
    Path(record_id): Path<String>,
    Json(body): Json<serde_json::Value>,
) -> AppResult<ImportRecord> {
    let user = UserService::get_user_by_id(&pool, &auth.user_id).await?;
    let overwrite = body.get("overwrite").and_then(|v| v.as_bool()).unwrap_or(false);
    ImportService::retry_import(&pool, &record_id, &auth.user_id, &user.real_name, &auth.role, overwrite).await
}

async fn list_notifications(
    State(pool): State<SqlitePool>,
    auth: AuthUser,
    Query(query): Query<PageQuery>,
) -> AppResult<Vec<Notification>> {
    let only_unread = query.status.as_deref() == Some("unread");
    NotificationService::list_notifications(&pool, &auth.user_id, Some(only_unread)).await
}

async fn mark_notification_read(
    State(pool): State<SqlitePool>,
    auth: AuthUser,
    Path(id): Path<String>,
) -> AppResult<()> {
    NotificationService::mark_read(&pool, &auth.user_id, &id).await
}

async fn mark_all_read(
    State(pool): State<SqlitePool>,
    auth: AuthUser,
) -> AppResult<()> {
    NotificationService::mark_all_read(&pool, &auth.user_id).await
}

async fn unread_count(
    State(pool): State<SqlitePool>,
    auth: AuthUser,
) -> AppResult<std::collections::HashMap<String, i64>> {
    NotificationService::unread_count(&pool, &auth.user_id).await
}

async fn get_statistics(
    State(pool): State<SqlitePool>,
    auth: AuthUser,
) -> AppResult<StatisticsResponse> {
    OrderService::get_statistics(&pool, &auth.role, &auth.user_id).await
}
