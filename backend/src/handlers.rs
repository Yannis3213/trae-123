use axum::{
    extract::{Path, Query, State},
    Json,
    routing::{get, post},
    Router,
};
use serde_json::json;
use std::sync::Arc;
use uuid::Uuid;

use crate::auth::{AuthUser, encode_token};
use crate::db::Database;
use crate::errors::{AppError, AppResult};
use crate::models::*;
use crate::service::VisitService;

pub struct AppState {
    pub db: Arc<Database>,
    pub visit_service: VisitService,
}

pub fn create_router(state: Arc<AppState>) -> Router {
    Router::new()
        .route("/api/auth/login", post(login))
        .route("/api/auth/me", get(me))
        .route("/api/visit-records", get(list_visit_records).post(create_visit_record))
        .route("/api/visit-records/batch-import", post(batch_import))
        .route("/api/visit-records/batch-process", post(batch_process))
        .route("/api/visit-records/:id", get(get_visit_record_detail))
        .route("/api/visit-records/:id/status", post(update_status))
        .route("/api/visit-records/:id/attachments", post(create_attachment))
        .route("/api/visit-records/:id/audit-notes", post(create_audit_note))
        .route("/api/visit-records/:id/exceptions", post(create_exception))
        .route("/api/statistics", get(get_statistics))
        .with_state(state)
}

async fn login(
    State(state): State<Arc<AppState>>,
    Json(req): Json<LoginRequest>,
) -> AppResult<Json<LoginResponse>> {
    let user = state
        .db
        .get_user_by_username(&req.username)
        .await
        .map_err(|e| AppError::Internal(e.to_string()))?
        .ok_or(AppError::Unauthorized)?;

    if user.password_hash != req.password {
        return Err(AppError::Unauthorized);
    }

    let token = encode_token(&user)?;

    Ok(Json(LoginResponse { token, user }))
}

async fn me(user: AuthUser) -> AppResult<Json<serde_json::Value>> {
    Ok(Json(json!({
        "id": user.id,
        "username": user.username,
        "display_name": user.display_name,
        "role": user.role,
        "role_display": user.role.display_name(),
    })))
}

async fn list_visit_records(
    user: AuthUser,
    State(state): State<Arc<AppState>>,
    Query(query): Query<VisitRecordQuery>,
) -> AppResult<Json<PaginatedResponse<VisitRecord>>> {
    let result = state.visit_service.query_visit_records(&user, query).await?;
    Ok(Json(result))
}

async fn create_visit_record(
    user: AuthUser,
    State(state): State<Arc<AppState>>,
    Json(req): Json<CreateVisitRecordRequest>,
) -> AppResult<Json<VisitRecord>> {
    if user.role != Role::Dispatcher {
        return Err(AppError::Forbidden);
    }
    let record = state.visit_service.create_visit_record(&user, req).await?;
    Ok(Json(record))
}

async fn batch_import(
    user: AuthUser,
    State(state): State<Arc<AppState>>,
    Json(req): Json<BatchImportRequest>,
) -> AppResult<Json<BatchImportResult>> {
    if user.role != Role::Dispatcher {
        return Err(AppError::Forbidden);
    }
    let result = state.visit_service.batch_import(&user, req).await?;
    Ok(Json(result))
}

async fn get_visit_record_detail(
    user: AuthUser,
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
) -> AppResult<Json<VisitRecordDetail>> {
    let uuid = Uuid::parse_str(&id).map_err(|_| AppError::BadRequest("无效的记录ID".to_string()))?;
    let detail = state.visit_service.get_visit_record_detail(&user, uuid).await?;
    Ok(Json(detail))
}

async fn update_status(
    user: AuthUser,
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
    Json(req): Json<UpdateStatusRequest>,
) -> AppResult<Json<VisitRecord>> {
    let uuid = Uuid::parse_str(&id).map_err(|_| AppError::BadRequest("无效的记录ID".to_string()))?;
    let record = state.visit_service.update_status(&user, uuid, req).await?;
    Ok(Json(record))
}

async fn batch_process(
    user: AuthUser,
    State(state): State<Arc<AppState>>,
    Json(req): Json<BatchProcessRequest>,
) -> AppResult<Json<BatchProcessResult>> {
    let result = state.visit_service.batch_process(&user, req).await?;
    Ok(Json(result))
}

async fn create_attachment(
    user: AuthUser,
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
    Json(req): Json<CreateAttachmentRequest>,
) -> AppResult<Json<Attachment>> {
    let uuid = Uuid::parse_str(&id).map_err(|_| AppError::BadRequest("无效的记录ID".to_string()))?;
    let att = state.visit_service.create_attachment(&user, uuid, req).await?;
    Ok(Json(att))
}

async fn create_audit_note(
    user: AuthUser,
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
    Json(req): Json<CreateAuditNoteRequest>,
) -> AppResult<Json<AuditNote>> {
    let uuid = Uuid::parse_str(&id).map_err(|_| AppError::BadRequest("无效的记录ID".to_string()))?;
    let note = state.visit_service.create_audit_note(&user, uuid, req).await?;
    Ok(Json(note))
}

async fn create_exception(
    user: AuthUser,
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
    Json(req): Json<CreateExceptionRequest>,
) -> AppResult<Json<ExceptionReason>> {
    let uuid = Uuid::parse_str(&id).map_err(|_| AppError::BadRequest("无效的记录ID".to_string()))?;
    let exc = state.visit_service.create_exception(&user, uuid, req).await?;
    Ok(Json(exc))
}

async fn get_statistics(
    user: AuthUser,
    State(state): State<Arc<AppState>>,
) -> AppResult<Json<StatisticsResponse>> {
    let stats = state.visit_service.get_statistics(&user).await?;
    Ok(Json(stats))
}
