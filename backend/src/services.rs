use chrono::Utc;
use rusqlite::params;

use crate::db::Database;
use crate::errors::{ApiError, ERR_BATCH_DUPLICATE, ERR_DATA_CONFLICT, ERR_MISSING_EVIDENCE};
use crate::models::*;
use crate::permission;

pub struct MaterialService;

fn action_name(action: &str) -> &str {
    match action {
        "assign" => "分派",
        "transfer" => "转办",
        "return" => "退回",
        "review" => "复核归档",
        "supplement" => "补正",
        "create" => "创建",
        "batch_import" => "批量导入",
        "batch_process" => "批量处理",
        _ => action,
    }
}

fn record_failure(
    db: &Database,
    batch_no: Option<&str>,
    material_id: Option<i64>,
    case_no: Option<&str>,
    action: &str,
    err: &ApiError,
    operator_id: i64,
) {
    let _ = db.add_failed_attempt(
        batch_no,
        material_id,
        case_no,
        action,
        err.code,
        &err.message,
        operator_id,
    );
    if let Some(mid) = material_id {
        let _ = db.add_exception(mid, &err.code.to_string(), &err.message);
    }
}

impl MaterialService {
    pub fn create_material(
        db: &Database,
        user_id: i64,
        real_name: &str,
        role: &str,
        req: CreateMaterialRequest,
    ) -> Result<i64, ApiError> {
        let case_no_clone = req.case_no.clone();
        let result = Self::create_material_inner(db, user_id, real_name, role, req);
        if let Err(ref e) = result {
            record_failure(
                db,
                None,
                None,
                Some(&case_no_clone),
                "create",
                e,
                user_id,
            );
        }
        result
    }

    fn create_material_inner(
        db: &Database,
        user_id: i64,
        real_name: &str,
        role: &str,
        req: CreateMaterialRequest,
    ) -> Result<i64, ApiError> {
        permission::can_create_material(role)?;

        if db.get_material_by_case_no(&req.case_no)?.is_some() {
            return Err(ApiError::data_conflict(format!(
                "案件编号 {} 已存在",
                req.case_no
            )));
        }

        let now = Utc::now();
        let conn = db.conn.lock();
        conn.execute(
            "INSERT INTO litigation_materials (case_no, title, plaintiff, defendant, brief, status, created_by, current_handler, version, created_at, updated_at, deadline, is_overdue) VALUES (?1, ?2, ?3, ?4, ?5, 'pending', ?6, NULL, 1, ?7, ?7, ?8, 0)",
            params![
                req.case_no,
                req.title,
                req.plaintiff,
                req.defendant,
                req.brief,
                user_id,
                now.to_rfc3339(),
                req.deadline.map(|d| d.to_rfc3339()),
            ],
        )?;
        let material_id = conn.last_insert_rowid();
        drop(conn);

        if let Some(ev_list) = req.evidence_list {
            Self::save_evidence_list(db, material_id, &ev_list)?;
        }

        Self::add_processing_record(
            db,
            material_id,
            user_id,
            real_name,
            "",
            STATUS_PENDING,
            "创建",
            "创建诉讼材料单",
            1,
        )?;

        Ok(material_id)
    }

    pub fn assign_material(
        db: &Database,
        user_id: i64,
        real_name: &str,
        role: &str,
        material_id: i64,
        req: AssignRequest,
    ) -> Result<(), ApiError> {
        let result = Self::assign_material_inner(db, user_id, real_name, role, material_id, req);
        if let Err(ref e) = result {
            record_failure(db, None, Some(material_id), None, "assign", e, user_id);
        }
        result
    }

