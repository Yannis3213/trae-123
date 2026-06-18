use rocket::serde::json::Json;
use rocket::{get, post, put, State};
use std::sync::Mutex;

use crate::auth;
use crate::db;
use crate::models;

#[get("/?<status>&<assignee_id>&<batch_no>&<date_from>&<date_to>&<page>&<page_size>")]
pub fn list(
    user: auth::AuthUser,
    conn: &State<Mutex<rusqlite::Connection>>,
    status: Option<String>,
    assignee_id: Option<i64>,
    batch_no: Option<String>,
    date_from: Option<String>,
    date_to: Option<String>,
    page: Option<i64>,
    page_size: Option<i64>,
) -> Json<models::PaginatedResult<models::Complaint>> {
    let lock = conn.lock().expect("DB lock failed");
    let p = page.unwrap_or(1);
    let ps = page_size.unwrap_or(20);
    let offset = (p - 1) * ps;

    let mut where_clauses = vec!["1=1".to_string()];
    let mut param_values: Vec<Box<dyn rusqlite::types::ToSql>> = Vec::new();
    let mut param_idx = 1;

    if let Some(ref s) = status {
        where_clauses.push(format!("c.status = ?{}", param_idx));
        param_values.push(Box::new(s.clone()));
        param_idx += 1;
    }
    if let Some(aid) = assignee_id {
        where_clauses.push(format!("c.assignee_id = ?{}", param_idx));
        param_values.push(Box::new(aid));
        param_idx += 1;
    }
    if let Some(ref bn) = batch_no {
        where_clauses.push(format!("c.batch_no = ?{}", param_idx));
        param_values.push(Box::new(bn.clone()));
        param_idx += 1;
    }
    if let Some(ref df) = date_from {
        where_clauses.push(format!("c.created_at >= ?{}", param_idx));
        param_values.push(Box::new(df.clone()));
        param_idx += 1;
    }
    if let Some(ref dt) = date_to {
        where_clauses.push(format!("c.created_at <= ?{}", param_idx));
        param_values.push(Box::new(dt.clone()));
        param_idx += 1;
    }

    match user.0.role.as_str() {
        "registrar" => {
            where_clauses.push(format!("c.creator_id = ?{}", param_idx));
            param_values.push(Box::new(user.0.id));
            param_idx += 1;
        }
        "reviewer" => {
            where_clauses.push(format!("c.status IN (?{}, ?{}, ?{})", param_idx, param_idx + 1, param_idx + 2));
            param_values.push(Box::new("submitted".to_string()));
            param_values.push(Box::new("under_review".to_string()));
            param_values.push(Box::new("returned".to_string()));
            param_idx += 3;
        }
        _ => {}
    }

    let where_str = where_clauses.join(" AND ");

    let count_sql = format!("SELECT COUNT(*) FROM complaints c WHERE {}", where_str);
    let total: i64 = lock
        .query_row(&count_sql, rusqlite::params_from_iter(param_values.iter().map(|v| v.as_ref())), |row| row.get(0))
        .unwrap_or(0);

    let data_sql = format!(
        "SELECT c.id, c.complaint_no, c.title, c.status, c.assignee_id, c.creator_id, c.deadline, c.batch_no, c.source, c.created_at, c.updated_at, CASE WHEN c.deadline IS NOT NULL AND c.deadline < date('now') AND c.status != 'archived' THEN 1 ELSE 0 END as is_overdue FROM complaints c WHERE {} ORDER BY c.created_at DESC LIMIT ?{} OFFSET ?{}",
        where_str, param_idx, param_idx + 1
    );

    let mut all_params: Vec<Box<dyn rusqlite::types::ToSql>> = param_values;
    all_params.push(Box::new(ps));
    all_params.push(Box::new(offset));

    let mut stmt = lock.prepare(&data_sql).unwrap();
    let rows = stmt
        .query_map(rusqlite::params_from_iter(all_params.iter().map(|v| v.as_ref())), |row| {
            Ok(models::Complaint {
                id: row.get(0)?,
                complaint_no: row.get(1)?,
                title: row.get(2)?,
                status: row.get(3)?,
                assignee_id: row.get(4)?,
                creator_id: row.get(5)?,
                deadline: row.get(6)?,
                batch_no: row.get(7)?,
                source: row.get(8)?,
                created_at: row.get(9)?,
                updated_at: row.get(10)?,
                is_overdue: row.get::<_, i64>(11)? != 0,
            })
        })
        .unwrap();

    let items: Vec<models::Complaint> = rows.filter_map(|r| r.ok()).collect();

    Json(models::PaginatedResult {
        items,
        total,
        page: p,
        page_size: ps,
    })
}

