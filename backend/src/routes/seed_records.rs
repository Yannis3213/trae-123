use crate::auth::AuthenticatedUser;
use crate::db::get_conn;
use crate::error::AppError;
use crate::models::*;
use crate::utils::*;
use chrono::Utc;
use rocket::response::status;
use rocket::serde::json::Json;
use rusqlite::{params, Transaction};
use std::collections::HashMap;
use uuid::Uuid;

fn generate_record_no() -> String {
    format!("MZ{}", chrono::Local::now().format("%Y%m%d%H%M%S"))
}

fn generate_batch_no() -> String {
    format!("IMP{}", chrono::Local::now().format("%Y%m%d%H%M%S"))
}

#[get("/?<status>&<pond_no>&<species>&<page>&<page_size>")]
pub fn list(
    user: AuthenticatedUser,
    status: Option<String>,
    pond_no: Option<String>,
    species: Option<String>,
    page: Option<i64>,
    page_size: Option<i64>,
) -> Result<Json<ListResponse<SeedRecord>>, status::Custom<Json<crate::error::ErrorResponse>>> {
    let conn = get_conn();
    let conn = conn.lock().unwrap();

    let page = page.unwrap_or(1);
    let page_size = page_size.unwrap_or(20);
    let offset = (page - 1) * page_size;

    let mut query = String::from(
        "SELECT id, record_no, pond_no, species, quantity, unit, seed_date, status, version,
                created_by, created_at, updated_by, updated_at, auditor_id, auditor_comment,
                reviewed_by, review_comment, archived_by, archived_at, exception_reason, reception_confirm_status
         FROM seed_records WHERE 1=1"
    );

    let mut params: Vec<&dyn rusqlite::ToSql> = Vec::new();

    match user.user.role.as_str() {
        "REGISTER" => {
            query.push_str(" AND created_by = ?");
            params.push(&user.user.id);
        }
        "AUDIT" => {
            query.push_str(" AND status IN ('DRAFT', 'PENDING_AUDIT', 'REJECTED_AUDIT', 'PENDING_REVIEW', 'EXCEPTION')");
        }
        "REVIEW" => {
            query.push_str(" AND status IN ('PENDING_REVIEW', 'REJECTED_REVIEW', 'ARCHIVED', 'EXCEPTION')");
        }
        "POND_ADMIN" | "WATER_ENGINEER" => {
        }
        _ => {
            query.push_str(" AND 1=0");
        }
    }

    if let Some(s) = &status {
        query.push_str(" AND status = ?");
        params.push(s);
    }
    if let Some(p) = &pond_no {
        query.push_str(" AND pond_no LIKE ?");
        params.push(p);
    }
    if let Some(sp) = &species {
        query.push_str(" AND species LIKE ?");
        params.push(sp);
    }

    query.push_str(" ORDER BY created_at DESC LIMIT ? OFFSET ?");

    let mut stmt = conn.prepare(&query)?;
    
    let mut param_refs: Vec<&dyn rusqlite::ToSql> = params.iter().map(|p| *p).collect();
    param_refs.push(&page_size);
    param_refs.push(&offset);

    let items: Vec<SeedRecord> = stmt.query_map(rusqlite::params_from_iter(param_refs.iter()), |row| {
        let mut r = SeedRecord {
            id: row.get(0)?,
            record_no: row.get(1)?,
            pond_no: row.get(2)?,
            species: row.get(3)?,
            quantity: row.get(4)?,
            unit: row.get(5)?,
            seed_date: row.get(6)?,
            status: row.get(7)?,
            version: row.get(8)?,
            created_by: row.get(9)?,
            created_by_name: None,
            created_at: row.get(10)?,
            updated_by: row.get(11)?,
            updated_by_name: None,
            updated_at: row.get(12)?,
            auditor_id: row.get(13)?,
            auditor_name: None,
            auditor_comment: row.get(14)?,
            reviewed_by: row.get(15)?,
            reviewer_name: None,
            review_comment: row.get(16)?,
            archived_by: row.get(17)?,
            archived_by_name: None,
            archived_at: row.get(18)?,
            exception_reason: row.get(19)?,
            reception_confirm_status: row.get(20)?,
            evidence_summary: None,
            attachments: None,
            processing_records: None,
            exception_reasons: None,
        };
        r.created_by_name = get_user_name(&conn, r.created_by);
        if let Some(uid) = r.updated_by {
            r.updated_by_name = get_user_name(&conn, uid);
        }
        if let Some(aid) = r.auditor_id {
            r.auditor_name = get_user_name(&conn, aid);
        }
        if let Some(rid) = r.reviewed_by {
            r.reviewer_name = get_user_name(&conn, rid);
        }
        if let Some(aid) = r.archived_by {
            r.archived_by_name = get_user_name(&conn, aid);
        }
        Ok(r)
    })?.filter_map(|r| r.ok()).collect();

    let mut count_query = String::from("SELECT COUNT(*) FROM seed_records WHERE 1=1");
    
    let mut count_params: Vec<&dyn rusqlite::ToSql> = Vec::new();
    match user.user.role.as_str() {
        "REGISTER" => {
            count_query.push_str(" AND created_by = ?");
            count_params.push(&user.user.id);
        }
        "AUDIT" => {
            count_query.push_str(" AND status IN ('DRAFT', 'PENDING_AUDIT', 'REJECTED_AUDIT', 'PENDING_REVIEW', 'EXCEPTION')");
        }
        "REVIEW" => {
            count_query.push_str(" AND status IN ('PENDING_REVIEW', 'REJECTED_REVIEW', 'ARCHIVED', 'EXCEPTION')");
        }
        "POND_ADMIN" | "WATER_ENGINEER" => {
        }
        _ => {
            count_query.push_str(" AND 1=0");
        }
    }

    if let Some(s) = &status {
        count_query.push_str(" AND status = ?");
        count_params.push(s);
    }
    if let Some(p) = &pond_no {
        count_query.push_str(" AND pond_no LIKE ?");
        count_params.push(p);
    }
    if let Some(sp) = &species {
        count_query.push_str(" AND species LIKE ?");
        count_params.push(sp);
    }

    let total: i64 = conn.query_row(&count_query, rusqlite::params_from_iter(count_params.iter()), |row| row.get(0))?;

    if !items.is_empty() {
        let record_ids: Vec<i64> = items.iter().map(|r| r.id).collect();
        let placeholders: Vec<String> = record_ids.iter().map(|_| "?".to_string()).collect();
        let ev_query = format!(
            "SELECT seed_record_id, evidence_type, COUNT(*) as cnt FROM attachments 
             WHERE seed_record_id IN ({}) GROUP BY seed_record_id, evidence_type",
            placeholders.join(", ")
        );

        let mut ev_stmt = conn.prepare(&ev_query)?;
        let ev_params: Vec<&dyn rusqlite::ToSql> = record_ids.iter().map(|id| id as &dyn rusqlite::ToSql).collect();
        let ev_rows = ev_stmt.query_map(rusqlite::params_from_iter(ev_params.iter()), |row| {
            Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?, row.get::<_, i64>(2)?))
        })?;

        let mut ev_map: std::collections::HashMap<i64, std::collections::HashMap<String, bool>> = std::collections::HashMap::new();
        for row in ev_rows {
            if let Ok((rid, etype, cnt)) = row {
                ev_map.entry(rid).or_insert_with(std::collections::HashMap::new).insert(etype, cnt > 0);
            }
        }

        for r in &mut items {
            let mut summary = std::collections::HashMap::new();
            summary.insert("SEED_INPUT".to_string(), false);
            summary.insert("SURVIVAL_OBSERVATION".to_string(), false);
            summary.insert("BATCH_ARCHIVE".to_string(), false);
            if let Some(ev) = ev_map.get(&r.id) {
                for (k, v) in ev {
                    summary.insert(k.clone(), *v);
                }
            }
            r.evidence_summary = Some(summary);
        }
    }

    Ok(Json(ListResponse { items, total }))
}

