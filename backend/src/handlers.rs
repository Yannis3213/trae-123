use axum::{
    body::Body,
    extract::{Path, Query, State},
    http::{HeaderMap, Request, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::Mutex;
use uuid::Uuid;

use crate::db::Database;
use crate::models::*;

pub type AppState = Arc<Mutex<Database>>;

fn extract_bearer_token(headers: &HeaderMap) -> Option<&str> {
    let auth_header = headers.get("Authorization")?.to_str().ok()?;
    let stripped = auth_header.strip_prefix("Bearer ")?;
    Some(stripped)
}

fn get_current_user(db: &Database, headers: &HeaderMap) -> Option<User> {
    let token = extract_bearer_token(headers)?;
    match db.validate_token(token) {
        Ok(Some(user)) => Some(user),
        _ => None,
    }
}

fn json_response<T: serde::Serialize>(status: StatusCode, data: T) -> Response<Body> {
    (status, Json(data)).into_response()
}

fn unauthorized_response() -> Response<Body> {
    json_response(StatusCode::UNAUTHORIZED, json!({
        "code": 401,
        "message": "未登录或登录已过期"
    }))
}

pub async fn login(
    State(state): State<AppState>,
    Json(req): Json<LoginRequest>,
) -> Response<Body> {
    let db = state.lock().await;
    match db.verify_password(&req.username, &req.password) {
        Ok(Some(user)) => {
            match db.create_token(&user) {
                Ok(auth_token) => {
                    json_response(StatusCode::OK, json!({
                        "code": 0,
                        "message": "success",
                        "data": LoginResponse { user, token: auth_token.token }
                    }))
                }
                Err(e) => {
                    json_response(StatusCode::INTERNAL_SERVER_ERROR, json!({
                        "code": 500,
                        "message": e.to_string()
                    }))
                }
            }
        }
        _ => {
            json_response(StatusCode::UNAUTHORIZED, json!({
                "code": 401,
                "message": "用户名或密码错误"
            }))
        }
    }
}

pub async fn simulate_user(
    State(state): State<AppState>,
    Json(req): Json<serde_json::Value>,
) -> Response<Body> {
    let db = state.lock().await;
    let username = req.get("username").and_then(|v| v.as_str()).unwrap_or("");
    match db.get_user_by_username(username) {
        Ok(Some(user)) => {
            match db.create_token(&user) {
                Ok(auth_token) => {
                    json_response(StatusCode::OK, json!({
                        "code": 0,
                        "message": "success",
                        "data": LoginResponse { user, token: auth_token.token }
                    }))
                }
                Err(e) => {
                    json_response(StatusCode::INTERNAL_SERVER_ERROR, json!({
                        "code": 500,
                        "message": e.to_string()
                    }))
                }
            }
        }
        _ => {
            json_response(StatusCode::NOT_FOUND, json!({
                "code": 404,
                "message": "用户不存在"
            }))
        }
    }
}

pub async fn get_users(
    State(state): State<AppState>,
) -> Response<Body> {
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
    json_response(StatusCode::OK, json!({
        "code": 0,
        "message": "success",
        "data": result
    }))
}

pub async fn list_orders(
    State(state): State<AppState>,
    Query(query): Query<OrderListQuery>,
) -> Response<Body> {
    let db = state.lock().await;
    match db.list_orders(&query) {
        Ok(orders) => {
            let total = db.count_orders(&query).unwrap_or(0);
            json_response(StatusCode::OK, json!({
                "code": 0,
                "message": "success",
                "data": {
                    "list": orders,
                    "total": total,
                    "page": query.page.unwrap_or(1),
                    "page_size": query.page_size.unwrap_or(20)
                }
            }))
        }
        Err(e) => {
            json_response(StatusCode::INTERNAL_SERVER_ERROR, json!({
                "code": 500,
                "message": e.to_string()
            }))
        }
    }
}

pub async fn get_order_detail(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Response<Body> {
    let db = state.lock().await;
    let uuid = match Uuid::parse_str(&id) {
        Ok(u) => u,
        Err(_) => {
            return json_response(StatusCode::BAD_REQUEST, json!({
                "code": 400,
                "message": "无效的订单ID"
            }));
        }
    };
    match db.get_order(&uuid) {
        Ok(Some(order)) => {
            let attachments = db.list_attachments(&uuid).unwrap_or_default();
            let audit_logs = db.list_audit_logs(&uuid).unwrap_or_default();
            json_response(StatusCode::OK, json!({
                "code": 0,
                "message": "success",
                "data": {
                    "order": order,
                    "attachments": attachments,
                    "audit_logs": audit_logs
                }
            }))
        }
        Ok(None) => {
            json_response(StatusCode::NOT_FOUND, json!({
                "code": 404,
                "message": "订单不存在"
            }))
        }
        Err(e) => {
            json_response(StatusCode::INTERNAL_SERVER_ERROR, json!({
                "code": 500,
                "message": e.to_string()
            }))
        }
    }
}

pub async fn execute_action(
    State(state): State<AppState>,
    Path(id): Path<String>,
    req: Request<Body>,
) -> Response<Body> {
    let (parts, body) = req.into_parts();
    let db = state.lock().await;

    let user = match get_current_user(&db, &parts.headers) {
        Some(u) => u,
        None => return unauthorized_response(),
    };

    let body_bytes = match axum::body::to_bytes(body, 1024 * 1024).await {
        Ok(b) => b,
        Err(e) => return json_response(StatusCode::BAD_REQUEST, json!({
            "code": 400,
            "message": format!("无法读取请求体: {}", e)
        })),
    };

    let req: StatusUpdateRequest = match serde_json::from_slice(&body_bytes) {
        Ok(r) => r,
        Err(e) => return json_response(StatusCode::BAD_REQUEST, json!({
            "code": 400,
            "message": format!("请求体格式错误: {}", e)
        })),
    };

    let uuid = match Uuid::parse_str(&id) {
        Ok(u) => u,
        Err(_) => {
            return json_response(StatusCode::BAD_REQUEST, json!({
                "code": 400,
                "message": "无效的订单ID"
            }));
        }
    };

    if ActionPhase::from_str(&req.action_type).is_none() {
        return json_response(StatusCode::BAD_REQUEST, json!({
            "code": 400,
            "message": format!("无效的动作类型: {}", req.action_type)
        }));
    }

    match db.execute_action(
        &uuid,
        &req.action_type,
        req.remark.as_deref(),
        req.reject_reason.as_deref(),
        req.result.as_deref(),
        &user,
    ) {
        Ok(updated_order) => {
            json_response(StatusCode::OK, json!({
                "code": 0,
                "message": format!("{}操作成功", ActionPhase::from_str(&req.action_type)
                    .map(|a| a.display_name().to_string())
                    .unwrap_or_default()),
                "data": {
                    "order": updated_order,
                    "operator": user.display_name,
                    "operator_role": user.role.as_str()
                }
            }))
        }
        Err(e) => {
            json_response(StatusCode::BAD_REQUEST, json!({
                "code": 400,
                "message": e.to_string()
            }))
        }
    }
}

#[derive(serde::Deserialize)]
pub struct BatchUpdateRequest {
    pub order_ids: Vec<String>,
    pub action_type: String,
    pub remark: Option<String>,
    pub reject_reason: Option<String>,
    pub result: Option<String>,
}

pub async fn batch_execute_action(
    State(state): State<AppState>,
    req: Request<Body>,
) -> Response<Body> {
    let (parts, body) = req.into_parts();
    let db = state.lock().await;

    let user = match get_current_user(&db, &parts.headers) {
        Some(u) => u,
        None => return unauthorized_response(),
    };

    let body_bytes = match axum::body::to_bytes(body, 1024 * 1024).await {
        Ok(b) => b,
        Err(e) => return json_response(StatusCode::BAD_REQUEST, json!({
            "code": 400,
            "message": format!("无法读取请求体: {}", e)
        })),
    };

    let req: BatchUpdateRequest = match serde_json::from_slice(&body_bytes) {
        Ok(r) => r,
        Err(e) => return json_response(StatusCode::BAD_REQUEST, json!({
            "code": 400,
            "message": format!("请求体格式错误: {}", e)
        })),
    };

    if ActionPhase::from_str(&req.action_type).is_none() {
        return json_response(StatusCode::BAD_REQUEST, json!({
            "code": 400,
            "message": format!("无效的动作类型: {}", req.action_type)
        }));
    }

    let uuids: Vec<Uuid> = req.order_ids.iter()
        .filter_map(|id| Uuid::parse_str(id).ok())
        .collect();

    if uuids.is_empty() {
        return json_response(StatusCode::BAD_REQUEST, json!({
            "code": 400,
            "message": "请选择要操作的单据"
        }));
    }

    match db.batch_execute_action(
        &uuids,
        &req.action_type,
        req.remark.as_deref(),
        req.reject_reason.as_deref(),
        req.result.as_deref(),
        &user,
    ) {
        Ok(result) => {
            json_response(StatusCode::OK, json!({
                "code": 0,
                "message": format!("批量{}操作完成", ActionPhase::from_str(&req.action_type)
                    .map(|a| a.display_name().to_string())
                    .unwrap_or_default()),
                "data": result
            }))
        }
        Err(e) => {
            json_response(StatusCode::INTERNAL_SERVER_ERROR, json!({
                "code": 500,
                "message": e.to_string()
            }))
        }
    }
}

pub async fn list_audit_logs(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Response<Body> {
    let db = state.lock().await;
    let uuid = match Uuid::parse_str(&id) {
        Ok(u) => u,
        Err(_) => {
            return json_response(StatusCode::BAD_REQUEST, json!({
                "code": 400,
                "message": "无效的订单ID"
            }));
        }
    };
    match db.list_audit_logs(&uuid) {
        Ok(logs) => {
            json_response(StatusCode::OK, json!({
                "code": 0,
                "message": "success",
                "data": logs
            }))
        }
        Err(e) => {
            json_response(StatusCode::INTERNAL_SERVER_ERROR, json!({
                "code": 500,
                "message": e.to_string()
            }))
        }
    }
}

pub async fn list_attachments(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Response<Body> {
    let db = state.lock().await;
    let uuid = match Uuid::parse_str(&id) {
        Ok(u) => u,
        Err(_) => {
            return json_response(StatusCode::BAD_REQUEST, json!({
                "code": 400,
                "message": "无效的订单ID"
            }));
        }
    };
    match db.list_attachments(&uuid) {
        Ok(attachments) => {
            json_response(StatusCode::OK, json!({
                "code": 0,
                "message": "success",
                "data": attachments
            }))
        }
        Err(e) => {
            json_response(StatusCode::INTERNAL_SERVER_ERROR, json!({
                "code": 500,
                "message": e.to_string()
            }))
        }
    }
}

pub async fn get_statistics(
    State(state): State<AppState>,
) -> Response<Body> {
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

    json_response(StatusCode::OK, json!({
        "code": 0,
        "message": "success",
        "data": {
            "total": total,
            "pending": pending,
            "failed": failed,
            "completed": completed
        }
    }))
}

pub async fn list_batch_operations(
    State(state): State<AppState>,
    Query(query): Query<HashMap<String, String>>,
) -> Response<Body> {
    let db = state.lock().await;
    let page = query.get("page").and_then(|s| s.parse::<i32>().ok()).unwrap_or(1);
    let page_size = query.get("page_size").and_then(|s| s.parse::<i32>().ok()).unwrap_or(20);
    match db.list_batch_operations(page, page_size) {
        Ok(list) => json_response(StatusCode::OK, json!({
            "code": 0,
            "message": "success",
            "data": {
                "list": list,
                "page": page,
                "page_size": page_size
            }
        })),
        Err(e) => json_response(StatusCode::INTERNAL_SERVER_ERROR, json!({
            "code": 500,
            "message": format!("查询失败: {}", e)
        }))
    }
}

pub async fn get_batch_operation(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Response<Body> {
    let db = state.lock().await;
    let uuid = match Uuid::parse_str(&id) {
        Ok(u) => u,
        Err(_) => return json_response(StatusCode::BAD_REQUEST, json!({
            "code": 400,
            "message": "无效的ID格式"
        }))
    };
    match db.get_batch_operation(&uuid) {
        Ok(Some(record)) => json_response(StatusCode::OK, json!({
            "code": 0,
            "message": "success",
            "data": record
        })),
        Ok(None) => json_response(StatusCode::NOT_FOUND, json!({
            "code": 404,
            "message": "批量操作记录不存在"
        })),
        Err(e) => json_response(StatusCode::INTERNAL_SERVER_ERROR, json!({
            "code": 500,
            "message": format!("查询失败: {}", e)
        }))
    }
}

pub async fn get_order_diff_snapshot(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Response<Body> {
    let db = state.lock().await;
    let uuid = match Uuid::parse_str(&id) {
        Ok(u) => u,
        Err(_) => return json_response(StatusCode::BAD_REQUEST, json!({
            "code": 400,
            "message": "无效的ID格式"
        }))
    };
    match db.get_order_diff_snapshot(&uuid) {
        Ok(Some(snapshot)) => json_response(StatusCode::OK, json!({
            "code": 0,
            "message": "success",
            "data": snapshot
        })),
        Ok(None) => json_response(StatusCode::NOT_FOUND, json!({
            "code": 404,
            "message": "差异快照不存在"
        })),
        Err(e) => json_response(StatusCode::INTERNAL_SERVER_ERROR, json!({
            "code": 500,
            "message": format!("查询失败: {}", e)
        }))
    }
}
