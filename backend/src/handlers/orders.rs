use crate::auth::{AppState, AuthUser};
use crate::error::AppError;
use crate::models::*;
use axum::body::Body;
use axum::extract::{Path, Query, State};
use axum::response::IntoResponse;
use axum::Json;
use chrono::Utc;
use rusqlite::params;

fn insert_audit_log(
    conn: &rusqlite::Connection,
    order_id: i32,
    operator_id: i32,
    operator_role: &str,
    action: &str,
    old_status: Option<&str>,
    new_status: Option<&str>,
    old_version: Option<i32>,
    new_version: Option<i32>,
    failure_reason: Option<&str>,
    created_at: &str,
) {
    let _ = conn.execute(
        "INSERT INTO audit_logs (order_id, operator_id, operator_role, action, old_status, new_status, old_version, new_version, failure_reason, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        params![
            order_id,
            operator_id,
            operator_role,
            action,
            old_status,
            new_status,
            old_version,
            new_version,
            failure_reason,
            created_at,
        ],
    );
}

fn validate_dispatch_evidence(evidence: &Option<serde_json::Value>) -> Result<(), AppError> {
    let ev = evidence
        .as_ref()
        .ok_or_else(|| AppError::Validation("到货验收证据不能为空".to_string()))?;
    
    let arrival_status = ev.get("arrival_status")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let acceptance_result = ev.get("acceptance_result")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    
    if arrival_status.is_empty() {
        return Err(AppError::Validation("到货状态不能为空".to_string()));
    }
    if acceptance_result.is_empty() {
        return Err(AppError::Validation("验收结果不能为空".to_string()));
    }
    
    Ok(())
}

fn validate_process_evidence(evidence: &Option<serde_json::Value>, module: &str) -> Result<(), AppError> {
    let ev = evidence
        .as_ref()
        .ok_or_else(|| AppError::Validation("处理证据不能为空".to_string()))?;
    
    match module {
        "到货验收" => {
            let picking_detail = ev.get("picking_detail")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if picking_detail.is_empty() {
                return Err(AppError::Validation("领料核销明细不能为空".to_string()));
            }
        }
        "备件订购" => {
            let order_remark = ev.get("order_remark")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if order_remark.is_empty() {
                return Err(AppError::Validation("订购备注不能为空".to_string()));
            }
        }
        _ => {}
    }
    
    Ok(())
}

fn validate_confirm_evidence(evidence: &Option<serde_json::Value>) -> Result<(), AppError> {
    let ev = evidence
        .as_ref()
        .ok_or_else(|| AppError::Validation("领料核销证据不能为空".to_string()))?;
    
    let picking_status = ev.get("picking_status")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let picking_detail = ev.get("picking_detail")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    
    if picking_status.is_empty() {
        return Err(AppError::Validation("领料状态不能为空".to_string()));
    }
    if picking_detail.is_empty() {
        return Err(AppError::Validation("领用明细不能为空".to_string()));
    }
    
    Ok(())
}

fn row_to_order(row: &rusqlite::Row) -> rusqlite::Result<SparePartOrder> {
    let parts_list_str: String = row.get(8)?;
    let parts_list: Vec<PartItem> = serde_json::from_str(&parts_list_str).unwrap_or_default();
    Ok(SparePartOrder {
        id: row.get(0)?,
        order_no: row.get(1)?,
        status: row.get(2)?,
        order_type: row.get(3)?,
        customer_name: row.get(4)?,
        vehicle_model: row.get(5)?,
        plate_number: row.get(6)?,
        vin: row.get(7)?,
        parts_list,
        total_amount: row.get(9)?,
        module: row.get(10)?,
        current_handler_id: row.get(11)?,
        current_handler_role: row.get(12)?,
        service_advisor_id: row.get(13)?,
        repair_tech_id: row.get(14)?,
        after_sales_manager_id: row.get(15)?,
        deadline: row.get(16)?,
        version: row.get(17)?,
        remark: row.get(18)?,
        created_at: row.get(19)?,
        updated_at: row.get(20)?,
        closed_at: row.get(21)?,
    })
}

fn generate_order_no(conn: &rusqlite::Connection) -> String {
    let today = Utc::now().format("%Y%m%d").to_string();
    let prefix = format!("BJDD-{}-", today);
    let count: i32 = conn
        .query_row(
            "SELECT COUNT(*) FROM spare_part_orders WHERE order_no LIKE ?1",
            [&format!("{}%", prefix)],
            |row| row.get(0),
        )
        .unwrap_or(0);
    format!("{}{:04}", prefix, count + 1)
}

fn row_to_processing_record(row: &rusqlite::Row) -> rusqlite::Result<OrderProcessingRecord> {
    let evidence_str: Option<String> = row.get(9)?;
    let evidence = evidence_str.and_then(|s| serde_json::from_str(&s).ok());
    Ok(OrderProcessingRecord {
        id: row.get(0)?,
        order_id: row.get(1)?,
        operator_id: row.get(2)?,
        operator_role: row.get(3)?,
        action: row.get(4)?,
        from_status: row.get(5)?,
        to_status: row.get(6)?,
        module: row.get(7)?,
        remark: row.get(8)?,
        evidence,
        created_at: row.get(10)?,
    })
}