#[get("/<id>")]
pub fn get(
    user: AuthenticatedUser,
    id: i64,
) -> Result<Json<SeedRecord>, status::Custom<Json<crate::error::ErrorResponse>>> {
    let conn = get_conn();
    let conn = conn.lock().unwrap();

    let mut record = get_seed_record(&conn, id)?;

    match user.user.role.as_str() {
        "REGISTER" if record.created_by != user.user.id => {
            return Err(AppError::Permission("You can only view records you created".to_string()).into());
        }
        _ => {}
    }

    record.created_by_name = get_user_name(&conn, record.created_by);
    if let Some(uid) = record.updated_by {
        record.updated_by_name = get_user_name(&conn, uid);
    }
    if let Some(aid) = record.auditor_id {
        record.auditor_name = get_user_name(&conn, aid);
    }
    if let Some(rid) = record.reviewed_by {
        record.reviewer_name = get_user_name(&conn, rid);
    }
    if let Some(aid) = record.archived_by {
        record.archived_by_name = get_user_name(&conn, aid);
    }

    let mut att_stmt = conn.prepare(
        "SELECT id, seed_record_id, evidence_type, file_name, file_path, file_size, uploaded_by, uploaded_at 
         FROM attachments WHERE seed_record_id = ?1 ORDER BY uploaded_at DESC"
    )?;

    let attachments: Vec<Attachment> = att_stmt.query_map([id], |row| {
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

    record.attachments = Some(attachments);

    let mut pr_stmt = conn.prepare(
        "SELECT id, seed_record_id, action, from_status, to_status, operator_id, operator_role, comment, created_at 
         FROM processing_records WHERE seed_record_id = ?1 ORDER BY created_at DESC"
    )?;

    let processing_records: Vec<ProcessingRecord> = pr_stmt.query_map([id], |row| {
        let mut pr = ProcessingRecord {
            id: row.get(0)?,
            seed_record_id: row.get(1)?,
            action: row.get(2)?,
            from_status: row.get(3)?,
            to_status: row.get(4)?,
            operator_id: row.get(5)?,
            operator_name: None,
            operator_role: row.get(6)?,
            comment: row.get(7)?,
            created_at: row.get(8)?,
        };
        pr.operator_name = get_user_name(&conn, pr.operator_id);
        Ok(pr)
    })?.filter_map(|r| r.ok()).collect();

    record.processing_records = Some(processing_records);

    let mut er_stmt = conn.prepare(
        "SELECT id, seed_record_id, reason_type, description, required_action, responsible_role, resolved, resolved_by, resolved_at, created_at 
         FROM exception_reasons WHERE seed_record_id = ?1 ORDER BY created_at DESC"
    )?;

    let exception_reasons: Vec<ExceptionReason> = er_stmt.query_map([id], |row| {
        Ok(ExceptionReason {
            id: row.get(0)?,
            seed_record_id: row.get(1)?,
            reason_type: row.get(2)?,
            description: row.get(3)?,
            required_action: row.get(4)?,
            responsible_role: row.get(5)?,
            resolved: row.get(6)?,
            resolved_by: row.get(7)?,
            resolved_at: row.get(8)?,
            created_at: row.get(9)?,
        })
    })?.filter_map(|r| r.ok()).collect();

    record.exception_reasons = Some(exception_reasons);

    let mut ev_stmt = conn.prepare(
        "SELECT evidence_type, COUNT(*) as cnt FROM attachments WHERE seed_record_id = ?1 GROUP BY evidence_type"
    )?;

    let mut evidence_summary = std::collections::HashMap::new();
    for row in ev_stmt.query_map([id], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
    })? {
        if let Ok((k, v)) = row {
            evidence_summary.insert(k, v > 0);
        }
    }
    record.evidence_summary = Some(evidence_summary);

    Ok(Json(record))
}

#[post("/", format = "json", data = "<req>")]
pub fn create(
    user: AuthenticatedUser,
    req: Json<CreateSeedRecordRequest>,
) -> Result<Json<SeedRecord>, status::Custom<Json<crate::error::ErrorResponse>>> {
    if !matches!(user.user.role.as_str(), "REGISTER") {
        return Err(AppError::Permission("Only REGISTER role can create seed records".to_string()).into());
    }

    let conn = get_conn();
    let conn = conn.lock().unwrap();
    let tx = conn.unchecked_transaction()?;

    let record_no = generate_record_no();
    let unit = req.unit.clone().unwrap_or_else(|| "尾".to_string());

    tx.execute(
        "INSERT INTO seed_records (record_no, pond_no, species, quantity, unit, seed_date, status, version, created_by)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            record_no,
            req.pond_no,
            req.species,
            req.quantity,
            unit,
            req.seed_date,
            "DRAFT",
            1,
            user.user.id
        ],
    )?;

    let id = tx.last_insert_rowid();

    record_processing(&tx, id, "CREATE", None, Some("DRAFT"), user.user.id, &user.user.role, Some("创建苗种记录"))?;
    record_audit(&tx, user.user.id, &user.user.role, "CREATE_SEED_RECORD", Some("seed_record"), Some(id), None, Some(&format!("{}:{}", record_no, req.species)))?;

    tx.commit()?;

    let conn = get_conn();
    let conn = conn.lock().unwrap();
    let record = get_seed_record(&conn, id)?;

    Ok(Json(record))
}

