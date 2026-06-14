use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde_json::json;
use std::fmt;

#[derive(Debug)]
pub enum AppError {
    Unauthorized,
    Forbidden(String),
    NotFound,
    Conflict(String),
    Validation(String),
    Internal(String),
}

impl AppError {
    pub fn message(&self) -> String {
        match self {
            AppError::Unauthorized => "未登录或登录已过期".to_string(),
            AppError::Forbidden(msg) => msg.clone(),
            AppError::NotFound => "备件订单不存在".to_string(),
            AppError::Conflict(msg) => msg.clone(),
            AppError::Validation(msg) => msg.clone(),
            AppError::Internal(msg) => msg.clone(),
        }
    }
}

impl fmt::Display for AppError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.message())
    }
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
