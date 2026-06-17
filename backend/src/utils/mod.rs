use chrono::{NaiveDateTime, Local, DateTime};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use crate::models::{Role, Status};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiResponse<T> {
    pub code: i32,
    pub message: String,
    pub data: Option<T>,
}

impl<T> ApiResponse<T> {
    pub fn success(data: T) -> Self {
        Self {
            code: 0,
            message: "ok".to_string(),
            data: Some(data),
        }
    }

    pub fn success_msg(message: &str) -> Self {
        Self {
            code: 0,
            message: message.to_string(),
            data: None,
        }
    }

    pub fn error(code: i32, message: &str) -> Self {
        Self {
            code,
            message: message.to_string(),
            data: None,
        }
    }
}

pub fn format_datetime(dt: &NaiveDateTime) -> String {
    dt.format("%Y-%m-%d %H:%M:%S").to_string()
}

pub fn now_str() -> String {
    Local::now().format("%Y-%m-%d %H:%M:%S").to_string()
}

pub fn parse_datetime(s: &str) -> Option<NaiveDateTime> {
    let formats = [
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%dT%H:%M:%S",
        "%Y-%m-%d %H:%M",
        "%Y-%m-%dT%H:%M",
        "%Y-%m-%d",
    ];
    for fmt in &formats {
        if let Ok(dt) = NaiveDateTime::parse_from_str(s, fmt) {
            return Some(dt);
        }
    }
    if let Ok(d) = chrono::NaiveDate::parse_from_str(s, "%Y-%m-%d") {
        return Some(d.and_hms_opt(0, 0, 0).unwrap());
    }
    None
}

pub fn normalize_datetime_str(s: &str) -> String {
    if let Some(dt) = parse_datetime(s) {
        format_datetime(&dt)
    } else {
        s.to_string()
    }
}

pub fn days_from_now(days: i64) -> String {
    let target = Local::now() + chrono::Duration::days(days);
    target.format("%Y-%m-%d %H:%M:%S").to_string()
}

pub fn is_overdue(datetime_str: &str) -> bool {
    if let Some(dt) = parse_datetime(datetime_str) {
        let now: DateTime<Local> = Local::now();
        let now_naive = now.naive_local();
        dt < now_naive
    } else {
        false
    }
}

pub fn is_approaching(datetime_str: &str, days_threshold: i64) -> bool {
    if let Some(dt) = parse_datetime(datetime_str) {
        let now: DateTime<Local> = Local::now();
        let now_naive = now.naive_local();
        let threshold = now_naive + chrono::Duration::days(days_threshold);
        dt < threshold && dt >= now_naive
    } else {
        false
    }
}

pub fn check_evidence_required(evidence_json: &Option<String>) -> Result<(), String> {
    match evidence_json {
        Some(e) if !e.is_empty() && e != "null" => Ok(()),
        _ => Err("缺证据".to_string()),
    }
}

pub fn validate_role_permission(user_role: &str, allowed_roles: &[Role]) -> Result<(), String> {
    let role = Role::from_str(user_role).ok_or_else(|| "越权".to_string())?;
    if allowed_roles.contains(&role) {
        Ok(())
    } else {
        Err("越权".to_string())
    }
}

pub fn check_status_transition(current: &str, expected: &Status) -> Result<(), String> {
    let expected_str = expected.to_str();
    if current == expected_str {
        Ok(())
    } else {
        Err("状态冲突".to_string())
    }
}

pub fn get_user_role(conn: &Connection, user_id: &str) -> Option<String> {
    conn.query_row(
        "SELECT role FROM users WHERE id = ?1",
        [user_id],
        |row| row.get::<_, String>(0),
    ).ok()
}

pub fn insert_processing_log(
    conn: &Connection,
    business_type: &str,
    business_id: &str,
    action: &str,
    operator_id: &str,
    old_status: Option<&str>,
    new_status: Option<&str>,
    remark: Option<&str>,
) -> rusqlite::Result<()> {
    let id = uuid::Uuid::new_v4().to_string();
    let created_at = now_str();
    conn.execute(
        "INSERT INTO processing_logs (id, business_type, business_id, action, operator_id, old_status, new_status, remark, created_at) 
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        rusqlite::params![
            id, business_type, business_id, action, operator_id,
            old_status, new_status, remark, created_at
        ],
    )?;
    Ok(())
}

pub fn insert_audit_note(
    conn: &Connection,
    business_type: &str,
    business_id: &str,
    note: &str,
    author_id: &str,
) -> rusqlite::Result<()> {
    let id = uuid::Uuid::new_v4().to_string();
    let created_at = now_str();
    conn.execute(
        "INSERT INTO audit_notes (id, business_type, business_id, note, author_id, created_at) 
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        rusqlite::params![id, business_type, business_id, note, author_id, created_at],
    )?;
    Ok(())
}

pub fn insert_anomaly_cause(
    conn: &Connection,
    business_type: &str,
    business_id: &str,
    cause_type: &str,
    description: &str,
    reporter_id: &str,
) -> rusqlite::Result<()> {
    let id = uuid::Uuid::new_v4().to_string();
    let created_at = now_str();
    conn.execute(
        "INSERT INTO anomaly_causes (id, business_type, business_id, cause_type, description, reporter_id, created_at) 
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        rusqlite::params![id, business_type, business_id, cause_type, description, reporter_id, created_at],
    )?;
    Ok(())
}

pub fn hash_password(password: &str) -> String {
    format!("hash_{}", password)
}
