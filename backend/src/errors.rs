use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("未授权访问: {0}")]
    Unauthorized(String),

    #[error("权限不足: 当前角色[{current_role}]无权执行{action}，需要角色[{required_roles}]")]
    PermissionDenied {
        current_role: String,
        action: String,
        required_roles: String,
    },

    #[error("状态冲突: 接送记录[{record_no}]当前状态[{current_status}]不允许执行{action}，允许状态[{allowed_statuses}]")]
    StatusConflict {
        record_no: String,
        current_status: String,
        action: String,
        allowed_statuses: String,
    },

    #[error("版本冲突: 接送记录[{record_no}]版本已更新，当前版本={current_version}，提交版本={submitted_version}，请刷新页面重试")]
    VersionConflict {
        record_no: String,
        current_version: i32,
        submitted_version: i32,
    },

    #[error("缺少必需证据: {0}")]
    MissingEvidence(String),

    #[error("业务校验失败: {0}")]
    BusinessValidation(String),

    #[error("处理人不匹配: 当前处理人应为[{expected_handler}]，您是[{current_handler}]")]
    HandlerMismatch {
        expected_handler: String,
        current_handler: String,
    },

    #[error("截止时间已过: 该记录截止时间[{deadline}]已到，当前时间[{now}]")]
    DeadlineExceeded {
        deadline: String,
        now: String,
    },

    #[error("离园确认未完成: 异常留痕回写前必须先完成离园确认核对")]
    DepartureConfirmRequired,

    #[error("存在未解决异常: 共{count}条未解决，需全部处理解决后才能{action}")]
    UnresolvedAbnormal { count: i64, action: String },

    #[error("重复提交: 该操作已执行，请刷新页面")]
    DuplicateSubmission(String),

    #[error("记录不存在: {0}")]
    NotFound(String),

    #[error("数据库错误: {0}")]
    DatabaseError(String),

    #[error("参数错误: {0}")]
    ValidationError(String),

    #[error("系统内部错误: {0}")]
    Internal(String),
}

impl AppError {
    pub fn code(&self) -> &'static str {
        match self {
            AppError::Unauthorized(_) => "UNAUTHORIZED",
            AppError::PermissionDenied { .. } => "PERMISSION_DENIED",
            AppError::StatusConflict { .. } => "STATUS_CONFLICT",
            AppError::VersionConflict { .. } => "VERSION_CONFLICT",
            AppError::MissingEvidence(_) => "MISSING_EVIDENCE",
            AppError::BusinessValidation(_) => "BUSINESS_VALIDATION",
            AppError::HandlerMismatch { .. } => "HANDLER_MISMATCH",
            AppError::DeadlineExceeded { .. } => "DEADLINE_EXCEEDED",
            AppError::DepartureConfirmRequired => "DEPARTURE_CONFIRM_REQUIRED",
            AppError::UnresolvedAbnormal { .. } => "UNRESOLVED_ABNORMAL",
            AppError::DuplicateSubmission(_) => "DUPLICATE_SUBMISSION",
            AppError::NotFound(_) => "NOT_FOUND",
            AppError::DatabaseError(_) => "DATABASE_ERROR",
            AppError::ValidationError(_) => "VALIDATION_ERROR",
            AppError::Internal(_) => "INTERNAL_ERROR",
        }
    }
}

impl From<rusqlite::Error> for AppError {
    fn from(e: rusqlite::Error) -> Self {
        if let rusqlite::Error::QueryReturnedNoRows = e {
            AppError::NotFound("查询的记录不存在".to_string())
        } else {
            AppError::DatabaseError(e.to_string())
        }
    }
}

impl From<r2d2::Error> for AppError {
    fn from(e: r2d2::Error) -> Self {
        AppError::DatabaseError(e.to_string())
    }
}

impl From<anyhow::Error> for AppError {
    fn from(e: anyhow::Error) -> Self {
        AppError::Internal(e.to_string())
    }
}

#[derive(Serialize, Deserialize, Debug)]
pub struct ErrorResponse {
    pub code: String,
    pub message: String,
    pub details: Option<serde_json::Value>,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct ApiResponse<T: Serialize> {
    pub success: bool,
    pub code: String,
    pub message: String,
    pub data: Option<T>,
}

impl<T: Serialize> ApiResponse<T> {
    pub fn ok(data: T) -> Self {
        ApiResponse {
            success: true,
            code: "SUCCESS".to_string(),
            message: "操作成功".to_string(),
            data: Some(data),
        }
    }

    pub fn ok_msg(message: &str) -> Self {
        ApiResponse {
            success: true,
            code: "SUCCESS".to_string(),
            message: message.to_string(),
            data: None,
        }
    }

    pub fn ok_with_msg(data: T, message: &str) -> Self {
        ApiResponse {
            success: true,
            code: "SUCCESS".to_string(),
            message: message.to_string(),
            data: Some(data),
        }
    }

    pub fn err(error: &AppError) -> ApiResponse<()> {
        ApiResponse {
            success: false,
            code: error.code().to_string(),
            message: error.to_string(),
            data: None,
        }
    }
}

pub fn stage() -> rocket::fairing::AdHoc {
    rocket::fairing::AdHoc::on_response("Error Handler", |_req, _res| Box::pin(async move {}))
}

use rocket::http::Status;
use rocket::response::{self, Responder, Response};
use rocket::Request;

impl<'r> Responder<'r, 'static> for AppError {
    fn respond_to(self, req: &'r Request<'_>) -> response::Result<'static> {
        let status = match &self {
            AppError::Unauthorized(_) => Status::Unauthorized,
            AppError::PermissionDenied { .. } => Status::Forbidden,
            AppError::StatusConflict { .. } => Status::Conflict,
            AppError::VersionConflict { .. } => Status::Conflict,
            AppError::MissingEvidence(_) => Status::BadRequest,
            AppError::BusinessValidation(_) => Status::BadRequest,
            AppError::HandlerMismatch { .. } => Status::Forbidden,
            AppError::DeadlineExceeded { .. } => Status::BadRequest,
            AppError::DepartureConfirmRequired => Status::BadRequest,
            AppError::UnresolvedAbnormal { .. } => Status::BadRequest,
            AppError::DuplicateSubmission(_) => Status::Conflict,
            AppError::NotFound(_) => Status::NotFound,
            AppError::ValidationError(_) => Status::BadRequest,
            _ => Status::InternalServerError,
        };

        let body = serde_json::to_string(&ApiResponse::<()>::err(&self)).unwrap();
        Response::build_from(body.respond_to(req)?)
            .header(rocket::http::ContentType::JSON)
            .status(status)
            .ok()
    }
}
