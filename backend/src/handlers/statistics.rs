use actix_web::{web, HttpResponse};
use std::collections::HashMap;
use chrono::Local;
use crate::db::AppState;
use crate::errors::AppError;
use crate::models::*;
use crate::auth::*;

pub async fn get_statistics(
    state: web::Data<AppState>,
    _auth_user: AuthUser,
) -> Result<HttpResponse, AppError> {
    let conn = state.db.lock().unwrap();
    let now = Local::now().naive_local();
    let warning_threshold = now + chrono::Duration::hours(24);

    let mut stmt = conn.prepare(
        "SELECT id, status, current_handler, due_time FROM return_orders"
    )?;

    let rows = stmt.query_map([], |row| {
        Ok((
            row.get::<_, i64>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, String>(2)?,
            row.get::<_, chrono::NaiveDateTime>(3)?,
        ))
    })?;

    let mut by_status: HashMap<String, i64> = HashMap::new();
    let mut by_role: HashMap<String, i64> = HashMap::new();
    let mut by_warning: HashMap<String, i64> = HashMap::new();

    by_status.insert("pending_assign".to_string(), 0);
    by_status.insert("assigned".to_string(), 0);
    by_status.insert("visited".to_string(), 0);

    by_role.insert("operations".to_string(), 0);
    by_role.insert("warehouse".to_string(), 0);
    by_role.insert("shop_owner".to_string(), 0);

    by_warning.insert("normal".to_string(), 0);
    by_warning.insert("warning".to_string(), 0);
    by_warning.insert("overdue".to_string(), 0);

    for row in rows {
        let (_, status, handler, due_time) = row?;

        *by_status.entry(status).or_insert(0) += 1;
        *by_role.entry(handler).or_insert(0) += 1;

        let level = if due_time < now {
            "overdue"
        } else if due_time < warning_threshold {
            "warning"
        } else {
            "normal"
        };
        *by_warning.entry(level.to_string()).or_insert(0) += 1;
    }

    Ok(HttpResponse::Ok().json(ApiResponse::success(StatisticsResponse {
        by_status,
        by_role,
        by_warning,
    })))
}
