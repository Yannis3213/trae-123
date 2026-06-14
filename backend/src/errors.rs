use rocket::http::Status;
use rocket::response::{Responder, Response};
use rocket::Request;
use serde::Serialize;
use std::io::Cursor;

#[derive(Debug, Clone, Serialize)]
pub struct ApiError {
    pub code: i32,
    pub message: String,
}

pub const ERR_GENERAL: i32 = 4000;
pub const ERR_UNAUTHORIZED: i32 = 4001;
pub const ERR_DUPLICATE: i32 = 4002;
pub const ERR_STATUS_CONFLICT: i32 = 4003;
pub const ERR_VERSION_EXPIRED: i32 = 4004;
pub const ERR_MISSING_EVIDENCE: i32 = 4005;
pub const ERR_BATCH_DUPLICATE: i32 = 4006;
pub const ERR_DATA_CONFLICT: i32 = 4007;
pub const ERR_HANDLER_MISMATCH: i32 = 4008;

impl ApiError {
    pub fn new(code: i32, message: impl Into<String>) -> Self {
        ApiError {
            code,
            message: message.into(),
        }
    }

    pub fn general(msg: impl Into<String>) -> Self {
        Self::new(ERR_GENERAL, msg)
    }

    pub fn unauthorized(msg: impl Into<String>) -> Self {
        Self::new(ERR_UNAUTHORIZED, msg)
    }

    pub fn duplicate(msg: impl Into<String>) -> Self {
        Self::new(ERR_DUPLICATE, msg)
    }

    pub fn status_conflict(msg: impl Into<String>) -> Self {
        Self::new(ERR_STATUS_CONFLICT, msg)
    }

    pub fn version_expired(msg: impl Into<String>) -> Self {
        Self::new(ERR_VERSION_EXPIRED, msg)
    }

    pub fn missing_evidence(msg: impl Into<String>) -> Self {
        Self::new(ERR_MISSING_EVIDENCE, msg)
    }

    pub fn batch_duplicate(msg: impl Into<String>) -> Self {
        Self::new(ERR_BATCH_DUPLICATE, msg)
    }

    pub fn data_conflict(msg: impl Into<String>) -> Self {
        Self::new(ERR_DATA_CONFLICT, msg)
    }

    pub fn handler_mismatch(msg: impl Into<String>) -> Self {
        Self::new(ERR_HANDLER_MISMATCH, msg)
    }

    fn http_status(&self) -> Status {
        match self.code {
            4001 => Status::Unauthorized,
            4002 | 4006 | 4007 => Status::Conflict,
            4003 | 4004 | 4005 | 4008 => Status::BadRequest,
            _ => Status::BadRequest,
        }
    }
}

impl<'r> Responder<'r, 'static> for ApiError {
    fn respond_to(self, _req: &'r Request<'_>) -> rocket::response::Result<'static> {
        let body = serde_json::to_string(&self).unwrap_or_else(|_| {
            format!("{{\"code\":{},\"message\":\"{}\"}}", self.code, self.message)
        });
        Response::build()
            .status(self.http_status())
            .header(rocket::http::ContentType::JSON)
            .sized_body(body.len(), Cursor::new(body))
            .ok()
    }
}

impl From<rusqlite::Error> for ApiError {
    fn from(e: rusqlite::Error) -> Self {
        ApiError::general(format!("数据库错误: {}", e))
    }
}

impl From<bcrypt::BcryptError> for ApiError {
    fn from(e: bcrypt::BcryptError) -> Self {
        ApiError::general(format!("加密错误: {}", e))
    }
}

impl From<jsonwebtoken::errors::Error> for ApiError {
    fn from(e: jsonwebtoken::errors::Error) -> Self {
        ApiError::unauthorized(format!("Token错误: {}", e))
    }
}