#[put("/<id>", format = "json", data = "<req>")]
pub fn update(
    user: AuthenticatedUser,
    id: i64,
    req: Json<UpdateSeedRecordRequest>,
) -> Result<Json<SeedRecord>, status::Custom<Json<crate::error::ErrorResponse>>> {
    let conn = get_conn();
    let conn = conn.lock().unwrap();
    let record = get_seed_record(&conn, id)?;

    if !matches!(user.user.role.as_str(), "REGISTER") || record.created_by != user.user.id {
        return Err(AppError::Permission("Only the creator can update draft records".to_string()).into());
    }

    if !matches!(record.status.as_str(), "DRAFT" | "REJECTED_AUDIT") {
        return Err(AppError::StatusConflict(format!("Cannot update record in status {}", record.status)).into());
    }

    if record.version != req.version {
        return Err(AppError::VersionConflict(format!("Version mismatch: expected {}, got {}", record.version, req.version)).into());
    }

    let tx = conn.unchecked_transaction()?;
    let mut fields: Vec<String> = Vec::new();
    let mut params: Vec<&dyn rusqlite::ToSql> = Vec::new();

    if let Some(pond_no) = &req.pond_no {
        fields.push("pond_no = ?".to_string());
        params.push(pond_no);
    }
    if let Some(species) = &req.species {
        fields.push("species = ?".to_string());
        params.push(species);
    }
    if let Some(quantity) = &req.quantity {
        fields.push("quantity = ?".to_string());
        params.push(quantity);
    }
    if let Some(unit) = &req.unit {
        fields.push("unit = ?".to_string());
        params.push(unit);
    }
    if let Some(seed_date) = &req.seed_date {
        fields.push("seed_date = ?".to_string());
        params.push(seed_date);
    }

    fields.push("version = ?".to_string());
    let new_version = record.version + 1;
    params.push(&new_version);

    fields.push("updated_by = ?".to_string());
    params.push(&user.user.id);

    fields.push("updated_at = ?".to_string());
    let now = Utc::now();
    params.push(&now);

    let query = format!("UPDATE seed_records SET {} WHERE id = ?", fields.join(", "));
    params.push(&id);

    tx.execute(&query, rusqlite::params_from_iter(params.iter()))?;

    record_processing(&tx, id, "UPDATE", Some(&record.status), Some(&record.status), user.user.id, &user.user.role, Some("更新苗种记录"))?;
    record_audit(&tx, user.user.id, &user.user.role, "UPDATE_SEED_RECORD", Some("seed_record"), Some(id), Some(&record.status), Some(&record.status))?;

    tx.commit()?;

    let conn = get_conn();
    let conn = conn.lock().unwrap();
    let record = get_seed_record(&conn, id)?;

    Ok(Json(record))
}

#[post("/<id>/submit", format = "json", data = "<req>")]
pub fn submit(
    user: AuthenticatedUser,
    id: i64,
    req: Json<ProcessRequest>,
) -> Result<Json<SeedRecord>, status::Custom<Json<crate::error::ErrorResponse>>> {
    let conn = get_conn();
    let conn = conn.lock().unwrap();
    let record = get_seed_record(&conn, id)?;

    if !matches!(user.user.role.as_str(), "REGISTER") || record.created_by != user.user.id {
        return Err(AppError::Permission("Only the creator can submit records for audit".to_string()).into());
    }

    if !matches!(record.status.as_str(), "DRAFT" | "REJECTED_AUDIT") {
        return Err(AppError::StatusConflict(format!("Cannot submit record in status {}", record.status)).into());
    }

    if record.version != req.version {
        return Err(AppError::VersionConflict(format!("Version mismatch: expected {}, got {}", record.version, req.version)).into());
    }

    let missing_evidence = check_required_evidence(&conn, id, false)?;
    if !missing_evidence.is_empty() {
        let tx = conn.unchecked_transaction()?;
        for reason in &missing_evidence {
            record_exception(&tx, id, "MISSING_EVIDENCE", reason, Some("请补充相关证据"), Some("REGISTER"))?;
        }
        let rows_affected = tx.execute(
            "UPDATE seed_records SET status = 'EXCEPTION', exception_reason = ?, version = version + 1, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?",
            params![
                missing_evidence.join("; "),
                user.user.id,
                Utc::now(),
                id,
                record.version
            ],
        )?;
        if rows_affected == 0 {
            return Err(AppError::VersionConflict(format!("记录 {} 版本冲突，请刷新后重试", id)).into());
        }
        record_processing(&tx, id, "SUBMIT_FAILED", Some(&record.status), Some("EXCEPTION"), user.user.id, &user.user.role, Some(&format!("提交失败: {}", missing_evidence.join("; "))))?;
        tx.commit()?;

        let conn = get_conn();
        let conn = conn.lock().unwrap();
        let record = get_seed_record(&conn, id)?;
        return Err(AppError::MissingEvidence(format!("提交前需要补充证据: {}", missing_evidence.join("; "))).into());
    }

    let tx = conn.unchecked_transaction()?;

    let rows_affected = tx.execute(
        "UPDATE seed_records SET status = 'PENDING_AUDIT', version = version + 1, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?",
        params![user.user.id, Utc::now(), id, record.version],
    )?;
    if rows_affected == 0 {
        return Err(AppError::VersionConflict(format!("记录 {} 版本冲突，请刷新后重试", id)).into());
    }

    record_processing(&tx, id, "SUBMIT", Some(&record.status), Some("PENDING_AUDIT"), user.user.id, &user.user.role, req.comment.as_deref())?;
    record_audit(&tx, user.user.id, &user.user.role, "SUBMIT_SEED_RECORD", Some("seed_record"), Some(id), Some(&record.status), Some("PENDING_AUDIT"))?;

    tx.commit()?;

    let conn = get_conn();
    let conn = conn.lock().unwrap();
    let record = get_seed_record(&conn, id)?;

    Ok(Json(record))
}

