use crate::auth::AuthenticatedUser;
use crate::db::get_conn;
use crate::error::AppError;
use crate::models::{Attachment, ListResponse};
use crate::utils::*;
use chrono::Utc;
use rocket::data::{Data, ToByteUnit};
use rocket::response::status;
use rocket::serde::json::Json;
use rusqlite::params;
use std::path::Path;
use uuid::Uuid;

#[post("/upload?<seed_record_id>&<evidence_type>", data = "<file>")]
pub async fn upload(
    user: AuthenticatedUser,
    seed_record_id: i64,
    evidence_type: String,
    file: Data<'_>,
) -> Result<Json<Attachment>, status::Custom<Json<crate::error::ErrorResponse>>> {
    if !["SEED_INPUT", "SURVIVAL_OBSERVATION", "BATCH_ARCHIVE"].contains(&evidence_type.as_str()) {
        return Err(AppError::Validation("Invalid evidence type".to_string()).into());
    }

    match (user.user.role.as_str(), evidence_type.as_str()) {
        ("REGISTER", "SEED_INPUT" | "SURVIVAL_OBSERVATION" | "BATCH_ARCHIVE") => {},
        ("POND_ADMIN", "SEED_INPUT") => {},
        ("WATER_ENGINEER", "SURVIVAL_OBSERVATION") => {},
        _ => return Err(AppError::Permission(format!("角色 {} 无权上传 {} 类型证据", user.user.role, evidence_type)).into()),
    }

    let conn = get_conn();
    let conn = conn.lock().unwrap();

    let record: Option<(i64, i64)> = conn.query_row(
        "SELECT id, version FROM seed_records WHERE id = ?1",
        [seed_record_id],
        |row| Ok((row.get(0)?, row.get(1)?)),
    ).ok();

    let (_, current_version) = match record {
        Some(r) => r,
        None => return Err(AppError::NotFound(format!("Seed record {} not found", seed_record_id)).into()),
    };

    let upload_dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("uploads");
    std::fs::create_dir_all(&upload_dir).map_err(|e| AppError::Internal(format!("Failed to create upload dir: {}", e)))?;

    let file_id = Uuid::new_v4().to_string();
    let file_name = format!("{}_{}", file_id, "evidence.bin");
    let file_path = upload_dir.join(&file_name);

    let bytes = file.open(100.mebibytes()).into_bytes().await
        .map_err(|e| AppError::Internal(format!("Failed to read file: {}", e)))?;
    
    let file_size = bytes.len() as i64;
    
    std::fs::write(&file_path, &bytes)
        .map_err(|e| AppError::Internal(format!("Failed to write file: {}", e)))?;

    let tx = conn.unchecked_transaction()?;

    tx.execute(
        "INSERT INTO attachments (seed_record_id, evidence_type, file_name, file_path, file_size, uploaded_by)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            seed_record_id,
            evidence_type,
            file_name,
            file_path.to_string_lossy().to_string(),
            file_size,
            user.user.id
        ],
    )?;

    let id = tx.last_insert_rowid();

    let rows_affected = tx.execute(
        "UPDATE seed_records SET version = version + 1, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?",
        params![user.user.id, Utc::now(), seed_record_id, current_version],
    )?;

    if rows_affected == 0 {
        return Err(AppError::VersionConflict(format!("记录 {} 版本冲突，请刷新后重试", seed_record_id)).into());
    }

    record_processing(
        &tx, seed_record_id, "UPLOAD_ATTACHMENT", None, None,
        user.user.id, &user.user.role, Some(&format!("上传{}证据", evidence_type))
    )?;

    record_audit(
        &tx, user.user.id, &user.user.role, "UPLOAD_ATTACHMENT",
        Some("attachment"), Some(id), None, Some(&format!("{}:{}", evidence_type, file_name))
    )?;

    tx.commit()?;

    let conn = get_conn();
    let conn = conn.lock().unwrap();

    let mut stmt = conn.prepare(
        "SELECT id, seed_record_id, evidence_type, file_name, file_path, file_size, uploaded_by, uploaded_at
         FROM attachments WHERE id = ?1"
    )?;

    let mut attachment: Attachment = stmt.query_row([id], |row| {
        Ok(Attachment {
            id: row.get(0)?,
            seed_record_id: row.get(1)?,
            evidence_type: row.get(2)?,
            file_name: row.get(3)?,
            file_path: row.get(4)?,
            file_size: row.get(5)?,
            uploaded_by: row.get(6)?,
            uploaded_by_name: None,
            uploaded_at: row.get(7)?,
        })
    })?;

    attachment.uploaded_by_name = get_user_name(&conn, attachment.uploaded_by);

    Ok(Json(attachment))
}

#[get("/<id>")]
pub fn get(
    user: AuthenticatedUser,
    id: i64,
) -> Result<Json<Attachment>, status::Custom<Json<crate::error::ErrorResponse>>> {
    let conn = get_conn();
    let conn = conn.lock().unwrap();

    let mut stmt = conn.prepare(
        "SELECT id, seed_record_id, evidence_type, file_name, file_path, file_size, uploaded_by, uploaded_at
         FROM attachments WHERE id = ?1"
    )?;

    let mut attachment: Attachment = stmt.query_row([id], |row| {
        Ok(Attachment {
            id: row.get(0)?,
            seed_record_id: row.get(1)?,
            evidence_type: row.get(2)?,
            file_name: row.get(3)?,
            file_path: row.get(4)?,
            file_size: row.get(5)?,
            uploaded_by: row.get(6)?,
            uploaded_by_name: None,
            uploaded_at: row.get(7)?,
        })
    }).map_err(|e| match e {
        rusqlite::Error::QueryReturnedNoRows => AppError::NotFound(format!("Attachment {} not found", id)),
        _ => AppError::Database(e),
    })?;

    attachment.uploaded_by_name = get_user_name(&conn, attachment.uploaded_by);

    Ok(Json(attachment))
}

#[get("/?<seed_record_id>")]
pub fn list(
    user: AuthenticatedUser,
    seed_record_id: Option<i64>,
) -> Result<Json<ListResponse<Attachment>>, status::Custom<Json<crate::error::ErrorResponse>>> {
    let conn = get_conn();
    let conn = conn.lock().unwrap();

    let mut query = String::from(
        "SELECT id, seed_record_id, evidence_type, file_name, file_path, file_size, uploaded_by, uploaded_at
         FROM attachments WHERE 1=1"
    );

    let mut params: Vec<&dyn rusqlite::ToSql> = Vec::new();

    if let Some(rid) = seed_record_id {
        query.push_str(" AND seed_record_id = ?");
        params.push(&rid);
    }

    query.push_str(" ORDER BY uploaded_at DESC");

    let mut stmt = conn.prepare(&query)?;

    let items: Vec<Attachment> = stmt.query_map(rusqlite::params_from_iter(params.iter()), |row| {
        let mut att = Attachment {
            id: row.get(0)?,
            seed_record_id: row.get(1)?,
            evidence_type: row.get(2)?,
            file_name: row.get(3)?,
            file_path: row.get(4)?,
            file_size: row.get(5)?,
            uploaded_by: row.get(6)?,
            uploaded_by_name: None,
            uploaded_at: row.get(7)?,
        };
        att.uploaded_by_name = get_user_name(&conn, att.uploaded_by);
        Ok(att)
    })?.filter_map(|r| r.ok()).collect();

    let total = items.len() as i64;

    Ok(Json(ListResponse { items, total }))
}
