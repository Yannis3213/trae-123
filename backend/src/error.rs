use thiserror::Error;
use axum::{
    response::{IntoResponse, Json},
    http::StatusCode,
};
use serde_json::json;

#[derive(Error, Debug)]
pub enum AppError {
    #[error("数据库错误: {0}")]
    Database(String),

    #[error("权限不足: {0}")]
    Permission(String),

    #[error("状态冲突: {0}")]
    StatusConflict(String),

    #[error("版本冲突: {0}")]
    VersionConflict(String),

    #[error("材料缺失: {0}")]
    MaterialMissing(String),

    #[error("参数校验失败: {0}")]
    Validation(String),

    #[error("超时/逾期: {0}")]
    TimeLimit(String),

    #[error("资源不存在: {0}")]
    NotFound(String),

    #[error("重复提交: {0}")]
    Duplicate(String),
}

impl From<rusqlite::Error> for AppError {
    fn from(err: rusqlite::Error) -> Self {
        AppError::Database(err.to_string())
    }
}

impl AppError {
    pub fn error_type(&self) -> &'static str {
        match self {
            AppError::Database(_) => "database",
            AppError::Permission(_) => "permission",
            AppError::StatusConflict(_) => "status",
            AppError::VersionConflict(_) => "version",
            AppError::MaterialMissing(_) => "material",
            AppError::Validation(_) => "validation",
            AppError::TimeLimit(_) => "time_limit",
            AppError::NotFound(_) => "not_found",
            AppError::Duplicate(_) => "duplicate",
        }
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> axum::response::Response {
        let status = match &self {
            AppError::Permission(_) => StatusCode::FORBIDDEN,
            AppError::StatusConflict(_) | AppError::VersionConflict(_) | AppError::Duplicate(_) => StatusCode::CONFLICT,
            AppError::MaterialMissing(_) | AppError::Validation(_) => StatusCode::BAD_REQUEST,
            AppError::TimeLimit(_) => StatusCode::GONE,
            AppError::NotFound(_) => StatusCode::NOT_FOUND,
            AppError::Database(_) => StatusCode::INTERNAL_SERVER_ERROR,
        };

        let body = json!({
            "success": false,
            "message": self.to_string(),
            "error_type": self.error_type(),
            "data": null as Option<serde_json::Value>
        });

        (status, Json(body)).into_response()
    }
}

pub type Result<T> = std::result::Result<T, AppError>;
