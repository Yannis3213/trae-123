use rocket::serde::json::Json;
use rocket::{post, State};
use std::sync::Mutex;

use crate::auth;
use crate::db;
use crate::models;

#[post("/<id>/submit")]
pub fn submit(
    user: auth::RegistrarUser,
    id: i64,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<models::Complaint>, (rocket::http::Status, String)> {
    let lock = conn.lock().expect("DB lock failed");

    let complaint = db::query_complaint_by_id(&lock, id)
        .ok_or((rocket::http::Status::NotFound, "Complaint not found".to_string()))?;

    if complaint.status != "draft" && complaint.status != "returned" {
        return Err((
            rocket::http::Status::BadRequest,
            format!("Cannot submit from status '{}'", complaint.status),
        ));
    }

    let handling = db::query_handling_by_complaint_id(&lock, id);
    let can_submit = handling.as_ref().map_or(false, |h| {
        h.complaint_type.is_some()
            && h.complaint_content.is_some()
            && h.occurrence_date.is_some()
            && h.store_name.is_some()
    });

    if !can_submit {
        return Err((
            rocket::http::Status::BadRequest,
            "Complaint handling must have complaint_type, complaint_content, occurrence_date, and store_name filled".to_string(),
        ));
    }

    let from_status = complaint.status.clone();
    db::update_complaint_status(&lock, id, "submitted");
    db::insert_audit_trail(
        &lock,
        id,
        user.0.id,
        "submit",
        Some(&from_status),
        Some("submitted"),
        None,
        None,
    );

    let updated = db::query_complaint_by_id(&lock, id).unwrap();
    Ok(Json(updated))
}

#[post("/<id>/process")]
pub fn process(
    user: auth::ReviewerUser,
    id: i64,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<models::Complaint>, (rocket::http::Status, String)> {
    let lock = conn.lock().expect("DB lock failed");

    let complaint = db::query_complaint_by_id(&lock, id)
        .ok_or((rocket::http::Status::NotFound, "Complaint not found".to_string()))?;

    if complaint.status != "submitted" {
        return Err((
            rocket::http::Status::BadRequest,
            format!("Cannot process from status '{}'", complaint.status),
        ));
    }

    db::update_complaint_status(&lock, id, "under_review");
    db::insert_audit_trail(
        &lock,
        id,
        user.0.id,
        "process",
        Some("submitted"),
        Some("under_review"),
        None,
        None,
    );

    let updated = db::query_complaint_by_id(&lock, id).unwrap();
    Ok(Json(updated))
}

#[post("/<id>/approve", data = "<req>")]
pub fn approve(
    user: auth::ReviewerUser,
    id: i64,
    req: Option<Json<models::WorkflowActionRequest>>,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<models::Complaint>, (rocket::http::Status, String)> {
    let lock = conn.lock().expect("DB lock failed");

    let complaint = db::query_complaint_by_id(&lock, id)
        .ok_or((rocket::http::Status::NotFound, "Complaint not found".to_string()))?;

    if complaint.status != "under_review" {
        return Err((
            rocket::http::Status::BadRequest,
            format!("Cannot approve from status '{}'", complaint.status),
        ));
    }

    let comp = db::query_compensation_by_complaint_id(&lock, id);
    let can_approve = comp.as_ref().map_or(false, |c| {
        c.compensation_type.is_some()
            && c.compensation_amount.is_some()
            && c.compensation_reason.is_some()
    });

    if !can_approve {
        return Err((
            rocket::http::Status::BadRequest,
            "Compensation registration must have compensation_type, compensation_amount, and compensation_reason filled".to_string(),
        ));
    }

    let opinion = req.as_ref().and_then(|r| r.opinion.clone());
    let audit_note = req.as_ref().and_then(|r| r.audit_note.clone());

    db::update_complaint_status(&lock, id, "reviewed");
    db::insert_audit_trail(
        &lock,
        id,
        user.0.id,
        "approve",
        Some("under_review"),
        Some("reviewed"),
        opinion.as_deref(),
        audit_note.as_deref(),
    );

    let updated = db::query_complaint_by_id(&lock, id).unwrap();
    Ok(Json(updated))
}

#[post("/<id>/reject", data = "<req>")]
pub fn reject(
    user: auth::ReviewerOrArchiverUser,
    id: i64,
    req: Option<Json<models::WorkflowActionRequest>>,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<models::Complaint>, (rocket::http::Status, String)> {
    let lock = conn.lock().expect("DB lock failed");

    let complaint = db::query_complaint_by_id(&lock, id)
        .ok_or((rocket::http::Status::NotFound, "Complaint not found".to_string()))?;

    if complaint.status != "under_review" && complaint.status != "under_archive" {
        return Err((
            rocket::http::Status::BadRequest,
            format!("Cannot reject from status '{}'", complaint.status),
        ));
    }

    let from_status = complaint.status.clone();
    let opinion = req.as_ref().and_then(|r| r.opinion.clone());
    let audit_note = req.as_ref().and_then(|r| r.audit_note.clone());

    db::update_complaint_status(&lock, id, "returned");
    db::insert_audit_trail(
        &lock,
        id,
        user.0.id,
        "reject",
        Some(&from_status),
        Some("returned"),
        opinion.as_deref(),
        audit_note.as_deref(),
    );

    let updated = db::query_complaint_by_id(&lock, id).unwrap();
    Ok(Json(updated))
}

#[post("/<id>/review")]
pub fn review(
    user: auth::ArchiverUser,
    id: i64,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<models::Complaint>, (rocket::http::Status, String)> {
    let lock = conn.lock().expect("DB lock failed");

    let complaint = db::query_complaint_by_id(&lock, id)
        .ok_or((rocket::http::Status::NotFound, "Complaint not found".to_string()))?;

    if complaint.status != "reviewed" {
        return Err((
            rocket::http::Status::BadRequest,
            format!("Cannot review from status '{}'", complaint.status),
        ));
    }

    db::update_complaint_status(&lock, id, "under_archive");
    db::insert_audit_trail(
        &lock,
        id,
        user.0.id,
        "review",
        Some("reviewed"),
        Some("under_archive"),
        None,
        None,
    );

    let updated = db::query_complaint_by_id(&lock, id).unwrap();
    Ok(Json(updated))
}

#[post("/<id>/archive", data = "<req>")]
pub fn archive(
    user: auth::ArchiverUser,
    id: i64,
    req: Option<Json<models::WorkflowActionRequest>>,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<models::Complaint>, (rocket::http::Status, String)> {
    let lock = conn.lock().expect("DB lock failed");

    let complaint = db::query_complaint_by_id(&lock, id)
        .ok_or((rocket::http::Status::NotFound, "Complaint not found".to_string()))?;

    if complaint.status != "under_archive" {
        return Err((
            rocket::http::Status::BadRequest,
            format!("Cannot archive from status '{}'", complaint.status),
        ));
    }

    let rv = db::query_return_visit_by_complaint_id(&lock, id);
    let can_archive = rv.as_ref().map_or(false, |r| {
        r.visit_method.is_some()
            && r.visit_result.is_some()
            && r.customer_satisfaction.is_some()
    });

    if !can_archive {
        return Err((
            rocket::http::Status::BadRequest,
            "Return visit closure must have visit_method, visit_result, and customer_satisfaction filled".to_string(),
        ));
    }

    let opinion = req.as_ref().and_then(|r| r.opinion.clone());
    let audit_note = req.as_ref().and_then(|r| r.audit_note.clone());

    db::update_complaint_status(&lock, id, "archived");
    db::insert_audit_trail(
        &lock,
        id,
        user.0.id,
        "archive",
        Some("under_archive"),
        Some("archived"),
        opinion.as_deref(),
        audit_note.as_deref(),
    );

    let updated = db::query_complaint_by_id(&lock, id).unwrap();
    Ok(Json(updated))
}
