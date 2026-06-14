use chrono::Utc;
use sqlx::SqlitePool;
use uuid::Uuid;

use crate::models::*;
use crate::repository::Repository;

pub struct Service;

impl Service {
    pub async fn list_orders(
        pool: &SqlitePool,
        status: Option<&str>,
        role: Option<&str>,
        keyword: Option<&str>,
        page: i64,
        page_size: i64,
    ) -> Result<PaginatedResponse<ReplacementOrder>, ApiError> {
        let (orders, total) = Repository::list_orders(pool, status, role, keyword, page, page_size)
            .await
            .map_err(|e| ApiError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
            })?;
        Ok(PaginatedResponse {
            data: orders,
            total,
            page,
            page_size,
        })
    }

    pub async fn get_order_detail(pool: &SqlitePool, id: &str) -> Result<OrderDetail, ApiError> {
        let order = Repository::get_order(pool, id)
            .await
            .map_err(|e| ApiError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
            })?
            .ok_or_else(|| ApiError {
                code: "NOT_FOUND".to_string(),
                message: format!("Order {} not found", id),
            })?;

        let timeline = Repository::get_process_records(pool, id)
            .await
            .map_err(|e| ApiError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
            })?;

        let attachments = Repository::get_attachments(pool, id)
            .await
            .map_err(|e| ApiError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
            })?;

        let exception_reasons = Repository::get_exception_reasons(pool, id)
            .await
            .map_err(|e| ApiError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
            })?;

        let audit_notes = Repository::get_audit_notes(pool, id)
            .await
            .map_err(|e| ApiError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
            })?;

        let import_source = if let Some(ref batch_id) = order.import_batch_id {
            Repository::get_import_batch(pool, batch_id)
                .await
                .map_err(|e| ApiError {
                    code: "DB_ERROR".to_string(),
                    message: e.to_string(),
                })?
        } else {
            None
        };

        Ok(OrderDetail {
            order,
            timeline,
            attachments,
            exception_reasons,
            audit_notes,
            import_source,
        })
    }

    pub async fn create_order(
        pool: &SqlitePool,
        req: &CreateOrderRequest,
        user_id: &str,
        _role: &str,
    ) -> Result<ReplacementOrder, ApiError> {
        let now = Utc::now();
        let date_str = now.format("%Y%m%d").to_string();

        let count = Repository::count_orders(pool).await.map_err(|e| ApiError {
            code: "DB_ERROR".to_string(),
            message: e.to_string(),
        })?;

        let seq = (count + 1) as u32;
        let order_no = format!("RO-{}-{:04}", date_str, seq);

        let id = Uuid::new_v4().to_string();
        let now_str = now.format("%Y-%m-%d %H:%M:%S").to_string();

        let order = ReplacementOrder {
            id,
            order_no,
            station_name: req.station_name.clone(),
            spare_part_name: req.spare_part_name.clone(),
            spare_part_code: req.spare_part_code.clone(),
            quantity: req.quantity.unwrap_or(1),
            reason: req.reason.clone().unwrap_or_default(),
            related_work_order: req.related_work_order.clone(),
            status: "pending_review".to_string(),
            version: 1,
            current_handler: "engineer-001".to_string(),
            current_role: "engineer".to_string(),
            is_overdue: 0,
            has_exception: 0,
            import_batch_id: None,
            created_by: user_id.to_string(),
            created_at: now_str.clone(),
            updated_at: now_str,
        };

        Repository::create_order(pool, &order).await.map_err(|e| ApiError {
            code: "DB_ERROR".to_string(),
            message: e.to_string(),
        })?;

        let record = ProcessRecord {
            id: Uuid::new_v4().to_string(),
            order_id: order.id.clone(),
            role: "inspector".to_string(),
            handler: user_id.to_string(),
            action: "create".to_string(),
            from_status: "".to_string(),
            to_status: "pending_review".to_string(),
            version_from: 0,
            version_to: 1,
            remark: "创建备件更换单".to_string(),
            created_at: order.created_at.clone(),
        };
        Repository::create_process_record(pool, &record)
            .await
            .map_err(|e| ApiError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
            })?;

        Ok(order)
    }

    pub async fn process_order(
        pool: &SqlitePool,
        order_id: &str,
        req: &ProcessOrderRequest,
        user_id: &str,
        role: &str,
    ) -> Result<ReplacementOrder, ProcessError> {
        let order = Repository::get_order(pool, order_id)
            .await
            .map_err(|e| ProcessError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
                detail: "".to_string(),
                current_status: "".to_string(),
                current_version: 0,
            })?
            .ok_or_else(|| ProcessError {
                code: "NOT_FOUND".to_string(),
                message: format!("Order {} not found", order_id),
                detail: "".to_string(),
                current_status: "".to_string(),
                current_version: 0,
            })?;

        if req.version != order.version {
            return Err(ProcessError {
                code: "VERSION_MISMATCH".to_string(),
                message: "Version mismatch".to_string(),
                detail: format!(
                    "Request version {} does not match current version {}",
                    req.version, order.version
                ),
                current_status: order.status.clone(),
                current_version: order.version,
            });
        }

        if role != order.current_role {
            return Err(ProcessError {
                code: "ROLE_UNAUTHORIZED".to_string(),
                message: "Role not authorized for current step".to_string(),
                detail: format!(
                    "User {} with role '{}' is not in the current handler role '{}'",
                    user_id, role, order.current_role
                ),
                current_status: order.status.clone(),
                current_version: order.version,
            });
        }

        if order.current_handler != user_id {
            return Err(ProcessError {
                code: "NOT_CURRENT_HANDLER".to_string(),
                message: "Not the assigned handler".to_string(),
                detail: format!(
                    "User {} is not the current handler '{}'",
                    user_id, order.current_handler
                ),
                current_status: order.status.clone(),
                current_version: order.version,
            });
        }

        let (new_status, new_role, required_role, next_handler) = match req.action.as_str() {
            "approve" => {
                let required = match order.status.as_str() {
                    "pending_review" => "engineer",
                    _ => {
                        return Err(ProcessError {
                            code: "STATUS_CONFLICT".to_string(),
                            message: format!(
                                "Cannot approve order with status {}",
                                order.status
                            ),
                            detail: "approve action only allowed for pending_review status"
                                .to_string(),
                            current_status: order.status.clone(),
                            current_version: order.version,
                        })
                    }
                };
                ("approved", "manager", required, "manager-001".to_string())
            }
            "return" => match order.status.as_str() {
                "pending_review" => ("returned", "inspector", "engineer", "inspector-001".to_string()),
                "approved" => ("returned", "inspector", "manager", "inspector-001".to_string()),
                _ => {
                    return Err(ProcessError {
                        code: "STATUS_CONFLICT".to_string(),
                        message: format!(
                            "Cannot return order with status {}",
                            order.status
                        ),
                        detail: "return action only allowed for pending_review or approved status"
                            .to_string(),
                        current_status: order.status.clone(),
                        current_version: order.version,
                    })
                }
            },
            "sync" => {
                if order.status != "approved" {
                    return Err(ProcessError {
                        code: "STATUS_CONFLICT".to_string(),
                        message: format!(
                            "Cannot sync order with status {}",
                            order.status
                        ),
                        detail: "sync action only allowed for approved status".to_string(),
                        current_status: order.status.clone(),
                        current_version: order.version,
                    });
                }
                ("synced", "manager", "manager", "manager-001".to_string())
            }
            "resubmit" => {
                if order.status != "returned" {
                    return Err(ProcessError {
                        code: "STATUS_CONFLICT".to_string(),
                        message: format!(
                            "Cannot resubmit order with status {}",
                            order.status
                        ),
                        detail: "resubmit action only allowed for returned status".to_string(),
                        current_status: order.status.clone(),
                        current_version: order.version,
                    });
                }
                ("pending_review", "engineer", "inspector", "engineer-001".to_string())
            }
            _ => {
                return Err(ProcessError {
                    code: "INVALID_ACTION".to_string(),
                    message: format!("Invalid action: {}", req.action),
                    detail: "Allowed actions: approve, return, sync, resubmit".to_string(),
                    current_status: order.status.clone(),
                    current_version: order.version,
                })
            }
        };

        if role != required_role {
            return Err(ProcessError {
                code: "ROLE_UNAUTHORIZED".to_string(),
                message: "Role not authorized for this action".to_string(),
                detail: format!(
                    "Role '{}' is not authorized. Required role: '{}'",
                    role, required_role
                ),
                current_status: order.status.clone(),
                current_version: order.version,
            });
        }

        if req.action == "approve" && order.status == "pending_review" {
            let evidence_count = Repository::count_evidence_attachments(pool, order_id)
                .await
                .map_err(|e| ProcessError {
                    code: "DB_ERROR".to_string(),
                    message: e.to_string(),
                    detail: "".to_string(),
                    current_status: order.status.clone(),
                    current_version: order.version,
                })?;
            if evidence_count == 0 {
                return Err(ProcessError {
                    code: "MISSING_EVIDENCE".to_string(),
                    message: "Evidence attachment required for approval".to_string(),
                    detail: "At least 1 evidence attachment is required to approve a pending_review order".to_string(),
                    current_status: order.status.clone(),
                    current_version: order.version,
                });
            }
        }

        if req.action == "sync" && order.status == "approved" {
            let evidence_count = Repository::count_evidence_attachments(pool, order_id)
                .await
                .map_err(|e| ProcessError {
                    code: "DB_ERROR".to_string(),
                    message: e.to_string(),
                    detail: "".to_string(),
                    current_status: order.status.clone(),
                    current_version: order.version,
                })?;
            if evidence_count == 0 {
                return Err(ProcessError {
                    code: "MISSING_EVIDENCE".to_string(),
                    message: "Evidence attachment required for sync".to_string(),
                    detail: "At least 1 evidence attachment is required to sync an approved order".to_string(),
                    current_status: order.status.clone(),
                    current_version: order.version,
                });
            }
        }

        let fresh_order = Repository::get_order(pool, order_id)
            .await
            .map_err(|e| ProcessError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
                detail: "".to_string(),
                current_status: "".to_string(),
                current_version: 0,
            })?
            .ok_or_else(|| ProcessError {
                code: "NOT_FOUND".to_string(),
                message: "Order not found".to_string(),
                detail: "".to_string(),
                current_status: "".to_string(),
                current_version: 0,
            })?;

        if fresh_order.version != req.version || fresh_order.status != order.status {
            return Err(ProcessError {
                code: "DUPLICATE_SUBMISSION".to_string(),
                message: "Order was already processed".to_string(),
                detail: "The order status has changed since you loaded it".to_string(),
                current_status: fresh_order.status.clone(),
                current_version: fresh_order.version,
            });
        }

        let new_version = order.version + 1;
        let has_exception = if req.exception_reason.is_some() { 1 } else { order.has_exception };

        Repository::update_order_status(
            pool,
            order_id,
            new_status,
            new_version,
            &next_handler,
            new_role,
            has_exception,
        )
        .await
        .map_err(|e| ProcessError {
            code: "DB_ERROR".to_string(),
            message: e.to_string(),
            detail: "".to_string(),
            current_status: order.status.clone(),
            current_version: order.version,
        })?;

        let now_str = Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();

        let record = ProcessRecord {
            id: Uuid::new_v4().to_string(),
            order_id: order_id.to_string(),
            role: role.to_string(),
            handler: user_id.to_string(),
            action: req.action.clone(),
            from_status: order.status.clone(),
            to_status: new_status.to_string(),
            version_from: order.version,
            version_to: new_version,
            remark: req.remark.clone().unwrap_or_default(),
            created_at: now_str.clone(),
        };
        Repository::create_process_record(pool, &record)
            .await
            .map_err(|e| ProcessError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
                detail: "".to_string(),
                current_status: new_status.to_string(),
                current_version: new_version,
            })?;

        let note_content = match req.action.as_str() {
            "approve" => format!("{} 审批通过", user_id),
            "return" => format!("{} 退回", user_id),
            "sync" => format!("{} 同步完成", user_id),
            "resubmit" => format!("{} 重新提交", user_id),
            _ => format!("{} {}", user_id, req.action),
        };
        let audit_note = AuditNote {
            id: Uuid::new_v4().to_string(),
            order_id: order_id.to_string(),
            content: note_content,
            operator: user_id.to_string(),
            role: role.to_string(),
            created_at: now_str.clone(),
        };
        Repository::create_audit_note(pool, &audit_note)
            .await
            .map_err(|e| ProcessError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
                detail: "".to_string(),
                current_status: new_status.to_string(),
                current_version: new_version,
            })?;

        if let Some(ref exc_reason) = req.exception_reason {
            let exc = ExceptionReason {
                id: Uuid::new_v4().to_string(),
                order_id: order_id.to_string(),
                r#type: req.action.clone(),
                description: exc_reason.clone(),
                created_by: user_id.to_string(),
                created_at: now_str,
            };
            Repository::create_exception_reason(pool, &exc)
                .await
                .map_err(|e| ProcessError {
                    code: "DB_ERROR".to_string(),
                    message: e.to_string(),
                    detail: "".to_string(),
                    current_status: new_status.to_string(),
                    current_version: new_version,
                })?;
        }

        let updated = Repository::get_order(pool, order_id)
            .await
            .map_err(|e| ProcessError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
                detail: "".to_string(),
                current_status: new_status.to_string(),
                current_version: new_version,
            })?
            .ok_or_else(|| ProcessError {
                code: "NOT_FOUND".to_string(),
                message: "Order not found after update".to_string(),
                detail: "".to_string(),
                current_status: new_status.to_string(),
                current_version: new_version,
            })?;

        Ok(updated)
    }

    pub async fn batch_process(
        pool: &SqlitePool,
        req: &BatchProcessRequest,
        user_id: &str,
        role: &str,
    ) -> BatchProcessResponse {
        let total = req.order_ids.len();
        let mut success_count = 0;
        let mut fail_count = 0;
        let mut results = Vec::new();

        for oid in &req.order_ids {
            let order = match Repository::get_order(pool, oid).await {
                Ok(Some(o)) => o,
                Ok(None) => {
                    fail_count += 1;
                    results.push(BatchProcessResult {
                        order_id: oid.clone(),
                        order_no: "".to_string(),
                        success: false,
                        error: Some("Order not found".to_string()),
                        error_code: Some("NOT_FOUND".to_string()),
                    });
                    continue;
                }
                Err(e) => {
                    fail_count += 1;
                    results.push(BatchProcessResult {
                        order_id: oid.clone(),
                        order_no: "".to_string(),
                        success: false,
                        error: Some(e.to_string()),
                        error_code: Some("DB_ERROR".to_string()),
                    });
                    continue;
                }
            };

            let process_req = ProcessOrderRequest {
                action: req.action.clone(),
                remark: req.remark.clone(),
                version: order.version,
                exception_reason: None,
            };

            match Self::process_order(pool, oid, &process_req, user_id, role).await {
                Ok(_) => {
                    success_count += 1;
                    results.push(BatchProcessResult {
                        order_id: oid.clone(),
                        order_no: order.order_no.clone(),
                        success: true,
                        error: None,
                        error_code: None,
                    });
                }
                Err(e) => {
                    fail_count += 1;
                    let note = AuditNote {
                        id: Uuid::new_v4().to_string(),
                        order_id: oid.clone(),
                        content: format!(
                            "批量处理失败: {}, 错误码: {}, 来源: 批量{}",
                            e.message,
                            e.code,
                            req.action
                        ),
                        operator: user_id.to_string(),
                        role: role.to_string(),
                        created_at: Utc::now().format("%Y-%m-%d %H:%M:%S").to_string(),
                    };
                    let _ = Repository::create_audit_note(pool, &note).await;

                    let proc_record = ProcessRecord {
                        id: Uuid::new_v4().to_string(),
                        order_id: oid.clone(),
                        role: role.to_string(),
                        handler: user_id.to_string(),
                        action: format!("batch_{}_fail", req.action),
                        from_status: order.status.clone(),
                        to_status: order.status.clone(),
                        version_from: order.version,
                        version_to: order.version,
                        remark: format!("批量处理失败: {} [重试来源: 批量{}]", e.message, req.action),
                        created_at: Utc::now().format("%Y-%m-%d %H:%M:%S").to_string(),
                    };
                    let _ = Repository::create_process_record(pool, &proc_record).await;

                    results.push(BatchProcessResult {
                        order_id: oid.clone(),
                        order_no: order.order_no.clone(),
                        success: false,
                        error: Some(e.message),
                        error_code: Some(e.code),
                    });
                }
            }
        }

        BatchProcessResponse {
            total,
            success_count,
            fail_count,
            results,
        }
    }

    pub async fn import_orders(
        pool: &SqlitePool,
        req: &ImportRequest,
        user_id: &str,
    ) -> Result<ImportResponse, ApiError> {
        let now = Utc::now();
        let date_str = now.format("%Y%m%d").to_string();

        let batch_count = Repository::count_import_batches(pool).await.map_err(|e| ApiError {
            code: "DB_ERROR".to_string(),
            message: e.to_string(),
        })?;

        let batch_seq = (batch_count + 1) as u32;
        let batch_no = format!("IMP-{}-{:04}", date_str, batch_seq);
        let batch_id = Uuid::new_v4().to_string();
        let now_str = now.format("%Y-%m-%d %H:%M:%S").to_string();

        let total = req.orders.len();

        let batch = ImportBatch {
            id: batch_id.clone(),
            batch_no: batch_no.clone(),
            source: req.source.clone(),
            total: total as i32,
            success_count: 0,
            fail_count: 0,
            conflict_count: 0,
            imported_by: user_id.to_string(),
            imported_at: now_str.clone(),
        };
        Repository::create_import_batch(pool, &batch)
            .await
            .map_err(|e| ApiError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
            })?;

        let mut success_count = 0;
        let mut fail_count = 0;
        let mut conflict_count = 0;
        let mut results = Vec::new();

        for (idx, item) in req.orders.iter().enumerate() {
            let existing = Repository::find_order_by_station_and_part(
                pool,
                &item.station_name,
                &item.spare_part_code,
            )
            .await
            .map_err(|e| ApiError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
            })?;

            let order_no = format!("RO-{}-{:04}", date_str, total as u32 - idx as u32);

            if let Some(ex) = existing {
                conflict_count += 1;
                let (conflict_type, error, differences) = if ex.station_name == item.station_name
                    && ex.spare_part_code == item.spare_part_code
                    && ex.spare_part_name == item.spare_part_name
                    && ex.quantity != item.quantity.unwrap_or(1)
                {
                    (
                        "online_offline_conflict".to_string(),
                        "Quantity differs from existing order".to_string(),
                        Some(format!(
                            "existing_quantity={}, new_quantity={}",
                            ex.quantity,
                            item.quantity.unwrap_or(1)
                        )),
                    )
                } else {
                    (
                        "duplicate_backfill".to_string(),
                        "Duplicate station+spare_part combination".to_string(),
                        None,
                    )
                };

                let result = ImportResult {
                    id: Uuid::new_v4().to_string(),
                    batch_id: batch_id.clone(),
                    row_index: idx as i32,
                    order_no,
                    success: 0,
                    conflict_type: Some(conflict_type.clone()),
                    error: Some(error.clone()),
                    differences: differences.clone(),
                };
                Repository::create_import_result(pool, &result)
                    .await
                    .map_err(|e| ApiError {
                        code: "DB_ERROR".to_string(),
                        message: e.to_string(),
                    })?;

                let audit_note = AuditNote {
                    id: Uuid::new_v4().to_string(),
                    order_id: ex.id.clone(),
                    content: format!(
                        "导入冲突: 批次号 {}, 类型: {}, 差异: {}",
                        batch_no,
                        conflict_type,
                        differences.clone().unwrap_or_else(|| "无".to_string())
                    ),
                    operator: user_id.to_string(),
                    role: "inspector".to_string(),
                    created_at: now_str.clone(),
                };
                let _ = Repository::create_audit_note(pool, &audit_note).await;

                results.push(ImportResultItem {
                    row_index: idx,
                    order_no: result.order_no.clone(),
                    success: false,
                    conflict_type: result.conflict_type.clone(),
                    error: result.error.clone(),
                    differences: result.differences.clone(),
                });
            } else {
                let id = Uuid::new_v4().to_string();
                let order = ReplacementOrder {
                    id: id.clone(),
                    order_no: order_no.clone(),
                    station_name: item.station_name.clone(),
                    spare_part_name: item.spare_part_name.clone(),
                    spare_part_code: item.spare_part_code.clone(),
                    quantity: item.quantity.unwrap_or(1),
                    reason: item.reason.clone().unwrap_or_default(),
                    related_work_order: None,
                    status: "pending_review".to_string(),
                    version: 1,
                    current_handler: "engineer-001".to_string(),
                    current_role: "engineer".to_string(),
                    is_overdue: 0,
                    has_exception: 0,
                    import_batch_id: Some(batch_id.clone()),
                    created_by: user_id.to_string(),
                    created_at: now_str.clone(),
                    updated_at: now_str.clone(),
                };

                match Repository::create_order(pool, &order).await {
                    Ok(_) => {
                        success_count += 1;

                        let proc_record = ProcessRecord {
                            id: Uuid::new_v4().to_string(),
                            order_id: id.clone(),
                            role: "inspector".to_string(),
                            handler: user_id.to_string(),
                            action: "import".to_string(),
                            from_status: "".to_string(),
                            to_status: "pending_review".to_string(),
                            version_from: 0,
                            version_to: 1,
                            remark: format!(
                                "导入批次: {}, 来源: {}",
                                batch_no,
                                req.source
                            ),
                            created_at: now_str.clone(),
                        };
                        let _ = Repository::create_process_record(pool, &proc_record).await;

                        let audit_note = AuditNote {
                            id: Uuid::new_v4().to_string(),
                            order_id: id.clone(),
                            content: format!(
                                "批量导入创建，批次号: {}，来源: {}",
                                batch_no,
                                req.source
                            ),
                            operator: user_id.to_string(),
                            role: "inspector".to_string(),
                            created_at: now_str.clone(),
                        };
                        let _ = Repository::create_audit_note(pool, &audit_note).await;

                        let result = ImportResult {
                            id: Uuid::new_v4().to_string(),
                            batch_id: batch_id.clone(),
                            row_index: idx as i32,
                            order_no: order_no.clone(),
                            success: 1,
                            conflict_type: None,
                            error: None,
                            differences: None,
                        };
                        Repository::create_import_result(pool, &result)
                            .await
                            .map_err(|e| ApiError {
                                code: "DB_ERROR".to_string(),
                                message: e.to_string(),
                            })?;

                        results.push(ImportResultItem {
                            row_index: idx,
                            order_no,
                            success: true,
                            conflict_type: None,
                            error: None,
                            differences: None,
                        });
                    }
                    Err(e) => {
                        fail_count += 1;
                        let result = ImportResult {
                            id: Uuid::new_v4().to_string(),
                            batch_id: batch_id.clone(),
                            row_index: idx as i32,
                            order_no: order_no.clone(),
                            success: 0,
                            conflict_type: Some("overwrite_request".to_string()),
                            error: Some(e.to_string()),
                            differences: None,
                        };
                        Repository::create_import_result(pool, &result)
                            .await
                            .map_err(|e2| ApiError {
                                code: "DB_ERROR".to_string(),
                                message: e2.to_string(),
                            })?;

                        results.push(ImportResultItem {
                            row_index: idx,
                            order_no,
                            success: false,
                            conflict_type: Some("overwrite_request".to_string()),
                            error: Some("Failed to create order".to_string()),
                            differences: None,
                        });
                    }
                }
            }
        }

        Repository::update_import_batch_counts(pool, &batch_id, success_count as i32, fail_count as i32, conflict_count as i32)
            .await
            .map_err(|e| ApiError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
            })?;

        Ok(ImportResponse {
            batch_id,
            batch_no,
            total,
            success_count,
            fail_count,
            conflict_count,
            results,
        })
    }

    pub async fn get_import_batch_detail(
        pool: &SqlitePool,
        batch_id: &str,
    ) -> Result<serde_json::Value, ApiError> {
        let batch = Repository::get_import_batch(pool, batch_id)
            .await
            .map_err(|e| ApiError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
            })?
            .ok_or_else(|| ApiError {
                code: "NOT_FOUND".to_string(),
                message: format!("Import batch {} not found", batch_id),
            })?;

        let results = Repository::get_import_results(pool, batch_id)
            .await
            .map_err(|e| ApiError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
            })?;

        Ok(serde_json::json!({
            "batch": batch,
            "results": results,
        }))
    }

    pub async fn get_audit_trail(
        pool: &SqlitePool,
        order_id: Option<&str>,
        role: Option<&str>,
        action: Option<&str>,
        start_date: Option<&str>,
        end_date: Option<&str>,
        page: i64,
        page_size: i64,
    ) -> Result<PaginatedResponse<ProcessRecord>, ApiError> {
        let (records, total) = Repository::get_audit_trail(
            pool, order_id, role, action, start_date, end_date, page, page_size,
        )
        .await
        .map_err(|e| ApiError {
            code: "DB_ERROR".to_string(),
            message: e.to_string(),
        })?;

        Ok(PaginatedResponse {
            data: records,
            total,
            page,
            page_size,
        })
    }

    pub async fn add_attachment(
        pool: &SqlitePool,
        order_id: &str,
        req: &CreateAttachmentRequest,
        user_id: &str,
    ) -> Result<Attachment, ApiError> {
        let _order = Repository::get_order(pool, order_id)
            .await
            .map_err(|e| ApiError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
            })?
            .ok_or_else(|| ApiError {
                code: "NOT_FOUND".to_string(),
                message: format!("Order {} not found", order_id),
            })?;

        let now_str = Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();
        let att = Attachment {
            id: Uuid::new_v4().to_string(),
            order_id: order_id.to_string(),
            filename: req.filename.clone(),
            file_type: req.file_type.clone(),
            file_size: req.file_size.unwrap_or(0),
            file_path: "".to_string(),
            is_evidence: req.is_evidence.unwrap_or(0),
            uploaded_by: user_id.to_string(),
            uploaded_at: now_str,
        };

        Repository::create_attachment(pool, &att)
            .await
            .map_err(|e| ApiError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
            })?;

        Ok(att)
    }

    pub async fn get_order_attachments(
        pool: &SqlitePool,
        order_id: &str,
    ) -> Result<Vec<Attachment>, ApiError> {
        Repository::get_attachments(pool, order_id)
            .await
            .map_err(|e| ApiError {
                code: "DB_ERROR".to_string(),
                message: e.to_string(),
            })
    }
}