#[post("/", data = "<req>")]
pub fn create(
    user: auth::RegistrarUser,
    req: Json<models::CreateComplaintRequest>,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<models::Complaint>, (rocket::http::Status, String)> {
    let lock = conn.lock().expect("DB lock failed");

    let complaint_no = format!("CP-{}", chrono::Utc::now().format("%Y%m%d%H%M%S"));

    let resolved_assignee_id = req.assignee_id.or_else(|| {
        db::query_first_user_by_role(&lock, "reviewer").map(|u| u.id)
    });

    lock.execute(
        "INSERT INTO complaints (complaint_no, title, status, assignee_id, creator_id, deadline, batch_no, source) VALUES (?1, ?2, 'draft', ?3, ?4, ?5, ?6, ?7)",
        rusqlite::params![
            complaint_no,
            req.title,
            resolved_assignee_id,
            user.0.id,
            req.deadline,
            req.batch_no,
            req.source,
        ],
    )
    .map_err(|e| (rocket::http::Status::InternalServerError, e.to_string()))?;

    let id = lock.last_insert_rowid();

    lock.execute(
        "INSERT INTO complaint_handling (complaint_id) VALUES (?1)",
        rusqlite::params![id],
    )
    .ok();

    lock.execute(
        "INSERT INTO compensation_registration (complaint_id) VALUES (?1)",
        rusqlite::params![id],
    )
    .ok();

    lock.execute(
        "INSERT INTO return_visit_closure (complaint_id) VALUES (?1)",
        rusqlite::params![id],
    )
    .ok();

    if let Some(aid) = resolved_assignee_id {
        db::update_complaint_assignee(&lock, id, aid);
    }

    let complaint = db::query_complaint_by_id(&lock, id)
        .ok_or((rocket::http::Status::InternalServerError, "Failed to fetch created complaint".to_string()))?;

    Ok(Json(complaint))
}

#[get("/<id>")]
pub fn get(
    user: auth::AuthUser,
    id: i64,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<models::ComplaintDetail>, (rocket::http::Status, String)> {
    let lock = conn.lock().expect("DB lock failed");

    let complaint = db::query_complaint_by_id(&lock, id)
        .ok_or((rocket::http::Status::NotFound, "Complaint not found".to_string()))?;

    match user.0.role.as_str() {
        "registrar" if complaint.creator_id != user.0.id => {
            return Err((rocket::http::Status::Forbidden, "You can only view your own complaints".to_string()));
        }
        "reviewer" if !["submitted", "under_review", "returned"].contains(&complaint.status.as_str()) => {
            return Err((rocket::http::Status::Forbidden, "You can only view submitted/under_review/returned complaints".to_string()));
        }
        _ => {}
    }

    let handling = db::query_handling_by_complaint_id(&lock, id);
    let compensation = db::query_compensation_by_complaint_id(&lock, id);
    let return_visit = db::query_return_visit_by_complaint_id(&lock, id);
    let attachments = db::query_attachments_by_complaint_id(&lock, id);

    Ok(Json(models::ComplaintDetail {
        complaint,
        handling,
        compensation,
        return_visit,
        attachments,
    }))
}

#[put("/<id>", data = "<req>")]
pub fn update(
    user: auth::AuthUser,
    id: i64,
    req: Json<models::UpdateComplaintRequest>,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<models::Complaint>, (rocket::http::Status, String)> {
    let lock = conn.lock().expect("DB lock failed");

    let complaint = db::query_complaint_by_id(&lock, id)
        .ok_or((rocket::http::Status::NotFound, "Complaint not found".to_string()))?;

    if complaint.status != "draft" && complaint.status != "returned" {
        return Err((
            rocket::http::Status::BadRequest,
            "Can only edit draft or returned complaints".to_string(),
        ));
    }

    if complaint.creator_id != user.0.id {
        return Err((
            rocket::http::Status::Forbidden,
            "Only the creator can edit this complaint".to_string(),
        ));
    }

    lock.execute(
        "UPDATE complaints SET title = COALESCE(?1, title), deadline = COALESCE(?2, deadline), batch_no = COALESCE(?3, batch_no), source = COALESCE(?4, source), assignee_id = COALESCE(?5, assignee_id), updated_at = datetime('now') WHERE id = ?6",
        rusqlite::params![
            req.title,
            req.deadline,
            req.batch_no,
            req.source,
            req.assignee_id,
            id,
        ],
    )
    .map_err(|e| (rocket::http::Status::InternalServerError, e.to_string()))?;

    let updated = db::query_complaint_by_id(&lock, id).unwrap();
    Ok(Json(updated))
}

#[put("/<id>/handling", data = "<req>")]
pub fn update_handling(
    user: auth::RegistrarUser,
    id: i64,
    req: Json<models::UpdateHandlingRequest>,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<models::ComplaintHandling>, (rocket::http::Status, String)> {
    let lock = conn.lock().expect("DB lock failed");

    let complaint = db::query_complaint_by_id(&lock, id)
        .ok_or((rocket::http::Status::NotFound, "Complaint not found".to_string()))?;

    if complaint.status != "draft" && complaint.status != "returned" {
        return Err((
            rocket::http::Status::BadRequest,
            "Can only edit handling for draft or returned complaints".to_string(),
        ));
    }

    if complaint.creator_id != user.0.id {
        db::insert_audit_trail(&lock, id, user.0.id, "update_handling_blocked", None, None, None, Some("Non-creator attempted to update handling"));
        return Err((
            rocket::http::Status::Forbidden,
            "Only the creator can update handling data".to_string(),
        ));
    }

    lock.execute(
        "UPDATE complaint_handling SET complaint_type = COALESCE(?1, complaint_type), complaint_content = COALESCE(?2, complaint_content), occurrence_date = COALESCE(?3, occurrence_date), store_name = COALESCE(?4, store_name), product_name = COALESCE(?5, product_name), customer_name = COALESCE(?6, customer_name), customer_contact = COALESCE(?7, customer_contact), handling_opinion = COALESCE(?8, handling_opinion), updated_at = datetime('now') WHERE complaint_id = ?9",
        rusqlite::params![
            req.complaint_type,
            req.complaint_content,
            req.occurrence_date,
            req.store_name,
            req.product_name,
            req.customer_name,
            req.customer_contact,
            req.handling_opinion,
            id,
        ],
    )
    .map_err(|e| (rocket::http::Status::InternalServerError, e.to_string()))?;

    db::insert_audit_trail(&lock, id, user.0.id, "update_handling", None, None, None, Some("Updated complaint handling data"));

    let handling = db::query_handling_by_complaint_id(&lock, id)
        .ok_or((rocket::http::Status::InternalServerError, "Failed to fetch handling".to_string()))?;

    Ok(Json(handling))
}

#[put("/<id>/compensation", data = "<req>")]
pub fn update_compensation(
    user: auth::ReviewerUser,
    id: i64,
    req: Json<models::UpdateCompensationRequest>,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<models::CompensationRegistration>, (rocket::http::Status, String)> {
    let lock = conn.lock().expect("DB lock failed");

    let complaint = db::query_complaint_by_id(&lock, id)
        .ok_or((rocket::http::Status::NotFound, "Complaint not found".to_string()))?;

    if complaint.status != "under_review" {
        db::insert_audit_trail(&lock, id, user.0.id, "update_compensation_blocked", Some(&complaint.status), None, None, Some("Attempted to update compensation on non-under_review complaint"));
        return Err((
            rocket::http::Status::Forbidden,
            "Can only update compensation for under_review complaints".to_string(),
        ));
    }

    if complaint.assignee_id != Some(user.0.id) {
        db::insert_audit_trail(&lock, id, user.0.id, "update_compensation_blocked", Some(&complaint.status), None, None, Some(&format!("Non-assignee attempted to update compensation: user_id={}", user.0.id)));
        return Err((
            rocket::http::Status::Forbidden,
            "You are not the assigned reviewer for this complaint".to_string(),
        ));
    }

    lock.execute(
        "UPDATE compensation_registration SET compensation_type = COALESCE(?1, compensation_type), compensation_amount = COALESCE(?2, compensation_amount), compensation_reason = COALESCE(?3, compensation_reason), approval_status = COALESCE(?4, approval_status), verifier = COALESCE(?5, verifier), verified_at = COALESCE(?6, verified_at), updated_at = datetime('now') WHERE complaint_id = ?7",
        rusqlite::params![
            req.compensation_type,
            req.compensation_amount,
            req.compensation_reason,
            req.approval_status,
            req.verifier,
            req.verified_at,
            id,
        ],
    )
    .map_err(|e| (rocket::http::Status::InternalServerError, e.to_string()))?;

    db::insert_audit_trail(&lock, id, user.0.id, "update_compensation", None, None, None, Some("Updated compensation registration data"));

    let comp = db::query_compensation_by_complaint_id(&lock, id)
        .ok_or((rocket::http::Status::InternalServerError, "Failed to fetch compensation".to_string()))?;

    Ok(Json(comp))
}

#[put("/<id>/return_visit", data = "<req>")]
pub fn update_return_visit(
    user: auth::ArchiverUser,
    id: i64,
    req: Json<models::UpdateReturnVisitRequest>,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<models::ReturnVisitClosure>, (rocket::http::Status, String)> {
    let lock = conn.lock().expect("DB lock failed");

    let complaint = db::query_complaint_by_id(&lock, id)
        .ok_or((rocket::http::Status::NotFound, "Complaint not found".to_string()))?;

    if complaint.status != "under_archive" {
        db::insert_audit_trail(&lock, id, user.0.id, "update_return_visit_blocked", Some(&complaint.status), None, None, Some("Attempted to update return visit on non-under_archive complaint"));
        return Err((
            rocket::http::Status::Forbidden,
            "Can only update return visit for under_archive complaints".to_string(),
        ));
    }

    if complaint.assignee_id != Some(user.0.id) {
        db::insert_audit_trail(&lock, id, user.0.id, "update_return_visit_blocked", Some(&complaint.status), None, None, Some(&format!("Non-assignee attempted to update return visit: user_id={}", user.0.id)));
        return Err((
            rocket::http::Status::Forbidden,
            "You are not the assigned archiver for this complaint".to_string(),
        ));
    }

    lock.execute(
        "UPDATE return_visit_closure SET visit_method = COALESCE(?1, visit_method), visit_result = COALESCE(?2, visit_result), customer_satisfaction = COALESCE(?3, customer_satisfaction), closure_evidence = COALESCE(?4, closure_evidence), visited_by = COALESCE(?5, visited_by), visited_at = COALESCE(?6, visited_at), updated_at = datetime('now') WHERE complaint_id = ?7",
        rusqlite::params![
            req.visit_method,
            req.visit_result,
            req.customer_satisfaction,
            req.closure_evidence,
            req.visited_by,
            req.visited_at,
            id,
        ],
    )
    .map_err(|e| (rocket::http::Status::InternalServerError, e.to_string()))?;

    db::insert_audit_trail(&lock, id, user.0.id, "update_return_visit", None, None, None, Some("Updated return visit closure data"));

    let rv = db::query_return_visit_by_complaint_id(&lock, id)
        .ok_or((rocket::http::Status::InternalServerError, "Failed to fetch return visit".to_string()))?;

    Ok(Json(rv))
}
