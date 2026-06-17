use axum::{
    extract::{Path, State},
    Json,
};
use serde::Deserialize;
use crate::db::DbPool;
use crate::models::{Attachment, BusinessType};
use crate::utils::{ApiResponse, insert_processing_log};

#[derive(Debug, Deserialize)]
pub struct CreateAttachmentRequest {
    pub business_type: String,
    pub business_id: String,
    pub file_name: String,
    pub file_path: String,
    pub file_size: i64,
    pub uploaded_by: String,
}

pub async fn list_attachments(
    Path((business_type, business_id)): Path<(String, String)>,
    State(pool): State<DbPool>,
) -> Json<ApiResponse<Vec<Attachment>>> {
    let conn = pool.lock().await;

    let valid_type = BusinessType::from_str(&business_type);
    if valid_type.is_none() {
        return Json(ApiResponse::error(400, "无效的业务类型"));
    }

    let mut stmt = match conn.prepare(
        "SELECT id, business_type, business_id, file_name, file_path, file_size, uploaded_by, created_at FROM attachments WHERE business_type = ?1 AND business_id = ?2 ORDER BY created_at DESC"
    ) {
        Ok(s) => s,
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    let rows = match stmt.query_map([&business_type, &business_id], |row| {
        Ok(Attachment {
            id: row.get(0)?,
            business_type: row.get(1)?,
            business_id: row.get(2)?,
            file_name: row.get(3)?,
            file_path: row.get(4)?,
            file_size: row.get(5)?,
            uploaded_by: row.get(6)?,
            created_at: row.get(7)?,
        })
    }) {
        Ok(r) => r,
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    let mut attachments = Vec::new();
    for row in rows {
        match row {
            Ok(a) => attachments.push(a),
            Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
        }
    }

    Json(ApiResponse::success(attachments))
}

pub async fn create_attachment(
    State(pool): State<DbPool>,
    Json(req): Json<CreateAttachmentRequest>,
) -> Json<ApiResponse<Attachment>> {
    let conn = pool.lock().await;

    let valid_type = BusinessType::from_str(&req.business_type);
    if valid_type.is_none() {
        return Json(ApiResponse::error(400, "无效的业务类型"));
    }

    let attachment = Attachment::new(
        &req.business_type,
        &req.business_id,
        &req.file_name,
        &req.file_path,
        req.file_size,
        &req.uploaded_by,
    );

    if let Err(e) = conn.execute(
        "INSERT INTO attachments (id, business_type, business_id, file_name, file_path, file_size, uploaded_by, created_at) 
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        rusqlite::params![
            attachment.id, attachment.business_type, attachment.business_id,
            attachment.file_name, attachment.file_path, attachment.file_size,
            attachment.uploaded_by, attachment.created_at
        ],
    ) {
        return Json(ApiResponse::error(500, &format!("创建失败: {}", e)));
    }

    if let Err(e) = insert_processing_log(
        &conn,
        &req.business_type,
        &req.business_id,
        "上传附件",
        &req.uploaded_by,
        None,
        None,
        Some(&format!("上传附件: {}", req.file_name)),
    ) {
        return Json(ApiResponse::error(500, &format!("日志写入失败: {}", e)));
    }

    Json(ApiResponse::success(attachment))
}

pub async fn delete_attachment(
    Path(id): Path<String>,
    State(pool): State<DbPool>,
) -> Json<ApiResponse<()>> {
    let conn = pool.lock().await;

    let (business_type, business_id, file_name, uploaded_by) = match conn.query_row(
        "SELECT business_type, business_id, file_name, uploaded_by FROM attachments WHERE id = ?1",
        [&id],
        |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
            ))
        },
    ) {
        Ok(v) => v,
        Err(rusqlite::Error::QueryReturnedNoRows) => {
            return Json(ApiResponse::error(404, "附件不存在"));
        }
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    if let Err(e) = conn.execute(
        "DELETE FROM attachments WHERE id = ?1",
        [&id],
    ) {
        return Json(ApiResponse::error(500, &format!("删除失败: {}", e)));
    }

    if let Err(e) = insert_processing_log(
        &conn,
        &business_type,
        &business_id,
        "删除附件",
        &uploaded_by,
        None,
        None,
        Some(&format!("删除附件: {}", file_name)),
    ) {
        return Json(ApiResponse::error(500, &format!("日志写入失败: {}", e)));
    }

    Json(ApiResponse::success_msg("删除成功"))
}