fn row_to_audit_log(row: &rusqlite::Row) -> rusqlite::Result<AuditLog> {
    let detail_str: Option<String> = row.get(9)?;
    let detail = detail_str.and_then(|s| serde_json::from_str(&s).ok());
    Ok(AuditLog {
        id: row.get(0)?,
        order_id: row.get(1)?,
        operator_id: row.get(2)?,
        operator_role: row.get(3)?,
        action: row.get(4)?,
        old_status: row.get(5)?,
        new_status: row.get(6)?,
        old_version: row.get(7)?,
        new_version: row.get(8)?,
        detail,
        failure_reason: row.get(10)?,
        created_at: row.get(11)?,
    })
}

fn row_to_attachment(row: &rusqlite::Row) -> rusqlite::Result<OrderAttachment> {
    Ok(OrderAttachment {
        id: row.get(0)?,
        order_id: row.get(1)?,
        file_name: row.get(2)?,
        uploaded_by: row.get(3)?,
        uploaded_at: row.get(4)?,
    })
}

fn row_to_exception_reason(row: &rusqlite::Row) -> rusqlite::Result<ExceptionReason> {
    Ok(ExceptionReason {
        id: row.get(0)?,
        order_id: row.get(1)?,
        record_id: row.get(2)?,
        reason_type: row.get(3)?,
        reason_detail: row.get(4)?,
        resolved: row.get(5)?,
        created_at: row.get(6)?,
    })
}

pub async fn create_order(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<CreateOrderRequest>,
) -> Result<Json<SparePartOrder>, AppError> {
    if auth.user_info.role != "服务顾问" {
        return Err(AppError::Forbidden("当前角色无权执行此操作".to_string()));
    }

    let total_amount: f64 = req.parts_list.iter().map(|p| p.quantity as f64 * p.unit_price).sum();
    let parts_json = serde_json::to_string(&req.parts_list).unwrap_or_default();
    let now = Utc::now().to_rfc3339();

    let conn = state.db.lock().unwrap();
    let order_no = generate_order_no(&conn);

    conn.execute(
        "INSERT INTO spare_part_orders (order_no, customer_name, vehicle_model, plate_number, vin, parts_list, total_amount, deadline, remark, current_handler_id, current_handler_role, service_advisor_id, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
        params![
            order_no,
            req.customer_name,
            req.vehicle_model,
            req.plate_number,
            req.vin,
            parts_json,
            total_amount,
            req.deadline,
            req.remark,
            auth.user_id,
            auth.user_info.role,
            auth.user_id,
            now,
            now,
        ],
    )?;

    let order_id = conn.last_insert_rowid();

    conn.execute(
        "INSERT INTO order_processing_records (order_id, operator_id, operator_role, action, from_status, to_status, module, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![order_id, auth.user_id, auth.user_info.role, "发起", None::<String>, "待派发", "备件订购", None::<String>, now],
    )?;

    conn.execute(
        "INSERT INTO audit_logs (order_id, operator_id, operator_role, action, old_status, new_status, old_version, new_version, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![order_id, auth.user_id, auth.user_info.role, "发起", None::<String>, "待派发", 0, 1, now],
    )?;

    let order = conn.query_row(
        "SELECT id, order_no, status, order_type, customer_name, vehicle_model, plate_number, vin, parts_list, total_amount, module, current_handler_id, current_handler_role, service_advisor_id, repair_tech_id, after_sales_manager_id, deadline, version, remark, created_at, updated_at, closed_at FROM spare_part_orders WHERE id = ?1",
        [order_id],
        row_to_order,
    )?;

    Ok(Json(order))
}

pub async fn list_orders(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(filter): Query<OrderFilter>,
) -> Result<Json<OrderListResponse>, AppError> {
    let conn = state.db.lock().unwrap();

    let page = filter.page.unwrap_or(1).max(1);
    let page_size = filter.page_size.unwrap_or(20).max(1).min(100);
    let offset = (page - 1) * page_size;

    let mut where_clauses: Vec<String> = vec!["1=1".to_string()];

    if auth.user_info.role == "服务顾问" {
        where_clauses.push(format!("service_advisor_id = {}", auth.user_id));
    } else if auth.user_info.role == "维修技师" {
        where_clauses.push(format!("(repair_tech_id = {} OR current_handler_id = {})", auth.user_id, auth.user_id));
    }

    if let Some(ref status) = filter.status {
        where_clauses.push(format!("status = '{}'", status.replace('\'', "''")));
    }
    if let Some(ref order_type) = filter.order_type {
        where_clauses.push(format!("order_type = '{}'", order_type.replace('\'', "''")));
    }
    if let Some(ref module) = filter.module {
        where_clauses.push(format!("module = '{}'", module.replace('\'', "''")));
    }
    if let Some(ref keyword) = filter.keyword {
        let kw = keyword.replace('\'', "''");
        where_clauses.push(format!(
            "(customer_name LIKE '%{}%' OR vehicle_model LIKE '%{}%' OR plate_number LIKE '%{}%' OR order_no LIKE '%{}%')",
            kw, kw, kw, kw
        ));
    }
    if let Some(handler_id) = filter.handler_id {
        where_clauses.push(format!("current_handler_id = {}", handler_id));
    }

    if let Some(ref overdue_group) = filter.overdue_group {
        let now_str = Utc::now().naive_utc().to_string();
        let near_due = Utc::now().naive_utc() + chrono::Duration::days(3);
        let near_due_str = near_due.to_string();
        match overdue_group.as_str() {
            "逾期" => {
                where_clauses.push(format!("deadline < '{}'", now_str));
            }
            "临期" => {
                where_clauses.push(format!("deadline >= '{}' AND deadline <= '{}'", now_str, near_due_str));
            }
            "正常" => {
                where_clauses.push(format!("deadline > '{}'", near_due_str));
            }
            _ => {}
        }
    }

    let where_sql = where_clauses.join(" AND ");

    let total: i32 = conn.query_row(
        &format!("SELECT COUNT(*) FROM spare_part_orders WHERE {}", where_sql),
        [],
        |row| row.get(0),
    )?;

    let sql = format!(
        "SELECT id, order_no, status, order_type, customer_name, vehicle_model, plate_number, vin, parts_list, total_amount, module, current_handler_id, current_handler_role, service_advisor_id, repair_tech_id, after_sales_manager_id, deadline, version, remark, created_at, updated_at, closed_at FROM spare_part_orders WHERE {} ORDER BY created_at DESC LIMIT {} OFFSET {}",
        where_sql, page_size, offset
    );

    let mut stmt = conn.prepare(&sql)?;
    let orders: Vec<SparePartOrder> = stmt.query_map([], row_to_order)?.filter_map(|r| r.ok()).collect();

    Ok(Json(OrderListResponse {
        orders,
        total,
        page,
        page_size,
    }))
}

