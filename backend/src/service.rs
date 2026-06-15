use chrono::Utc;
use rusqlite::params;
use std::collections::HashMap;
use std::sync::Arc;
use uuid::Uuid;

use crate::auth::AuthUser;
use crate::db::Database;
use crate::errors::{AppError, AppResult};
use crate::models::*;

#[derive(Clone)]
pub struct VisitService {
    db: Arc<Database>,
}

impl VisitService {
    pub fn new(db: Arc<Database>) -> Self {
        Self { db }
    }

    fn row_to_visit_record(row: &rusqlite::Row) -> rusqlite::Result<VisitRecord> {
        Ok(VisitRecord {
            id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
            batch_id: row.get::<_, Option<String>>(1)?,
            source: row.get(2)?,
            visit_date: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(3)?)
                .unwrap()
                .with_timezone(&Utc),
            visitor_name: row.get(4)?,
            visitor_id_card: row.get(5)?,
            visited_person: row.get(6)?,
            visited_address: row.get(7)?,
            visit_purpose: row.get(8)?,
            visit_content: row.get(9)?,
            status: VisitStatus::from_str(&row.get::<_, String>(10)?).unwrap(),
            risk_level: RiskLevel::from_str(&row.get::<_, String>(11)?).unwrap_or(RiskLevel::None),
            verification_status: VerificationStatus::from_str(&row.get::<_, String>(12)?)
                .unwrap_or(VerificationStatus::Pending),
            current_handler_id: row
                .get::<_, Option<String>>(13)?
                .and_then(|s| Uuid::parse_str(&s).ok()),
            current_handler_name: row.get(14)?,
            dispatcher_id: row
                .get::<_, Option<String>>(15)?
                .and_then(|s| Uuid::parse_str(&s).ok()),
            officer_id: row
                .get::<_, Option<String>>(16)?
                .and_then(|s| Uuid::parse_str(&s).ok()),
            chief_id: row
                .get::<_, Option<String>>(17)?
                .and_then(|s| Uuid::parse_str(&s).ok()),
            version: row.get(18)?,
            is_overdue: row.get::<_, i64>(19)? != 0,
            has_missing_materials: row.get::<_, i64>(20)? != 0,
            created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(21)?)
                .unwrap()
                .with_timezone(&Utc),
            updated_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(22)?)
                .unwrap()
                .with_timezone(&Utc),
        })
    }

    fn compute_source_hash(item: &BatchImportItem) -> String {
        use sha2::{Digest, Sha256};
        let mut hasher = Sha256::new();
        hasher.update(item.visitor_id_card.as_bytes());
        hasher.update(item.visited_person.as_bytes());
        hasher.update(item.visit_date.to_rfc3339().as_bytes());
        let result = hasher.finalize();
        format!("{:x}", result)
    }

    pub async fn create_visit_record(
        &self,
        user: &AuthUser,
        req: CreateVisitRecordRequest,
    ) -> AppResult<VisitRecord> {
        let id = Uuid::new_v4();
        let now = Utc::now();
        let source = req.source.clone().unwrap_or_else(|| "manual".to_string());
        let risk_level = req.risk_level.unwrap_or(RiskLevel::None);
        let user_clone = user.clone();

        let result = self
            .db
            .with_connection_mut(move |conn| -> anyhow::Result<VisitRecord> {
                let initial_handler_name = match user_clone.role {
                    Role::Dispatcher => Some(user_clone.display_name.clone()),
                    _ => None,
                };
                let initial_handler_id = match user_clone.role {
                    Role::Dispatcher => Some(user_clone.id),
                    _ => None,
                };

                conn.execute(
                    r#"INSERT INTO visit_records
                       (id, batch_id, source, visit_date, visitor_name, visitor_id_card, visited_person,
                        visited_address, visit_purpose, visit_content, status, risk_level, verification_status,
                        current_handler_id, current_handler_name, dispatcher_id, officer_id, chief_id,
                        version, is_overdue, has_missing_materials, created_at, updated_at)
                       VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23)"#,
                    params![
                        id.to_string(),
                        req.batch_id,
                        source,
                        req.visit_date.to_rfc3339(),
                        req.visitor_name,
                        req.visitor_id_card,
                        req.visited_person,
                        req.visited_address,
                        req.visit_purpose,
                        req.visit_content,
                        VisitStatus::PendingDispatch.as_str(),
                        risk_level.as_str(),
                        VerificationStatus::Pending.as_str(),
                        initial_handler_id.map(|u| u.to_string()),
                        initial_handler_name,
                        initial_handler_id.map(|u| u.to_string()),
                        None::<String>,
                        None::<String>,
                        1i64,
                        0i64,
                        0i64,
                        now.to_rfc3339(),
                        now.to_rfc3339(),
                    ],
                )?;

                let proc_id = Uuid::new_v4();
                conn.execute(
                    r#"INSERT INTO processing_records
                       (id, visit_record_id, handler_id, handler_name, handler_role, action,
                        from_status, to_status, comment, sequence, created_at)
                       VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)"#,
                    params![
                        proc_id.to_string(),
                        id.to_string(),
                        user_clone.id.to_string(),
                        user_clone.display_name,
                        user_clone.role.as_str(),
                        "创建走访记录",
                        VisitStatus::PendingDispatch.as_str(),
                        VisitStatus::PendingDispatch.as_str(),
                        None::<String>,
                        1i32,
                        now.to_rfc3339(),
                    ],
                )?;

                let mut stmt = conn.prepare(
                    r#"SELECT id, batch_id, source, visit_date, visitor_name, visitor_id_card, visited_person,
                              visited_address, visit_purpose, visit_content, status, risk_level, verification_status,
                              current_handler_id, current_handler_name, dispatcher_id, officer_id, chief_id,
                              version, is_overdue, has_missing_materials, created_at, updated_at
                       FROM visit_records WHERE id = ?1"#,
                )?;
                let mut rows = stmt.query(params![id.to_string()])?;
                if let Some(row) = rows.next()? {
                    Ok(Self::row_to_visit_record(row)?)
                } else {
                    Err(anyhow::anyhow!("Record not found after insert"))
                }
            })
            .await
            .map_err(|e| AppError::Internal(e.to_string()))?;

        Ok(result)
    }

    pub async fn batch_import(
        &self,
        user: &AuthUser,
        req: BatchImportRequest,
    ) -> AppResult<BatchImportResult> {
        let batch_id = req
            .batch_id
            .clone()
            .unwrap_or_else(|| format!("BATCH-{}", Utc::now().timestamp()));

        let total_items = req.items.len();
        let source_global = req.source.clone();
        let mut results = Vec::with_capacity(total_items);
        let mut success_count = 0;

        let batch_id_for_init = batch_id.clone();
        let source_for_init = source_global.clone();
        let user_for_init = user.clone();

        self.db
            .with_connection_mut(move |conn| -> anyhow::Result<()> {
                conn.execute(
                    r#"INSERT INTO import_batches
                       (batch_id, source, imported_by, imported_by_name, total_items, success_count, failed_count, created_at)
                       VALUES (?1,?2,?3,?4,?5,0,0,?6)"#,
                    params![
                        batch_id_for_init,
                        source_for_init,
                        user_for_init.id.to_string(),
                        user_for_init.display_name,
                        total_items as i64,
                        Utc::now().to_rfc3339(),
                    ],
                )?;
                Ok(())
            })
            .await
            .map_err(|e| AppError::Internal(e.to_string()))?;

        let db = self.db.clone();

        for (index, item) in req.items.iter().enumerate() {
            let source_hash = Self::compute_source_hash(item);
            let batch_id_clone = batch_id.clone();
            let index_clone = index;

            let duplicate_check = db
                .with_connection(move |conn| -> anyhow::Result<bool> {
                    let mut stmt = conn.prepare(
                        "SELECT COUNT(*) FROM import_batch_items WHERE source_hash = ?1 AND success = 1",
                    )?;
                    let count: i64 =
                        stmt.query_row(params![source_hash], |row| row.get(0))?;
                    Ok(count > 0)
                })
                .await
                .unwrap_or(false);

            if duplicate_check {
                let source_hash_failed = Self::compute_source_hash(item);
                let batch_id_failed = batch_id.clone();
                let db_failed = db.clone();
                let _ = db_failed
                    .with_connection_mut(move |conn| -> anyhow::Result<()> {
                        let item_id = Uuid::new_v4();
                        conn.execute(
                            r#"INSERT INTO import_batch_items
                               (id, batch_id, visit_record_id, item_index, success, error_type, error_message, source_hash)
                               VALUES (?1,?2,NULL,?3,0,?4,?5,?6)"#,
                            params![
                                item_id.to_string(),
                                batch_id_failed,
                                index_clone as i64,
                                "duplicate",
                                "重复回填：该走访记录已从其他批次导入成功",
                                source_hash_failed,
                            ],
                        )?;
                        Ok(())
                    })
                    .await;

                results.push(BatchItemResult {
                    index,
                    success: false,
                    record_id: None,
                    error: Some("重复回填：该走访记录已从其他批次导入成功".to_string()),
                    error_type: Some("duplicate".to_string()),
                });
                continue;
            }

            let item_source = item
                .source
                .clone()
                .unwrap_or_else(|| source_global.clone());

            let create_result = self
                .create_visit_record(
                    user,
                    CreateVisitRecordRequest {
                        batch_id: Some(batch_id.clone()),
                        source: Some(item_source),
                        visit_date: item.visit_date,
                        visitor_name: item.visitor_name.clone(),
                        visitor_id_card: item.visitor_id_card.clone(),
                        visited_person: item.visited_person.clone(),
                        visited_address: item.visited_address.clone(),
                        visit_purpose: item.visit_purpose.clone(),
                        visit_content: item.visit_content.clone(),
                        risk_level: item.risk_level,
                    },
                )
                .await;

            let (success, error, error_type, record_id) = match create_result {
                Ok(record) => {
                    success_count += 1;
                    (true, None, None, Some(record.id))
                }
                Err(e) => {
                    let et = match &e {
                        AppError::BadRequest(_) => Some("validation".to_string()),
                        AppError::DuplicateSubmission => Some("duplicate".to_string()),
                        AppError::StatusConflict { .. } => Some("status_conflict".to_string()),
                        AppError::VersionConflict => Some("version_conflict".to_string()),
                        _ => Some("unknown".to_string()),
                    };
                    (false, Some(e.to_string()), et, None)
                }
            };

            let source_hash_save = Self::compute_source_hash(item);
            let batch_id_save = batch_id_clone.clone();
            let db_save = db.clone();
            let _ = db_save
                .with_connection_mut(move |conn| -> anyhow::Result<()> {
                    let item_id = Uuid::new_v4();
                    conn.execute(
                        r#"INSERT INTO import_batch_items
                           (id, batch_id, visit_record_id, item_index, success, error_type, error_message, source_hash)
                           VALUES (?1,?2,?3,?4,?5,?6,?7,?8)"#,
                        params![
                            item_id.to_string(),
                            batch_id_save,
                            record_id.map(|u| u.to_string()),
                            index as i64,
                            if success { 1i64 } else { 0i64 },
                            error_type.clone(),
                            error.clone(),
                            source_hash_save,
                        ],
                    )?;
                    Ok(())
                })
                .await;

            results.push(BatchItemResult {
                index,
                success,
                record_id,
                error,
                error_type,
            });
        }

        let batch_id_final = batch_id.clone();
        let failed_count = total_items - success_count;
        let _ = db
            .with_connection_mut(move |conn| -> anyhow::Result<()> {
                conn.execute(
                    "UPDATE import_batches SET success_count = ?1, failed_count = ?2 WHERE batch_id = ?3",
                    params![
                        success_count as i64,
                        failed_count as i64,
                        batch_id_final,
                    ],
                )?;
                Ok(())
            })
            .await;

        Ok(BatchImportResult {
            batch_id,
            total: total_items,
            success: success_count,
            failed: failed_count,
            results,
        })
    }

    pub async fn get_visit_record_by_id(&self, id: Uuid) -> AppResult<VisitRecord> {
        let result = self
            .db
            .with_connection(move |conn| -> anyhow::Result<Option<VisitRecord>> {
                let mut stmt = conn.prepare(
                    r#"SELECT id, batch_id, source, visit_date, visitor_name, visitor_id_card, visited_person,
                              visited_address, visit_purpose, visit_content, status, risk_level, verification_status,
                              current_handler_id, current_handler_name, dispatcher_id, officer_id, chief_id,
                              version, is_overdue, has_missing_materials, created_at, updated_at
                       FROM visit_records WHERE id = ?1"#,
                )?;
                let mut rows = stmt.query(params![id.to_string()])?;
                if let Some(row) = rows.next()? {
                    Ok(Some(Self::row_to_visit_record(row)?))
                } else {
                    Ok(None)
                }
            })
            .await
            .map_err(|e| AppError::Internal(e.to_string()))?;

        result.ok_or(AppError::NotFound)
    }

    pub async fn get_visit_record_detail(
        &self,
        user: &AuthUser,
        id: Uuid,
    ) -> AppResult<VisitRecordDetail> {
        let record = self.get_visit_record_by_id(id).await?;
        self.check_view_permission(user, &record)?;

        let (attachments, processing_history, audit_notes, exceptions) = self
            .db
            .with_connection(move |conn| -> anyhow::Result<(Vec<Attachment>, Vec<ProcessingRecord>, Vec<AuditNote>, Vec<ExceptionReason>)> {
                let mut att_stmt = conn.prepare(
                    r#"SELECT id, visit_record_id, file_name, file_type, file_size, evidence_type,
                              uploaded_by, uploaded_at
                       FROM attachments WHERE visit_record_id = ?1 ORDER BY uploaded_at DESC"#,
                )?;
                let attachments = att_stmt
                    .query_map(params![id.to_string()], |row| {
                        Ok(Attachment {
                            id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                            visit_record_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                            file_name: row.get(2)?,
                            file_type: row.get(3)?,
                            file_size: row.get(4)?,
                            evidence_type: row.get(5)?,
                            uploaded_by: Uuid::parse_str(&row.get::<_, String>(6)?).unwrap(),
                            uploaded_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(7)?)
                                .unwrap()
                                .with_timezone(&Utc),
                        })
                    })?
                    .collect::<Result<Vec<_>, _>>()?;

                let mut proc_stmt = conn.prepare(
                    r#"SELECT id, visit_record_id, handler_id, handler_name, handler_role, action,
                              from_status, to_status, comment, sequence, created_at
                       FROM processing_records WHERE visit_record_id = ?1 ORDER BY sequence ASC"#,
                )?;
                let processing_history = proc_stmt
                    .query_map(params![id.to_string()], |row| {
                        Ok(ProcessingRecord {
                            id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                            visit_record_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                            handler_id: Uuid::parse_str(&row.get::<_, String>(2)?).unwrap(),
                            handler_name: row.get(3)?,
                            handler_role: Role::from_str(&row.get::<_, String>(4)?).unwrap(),
                            action: row.get(5)?,
                            from_status: VisitStatus::from_str(&row.get::<_, String>(6)?).unwrap(),
                            to_status: VisitStatus::from_str(&row.get::<_, String>(7)?).unwrap(),
                            comment: row.get(8)?,
                            sequence: row.get(9)?,
                            created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(10)?)
                                .unwrap()
                                .with_timezone(&Utc),
                        })
                    })?
                    .collect::<Result<Vec<_>, _>>()?;

                let mut audit_stmt = conn.prepare(
                    r#"SELECT id, visit_record_id, note_type, operator_id, operator_name, note, created_at
                       FROM audit_notes WHERE visit_record_id = ?1 ORDER BY created_at DESC"#,
                )?;
                let audit_notes = audit_stmt
                    .query_map(params![id.to_string()], |row| {
                        Ok(AuditNote {
                            id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                            visit_record_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                            note_type: row.get(2)?,
                            operator_id: Uuid::parse_str(&row.get::<_, String>(3)?).unwrap(),
                            operator_name: row.get(4)?,
                            note: row.get(5)?,
                            created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(6)?)
                                .unwrap()
                                .with_timezone(&Utc),
                        })
                    })?
                    .collect::<Result<Vec<_>, _>>()?;

                let mut exc_stmt = conn.prepare(
                    r#"SELECT id, visit_record_id, reporter_id, reporter_name, exception_type, reason,
                              resolved, resolved_by, resolved_at, created_at
                       FROM exception_reasons WHERE visit_record_id = ?1 ORDER BY created_at DESC"#,
                )?;
                let exceptions = exc_stmt
                    .query_map(params![id.to_string()], |row| {
                        Ok(ExceptionReason {
                            id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                            visit_record_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                            reporter_id: Uuid::parse_str(&row.get::<_, String>(2)?).unwrap(),
                            reporter_name: row.get(3)?,
                            exception_type: row.get(4)?,
                            reason: row.get(5)?,
                            resolved: row.get::<_, i64>(6)? != 0,
                            resolved_by: row
                                .get::<_, Option<String>>(7)?
                                .and_then(|s| Uuid::parse_str(&s).ok()),
                            resolved_at: row
                                .get::<_, Option<String>>(8)?
                                .and_then(|s| chrono::DateTime::parse_from_rfc3339(&s).ok())
                                .map(|dt| dt.with_timezone(&Utc)),
                            created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(9)?)
                                .unwrap()
                                .with_timezone(&Utc),
                        })
                    })?
                    .collect::<Result<Vec<_>, _>>()?;

                Ok((attachments, processing_history, audit_notes, exceptions))
            })
            .await
            .map_err(|e| AppError::Internal(e.to_string()))?;

        Ok(VisitRecordDetail {
            record,
            attachments,
            processing_history,
            audit_notes,
            exceptions,
        })
    }

    fn check_view_permission(
        &self,
        user: &AuthUser,
        record: &VisitRecord,
    ) -> AppResult<()> {
        match user.role {
            Role::Dispatcher => {
                if record.status == VisitStatus::PendingDispatch {
                    Ok(())
                } else if let Some(did) = record.dispatcher_id {
                    if did == user.id {
                        Ok(())
                    } else {
                        Err(AppError::Forbidden)
                    }
                } else {
                    Err(AppError::Forbidden)
                }
            }
            Role::PoliceOfficer => {
                if record.status == VisitStatus::Processing {
                    if let Some(hid) = record.current_handler_id {
                        if hid == user.id {
                            Ok(())
                        } else {
                            Err(AppError::Forbidden)
                        }
                    } else {
                        Err(AppError::Forbidden)
                    }
                } else if let Some(oid) = record.officer_id {
                    if oid == user.id {
                        Ok(())
                    } else {
                        Err(AppError::Forbidden)
                    }
                } else {
                    Err(AppError::Forbidden)
                }
            }
            Role::StationChief => Ok(()),
        }
    }

    pub async fn query_visit_records(
        &self,
        user: &AuthUser,
        query: VisitRecordQuery,
    ) -> AppResult<PaginatedResponse<VisitRecord>> {
        let user_role = user.role;
        let user_id = user.id;

        let result = self
            .db
            .with_connection(move |conn| -> anyhow::Result<PaginatedResponse<VisitRecord>> {
                let mut conditions: Vec<String> = Vec::new();
                let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();

                match user_role {
                    Role::Dispatcher => {
                        conditions.push("(status = ?1 OR dispatcher_id = ?2)".to_string());
                        params_vec.push(Box::new(VisitStatus::PendingDispatch.as_str().to_string()));
                        params_vec.push(Box::new(user_id.to_string()));
                    }
                    Role::PoliceOfficer => {
                        conditions.push(
                            "((status = ?1 AND current_handler_id = ?2) OR officer_id = ?3)"
                                .to_string(),
                        );
                        params_vec.push(Box::new(VisitStatus::Processing.as_str().to_string()));
                        params_vec.push(Box::new(user_id.to_string()));
                        params_vec.push(Box::new(user_id.to_string()));
                    }
                    Role::StationChief => {}
                }

                if let Some(status) = &query.status {
                    conditions.push(format!("status = ?{}", params_vec.len() + 1));
                    params_vec.push(Box::new(status.as_str().to_string()));
                }
                if let Some(risk) = &query.risk_level {
                    conditions.push(format!("risk_level = ?{}", params_vec.len() + 1));
                    params_vec.push(Box::new(risk.as_str().to_string()));
                }
                if let Some(vs) = &query.verification_status {
                    conditions.push(format!(
                        "verification_status = ?{}",
                        params_vec.len() + 1
                    ));
                    params_vec.push(Box::new(vs.as_str().to_string()));
                }
                if let Some(batch_id) = &query.batch_id {
                    conditions.push(format!("batch_id = ?{}", params_vec.len() + 1));
                    params_vec.push(Box::new(batch_id.clone()));
                }
                if let Some(source) = &query.source {
                    conditions.push(format!("source = ?{}", params_vec.len() + 1));
                    params_vec.push(Box::new(source.clone()));
                }
                if let Some(overdue) = query.is_overdue {
                    conditions.push(format!("is_overdue = ?{}", params_vec.len() + 1));
                    params_vec.push(Box::new(if overdue { 1i64 } else { 0i64 }));
                }
                if let Some(missing) = query.has_missing_materials {
                    conditions.push(format!(
                        "has_missing_materials = ?{}",
                        params_vec.len() + 1
                    ));
                    params_vec.push(Box::new(if missing { 1i64 } else { 0i64 }));
                }
                if let Some(keyword) = &query.keyword {
                    conditions.push(format!(
                        "(visitor_name LIKE ?{0} OR visited_person LIKE ?{0} OR visitor_id_card LIKE ?{0} OR visited_address LIKE ?{0} OR visit_purpose LIKE ?{0})",
                        params_vec.len() + 1
                    ));
                    params_vec.push(Box::new(format!("%{}%", keyword)));
                }

                let where_clause = if conditions.is_empty() {
                    String::new()
                } else {
                    format!("WHERE {}", conditions.join(" AND "))
                };

                let count_sql = format!(
                    "SELECT COUNT(*) FROM visit_records {}",
                    where_clause
                );
                let params_refs: Vec<&dyn rusqlite::ToSql> =
                    params_vec.iter().map(|p| p.as_ref()).collect();
                let total: i64 = conn.query_row(&count_sql, params_refs.as_slice(), |row| row.get(0))?;

                let page = query.page.unwrap_or(1).max(1);
                let page_size = query.page_size.unwrap_or(20).min(100).max(1);
                let offset = (page - 1) * page_size;

                let sql = format!(
                    r#"SELECT id, batch_id, source, visit_date, visitor_name, visitor_id_card, visited_person,
                              visited_address, visit_purpose, visit_content, status, risk_level, verification_status,
                              current_handler_id, current_handler_name, dispatcher_id, officer_id, chief_id,
                              version, is_overdue, has_missing_materials, created_at, updated_at
                       FROM visit_records {}
                       ORDER BY created_at DESC
                       LIMIT ?{} OFFSET ?{}"#,
                    where_clause,
                    params_vec.len() + 1,
                    params_vec.len() + 2
                );

                let mut params_vec_for_query = params_vec;
                params_vec_for_query.push(Box::new(page_size));
                params_vec_for_query.push(Box::new(offset));
                let params_refs2: Vec<&dyn rusqlite::ToSql> =
                    params_vec_for_query.iter().map(|p| p.as_ref()).collect();

                let mut stmt = conn.prepare(&sql)?;
                let items = stmt
                    .query_map(params_refs2.as_slice(), |row| {
                        Self::row_to_visit_record(row)
                    })?
                    .collect::<Result<Vec<_>, _>>()?;

                let total_pages = (total as f64 / page_size as f64).ceil() as i64;

                Ok(PaginatedResponse {
                    items,
                    total,
                    page,
                    page_size,
                    total_pages,
                })
            })
            .await
            .map_err(|e| AppError::Internal(e.to_string()))?;

        Ok(result)
    }

    pub async fn update_status(
        &self,
        user: &AuthUser,
        record_id: Uuid,
        req: UpdateStatusRequest,
    ) -> AppResult<VisitRecord> {
        let record = self.get_visit_record_by_id(record_id).await?;

        if record.version != req.expected_version {
            return Err(AppError::VersionConflict);
        }

        let allowed = record.status.allowed_next(user.role);
        if !allowed.contains(&req.target_status) {
            let required_role = record.status.required_role();
            return Err(AppError::StatusConflict {
                current: record.status.display_name().to_string(),
                expected: req.target_status.display_name().to_string(),
                actor: required_role.display_name().to_string(),
            });
        }

        if user.role == Role::PoliceOfficer && record.status == VisitStatus::Processing {
            if let Some(hid) = record.current_handler_id {
                if hid != user.id {
                    return Err(AppError::UnauthorizedAction);
                }
            } else {
                return Err(AppError::UnauthorizedAction);
            }
        }

        let evidence_ids = req.evidence_ids.clone().unwrap_or_default();

        if req.target_status == VisitStatus::Processing
            && record.status == VisitStatus::PendingDispatch
        {
            if evidence_ids.is_empty() {
                return Err(AppError::MissingEvidence(
                    "派发前需上传走访通知书或登记凭证".to_string(),
                ));
            }
            let valid = self
                .verify_evidence_ids(record_id, &evidence_ids)
                .await
                .unwrap_or(false);
            if !valid {
                return Err(AppError::MissingEvidence(
                    "选择的证据不存在或不属于本记录".to_string(),
                ));
            }
        }

        if req.target_status == VisitStatus::Closed && record.status == VisitStatus::Processing {
            if evidence_ids.len() < 2 {
                return Err(AppError::MissingEvidence(
                    "归档需上传现场照片、签字确认单等至少2份证据".to_string(),
                ));
            }
            let valid = self
                .verify_evidence_ids(record_id, &evidence_ids)
                .await
                .unwrap_or(false);
            if !valid {
                return Err(AppError::MissingEvidence(
                    "选择的证据不存在或不属于本记录".to_string(),
                ));
            }
        }

        let user_clone = user.clone();
        let record_clone = record.clone();
        let evidence_ids_clone = evidence_ids.clone();
        let is_return = req.target_status == VisitStatus::PendingDispatch
            && record.status == VisitStatus::Processing;
        let is_dispatch = req.target_status == VisitStatus::Processing
            && record.status == VisitStatus::PendingDispatch;
        let is_archive = req.target_status == VisitStatus::Closed
            && record.status == VisitStatus::Processing;

        let result = self
            .db
            .with_connection_mut(move |conn| -> anyhow::Result<VisitRecord> {
                let now = Utc::now();
                let (action, new_handler_id, new_handler_name, new_verification) = match (
                    record_clone.status,
                    req.target_status,
                    user_clone.role,
                ) {
                    (VisitStatus::PendingDispatch, VisitStatus::Processing, Role::Dispatcher) => (
                        "派发给民警处理".to_string(),
                        Some(user_clone.id),
                        Some(user_clone.display_name.clone()),
                        VerificationStatus::Pending,
                    ),
                    (VisitStatus::Processing, VisitStatus::Closed, Role::PoliceOfficer) => (
                        "民警处理完成，提交归档".to_string(),
                        None::<Uuid>,
                        None::<String>,
                        VerificationStatus::Verified,
                    ),
                    (VisitStatus::Processing, VisitStatus::PendingDispatch, Role::PoliceOfficer) => (
                        "退回补正".to_string(),
                        record_clone.dispatcher_id,
                        None,
                        VerificationStatus::NeedsRecheck,
                    ),
                    _ => (
                        "状态变更".to_string(),
                        None,
                        None,
                        record_clone.verification_status,
                    ),
                };

                let has_missing = if req.target_status == VisitStatus::PendingDispatch
                    && record_clone.status == VisitStatus::Processing
                {
                    true
                } else {
                        record_clone.has_missing_materials
                    };

                let new_version = record_clone.version + 1;

                let result = conn.execute(
                    r#"UPDATE visit_records SET
                       status = ?1,
                       verification_status = ?2,
                       current_handler_id = ?3,
                       current_handler_name = ?4,
                       officer_id = CASE WHEN ?5 IS NOT NULL THEN ?5 ELSE officer_id END,
                       chief_id = CASE WHEN ?6 IS NOT NULL THEN ?6 ELSE chief_id END,
                       version = ?7,
                       has_missing_materials = ?8,
                       updated_at = ?9
                       WHERE id = ?10 AND version = ?11"#,
                    params![
                        req.target_status.as_str(),
                        new_verification.as_str(),
                        new_handler_id.map(|u| u.to_string()),
                        new_handler_name,
                        if user_clone.role == Role::PoliceOfficer {
                            Some(user_clone.id.to_string())
                        } else {
                            None
                        },
                        if user_clone.role == Role::StationChief {
                            Some(user_clone.id.to_string())
                        } else {
                            None
                        },
                        new_version,
                        if has_missing { 1i64 } else { 0i64 },
                        now.to_rfc3339(),
                        record_id.to_string(),
                        record_clone.version,
                    ],
                )?;

                if result == 0 {
                    return Err(anyhow::anyhow!("VERSION_CONFLICT"));
                }

                let seq_stmt = "SELECT COALESCE(MAX(sequence), 0) + 1 FROM processing_records WHERE visit_record_id = ?1";
                let next_seq: i32 =
                    conn.query_row(seq_stmt, params![record_id.to_string()], |row| row.get(0))?;

                let final_comment = if let Some(reason) = req.exception_reason.clone() {
                    let exc_id = Uuid::new_v4();
                    conn.execute(
                        r#"INSERT INTO exception_reasons
                           (id, visit_record_id, reporter_id, reporter_name, exception_type, reason,
                            resolved, resolved_by, resolved_at, created_at)
                           VALUES (?1,?2,?3,?4,?5,?6,0,NULL,NULL,?7)"#,
                        params![
                            exc_id.to_string(),
                            record_id.to_string(),
                            user_clone.id.to_string(),
                            user_clone.display_name,
                            "退回补正",
                            reason,
                            now.to_rfc3339(),
                        ],
                    )?;
                    Some(format!(
                        "{} 原因: {}",
                        req.comment.clone().unwrap_or_default(),
                        reason
                    ))
                } else if is_return {
                    let extracted_reason = req.comment.clone().unwrap_or_default();
                    let reason_text = extracted_reason.trim_start_matches("退回补正: ").to_string();
                    let exc_id = Uuid::new_v4();
                    conn.execute(
                        r#"INSERT INTO exception_reasons
                           (id, visit_record_id, reporter_id, reporter_name, exception_type, reason,
                            resolved, resolved_by, resolved_at, created_at)
                           VALUES (?1,?2,?3,?4,?5,?6,0,NULL,NULL,?7)"#,
                        params![
                            exc_id.to_string(),
                            record_id.to_string(),
                            user_clone.id.to_string(),
                            user_clone.display_name,
                            "退回补正",
                            reason_text,
                            now.to_rfc3339(),
                        ],
                    )?;
                    req.comment.clone()
                } else {
                    req.comment.clone()
                };

                let proc_id = Uuid::new_v4();
                conn.execute(
                    r#"INSERT INTO processing_records
                       (id, visit_record_id, handler_id, handler_name, handler_role, action,
                        from_status, to_status, comment, sequence, created_at)
                       VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)"#,
                    params![
                        proc_id.to_string(),
                        record_id.to_string(),
                        user_clone.id.to_string(),
                        user_clone.display_name,
                        user_clone.role.as_str(),
                        action,
                        record_clone.status.as_str(),
                        req.target_status.as_str(),
                        final_comment,
                        next_seq,
                        now.to_rfc3339(),
                    ],
                )?;

                if (is_dispatch || is_archive) && !evidence_ids_clone.is_empty() {
                    let att_ids: Vec<String> = evidence_ids_clone.iter().map(|u| u.to_string()).collect();
                    let placeholders: Vec<String> = (1..=att_ids.len()).map(|i| format!("?{}", i + 1)).collect();
                    let sql = format!(
                        "SELECT id, file_name, evidence_type FROM attachments WHERE id IN ({})",
                        placeholders.join(", ")
                    );
                    let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = att_ids.iter().map(|id| Box::new(id.clone()) as Box<dyn rusqlite::ToSql>).collect();
                    let params_refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|p| p.as_ref()).collect();

                    let mut stmt = conn.prepare(&sql)?;
                    let att_rows = stmt.query_map(params_refs.as_slice(), |row| {
                        Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?, row.get::<_, String>(2)?))
                    })?;

                    let mut att_desc = Vec::new();
                    for att in att_rows {
                        if let Ok((id, name, ev_type)) = att {
                            att_desc.push(format!("{} ({})", name, ev_type));
                        }
                    }

                    let audit_note = if is_dispatch {
                        format!(
                            "派发关联证据 {} 份: {}",
                            att_desc.len(),
                            att_desc.join("; ")
                    ) } else {
                        format!(
                            "归档关联证据 {} 份: {}",
                            att_desc.len(),
                            att_desc.join("; ")
                        )
                    };

                    let audit_id = Uuid::new_v4();
                    conn.execute(
                        r#"INSERT INTO audit_notes
                           (id, visit_record_id, note_type, operator_id, operator_name, note, created_at)
                           VALUES (?1,?2,?3,?4,?5,?6,?7)"#,
                        params![
                            audit_id.to_string(),
                            record_id.to_string(),
                            if is_dispatch { "dispatch_evidence".to_string() } else { "archive_evidence".to_string() },
                            user_clone.id.to_string(),
                            user_clone.display_name,
                            audit_note,
                            now.to_rfc3339(),
                        ],
                    )?;
                }

                let mut stmt = conn.prepare(
                    r#"SELECT id, batch_id, source, visit_date, visitor_name, visitor_id_card, visited_person,
                              visited_address, visit_purpose, visit_content, status, risk_level, verification_status,
                              current_handler_id, current_handler_name, dispatcher_id, officer_id, chief_id,
                              version, is_overdue, has_missing_materials, created_at, updated_at
                       FROM visit_records WHERE id = ?1"#,
                )?;
                let mut rows = stmt.query(params![record_id.to_string()])?;
                if let Some(row) = rows.next()? {
                    Ok(Self::row_to_visit_record(row)?)
                } else {
                    Err(anyhow::anyhow!("Record not found after update"))
                }
            })
            .await
            .map_err(|e| {
                if e.to_string().contains("VERSION_CONFLICT") {
                    AppError::VersionConflict
                } else {
                    AppError::Internal(e.to_string())
                }
            })?;

        Ok(result)
    }

    async fn verify_evidence_ids(
        &self,
        record_id: Uuid,
        evidence_ids: &[Uuid],
    ) -> AppResult<bool> {
        if evidence_ids.is_empty() {
            return Ok(false);
        }
        let record_id_str = record_id.to_string();
        let ids: Vec<String> = evidence_ids.iter().map(|u| u.to_string()).collect();

        let count = self
            .db
            .with_connection(move |conn| -> anyhow::Result<i64> {
                let placeholders: Vec<String> = (1..=ids.len()).map(|i| format!("?{}", i + 1)).collect();
                let sql = format!(
                    "SELECT COUNT(*) FROM attachments WHERE visit_record_id = ?1 AND id IN ({})",
                    placeholders.join(", ")
                );
                let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> =
                    vec![Box::new(record_id_str)];
                for id in &ids {
                    params_vec.push(Box::new(id.clone()));
                }
                let params_refs: Vec<&dyn rusqlite::ToSql> =
                    params_vec.iter().map(|p| p.as_ref()).collect();
                let count: i64 = conn.query_row(&sql, params_refs.as_slice(), |row| row.get(0))?;
                Ok(count)
            })
            .await
            .map_err(|e| AppError::Internal(e.to_string()))?;

        Ok(count == evidence_ids.len() as i64)
    }

    pub async fn batch_process(
        &self,
        user: &AuthUser,
        req: BatchProcessRequest,
    ) -> AppResult<BatchProcessResult> {
        let total = req.record_ids.len();
        let mut results = Vec::with_capacity(total);
        let mut success_count = 0;

        if req.expected_versions.len() != total {
            for rid in &req.record_ids {
                results.push(BatchProcessItemResult {
                    record_id: *rid,
                    success: false,
                    error: Some(format!(
                        "参数不匹配：expected_versions 长度({}) != record_ids 长度({})",
                        req.expected_versions.len(),
                        total
                    )),
                    error_type: Some("invalid_request".to_string()),
                });
            }
            return Ok(BatchProcessResult {
                total,
                success: 0,
                failed: total,
                results,
            });
        }
        if req.evidence_ids_per_record.len() != total {
            for rid in &req.record_ids {
                results.push(BatchProcessItemResult {
                    record_id: *rid,
                    success: false,
                    error: Some(format!(
                        "参数不匹配：evidence_ids_per_record 长度({}) != record_ids 长度({})",
                        req.evidence_ids_per_record.len(),
                        total
                    )),
                    error_type: Some("invalid_request".to_string()),
                });
            }
            return Ok(BatchProcessResult {
                total,
                success: 0,
                failed: total,
                results,
            });
        }

        for (i, rid) in req.record_ids.iter().enumerate() {
            let expected_version = req.expected_versions.get(i).copied().unwrap_or(1);
            let evidence_ids = req
                .evidence_ids_per_record
                .get(i)
                .cloned()
                .filter(|v| !v.is_empty());
            match self
                .update_status(
                    user,
                    *rid,
                    UpdateStatusRequest {
                        target_status: req.target_status,
                        expected_version,
                        comment: req.comment.clone(),
                        evidence_ids,
                        exception_reason: None,
                    },
                )
                .await
            {
                Ok(_) => {
                    success_count += 1;
                    results.push(BatchProcessItemResult {
                        record_id: *rid,
                        success: true,
                        error: None,
                        error_type: None,
                    });
                }
                Err(e) => {
                    let error_type = match &e {
                        AppError::VersionConflict => Some("version_conflict".to_string()),
                        AppError::StatusConflict { .. } => Some("status_conflict".to_string()),
                        AppError::MissingEvidence(_) => Some("missing_evidence".to_string()),
                        AppError::UnauthorizedAction => Some("unauthorized".to_string()),
                        AppError::NotFound => Some("not_found".to_string()),
                        AppError::Forbidden => Some("forbidden".to_string()),
                        _ => Some("unknown".to_string()),
                    };
                    results.push(BatchProcessItemResult {
                        record_id: *rid,
                        success: false,
                        error: Some(e.to_string()),
                        error_type,
                    });
                }
            }
        }

        Ok(BatchProcessResult {
            total,
            success: success_count,
            failed: total - success_count,
            results,
        })
    }

    pub async fn create_attachment(
        &self,
        user: &AuthUser,
        record_id: Uuid,
        req: CreateAttachmentRequest,
    ) -> AppResult<Attachment> {
        self.get_visit_record_by_id(record_id).await?;

        let user_clone = user.clone();
        let result = self
            .db
            .with_connection_mut(move |conn| -> anyhow::Result<Attachment> {
                let id = Uuid::new_v4();
                let now = Utc::now();
                conn.execute(
                    r#"INSERT INTO attachments
                       (id, visit_record_id, file_name, file_type, file_size, evidence_type, uploaded_by, uploaded_at)
                       VALUES (?1,?2,?3,?4,?5,?6,?7,?8)"#,
                    params![
                        id.to_string(),
                        record_id.to_string(),
                        req.file_name,
                        req.file_type,
                        req.file_size,
                        req.evidence_type,
                        user_clone.id.to_string(),
                        now.to_rfc3339(),
                    ],
                )?;

                Ok(Attachment {
                    id,
                    visit_record_id: record_id,
                    file_name: req.file_name,
                    file_type: req.file_type,
                    file_size: req.file_size,
                    evidence_type: req.evidence_type,
                    uploaded_by: user_clone.id,
                    uploaded_at: now,
                })
            })
            .await
            .map_err(|e| AppError::Internal(e.to_string()))?;

        Ok(result)
    }

    pub async fn create_audit_note(
        &self,
        user: &AuthUser,
        record_id: Uuid,
        req: CreateAuditNoteRequest,
    ) -> AppResult<AuditNote> {
        self.get_visit_record_by_id(record_id).await?;

        let user_clone = user.clone();
        let result = self
            .db
            .with_connection_mut(move |conn| -> anyhow::Result<AuditNote> {
                let id = Uuid::new_v4();
                let now = Utc::now();
                conn.execute(
                    r#"INSERT INTO audit_notes
                       (id, visit_record_id, note_type, operator_id, operator_name, note, created_at)
                       VALUES (?1,?2,?3,?4,?5,?6,?7)"#,
                    params![
                        id.to_string(),
                        record_id.to_string(),
                        "general",
                        user_clone.id.to_string(),
                        user_clone.display_name,
                        req.note,
                        now.to_rfc3339(),
                    ],
                )?;

                Ok(AuditNote {
                    id,
                    visit_record_id: record_id,
                    note_type: "general".to_string(),
                    operator_id: user_clone.id,
                    operator_name: user_clone.display_name,
                    note: req.note,
                    created_at: now,
                })
            })
            .await
            .map_err(|e| AppError::Internal(e.to_string()))?;

        Ok(result)
    }

    pub async fn create_exception(
        &self,
        user: &AuthUser,
        record_id: Uuid,
        req: CreateExceptionRequest,
    ) -> AppResult<ExceptionReason> {
        self.get_visit_record_by_id(record_id).await?;

        let user_clone = user.clone();
        let result = self
            .db
            .with_connection_mut(move |conn| -> anyhow::Result<ExceptionReason> {
                let id = Uuid::new_v4();
                let now = Utc::now();
                conn.execute(
                    r#"INSERT INTO exception_reasons
                       (id, visit_record_id, reporter_id, reporter_name, exception_type, reason,
                        resolved, resolved_by, resolved_at, created_at)
                       VALUES (?1,?2,?3,?4,?5,?6,0,NULL,NULL,?7)"#,
                    params![
                        id.to_string(),
                        record_id.to_string(),
                        user_clone.id.to_string(),
                        user_clone.display_name,
                        req.exception_type,
                        req.reason,
                        now.to_rfc3339(),
                    ],
                )?;

                Ok(ExceptionReason {
                    id,
                    visit_record_id: record_id,
                    reporter_id: user_clone.id,
                    reporter_name: user_clone.display_name,
                    exception_type: req.exception_type,
                    reason: req.reason,
                    resolved: false,
                    resolved_by: None,
                    resolved_at: None,
                    created_at: now,
                })
            })
            .await
            .map_err(|e| AppError::Internal(e.to_string()))?;

        Ok(result)
    }

    pub async fn get_statistics(
        &self,
        _user: &AuthUser,
    ) -> AppResult<StatisticsResponse> {
        let result = self
            .db
            .with_connection(move |conn| -> anyhow::Result<StatisticsResponse> {
                let count_by_status = |status: VisitStatus| -> rusqlite::Result<i64> {
                    let s = "SELECT COUNT(*) FROM visit_records WHERE status = ?1";
                    let mut stmt = conn.prepare(s)?;
                    stmt.query_row(params![status.as_str()], |row| row.get(0))
                };

                let total_records: i64 = {
                    let s = "SELECT COUNT(*) FROM visit_records";
                    let mut stmt = conn.prepare(s)?;
                    stmt.query_row([], |row| row.get(0))?
                };

                let pending_dispatch = count_by_status(VisitStatus::PendingDispatch)?;
                let processing = count_by_status(VisitStatus::Processing)?;
                let closed = count_by_status(VisitStatus::Closed)?;

                let overdue_count: i64 = {
                    let s = "SELECT COUNT(*) FROM visit_records WHERE is_overdue = 1";
                    let mut stmt = conn.prepare(s)?;
                    stmt.query_row([], |row| row.get(0))?
                };

                let missing_materials: i64 = {
                    let s = "SELECT COUNT(*) FROM visit_records WHERE has_missing_materials = 1";
                    let mut stmt = conn.prepare(s)?;
                    stmt.query_row([], |row| row.get(0))?
                };

                let risk_high: i64 = {
                    let s = "SELECT COUNT(*) FROM visit_records WHERE risk_level = ?1";
                    let mut stmt = conn.prepare(s)?;
                    stmt.query_row(params![RiskLevel::High.as_str()], |row| row.get(0))?
                };

                let risk_critical: i64 = {
                    let s = "SELECT COUNT(*) FROM visit_records WHERE risk_level = ?1";
                    let mut stmt = conn.prepare(s)?;
                    stmt.query_row(params![RiskLevel::Critical.as_str()], |row| row.get(0))?
                };

                let mut by_risk = HashMap::new();
                for rl in [
                    RiskLevel::None,
                    RiskLevel::Low,
                    RiskLevel::Medium,
                    RiskLevel::High,
                    RiskLevel::Critical,
                ] {
                    let s = "SELECT COUNT(*) FROM visit_records WHERE risk_level = ?1";
                    let mut stmt = conn.prepare(s)?;
                    let c: i64 = stmt.query_row(params![rl.as_str()], |row| row.get(0))?;
                    by_risk.insert(rl.as_str().to_string(), c);
                }

                let mut by_status = HashMap::new();
                for st in [
                    VisitStatus::PendingDispatch,
                    VisitStatus::Processing,
                    VisitStatus::Closed,
                ] {
                    let c = count_by_status(st)?;
                    by_status.insert(st.as_str().to_string(), c);
                }

                Ok(StatisticsResponse {
                    total_records,
                    pending_dispatch,
                    processing,
                    closed,
                    overdue_count,
                    missing_materials,
                    risk_high,
                    risk_critical,
                    by_risk,
                    by_status,
                })
            })
            .await
            .map_err(|e| AppError::Internal(e.to_string()))?;

        Ok(result)
    }
}
