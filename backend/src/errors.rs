use axum::{http::StatusCode, response::{IntoResponse, Json}};
use serde_json::json;
use thiserror::Error;

#[derive(Error, Debug)]
pub enum AppError {
    #[error("未授权访问")]
    Unauthorized,

    #[error("权限不足")]
    Forbidden,

    #[error("资源未找到")]
    NotFound,

    #[error("状态冲突: 当前状态为 {current}, 期望 {expected}, 需{actor}补正")]
    StatusConflict {
        current: String,
        expected: String,
        actor: String,
    },

    #[error("版本冲突: 记录已被更新，请刷新后重试")]
    VersionConflict,

    #[error("缺少必填证据: {0}")]
    MissingEvidence(String),

    #[error("重复提交")]
    DuplicateSubmission,

    #[error("越权操作")]
    UnauthorizedAction,

    #[error("参数错误: {0}")]
    BadRequest(String),

    #[error("数据库错误: {0}")]
    Database(#[from] rusqlite::Error),

    #[error("内部错误: {0}")]
    Internal(String),
}

impl IntoResponse for AppError {
    fn into_response(self) -> axum::response::Response {
        let (status, message, detail) = match &self {
            AppError::Unauthorized => (StatusCode::UNAUTHORIZED, "未授权", None),
            AppError::Forbidden => (StatusCode::FORBIDDEN, "权限不足", None),
            AppError::NotFound => (StatusCode::NOT_FOUND, "资源未找到", None),
            AppError::StatusConflict { current, expected, actor } => (
                StatusCode::CONFLICT,
                "状态冲突",
                Some(json!({
                    "current": current,
                    "expected": expected,
                    "actor": actor,
                    "message": self.to_string(),
                })),
            ),
            AppError::VersionConflict => (StatusCode::CONFLICT, "版本冲突", None),
            AppError::MissingEvidence(e) => (StatusCode::BAD_REQUEST, "缺少必填证据", Some(json!({ "evidence": e }))),
            AppError::DuplicateSubmission => (StatusCode::CONFLICT, "重复提交", None),
            AppError::UnauthorizedAction => (StatusCode::FORBIDDEN, "越权操作", None),
            AppError::BadRequest(e) => (StatusCode::BAD_REQUEST, e.as_str(), None),
            AppError::Database(e) => (StatusCode::INTERNAL_SERVER_ERROR, "数据库错误", Some(json!({ "detail": e.to_string() }))),
            AppError::Internal(e) => (StatusCode::INTERNAL_SERVER_ERROR, "内部错误", Some(json!({ "detail": e }))),
        };

        let body = json!({
            "error": message,
            "message": self.to_string(),
            "detail": detail,
        });

        (status, Json(body)).into_response()
    }
}

pub type AppResult<T> = Result<T, AppError>;