#[post("/<id>/approve", format = "json", data = "<req>")]
pub fn approve(
    user: AuthenticatedUser,
    id: i64,
    req: Json<ProcessRequest>,
) -> Result<Json<SeedRecord>, status::Custom<Json<crate::error::ErrorResponse>>> {
    if !matches!(user.user.role.as_str(), "AUDIT") {
        return Err(AppError::Permission("Only AUDIT role can approve records".to_string()).into());
    }

    let conn = get_conn();
    let conn = conn.lock().unwrap();
    let record = get_seed_record(&conn, id)?;

    if !matches!(record.status.as_str(), "PENDING_AUDIT") {
        return Err(AppError::StatusConflict(format!("Cannot approve record in status {}", record.status)).into());
    }

    if record.version != req.version {
        return Err(AppError::VersionConflict(format!("Version mismatch: expected {}, got {}", record.version, req.version)).into());
    }

    let tx = conn.unchecked_transaction()?;

    let rows_affected = tx.execute(
        "UPDATE seed_records SET status = 'PENDING_REVIEW', version = version + 1, auditor_id = ?, auditor_comment = ?, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?",
        params![user.user.id, req.comment, user.user.id, Utc::now(), id, record.version],
    )?;
    if rows_affected == 0 {
        return Err(AppError::VersionConflict(format!("记录 {} 版本冲突，请刷新后重试", id)).into());
    }

    record_processing(&tx, id, "APPROVE", Some(&record.status), Some("PENDING_REVIEW"), user.user.id, &user.user.role, req.comment.as_deref())?;
    record_audit(&tx, user.user.id, &user.user.role, "APPROVE_SEED_RECORD", Some("seed_record"), Some(id), Some(&record.status), Some("PENDING_REVIEW"))?;

    tx.commit()?;

    let conn = get_conn();
    let conn = conn.lock().unwrap();
    let record = get_seed_record(&conn, id)?;

    Ok(Json(record))
}

#[post("/<id>/reject", format = "json", data = "<req>")]
pub fn reject(
    user: AuthenticatedUser,
    id: i64,
    req: Json<RejectRequest>,
) -> Result<Json<SeedRecord>, status::Custom<Json<crate::error::ErrorResponse>>> {
    if !matches!(user.user.role.as_str(), "AUDIT" | "REVIEW") {
        return Err(AppError::Permission("Only AUDIT or REVIEW role can reject records".to_string()).into());
    }

    let conn = get_conn();
    let conn = conn.lock().unwrap();
    let record = get_seed_record(&conn, id)?;

    let (from_status, to_status) = match (user.user.role.as_str(), record.status.as_str()) {
        ("AUDIT", "PENDING_AUDIT") => ("PENDING_AUDIT", "REJECTED_AUDIT"),
        ("REVIEW", "PENDING_REVIEW") => ("PENDING_REVIEW", "REJECTED_REVIEW"),
        _ => return Err(AppError::StatusConflict(format!("当前角色 {} 无法在状态 {} 下退回，状态冲突保留原值，需 {} 补正",
            user.user.role, record.status,
            match record.status.as_str() {
                "PENDING_AUDIT" => "苗种审核主管",
                "PENDING_REVIEW" => "基地复核负责人",
                "DRAFT" | "REJECTED_AUDIT" => "苗种登记员提交后才能退回",
                _ => "对应处理人"
            }
        )).into()),
    };

    if record.version != req.version {
        return Err(AppError::VersionConflict(format!("Version mismatch: expected {}, got {}", record.version, req.version)).into());
    }

    let tx = conn.unchecked_transaction()?;

    let rows_affected = match to_status {
        "REJECTED_AUDIT" => {
            tx.execute(
                "UPDATE seed_records SET status = 'REJECTED_AUDIT', version = version + 1, auditor_comment = ?, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?",
                params![req.comment, user.user.id, Utc::now(), id, record.version],
            )?
        }
        "REJECTED_REVIEW" => {
            tx.execute(
                "UPDATE seed_records SET status = 'REJECTED_REVIEW', version = version + 1, review_comment = ?, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?",
                params![req.comment, user.user.id, Utc::now(), id, record.version],
            )?
        }
        _ => unreachable!(),
    };
    if rows_affected == 0 {
        return Err(AppError::VersionConflict(format!("记录 {} 版本冲突，请刷新后重试", id)).into());
    }

    record_exception(&tx, id, "REJECTED", &format!("退回补正: {}", req.comment), Some("请根据审核意见修改后重新提交"), Some("REGISTER"))?;
    record_processing(&tx, id, "REJECT", Some(from_status), Some(to_status), user.user.id, &user.user.role, Some(&req.comment))?;
    record_audit(&tx, user.user.id, &user.user.role, "REJECT_SEED_RECORD", Some("seed_record"), Some(id), Some(from_status), Some(to_status))?;

    tx.commit()?;

    let conn = get_conn();
    let conn = conn.lock().unwrap();
    let record = get_seed_record(&conn, id)?;

    Ok(Json(record))
}

#[post("/<id>/review", format = "json", data = "<req>")]
pub fn review(
    user: AuthenticatedUser,
    id: i64,
    req: Json<ProcessRequest>,
) -> Result<Json<SeedRecord>, status::Custom<Json<crate::error::ErrorResponse>>> {
    if !matches!(user.user.role.as_str(), "REVIEW") {
        return Err(AppError::Permission("Only REVIEW role can review records".to_string()).into());
    }

    let conn = get_conn();
    let conn = conn.lock().unwrap();
    let record = get_seed_record(&conn, id)?;

    if !matches!(record.status.as_str(), "PENDING_REVIEW" | "REJECTED_REVIEW") {
        return Err(AppError::StatusConflict(format!("Cannot review record in status {}", record.status)).into());
    }

    if record.version != req.version {
        return Err(AppError::VersionConflict(format!("Version mismatch: expected {}, got {}", record.version, req.version)).into());
    }

    let water_processed = check_water_engineer_processed(&conn, id)?;
    if !water_processed {
        return Err(AppError::Permission("水质工程师尚未处理该记录，暂不能复核。需水质工程师先上传成活观察证据并确认".to_string()).into());
    }

    let missing_evidence = check_required_evidence(&conn, id, false)?;
    if !missing_evidence.is_empty() {
        let tx = conn.unchecked_transaction()?;
        for reason in &missing_evidence {
            record_exception(&tx, id, "MISSING_EVIDENCE", reason, Some("请补充相关证据"), Some("REGISTER"))?;
        }
        let rows_affected = tx.execute(
            "UPDATE seed_records SET status = 'EXCEPTION', exception_reason = ?, version = version + 1, reviewed_by = ?, review_comment = ?, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?",
            params![
                missing_evidence.join("; "),
                user.user.id,
                Some(&format!("复核发现缺证据: {}", missing_evidence.join("; "))),
                user.user.id,
                Utc::now(),
                id,
                record.version
            ],
        )?;
        if rows_affected == 0 {
            return Err(AppError::VersionConflict(format!("记录 {} 版本冲突，请刷新后重试", id)).into());
        }
        record_processing(&tx, id, "REVIEW_FAILED", Some(&record.status), Some("EXCEPTION"), user.user.id, &user.user.role, Some(&format!("复核失败: {}", missing_evidence.join("; "))))?;
        record_audit(&tx, user.user.id, &user.user.role, "REVIEW_FAILED", Some("seed_record"), Some(id), Some(&record.status), Some("EXCEPTION"))?;
        tx.commit()?;

        return Err(AppError::MissingEvidence(format!("复核发现缺证据: {}", missing_evidence.join("; "))).into());
    }

    let tx = conn.unchecked_transaction()?;

    let rows_affected = tx.execute(
        "UPDATE seed_records SET reviewed_by = ?, review_comment = ?, status = 'PENDING_REVIEW', version = version + 1, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?",
        params![user.user.id, req.comment, user.user.id, Utc::now(), id, record.version],
    )?;
    if rows_affected == 0 {
        return Err(AppError::VersionConflict(format!("记录 {} 版本冲突，请刷新后重试", id)).into());
    }

    record_processing(&tx, id, "REVIEW", Some(&record.status), Some("PENDING_REVIEW"), user.user.id, &user.user.role, req.comment.as_deref())?;
    record_audit(&tx, user.user.id, &user.user.role, "REVIEW_SEED_RECORD", Some("seed_record"), Some(id), Some(&record.status), Some("PENDING_REVIEW"))?;

    tx.commit()?;

    let conn = get_conn();
    let conn = conn.lock().unwrap();
    let record = get_seed_record(&conn, id)?;

    Ok(Json(record))
}

