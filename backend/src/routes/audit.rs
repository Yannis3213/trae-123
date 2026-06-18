use rocket::serde::json::Json;
use rocket::State;
use rusqlite::{params, Row, ToSql};
use chrono::{DateTime, Utc};
use uuid::Uuid;
use crate::models::{AuditLog, AuditLogListResponse};
use super::tickets::DbState;

fn row_to_audit_log(row: &Row) -> Result<AuditLog, rusqlite::Error> {
    let id_str: String = row.get("id")?;
    let ticket_id_str: String = row.get("ticket_id")?;
    let created_at_str: String = row.get("created_at")?;

    Ok(AuditLog {
        id: Uuid::parse_str(&id_str).unwrap_or_default(),
        ticket_id: Uuid::parse_str(&ticket_id_str).unwrap_or_default(),
        ticket_no: row.get("ticket_no")?,
        operator: row.get("operator")?,
        operator_role: row.get("operator_role")?,
        action: row.get("action")?,
        from_status: row.get("from_status")?,
        to_status: row.get("to_status")?,
        failure_reason: row.get("failure_reason")?,
        remark: row.get("remark")?,
        correction_type: row.get("correction_type")?,
        version_from: row.get("version_from")?,
        version_to: row.get("version_to")?,
        created_at: DateTime::parse_from_rfc3339(&created_at_str)
            .map(|dt| dt.with_timezone(&Utc))
            .unwrap_or(Utc::now()),
    })
}

#[get("/audit?<ticket_id>&<page>&<page_size>")]
pub fn get_audit_logs(
    state: &State<DbState>,
    ticket_id: Option<String>,
    page: Option<u32>,
    page_size: Option<u32>,
) -> Json<AuditLogListResponse> {
    let conn = rusqlite::Connection::open(&state.db_path).unwrap();

    let page = page.unwrap_or(1);
    let page_size = page_size.unwrap_or(20);
    let offset = (page - 1) * page_size;

    let mut conditions: Vec<String> = Vec::new();
    let mut param_values: Vec<String> = Vec::new();

    if let Some(tid) = ticket_id {
        conditions.push("ticket_id = ?".to_string());
        param_values.push(tid);
    }

    let where_clause = if conditions.is_empty() {
        String::from("")
    } else {
        format!("WHERE {}", conditions.join(" AND "))
    };

    let count_sql = format!("SELECT COUNT(*) FROM audit_logs {}", where_clause);
    let params_refs: Vec<&dyn ToSql> = param_values.iter().map(|s| s as &dyn ToSql).collect();
    let total: i64 = conn.query_row(&count_sql, params_refs.as_slice(), |row| row.get(0))
        .unwrap_or(0);

    let sql = format!(
        "SELECT * FROM audit_logs {} ORDER BY created_at DESC LIMIT ? OFFSET ?",
        where_clause
    );
    let page_size_str = page_size.to_string();
    let offset_str = offset.to_string();
    param_values.push(page_size_str);
    param_values.push(offset_str);
    let params_refs2: Vec<&dyn ToSql> = param_values.iter().map(|s| s as &dyn ToSql).collect();

    let mut stmt = conn.prepare(&sql).unwrap();
    let log_iter = stmt.query_map(params_refs2.as_slice(), |row| row_to_audit_log(row)).unwrap();

    let logs: Vec<AuditLog> = log_iter.filter_map(|l| l.ok()).collect();

    Json(AuditLogListResponse {
        logs,
        total,
        page,
        page_size,
    })
}

#[get("/tickets/<ticket_id>/audit")]
pub fn get_ticket_audit_logs(
    state: &State<DbState>,
    ticket_id: &str,
) -> Json<Vec<AuditLog>> {
    let conn = rusqlite::Connection::open(&state.db_path).unwrap();

    let mut stmt = conn.prepare(
        "SELECT * FROM audit_logs WHERE ticket_id = ? ORDER BY created_at DESC",
    ).unwrap();

    let log_iter = stmt.query_map(params![ticket_id], |row| row_to_audit_log(row)).unwrap();
    let logs: Vec<AuditLog> = log_iter.filter_map(|l| l.ok()).collect();

    Json(logs)
}
