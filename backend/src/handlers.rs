use axum::{
    extract::{State, Path, Query},
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use axum::http::HeaderMap;
use std::sync::Arc;
use tokio::sync::Mutex;

use crate::db::{self, AppState};
use crate::models::*;
use crate::auth;

type AppStateType = Arc<Mutex<AppState>>;

fn get_bearer_token(headers: &HeaderMap) -> Option<&str> {
    headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| {
            if v.starts_with("Bearer ") {
                Some(&v[7..])
            } else {
                None
            }
        })
}

pub async fn login(
    State(state): State<AppStateType>,
    Json(req): Json<LoginRequest>,
) -> Response {
    let state = state.lock().await;
    let user = match db::get_user_by_username(&state.conn, &req.username) {
        Some(u) => u,
        None => {
            return (
                StatusCode::UNAUTHORIZED,
                Json(ApiResponse::<()>::error("用户名或密码错误")),
            ).into_response();
        }
    };

    let valid = bcrypt::verify(&req.password, &user.password_hash).unwrap_or(false);
    if !valid {
        return (
            StatusCode::UNAUTHORIZED,
            Json(ApiResponse::<()>::error("用户名或密码错误")),
        ).into_response();
    }

    let token = match auth::create_token(user.id, &user.username, &user.role, &user.name) {
        Ok(t) => t,
        Err(_) => {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(ApiResponse::<()>::error("生成token失败")),
            ).into_response();
        }
    };

    let resp = LoginResponse {
        token,
        user: user.clone(),
    };

    (StatusCode::OK, Json(ApiResponse::success(resp))).into_response()
}

pub async fn get_current_user(
    State(state): State<AppStateType>,
    headers: HeaderMap,
) -> Response {
    let token = match get_bearer_token(&headers) {
        Some(t) => t,
        None => {
            return (
                StatusCode::UNAUTHORIZED,
                Json(ApiResponse::<()>::error("无效的token")),
            ).into_response();
        }
    };

    let claims = match auth::verify_token(token) {
        Ok(c) => c,
        Err(_) => {
            return (
                StatusCode::UNAUTHORIZED,
                Json(ApiResponse::<()>::error("无效的token")),
            ).into_response();
        }
    };

    let state = state.lock().await;
    let user = match db::get_user_by_id(&state.conn, claims.user_id) {
        Some(u) => u,
        None => {
            return (
                StatusCode::UNAUTHORIZED,
                Json(ApiResponse::<()>::error("用户不存在")),
            ).into_response();
        }
    };

    (StatusCode::OK, Json(ApiResponse::success(user))).into_response()
}

fn get_user_from_headers(headers: &HeaderMap) -> Option<auth::Claims> {
    let token = get_bearer_token(headers)?;
    auth::verify_token(token).ok()
}

pub async fn list_inquiry_orders(
    State(state): State<AppStateType>,
    headers: HeaderMap,
    Query(query): Query<ListQuery>,
) -> Response {
    let claims = match get_user_from_headers(&headers) {
        Some(c) => c,
        None => {
            return (
                StatusCode::UNAUTHORIZED,
                Json(ApiResponse::<()>::error("无效的token")),
            ).into_response();
        }
    };

    let state = state.lock().await;
    let role = claims.role.as_str();

    match db::list_inquiry_orders(&state.conn, &query, role) {
        Ok((items, total)) => {
            let page = query.page.unwrap_or(1);
            let page_size = query.page_size.unwrap_or(20);
            let resp = PaginatedResponse {
                items,
                total,
                page,
                page_size,
            };
            (StatusCode::OK, Json(ApiResponse::success(resp))).into_response()
        }
        Err(e) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(ApiResponse::<()>::error(&e)),
        ).into_response(),
    }
}

