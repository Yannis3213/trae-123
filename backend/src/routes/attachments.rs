use rocket::form::{Form, FromForm};
use rocket::fs::TempFile;
use rocket::serde::json::Json;
use rocket::{delete, post, State};
use std::fs;
use std::path::Path;
use std::sync::Mutex;

use crate::auth;
use crate::db;
use crate::models;

#[derive(FromForm)]
pub struct UploadForm<'f> {
    file: TempFile<'f>,
    category: Option<String>,
}

#[post("/<id>/attachments", data = "<form>")]
pub async fn upload(
    user: auth::AuthUser,
    id: i64,
    mut form: Form<UploadForm<'_>>,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<models::Attachment>, (rocket::http::Status, String)> {
    {
        let lock = conn.lock().expect("DB lock failed");
        let complaint = db::query_complaint_by_id(&lock, id)
            .ok_or((rocket::http::Status::NotFound, "Complaint not found".to_string()))?;

        if complaint.status == "archived" {
            db::insert_audit_trail(&lock, id, user.0.id, "attachment_blocked", None, None, None, Some("Attempted to upload attachment to archived complaint"));
            return Err((rocket::http::Status::BadRequest, "Cannot upload attachments to archived complaints".to_string()));
        }
    }

    let file_name = form
        .file
        .name()
        .unwrap_or("unnamed")
        .to_string();

    let ext = Path::new(&file_name)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("bin")
        .to_string();

    let unique_name = format!("{}_{}", uuid::Uuid::new_v4(), file_name);
    let upload_dir = "data/uploads";
    let file_path = format!("{}/{}", upload_dir, unique_name);

    let dest = Path::new(&file_path);
    form.file
        .persist_to(dest)
        .await
        .map_err(|e| (rocket::http::Status::InternalServerError, format!("Failed to save file: {}", e)))?;

    let file_size = fs::metadata(&file_path).ok().and_then(|m| Some(m.len() as i64));

    let category = form.category.clone();
    let user_id = user.0.id;

    let lock = conn.lock().expect("DB lock failed");
    lock.execute(
        "INSERT INTO attachments (complaint_id, uploader_id, file_name, file_path, file_type, file_size, category) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        rusqlite::params![id, user_id, file_name, file_path, ext, file_size, category],
    )
    .map_err(|e| (rocket::http::Status::InternalServerError, e.to_string()))?;

    let attachment_id = lock.last_insert_rowid();

    let mut stmt = lock
        .prepare("SELECT id, complaint_id, uploader_id, file_name, file_path, file_type, file_size, category, created_at FROM attachments WHERE id = ?1")
        .unwrap();
    let attachment = stmt
        .query_row([attachment_id], |row| {
            Ok(models::Attachment {
                id: row.get(0)?,
                complaint_id: row.get(1)?,
                uploader_id: row.get(2)?,
                file_name: row.get(3)?,
                file_path: row.get(4)?,
                file_type: row.get(5)?,
                file_size: row.get(6)?,
                category: row.get(7)?,
                created_at: row.get(8)?,
            })
        })
        .map_err(|e| (rocket::http::Status::InternalServerError, e.to_string()))?;

    Ok(Json(attachment))
}

#[delete("/<id>/attachments/<attachment_id>")]
pub fn delete(
    user: auth::AuthUser,
    id: i64,
    attachment_id: i64,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<serde_json::Value>, (rocket::http::Status, String)> {
    let lock = conn.lock().expect("DB lock failed");

    let complaint = db::query_complaint_by_id(&lock, id)
        .ok_or((rocket::http::Status::NotFound, "Complaint not found".to_string()))?;

    if complaint.status == "archived" {
        db::insert_audit_trail(&lock, id, user.0.id, "attachment_blocked", None, None, None, Some("Attempted to delete attachment from archived complaint"));
        return Err((rocket::http::Status::BadRequest, "Cannot delete attachments from archived complaints".to_string()));
    }

    let mut stmt = lock
        .prepare("SELECT id, complaint_id, uploader_id, file_name, file_path, file_type, file_size, category, created_at FROM attachments WHERE id = ?1 AND complaint_id = ?2")
        .unwrap();
    let attachment: models::Attachment = stmt
        .query_row(rusqlite::params![attachment_id, id], |row| {
            Ok(models::Attachment {
                id: row.get(0)?,
                complaint_id: row.get(1)?,
                uploader_id: row.get(2)?,
                file_name: row.get(3)?,
                file_path: row.get(4)?,
                file_type: row.get(5)?,
                file_size: row.get(6)?,
                category: row.get(7)?,
                created_at: row.get(8)?,
            })
        })
        .map_err(|_| (rocket::http::Status::NotFound, "Attachment not found".to_string()))?;

    if fs::remove_file(&attachment.file_path).is_err() {}

    lock.execute(
        "DELETE FROM attachments WHERE id = ?1",
        rusqlite::params![attachment_id],
    )
    .map_err(|e| (rocket::http::Status::InternalServerError, e.to_string()))?;

    Ok(Json(serde_json::json!({"success": true})))
}