#[post("/<id>/archive", format = "json", data = "<req>")]
pub fn archive(
    user: AuthenticatedUser,
    id: i64,
    req: Json<ProcessRequest>,
) -> Result<Json<SeedRecord>, status::Custom<Json<crate::error::ErrorResponse>>> {
    if !matches!(user.user.role.as_str(), "REVIEW") {
        return Err(AppError::Permission("Only REVIEW role can archive records".to_string()).into());
    }

    let conn = get_conn();
    let conn = conn.lock().unwrap();
    let record = get_seed_record(&conn, id)?;

    if !matches!(record.status.as_str(), "PENDING_REVIEW") {
        return Err(AppError::StatusConflict(format!("Cannot archive record in status {}", record.status)).into());
    }

    if record.version != req.version {
        return Err(AppError::VersionConflict(format!("Version mismatch: expected {}, got {}", record.version, req.version)).into());
    }

    if record.reviewed_by.is_none() {
        return Err(AppError::StatusConflict("Record must be reviewed before archiving".to_string()).into());
    }

    let missing_evidence = check_required_evidence(&conn, id, true)?;
    if !missing_evidence.is_empty() {
        return Err(AppError::MissingEvidence(format!("归档前需要补充证据: {}", missing_evidence.join("; "))).into());
    }

    let tx = conn.unchecked_transaction()?;

    let rows_affected = tx.execute(
        "UPDATE seed_records SET status = 'ARCHIVED', version = version + 1, archived_by = ?, archived_at = ?, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?",
        params![user.user.id, Utc::now(), user.user.id, Utc::now(), id, record.version],
    )?;
    if rows_affected == 0 {
        return Err(AppError::VersionConflict(format!("记录 {} 版本冲突，请刷新后重试", id)).into());
    }

    record_processing(&tx, id, "ARCHIVE", Some(&record.status), Some("ARCHIVED"), user.user.id, &user.user.role, req.comment.as_deref())?;
    record_audit(&tx, user.user.id, &user.user.role, "ARCHIVE_SEED_RECORD", Some("seed_record"), Some(id), Some(&record.status), Some("ARCHIVED"))?;

    tx.execute("UPDATE exception_reasons SET resolved = 1, resolved_by = ?, resolved_at = ? WHERE seed_record_id = ?",
        params![user.user.id, Utc::now(), id])?;

    tx.commit()?;

    let conn = get_conn();
    let conn = conn.lock().unwrap();
    let record = get_seed_record(&conn, id)?;

    Ok(Json(record))
}

