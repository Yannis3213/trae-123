use crate::db::DbPool;
use crate::errors::AppError;
use crate::models::{User, UserInfo};
use chrono::{Duration, NaiveDateTime, Utc};
use rocket::{
    fairing::{AdHoc, Fairing, Info, Kind},
    http::Status,
    request::{FromRequest, Outcome, Request},
};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

pub const ROLE_REGISTRAR: &str = "registrar";
pub const ROLE_AUDITOR_SUPERVISOR: &str = "auditor_supervisor";
pub const ROLE_KINDERGARTEN_PRINCIPAL: &str = "kindergarten_principal";

pub fn role_name(role: &str) -> &'static str {
    match role {
        ROLE_REGISTRAR => "接送登记员",
        ROLE_AUDITOR_SUPERVISOR => "接送审核主管",
        ROLE_KINDERGARTEN_PRINCIPAL => "幼儿园复核负责人",
        _ => "未知角色",
    }
}

pub fn status_name(status: &str) -> &'static str {
    match status {
        "pending_review" => "待审核",
        "review_passed" => "审核通过",
        "returned_for_correction" => "退回补正",
        "abnormal_leave_trace" => "异常留痕",
        "synced" => "已同步",
        "archived" => "已归档",
        "overdue" => "逾期",
        _ => "未知状态",
    }
}

pub fn action_name(action: &str) -> &'static str {
    match action {
        "create" => "创建",
        "submit" => "提交审核",
        "review_pass" => "审核通过",
        "return_correction" => "退回补正",
        "resubmit" => "重新提交",
        "confirm_departure" => "离园确认",
        "abnormal_trace" => "异常留痕",
        "sync" => "同步",
        "archive" => "归档",
        "overdue_push" => "逾期推进",
        _ => "未知操作",
    }
}

