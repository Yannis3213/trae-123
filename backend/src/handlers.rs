use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use serde_json::json;
use std::sync::Arc;
use tokio::sync::Mutex;
use uuid::Uuid;

use crate::db::Database;
use crate::models::*;

pub type AppState = Arc<Mutex<Database>>;

pub async fn login(
    State(state): State<AppState>,
    Json(req): Json<LoginRequest>,
) -> impl IntoResponse {
    let db = state.lock().await;
    match db.verify_password(&req.username, &req.password) {
        Ok(Some(user)) => {
            let token = format!("token-{}", user.id);
            Json(json!({
                "code": 0,
                "message": "success",
                "data": LoginResponse { user, token }
            })).into_response()
        }
        _ => {
            (StatusCode::UNAUTHORIZED, Json(json!({
                "code": 401,
                "message": "用户名或密码错误"
            }))).into_response()
        }
    }
}

pub async fn list_orders(
    State(state): State<AppState>,
    Query(query): Query<OrderListQuery>,
) -> impl IntoResponse {
    let db = state.lock().await;
    match db.list_orders(&query) {
        Ok(orders) => {
            let total = db.count_orders(&query).unwrap_or(0);
            Json(json!({
                "code": 0,
                "message": "success",
                "data": {
                    "list": orders,
                    "total": total,
                    "page": query.page.unwrap_or(1),
                    "page_size": query.page_size.unwrap_or(20)
                }
            })).into_response()
        }
        Err(e) => {
            (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({
                "code": 500,
                "message": e.to_string()
            }))).into_response()
        }
    }
}

pub async fn get_order_detail(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> impl IntoResponse {
    let db = state.lock().await;
    let uuid = match Uuid::parse_str(&id) {
        Ok(u) => u,
        Err(_) => {
            return (StatusCode::BAD_REQUEST, Json(json!({
                "code": 400,
                "message": "无效的订单ID"
            }))).into_response();
        }
    };
    match db.get_order(&uuid) {
        Ok(Some(order)) => {
            let attachments = db.list_attachments(&uuid).unwrap_or_default();
            let audit_logs = db.list_audit_logs(&uuid).unwrap_or_default();
            Json(json!({
                "code": 0,
                "message": "success",
                "data": {
                    "order": order,
                    "attachments": attachments,
                    "audit_logs": audit_logs
                }
            })).into_response()
        }
        Ok(None) => {
            (StatusCode::NOT_FOUND, Json(json!({
                "code": 404,
                "message": "订单不存在"
            }))).into_response()
        }
        Err(e) => {
            (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({
                "code": 500,
                "message": e.to_string()
            }))).into_response()
        }
    }
}

pub async fn update_order_status(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(req): Json<StatusUpdateRequest>,
) -> impl IntoResponse {
    let db = state.lock().await;
    let uuid = match Uuid::parse_str(&id) {
        Ok(u) => u,
        Err(_) => {
            return (StatusCode::BAD_REQUEST, Json(json!({
                "code": 400,
                "message": "无效的订单ID"
            }))).into_response();
        }
    };

    let new_status = match OrderStatus::from_str(&req.new_status) {
        Some(s) => s,
        None => {
            return (StatusCode::BAD_REQUEST, Json(json!({
                "code": 400,
                "message": "无效的状态值"
            }))).into_response();
        }
    };

    let operator = User {
        id: Uuid::new_v4(),
        username: "current_user".to_string(),
        role: UserRole::StationManager,
        display_name: "当前用户".to_string(),
    };

    match db.update_order_status(
        &uuid,
        &new_status,
        req.remark.as_deref(),
        req.reject_reason.as_deref(),
        req.result.as_deref(),
        &operator,
    ) {
        Ok(_) => {
            Json(json!({
                "code": 0,
                "message": "状态更新成功"
            })).into_response()
        }
        Err(e) => {
            (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({
                "code": 500,
                "message": e.to_string()
            }))).into_response()
        }
    }
}

#[derive(serde::Deserialize)]
pub struct BatchUpdateRequest {
    pub order_ids: Vec<String>,
    pub new_status: String,
    pub remark: Option<String>,
}

