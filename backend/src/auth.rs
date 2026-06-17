use actix_web::HttpRequest;
use crate::models::User;
use crate::db::AppState;
use rusqlite::params;

pub fn get_current_user(req: &HttpRequest, state: &AppState) -> Option<User> {
    let user_id = req.headers().get("X-User-Id")?.to_str().ok()?;
    let role = req.headers().get("X-User-Role")?.to_str().ok()?;

    let conn = state.db.lock().ok()?;
    let user: Result<User, _> = conn.query_row(
        "SELECT id, username, role, display_name FROM users WHERE id = ?1 AND role = ?2",
        params![user_id.parse::<i64>().ok()?, role],
        |row| {
            Ok(User {
                id: row.get(0)?,
                username: row.get(1)?,
                role: row.get(2)?,
                display_name: row.get(3)?,
            })
        },
    );
    user.ok()
}

pub fn require_role(user: &Option<User>, allowed_roles: &[&str]) -> Result<(), String> {
    match user {
        Some(u) if allowed_roles.contains(&u.role.as_str()) => Ok(()),
        Some(u) => Err(format!("用户 {} 无权限执行此操作", u.display_name)),
        None => Err("未登录或登录已过期".to_string()),
    }
}

pub fn can_create_order(role: &str) -> bool {
    matches!(role, "customer_service")
}

pub fn can_process_order(role: &str) -> bool {
    matches!(role, "dispatcher")
}

pub fn can_review_order(role: &str) -> bool {
    matches!(role, "service_manager" | "reviewer")
}

pub fn can_correct_order(role: &str) -> bool {
    matches!(role, "customer_service")
}

pub fn get_allowed_statuses_for_role(role: &str) -> Vec<&'static str> {
    match role {
        "customer_service" => vec!["待签收"],
        "dispatcher" => vec!["待签收", "异常回传"],
        "service_manager" | "reviewer" => vec!["异常回传", "签收完成"],
        _ => vec![],
    }
}

pub fn get_next_status(action: &str, current_status: &str, role: &str) -> Result<String, String> {
    match (action, current_status, role) {
        ("dispatch", "待签收", "dispatcher") => Ok("待签收".to_string()),
        ("process", "待签收", "dispatcher") => Ok("异常回传".to_string()),
        ("complete", "待签收", "dispatcher") => Ok("异常回传".to_string()),
        ("return", "异常回传", "service_manager") => Ok("待签收".to_string()),
        ("return", "异常回传", "reviewer") => Ok("待签收".to_string()),
        ("approve", "异常回传", "service_manager") => Ok("签收完成".to_string()),
        ("approve", "异常回传", "reviewer") => Ok("签收完成".to_string()),
        ("complete_review", "异常回传", "service_manager") => Ok("签收完成".to_string()),
        ("complete_review", "异常回传", "reviewer") => Ok("签收完成".to_string()),
        ("correct", "待签收", "customer_service") => Ok("待签收".to_string()),
        _ => Err(format!(
            "不允许从状态 [{}] 执行操作 [{}]（角色: {}）",
            current_status, action, role
        )),
    }
}

pub fn get_handler_for_next_status(next_status: &str) -> &'static str {
    match next_status {
        "待签收" => "李调度",
        "异常回传" => "王经理",
        "签收完成" => "赵复核",
        _ => "李调度",
    }
}