pub async fn get_order(
    State(state): State<AppState>,
    _auth: AuthUser,
    Path(id): Path<i32>,
) -> Result<Json<OrderDetailResponse>, AppError> {
    let conn = state.db.lock().unwrap();

    let order = conn.query_row(
        "SELECT id, order_no, status, order_type, customer_name, vehicle_model, plate_number, vin, parts_list, total_amount, module, current_handler_id, current_handler_role, service_advisor_id, repair_tech_id, after_sales_manager_id, deadline, version, remark, created_at, updated_at, closed_at FROM spare_part_orders WHERE id = ?1",
        [id],
        row_to_order,
    ).map_err(|_| AppError::NotFound)?;

    let mut stmt = conn.prepare(
        "SELECT id, order_id, operator_id, operator_role, action, from_status, to_status, module, remark, evidence, created_at FROM order_processing_records WHERE order_id = ?1 ORDER BY created_at ASC",
    )?;
    let processing_records: Vec<OrderProcessingRecord> = stmt.query_map([id], row_to_processing_record)?.filter_map(|r| r.ok()).collect();

    let mut stmt = conn.prepare(
        "SELECT id, order_id, operator_id, operator_role, action, old_status, new_status, old_version, new_version, detail, failure_reason, created_at FROM audit_logs WHERE order_id = ?1 ORDER BY created_at DESC",
    )?;
    let audit_logs: Vec<AuditLog> = stmt.query_map([id], row_to_audit_log)?.filter_map(|r| r.ok()).collect();

    let mut stmt = conn.prepare(
        "SELECT id, order_id, file_name, uploaded_by, uploaded_at FROM order_attachments WHERE order_id = ?1 ORDER BY uploaded_at ASC",
    )?;
    let attachments: Vec<OrderAttachment> = stmt.query_map([id], row_to_attachment)?.filter_map(|r| r.ok()).collect();

    let mut stmt = conn.prepare(
        "SELECT id, order_id, record_id, reason_type, reason_detail, resolved, created_at FROM exception_reasons WHERE order_id = ?1 ORDER BY created_at ASC",
    )?;
    let exception_reasons: Vec<ExceptionReason> = stmt.query_map([id], row_to_exception_reason)?.filter_map(|r| r.ok()).collect();

    Ok(Json(OrderDetailResponse {
        order,
        processing_records,
        audit_logs,
        attachments,
        exception_reasons,
    }))
}

pub async fn dispatch_order(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<i32>,
    Json(req): Json<UpdateOrderStatusRequest>,
) -> Result<Json<SparePartOrder>, AppError> {
    if auth.user_info.role != "维修技师" {
        return Err(AppError::Forbidden("当前角色无权执行此操作".to_string()));
    }

    let conn = state.db.lock().unwrap();
    let now = Utc::now().to_rfc3339();

    let order = conn.query_row(
        "SELECT id, order_no, status, order_type, customer_name, vehicle_model, plate_number, vin, parts_list, total_amount, module, current_handler_id, current_handler_role, service_advisor_id, repair_tech_id, after_sales_manager_id, deadline, version, remark, created_at, updated_at, closed_at FROM spare_part_orders WHERE id = ?1",
        [id],
        row_to_order,
    ).map_err(|_| AppError::NotFound)?;

    if order.status != "待派发" {
        let reason = format!("状态冲突：当前状态为{}，无法执行派发操作", order.status);
        insert_audit_log(
            &conn, id, auth.user_id, &auth.user_info.role, "派发",
            Some(&order.status), None, Some(order.version), None,
            Some(&reason), &now,
        );
        return Err(AppError::Conflict(reason));
    }

    if order.version != req.version {
        let reason = "版本冲突：数据已被他人修改".to_string();
        insert_audit_log(
            &conn, id, auth.user_id, &auth.user_info.role, "派发",
            Some(&order.status), None, Some(order.version), None,
            Some(&reason), &now,
        );
        return Err(AppError::Conflict(reason));
    }

    if let Err(e) = validate_dispatch_evidence(&req.evidence) {
        insert_audit_log(
            &conn, id, auth.user_id, &auth.user_info.role, "派发",
            Some(&order.status), None, Some(order.version), None,
            Some(&e.to_string()), &now,
        );
        return Err(e);
    }

    let new_version = order.version + 1;

    conn.execute(
        "UPDATE spare_part_orders SET status = '处理中', current_handler_id = ?1, current_handler_role = '维修技师', repair_tech_id = ?1, module = '到货验收', version = ?2, updated_at = ?3 WHERE id = ?4",
        params![auth.user_id, new_version, now, id],
    )?;

    conn.execute(
        "INSERT INTO order_processing_records (order_id, operator_id, operator_role, action, from_status, to_status, module, remark, evidence, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        params![id, auth.user_id, "维修技师", "派发", "待派发", "处理中", "到货验收", req.remark, req.evidence.as_ref().map(|v| v.to_string()), now],
    )?;

    insert_audit_log(
        &conn, id, auth.user_id, "维修技师", "派发",
        Some("待派发"), Some("处理中"), Some(order.version), Some(new_version),
        None, &now,
    );

    let updated = conn.query_row(
        "SELECT id, order_no, status, order_type, customer_name, vehicle_model, plate_number, vin, parts_list, total_amount, module, current_handler_id, current_handler_role, service_advisor_id, repair_tech_id, after_sales_manager_id, deadline, version, remark, created_at, updated_at, closed_at FROM spare_part_orders WHERE id = ?1",
        [id],
        row_to_order,
    )?;

    Ok(Json(updated))
}

