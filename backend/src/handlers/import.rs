use actix_web::{web, HttpResponse, HttpRequest, Responder, HttpMessage};
use actix_multipart::Multipart;
use futures::TryStreamExt;
use std::env;
use std::fs;
use std::path::Path;
use uuid::Uuid;

use crate::models::*;
use crate::services::ImportService;
use crate::utils::{AppResult, Claims, DbPool};

async fn extract_claims(req: &HttpRequest) -> AppResult<Claims> {
    req.extensions()
        .get::<Claims>()
        .cloned()
        .ok_or_else(|| crate::utils::AppError::AuthenticationError("未授权访问".to_string()))
}

pub async fn batch_import(
    pool: web::Data<DbPool>,
    req: HttpRequest,
    mut payload: Multipart,
) -> AppResult<impl Responder> {
    let claims = extract_claims(&req).await?;

    let upload_path = env::var("UPLOAD_PATH").unwrap_or_else(|_| "../uploads".to_string());
    fs::create_dir_all(&upload_path)?;

    let mut file_path: Option<String> = None;
    let mut file_name: Option<String> = None;
    let mut source: Option<String> = None;

    while let Some(mut field) = payload.try_next().await? {
        let content_disposition = field.content_disposition();
        let field_name = content_disposition.get_name().unwrap_or("").to_string();

        if field_name == "file" {
            let fname = content_disposition
                .get_filename()
                .map(|f| f.to_string())
                .ok_or_else(|| crate::utils::AppError::BatchImportError("请选择上传文件".to_string()))?;

            let ext = Path::new(&fname)
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.to_lowercase())
                .unwrap_or_default();

            if !["csv", "xlsx", "xls"].contains(&ext.as_str()) {
                return Err(crate::utils::AppError::BatchImportError(
                    format!("不支持的文件格式: .{}，请上传 .csv 或 .xlsx 格式文件", ext)
                ).into());
            }

            let saved_name = format!("{}.{}", Uuid::new_v4(), ext);
            let saved_path = Path::new(&upload_path).join(&saved_name);
            let saved_path_str = saved_path.to_string_lossy().to_string();

            let mut f = fs::File::create(&saved_path)?;
            while let Some(chunk) = field.try_next().await? {
                use std::io::Write;
                f.write_all(&chunk)?;
            }

            file_path = Some(saved_path_str);
            file_name = Some(fname);
        } else if field_name == "source" {
            let mut source_value = String::new();
            while let Some(chunk) = field.try_next().await? {
                source_value.push_str(&String::from_utf8_lossy(&chunk));
            }
            source = Some(source_value);
        }
    }

    let file_path = file_path.ok_or_else(|| crate::utils::AppError::BatchImportError("请选择上传文件".to_string()))?;
    let file_name = file_name.ok_or_else(|| crate::utils::AppError::BatchImportError("文件名获取失败".to_string()))?;
    let source = source.unwrap_or_else(|| "批量导入".to_string());

    let result = ImportService::batch_import(pool.get_ref(), &file_path, &file_name, &source, &claims).await?;

    Ok(HttpResponse::Ok().json(ApiResponse::success(result)))
}

pub async fn get_batch_imports(
    pool: web::Data<DbPool>,
    req: HttpRequest,
) -> AppResult<impl Responder> {
    let claims = extract_claims(&req).await?;
    let result = ImportService::get_batch_imports(pool.get_ref(), &claims).await?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(result)))
}

pub async fn get_batch_import_result(
    pool: web::Data<DbPool>,
    req: HttpRequest,
    batch_id: web::Path<i64>,
) -> AppResult<impl Responder> {
    let claims = extract_claims(&req).await?;
    let result = ImportService::get_batch_import_result(pool.get_ref(), batch_id.into_inner(), &claims).await?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(result)))
}

pub fn import_routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/replenishment-orders")
            .route("/batch-import", web::post().to(batch_import))
            .route("/batch-imports", web::get().to(get_batch_imports))
            .route("/batch-imports/{id}", web::get().to(get_batch_import_result))
    );
}
