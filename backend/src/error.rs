use rocket::http::Status;
use rocket::response::status;
use rocket::serde::json::Json;
use serde::Serialize;
use thiserror::Error;

#[derive(Error, Debug)]
pub enum AppError {
    #[error("Database error: {0}")]
    Database(#[from] rusqlite::Error),

    #[error("Authentication error: {0}")]
    Auth(String),

    #[error("Authorization error: {0}")]
    Permission(String),

    #[error("Validation error: {0}")]
    Validation(String),

    #[error("Status conflict: {0}")]
    StatusConflict(String),

    #[error("Version conflict: {0}")]
    VersionConflict(String),

    #[error("Missing evidence: {0}")]
    MissingEvidence(String),

    #[error("Not found: {0}")]
    NotFound(String),

    #[error("Import conflict: {0}")]
    ImportConflict(String),

    #[error("Internal error: {0}")]
    Internal(String),
}

#[derive(Serialize)]
pub struct ErrorResponse {
    pub error: String,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<serde_json::Value>,
}

impl From<AppError> for status::Custom<Json<ErrorResponse>> {
    fn from(err: AppError) -> Self {
        let (status, error, message) = match &err {
            AppError::Database(e) => (Status::InternalServerError, "database_error", e.to_string()),
            AppError::Auth(m) => (Status::Unauthorized, "auth_error", m.clone()),
            AppError::Permission(m) => (Status::Forbidden, "permission_denied", m.clone()),
            AppError::Validation(m) => (Status::BadRequest, "validation_error", m.clone()),
            AppError::StatusConflict(m) => (Status::Conflict, "status_conflict", m.clone()),
            AppError::VersionConflict(m) => (Status::Conflict, "version_conflict", m.clone()),
            AppError::MissingEvidence(m) => (Status::BadRequest, "missing_evidence", m.clone()),
            AppError::NotFound(m) => (Status::NotFound, "not_found", m.clone()),
            AppError::ImportConflict(m) => (Status::Conflict, "import_conflict", m.clone()),
            AppError::Internal(m) => (Status::InternalServerError, "internal_error", m.clone()),
        };

        status::Custom(
            status,
            Json(ErrorResponse {
                error,
                message,
                details: None,
            }),
        )
    }
}
