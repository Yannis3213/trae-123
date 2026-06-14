use crate::auth::AuthenticatedUser;
use crate::db::get_conn;
use crate::error::AppError;
use crate::models::StatsSummary;
use rocket::response::status;
use rocket::serde::json::Json;

#[get("/summary")]
pub fn summary(
    user: AuthenticatedUser,
) -> Result<Json<StatsSummary>, status::Custom<Json<crate::error::ErrorResponse>>> {
    let conn = get_conn();
    let conn = conn.lock().unwrap();

    let mut query = String::from(
        "SELECT status, COUNT(*) FROM seed_records WHERE 1=1"
    );

    let mut params: Vec<&dyn rusqlite::ToSql> = Vec::new();

    match user.user.role.as_str() {
        "REGISTER" => {
            query.push_str(" AND created_by = ?");
            params.push(&user.user.id);
        }
        "AUDIT" => {
            query.push_str(" AND status IN ('DRAFT', 'PENDING_AUDIT', 'REJECTED_AUDIT', 'PENDING_REVIEW', 'EXCEPTION')");
        }
        "REVIEW" => {
            query.push_str(" AND status IN ('PENDING_REVIEW', 'REJECTED_REVIEW', 'ARCHIVED', 'EXCEPTION')");
        }
        _ => {}
    }

    query.push_str(" GROUP BY status");

    let mut stmt = conn.prepare(&query)?;

    let rows = stmt.query_map(rusqlite::params_from_iter(params.iter()), |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
    })?;

    let mut counts: std::collections::HashMap<String, i64> = std::collections::HashMap::new();
    for row in rows {
        if let Ok((status, count)) = row {
            counts.insert(status, count);
        }
    }

    Ok(Json(StatsSummary {
        draft_count: *counts.get("DRAFT").unwrap_or(&0),
        pending_audit_count: *counts.get("PENDING_AUDIT").unwrap_or(&0),
        pending_review_count: *counts.get("PENDING_REVIEW").unwrap_or(&0),
        archived_count: *counts.get("ARCHIVED").unwrap_or(&0),
        exception_count: *counts.get("EXCEPTION").unwrap_or(&0),
        rejected_audit_count: *counts.get("REJECTED_AUDIT").unwrap_or(&0),
        rejected_review_count: *counts.get("REJECTED_REVIEW").unwrap_or(&0),
    }))
}