pub async fn process_order(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<i32>,
    Json(req): Json<UpdateOrderStatusRequest>,
) -> Result<Json<SparePartOrder>, AppError> {
    if auth.user_info.role != "维修技师" {
        return Err(AppError::Forbidden("当前角色无权执行此操作".to_string()));
    }

    let conn = state.db.lock().unwrap();
    let now = Utc::now().to_rfc3339();

    let order = conn.query_row(
        "SELECT id, order_no, status, order_type, customer_name, vehicle_model, plate_number, vin, parts_list, total_amount, module, current_handler_id, current_handler_role, service_advisor_id, repair_tech_id, after_sales_manager_id, deadline, version, remark, created_at, updated_at, closed_at FROM spare_part_orders WHERE id = ?1",
        [id],
        row_to_order,
    ).map_err(|_| AppError::NotFound)?;

    if order.status != "处理中" {
        let reason = format!("状态冲突：当前状态为{}，无法执行处理操作", order.status);
        insert_audit_log(
            &conn, id, auth.user_id, &auth.user_info.role, "处理",
            Some(&order.status), None, Some(order.version), None,
            Some(&reason), &now,
        );
        return Err(AppError::Conflict(reason));
    }

    if order.current_handler_id != Some(auth.user_id) {
        let reason = "越权操作：您不是当前处理人".to_string();
        insert_audit_log(
            &conn, id, auth.user_id, &auth.user_info.role, "处理",
            Some(&order.status), None, Some(order.version), None,
            Some(&reason), &now,
        );
        return Err(AppError::Forbidden(reason));
    }

    if order.version != req.version {
        let reason = "版本冲突：数据已被他人修改".to_string();
        insert_audit_log(
            &conn, id, auth.user_id, &auth.user_info.role, "处理",
            Some(&order.status), None, Some(order.version), None,
            Some(&reason), &now,
        );
        return Err(AppError::Conflict(reason));
    }

    let new_module = req.module.clone().unwrap_or_else(|| order.module.clone());
    
    if let Err(e) = validate_process_evidence(&req.evidence, &new_module) {
        insert_audit_log(
            &conn, id, auth.user_id, &auth.user_info.role, "处理",
            Some(&order.status), None, Some(order.version), None,
            Some(&e.to_string()), &now,
        );
        return Err(e);
    }

    let new_version = order.version + 1;

    conn.execute(
        "UPDATE spare_part_orders SET module = ?1, version = ?2, updated_at = ?3, remark = COALESCE(?4, remark) WHERE id = ?5",
        params![new_module, new_version, now, req.remark, id],
    )?;

    conn.execute(
        "INSERT INTO order_processing_records (order_id, operator_id, operator_role, action, from_status, to_status, module, remark, evidence, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        params![id, auth.user_id, "维修技师", "处理", "处理中", "处理中", new_module, req.remark, req.evidence.as_ref().map(|v| v.to_string()), now],
    )?;

    insert_audit_log(
        &conn, id, auth.user_id, "维修技师", "处理",
        Some("处理中"), Some("处理中"), Some(order.version), Some(new_version),
        None, &now,
    );

    let updated = conn.query_row(
        "SELECT id, order_no, status, order_type, customer_name, vehicle_model, plate_number, vin, parts_list, total_amount, module, current_handler_id, current_handler_role, service_advisor_id, repair_tech_id, after_sales_manager_id, deadline, version, remark, created_at, updated_at, closed_at FROM spare_part_orders WHERE id = ?1",
        [id],
        row_to_order,
    )?;

    Ok(Json(updated))
}

