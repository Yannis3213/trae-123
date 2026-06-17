use poem::{web, Error, Result, Route, handler, EndpointExt};
use poem::http::StatusCode;
use std::sync::Arc;
use tokio::sync::Mutex;
use serde_json::json;
use crate::db::Database;
use crate::models::*;

pub type AppState = Arc<Mutex<Database>>;

fn db_err(e: rusqlite::Error) -> Error {
    Error::from_string(e.to_string(), StatusCode::INTERNAL_SERVER_ERROR)
}

#[handler]
async fn list_orders(
    db: web::Data<&AppState>,
    query: web::Query<ListQueryParams>,
) -> Result<web::Json<serde_json::Value>> {
    let db = db.lock().await;
    let q = OrderListQuery {
        status: query.status.clone(),
        batch_id: query.batch_id.clone(),
        keyword: query.keyword.clone(),
        page: query.page.unwrap_or(1),
        page_size: query.page_size.unwrap_or(20),
    };
    let list = db.list_orders(&q).map_err(db_err)?;
    let total = db.count_orders(&q).map_err(db_err)?;
    Ok(web::Json(json!({
        "list": list,
        "total": total,
        "page": q.page,
        "page_size": q.page_size,
    })))
}

#[handler]
async fn get_order_detail(
    db: web::Data<&AppState>,
    id: web::Path<String>,
) -> Result<web::Json<Option<OrderDetail>>> {
    let db = db.lock().await;
    let detail = db.get_order_detail(&id).map_err(db_err)?;
    Ok(web::Json(detail))
}

#[handler]
async fn update_order_status(
    db: web::Data<&AppState>,
    id: web::Path<String>,
    body: web::Json<StatusUpdateRequest>,
) -> Result<web::Json<Option<ProcessChangeOrder>>> {
    let db = db.lock().await;
    let order = db.update_status(&id, &body.0).map_err(db_err)?;
    Ok(web::Json(order))
}

#[handler]
async fn submit_correction(
    db: web::Data<&AppState>,
    id: web::Path<String>,
    body: web::Json<CorrectionRequest>,
) -> Result<web::Json<Option<OrderDetail>>> {
    let db = db.lock().await;
    let detail = db.submit_correction(&id, &body.0).map_err(db_err)?;
    Ok(web::Json(detail))
}

#[handler]
async fn list_batches(
    db: web::Data<&AppState>,
) -> Result<web::Json<Vec<Batch>>> {
    let db = db.lock().await;
    let batches = db.list_batches().map_err(db_err)?;
    Ok(web::Json(batches))
}

#[handler]
async fn get_batch_detail(
    db: web::Data<&AppState>,
    id: web::Path<String>,
) -> Result<web::Json<Option<BatchImportResult>>> {
    let db = db.lock().await;
    let batch = db.get_batch(&id).map_err(db_err)?;
    match batch {
        None => Ok(web::Json(None)),
        Some(batch) => {
            let statistics = db.get_batch_statistics(&id).map_err(db_err)?;
            let failed_orders = db.get_batch_failed_orders(&id).map_err(db_err)?;
            Ok(web::Json(Some(BatchImportResult {
                batch,
                statistics,
                failed_orders,
            })))
        }
    }
}

#[handler]
async fn list_attachments(
    db: web::Data<&AppState>,
    id: web::Path<String>,
) -> Result<web::Json<Vec<Attachment>>> {
    let db = db.lock().await;
    let attachments = db.list_attachments(&id).map_err(db_err)?;
    Ok(web::Json(attachments))
}

#[handler]
async fn list_audit_trails(
    db: web::Data<&AppState>,
    id: web::Path<String>,
) -> Result<web::Json<Vec<AuditTrail>>> {
    let db = db.lock().await;
    let trails = db.list_audit_trails(&id).map_err(db_err)?;
    Ok(web::Json(trails))
}

#[handler]
async fn list_field_differences(
    db: web::Data<&AppState>,
    id: web::Path<String>,
) -> Result<web::Json<Vec<FieldDifference>>> {
    let db = db.lock().await;
    let diffs = db.list_field_differences(&id).map_err(db_err)?;
    Ok(web::Json(diffs))
}

#[derive(Debug, serde::Deserialize)]
struct ListQueryParams {
    status: Option<String>,
    batch_id: Option<String>,
    keyword: Option<String>,
    page: Option<i64>,
    page_size: Option<i64>,
}

pub fn routes(db: AppState) -> Route {
    use poem::get;
    use poem::post;
    use poem::put;

    Route::new()
        .at("/orders", get(list_orders).data(db.clone()))
        .at("/orders/:id", get(get_order_detail).data(db.clone()))
        .at("/orders/:id/status", put(update_order_status).data(db.clone()))
        .at("/orders/:id/correction", post(submit_correction).data(db.clone()))
        .at("/orders/:id/attachments", get(list_attachments).data(db.clone()))
        .at("/orders/:id/audit-trails", get(list_audit_trails).data(db.clone()))
        .at("/orders/:id/field-differences", get(list_field_differences).data(db.clone()))
        .at("/batches", get(list_batches).data(db.clone()))
        .at("/batches/:id", get(get_batch_detail).data(db.clone()))
}