pub async fn batch_update_status(
    State(state): State<AppState>,
    Json(req): Json<BatchUpdateRequest>,
) -> impl IntoResponse {
    let db = state.lock().await;

    let new_status = match OrderStatus::from_str(&req.new_status) {
        Some(s) => s,
        None => {
            return (StatusCode::BAD_REQUEST, Json(json!({
                "code": 400,
                "message": "无效的状态值"
            }))).into_response();
        }
    };

    let uuids: Vec<Uuid> = req.order_ids.iter()
        .filter_map(|id| Uuid::parse_str(id).ok())
        .collect();

    let operator = User {
        id: Uuid::new_v4(),
        username: "current_user".to_string(),
        role: UserRole::StationManager,
        display_name: "当前用户".to_string(),
    };

    match db.batch_update_status(&uuids, &new_status, req.remark.as_deref(), &operator) {
        Ok(result) => {
            Json(json!({
                "code": 0,
                "message": "批量操作完成",
                "data": result
            })).into_response()
        }
        Err(e) => {
            (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({
                "code": 500,
                "message": e.to_string()
            }))).into_response()
        }
    }
}

pub async fn list_audit_logs(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> impl IntoResponse {
    let db = state.lock().await;
    let uuid = match Uuid::parse_str(&id) {
        Ok(u) => u,
        Err(_) => {
            return (StatusCode::BAD_REQUEST, Json(json!({
                "code": 400,
                "message": "无效的订单ID"
            }))).into_response();
        }
    };
    match db.list_audit_logs(&uuid) {
        Ok(logs) => {
            Json(json!({
                "code": 0,
                "message": "success",
                "data": logs
            })).into_response()
        }
        Err(e) => {
            (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({
                "code": 500,
                "message": e.to_string()
            }))).into_response()
        }
    }
}

pub async fn list_attachments(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> impl IntoResponse {
    let db = state.lock().await;
    let uuid = match Uuid::parse_str(&id) {
        Ok(u) => u,
        Err(_) => {
            return (StatusCode::BAD_REQUEST, Json(json!({
                "code": 400,
                "message": "无效的订单ID"
            }))).into_response();
        }
    };
    match db.list_attachments(&uuid) {
        Ok(attachments) => {
            Json(json!({
                "code": 0,
                "message": "success",
                "data": attachments
            })).into_response()
        }
        Err(e) => {
            (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({
                "code": 500,
                "message": e.to_string()
            }))).into_response()
        }
    }
}

pub async fn get_statistics(
    State(state): State<AppState>,
) -> impl IntoResponse {
    let db = state.lock().await;

    let pending = db.count_orders(&OrderListQuery {
        status: Some("pending_verification".to_string()),
        service_type: None,
        priority: None,
        keyword: None,
        page: None,
        page_size: None,
    }).unwrap_or(0);

    let failed = db.count_orders(&OrderListQuery {
        status: Some("verification_failed".to_string()),
        service_type: None,
        priority: None,
        keyword: None,
        page: None,
        page_size: None,
    }).unwrap_or(0);

    let completed = db.count_orders(&OrderListQuery {
        status: Some("verification_completed".to_string()),
        service_type: None,
        priority: None,
        keyword: None,
        page: None,
        page_size: None,
    }).unwrap_or(0);

    let total = pending + failed + completed;

    Json(json!({
        "code": 0,
        "message": "success",
        "data": {
            "total": total,
            "pending": pending,
            "failed": failed,
            "completed": completed
        }
    })).into_response()
}

pub async fn get_users(
    State(state): State<AppState>,
) -> impl IntoResponse {
    let db = state.lock().await;

    let users = vec![
        "check_in_agent",
        "baggage_supervisor",
        "station_manager",
    ];

    let mut result = Vec::new();
    for username in users {
        if let Ok(Some(user)) = db.get_user_by_username(username) {
            result.push(user);
        }
    }

    Json(json!({
        "code": 0,
        "message": "success",
        "data": result
    })).into_response()
}

#[derive(serde::Deserialize)]
pub struct SimulateUserRequest {
    pub username: String,
}

pub async fn simulate_user(
    State(state): State<AppState>,
    Json(req): Json<SimulateUserRequest>,
) -> impl IntoResponse {
    let db = state.lock().await;
    match db.get_user_by_username(&req.username) {
        Ok(Some(user)) => {
            let token = format!("token-{}", user.id);
            Json(json!({
                "code": 0,
                "message": "success",
                "data": LoginResponse { user, token }
            })).into_response()
        }
        _ => {
            (StatusCode::NOT_FOUND, Json(json!({
                "code": 404,
                "message": "用户不存在"
            }))).into_response()
        }
    }
}
