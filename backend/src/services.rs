use crate::db::calculate_overdue;
use crate::errors::AppError;
use crate::models::*;
use chrono::Utc;
use sqlx::SqlitePool;
use uuid::Uuid;

pub struct OrderService;

impl OrderService {
    pub fn validate_role_permission(role: &str, action: &str) -> Result<(), AppError> {
        let allowed: Vec<&str> = match action {
            "create" | "dispatch" => vec!["planner"],
            "process" => vec!["foreman"],
            "review" | "close" => vec!["manager"],
            "return" => vec!["planner", "foreman", "manager"],
            _ => vec!["planner", "foreman", "manager"],
        };
        
        if !allowed.contains(&role) {
            return Err(AppError::PermissionDenied(format!(
                "角色{}无权限执行操作{}", role, action
            )));
        }
        Ok(())
    }

    pub fn validate_status_transition(
        current_status: &str,
        action: &str,
        current_handler: &str,
        current_user: &str,
    ) -> Result<(String, String, String), AppError> {
        let (status_from, status_to, next_handler) = match (current_status, action) {
            ("pending_dispatch", "dispatch") => ("pending_dispatch", "processing", "foreman"),
            ("pending_dispatch", "return") => ("pending_dispatch", "returned", "planner"),
            ("returned", "dispatch") => ("returned", "processing", "foreman"),
            ("processing", "process") => ("processing", "processing", "manager"),
            ("processing", "return") => ("processing", "returned", "planner"),
            ("processing", "review") => ("processing", "closed", "manager"),
            ("closed", "review") => ("closed", "closed", "manager"),
            _ => {
                return Err(AppError::StatusConflict(format!(
                    "状态{}不允许执行操作{}", current_status, action
                )))
            }
        };

        if current_handler.trim() != current_user {
            return Err(AppError::PermissionDenied(format!(
                "当前处理人应为{}，但操作用户为{}", current_handler, current_user
            )));
        }

        Ok((
            status_from.to_string(),
            status_to.to_string(),
            next_handler.to_string(),
        ))
    }

    pub fn validate_required_fields(
        action: &str,
        result: &Option<String>,
        return_reason: &Option<String>,
        correction_reason: &Option<String>,
        has_evidence: &Option<bool>,
        evidence_required: i32,
    ) -> Result<(), AppError> {
        if evidence_required > 0 && has_evidence.unwrap_or(false) == false {
            return Err(AppError::MissingEvidence("需要提供处理证据".to_string()));
        }

        match action {
            "return" => {
                if return_reason.as_ref().map_or(true, |r| r.is_empty()) {
                    return Err(AppError::ValidationError(
                        "退回操作必须填写退回原因".to_string(),
                    ));
                }
            }
            "process" => {
                if result.as_ref().map_or(true, |r| r.is_empty()) {
                    return Err(AppError::ValidationError(
                        "处理操作必须填写处理结果".to_string(),
                    ));
                }
            }
            "dispatch" => {
                if correction_reason.as_ref().map_or(true, |r| r.is_empty()) {
                    return Err(AppError::ValidationError(
                        "派发操作必须填写补正原因".to_string(),
                    ));
                }
            }
            _ => {}
        }
        Ok(())
    }

    pub fn generate_order_no() -> String {
        let now = Utc::now();
        format!(
            "INSP-{}-{:04}",
            now.format("%Y-%m"),
            Uuid::new_v4().as_u128() % 10000
        )
    }
}

pub async fn create_order(
    pool: &SqlitePool,
    claims: &Claims,
    req: &CreateOrderRequest,
) -> Result<i64, AppError> {
    if claims.role != "planner" {
        return Err(AppError::PermissionDenied("只有生产计划员可以创建设备点检单".into()));
    }

    let order_no = OrderService::generate_order_no();
    let abnormal_tags = req.abnormal_tags.as_ref()
        .map(|tags| serde_json::to_string(tags).unwrap_or_else(|_| "[]".to_string()))
        .unwrap_or_else(|| "[]".to_string());

    let mut tx = pool.begin().await?;

    let result = sqlx::query_unchecked!(
        r#"
        INSERT INTO inspection_orders 
        (order_no, title, description, equipment_code, equipment_name, priority, 
         deadline, responsible_person, current_handler, created_by, abnormal_tags, work_type)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#,
        order_no,
        req.title,
        req.description,
        req.equipment_code,
        req.equipment_name,
        req.priority,
        req.deadline,
        req.responsible_person,
        "planner",
        claims.username,
        abnormal_tags,
        req.work_type
    )
    .execute(&mut *tx)
    .await?;

    let order_id = result.last_insert_rowid();

    let record_result = Some("创建设备点检单");
    let record_desc = req.description.as_deref();
    sqlx::query_unchecked!(
        r#"
        INSERT INTO processing_records 
        (order_id, order_version, action, status_to, handler_role, 
        handler_username, handler_name, result, audit_remark, evidence_required, has_evidence)
        VALUES (?, 1, 'create', 'pending_dispatch', ?, ?, ?, ?, ?, 0, 1)
        "#,
        order_id,
        claims.role,
        claims.username,
        claims.name,
        record_result,
        record_desc,
    )
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(order_id)
}