pub async fn get_inquiry_order(
    State(state): State<AppStateType>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> Response {
    let claims = match get_user_from_headers(&headers) {
        Some(c) => c,
        None => {
            return (
                StatusCode::UNAUTHORIZED,
                Json(ApiResponse::<()>::error("无效的token")),
            ).into_response();
        }
    };

    let state = state.lock().await;

    if !db::can_view_order(&state.conn, id, claims.user_id, &claims.role) {
        return (
            StatusCode::FORBIDDEN,
            Json(ApiResponse::<()>::error("无权限查看此询价单")),
        ).into_response();
    }

    match db::get_inquiry_order(&state.conn, id, Some(&claims.role)) {
        Some(order) => (StatusCode::OK, Json(ApiResponse::success(order))).into_response(),
        None => (
            StatusCode::NOT_FOUND,
            Json(ApiResponse::<()>::error("询价单不存在")),
        ).into_response(),
    }
}

pub async fn create_inquiry_order(
    State(state): State<AppStateType>,
    headers: HeaderMap,
    Json(req): Json<CreateOrderRequest>,
) -> Response {
    let claims = match get_user_from_headers(&headers) {
        Some(c) => c,
        None => {
            return (
                StatusCode::UNAUTHORIZED,
                Json(ApiResponse::<()>::error("无效的token")),
            ).into_response();
        }
    };

    let state = state.lock().await;
    match db::create_inquiry_order(&state.conn, &req, claims.user_id) {
        Ok(order) => (StatusCode::CREATED, Json(ApiResponse::success(order))).into_response(),
        Err(e) => (
            StatusCode::BAD_REQUEST,
            Json(ApiResponse::<()>::error(&e)),
        ).into_response(),
    }
}

pub async fn correct_inquiry_order(
    State(state): State<AppStateType>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(req): Json<CorrectOrderRequest>,
) -> Response {
    let claims = match get_user_from_headers(&headers) {
        Some(c) => c,
        None => {
            return (
                StatusCode::UNAUTHORIZED,
                Json(ApiResponse::<()>::error("无效的token")),
            ).into_response();
        }
    };

    let state = state.lock().await;
    match db::correct_inquiry_order(&state.conn, id, &req, claims.user_id) {
        Ok(order) => (StatusCode::OK, Json(ApiResponse::success(order))).into_response(),
        Err(e) => {
            let status = if e.contains("并发冲突") {
                StatusCode::CONFLICT
            } else {
                StatusCode::BAD_REQUEST
            };
            (status, Json(ApiResponse::<()>::error(&e))).into_response()
        }
    }
}

pub async fn handle_inquiry_order(
    State(state): State<AppStateType>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(req): Json<HandleOrderRequest>,
) -> Response {
    let claims = match get_user_from_headers(&headers) {
        Some(c) => c,
        None => {
            return (
                StatusCode::UNAUTHORIZED,
                Json(ApiResponse::<()>::error("无效的token")),
            ).into_response();
        }
    };

    let state = state.lock().await;
    match db::handle_inquiry_order(&state.conn, id, &req, claims.user_id) {
        Ok(order) => (StatusCode::OK, Json(ApiResponse::success(order))).into_response(),
        Err(e) => {
            let status = if e.contains("并发冲突") {
                StatusCode::CONFLICT
            } else {
                StatusCode::BAD_REQUEST
            };
            (status, Json(ApiResponse::<()>::error(&e))).into_response()
        }
    }
}

pub async fn review_inquiry_order(
    State(state): State<AppStateType>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(req): Json<ReviewOrderRequest>,
) -> Response {
    let claims = match get_user_from_headers(&headers) {
        Some(c) => c,
        None => {
            return (
                StatusCode::UNAUTHORIZED,
                Json(ApiResponse::<()>::error("无效的token")),
            ).into_response();
        }
    };

    let state = state.lock().await;
    match db::review_inquiry_order(&state.conn, id, &req, claims.user_id) {
        Ok(order) => (StatusCode::OK, Json(ApiResponse::success(order))).into_response(),
        Err(e) => {
            let status = if e.contains("并发冲突") {
                StatusCode::CONFLICT
            } else {
                StatusCode::BAD_REQUEST
            };
            (status, Json(ApiResponse::<()>::error(&e))).into_response()
        }
    }
}

pub async fn return_inquiry_order(
    State(state): State<AppStateType>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(req): Json<ReturnOrderRequest>,
) -> Response {
    let claims = match get_user_from_headers(&headers) {
        Some(c) => c,
        None => {
            return (
                StatusCode::UNAUTHORIZED,
                Json(ApiResponse::<()>::error("无效的token")),
            ).into_response();
        }
    };

    let state = state.lock().await;
    match db::return_inquiry_order(&state.conn, id, &req, claims.user_id) {
        Ok(order) => (StatusCode::OK, Json(ApiResponse::success(order))).into_response(),
        Err(e) => (
            StatusCode::BAD_REQUEST,
            Json(ApiResponse::<()>::error(&e)),
        ).into_response(),
    }
}

pub async fn batch_handle(
    State(state): State<AppStateType>,
    headers: HeaderMap,
    Json(req): Json<BatchHandleRequest>,
) -> Response {
    let claims = match get_user_from_headers(&headers) {
        Some(c) => c,
        None => {
            return (
                StatusCode::UNAUTHORIZED,
                Json(ApiResponse::<()>::error("无效的token")),
            ).into_response();
        }
    };

    let state = state.lock().await;
    let result = db::batch_handle_orders(&state.conn, &req.ids, &req.action, req.remark.clone(), claims.user_id);

    let _ = db::add_batch_audit_trail(
        &state.conn,
        claims.user_id,
        &claims.role,
        &claims.name,
        &req.action,
        result.success_ids.len(),
        result.failed_ids.len(),
        req.remark.clone(),
    );

    (StatusCode::OK, Json(ApiResponse::success(result))).into_response()
}

pub async fn get_order_history(
    State(state): State<AppStateType>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> Response {
    let claims = match get_user_from_headers(&headers) {
        Some(c) => c,
        None => {
            return (
                StatusCode::UNAUTHORIZED,
                Json(ApiResponse::<()>::error("无效的token")),
            ).into_response();
        }
    };

    let state = state.lock().await;

    if !db::can_view_order(&state.conn, id, claims.user_id, &claims.role) {
        return (
            StatusCode::FORBIDDEN,
            Json(ApiResponse::<()>::error("无权限查看此询价单的状态历史")),
        ).into_response();
    }

    let history = db::get_status_history(&state.conn, id);
    (StatusCode::OK, Json(ApiResponse::success(history))).into_response()
}

pub async fn get_order_exceptions(
    State(state): State<AppStateType>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> Response {
    let claims = match get_user_from_headers(&headers) {
        Some(c) => c,
        None => {
            return (
                StatusCode::UNAUTHORIZED,
                Json(ApiResponse::<()>::error("无效的token")),
            ).into_response();
        }
    };

    let state = state.lock().await;

    if !db::can_view_order(&state.conn, id, claims.user_id, &claims.role) {
        return (
            StatusCode::FORBIDDEN,
            Json(ApiResponse::<()>::error("无权限查看此询价单的异常记录")),
        ).into_response();
    }

    let exceptions = db::get_exceptions(&state.conn, id);
    (StatusCode::OK, Json(ApiResponse::success(exceptions))).into_response()
}

pub async fn list_audit_trails(
    State(state): State<AppStateType>,
    headers: HeaderMap,
    Query(query): Query<ListQuery>,
) -> Response {
    let claims = match get_user_from_headers(&headers) {
        Some(c) => c,
        None => {
            return (
                StatusCode::UNAUTHORIZED,
                Json(ApiResponse::<()>::error("无效的token")),
            ).into_response();
        }
    };

    let state = state.lock().await;
    let page = query.page.unwrap_or(1);
    let page_size = query.page_size.unwrap_or(20);
    let filter_user_id = if claims.role == "b2b_reviewer" {
        None
    } else {
        Some(claims.user_id)
    };
    let (items, total) = db::list_audit_trails(&state.conn, page, page_size, filter_user_id);

    let resp = PaginatedResponse {
        items,
        total,
        page,
        page_size,
    };
    (StatusCode::OK, Json(ApiResponse::success(resp))).into_response()
}

pub async fn get_dashboard_stats(
    State(state): State<AppStateType>,
    headers: HeaderMap,
) -> Response {
    let claims = match get_user_from_headers(&headers) {
        Some(c) => c,
        None => {
            return (
                StatusCode::UNAUTHORIZED,
                Json(ApiResponse::<()>::error("无效的token")),
            ).into_response();
        }
    };

    let state = state.lock().await;
    let stats = db::get_dashboard_stats(&state.conn, &claims.role);
    (StatusCode::OK, Json(ApiResponse::success(stats))).into_response()
}
