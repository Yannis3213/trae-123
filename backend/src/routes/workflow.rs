use rocket::serde::json::Json;
use rocket::{post, State};
use std::sync::Mutex;

use crate::auth;
use crate::db;
use crate::models;

fn check_deadline(
    lock: &rusqlite::Connection,
    complaint: &models::Complaint,
    user_id: i64,
    action: &str,
) {
    if let Some(ref deadline) = complaint.deadline {
        let now = chrono::Utc::now().naive_utc();
        let deadline_date = chrono::NaiveDateTime::parse_from_str(
            &format!("{} 23:59:59", deadline),
            "%Y-%m-%d %H:%M:%S",
        );
        if let Ok(dl) = deadline_date {
            if now > dl {
                db::insert_audit_trail(
                    lock,
                    complaint.id,
                    user_id,
                    "overdue_action",
                    Some(&complaint.status),
                    None,
                    None,
                    Some(&format!("Action performed after deadline: {}", deadline)),
                );
            }
        }
    }
}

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

    if complaint.creator_id != user.0.id {
        db::insert_audit_trail(&lock, id, user.0.id, "submit_blocked", Some(&complaint.status), None, None, Some("Non-creator attempted to submit"));
        return Err((rocket::http::Status::Forbidden, "Only the creator can submit this complaint".to_string()));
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
    if let Some(reviewer) = db::query_first_user_by_role(&lock, "reviewer") {
        db::update_complaint_assignee(&lock, id, reviewer.id);
        db::insert_audit_trail(&lock, id, user.0.id, "assign", Some("submitted"), None, None, Some(&format!("Auto-assigned to reviewer: {} (ID:{})", reviewer.display_name, reviewer.id)));
    }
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

    if complaint.assignee_id != Some(user.0.id) && complaint.assignee_id.is_some() {
        db::insert_audit_trail(&lock, id, user.0.id, "process_blocked", Some(&complaint.status), None, None, Some(&format!("Non-assignee attempted to process: user_id={}", user.0.id)));
        return Err((rocket::http::Status::Forbidden, "You are not the assigned reviewer".to_string()));
    }

    check_deadline(&lock, &complaint, user.0.id, "process");

    db::update_complaint_status(&lock, id, "under_review");
    db::update_complaint_assignee(&lock, id, user.0.id);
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

    if complaint.assignee_id != Some(user.0.id) && complaint.assignee_id.is_some() {
        db::insert_audit_trail(&lock, id, user.0.id, "approve_blocked", Some(&complaint.status), None, None, Some(&format!("Non-assignee attempted to approve: user_id={}", user.0.id)));
        return Err((rocket::http::Status::Forbidden, "You are not the assigned reviewer".to_string()));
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

    check_deadline(&lock, &complaint, user.0.id, "approve");

    let opinion = req.as_ref().and_then(|r| r.opinion.clone());
    let audit_note = req.as_ref().and_then(|r| r.audit_note.clone());

    db::update_complaint_status(&lock, id, "reviewed");
    if let Some(archiver) = db::query_first_user_by_role(&lock, "archiver") {
        db::update_complaint_assignee(&lock, id, archiver.id);
        db::insert_audit_trail(&lock, id, user.0.id, "assign", Some("reviewed"), None, None, Some(&format!("Auto-assigned to archiver: {} (ID:{})", archiver.display_name, archiver.id)));
    }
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

    if complaint.assignee_id != Some(user.0.id) && complaint.assignee_id.is_some() {
        db::insert_audit_trail(&lock, id, user.0.id, "reject_blocked", Some(&complaint.status), None, None, Some(&format!("Non-assignee attempted to reject: user_id={}", user.0.id)));
        return Err((rocket::http::Status::Forbidden, "You are not the assigned user for this complaint".to_string()));
    }

    let from_status = complaint.status.clone();
    let opinion = req.as_ref().and_then(|r| r.opinion.clone());
    let audit_note = req.as_ref().and_then(|r| r.audit_note.clone());

    db::update_complaint_status(&lock, id, "returned");
    db::update_complaint_assignee(&lock, id, complaint.creator_id);
    db::insert_audit_trail(&lock, id, user.0.id, "assign", Some("returned"), None, None, Some(&format!("Reassigned to creator: ID:{}", complaint.creator_id)));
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

    if complaint.assignee_id != Some(user.0.id) && complaint.assignee_id.is_some() {
        db::insert_audit_trail(&lock, id, user.0.id, "review_blocked", Some(&complaint.status), None, None, Some(&format!("Non-assignee attempted to review: user_id={}", user.0.id)));
        return Err((rocket::http::Status::Forbidden, "You are not the assigned archiver".to_string()));
    }

    check_deadline(&lock, &complaint, user.0.id, "review");

    db::update_complaint_status(&lock, id, "under_archive");
    db::update_complaint_assignee(&lock, id, user.0.id);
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

    if complaint.assignee_id != Some(user.0.id) && complaint.assignee_id.is_some() {
        db::insert_audit_trail(&lock, id, user.0.id, "archive_blocked", Some(&complaint.status), None, None, Some(&format!("Non-assignee attempted to archive: user_id={}", user.0.id)));
        return Err((rocket::http::Status::Forbidden, "You are not the assigned archiver".to_string()));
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

    check_deadline(&lock, &complaint, user.0.id, "archive");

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