pub async fn confirm_order(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<i32>,
    Json(req): Json<UpdateOrderStatusRequest>,
) -> Result<Json<SparePartOrder>, AppError> {
    if auth.user_info.role != "售后经理" {
        return Err(AppError::Forbidden("当前角色无权执行此操作".to_string()));
    }

    let conn = state.db.lock().unwrap();
    let now = Utc::now().to_rfc3339();

    let order = conn.query_row(
        "SELECT id, order_no, status, order_type, customer_name, vehicle_model, plate_number, vin, parts_list, total_amount, module, current_handler_id, current_handler_role, service_advisor_id, repair_tech_id, after_sales_manager_id, deadline, version, remark, created_at, updated_at, closed_at FROM spare_part_orders WHERE id = ?1",
        [id],
        row_to_order,
    ).map_err(|_| AppError::NotFound)?;

    if order.status != "处理中" {
        let reason = format!("状态冲突：当前状态为{}，无法执行确认操作", order.status);
        insert_audit_log(
            &conn, id, auth.user_id, &auth.user_info.role, "确认",
            Some(&order.status), None, Some(order.version), None,
            Some(&reason), &now,
        );
        return Err(AppError::Conflict(reason));
    }

    if order.version != req.version {
        let reason = "版本冲突：数据已被他人修改".to_string();
        insert_audit_log(
            &conn, id, auth.user_id, &auth.user_info.role, "确认",
            Some(&order.status), None, Some(order.version), None,
            Some(&reason), &now,
        );
        return Err(AppError::Conflict(reason));
    }

    if let Err(e) = validate_confirm_evidence(&req.evidence) {
        insert_audit_log(
            &conn, id, auth.user_id, &auth.user_info.role, "确认",
            Some(&order.status), None, Some(order.version), None,
            Some(&e.to_string()), &now,
        );
        return Err(e);
    }

    let new_version = order.version + 1;

    conn.execute(
        "UPDATE spare_part_orders SET status = '已关闭', after_sales_manager_id = ?1, version = ?2, updated_at = ?3, closed_at = ?4 WHERE id = ?5",
        params![auth.user_id, new_version, now, now, id],
    )?;

    conn.execute(
        "INSERT INTO order_processing_records (order_id, operator_id, operator_role, action, from_status, to_status, module, remark, evidence, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        params![id, auth.user_id, "售后经理", "确认", "处理中", "已关闭", "领料核销", req.remark, req.evidence.as_ref().map(|v| v.to_string()), now],
    )?;

    insert_audit_log(
        &conn, id, auth.user_id, "售后经理", "确认",
        Some("处理中"), Some("已关闭"), Some(order.version), Some(new_version),
        None, &now,
    );

    let updated = conn.query_row(
        "SELECT id, order_no, status, order_type, customer_name, vehicle_model, plate_number, vin, parts_list, total_amount, module, current_handler_id, current_handler_role, service_advisor_id, repair_tech_id, after_sales_manager_id, deadline, version, remark, created_at, updated_at, closed_at FROM spare_part_orders WHERE id = ?1",
        [id],
        row_to_order,
    )?;

    Ok(Json(updated))
}

pub async fn return_order(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<i32>,
    Json(req): Json<UpdateOrderStatusRequest>,
) -> Result<Json<SparePartOrder>, AppError> {
    if auth.user_info.role != "维修技师" && auth.user_info.role != "售后经理" {
        return Err(AppError::Forbidden("当前角色无权执行此操作".to_string()));
    }

    let return_reason = req.return_reason.as_deref().unwrap_or("");
    if return_reason.is_empty() {
        return Err(AppError::Validation("退回原因不能为空".to_string()));
    }

    let conn = state.db.lock().unwrap();
    let now = Utc::now().to_rfc3339();

    let order = conn.query_row(
        "SELECT id, order_no, status, order_type, customer_name, vehicle_model, plate_number, vin, parts_list, total_amount, module, current_handler_id, current_handler_role, service_advisor_id, repair_tech_id, after_sales_manager_id, deadline, version, remark, created_at, updated_at, closed_at FROM spare_part_orders WHERE id = ?1",
        [id],
        row_to_order,
    ).map_err(|_| AppError::NotFound)?;

    let (from_status, to_status) = match order.status.as_str() {
        "处理中" => ("处理中", "待派发"),
        _ => {
            let reason = format!("状态冲突：当前状态为{}，无法执行退回操作", order.status);
            insert_audit_log(
                &conn, id, auth.user_id, &auth.user_info.role, "退回",
                Some(&order.status), None, Some(order.version), None,
                Some(&reason), &now,
            );
            return Err(AppError::Conflict(reason));
        }
    };

    if order.version != req.version {
        let reason = "版本冲突：数据已被他人修改".to_string();
        insert_audit_log(
            &conn, id, auth.user_id, &auth.user_info.role, "退回",
            Some(&order.status), None, Some(order.version), None,
            Some(&reason), &now,
        );
        return Err(AppError::Conflict(reason));
    }

    let new_version = order.version + 1;

    conn.execute(
        "UPDATE spare_part_orders SET status = ?1, current_handler_id = service_advisor_id, current_handler_role = '服务顾问', module = '备件订购', version = ?2, updated_at = ?3, order_type = '退回' WHERE id = ?4",
        params![to_status, new_version, now, id],
    )?;

    conn.execute(
        "INSERT INTO order_processing_records (order_id, operator_id, operator_role, action, from_status, to_status, module, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![id, auth.user_id, auth.user_info.role, "退回", from_status, to_status, "备件订购", return_reason, now],
    )?;

    insert_audit_log(
        &conn, id, auth.user_id, &auth.user_info.role, "退回",
        Some(from_status), Some(to_status), Some(order.version), Some(new_version),
        Some(return_reason), &now,
    );

    conn.execute(
        "INSERT INTO exception_reasons (order_id, reason_type, reason_detail, created_at) VALUES (?1, ?2, ?3, ?4)",
        params![id, "退回", return_reason, now],
    )?;

    let updated = conn.query_row(
        "SELECT id, order_no, status, order_type, customer_name, vehicle_model, plate_number, vin, parts_list, total_amount, module, current_handler_id, current_handler_role, service_advisor_id, repair_tech_id, after_sales_manager_id, deadline, version, remark, created_at, updated_at, closed_at FROM spare_part_orders WHERE id = ?1",
        [id],
        row_to_order,
    )?;

    Ok(Json(updated))
}