    fn assign_material_inner(
        db: &Database,
        user_id: i64,
        real_name: &str,
        role: &str,
        material_id: i64,
        req: AssignRequest,
    ) -> Result<(), ApiError> {
        permission::can_assign(role)?;

        let material = db
            .get_material_by_id(material_id)?
            .ok_or_else(|| ApiError::general("材料单不存在"))?;

        permission::validate_version(material.version, req.version)?;

        if material.status != STATUS_PENDING && material.status != STATUS_RETURNED {
            return Err(ApiError::status_conflict(format!(
                "当前状态 {} 不允许分派",
                material.status
            )));
        }

        let handler = db
            .get_user_by_id(req.handler_id)?
            .ok_or_else(|| ApiError::general("处理人不存在"))?;

        if handler.role != ROLE_SUPERVISOR {
            return Err(ApiError::general("处理人必须是诉讼材料审核主管"));
        }

        let now = Utc::now();
        let new_version = material.version + 1;
        let conn = db.conn.lock();
        conn.execute(
            "UPDATE litigation_materials SET current_handler = ?1, version = ?2, updated_at = ?3 WHERE id = ?4",
            params![req.handler_id, new_version, now.to_rfc3339(), material_id],
        )?;
        drop(conn);

        let from_status = material.status.clone();
        Self::add_processing_record(
            db,
            material_id,
            user_id,
            real_name,
            &from_status,
            &from_status,
            "分派",
            &format!("分派给: {}", handler.real_name),
            new_version,
        )?;

        Ok(())
    }

    pub fn transfer_material(
        db: &Database,
        user_id: i64,
        real_name: &str,
        role: &str,
        material_id: i64,
        req: TransferRequest,
    ) -> Result<(), ApiError> {
        let result =
            Self::transfer_material_inner(db, user_id, real_name, role, material_id, req);
        if let Err(ref e) = result {
            record_failure(db, None, Some(material_id), None, "transfer", e, user_id);
        }
        result
    }

    fn transfer_material_inner(
        db: &Database,
        user_id: i64,
        real_name: &str,
        role: &str,
        material_id: i64,
        req: TransferRequest,
    ) -> Result<(), ApiError> {
        permission::can_transfer(role)?;

        let material = db
            .get_material_by_id(material_id)?
            .ok_or_else(|| ApiError::general("材料单不存在"))?;

        permission::validate_version(material.version, req.version)?;
        permission::validate_handler(material.current_handler, user_id, role)?;

        if material.status != STATUS_PENDING && material.status != STATUS_RETURNED {
            return Err(ApiError::status_conflict(format!(
                "当前状态 {} 不允许转办",
                material.status
            )));
        }

        if let Some(ev_list) = req.evidence_list {
            Self::save_evidence_list(db, material_id, &ev_list)?;
        }

        let saved_evidence = db.get_evidence_list(material_id)?;
        Self::check_required_evidence_existing(&saved_evidence)?;

        let now = Utc::now();
        let new_version = material.version + 1;
        let conn = db.conn.lock();
        conn.execute(
            "UPDATE litigation_materials SET status = 'transferred', version = ?1, updated_at = ?2 WHERE id = ?3",
            params![new_version, now.to_rfc3339(), material_id],
        )?;
        drop(conn);

        Self::add_processing_record(
            db,
            material_id,
            user_id,
            real_name,
            &material.status,
            STATUS_TRANSFERRED,
            "转办",
            req.remark.as_deref().unwrap_or("办理转办"),
            new_version,
        )?;

        Ok(())
    }

    pub fn return_material(
        db: &Database,
        user_id: i64,
        real_name: &str,
        role: &str,
        material_id: i64,
        req: ReturnRequest,
    ) -> Result<(), ApiError> {
        let result = Self::return_material_inner(db, user_id, real_name, role, material_id, req);
        if let Err(ref e) = result {
            record_failure(db, None, Some(material_id), None, "return", e, user_id);
        }
        result
    }

