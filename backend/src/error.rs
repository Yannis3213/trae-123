use thiserror::Error;

#[derive(Error, Debug)]
pub enum AppError {
    #[error("Database error: {0}")]
    Database(#[from] sqlx::Error),

    #[error("Authentication error: {0}")]
    Auth(String),

    #[error("Authorization error: {0}")]
    Forbidden(String),

    #[error("Validation error: {0}")]
    Validation(String),

    #[error("Not found: {0}")]
    NotFound(String),

    #[error("Status conflict: {0}")]
    StatusConflict(String),

    #[error("Version conflict: {0}")]
    VersionConflict(String),

    #[error("Missing evidence: {0}")]
    MissingEvidence(String),

    #[error("Duplicate submission: {0}")]
    DuplicateSubmission(String),

    #[error("Internal error: {0}")]
    Internal(String),
}

impl AppError {
    pub fn status(&self) -> u16 {
        match self {
            AppError::Auth(_) => 401,
            AppError::Forbidden(_) => 403,
            AppError::NotFound(_) => 404,
            AppError::Validation(_) => 400,
            AppError::StatusConflict(_) => 409,
            AppError::VersionConflict(_) => 409,
            AppError::MissingEvidence(_) => 400,
            AppError::DuplicateSubmission(_) => 409,
            _ => 500,
        }
    }

    pub fn message(&self) -> String {
        self.to_string()
    }
}

impl From<AppError> for poem::Error {
    fn from(err: AppError) -> Self {
        let status = poem::http::StatusCode::from_u16(err.status())
            .unwrap_or(poem::http::StatusCode::INTERNAL_SERVER_ERROR);
        let body = serde_json::json!({
            "message": err.message(),
            "code": err.status()
        });
        poem::Error::from_string(body.to_string(), status)
    }
}

pub type AppResult<T> = Result<T, AppError>;
