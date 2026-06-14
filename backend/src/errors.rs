use poem::Error;
use poem_openapi::payload::Json;
use serde::Serialize;
use thiserror::Error;

#[derive(Error, Debug)]
pub enum AppError {
    #[error("数据库错误: {0}")]
    DatabaseError(String),
    #[error("认证失败: {0}")]
    AuthError(String),
    #[error("权限不足: {0}")]
    PermissionDenied(String),
    #[error("参数错误: {0}")]
    ValidationError(String),
    #[error("状态冲突: {0}")]
    StatusConflict(String),
    #[error("版本冲突: {0}")]
    VersionConflict(String),
    #[error("资源不存在: {0}")]
    NotFound(String),
    #[error("缺少证据: {0}")]
    MissingEvidence(String),
    #[error("业务逻辑错误: {0}")]
    BusinessError(String),
}

#[derive(Serialize, Debug)]
pub struct ErrorResponse {
    pub code: i32,
    pub message: String,
    pub details: Option<serde_json::Value>,
}

impl From<AppError> for Error {
    fn from(err: AppError) -> Self {
        let (code, message) = match &err {
            AppError::DatabaseError(msg) => (500, msg.clone()),
            AppError::AuthError(msg) => (401, msg.clone()),
            AppError::PermissionDenied(msg) => (403, msg.clone()),
            AppError::ValidationError(msg) => (400, msg.clone()),
            AppError::StatusConflict(msg) => (409, msg.clone()),
            AppError::VersionConflict(msg) => (409, msg.clone()),
            AppError::NotFound(msg) => (404, msg.clone()),
            AppError::MissingEvidence(msg) => (400, msg.clone()),
            AppError::BusinessError(msg) => (400, msg.clone()),
        };

        let status = poem::http::StatusCode::from_u16(code as u16)
            .unwrap_or(poem::http::StatusCode::INTERNAL_SERVER_ERROR);

        poem::Error::from_response(
            poem::Response::builder()
                .status(status)
                .body(poem::Body::from_json(&ErrorResponse {
                    code,
                    message,
                    details: None,
                })
                .unwrap()),
        )
    }
}

impl From<sqlx::Error> for AppError {
    fn from(err: sqlx::Error) -> Self {
        match err {
            sqlx::Error::RowNotFound => AppError::NotFound("记录不存在".to_string()),
            _ => AppError::DatabaseError(err.to_string()),
        }
    }
}

impl From<jsonwebtoken::errors::Error> for AppError {
    fn from(err: jsonwebtoken::errors::Error) -> Self {
        AppError::AuthError(format!("Token无效: {}", err))
    }
}
