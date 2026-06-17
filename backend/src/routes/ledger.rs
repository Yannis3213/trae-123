use rocket::serde::json::Json;
use rocket::State;
use rocket::http::Status;
use rocket::data::{Data, ToByteUnit};
use crate::db::DbPool;
use crate::models::*;
use crate::services::ledger_service;
use std::path::Path;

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

#[post("/api/import/batch?<source>&<batch_no>", data = "<file_data>")]
pub async fn batch_import(
    pool: &State<DbPool>,
    source: Option<String>,
    batch_no: Option<String>,
    file_data: Data<'_>,
) -> Result<Json<BatchImportResult>, (Status, String)> {
    let source = source.unwrap_or_else(|| "batch_import".to_string());
    let batch_no = batch_no.unwrap_or_else(|| ledger_service::generate_batch_no());
    let operator = "李顾问";
    let created_by = 1;

    let bytes = match file_data.open(10.megabytes()).into_bytes().await {
        Ok(b) => b,
        Err(e) => return Err((Status::BadRequest, format!("读取文件失败: {}", e))),
    };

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
