use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde_json::json;

#[derive(Debug)]
pub enum AppError {
    Unauthorized,
    Forbidden(String),
    NotFound,
    Conflict(String),
    Validation(String),
    Internal(String),
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, body) = match self {
            AppError::Unauthorized => (
                StatusCode::UNAUTHORIZED,
                json!({
                    "code": "UNAUTHORIZED",
                    "message": "未登录或登录已过期"
                }),
            ),
            AppError::Forbidden(msg) => (
                StatusCode::FORBIDDEN,
                json!({
                    "code": "FORBIDDEN",
                    "message": msg
                }),
            ),
            AppError::NotFound => (
                StatusCode::NOT_FOUND,
                json!({
                    "code": "NOT_FOUND",
                    "message": "备件订单不存在"
                }),
            ),
            AppError::Conflict(msg) => (
                StatusCode::CONFLICT,
                json!({
                    "code": "CONFLICT",
                    "message": msg
                }),
            ),
            AppError::Validation(msg) => (
                StatusCode::BAD_REQUEST,
                json!({
                    "code": "VALIDATION",
                    "message": msg
                }),
            ),
            AppError::Internal(msg) => (
                StatusCode::INTERNAL_SERVER_ERROR,
                json!({
                    "code": "INTERNAL",
                    "message": msg
                }),
            ),
        };

        (status, axum::Json(body)).into_response()
    }
}

impl From<rusqlite::Error> for AppError {
    fn from(err: rusqlite::Error) -> Self {
        AppError::Internal(err.to_string())
    }
}