pub async fn batch_process(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(batch): Json<BatchProcessRequest>,
) -> Result<Json<Vec<BatchProcessResult>>, AppError> {
    let mut results = Vec::new();

    let conn = state.db.lock().unwrap();

    for item in &batch.items {
        let result = process_batch_item(&conn, &auth, item);
        results.push(result);
    }

    Ok(Json(results))
}

fn process_batch_item(
    conn: &rusqlite::Connection,
    auth: &AuthUser,
    item: &BatchProcessItem,
) -> BatchProcessResult {
    let now = Utc::now().to_rfc3339();
    let action_str = match item.action.as_str() {
        "dispatch" => "派发",
        "confirm" => "确认",
        "return" => "退回",
        _ => item.action.as_str(),
    };

    let order = match conn.query_row(
        "SELECT id, order_no, status, order_type, customer_name, vehicle_model, plate_number, vin, parts_list, total_amount, module, current_handler_id, current_handler_role, service_advisor_id, repair_tech_id, after_sales_manager_id, deadline, version, remark, created_at, updated_at, closed_at FROM spare_part_orders WHERE id = ?1",
        [item.order_id],
        row_to_order,
    ) {
        Ok(o) => o,
        Err(_) => {
            return BatchProcessResult {
                order_id: item.order_id,
                success: false,
                failure_reason: Some("备件订单不存在".to_string()),
            };
        }
    };

    let old_status = Some(order.status.as_str());
    let old_version = Some(order.version);

    match item.action.as_str() {
        "dispatch" => {
            if auth.user_info.role != "维修技师" {
                let reason = "当前角色无权执行此操作".to_string();
                insert_audit_log(conn, order.id, auth.user_id, &auth.user_info.role, action_str, old_status, None, old_version, None, Some(&reason), &now);
                return BatchProcessResult {
                    order_id: item.order_id,
                    success: false,
                    failure_reason: Some(reason),
                };
            }
            if order.status != "待派发" {
                let reason = format!("状态冲突：当前状态为{}，无法执行派发操作", order.status);
                insert_audit_log(conn, order.id, auth.user_id, &auth.user_info.role, action_str, old_status, None, old_version, None, Some(&reason), &now);
                return BatchProcessResult {
                    order_id: item.order_id,
                    success: false,
                    failure_reason: Some(reason),
                };
            }
            if let Some(v) = item.version {
                if order.version != v {
                    let reason = "版本冲突：数据已被他人修改".to_string();
                    insert_audit_log(conn, order.id, auth.user_id, &auth.user_info.role, action_str, old_status, None, old_version, None, Some(&reason), &now);
                    return BatchProcessResult {
                        order_id: item.order_id,
                        success: false,
                        failure_reason: Some(reason),
                    };
                }
            }
            if let Err(e) = validate_dispatch_evidence(&item.evidence) {
                let reason = e.to_string();
                insert_audit_log(conn, order.id, auth.user_id, &auth.user_info.role, action_str, old_status, None, old_version, None, Some(&reason), &now);
                return BatchProcessResult {
                    order_id: item.order_id,
                    success: false,
                    failure_reason: Some(reason),
                };
            }

            if let Some(ref deadline_str) = order.deadline {
                if let Ok(dl) = chrono::NaiveDate::parse_from_str(deadline_str, "%Y-%m-%d") {
                    let today = chrono::Utc::now().date_naive();
                    if dl < today {
                        let reason = format!("逾期拦截：备件订单已超截止日期({})，请到详情页补正后再处理", deadline_str);
                        insert_audit_log(conn, order.id, auth.user_id, &auth.user_info.role, action_str, old_status, None, old_version, None, Some(&reason), &now);
                        return BatchProcessResult {
                            order_id: item.order_id,
                            success: false,
                            failure_reason: Some(reason),
                        };
                    }
                }
            }

            let new_version = order.version + 1;
            let _ = conn.execute(
                "UPDATE spare_part_orders SET status = '处理中', current_handler_id = ?1, current_handler_role = '维修技师', repair_tech_id = ?1, module = '到货验收', version = ?2, updated_at = ?3 WHERE id = ?4",
                params![auth.user_id, new_version, now, item.order_id],
            );
            let _ = conn.execute(
                "INSERT INTO order_processing_records (order_id, operator_id, operator_role, action, from_status, to_status, module, remark, evidence, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                params![item.order_id, auth.user_id, "维修技师", "派发", "待派发", "处理中", "到货验收", item.remark, item.evidence.as_ref().map(|v| v.to_string()), now],
            );
            insert_audit_log(conn, order.id, auth.user_id, "维修技师", "派发", Some("待派发"), Some("处理中"), old_version, Some(new_version), None, &now);

            BatchProcessResult {
                order_id: item.order_id,
                success: true,
                failure_reason: None,
            }
        }
        "confirm" => {
            if auth.user_info.role != "售后经理" {
                let reason = "当前角色无权执行此操作".to_string();
                insert_audit_log(conn, order.id, auth.user_id, &auth.user_info.role, action_str, old_status, None, old_version, None, Some(&reason), &now);
                return BatchProcessResult {
                    order_id: item.order_id,
                    success: false,
                    failure_reason: Some(reason),
                };
            }
            if order.status != "处理中" {
                let reason = format!("状态冲突：当前状态为{}，无法执行确认操作", order.status);
                insert_audit_log(conn, order.id, auth.user_id, &auth.user_info.role, action_str, old_status, None, old_version, None, Some(&reason), &now);
                return BatchProcessResult {
                    order_id: item.order_id,
                    success: false,
                    failure_reason: Some(reason),
                };
            }
            if let Some(v) = item.version {
                if order.version != v {
                    let reason = "版本冲突：数据已被他人修改".to_string();
                    insert_audit_log(conn, order.id, auth.user_id, &auth.user_info.role, action_str, old_status, None, old_version, None, Some(&reason), &now);
                    return BatchProcessResult {
                        order_id: item.order_id,
                        success: false,
                        failure_reason: Some(reason),
                    };
                }
            }
            if let Err(e) = validate_confirm_evidence(&item.evidence) {
                let reason = e.to_string();
                insert_audit_log(conn, order.id, auth.user_id, &auth.user_info.role, action_str, old_status, None, old_version, None, Some(&reason), &now);
                return BatchProcessResult {
                    order_id: item.order_id,
                    success: false,
                    failure_reason: Some(reason),
                };
            }

            let new_version = order.version + 1;
            let _ = conn.execute(
                "UPDATE spare_part_orders SET status = '已关闭', after_sales_manager_id = ?1, version = ?2, updated_at = ?3, closed_at = ?4 WHERE id = ?5",
                params![auth.user_id, new_version, now, now, item.order_id],
            );
            let _ = conn.execute(
                "INSERT INTO order_processing_records (order_id, operator_id, operator_role, action, from_status, to_status, module, remark, evidence, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                params![item.order_id, auth.user_id, "售后经理", "确认", "处理中", "已关闭", "领料核销", item.remark, item.evidence.as_ref().map(|v| v.to_string()), now],
            );
            insert_audit_log(conn, order.id, auth.user_id, "售后经理", "确认", Some("处理中"), Some("已关闭"), old_version, Some(new_version), None, &now);

            BatchProcessResult {
                order_id: item.order_id,
                success: true,
                failure_reason: None,
            }
        }
        "return" => {
            if auth.user_info.role != "维修技师" && auth.user_info.role != "售后经理" {
                let reason = "当前角色无权执行此操作".to_string();
                insert_audit_log(conn, order.id, auth.user_id, &auth.user_info.role, action_str, old_status, None, old_version, None, Some(&reason), &now);
                return BatchProcessResult {
                    order_id: item.order_id,
                    success: false,
                    failure_reason: Some(reason),
                };
            }
            let return_reason = item.return_reason.as_deref().unwrap_or("");
            if return_reason.is_empty() {
                let reason = "退回原因不能为空".to_string();
                insert_audit_log(conn, order.id, auth.user_id, &auth.user_info.role, action_str, old_status, None, old_version, None, Some(&reason), &now);
                return BatchProcessResult {
                    order_id: item.order_id,
                    success: false,
                    failure_reason: Some(reason),
                };
            }

            let (from_status, to_status) = match order.status.as_str() {
                "处理中" => ("处理中", "待派发"),
                _ => {
                    let reason = format!("状态冲突：当前状态为{}，无法执行退回操作", order.status);
                    insert_audit_log(conn, order.id, auth.user_id, &auth.user_info.role, action_str, old_status, None, old_version, None, Some(&reason), &now);
                    return BatchProcessResult {
                        order_id: item.order_id,
                        success: false,
                        failure_reason: Some(reason),
                    };
                }
            };

            if let Some(v) = item.version {
                if order.version != v {
                    let reason = "版本冲突：数据已被他人修改".to_string();
                    insert_audit_log(conn, order.id, auth.user_id, &auth.user_info.role, action_str, old_status, None, old_version, None, Some(&reason), &now);
                    return BatchProcessResult {
                        order_id: item.order_id,
                        success: false,
                        failure_reason: Some(reason),
                    };
                }
            }

            let new_version = order.version + 1;
            let _ = conn.execute(
                "UPDATE spare_part_orders SET status = ?1, current_handler_id = service_advisor_id, current_handler_role = '服务顾问', module = '备件订购', version = ?2, updated_at = ?3, order_type = '退回' WHERE id = ?4",
                params![to_status, new_version, now, item.order_id],
            );
            let _ = conn.execute(
                "INSERT INTO order_processing_records (order_id, operator_id, operator_role, action, from_status, to_status, module, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![item.order_id, auth.user_id, auth.user_info.role, "退回", from_status, to_status, "备件订购", return_reason, now],
            );
            insert_audit_log(conn, order.id, auth.user_id, &auth.user_info.role, "退回", Some(from_status), Some(to_status), old_version, Some(new_version), Some(return_reason), &now);
            let _ = conn.execute(
                "INSERT INTO exception_reasons (order_id, reason_type, reason_detail, created_at) VALUES (?1, ?2, ?3, ?4)",
                params![item.order_id, "退回", return_reason, now],
            );

            BatchProcessResult {
                order_id: item.order_id,
                success: true,
                failure_reason: None,
            }
        }
        _ => BatchProcessResult {
            order_id: item.order_id,
            success: false,
            failure_reason: Some(format!("不支持的操作: {}", item.action)),
        },
    }
}

