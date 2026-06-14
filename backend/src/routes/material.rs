use rocket::serde::json::Json;
use rocket::State;

use crate::models::Claims;
use crate::db::Database;
use crate::errors::ApiError;
use crate::models::*;
use crate::services::MaterialService;

#[get("/api/materials?<status>&<role>&<batch_no>&<page>&<page_size>")]
pub fn list_materials(
    claims: Claims,
    db: &State<Database>,
    status: Option<String>,
    role: Option<String>,
    batch_no: Option<String>,
    page: Option<i64>,
    page_size: Option<i64>,
) -> Result<Json<PaginatedResponse<LitigationMaterial>>, ApiError> {
    let _ = role;
    let page = page.unwrap_or(1).max(1);
    let page_size = page_size.unwrap_or(20).min(100);
    let (items, total) = db.list_materials(
        status.as_deref(),
        claims.user_id,
        &claims.role,
        batch_no.as_deref(),
        page,
        page_size,
    )?;
    Ok(Json(PaginatedResponse {
        items,
        total,
        page,
        page_size,
    }))
}

#[get("/api/materials/<id>")]
pub fn get_material(
    claims: Claims,
    db: &State<Database>,
    id: i64,
) -> Result<Json<MaterialDetail>, ApiError> {
    let _ = claims;
    let material = db
        .get_material_by_id(id)?
        .ok_or_else(|| ApiError::general("材料单不存在"))?;
    let attachments = db.get_attachments(id)?;
    let evidence_list = db.get_evidence_list(id)?;
    let processing_records = db.get_processing_records(id)?;
    let audit_notes = db.get_audit_notes(id)?;
    let case_tracking = db.get_case_tracking(id)?;
    Ok(Json(MaterialDetail {
        material,
        attachments,
        evidence_list,
        processing_records,
        audit_notes,
        case_tracking,
    }))
}

#[post("/api/materials", format = "json", data = "<req>")]
pub fn create_material(
    claims: Claims,
    db: &State<Database>,
    req: Json<CreateMaterialRequest>,
) -> Result<Json<i64>, ApiError> {
    let id = MaterialService::create_material(
        db,
        claims.user_id,
        &claims.real_name,
        &claims.role,
        req.into_inner(),
    )?;
    Ok(Json(id))
}

#[post("/api/materials/batch-import", format = "json", data = "<req>")]
pub fn batch_import(
    claims: Claims,
    db: &State<Database>,
    req: Json<BatchImportRequest>,
) -> Result<Json<BatchImportResult>, ApiError> {
    let result = MaterialService::batch_import(
        db,
        claims.user_id,
        &claims.real_name,
        &claims.role,
        req.into_inner(),
    )?;
    Ok(Json(result))
}

#[post("/api/materials/batch-process", format = "json", data = "<req>")]
pub fn batch_process(
    claims: Claims,
    db: &State<Database>,
    req: Json<BatchProcessRequest>,
) -> Result<Json<BatchProcessResult>, ApiError> {
    let result = MaterialService::batch_process(
        db,
        claims.user_id,
        &claims.real_name,
        &claims.role,
        req.into_inner(),
    )?;
    Ok(Json(result))
}

#[put("/api/materials/<id>/assign", format = "json", data = "<req>")]
pub fn assign_material(
    claims: Claims,
    db: &State<Database>,
    id: i64,
    req: Json<AssignRequest>,
) -> Result<Json<()>, ApiError> {
    MaterialService::assign_material(
        db,
        claims.user_id,
        &claims.real_name,
        &claims.role,
        id,
        req.into_inner(),
    )?;
    Ok(Json(()))
}

#[put("/api/materials/<id>/transfer", format = "json", data = "<req>")]
pub fn transfer_material(
    claims: Claims,
    db: &State<Database>,
    id: i64,
    req: Json<TransferRequest>,
) -> Result<Json<()>, ApiError> {
    MaterialService::transfer_material(
        db,
        claims.user_id,
        &claims.real_name,
        &claims.role,
        id,
        req.into_inner(),
    )?;
    Ok(Json(()))
}

