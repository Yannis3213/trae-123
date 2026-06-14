use crate::auth::{authenticate_user, validate_token, Claims};
use crate::db::DbPool;
use crate::error::AppError;
use crate::models::*;
use crate::services;
use poem::http::{HeaderMap, StatusCode};
use poem::web::{Data, Json, Path, Query};
use poem::{handler, EndpointExt, IntoResponse, Response, Route};
use serde::Deserialize;
use std::sync::Arc;

#[derive(Debug, Deserialize)]
pub struct ListTasksQuery {
    pub status: Option<String>,
    pub overdue_type: Option<String>,
    pub room_number: Option<String>,
    pub page: Option<i64>,
    pub page_size: Option<i64>,
}

fn json_ok<T: serde::Serialize>(data: T) -> Response {
    let body = serde_json::json!({
        "code": 0,
        "data": data
    });
    Json(body).with_status(StatusCode::OK).into_response()
}

fn json_err(err: AppError) -> Response {
    let status = StatusCode::from_u16(err.status()).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
    let body = serde_json::json!({
        "code": err.status(),
        "message": err.message()
    });
    Json(body).with_status(status).into_response()
}

fn get_claims_from_headers(headers: &HeaderMap) -> Result<Claims, AppError> {
    let auth_header = headers
        .get("Authorization")
        .and_then(|h| h.to_str().ok())
        .ok_or_else(|| AppError::Auth("缺少Authorization头".to_string()))?;

    let token = auth_header.strip_prefix("Bearer ").unwrap_or(auth_header);
    validate_token(token)
}

#[handler]
async fn login(Data(pool): Data<&Arc<DbPool>>, Json(body): Json<LoginRequest>) -> Response {
    match authenticate_user(pool.as_ref(), &body.username, &body.password).await {
        Ok((token, user)) => json_ok(LoginResponse { token, user }),
        Err(e) => json_err(e),
    }
}

#[handler]
async fn get_me(headers: &HeaderMap) -> Response {
    match get_claims_from_headers(headers) {
        Ok(claims) => {
            let user = UserInfo {
                id: claims.sub,
                username: claims.username,
                name: claims.name,
                role: claims.role,
            };
            json_ok(LoginResponse {
                token: String::new(),
                user,
            })
        }
        Err(e) => json_err(e),
    }
}

#[handler]
async fn list_users(Data(pool): Data<&Arc<DbPool>>, headers: &HeaderMap) -> Response {
    if let Err(e) = get_claims_from_headers(headers) {
        return json_err(e);
    }

    match services::list_users(pool.as_ref()).await {
        Ok(users) => json_ok(users),
        Err(e) => json_err(e),
    }
}

#[handler]
async fn list_tasks(
    Data(pool): Data<&Arc<DbPool>>,
    headers: &HeaderMap,
    Query(query): Query<ListTasksQuery>,
) -> Response {
    let claims = match get_claims_from_headers(headers) {
        Ok(c) => c,
        Err(e) => return json_err(e),
    };

    let page = query.page.unwrap_or(1);
    let page_size = query.page_size.unwrap_or(20);

    if let Err(e) = services::update_overdue_status(pool.as_ref()).await {
        return json_err(e);
    }

    match services::list_tasks(
        pool.as_ref(),
        &claims,
        query.status.as_deref(),
        query.overdue_type.as_deref(),
        query.room_number.as_deref(),
        page,
        page_size,
    )
    .await
    {
        Ok(result) => json_ok(result),
        Err(e) => json_err(e),
    }
}

#[handler]
async fn get_task(
    Data(pool): Data<&Arc<DbPool>>,
    headers: &HeaderMap,
    Path(id): Path<String>,
) -> Response {
    let claims = match get_claims_from_headers(headers) {
        Ok(c) => c,
        Err(e) => return json_err(e),
    };

    match services::get_task_detail(pool.as_ref(), &claims, &id).await {
        Ok(detail) => json_ok(detail),
        Err(e) => json_err(e),
    }
}

#[handler]
async fn create_task(
    Data(pool): Data<&Arc<DbPool>>,
    headers: &HeaderMap,
    Json(body): Json<CreateTaskRequest>,
) -> Response {
    let claims = match get_claims_from_headers(headers) {
        Ok(c) => c,
        Err(e) => return json_err(e),
    };

    if claims.role != "clerk" {
        return json_err(AppError::Forbidden("只有登记员可以创建任务".to_string()));
    }

    match services::create_task(pool.as_ref(), &claims, body).await {
        Ok(task) => json_ok(task),
        Err(e) => json_err(e),
    }
}

