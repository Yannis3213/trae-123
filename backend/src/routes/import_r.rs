use rocket::form::{Form, FromForm};
use rocket::fs::TempFile;
use rocket::serde::json::Json;
use rocket::{post, State};
use std::fs;
use std::io::{BufRead, BufReader};
use std::sync::Mutex;

use crate::auth;
use crate::db;
use crate::models;

#[derive(FromForm)]
pub struct ImportUploadForm<'f> {
    file: TempFile<'f>,
}

#[post("/upload", data = "<form>")]
pub async fn upload(
    user: auth::RegistrarUser,
    mut form: Form<ImportUploadForm<'_>>,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<serde_json::Value>, (rocket::http::Status, String)> {
    let file_name = form
        .file
        .name()
        .unwrap_or("import.csv")
        .to_string();

    let unique_name = format!("import_{}_{}", uuid::Uuid::new_v4(), file_name);
    let upload_dir = "data/uploads";
    let file_path = format!("{}/{}", upload_dir, unique_name);

    let dest = std::path::Path::new(&file_path);
    form.file
        .persist_to(dest)
        .await
        .map_err(|e| (rocket::http::Status::InternalServerError, format!("Failed to save file: {}", e)))?;

    let user_id = user.0.id;

    let lock = conn.lock().expect("DB lock failed");

    let batch_no = format!("BATCH-{}", chrono::Utc::now().format("%Y%m%d%H%M%S"));

    lock.execute(
        "INSERT INTO import_batches (batch_no, operator_id, source_file) VALUES (?1, ?2, ?3)",
        rusqlite::params![batch_no, user_id, file_name],
    )
    .map_err(|e| (rocket::http::Status::InternalServerError, e.to_string()))?;

    let batch_id = lock.last_insert_rowid();

    let file = fs::File::open(&file_path)
        .map_err(|e| (rocket::http::Status::InternalServerError, format!("Failed to open file: {}", e)))?;
    let reader = BufReader::new(file);

    let mut total_count: i64 = 0;
    let mut passed_count: i64 = 0;
    let mut failed_count: i64 = 0;
    let mut errors: Vec<serde_json::Value> = Vec::new();

    for (idx, line_result) in reader.lines().enumerate() {
        let line = match line_result {
            Ok(l) => l,
            Err(_) => continue,
        };

        if idx == 0 {
            continue;
        }

        total_count += 1;
        let row_number = (idx + 1) as i64;

        let fields: Vec<&str> = line.split(',').collect();
        if fields.len() < 2 {
            failed_count += 1;
            lock.execute(
                "INSERT INTO import_errors (batch_id, row_number, error_type, error_detail) VALUES (?1, ?2, 'missing', ?3)",
                rusqlite::params![batch_id, row_number, "Insufficient columns"],
            )
            .ok();
            errors.push(serde_json::json!({
                "row": row_number,
                "error_type": "missing",
                "detail": "Insufficient columns"
            }));
            continue;
        }

        let complaint_no = fields[0].trim().to_string();
        let title = fields[1].trim().to_string();

        if complaint_no.is_empty() {
            failed_count += 1;
            lock.execute(
                "INSERT INTO import_errors (batch_id, row_number, field_name, error_type, error_detail) VALUES (?1, ?2, 'complaint_no', 'missing', ?3)",
                rusqlite::params![batch_id, row_number, "complaint_no is empty"],
            )
            .ok();
            errors.push(serde_json::json!({
                "row": row_number,
                "error_type": "missing",
                "field": "complaint_no",
                "detail": "complaint_no is empty"
            }));
            continue;
        }

        if title.is_empty() {
            failed_count += 1;
            lock.execute(
                "INSERT INTO import_errors (batch_id, row_number, field_name, error_type, error_detail) VALUES (?1, ?2, 'title', 'missing', ?3)",
                rusqlite::params![batch_id, row_number, "title is empty"],
            )
            .ok();
            errors.push(serde_json::json!({
                "row": row_number,
                "error_type": "missing",
                "field": "title",
                "detail": "title is empty"
            }));
            continue;
        }

        let existing: i64 = lock
            .query_row(
                "SELECT COUNT(*) FROM complaints WHERE complaint_no = ?1",
                rusqlite::params![complaint_no],
                |row| row.get(0),
            )
            .unwrap_or(0);

        if existing > 0 {
            failed_count += 1;
            lock.execute(
                "INSERT INTO import_errors (batch_id, row_number, field_name, error_type, error_detail, original_value) VALUES (?1, ?2, 'complaint_no', 'duplicate', ?3, ?4)",
                rusqlite::params![batch_id, row_number, "complaint_no already exists", complaint_no],
            )
            .ok();
            errors.push(serde_json::json!({
                "row": row_number,
                "error_type": "duplicate",
                "field": "complaint_no",
                "detail": "complaint_no already exists",
                "original_value": complaint_no
            }));
            continue;
        }

        passed_count += 1;
    }

    lock.execute(
        "UPDATE import_batches SET total_count = ?1, passed_count = ?2, failed_count = ?3 WHERE id = ?4",
        rusqlite::params![total_count, passed_count, failed_count, batch_id],
    )
    .map_err(|e| (rocket::http::Status::InternalServerError, e.to_string()))?;

    Ok(Json(serde_json::json!({
        "batch_id": batch_id,
        "batch_no": batch_no,
        "total_count": total_count,
        "passed_count": passed_count,
        "failed_count": failed_count,
        "errors": errors
    })))
}

#[post("/confirm", data = "<req>")]
pub fn confirm(
    user: auth::RegistrarUser,
    req: Json<models::ImportConfirmRequest>,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<serde_json::Value>, (rocket::http::Status, String)> {
    let lock = conn.lock().expect("DB lock failed");

    let batch: Option<(String, i64, i64, String)> = lock
        .query_row(
            "SELECT batch_no, passed_count, operator_id, status FROM import_batches WHERE id = ?1",
            rusqlite::params![req.batch_id],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
        )
        .ok();

    let (batch_no, _passed_count, operator_id, status) = batch
        .ok_or((rocket::http::Status::NotFound, "Batch not found".to_string()))?;

    if status != "pending" {
        return Err((
            rocket::http::Status::BadRequest,
            format!("Batch status is '{}', not pending", status),
        ));
    }

    if operator_id != user.0.id {
        return Err((
            rocket::http::Status::Forbidden,
            "Only the batch creator can confirm".to_string(),
        ));
    }

    lock.execute(
        "UPDATE import_batches SET status = 'confirmed' WHERE id = ?1",
        rusqlite::params![req.batch_id],
    )
    .map_err(|e| (rocket::http::Status::InternalServerError, e.to_string()))?;

    Ok(Json(serde_json::json!({
        "success": true,
        "batch_id": req.batch_id,
        "batch_no": batch_no
    })))
}