#[post("/batch-import", format = "json", data = "<req>")]
pub fn batch_import(
    user: AuthenticatedUser,
    req: Json<BatchImportRequest>,
) -> Result<Json<BatchImportResponse>, status::Custom<Json<crate::error::ErrorResponse>>> {
    if !matches!(user.user.role.as_str(), "REGISTER") {
        return Err(AppError::Permission("Only REGISTER role can batch import".to_string()).into());
    }

    let conn = get_conn();
    let conn = conn.lock().unwrap();
    let tx = conn.unchecked_transaction()?;

    let batch_no = generate_batch_no();
    let total_count = req.records.len() as i64;

    tx.execute(
        "INSERT INTO import_batches (batch_no, source, imported_by, total_count, success_count, failed_count)
         VALUES (?1, ?2, ?3, ?4, 0, 0)",
        params![batch_no, req.source, user.user.id, total_count],
    )?;

    let batch_id = tx.last_insert_rowid();
    let mut results = Vec::new();
    let mut success_count = 0;
    let mut failed_count = 0;

    for (idx, record) in req.records.iter().enumerate() {
        let line_no = record.line_number.unwrap_or(idx as i64 + 1);
        let record_no = record.record_no.clone().unwrap_or_else(|| generate_record_no());

        let data = serde_json::to_string(record).unwrap_or_default();

        let existing: i64 = tx.query_row(
            "SELECT COUNT(*) FROM seed_records WHERE record_no = ?1",
            [&record_no],
            |row| row.get(0)
        ).unwrap_or(0);

        if existing > 0 {
            tx.execute(
                "INSERT INTO import_records (batch_id, line_number, record_no, data, status, error_message, conflict_type)
                 VALUES (?1, ?2, ?3, ?4, 'FAILED', ?5, 'DUPLICATE_RECORD_NO')",
                params![batch_id, line_no, record_no, data, format!("记录编号 {} 已存在", record_no)],
            )?;

            results.push(BatchImportResult {
                line_number: Some(line_no),
                record_no: record_no.clone(),
                success: false,
                seed_record_id: None,
                error_message: Some(format!("记录编号 {} 已存在", record_no)),
                conflict_type: Some("DUPLICATE_RECORD_NO".to_string()),
            });
            failed_count += 1;
            continue;
        }

        let unit = record.unit.clone().unwrap_or_else(|| "尾".to_string());

        let result = tx.execute(
            "INSERT INTO seed_records (record_no, pond_no, species, quantity, unit, seed_date, status, version, created_by)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                record_no,
                record.pond_no,
                record.species,
                record.quantity,
                unit,
                record.seed_date,
                "DRAFT",
                1,
                user.user.id
            ],
        );

        match result {
            Ok(_) => {
                let seed_record_id = tx.last_insert_rowid();

                tx.execute(
                    "INSERT INTO import_records (batch_id, line_number, record_no, data, status, seed_record_id)
                     VALUES (?1, ?2, ?3, ?4, 'SUCCESS', ?5)",
                    params![batch_id, line_no, record_no, data, seed_record_id],
                )?;

                record_processing(&tx, seed_record_id, "BATCH_IMPORT", None, Some("DRAFT"), user.user.id, &user.user.role, Some("批量导入创建"))?;

                results.push(BatchImportResult {
                    line_number: Some(line_no),
                    record_no: record_no.clone(),
                    success: true,
                    seed_record_id: Some(seed_record_id),
                    error_message: None,
                    conflict_type: None,
                });
                success_count += 1;
            }
            Err(e) => {
                tx.execute(
                    "INSERT INTO import_records (batch_id, line_number, record_no, data, status, error_message, conflict_type)
                     VALUES (?1, ?2, ?3, ?4, 'FAILED', ?5, 'DATABASE_ERROR')",
                    params![batch_id, line_no, record_no, data, e.to_string()],
                )?;

                results.push(BatchImportResult {
                    line_number: Some(line_no),
                    record_no: record_no.clone(),
                    success: false,
                    seed_record_id: None,
                    error_message: Some(e.to_string()),
                    conflict_type: Some("DATABASE_ERROR".to_string()),
                });
                failed_count += 1;
            }
        }
    }

    tx.execute(
        "UPDATE import_batches SET success_count = ?1, failed_count = ?2 WHERE id = ?3",
        params![success_count, failed_count, batch_id],
    )?;

    record_audit(&tx, user.user.id, &user.user.role, "BATCH_IMPORT", Some("import_batch"), Some(batch_id), None, Some(&format!("{}: 成功{} 失败{}", batch_no, success_count, failed_count)))?;

    tx.commit()?;

    Ok(Json(BatchImportResponse {
        batch_no,
        total_count,
        success_count,
        failed_count,
        results,
    }))
}

#[post("/batch-process", format = "json", data = "<req>")]
pub fn batch_process(
    user: AuthenticatedUser,
    req: Json<BatchProcessRequest>,
) -> Result<Json<BatchProcessResponse>, status::Custom<Json<crate::error::ErrorResponse>>> {
    let conn = get_conn();
    let conn = conn.lock().unwrap();

    let mut results = Vec::new();
    let mut success_count = 0;
    let mut failed_count = 0;

    for item in &req.items {
        let result = process_single_record(&conn, item.id, item.version as i64, &req.action, req.comment.as_deref(), &user.user);
        let (record_no, success, error_code, error_message) = match result {
            Ok(r) => (r.record_no.clone(), true, None, None),
            Err(e) => {
                let error_code = match &e {
                    AppError::Permission(_) => Some("permission_denied".to_string()),
                    AppError::StatusConflict(_) => Some("status_conflict".to_string()),
                    AppError::VersionConflict(_) => Some("version_conflict".to_string()),
                    AppError::MissingEvidence(_) => Some("missing_evidence".to_string()),
                    AppError::NotFound(_) => Some("not_found".to_string()),
                    _ => Some("unknown_error".to_string()),
                };
                let conn2 = get_conn();
                let conn2 = conn2.lock().unwrap();
                let record_no = conn2.query_row(
                    "SELECT record_no FROM seed_records WHERE id = ?1",
                    [item.id],
                    |row| row.get::<_, String>(0)
                ).unwrap_or_else(|_| format!("Unknown-{}", item.id));
                (record_no, false, error_code, Some(e.to_string()))
            }
        };

        results.push(BatchProcessResult {
            record_id: item.id,
            record_no,
            success,
            error_code,
            error_message,
        });

        if success {
            success_count += 1;
        } else {
            failed_count += 1;
        }
    }

    {
        let tx = conn.unchecked_transaction()?;
        let mut success_records: Vec<String> = Vec::new();
        let mut fail_details: Vec<String> = Vec::new();
        for r in &results {
            if r.success {
                success_records.push(r.record_no.clone());
            } else {
                let error_code = r.error_code.as_deref().unwrap_or("unknown_error");
                let error_msg = r.error_message.as_deref().unwrap_or("");
                let detail = match error_code {
                    "version_conflict" => format!("\n- {}: version_conflict - {}", r.record_no, error_msg),
                    "status_conflict" => format!("\n- {}: status_conflict - {}，状态冲突保留原值", r.record_no, error_msg),
                    "permission_denied" => format!("\n- {}: permission_denied - {}", r.record_no, error_msg),
                    "missing_evidence" => format!("\n- {}: missing_evidence - {}", r.record_no, error_msg),
                    _ => format!("\n- {}: {} - {}", r.record_no, error_code, error_msg),
                };
                fail_details.push(detail);
            }
        }
        let success_str = if success_records.is_empty() {
            "无".to_string()
        } else {
            success_records.join("、")
        };
        let audit_msg = format!(
            "批量{}: 成功{}条({}) 失败{}条，失败详情:{}",
            req.action,
            success_count,
            success_str,
            failed_count,
            fail_details.join("")
        );
        record_audit(&tx, user.user.id, &user.user.role, "BATCH_PROCESS", Some("seed_record"), None, None, Some(&audit_msg))?;
        tx.commit()?;
    }

    Ok(Json(BatchProcessResponse {
        total_count: req.items.len() as i64,
        success_count,
        failed_count,
        results,
    }))
}

