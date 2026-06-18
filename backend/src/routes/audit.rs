use rocket::serde::json::Json;
use rocket::{get, State};
use std::sync::Mutex;

use crate::auth;
use crate::db;
use crate::models;

#[get("/<id>/audit-trail")]
pub fn get_audit_trail(
    _user: auth::AuthUser,
    id: i64,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<Vec<models::AuditTrail>>, (rocket::http::Status, String)> {
    let lock = conn.lock().expect("DB lock failed");

    let _complaint = db::query_complaint_by_id(&lock, id)
        .ok_or((rocket::http::Status::NotFound, "Complaint not found".to_string()))?;

    let trail = db::query_audit_trail_by_complaint_id(&lock, id);
    Ok(Json(trail))
}
