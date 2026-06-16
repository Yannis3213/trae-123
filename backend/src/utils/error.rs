use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("数据库错误: {0}")]
    DatabaseError(#[from] sqlx::Error),

    #[error("认证错误: {0}")]
    AuthenticationError(String),

    #[error("权限不足: {0}")]
    AuthorizationError(String),

    #[error("验证错误: {0}")]
    ValidationError(String),

    #[error("资源不存在: {0}")]
    NotFoundError(String),

    #[error("状态冲突: {0}")]
    StatusConflictError(String),

    #[error("批量导入错误: {0}")]
    BatchImportError(String),

    #[error("文件处理错误: {0}")]
    FileError(String),

    #[error("重复数据: {0}")]
    DuplicateError(String),

    #[error("内部服务器错误: {0}")]
    InternalError(String),
}

impl actix_web::ResponseError for AppError {
    fn error_response(&self) -> actix_web::HttpResponse {
        let (code, message) = match self {
            AppError::AuthenticationError(_) => (4010, self.to_string()),
            AppError::AuthorizationError(_) => (4030, self.to_string()),
            AppError::ValidationError(_) => (4002, self.to_string()),
            AppError::NotFoundError(_) => (4040, self.to_string()),
            AppError::StatusConflictError(_) => (4090, self.to_string()),
            AppError::BatchImportError(msg) => {
                if msg.contains("格式") {
                    (4001, self.to_string())
                } else if msg.contains("重复") {
                    (4003, self.to_string())
                } else if msg.contains("差异") {
                    (4004, self.to_string())
                } else {
                    (4000, self.to_string())
                }
            }
            AppError::DuplicateError(_) => (4003, self.to_string()),
            _ => (5000, self.to_string()),
        };

        actix_web::HttpResponse::Ok().json(crate::models::ApiResponse::<()>::error(code, message))
    }
}

impl From<bcrypt::BcryptError> for AppError {
    fn from(err: bcrypt::BcryptError) -> Self {
        AppError::InternalError(format!("密码加密错误: {}", err))
    }
}

impl From<jsonwebtoken::errors::Error> for AppError {
    fn from(err: jsonwebtoken::errors::Error) -> Self {
        AppError::AuthenticationError(format!("Token 错误: {}", err))
    }
}

impl From<csv::Error> for AppError {
    fn from(err: csv::Error) -> Self {
        AppError::FileError(format!("CSV 处理错误: {}", err))
    }
}

impl From<std::io::Error> for AppError {
    fn from(err: std::io::Error) -> Self {
        AppError::FileError(format!("IO 错误: {}", err))
    }
}

impl From<calamine::Error> for AppError {
    fn from(err: calamine::Error) -> Self {
        AppError::FileError(format!("Excel 处理错误: {}", err))
    }
}

impl From<validator::ValidationErrors> for AppError {
    fn from(err: validator::ValidationErrors) -> Self {
        AppError::ValidationError(format!("数据验证失败: {}", err))
    }
}

impl From<serde_json::Error> for AppError {
    fn from(err: serde_json::Error) -> Self {
        AppError::InternalError(format!("JSON 序列化错误: {}", err))
    }
}

impl From<actix_multipart::MultipartError> for AppError {
    fn from(err: actix_multipart::MultipartError) -> Self {
        AppError::FileError(format!("文件上传错误: {}", err))
    }
}

pub type AppResult<T> = Result<T, AppError>;
