use crate::auth::{AppState, AuthUser};
use crate::error::AppError;
use crate::models::OrderAttachment;
use axum::body::Body;
use axum::extract::{Multipart, Path, State};
use axum::response::IntoResponse;
use axum::Json;
use chrono::Utc;

pub async fn upload_attachment(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(order_id): Path<i32>,
    mut multipart: Multipart,
) -> Result<Json<OrderAttachment>, AppError> {
    while let Some(field) = multipart.next_field().await.map_err(|e| {
        crate::error::AppError::Internal(format!("Failed to read multipart: {}", e))
    })? {
        let file_name = field
            .file_name()
            .unwrap_or("unknown")
            .to_string();
        let data = field.bytes().await.map_err(|e| {
            crate::error::AppError::Internal(format!("Failed to read file data: {}", e))
        })?;

        let now = Utc::now().to_rfc3339();
        let conn = state.db.lock().unwrap();

        conn.execute(
            "INSERT INTO order_attachments (order_id, file_name, file_content, uploaded_by, uploaded_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            rusqlite::params![order_id, file_name, &data[..], auth.user_id, now],
        )?;

        let id: i32 = conn.last_insert_rowid().try_into().unwrap_or(0);

        return Ok(Json(OrderAttachment {
            id,
            order_id,
            file_name,
            uploaded_by: Some(auth.user_id),
            uploaded_at: now,
        }));
    }

    Err(AppError::Validation("未提供文件".to_string()))
}

pub async fn list_attachments(
    State(state): State<AppState>,
    _auth: AuthUser,
    Path(order_id): Path<i32>,
) -> Result<Json<Vec<OrderAttachment>>, AppError> {
    let conn = state.db.lock().unwrap();

    let mut stmt = conn.prepare(
        "SELECT id, order_id, file_name, uploaded_by, uploaded_at FROM order_attachments WHERE order_id = ?1 ORDER BY uploaded_at ASC",
    )?;

    let attachments: Vec<OrderAttachment> = stmt
        .query_map([order_id], |row| {
            Ok(OrderAttachment {
                id: row.get(0)?,
                order_id: row.get(1)?,
                file_name: row.get(2)?,
                uploaded_by: row.get(3)?,
                uploaded_at: row.get(4)?,
            })
        })?
        .filter_map(|r| r.ok())
        .collect();

    Ok(Json(attachments))
}

pub async fn download_attachment(
    State(state): State<AppState>,
    _auth: AuthUser,
    Path(id): Path<i32>,
) -> Result<impl IntoResponse, AppError> {
    let conn = state.db.lock().unwrap();

    let result = conn.query_row(
        "SELECT file_name, file_content FROM order_attachments WHERE id = ?1",
        [id],
        |row| {
            let file_name: String = row.get(0)?;
            let file_content: Vec<u8> = row.get(1)?;
            Ok((file_name, file_content))
        },
    ).map_err(|_| AppError::NotFound)?;

    let (file_name, file_content) = result;

    let response = axum::http::Response::builder()
        .status(200)
        .header("Content-Type", "application/octet-stream")
        .header(
            "Content-Disposition",
            format!("attachment; filename=\"{}\"", file_name),
        )
        .body(Body::from(file_content))
        .unwrap();

    Ok(response)
}
