use crate::auth::AuthenticatedUser;
use crate::db::get_conn;
use crate::error::AppError;
use crate::models::{AuditLog, ListResponse};
use rocket::response::status;
use rocket::serde::json::Json;

#[get("/?<user_id>&<action>&<resource_type>&<page>&<page_size>")]
pub fn logs(
    user: AuthenticatedUser,
    user_id: Option<i64>,
    action: Option<String>,
    resource_type: Option<String>,
    page: Option<i64>,
    page_size: Option<i64>,
) -> Result<Json<ListResponse<AuditLog>>, status::Custom<Json<crate::error::ErrorResponse>>> {
    if !matches!(user.user.role.as_str(), "AUDIT" | "REVIEW") {
        return Err(AppError::Permission("Only AUDIT or REVIEW can view audit logs".to_string()).into());
    }

    let conn = get_conn();
    let conn = conn.lock().unwrap();

    let page = page.unwrap_or(1);
    let page_size = page_size.unwrap_or(50);
    let offset = (page - 1) * page_size;

    let mut query = String::from(
        "SELECT id, user_id, user_role, action, resource_type, resource_id, old_value, new_value, ip_address, user_agent, created_at
         FROM audit_logs WHERE 1=1"
    );

    let mut params: Vec<&dyn rusqlite::ToSql> = Vec::new();

    if let Some(uid) = user_id {
        query.push_str(" AND user_id = ?");
        params.push(&uid);
    }
    if let Some(a) = &action {
        query.push_str(" AND action = ?");
        params.push(a);
    }
    if let Some(rt) = &resource_type {
        query.push_str(" AND resource_type = ?");
        params.push(rt);
    }

    query.push_str(" ORDER BY created_at DESC LIMIT ? OFFSET ?");

    let mut stmt = conn.prepare(&query)?;

    let mut param_refs: Vec<&dyn rusqlite::ToSql> = params.iter().map(|p| *p).collect();
    param_refs.push(&page_size);
    param_refs.push(&offset);

    let items: Vec<AuditLog> = stmt.query_map(rusqlite::params_from_iter(param_refs.iter()), |row| {
        let mut log = AuditLog {
            id: row.get(0)?,
            user_id: row.get(1)?,
            user_name: None,
            user_role: row.get(2)?,
            action: row.get(3)?,
            resource_type: row.get(4)?,
            resource_id: row.get(5)?,
            old_value: row.get(6)?,
            new_value: row.get(7)?,
            ip_address: row.get(8)?,
            user_agent: row.get(9)?,
            created_at: row.get(10)?,
        };
        log.user_name = crate::routes::seed_records::get_user_name(&conn, log.user_id);
        Ok(log)
    })?.filter_map(|r| r.ok()).collect();

    let mut count_query = String::from("SELECT COUNT(*) FROM audit_logs WHERE 1=1");
    let mut count_params: Vec<&dyn rusqlite::ToSql> = Vec::new();

    if let Some(uid) = user_id {
        count_query.push_str(" AND user_id = ?");
        count_params.push(&uid);
    }
    if let Some(a) = &action {
        count_query.push_str(" AND action = ?");
        count_params.push(a);
    }
    if let Some(rt) = &resource_type {
        count_query.push_str(" AND resource_type = ?");
        count_params.push(rt);
    }

    let total: i64 = conn.query_row(&count_query, rusqlite::params_from_iter(count_params.iter()), |row| row.get(0))?;

    Ok(Json(ListResponse { items, total }))
}