    fn return_material_inner(
        db: &Database,
        user_id: i64,
        real_name: &str,
        role: &str,
        material_id: i64,
        req: ReturnRequest,
    ) -> Result<(), ApiError> {
        permission::can_return(role)?;

        let material = db
            .get_material_by_id(material_id)?
            .ok_or_else(|| ApiError::general("材料单不存在"))?;

        permission::validate_version(material.version, req.version)?;
        if role == ROLE_SUPERVISOR {
            permission::validate_handler(material.current_handler, user_id, role)?;
        }

        if material.status != STATUS_PENDING && material.status != STATUS_TRANSFERRED {
            return Err(ApiError::status_conflict(format!(
                "当前状态 {} 不允许退回补正",
                material.status
            )));
        }

        let now = Utc::now();
        let new_version = material.version + 1;
        let conn = db.conn.lock();
        conn.execute(
            "UPDATE litigation_materials SET status = 'returned', version = ?1, updated_at = ?2 WHERE id = ?3",
            params![new_version, now.to_rfc3339(), material_id],
        )?;
        drop(conn);

        Self::add_processing_record(
            db,
            material_id,
            user_id,
            real_name,
            &material.status,
            STATUS_RETURNED,
            "退回",
            &req.remark,
            new_version,
        )?;

        Self::add_audit_note(db, material_id, user_id, real_name, &req.remark)?;

        Ok(())
    }

    pub fn review_material(
        db: &Database,
        user_id: i64,
        real_name: &str,
        role: &str,
        material_id: i64,
        req: ReviewRequest,
    ) -> Result<(), ApiError> {
        let result = Self::review_material_inner(db, user_id, real_name, role, material_id, req);
        if let Err(ref e) = result {
            record_failure(db, None, Some(material_id), None, "review", e, user_id);
        }
        result
    }

    fn review_material_inner(
        db: &Database,
        user_id: i64,
        real_name: &str,
        role: &str,
        material_id: i64,
        req: ReviewRequest,
    ) -> Result<(), ApiError> {
        permission::can_review(role)?;

        let material = db
            .get_material_by_id(material_id)?
            .ok_or_else(|| ApiError::general("材料单不存在"))?;

        permission::validate_version(material.version, req.version)?;

        if material.status != STATUS_TRANSFERRED {
            return Err(ApiError::status_conflict(format!(
                "当前状态 {} 不允许复核归档",
                material.status
            )));
        }

        let evidence = db.get_evidence_list(material_id)?;
        Self::check_required_evidence_existing(&evidence)?;

        let now = Utc::now();
        let new_version = material.version + 1;
        let conn = db.conn.lock();
        conn.execute(
            "UPDATE litigation_materials SET status = 'visited', version = ?1, updated_at = ?2 WHERE id = ?3",
            params![new_version, now.to_rfc3339(), material_id],
        )?;

        if req.court.is_some() || req.filing_date.is_some() || req.judge.is_some() || req.progress.is_some() {
            conn.execute(
                "INSERT INTO case_tracking (material_id, court, filing_date, judge, progress, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![
                    material_id,
                    req.court.unwrap_or_default(),
                    req.filing_date.map(|d| d.to_rfc3339()),
                    req.judge.unwrap_or_default(),
                    req.progress.unwrap_or_default(),
                    now.to_rfc3339(),
                ],
            )?;
        }
        drop(conn);

        Self::add_processing_record(
            db,
            material_id,
            user_id,
            real_name,
            &material.status,
            STATUS_VISITED,
            "复核归档",
            req.remark.as_deref().unwrap_or("复核通过，已归档"),
            new_version,
        )?;