#[put("/api/materials/<id>/return", format = "json", data = "<req>")]
pub fn return_material(
    claims: Claims,
    db: &State<Database>,
    id: i64,
    req: Json<ReturnRequest>,
) -> Result<Json<()>, ApiError> {
    MaterialService::return_material(
        db,
        claims.user_id,
        &claims.real_name,
        &claims.role,
        id,
        req.into_inner(),
    )?;
    Ok(Json(()))
}

#[put("/api/materials/<id>/review", format = "json", data = "<req>")]
pub fn review_material(
    claims: Claims,
    db: &State<Database>,
    id: i64,
    req: Json<ReviewRequest>,
) -> Result<Json<()>, ApiError> {
    MaterialService::review_material(
        db,
        claims.user_id,
        &claims.real_name,
        &claims.role,
        id,
        req.into_inner(),
    )?;
    Ok(Json(()))
}

#[put("/api/materials/<id>/supplement", format = "json", data = "<req>")]
pub fn supplement_material(
    claims: Claims,
    db: &State<Database>,
    id: i64,
    req: Json<SupplementRequest>,
) -> Result<Json<()>, ApiError> {
    MaterialService::supplement_material(
        db,
        claims.user_id,
        &claims.real_name,
        &claims.role,
        id,
        req.into_inner(),
    )?;
    Ok(Json(()))
}

#[post("/api/materials/<id>/evidence", format = "json", data = "<req>")]
pub fn update_evidence(
    claims: Claims,
    db: &State<Database>,
    id: i64,
    req: Json<Vec<EvidenceItemRequest>>,
) -> Result<Json<()>, ApiError> {
    MaterialService::update_evidence_list(
        db,
        claims.user_id,
        &claims.real_name,
        &claims.role,
        id,
        req.into_inner(),
    )?;
    Ok(Json(()))
}

#[post("/api/materials/<id>/attachments", format = "json", data = "<req>")]
pub fn upload_attachment(
    claims: Claims,
    db: &State<Database>,
    id: i64,
    req: Json<UploadAttachmentRequest>,
) -> Result<Json<i64>, ApiError> {
    let aid = MaterialService::upload_attachment(
        db,
        claims.user_id,
        &claims.role,
        id,
        req.into_inner(),
    )?;
    Ok(Json(aid))
}

#[get("/api/materials/<id>/processing-records")]
pub fn get_processing_records(
    _claims: Claims,
    db: &State<Database>,
    id: i64,
) -> Result<Json<Vec<ProcessingRecord>>, ApiError> {
    let records = db.get_processing_records(id)?;
    Ok(Json(records))
}

#[get("/api/batch/audit-logs?<page>&<page_size>")]
pub fn list_batch_audit_logs(
    _claims: Claims,
    db: &State<Database>,
    page: Option<i64>,
    page_size: Option<i64>,
) -> Result<Json<PaginatedResponse<BatchAuditLog>>, ApiError> {
    let page = page.unwrap_or(1).max(1);
    let page_size = page_size.unwrap_or(20).min(100);
    let (items, total) = db.list_batch_audit_logs(page, page_size)?;
    Ok(Json(PaginatedResponse {
        items,
        total,
        page,
        page_size,
    }))
}

#[get("/api/failed-attempts?<resolved>&<page>&<page_size>")]
pub fn list_failed_attempts(
    _claims: Claims,
    db: &State<Database>,
    resolved: Option<bool>,
    page: Option<i64>,
    page_size: Option<i64>,
) -> Result<Json<PaginatedResponse<FailedAttempt>>, ApiError> {
    let page = page.unwrap_or(1).max(1);
    let page_size = page_size.unwrap_or(20).min(100);
    let (items, total) = db.list_failed_attempts(resolved, page, page_size)?;
    Ok(Json(PaginatedResponse {
        items,
        total,
        page,
        page_size,
    }))
}

#[post("/api/failed-attempts/<id>/retry")]
pub fn retry_failed_attempt(
    claims: Claims,
    db: &State<Database>,
    id: i64,
) -> Result<Json<()>, ApiError> {
    MaterialService::retry_failed_attempt(
        db,
        claims.user_id,
        &claims.real_name,
        &claims.role,
        id,
    )?;
    Ok(Json(()))
}