pub fn abnormal_reason_type_name(t: &str) -> &'static str {
    match t {
        "unauthorized_person" => "未授权人员接走",
        "missing_materials" => "材料缺失",
        "information_mismatch" => "信息不符",
        "time_anomaly" => "时间异常",
        "no_departure_confirm" => "未完成离园确认",
        "other" => "其他",
        _ => "未知",
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CurrentUser {
    pub id: String,
    pub username: String,
    pub real_name: String,
    pub role: String,
    pub kindergarten_id: Option<String>,
}

pub fn get_user_by_id(pool: &DbPool, user_id: &str) -> Result<User, AppError> {
    let conn = pool.get()?;
    let user = conn.query_row(
        "SELECT id, username, password, real_name, role, kindergarten_id, created_at, updated_at FROM users WHERE id = ?1",
        [user_id],
        |row| {
            Ok(User {
                id: row.get(0)?,
                username: row.get(1)?,
                password: row.get(2)?,
                real_name: row.get(3)?,
                role: row.get(4)?,
                kindergarten_id: row.get(5)?,
                created_at: row.get(6)?,
                updated_at: row.get(7)?,
            })
        },
    )?;
    Ok(user)
}

pub fn get_user_info(pool: &DbPool, user_id: &str) -> Result<UserInfo, AppError> {
    let conn = pool.get()?;
    let info = conn.query_row(
        "SELECT u.id, u.username, u.real_name, u.role, u.kindergarten_id, k.name 
         FROM users u LEFT JOIN kindergartens k ON u.kindergarten_id = k.id 
         WHERE u.id = ?1",
        [user_id],
        |row| {
            Ok(UserInfo {
                id: row.get(0)?,
                username: row.get(1)?,
                real_name: row.get(2)?,
                role: row.get(3)?,
                role_name: role_name(row.get::<_, String>(3)?.as_str()).to_string(),
                kindergarten_id: row.get(4)?,
                kindergarten_name: row.get(5)?,
            })
        },
    )?;
    Ok(info)
}

pub fn authenticate_user(pool: &DbPool, username: &str, password: &str) -> Result<UserInfo, AppError> {
    let conn = pool.get()?;
    let user: Result<UserInfo, _> = conn.query_row(
        "SELECT u.id, u.username, u.real_name, u.role, u.kindergarten_id, k.name 
         FROM users u LEFT JOIN kindergartens k ON u.kindergarten_id = k.id 
         WHERE u.username = ?1 AND u.password = ?2",
        [username, password],
        |row| {
            Ok(UserInfo {
                id: row.get(0)?,
                username: row.get(1)?,
                real_name: row.get(2)?,
                role: row.get(3)?,
                role_name: role_name(row.get::<_, String>(3)?.as_str()).to_string(),
                kindergarten_id: row.get(4)?,
                kindergarten_name: row.get(5)?,
            })
        },
    );
    user.map_err(|_| AppError::Unauthorized("用户名或密码错误".to_string()))
}

pub fn require_role(user: &CurrentUser, allowed_roles: &[&str], action: &str) -> Result<(), AppError> {
    if !allowed_roles.contains(&user.role.as_str()) {
        return Err(AppError::PermissionDenied {
            current_role: role_name(&user.role).to_string(),
            action: action.to_string(),
            required_roles: allowed_roles.iter().map(|r| role_name(r)).collect::<Vec<_>>().join("、"),
        });
    }
    Ok(())
}

pub fn generate_record_no(prefix: &str) -> String {
    let now = chrono::Local::now();
    format!("{}{}{:06}", prefix, now.format("%Y%m%d"), rand_suffix())
}

fn rand_suffix() -> u32 {
    use std::time::{SystemTime, UNIX_EPOCH};
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .subsec_nanos();
    (nanos % 1_000_000) as u32
}

pub fn new_id() -> String {
    Uuid::new_v4().to_string()
}

pub fn calculate_deadline(hours_from_now: i64) -> String {
    (Utc::now() + Duration::hours(hours_from_now)).format("%Y-%m-%d %H:%M:%S").to_string()
}

pub fn get_deadline_status(deadline: &Option<String>) -> String {
    let deadline = match deadline {
        Some(d) => d,
        None => return "normal".to_string(),
    };
    let deadline_dt = match NaiveDateTime::parse_from_str(deadline, "%Y-%m-%d %H:%M:%S") {
        Ok(dt) => dt,
        Err(_) => return "normal".to_string(),
    };
    let now = Utc::now().naive_utc();
    if deadline_dt <= now {
        "overdue".to_string()
    } else if (deadline_dt - now).num_hours() <= 24 {
        "approaching".to_string()
    } else {
        "normal".to_string()
    }
}

#[rocket::async_trait]
impl<'r> FromRequest<'r> for CurrentUser {
    type Error = AppError;

    async fn from_request(req: &'r Request<'_>) -> Outcome<Self, Self::Error> {
        let user_id = req.headers().get_one("X-User-Id");
        let user_role = req.headers().get_one("X-User-Role");
        let username = req.headers().get_one("X-Username");
        let real_name = req.headers().get_one("X-Real-Name");
        let kindergarten_id = req.headers().get_one("X-Kindergarten-Id");

        match (user_id, user_role, username, real_name) {
            (Some(id), Some(role), Some(uname), Some(rname)) => {
                if id.is_empty() || role.is_empty() {
                    return Outcome::Error((
                        Status::Unauthorized,
                        AppError::Unauthorized("用户信息缺失".to_string()),
                    ));
                }
                Outcome::Success(CurrentUser {
                    id: id.to_string(),
                    username: uname.to_string(),
                    real_name: rname.to_string(),
                    role: role.to_string(),
                    kindergarten_id: kindergarten_id.map(|s| s.to_string()),
                })
            }
            _ => Outcome::Error((
                Status::Unauthorized,
                AppError::Unauthorized("请先登录".to_string()),
            )),
        }
    }
}

pub fn stage() -> AdHoc {
    AdHoc::on_ignite("Auth Setup", |rocket| async {
        rocket.attach(HeaderFairing)
    })
}

pub struct HeaderFairing;

#[rocket::async_trait]
impl Fairing for HeaderFairing {
    fn info(&self) -> Info {
        Info {
            name: "CORS and Security Headers",
            kind: Kind::Response,
        }
    }

    async fn on_response<'r>(&self, _req: &'r Request<'_>, res: &mut rocket::Response<'r>) {
        res.set_raw_header("Access-Control-Allow-Origin", "http://localhost:3108");
        res.set_raw_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
        res.set_raw_header("Access-Control-Allow-Headers", "Content-Type, X-User-Id, X-User-Role, X-Username, X-Real-Name, X-Kindergarten-Id, Authorization");
        res.set_raw_header("Access-Control-Expose-Headers", "Content-Type, Authorization");
        res.set_raw_header("Access-Control-Allow-Credentials", "true");
        res.set_raw_header("X-Content-Type-Options", "nosniff");
        res.set_raw_header("X-Frame-Options", "DENY");
    }
}
