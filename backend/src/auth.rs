use actix_web::{dev::Payload, FromRequest, HttpRequest};
use std::future::{ready, Ready};
use crate::errors::AppError;
use crate::models::User;

pub const ROLE_OPERATIONS: &str = "operations";
pub const ROLE_WAREHOUSE: &str = "warehouse";
pub const ROLE_SHOP_OWNER: &str = "shop_owner";

pub const STATUS_PENDING_ASSIGN: &str = "pending_assign";
pub const STATUS_ASSIGNED: &str = "assigned";
pub const STATUS_VISITED: &str = "visited";

pub struct AuthUser(pub User);

impl FromRequest for AuthUser {
    type Error = AppError;
    type Future = Ready<Result<Self, Self::Error>>;

    fn from_request(req: &HttpRequest, _payload: &mut Payload) -> Self::Future {
        let token = req
            .headers()
            .get("Authorization")
            .and_then(|v| v.to_str().ok())
            .map(|s| s.trim_start_matches("Bearer ").to_string())
            .or_else(|| {
                req.query_string()
                    .split('&')
                    .find(|s| s.starts_with("token="))
                    .map(|s| s.trim_start_matches("token=").to_string())
            });

        match token {
            Some(username) => {
                let app_state = req.app_data::<crate::db::AppState>();
                match app_state {
                    Some(state) => {
                        let conn = state.db.lock().unwrap();
                        match crate::db::get_user_by_username(&conn, &username) {
                            Ok(Some(user)) => ready(Ok(AuthUser(user))),
                            Ok(None) => ready(Err(AppError::Unauthorized("无效的token".to_string()))),
                            Err(e) => ready(Err(AppError::InternalError(format!("认证错误: {}", e)))),
                        }
                    }
                    None => ready(Err(AppError::InternalError("应用状态未初始化".to_string()))),
                }
            }
            None => ready(Err(AppError::Unauthorized("缺少认证token".to_string()))),
        }
    }
}

pub fn get_valid_transitions(from_status: &str, role: &str) -> Vec<&'static str> {
    match (from_status, role) {
        (STATUS_PENDING_ASSIGN, ROLE_OPERATIONS) => vec![STATUS_ASSIGNED],
        (STATUS_ASSIGNED, ROLE_WAREHOUSE) => vec![STATUS_VISITED, STATUS_PENDING_ASSIGN],
        (STATUS_VISITED, ROLE_SHOP_OWNER) => vec![STATUS_VISITED],
        (STATUS_ASSIGNED, ROLE_OPERATIONS) => vec![STATUS_PENDING_ASSIGN],
        (STATUS_VISITED, ROLE_OPERATIONS) => vec![STATUS_ASSIGNED],
        (STATUS_VISITED, ROLE_WAREHOUSE) => vec![STATUS_ASSIGNED],
        _ => vec![],
    }
}

pub fn can_view_orders(role: &str, current_handler: &str) -> bool {
    role == ROLE_OPERATIONS || current_handler == role
}

pub fn get_role_name(role: &str) -> &str {
    match role {
        ROLE_OPERATIONS => "运营专员",
        ROLE_WAREHOUSE => "仓配主管",
        ROLE_SHOP_OWNER => "店铺负责人",
        _ => "未知角色",
    }
}

pub fn get_status_name(status: &str) -> &str {
    match status {
        STATUS_PENDING_ASSIGN => "待分派",
        STATUS_ASSIGNED => "已转办",
        STATUS_VISITED => "已回访",
        _ => "未知状态",
    }
}

pub fn validate_required_evidence(
    from_status: &str,
    to_status: &str,
    return_application: bool,
    quality_inspection: bool,
    refund_confirmation: bool,
) -> Result<(), AppError> {
    if !return_application {
        return Err(AppError::BadRequest("缺少退货申请单，无法流转状态".to_string()));
    }

    if to_status == STATUS_VISITED && !quality_inspection {
        return Err(AppError::BadRequest("缺少质检入库记录，无法流转到已回访状态".to_string()));
    }

    if from_status == STATUS_VISITED && to_status == STATUS_VISITED && !refund_confirmation {
        return Err(AppError::BadRequest("缺少退款确认，无法完成最终处理".to_string()));
    }

    Ok(())
}

pub fn is_overdue(due_time: chrono::NaiveDateTime) -> bool {
    let now = chrono::Local::now().naive_local();
    due_time < now
}

pub fn get_warning_level(due_time: chrono::NaiveDateTime) -> &'static str {
    let now = chrono::Local::now().naive_local();
    if due_time < now {
        "overdue"
    } else if (due_time - now).num_hours() < 24 {
        "warning"
    } else {
        "normal"
    }
}