pub async fn get_audit_trail(
    State(state): State<AppState>,
    _auth: AuthUser,
    Path(id): Path<i32>,
) -> Result<Json<Vec<AuditLog>>, AppError> {
    let conn = state.db.lock().unwrap();

    let mut stmt = conn.prepare(
        "SELECT id, order_id, operator_id, operator_role, action, old_status, new_status, old_version, new_version, detail, failure_reason, created_at FROM audit_logs WHERE order_id = ?1 ORDER BY created_at DESC",
    )?;
    let logs: Vec<AuditLog> = stmt.query_map([id], row_to_audit_log)?.filter_map(|r| r.ok()).collect();

    Ok(Json(logs))
}

pub async fn export_orders(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(filter): Query<OrderFilter>,
) -> Result<impl IntoResponse, AppError> {
    let conn = state.db.lock().unwrap();

    let mut where_clauses: Vec<String> = vec!["1=1".to_string()];

    if auth.user_info.role == "服务顾问" {
        where_clauses.push(format!("service_advisor_id = {}", auth.user_id));
    } else if auth.user_info.role == "维修技师" {
        where_clauses.push(format!("(repair_tech_id = {} OR current_handler_id = {})", auth.user_id, auth.user_id));
    }

    if let Some(ref s) = filter.status {
        where_clauses.push(format!("status = '{}'", s.replace('\'', "''")));
    }
    if let Some(ref t) = filter.order_type {
        where_clauses.push(format!("order_type = '{}'", t.replace('\'', "''")));
    }
    if let Some(ref m) = filter.module {
        where_clauses.push(format!("module = '{}'", m.replace('\'', "''")));
    }
    if let Some(ref k) = filter.keyword {
        let kw = k.replace('\'', "''");
        where_clauses.push(format!(
            "(customer_name LIKE '%{}%' OR vehicle_model LIKE '%{}%' OR plate_number LIKE '%{}%' OR order_no LIKE '%{}%')",
            kw, kw, kw, kw
        ));
    }

    let where_sql = where_clauses.join(" AND ");
    let sql = format!(
        "SELECT id, order_no, status, order_type, customer_name, vehicle_model, plate_number, vin, parts_list, total_amount, module, current_handler_id, current_handler_role, service_advisor_id, repair_tech_id, after_sales_manager_id, deadline, version, remark, created_at, updated_at, closed_at FROM spare_part_orders WHERE {} ORDER BY created_at DESC",
        where_sql
    );

    let mut stmt = conn.prepare(&sql)?;
    let orders: Vec<SparePartOrder> = stmt.query_map([], row_to_order)?.filter_map(|r| r.ok()).collect();

    let mut csv = String::from("订单号,状态,订单类型,客户姓名,车型,车牌号,车架号,总金额,模块,截止日期,创建时间\n");
    for o in &orders {
        csv.push_str(&format!(
            "{},{},{},{},{},{},{},{},{},{},{}\n",
            o.order_no,
            o.status,
            o.order_type,
            o.customer_name,
            o.vehicle_model,
            o.plate_number,
            o.vin.as_deref().unwrap_or(""),
            o.total_amount,
            o.module,
            o.deadline.as_deref().unwrap_or(""),
            o.created_at,
        ));
    }

    let timestamp = Utc::now().to_rfc3339();
    let response = axum::http::Response::builder()
        .status(200)
        .header("Content-Type", "text/csv; charset=utf-8")
        .header("Content-Disposition", "attachment; filename=orders.csv")
        .header("X-Data-Timestamp", timestamp)
        .body(Body::from(csv))
        .unwrap();

    Ok(response)
}

