use actix_web::{HttpResponse, ResponseError};
use std::fmt;

#[derive(Debug)]
pub enum AppError {
    Unauthorized(String),
    Forbidden(String),
    NotFound(String),
    BadRequest(String),
    Conflict(String),
    InternalError(String),
}

impl fmt::Display for AppError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            AppError::Unauthorized(msg) => write!(f, "Unauthorized: {}", msg),
            AppError::Forbidden(msg) => write!(f, "Forbidden: {}", msg),
            AppError::NotFound(msg) => write!(f, "Not Found: {}", msg),
            AppError::BadRequest(msg) => write!(f, "Bad Request: {}", msg),
            AppError::Conflict(msg) => write!(f, "Conflict: {}", msg),
            AppError::InternalError(msg) => write!(f, "Internal Error: {}", msg),
        }
    }
}

impl ResponseError for AppError {
    fn error_response(&self) -> HttpResponse {
        let (code, status, message) = match self {
            AppError::Unauthorized(msg) => (401, actix_web::http::StatusCode::UNAUTHORIZED, msg.clone()),
            AppError::Forbidden(msg) => (403, actix_web::http::StatusCode::FORBIDDEN, msg.clone()),
            AppError::NotFound(msg) => (404, actix_web::http::StatusCode::NOT_FOUND, msg.clone()),
            AppError::BadRequest(msg) => (400, actix_web::http::StatusCode::BAD_REQUEST, msg.clone()),
            AppError::Conflict(msg) => (409, actix_web::http::StatusCode::CONFLICT, msg.clone()),
            AppError::InternalError(msg) => (500, actix_web::http::StatusCode::INTERNAL_SERVER_ERROR, msg.clone()),
        };
        let body: Option<serde_json::Value> = None;
        HttpResponse::build(status).json(serde_json::json!({
            "code": code,
            "message": message,
            "data": body
        }))
    }
}

impl From<rusqlite::Error> for AppError {
    fn from(err: rusqlite::Error) -> Self {
        AppError::InternalError(format!("Database error: {}", err))
    }
}
