use rocket::serde::json::Json;
use rocket::{State, http::Status};
use sqlx;

use crate::db::DbConn;
use crate::models::*;
use crate::services;
use crate::services::auth_guard::AuthUser;

#[get("/<receivable_id>?<page>&<page_size>")]
pub async fn get_audit_trail(
    db: &State<DbConn>,
    user: AuthUser,
    receivable_id: &str,
    page: Option<i32>,
    page_size: Option<i32>,
) -> Result<Json<PaginatedResponse<AuditTrail>>, Status> {
    let user_role = user.role;

    let receivable = sqlx::query_as::<_, Receivable>("SELECT * FROM receivables WHERE id = ?")
        .bind(receivable_id)
        .fetch_optional(db.inner().as_ref())
        .await
        .map_err(|e| {
            eprintln!("Error fetching receivable for audit: {}", e);
            Status::InternalServerError
        })?
        .ok_or(Status::NotFound)?;

    if let Some(status_enum) = ReceivableStatus::from_str(&receivable.status) {
        if !services::can_view_status(&user_role, &status_enum) {
            return Err(Status::Forbidden);
        }
    } else {
        return Err(Status::Forbidden);
    }

    let page = page.unwrap_or(1);
    let page_size = page_size.unwrap_or(20);
    let offset = (page - 1) * page_size;

    let total: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM audit_trails WHERE receivable_id = ?"
    )
    .bind(receivable_id)
    .fetch_one(db.inner().as_ref())
    .await
    .unwrap_or(0);

    let items = sqlx::query_as::<_, AuditTrail>(
        "SELECT * FROM audit_trails WHERE receivable_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?"
    )
    .bind(receivable_id)
    .bind(page_size)
    .bind(offset)
    .fetch_all(db.inner().as_ref())
    .await
    .map_err(|e| {
        eprintln!("Error fetching audit trail: {}", e);
        Status::InternalServerError
    })?;

    Ok(Json(PaginatedResponse {
        items,
        total,
        page,
        page_size,
    }))
}