pub async fn overdue_alerts(
    State(state): State<AppState>,
    _auth: AuthUser,
) -> Result<Json<OverdueAlertResponse>, AppError> {
    let conn = state.db.lock().unwrap();

    let now_str = Utc::now().naive_utc().to_string();
    let near_due = Utc::now().naive_utc() + chrono::Duration::days(3);
    let near_due_str = near_due.to_string();

    let mut normal_orders = Vec::new();
    let mut near_due_orders = Vec::new();
    let mut overdue_orders = Vec::new();

    let sql = "SELECT id, order_no, status, order_type, customer_name, vehicle_model, plate_number, vin, parts_list, total_amount, module, current_handler_id, current_handler_role, service_advisor_id, repair_tech_id, after_sales_manager_id, deadline, version, remark, created_at, updated_at, closed_at FROM spare_part_orders WHERE status != '已关闭' AND deadline IS NOT NULL ORDER BY deadline ASC";
    let mut stmt = conn.prepare(sql)?;
    let orders: Vec<SparePartOrder> = stmt.query_map([], row_to_order)?.filter_map(|r| r.ok()).collect();

    for o in orders {
        let dl = match &o.deadline {
            Some(d) => d.clone(),
            None => continue,
        };
        if dl < now_str {
            overdue_orders.push(o);
        } else if dl <= near_due_str {
            near_due_orders.push(o);
        } else {
            normal_orders.push(o);
        }
    }

    Ok(Json(OverdueAlertResponse {
        normal: normal_orders,
        near_due: near_due_orders,
        overdue: overdue_orders,
    }))
}
