use rocket::serde::json::Json;
use rocket::State;
use rocket::http::Status;
use rocket::form::{FromForm, Form};
use rocket::fs::TempFile;
use tokio::io::AsyncReadExt;
use crate::db::DbPool;
use crate::models::*;
use crate::services::ledger_service;

#[derive(FromForm)]
pub struct ImportForm<'r> {
    pub file: TempFile<'r>,
    pub source: Option<&'r str>,
    pub batch_no: Option<&'r str>,
}

#[get("/api/ledger?<page>&<page_size>&<batch_no>&<source>")]
pub async fn get_ledger(
    pool: &State<DbPool>,
    page: Option<i64>,
    page_size: Option<i64>,
    batch_no: Option<String>,
    source: Option<String>,
) -> Result<Json<PaginatedResponse<ImportBatch>>, (Status, String)> {
    let page = page.unwrap_or(1);
    let page_size = page_size.unwrap_or(10);

    match ledger_service::get_ledger_list(
        pool.inner(),
        page,
        page_size,
        batch_no.as_deref(),
        source.as_deref(),
    ).await {
        Ok(resp) => Ok(Json(resp)),
        Err(e) => Err((Status::InternalServerError, e.to_string())),
    }
}

#[get("/api/ledger/<batch_no>")]
pub async fn get_batch_detail(
    pool: &State<DbPool>,
    batch_no: String,
) -> Result<Json<serde_json::Value>, (Status, String)> {
    match ledger_service::get_batch_detail(pool.inner(), &batch_no).await {
        Ok(Some(detail)) => Ok(Json(detail)),
        Ok(None) => Err((Status::NotFound, "批次不存在".to_string())),
        Err(e) => Err((Status::InternalServerError, e.to_string())),
    }
}

#[post("/api/import/batch", format = "multipart/form-data", data = "<form>")]
pub async fn batch_import(
    pool: &State<DbPool>,
    mut form: Form<ImportForm<'_>>,
) -> Result<Json<BatchImportResult>, (Status, String)> {
    let source = form.source.unwrap_or("batch_import").to_string();
    let batch_no = form.batch_no
        .map(|s| s.to_string())
        .unwrap_or_else(|| ledger_service::generate_batch_no());
    let operator = "李顾问";
    let created_by = 1;

    let mut reader = form.file.open().await
        .map_err(|e| (Status::BadRequest, format!("读取文件失败: {}", e)))?;
    let max_size = 10 * 1024 * 1024; // 10MB
    let mut bytes: Vec<u8> = Vec::with_capacity(max_size);
    let bytes_read = reader.read_to_end(&mut bytes).await
        .map_err(|e| (Status::BadRequest, format!("读取文件失败: {}", e)))?;
    if bytes_read > max_size {
        return Err((Status::BadRequest, "文件超过大小限制(10MB)".to_string()));
    }

    let content = String::from_utf8_lossy(&bytes).to_string();

    let batch = match ledger_service::create_batch(pool.inner(), &batch_no, &source, operator).await {
        Ok(b) => b,
        Err(e) => return Err((Status::InternalServerError, e.to_string())),
    };

    match ledger_service::parse_csv_and_import(
        pool.inner(),
        &content,
        batch.id,
        &batch_no,
        &source,
        operator,
        created_by,
    ).await {
        Ok(result) => Ok(Json(result)),
        Err(e) => Err((Status::InternalServerError, e.to_string())),
    }
}