fn process_single_record(
    conn: &rusqlite::Connection,
    id: i64,
    request_version: i64,
    action: &str,
    comment: Option<&str>,
    user: &crate::models::User,
) -> Result<SeedRecord, AppError> {
    let record = get_seed_record(conn, id)?;

    if record.version != request_version {
        return Err(AppError::VersionConflict(format!("记录 {} 版本冲突：前端版本 {}, 后端最新版本 {}, 请刷新后重试", record.record_no, request_version, record.version)).into());
    }

    match action {
        "APPROVE" => {
            if !matches!(user.role.as_str(), "AUDIT") {
                return Err(AppError::Permission("仅苗种审核主管可审核".to_string()));
            }
            if !matches!(record.status.as_str(), "PENDING_AUDIT") {
                return Err(AppError::StatusConflict(format!("记录 {} 状态为 {}，无法审核，状态冲突保留原值", record.record_no, record.status)).into());
            }

            let tx = conn.unchecked_transaction()?;
            let new_version = record.version + 1;
            let updated = tx.execute(
                "UPDATE seed_records SET status = 'PENDING_REVIEW', version = ?, auditor_id = ?, auditor_comment = ?, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?",
                params![new_version, user.id, comment, user.id, Utc::now(), id, record.version],
            )?;
            if updated == 0 {
                return Err(AppError::VersionConflict(format!("记录 {} 版本冲突，请刷新后重试", record.record_no)).into());
            }
            record_processing(&tx, id, "BATCH_APPROVE", Some(&record.status), Some("PENDING_REVIEW"), user.id, &user.role, comment)?;
            record_audit(&tx, user.id, &user.role, "BATCH_APPROVE", Some("seed_record"), Some(id), Some(&record.status), Some("PENDING_REVIEW"))?;
            tx.commit()?;
        }
        "SUBMIT" => {
            if !matches!(user.role.as_str(), "REGISTER") || record.created_by != user.id {
                return Err(AppError::Permission("仅创建人可提交".to_string()));
            }
            if !matches!(record.status.as_str(), "DRAFT" | "REJECTED_AUDIT") {
                return Err(AppError::StatusConflict(format!("记录 {} 状态为 {}，无法提交，状态冲突保留原值", record.record_no, record.status)).into());
            }

            let missing = check_required_evidence(conn, id, false)?;
            if !missing.is_empty() {
                return Err(AppError::MissingEvidence(format!("记录 {} 缺证据: {}", record.record_no, missing.join("; "))).into());
            }

            let tx = conn.unchecked_transaction()?;
            let new_version = record.version + 1;
            let updated = tx.execute(
                "UPDATE seed_records SET status = 'PENDING_AUDIT', version = ?, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?",
                params![new_version, user.id, Utc::now(), id, record.version],
            )?;
            if updated == 0 {
                return Err(AppError::VersionConflict(format!("记录 {} 版本冲突，请刷新后重试", record.record_no)).into());
            }
            record_processing(&tx, id, "BATCH_SUBMIT", Some(&record.status), Some("PENDING_AUDIT"), user.id, &user.role, comment)?;
            record_audit(&tx, user.id, &user.role, "BATCH_SUBMIT", Some("seed_record"), Some(id), Some(&record.status), Some("PENDING_AUDIT"))?;
            tx.commit()?;
        }
        "ARCHIVE" => {
            if !matches!(user.role.as_str(), "REVIEW") {
                return Err(AppError::Permission("仅基地复核负责人可归档".to_string()));
            }
            if !matches!(record.status.as_str(), "PENDING_REVIEW") {
                return Err(AppError::StatusConflict(format!("记录 {} 状态为 {}，无法归档，状态冲突保留原值", record.record_no, record.status)).into());
            }
            if record.reviewed_by.is_none() {
                return Err(AppError::StatusConflict(format!("记录 {} 尚未复核，无法归档", record.record_no)).into());
            }

            let missing = check_required_evidence(conn, id, true)?;
            if !missing.is_empty() {
                return Err(AppError::MissingEvidence(format!("记录 {} 归档缺证据: {}", record.record_no, missing.join("; "))).into());
            }

            let tx = conn.unchecked_transaction()?;
            let new_version = record.version + 1;
            let updated = tx.execute(
                "UPDATE seed_records SET status = 'ARCHIVED', version = ?, archived_by = ?, archived_at = ?, updated_by = ?, updated_at = ? WHERE id = ? AND version = ?",
                params![new_version, user.id, Utc::now(), user.id, Utc::now(), id, record.version],
            )?;
            if updated == 0 {
                return Err(AppError::VersionConflict(format!("记录 {} 版本冲突，请刷新后重试", record.record_no)).into());
            }
            tx.execute("UPDATE exception_reasons SET resolved = 1, resolved_by = ?, resolved_at = ? WHERE seed_record_id = ?",
                params![user.id, Utc::now(), id])?;
            record_processing(&tx, id, "BATCH_ARCHIVE", Some(&record.status), Some("ARCHIVED"), user.id, &user.role, comment)?;
            record_audit(&tx, user.id, &user.role, "BATCH_ARCHIVE", Some("seed_record"), Some(id), Some(&record.status), Some("ARCHIVED"))?;
            tx.commit()?;
        }
        _ => return Err(AppError::Validation(format!("未知操作: {}", action)).into()),
    }

    get_seed_record(conn, id)
}