#[handler]
async fn add_evidence(
    Data(pool): Data<&Arc<DbPool>>,
    headers: &HeaderMap,
    Json(body): Json<AddEvidenceRequest>,
) -> Response {
    let claims = match get_claims_from_headers(headers) {
        Ok(c) => c,
        Err(e) => return json_err(e),
    };

    match services::add_evidence(pool.as_ref(), &claims, body).await {
        Ok(task) => json_ok(task),
        Err(e) => json_err(e),
    }
}

#[handler]
async fn audit_task(
    Data(pool): Data<&Arc<DbPool>>,
    headers: &HeaderMap,
    Json(body): Json<AuditRequest>,
) -> Response {
    let claims = match get_claims_from_headers(headers) {
        Ok(c) => c,
        Err(e) => return json_err(e),
    };

    match services::audit_task(pool.as_ref(), &claims, body).await {
        Ok(task) => json_ok(task),
        Err(e) => json_err(e),
    }
}

#[handler]
async fn review_task(
    Data(pool): Data<&Arc<DbPool>>,
    headers: &HeaderMap,
    Json(body): Json<ReviewRequest>,
) -> Response {
    let claims = match get_claims_from_headers(headers) {
        Ok(c) => c,
        Err(e) => return json_err(e),
    };

    match services::review_task(pool.as_ref(), &claims, body).await {
        Ok(task) => json_ok(task),
        Err(e) => json_err(e),
    }
}

#[handler]
async fn resubmit_task(
    Data(pool): Data<&Arc<DbPool>>,
    headers: &HeaderMap,
    Path(id): Path<String>,
    Json(body): Json<serde_json::Value>,
) -> Response {
    let claims = match get_claims_from_headers(headers) {
        Ok(c) => c,
        Err(e) => return json_err(e),
    };

    let version = body.get("version").and_then(|v| v.as_i64()).unwrap_or(0);

    match services::resubmit_task(pool.as_ref(), &claims, &id, version).await {
        Ok(task) => json_ok(task),
        Err(e) => json_err(e),
    }
}

#[handler]
async fn batch_audit(
    Data(pool): Data<&Arc<DbPool>>,
    headers: &HeaderMap,
    Json(body): Json<BatchAuditRequest>,
) -> Response {
    let claims = match get_claims_from_headers(headers) {
        Ok(c) => c,
        Err(e) => return json_err(e),
    };

    match services::batch_audit(pool.as_ref(), &claims, body).await {
        Ok(result) => json_ok(result),
        Err(e) => json_err(e),
    }
}

#[handler]
async fn add_audit_note(
    Data(pool): Data<&Arc<DbPool>>,
    headers: &HeaderMap,
    Json(body): Json<AddAuditNoteRequest>,
) -> Response {
    let claims = match get_claims_from_headers(headers) {
        Ok(c) => c,
        Err(e) => return json_err(e),
    };

    match services::add_audit_note(pool.as_ref(), &claims, body).await {
        Ok(note) => json_ok(note),
        Err(e) => json_err(e),
    }
}

#[handler]
async fn get_stats(Data(pool): Data<&Arc<DbPool>>, headers: &HeaderMap) -> Response {
    if let Err(e) = get_claims_from_headers(headers) {
        return json_err(e);
    }

    if let Err(e) = services::update_overdue_status(pool.as_ref()).await {
        return json_err(e);
    }

    match services::get_stats(pool.as_ref()).await {
        Ok(stats) => json_ok(stats),
        Err(e) => json_err(e),
    }
}

pub fn api_routes() -> Route {
    Route::new()
        .at("/auth/login", poem::post(login))
        .at("/auth/me", poem::get(get_me))
        .at("/users", poem::get(list_users))
        .at("/tasks", poem::get(list_tasks).post(create_task))
        .at("/tasks/:id", poem::get(get_task))
        .at("/tasks/:id/resubmit", poem::post(resubmit_task))
        .at("/tasks/evidence", poem::post(add_evidence))
        .at("/tasks/audit", poem::post(audit_task))
        .at("/tasks/review", poem::post(review_task))
        .at("/tasks/batch-audit", poem::post(batch_audit))
        .at("/tasks/audit-notes", poem::post(add_audit_note))
        .at("/stats", poem::get(get_stats))
}