        Ok(())
    }

    pub fn supplement_material(
        db: &Database,
        user_id: i64,
        real_name: &str,
        role: &str,
        material_id: i64,
        req: SupplementRequest,
    ) -> Result<(), ApiError> {
        let result =
            Self::supplement_material_inner(db, user_id, real_name, role, material_id, req);
        if let Err(ref e) = result {
            record_failure(db, None, Some(material_id), None, "supplement", e, user_id);
        }
        result
    }

    fn supplement_material_inner(
        db: &Database,
        user_id: i64,
        real_name: &str,
        role: &str,
        material_id: i64,
        req: SupplementRequest,
    ) -> Result<(), ApiError> {
        permission::can_supplement(role)?;

        let material = db
            .get_material_by_id(material_id)?
            .ok_or_else(|| ApiError::general("材料单不存在"))?;

        permission::validate_version(material.version, req.version)?;

        if material.created_by != user_id {
            return Err(ApiError::unauthorized("只有创建人可以补正此材料单"));
        }

        if material.status != STATUS_RETURNED {
            return Err(ApiError::status_conflict(format!(
                "当前状态 {} 不允许补正",
                material.status
            )));
        }

        if let Some(ev_list) = req.evidence_list.clone() {
            Self::save_evidence_list(db, material_id, &ev_list)?;
        }

        let saved_evidence = db.get_evidence_list(material_id)?;
        Self::check_required_evidence_existing(&saved_evidence)?;

        let now = Utc::now();
        let new_version = material.version + 1;
        let conn = db.conn.lock();

        let title = req.title.unwrap_or(material.title.clone());
        let plaintiff = req.plaintiff.unwrap_or(material.plaintiff.clone());
        let defendant = req.defendant.unwrap_or(material.defendant.clone());
        let brief = req.brief.unwrap_or(material.brief.clone());
        let deadline = req
            .deadline
            .map(|d| d.to_rfc3339())
            .or_else(|| material.deadline.map(|d| d.to_rfc3339()));

        conn.execute(
            "UPDATE litigation_materials SET title = ?1, plaintiff = ?2, defendant = ?3, brief = ?4, deadline = ?5, status = 'pending', version = ?6, updated_at = ?7 WHERE id = ?8",
            params![title, plaintiff, defendant, brief, deadline, new_version, now.to_rfc3339(), material_id],
        )?;
        drop(conn);

        Self::add_processing_record(
            db,
            material_id,
            user_id,
            real_name,
            STATUS_RETURNED,
            STATUS_PENDING,
            "补正",
            req.remark.as_deref().unwrap_or("已完成补正，重新提交"),
            new_version,
        )?;

        Ok(())
    }

    pub fn update_evidence_list(
        db: &Database,
        user_id: i64,
        real_name: &str,
        role: &str,
        material_id: i64,
        ev_list: Vec<EvidenceItemRequest>,
    ) -> Result<(), ApiError> {
        permission::can_update_evidence(role)?;

        if db.get_material_by_id(material_id)?.is_none() {
            return Err(ApiError::general("材料单不存在"));
        }

        Self::check_required_evidence(&ev_list)?;
        Self::save_evidence_list(db, material_id, &ev_list)?;

        Self::add_audit_note(db, material_id, user_id, real_name, "更新证据清单")?;

        Ok(())
    }

    pub fn upload_attachment(
        db: &Database,
        user_id: i64,
        role: &str,
        material_id: i64,
        req: UploadAttachmentRequest,
    ) -> Result<i64, ApiError> {
        permission::can_upload_attachment(role)?;

        if db.get_material_by_id(material_id)?.is_none() {
            return Err(ApiError::general("材料单不存在"));
        }

        let now = Utc::now();
        let conn = db.conn.lock();
        conn.execute(
            "INSERT INTO attachments (material_id, type, name, path, uploaded_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                material_id,
                req.r#type,
                req.name,
                req.path,
                user_id,
                now.to_rfc3339(),
            ],
        )?;
        let id = conn.last_insert_rowid();
        Ok(id)
    }

    pub fn batch_import(
        db: &Database,
        user_id: i64,
        real_name: &str,
        role: &str,
        req: BatchImportRequest,
    ) -> Result<BatchImportResult, ApiError> {
        permission::can_batch_import(role)?;

        let batch_no = req.batch_no.clone();

        if db.batch_import_exists(&req.batch_no)? {
            let err = ApiError::new(
                ERR_BATCH_DUPLICATE,
                format!("批次号 {} 已存在，不允许重复导入", req.batch_no),
            );
            record_failure(db, Some(&batch_no), None, None, "batch_import", &err, user_id);
            return Err(err);
        }

        let mut success_ids: Vec<i64> = Vec::new();
        let mut failures: Vec<BatchImportFailure> = Vec::new();

        for item in &req.items {
            if let Some(existing) = db.get_material_by_case_no(&item.case_no)? {
                let _ = db.add_import_diff(
                    &batch_no,
                    &item.case_no,
                    "case_no",
                    Some(&existing.case_no),
                    &item.case_no,
                    "conflict",
                );
                failures.push(BatchImportFailure {
                    case_no: item.case_no.clone(),
                    code: ERR_DATA_CONFLICT,
                    message: format!("案件编号 {} 已存在", item.case_no),
                });
                continue;
            }

            let now = Utc::now();
            let conn = db.conn.lock();
            let result = conn.execute(
                "INSERT INTO litigation_materials (case_no, title, plaintiff, defendant, brief, status, created_by, current_handler, version, batch_no, import_source, created_at, updated_at, deadline, is_overdue) VALUES (?1, ?2, ?3, ?4, ?5, 'pending', ?6, NULL, 1, ?7, ?8, ?9, ?9, ?10, 0)",
                params![
                    item.case_no,
                    item.title,
                    item.plaintiff,
                    item.defendant,
                    item.brief,
                    user_id,
                    req.batch_no,
                    req.source,
                    now.to_rfc3339(),
                    item.deadline.map(|d| d.to_rfc3339()),
                ],
            );
            match result {
                Ok(_) => {
                    let id = conn.last_insert_rowid();
                    success_ids.push(id);
                    drop(conn);
                    let _ = Self::add_processing_record(
                        db,
                        id,
                        user_id,
                        real_name,
                        "",
                        STATUS_PENDING,
                        "批量导入",
                        &format!("批次号: {}", req.batch_no),
                        1,
                    );
                }
                Err(e) => {
                    drop(conn);
                    let err = ApiError::general(format!("导入失败: {}", e));
                    let _ = db.add_import_diff(
                        &batch_no,
                        &item.case_no,
                        "db_error",
                        None,
                        &item.title,
                        "new",
                    );
                    record_failure(
                        db,
                        Some(&batch_no),
                        None,
                        Some(&item.case_no),
                        "batch_import",
                        &err,
                        user_id,
                    );
                    failures.push(BatchImportFailure {
                        case_no: item.case_no.clone(),
                        code: err.code,
                        message: err.message,
                    });
                }
            }
        }

        let now = Utc::now();
        let conn = db.conn.lock();
        conn.execute(
            "INSERT INTO batch_imports (batch_no, source, total_count, success_count, fail_count, imported_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                req.batch_no,
                req.source,
                req.items.len() as i32,
                success_ids.len() as i32,
                failures.len() as i32,
                user_id,
                now.to_rfc3339(),
            ],
        )?;
        drop(conn);

        let _ = db.add_batch_audit_log(
            "import",
            Some(&batch_no),
            user_id,
            real_name,
            "批量导入",
            req.items.len() as i32,
            success_ids.len() as i32,
            failures.len() as i32,
        );

        Ok(BatchImportResult {
            batch_no: req.batch_no,
            total_count: req.items.len() as i32,
            success_count: success_ids.len() as i32,
            fail_count: failures.len() as i32,
            success_ids,
            failures,
        })
    }

    pub fn batch_process(
        db: &Database,
        user_id: i64,
        real_name: &str,
        role: &str,
        req: BatchProcessRequest,
    ) -> Result<BatchProcessResult, ApiError> {
        let mut success_ids: Vec<i64> = Vec::new();
        let mut failures: Vec<BatchProcessFailure> = Vec::new();
        let mut action_summary: std::collections::HashMap<String, i32> =
            std::collections::HashMap::new();

        for item in &req.items {
            *action_summary.entry(item.action.clone()).or_insert(0) += 1;

            if let Err(e) = permission::can_batch_process(role, &item.action) {
                record_failure(
                    db,
                    None,
                    Some(item.id),
                    None,
                    &item.action,
                    &e,
                    user_id,
                );
                failures.push(BatchProcessFailure {
                    id: item.id,
                    code: e.code,
                    message: e.message,
                });
                continue;
            }

            let result = match item.action.as_str() {
                "assign" => {
                    if let Some(handler_id) = item.handler_id {
                        Self::assign_material_inner(
                            db,
                            user_id,
                            real_name,
                            role,
                            item.id,
                            AssignRequest {
                                handler_id,
                                version: item.version,
                                remark: item.remark.clone(),
                            },
                        )
                    } else {
                        Err(ApiError::general("分派操作需要指定处理人ID"))
                    }
                }
                "transfer" => Self::transfer_material_inner(
                    db,
                    user_id,
                    real_name,
                    role,
                    item.id,
                    TransferRequest {
                        version: item.version,
                        remark: item.remark.clone(),
                        evidence_list: None,
                    },
                ),
                "return" => Self::return_material_inner(
                    db,
                    user_id,
                    real_name,
                    role,
                    item.id,
                    ReturnRequest {
                        version: item.version,
                        remark: item.remark.clone().unwrap_or_else(|| "批量退回补正".to_string()),
                    },
                ),
                "review" => Self::review_material_inner(
                    db,
                    user_id,
                    real_name,
                    role,
                    item.id,
                    ReviewRequest {
                        version: item.version,
                        remark: item.remark.clone(),
                        court: None,
                        filing_date: None,
                        judge: None,
                        progress: None,
                    },
                ),
                "supplement" => {
                    let _material = db.get_material_by_id(item.id)?;
                    Self::supplement_material_inner(
                        db,
                        user_id,
                        real_name,
                        role,
                        item.id,
                        SupplementRequest {
                            version: item.version,
                            title: None,
                            plaintiff: None,
                            defendant: None,
                            brief: None,
                            deadline: None,
                            evidence_list: None,
                            remark: item.remark.clone(),
                        },
                    )
                }
                _ => Err(ApiError::general(format!(
                    "不支持的操作类型: {}",
                    item.action
                ))),
            };

            match result {
                Ok(()) => success_ids.push(item.id),
                Err(e) => {
                    record_failure(
                        db,
                        None,
                        Some(item.id),
                        None,
                        &item.action,
                        &e,
                        user_id,
                    );
                    failures.push(BatchProcessFailure {
                        id: item.id,
                        code: e.code,
                        message: e.message,
                    });
                }
            }
        }

        let action_desc: Vec<String> = action_summary
            .iter()
            .map(|(k, v)| format!("{}({})", action_name(k), v))
            .collect();
        let action_str = if action_desc.is_empty() {
            "批量处理".to_string()
        } else {
            action_desc.join(", ")
        };

        let _ = db.add_batch_audit_log(
            "process",
            None,
            user_id,
            real_name,
            &action_str,
            req.items.len() as i32,
            success_ids.len() as i32,
            failures.len() as i32,
        );

        Ok(BatchProcessResult {
            total_count: req.items.len() as i32,
            success_count: success_ids.len() as i32,
            fail_count: failures.len() as i32,
            success_ids,
            failures,
        })
    }

    pub fn retry_failed_attempt(
        db: &Database,
        user_id: i64,
        real_name: &str,
        role: &str,
        attempt_id: i64,
    ) -> Result<(), ApiError> {
        let attempt = db
            .get_failed_attempt_by_id(attempt_id)?
            .ok_or_else(|| ApiError::general("失败记录不存在"))?;

        if attempt.resolved {
            return Err(ApiError::general("该失败记录已被解决，无需重试"));
        }

        db.increment_failed_attempt_retry(attempt_id)?;

        let action = attempt.action.clone();
        let material_id = attempt.material_id;

        let result: Result<(), ApiError> = match action.as_str() {
            "create" => {
                Err(ApiError::general("创建操作不支持直接重试，请重新创建"))
            }
            "assign" => {
                if let Some(mid) = material_id {
                    let material = db
                        .get_material_by_id(mid)?
                        .ok_or_else(|| ApiError::general("材料单不存在"))?;
                    Self::assign_material(
                        db,
                        user_id,
                        real_name,
                        role,
                        mid,
                        AssignRequest {
                            handler_id: material.current_handler.unwrap_or(user_id),
                            version: material.version,
                            remark: Some("重试分派".to_string()),
                        },
                    )
                } else {
                    Err(ApiError::general("缺少材料单ID，无法重试"))
                }
            }
            "transfer" => {
                if let Some(mid) = material_id {
                    let material = db
                        .get_material_by_id(mid)?
                        .ok_or_else(|| ApiError::general("材料单不存在"))?;
                    Self::transfer_material(
                        db,
                        user_id,
                        real_name,
                        role,
                        mid,
                        TransferRequest {
                            version: material.version,
                            remark: Some("重试转办".to_string()),
                            evidence_list: None,
                        },
                    )
                } else {
                    Err(ApiError::general("缺少材料单ID，无法重试"))
                }
            }
            "return" => {
                if let Some(mid) = material_id {
                    let material = db
                        .get_material_by_id(mid)?
                        .ok_or_else(|| ApiError::general("材料单不存在"))?;
                    Self::return_material(
                        db,
                        user_id,
                        real_name,
                        role,
                        mid,
                        ReturnRequest {
                            version: material.version,
                            remark: "重试退回补正".to_string(),
                        },
                    )
                } else {
                    Err(ApiError::general("缺少材料单ID，无法重试"))
                }
            }
            "review" => {
                if let Some(mid) = material_id {
                    let material = db
                        .get_material_by_id(mid)?
                        .ok_or_else(|| ApiError::general("材料单不存在"))?;
                    Self::review_material(
                        db,
                        user_id,
                        real_name,
                        role,
                        mid,
                        ReviewRequest {
                            version: material.version,
                            remark: Some("重试复核归档".to_string()),
                            court: None,
                            filing_date: None,
                            judge: None,
                            progress: None,
                        },
                    )
                } else {
                    Err(ApiError::general("缺少材料单ID，无法重试"))
                }
            }
            "supplement" => {
                if let Some(mid) = material_id {
                    let material = db
                        .get_material_by_id(mid)?
                        .ok_or_else(|| ApiError::general("材料单不存在"))?;
                    Self::supplement_material(
                        db,
                        user_id,
                        real_name,
                        role,
                        mid,
                        SupplementRequest {
                            version: material.version,
                            title: None,
                            plaintiff: None,
                            defendant: None,
                            brief: None,
                            deadline: None,
                            evidence_list: None,
                            remark: Some("重试补正".to_string()),
                        },
                    )
                } else {
                    Err(ApiError::general("缺少材料单ID，无法重试"))
                }
            }
            "batch_import" => {
                Err(ApiError::general("批量导入不支持单条重试，请重新导入"))
            }
            _ => Err(ApiError::general(format!(
                "不支持重试的操作类型: {}",
                action
            ))),
        };

        match result {
            Ok(()) => {
                db.mark_failed_attempt_resolved(attempt_id)?;
                if let Some(mid) = material_id {
                    let _ = db.mark_exception_resolved(mid);
                }
                Ok(())
            }
            Err(e) => {
                record_failure(
                    db,
                    attempt.batch_no.as_deref(),
                    material_id,
                    attempt.case_no.as_deref(),
                    &action,
                    &e,
                    user_id,
                );
                Err(e)
            }
        }
    }

    pub fn save_evidence_list(
        db: &Database,
        material_id: i64,
        ev_list: &[EvidenceItemRequest],
    ) -> Result<(), ApiError> {
        let conn = db.conn.lock();
        conn.execute(
            "DELETE FROM evidence_list WHERE material_id = ?1",
            params![material_id],
        )?;
        let now = Utc::now();
        for ev in ev_list {
            conn.execute(
                "INSERT INTO evidence_list (material_id, name, required, provided, verified, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![
                    material_id,
                    ev.name,
                    if ev.required { 1 } else { 0 },
                    if ev.provided { 1 } else { 0 },
                    if ev.verified { 1 } else { 0 },
                    ev.remark,
                    now.to_rfc3339(),
                ],
            )?;
        }
        Ok(())
    }

    pub fn check_required_evidence(ev_list: &[EvidenceItemRequest]) -> Result<(), ApiError> {
        for ev in ev_list {
            if ev.required && !ev.provided {
                return Err(ApiError::new(
                    ERR_MISSING_EVIDENCE,
                    format!("必填证据「{}」未提供", ev.name),
                ));
            }
        }
        Ok(())
    }

    pub fn check_required_evidence_existing(ev_list: &[EvidenceItem]) -> Result<(), ApiError> {
        for ev in ev_list {
            if ev.required && !ev.provided {
                return Err(ApiError::new(
                    ERR_MISSING_EVIDENCE,
                    format!("必填证据「{}」未提供", ev.name),
                ));
            }
        }
        Ok(())
    }

    pub fn add_processing_record(
        db: &Database,
        material_id: i64,
        operator_id: i64,
        operator_name: &str,
        from_status: &str,
        to_status: &str,
        action: &str,
        remark: &str,
        version: i32,
    ) -> Result<(), ApiError> {
        let now = Utc::now();
        let conn = db.conn.lock();
        conn.execute(
            "INSERT INTO processing_records (material_id, operator_id, operator_name, from_status, to_status, action, remark, version, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                material_id,
                operator_id,
                operator_name,
                from_status,
                to_status,
                action,
                remark,
                version,
                now.to_rfc3339(),
            ],
        )?;
        Ok(())
    }

    pub fn add_audit_note(
        db: &Database,
        material_id: i64,
        operator_id: i64,
        operator_name: &str,
        note: &str,
    ) -> Result<(), ApiError> {
        let now = Utc::now();
        let conn = db.conn.lock();
        conn.execute(
            "INSERT INTO audit_notes (material_id, operator_id, operator_name, note, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![material_id, operator_id, operator_name, note, now.to_rfc3339()],
        )?;
        Ok(())
    }

    pub fn get_statistics(db: &Database) -> Result<Statistics, ApiError> {
        let conn = db.conn.lock();

        let mut by_status: Vec<StatusCount> = Vec::new();
        let statuses = [
            (STATUS_PENDING, "待分派"),
            (STATUS_TRANSFERRED, "已转办"),
            (STATUS_VISITED, "已回访"),
            (STATUS_RETURNED, "退回补正"),
            (STATUS_OVERDUE, "逾期"),
        ];
        for (s, name) in statuses {
            let count: i64 = conn.query_row(
                "SELECT COUNT(*) FROM litigation_materials WHERE status = ?1",
                params![s],
                |row| row.get(0),
            )?;
            by_status.push(StatusCount {
                status: s.to_string(),
                status_name: name.to_string(),
                count,
            });
        }

        let mut by_role: Vec<RoleCount> = Vec::new();
        let roles = [
            (ROLE_CLERK, "诉讼材料登记员"),
            (ROLE_SUPERVISOR, "诉讼材料审核主管"),
            (ROLE_REVIEWER, "法务服务中心复核负责人"),
        ];
        for (r, name) in roles {
            let count: i64 = conn.query_row(
                "SELECT COUNT(*) FROM litigation_materials m INNER JOIN users u ON m.created_by = u.id WHERE u.role = ?1",
                params![r],
                |row| row.get(0),
            )?;
            by_role.push(RoleCount {
                role: r.to_string(),
                role_name: name.to_string(),
                count,
            });
        }

        let total: i64 = conn.query_row(
            "SELECT COUNT(*) FROM litigation_materials",
            [],
            |row| row.get(0),
        )?;

        let overdue_count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM litigation_materials WHERE is_overdue = 1",
            [],
            |row| row.get(0),
        )?;

        Ok(Statistics {
            by_status,
            by_role,
            total,
            overdue_count,
        })
    }
}