pub async fn process_order(
    pool: &SqlitePool,
    claims: &Claims,
    req: &ProcessOrderRequest,
) -> Result<(), AppError> {
    let mut tx = pool.begin().await?;

    let order = sqlx::query_as_unchecked!(
        InspectionOrder,
        "SELECT * FROM inspection_orders WHERE id = ?",
        req.order_id
    )
    .fetch_one(&mut *tx)
    .await?;

    if order.current_version != req.current_version {
        return Err(AppError::VersionConflict(format!(
            "版本冲突：当前版本{}，提交版本{}", order.current_version, req.current_version
        )));
    }

    OrderService::validate_role_permission(&claims.role, &req.action)?;

    let expected_handler = order.current_handler.clone().unwrap_or_default();
    let (status_from, status_to, next_handler) = OrderService::validate_status_transition(
        &order.status,
        &req.action,
        &expected_handler,
        &claims.username,
    )?;

    let last_record = sqlx::query_as_unchecked!(
        ProcessingRecord,
        "SELECT * FROM processing_records WHERE order_id = ? ORDER BY id DESC LIMIT 1",
        req.order_id
    )
    .fetch_optional(&mut *tx)
    .await?;

    let evidence_required = last_record.as_ref().map(|r| r.evidence_required).unwrap_or(0);

    if req.action == "return" {
        if let Some(last) = &last_record {
            if last.handler_username == claims.username {
                return Err(AppError::BusinessError("不能退回自己处理的单据".to_string()));
            }
        }
    }

    OrderService::validate_required_fields(
        &req.action,
        &req.result,
        &req.return_reason,
        &req.correction_reason,
        &req.has_evidence,
        evidence_required,
    )?;

    let new_version = order.current_version + 1;
    let next_handler_val = Some(next_handler.as_str());

    let update_result = sqlx::query_unchecked!(
        r#"
        UPDATE inspection_orders 
        SET status = ?, current_version = ?, current_handler = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND current_version = ?
        "#,
        status_to,
        new_version,
        next_handler_val,
        req.order_id,
        req.current_version
    )
    .execute(&mut *tx)
    .await?;

    if update_result.rows_affected() == 0 {
        return Err(AppError::StatusConflict(format!(
            "单据{}状态已变更，请刷新后重试", req.order_id
        )));
    }

    let status_from_val = Some(status_from.as_str());
    let has_evidence_val = req.has_evidence.unwrap_or(false) as i32;

    let record_id = sqlx::query_unchecked!(
        r#"
        INSERT INTO processing_records 
        (order_id, order_version, action, status_from, status_to, handler_role, 
        handler_username, handler_name, result, return_reason, correction_reason, audit_remark, 
        evidence_required, has_evidence, abnormal_reason)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#,
        req.order_id,
        new_version,
        req.action,
        status_from_val,
        status_to,
        claims.role,
        claims.username,
        claims.name,
        req.result,
        req.return_reason,
        req.correction_reason,
        req.audit_remark,
        evidence_required,
        has_evidence_val,
        req.evidence_note,
    )
    .execute(&mut *tx)
    .await?
    .last_insert_rowid();

    let (overdue_status, overdue_days) = calculate_overdue(order.deadline);
    if overdue_status == "overdue" && (req.action == "process" || req.action == "dispatch") {
        let evidence_json = serde_json::json!({
            "overdue_days": overdue_days,
            "action": &req.action,
            "responsible_person": &order.responsible_person
        }).to_string();

        let desc = format!("逾期{}天处理，责任人：{}", overdue_days, order.responsible_person);
        let detected_by_val = "system";
        let evidence_val = Some(evidence_json.as_str());

        sqlx::query_unchecked!(
            r#"
            INSERT INTO abnormal_logs 
            (order_id, record_id, abnormal_type, description, detected_by, evidence_data)
            VALUES (?, ?, 'timeout_process', ?, ?, ?)
            "#,
            req.order_id,
            record_id,
            desc,
            detected_by_val,
            evidence_val,
        )
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await?;
    Ok(())
}

pub async fn batch_process_orders(
    pool: &SqlitePool,
    claims: &Claims,
    req: &BatchProcessRequest,
) -> Result<BatchProcessResponse, AppError> {
    let mut results = Vec::new();
    let mut success_count = 0;
    let mut failure_count = 0;

    for action_req in &req.actions {
        let order = sqlx::query_as_unchecked!(
            InspectionOrder,
            "SELECT * FROM inspection_orders WHERE id = ?",
            action_req.order_id
        )
        .fetch_optional(pool)
        .await;

        match order {
            Ok(Some(order)) => {
                match process_single_in_tx(pool, claims, action_req, &order).await {
                    Ok(_) => {
                        success_count += 1;
                        results.push(BatchResultItem {
                            order_id: action_req.order_id,
                            order_no: order.order_no.clone(),
                            success: true,
                            message: "处理成功".to_string(),
                            error_code: None,
                        });
                    }
                    Err(e) => {
                        failure_count += 1;
                        let error_code = match &e {
                            AppError::PermissionDenied(_) => "PERMISSION_DENIED",
                            AppError::StatusConflict(_) => "STATUS_CONFLICT",
                            AppError::VersionConflict(_) => "VERSION_CONFLICT",
                            AppError::MissingEvidence(_) => "MISSING_EVIDENCE",
                            AppError::ValidationError(_) => "VALIDATION_ERROR",
                            AppError::BusinessError(_) => "BUSINESS_ERROR",
                            _ => "UNKNOWN_ERROR",
                        };
                        results.push(BatchResultItem {
                            order_id: action_req.order_id,
                            order_no: order.order_no.clone(),
                            success: false,
                            message: e.to_string(),
                            error_code: Some(error_code.to_string()),
                        });
                    }
                }
            }
            Ok(None) => {
                failure_count += 1;
                results.push(BatchResultItem {
                    order_id: action_req.order_id,
                    order_no: "UNKNOWN".to_string(),
                    success: false,
                    message: "单据不存在".to_string(),
                    error_code: Some("NOT_FOUND".to_string()),
                });
            }
            Err(e) => {
                failure_count += 1;
                results.push(BatchResultItem {
                    order_id: action_req.order_id,
                    order_no: "UNKNOWN".to_string(),
                    success: false,
                    message: format!("数据库错误: {}", e),
                    error_code: Some("DB_ERROR".to_string()),
                });
            }
        }
    }

    Ok(BatchProcessResponse {
        total: results.len() as i32,
        success_count,
        failure_count,
        results,
    })
}

async fn process_single_in_tx(
    pool: &SqlitePool,
    claims: &Claims,
    req: &ProcessOrderRequest,
    order: &InspectionOrder,
) -> Result<(), AppError> {
    let mut tx = pool.begin().await?;

    if order.current_version != req.current_version {
        return Err(AppError::VersionConflict(format!(
            "版本冲突：当前版本{}，提交版本{}", order.current_version, req.current_version
        )));
    }

    OrderService::validate_role_permission(&claims.role, &req.action)?;

    let expected_handler = order.current_handler.clone().unwrap_or_default();
    let (status_from, status_to, next_handler) = OrderService::validate_status_transition(
        &order.status, &req.action, &expected_handler, &claims.username,
    )?;

    let last_record = sqlx::query_as_unchecked!(
        ProcessingRecord,
        "SELECT * FROM processing_records WHERE order_id = ? ORDER BY id DESC LIMIT 1",
        req.order_id
    )
    .fetch_optional(&mut *tx)
    .await?;

    let evidence_required = last_record.as_ref().map(|r| r.evidence_required).unwrap_or(0);

    if req.action == "return" {
        if let Some(last) = &last_record {
            if last.handler_username == claims.username {
                return Err(AppError::BusinessError("不能退回自己处理的单据".to_string()));
            }
        }
    }

    OrderService::validate_required_fields(
        &req.action,
        &req.result,
        &req.return_reason,
        &req.correction_reason,
        &req.has_evidence,
        evidence_required,
    )?;

    let (overdue_status, _overdue_days) = calculate_overdue(order.deadline);
    if overdue_status == "overdue" {
        return Err(AppError::BusinessError(
            "逾期单据不允许批量推进，请在详情页单独处理并填写补正原因".to_string()
        ));
    }

    let new_version = order.current_version + 1;
    let next_handler_val = Some(next_handler.as_str());

    let update_result = sqlx::query_unchecked!(
        r#"
        UPDATE inspection_orders 
        SET status = ?, current_version = ?, current_handler = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND current_version = ?
        "#,
        status_to,
        new_version,
        next_handler_val,
        req.order_id,
        req.current_version
    )
    .execute(&mut *tx)
    .await?;

    if update_result.rows_affected() == 0 {
        return Err(AppError::StatusConflict(format!(
            "单据{}状态已变更，请刷新后重试", req.order_id
        )));
    }

    let status_from_val = Some(status_from.as_str());
    let has_evidence_val = req.has_evidence.unwrap_or(false) as i32;

    let record_id = sqlx::query_unchecked!(
        r#"
        INSERT INTO processing_records 
        (order_id, order_version, action, status_from, status_to, handler_role, 
        handler_username, handler_name, result, return_reason, correction_reason, audit_remark, 
        evidence_required, has_evidence, abnormal_reason)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#,
        req.order_id,
        new_version,
        req.action,
        status_from_val,
        status_to,
        claims.role,
        claims.username,
        claims.name,
        req.result,
        req.return_reason,
        req.correction_reason,
        req.audit_remark,
        evidence_required,
        has_evidence_val,
        req.evidence_note,
    )
    .execute(&mut *tx)
    .await?
    .last_insert_rowid();

    tx.commit().await?;
    Ok(())
}