#[post("/batch-retry", format = "json", data = "<req>")]
pub fn batch_retry(
    user: AuthenticatedUser,
    req: Json<BatchRetryRequest>,
) -> Result<Json<BatchImportResponse>, status::Custom<Json<crate::error::ErrorResponse>>> {
    if !matches!(user.user.role.as_str(), "REGISTER") {
        return Err(AppError::Permission("Only REGISTER role can retry import".to_string()).into());
    }

    let conn = get_conn();
    let conn = conn.lock().unwrap();
    let tx = conn.unchecked_transaction()?;

    let batch_id: i64 = tx.query_row(
        "SELECT id FROM import_batches WHERE batch_no = ?1",
        [&req.batch_no],
        |row| row.get(0),
    ).map_err(|_| AppError::NotFound(format!("Batch {} not found", req.batch_no)))?;

    let mut query = String::from(
        "SELECT id, line_number, record_no, data FROM import_records WHERE batch_id = ?1 AND status = 'FAILED'"
    );

    let mut params: Vec<&dyn rusqlite::ToSql> = vec![&batch_id];

    if let Some(ids) = &req.import_record_ids {
        query.push_str(" AND id IN (");
        for (i, _) in ids.iter().enumerate() {
            if i > 0 {
                query.push_str(", ");
            }
            query.push_str("?");
        }
        query.push_str(")");
        for id in ids {
            params.push(id);
        }
    }

    let mut stmt = tx.prepare(&query)?;
    let import_records: Vec<(i64, Option<i64>, String, String)> = stmt.query_map(
        rusqlite::params_from_iter(params.iter()),
        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
    )?.filter_map(|r| r.ok()).collect();

    let mut results = Vec::new();
    let mut success_count = 0;
    let mut failed_count = 0;

    for (import_id, line_no, record_no, data) in import_records {
        let import_record: BatchImportRecord = serde_json::from_str(&data)
            .map_err(|e| AppError::Validation(format!("Invalid import data: {}", e)))?;

        let existing: i64 = tx.query_row(
            "SELECT COUNT(*) FROM seed_records WHERE record_no = ?1",
            [&record_no],
            |row| row.get(0)
        ).unwrap_or(0);

        if existing > 0 {
            tx.execute(
                "UPDATE import_records SET status = 'RETRIED', error_message = ?1, conflict_type = 'DUPLICATE_RECORD_NO' WHERE id = ?2",
                params![format!("记录编号 {} 已存在", record_no), import_id],
            )?;

            results.push(BatchImportResult {
                line_number: line_no,
                record_no: record_no.clone(),
                success: false,
                seed_record_id: None,
                error_message: Some(format!("记录编号 {} 已存在", record_no)),
                conflict_type: Some("DUPLICATE_RECORD_NO".to_string()),
            });
            failed_count += 1;
            continue;
        }

        let unit = import_record.unit.clone().unwrap_or_else(|| "尾".to_string());

        let result = tx.execute(
            "INSERT INTO seed_records (record_no, pond_no, species, quantity, unit, seed_date, status, version, created_by)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                record_no,
                import_record.pond_no,
                import_record.species,
                import_record.quantity,
                unit,
                import_record.seed_date,
                "DRAFT",
                1,
                user.user.id
            ],
        );

        match result {
            Ok(_) => {
                let seed_record_id = tx.last_insert_rowid();

                tx.execute(
                    "UPDATE import_records SET status = 'RETRIED', seed_record_id = ?1, error_message = NULL, conflict_type = NULL WHERE id = ?2",
                    params![seed_record_id, import_id],
                )?;

                record_processing(&tx, seed_record_id, "BATCH_RETRY_IMPORT", None, Some("DRAFT"), user.user.id, &user.user.role, Some("重试批量导入创建"))?;

                results.push(BatchImportResult {
                    line_number: line_no,
                    record_no: record_no.clone(),
                    success: true,
                    seed_record_id: Some(seed_record_id),
                    error_message: None,
                    conflict_type: None,
                });
                success_count += 1;
            }
            Err(e) => {
                tx.execute(
                    "UPDATE import_records SET status = 'RETRIED', error_message = ?1 WHERE id = ?2",
                    params![e.to_string(), import_id],
                )?;

                results.push(BatchImportResult {
                    line_number: line_no,
                    record_no: record_no.clone(),
                    success: false,
                    seed_record_id: None,
                    error_message: Some(e.to_string()),
                    conflict_type: Some("DATABASE_ERROR".to_string()),
                });
                failed_count += 1;
            }
        }
    }

    tx.execute(
        "UPDATE import_batches SET success_count = success_count + ?1, failed_count = failed_count - ?1 + ?2 WHERE id = ?3",
        params![success_count, failed_count, batch_id],
    )?;

    let mut success_records: Vec<String> = Vec::new();
    let mut retry_details: Vec<String> = Vec::new();
    for r in &results {
        if r.success {
            success_records.push(r.record_no.clone());
        } else {
            let conflict_type = r.conflict_type.as_deref().unwrap_or("unknown");
            let error_msg = r.error_message.as_deref().unwrap_or("");
            let detail = match conflict_type {
                "DUPLICATE_RECORD_NO" => format!("\n- 行{} {}: duplicate_conflict - {}", r.line_number.unwrap_or(0), r.record_no, error_msg),
                "DATABASE_ERROR" => format!("\n- 行{} {}: database_error - {}", r.line_number.unwrap_or(0), r.record_no, error_msg),
                _ => format!("\n- 行{} {}: {} - {}", r.line_number.unwrap_or(0), r.record_no, conflict_type, error_msg),
            };
            retry_details.push(detail);
        }
    }

    let success_str = if success_records.is_empty() {
        "无".to_string()
    } else {
        success_records.join("、")
    };

    record_audit(
        &tx,
        user.user.id,
        &user.user.role,
        "BATCH_RETRY",
        Some("import_batch"),
        Some(batch_id),
        None,
        Some(&format!(
            "{}: 重试成功{}条({}) 失败{}条，失败详情:{}",
            req.batch_no,
            success_count,
            success_str,
            failed_count,
            retry_details.join("")
        )),
    )?;

    tx.commit()?;

    Ok(Json(BatchImportResponse {
        batch_no: req.batch_no.clone(),
        total_count: results.len() as i64,
        success_count,
        failed_count,
        results,
    }))
}

#[get("/import-batches")]
pub fn import_batches(
    user: AuthenticatedUser,
) -> Result<Json<ListResponse<ImportBatch>>, status::Custom<Json<crate::error::ErrorResponse>>> {
    let conn = get_conn();
    let conn = conn.lock().unwrap();

    let mut stmt = conn.prepare(
        "SELECT id, batch_no, source, imported_by, total_count, success_count, failed_count, created_at
         FROM import_batches ORDER BY created_at DESC LIMIT 100"
    )?;

    let items: Vec<ImportBatch> = stmt.query_map([], |row| {
        let mut batch = ImportBatch {
            id: row.get(0)?,
            batch_no: row.get(1)?,
            source: row.get(2)?,
            imported_by: row.get(3)?,
            imported_by_name: None,
            total_count: row.get(4)?,
            success_count: row.get(5)?,
            failed_count: row.get(6)?,
            created_at: row.get(7)?,
            records: None,
        };
        batch.imported_by_name = get_user_name(&conn, batch.imported_by);

        let mut rec_stmt = conn.prepare(
            "SELECT id, batch_id, line_number, record_no, data, status, seed_record_id, error_message, conflict_type, created_at
             FROM import_records WHERE batch_id = ?1 ORDER BY line_number"
        )?;

        let records: Vec<ImportRecord> = rec_stmt.query_map([batch.id], |row| {
            Ok(ImportRecord {
                id: row.get(0)?,
                batch_id: row.get(1)?,
                line_number: row.get(2)?,
                record_no: row.get(3)?,
                data: row.get(4)?,
                status: row.get(5)?,
                seed_record_id: row.get(6)?,
                error_message: row.get(7)?,
                conflict_type: row.get(8)?,
                created_at: row.get(9)?,
            })
        })?.filter_map(|r| r.ok()).collect();

        batch.records = Some(records);
        Ok(batch)
    })?.filter_map(|r| r.ok()).collect();

    let total = items.len() as i64;

    Ok(Json(ListResponse { items, total }))
}
