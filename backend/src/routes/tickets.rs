use rocket::serde::json::Json;
use rocket::State;
use rusqlite::{params, Row, ToSql};
use chrono::{DateTime, Utc};
use uuid::Uuid;
use crate::models::*;

pub struct DbState {
    pub db_path: String,
}

fn row_to_ticket(row: &Row) -> Result<ProductionTicket, rusqlite::Error> {
    let id_str: String = row.get("id")?;
    let deadline_str: String = row.get("deadline")?;
    let created_at_str: String = row.get("created_at")?;
    let updated_at_str: String = row.get("updated_at")?;

    Ok(ProductionTicket {
        id: Uuid::parse_str(&id_str).unwrap_or_default(),
        ticket_no: row.get("ticket_no")?,
        product_name: row.get("product_name")?,
        product_model: row.get("product_model")?,
        batch_no: row.get("batch_no")?,
        quantity: row.get("quantity")?,
        process_module: row.get("process_module")?,
        status: row.get("status")?,
        current_handler: row.get("current_handler")?,
        responsible_person: row.get("responsible_person")?,
        deadline: DateTime::parse_from_rfc3339(&deadline_str)
            .map(|dt| dt.with_timezone(&Utc))
            .unwrap_or(Utc::now()),
        warning_level: row.get("warning_level")?,
        version: row.get("version")?,
        audit_remark: row.get("audit_remark")?,
        correction_required: row.get::<_, i32>("correction_required")? != 0,
        correction_note: row.get("correction_note")?,
        last_correction_type: row.get("last_correction_type")?,
        last_correction_operator: row.get("last_correction_operator")?,
        last_correction_version: row.get("last_correction_version")?,
        last_correction_version_from: row.get("last_correction_version_from")?,
        last_correction_audit_id: row.get("last_correction_audit_id")?,
        created_at: DateTime::parse_from_rfc3339(&created_at_str)
            .map(|dt| dt.with_timezone(&Utc))
            .unwrap_or(Utc::now()),
        updated_at: DateTime::parse_from_rfc3339(&updated_at_str)
            .map(|dt| dt.with_timezone(&Utc))
            .unwrap_or(Utc::now()),
    })
}

#[get("/tickets?<status>&<process_module>&<warning_level>&<responsible_person>&<correction_type>&<last_correction_operator>&<version_min>&<version_max>&<keyword>&<page>&<page_size>")]
pub fn get_tickets(
    state: &State<DbState>,
    status: Option<String>,
    process_module: Option<String>,
    warning_level: Option<String>,
    responsible_person: Option<String>,
    correction_type: Option<String>,
    last_correction_operator: Option<String>,
    version_min: Option<i32>,
    version_max: Option<i32>,
    keyword: Option<String>,
    page: Option<u32>,
    page_size: Option<u32>,
) -> Json<TicketListResponse> {
    let conn = rusqlite::Connection::open(&state.db_path).unwrap();

    let page = page.unwrap_or(1);
    let page_size = page_size.unwrap_or(20);
    let offset = (page - 1) * page_size;

    let mut conditions: Vec<String> = Vec::new();
    let mut param_values: Vec<String> = Vec::new();

    if let Some(s) = status {
        conditions.push("status = ?".to_string());
        param_values.push(s);
    }
    if let Some(m) = process_module {
        conditions.push("process_module = ?".to_string());
        param_values.push(m);
    }
    if let Some(w) = warning_level {
        conditions.push("warning_level = ?".to_string());
        param_values.push(w);
    }
    if let Some(r) = responsible_person {
        conditions.push("responsible_person LIKE ?".to_string());
        param_values.push(format!("%{}%", r));
    }
    if let Some(ct) = correction_type {
        conditions.push("last_correction_type = ?".to_string());
        param_values.push(ct);
    }
    if let Some(lco) = last_correction_operator {
        conditions.push("last_correction_operator LIKE ?".to_string());
        param_values.push(format!("%{}%", lco));
    }
    if let Some(vmin) = version_min {
        conditions.push("version >= ?".to_string());
        param_values.push(vmin.to_string());
    }
    if let Some(vmax) = version_max {
        conditions.push("version <= ?".to_string());
        param_values.push(vmax.to_string());
    }
    if let Some(k) = keyword {
        conditions.push("(ticket_no LIKE ? OR product_name LIKE ? OR product_model LIKE ? OR batch_no LIKE ? OR correction_note LIKE ?)".to_string());
        param_values.push(format!("%{}%", k));
        param_values.push(format!("%{}%", k));
        param_values.push(format!("%{}%", k));
        param_values.push(format!("%{}%", k));
        param_values.push(format!("%{}%", k));
    }

    let where_clause = if conditions.is_empty() {
        String::from("")
    } else {
        format!("WHERE {}", conditions.join(" AND "))
    };

    let count_sql = format!("SELECT COUNT(*) FROM production_tickets {}", where_clause);
    let params_refs: Vec<&dyn ToSql> = param_values.iter().map(|s| s as &dyn ToSql).collect();
    let total: i64 = conn.query_row(&count_sql, params_refs.as_slice(), |row| row.get(0))
        .unwrap_or(0);

    let sql = format!(
        "SELECT * FROM production_tickets {} ORDER BY deadline ASC LIMIT ? OFFSET ?",
        where_clause
    );
    let page_size_str = page_size.to_string();
    let offset_str = offset.to_string();
    param_values.push(page_size_str);
    param_values.push(offset_str);
    let params_refs2: Vec<&dyn ToSql> = param_values.iter().map(|s| s as &dyn ToSql).collect();

    let mut stmt = conn.prepare(&sql).unwrap();
    let ticket_iter = stmt.query_map(params_refs2.as_slice(), |row| row_to_ticket(row)).unwrap();

    let tickets: Vec<ProductionTicket> = ticket_iter.filter_map(|t| t.ok()).collect();

    Json(TicketListResponse {
        tickets,
        total,
        page,
        page_size,
    })
}

#[get("/tickets/<id>")]
pub fn get_ticket_detail(state: &State<DbState>, id: &str) -> Option<Json<ProductionTicket>> {
    let conn = rusqlite::Connection::open(&state.db_path).unwrap();

    let ticket = conn.query_row(
        "SELECT * FROM production_tickets WHERE id = ?",
        params![id],
        |row| row_to_ticket(row),
    ).ok();

    ticket.map(Json)
}

fn add_audit_log_with_id(
    conn: &rusqlite::Connection,
    audit_id: Uuid,
    ticket_id: &Uuid,
    ticket_no: &str,
    operator: &str,
    operator_role: &str,
    action: &str,
    from_status: &str,
    to_status: &str,
    failure_reason: Option<&str>,
    remark: Option<&str>,
    correction_type: Option<&str>,
    version_from: Option<i32>,
    version_to: Option<i32>,
) -> Result<(), rusqlite::Error> {
    let now = Utc::now();

    conn.execute(
        "INSERT INTO audit_logs (
            id, ticket_id, ticket_no, operator, operator_role,
            action, from_status, to_status, failure_reason, remark,
            correction_type, version_from, version_to, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
        params![
            audit_id.to_string(),
            ticket_id.to_string(),
            ticket_no,
            operator,
            operator_role,
            action,
            from_status,
            to_status,
            failure_reason,
            remark,
            correction_type,
            version_from,
            version_to,
            now.to_rfc3339(),
        ],
    )?;

    Ok(())
}

fn add_audit_log(
    conn: &rusqlite::Connection,
    ticket_id: &Uuid,
    ticket_no: &str,
    operator: &str,
    operator_role: &str,
    action: &str,
    from_status: &str,
    to_status: &str,
    failure_reason: Option<&str>,
    remark: Option<&str>,
    correction_type: Option<&str>,
    version_from: Option<i32>,
    version_to: Option<i32>,
) -> Result<(), rusqlite::Error> {
    add_audit_log_with_id(
        conn,
        Uuid::new_v4(),
        ticket_id,
        ticket_no,
        operator,
        operator_role,
        action,
        from_status,
        to_status,
        failure_reason,
        remark,
        correction_type,
        version_from,
        version_to,
    )
}

fn add_audit_log_str(
    conn: &rusqlite::Connection,
    ticket_id: &str,
    ticket_no: &str,
    operator: &str,
    operator_role: &str,
    action: &str,
    from_status: &str,
    to_status: &str,
    failure_reason: Option<&str>,
    remark: Option<&str>,
    correction_type: Option<&str>,
    version_from: Option<i32>,
    version_to: Option<i32>,
) -> Result<(), rusqlite::Error> {
    let log_id = Uuid::new_v4();
    let now = Utc::now();

    conn.execute(
        "INSERT INTO audit_logs (
            id, ticket_id, ticket_no, operator, operator_role,
            action, from_status, to_status, failure_reason, remark,
            correction_type, version_from, version_to, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
        params![
            log_id.to_string(),
            ticket_id,
            ticket_no,
            operator,
            operator_role,
            action,
            from_status,
            to_status,
            failure_reason,
            remark,
            correction_type,
            version_from,
            version_to,
            now.to_rfc3339(),
        ],
    )?;

    Ok(())
}

fn get_next_handler(status: &str) -> &'static str {
    match status {
        "pending_correction" => "material_clerk",
        "under_review" => "quality_engineer",
        "completed" => "production_manager",
        _ => "material_clerk",
    }
}

fn correction_type_for_role(role: &str) -> String {
    match role {
        "material_clerk" => "initial_correction".to_string(),
        "quality_engineer" => "review_supplement".to_string(),
        "production_manager" => "manager_remark".to_string(),
        _ => "unknown".to_string(),
    }
}

fn validate_role_permission(from_status: &str, to_status: &str, operator_role: &str) -> Result<(), String> {
    let allowed = match (from_status, to_status, operator_role) {
        ("pending_correction", "under_review", "material_clerk") => true,
        ("under_review", "completed", "quality_engineer") => true,
        ("under_review", "pending_correction", "quality_engineer") => true,
        ("completed", "under_review", "production_manager") => true,
        _ => false,
    };

    if !allowed {
        let role_display = match operator_role {
            "material_clerk" => "物料员",
            "quality_engineer" => "品质工程师",
            "production_manager" => "生产经理",
            _ => operator_role,
        };
        let from_display = status_display(from_status);
        let to_display = status_display(to_status);
        return Err(format!(
            "权限不足：{} 无法执行从「{}」到「{}」的状态流转",
            role_display, from_display, to_display
        ));
    }

    Ok(())
}

#[put("/tickets/<id>", data = "<req>")]
pub fn update_ticket(
    state: &State<DbState>,
    id: &str,
    req: Json<TicketUpdateRequest>,
) -> Result<Json<ProductionTicket>, Json<String>> {
    let conn = rusqlite::Connection::open(&state.db_path).unwrap();

    let ticket = conn.query_row(
        "SELECT * FROM production_tickets WHERE id = ?",
        params![id],
        |row| row_to_ticket(row),
    ).map_err(|_| Json("工单不存在".to_string()))?;

    let mut new_status = ticket.status.clone();
    let mut new_correction_note = ticket.correction_note.clone();
    let mut new_remark = ticket.audit_remark.clone();
    let mut action = "更新工单".to_string();
    let from_status = ticket.status.clone();
    let mut correction_type: Option<String> = None;

    if let Some(s) = &req.status {
        if TicketStatus::from_str(s).is_none() {
            let reason = "无效的状态值".to_string();
            let _ = add_audit_log(
                &conn,
                &ticket.id,
                &ticket.ticket_no,
                &req.operator,
                &req.operator_role,
                "更新失败",
                &from_status,
                &from_status,
                Some(&reason),
                req.remark.as_deref(),
                None,
                Some(ticket.version),
                Some(ticket.version),
            );
            return Err(Json(reason));
        }

        let to_status = s.clone();

        if from_status == to_status {
            if ticket.current_handler != req.operator_role {
                let reason = format!(
                    "权限不足：只有当前处理人才能补录信息，当前处理人是{}",
                    role_display(&ticket.current_handler)
                );
                let _ = add_audit_log(
                    &conn,
                    &ticket.id,
                    &ticket.ticket_no,
                    &req.operator,
                    &req.operator_role,
                    "更新失败",
                    &from_status,
                    &from_status,
                    Some(&reason),
                    req.remark.as_deref(),
                    None,
                    Some(ticket.version),
                    Some(ticket.version),
                );
                return Err(Json(reason));
            }
            correction_type = Some(correction_type_for_role(&req.operator_role));
            action = "补录信息".to_string();
            new_status = to_status;
        } else {
            let valid_transition = match (from_status.as_str(), to_status.as_str()) {
                ("pending_correction", "under_review") => true,
                ("under_review", "completed") => true,
                ("under_review", "pending_correction") => true,
                ("completed", "under_review") => true,
                _ => false,
            };

            if !valid_transition {
                let reason = format!("无效的状态流转: {} -> {}", from_status, to_status);
                let _ = add_audit_log(
                    &conn,
                    &ticket.id,
                    &ticket.ticket_no,
                    &req.operator,
                    &req.operator_role,
                    "更新失败",
                    &from_status,
                    &from_status,
                    Some(&reason),
                    req.remark.as_deref(),
                    None,
                    Some(ticket.version),
                    Some(ticket.version),
                );
                return Err(Json(reason));
            }

            if let Err(reason) = validate_role_permission(&from_status, &to_status, &req.operator_role) {
                let _ = add_audit_log(
                    &conn,
                    &ticket.id,
                    &ticket.ticket_no,
                    &req.operator,
                    &req.operator_role,
                    "更新失败",
                    &from_status,
                    &from_status,
                    Some(&reason),
                    req.remark.as_deref(),
                    None,
                    Some(ticket.version),
                    Some(ticket.version),
                );
                return Err(Json(reason));
            }

            action = format!("状态变更: {} -> {}", from_status, to_status);
            new_status = to_status;
        }
    }

    if let Some(note) = &req.correction_note {
        new_correction_note = Some(note.clone());
        if action == "更新工单" {
            correction_type = Some(correction_type_for_role(&req.operator_role));
            action = "补录信息".to_string();
        }
    }

    if let Some(remark) = &req.remark {
        new_remark = Some(remark.clone());
    }

    if new_status == from_status && (req.correction_note.is_some() || req.remark.is_some()) {
        if ticket.current_handler != req.operator_role {
            let reason = format!(
                "权限不足：只有当前处理人才能补录信息，当前处理人是{}",
                role_display(&ticket.current_handler)
            );
            let _ = add_audit_log(
                &conn,
                &ticket.id,
                &ticket.ticket_no,
                &req.operator,
                &req.operator_role,
                "更新失败",
                &from_status,
                &from_status,
                Some(&reason),
                req.remark.as_deref(),
                None,
                Some(ticket.version),
                Some(ticket.version),
            );
            return Err(Json(reason));
        }
        if correction_type.is_none() {
            correction_type = Some(correction_type_for_role(&req.operator_role));
        }
    }

    let new_handler = get_next_handler(&new_status).to_string();
    let new_version = ticket.version + 1;
    let now = Utc::now();

    let is_correction = action == "补录信息";
    let new_correction_version_from = if is_correction {
        Some(ticket.version)
    } else {
        ticket.last_correction_version_from
    };
    let (new_correction_type, new_correction_operator, new_correction_version, new_correction_audit_id) = if is_correction {
        let audit_id = Uuid::new_v4();
        (
            correction_type.clone(),
            Some(req.operator.clone()),
            Some(new_version),
            Some(audit_id.to_string()),
        )
    } else {
        (
            ticket.last_correction_type.clone(),
            ticket.last_correction_operator.clone(),
            ticket.last_correction_version,
            ticket.last_correction_audit_id.clone(),
        )
    };

    let update_result = conn.execute(
        "UPDATE production_tickets SET
            status = ?, current_handler = ?, version = ?,
            audit_remark = ?, correction_note = ?, updated_at = ?,
            last_correction_type = ?, last_correction_operator = ?,
            last_correction_version = ?, last_correction_version_from = ?,
            last_correction_audit_id = ?
         WHERE id = ?",
        params![
            new_status,
            new_handler,
            new_version,
            new_remark,
            new_correction_note,
            now.to_rfc3339(),
            new_correction_type,
            new_correction_operator,
            new_correction_version,
            new_correction_version_from,
            new_correction_audit_id,
            id,
        ],
    );

    match update_result {
        Ok(_) => {
            if is_correction {
                let audit_id = Uuid::parse_str(new_correction_audit_id.as_deref().unwrap()).unwrap();
                let _ = add_audit_log_with_id(
                    &conn,
                    audit_id,
                    &ticket.id,
                    &ticket.ticket_no,
                    &req.operator,
                    &req.operator_role,
                    &action,
                    &ticket.status,
                    &new_status,
                    None,
                    req.remark.as_deref(),
                    correction_type.as_deref(),
                    Some(ticket.version),
                    Some(new_version),
                );
            } else {
                let _ = add_audit_log(
                    &conn,
                    &ticket.id,
                    &ticket.ticket_no,
                    &req.operator,
                    &req.operator_role,
                    &action,
                    &ticket.status,
                    &new_status,
                    None,
                    req.remark.as_deref(),
                    correction_type.as_deref(),
                    Some(ticket.version),
                    Some(new_version),
                );
            }

            let updated = conn.query_row(
                "SELECT * FROM production_tickets WHERE id = ?",
                params![id],
                |row| row_to_ticket(row),
            ).unwrap();

            Ok(Json(updated))
        }
        Err(e) => {
            let reason = format!("更新失败: {}", e);
            let _ = add_audit_log(
                &conn,
                &ticket.id,
                &ticket.ticket_no,
                &req.operator,
                &req.operator_role,
                "更新失败",
                &ticket.status,
                &ticket.status,
                Some(&reason),
                req.remark.as_deref(),
                None,
                Some(ticket.version),
                Some(ticket.version),
            );
            Err(Json(reason))
        }
    }
}

#[post("/tickets/batch", data = "<req>")]
pub fn batch_update_tickets(
    state: &State<DbState>,
    req: Json<BatchUpdateRequest>,
) -> Json<BatchUpdateResult> {
    let conn = rusqlite::Connection::open(&state.db_path).unwrap();
    let mut successes = 0;
    let mut failures: Vec<BatchFailure> = Vec::new();

    if TicketStatus::from_str(&req.status).is_none() {
        for ticket_id in &req.ticket_ids {
            let _ = add_audit_log_str(
                &conn,
                &ticket_id.to_string(),
                "未知",
                &req.operator,
                &req.operator_role,
                "批量更新失败",
                "未知",
                "未知",
                Some("无效的目标状态"),
                req.remark.as_deref(),
                None,
                None,
                None,
            );
        }
        return Json(BatchUpdateResult {
            success_count: 0,
            failed_count: req.ticket_ids.len(),
            failures: req.ticket_ids.iter().map(|id| BatchFailure {
                ticket_id: *id,
                ticket_no: "未知".to_string(),
                reason: "无效的目标状态".to_string(),
            }).collect(),
        });
    }

    let target_status = req.status.clone();

    for ticket_id in &req.ticket_ids {
        let ticket_result = conn.query_row(
            "SELECT * FROM production_tickets WHERE id = ?",
            params![ticket_id.to_string()],
            |row| row_to_ticket(row),
        );

        match ticket_result {
            Ok(ticket) => {
                let from_status = ticket.status.clone();
                let to_status = target_status.clone();

                let valid_transition = match (from_status.as_str(), to_status.as_str()) {
                    ("pending_correction", "under_review") => true,
                    ("under_review", "completed") => true,
                    ("under_review", "pending_correction") => true,
                    ("completed", "under_review") => true,
                    _ => false,
                };

                if !valid_transition {
                    let reason = format!("无效的状态流转: {} -> {}", from_status, to_status);
                    let _ = add_audit_log(
                        &conn,
                        &ticket.id,
                        &ticket.ticket_no,
                        &req.operator,
                        &req.operator_role,
                        "批量更新失败",
                        &from_status,
                        &from_status,
                        Some(&reason),
                        req.remark.as_deref(),
                        None,
                        Some(ticket.version),
                        Some(ticket.version),
                    );
                    failures.push(BatchFailure {
                        ticket_id: ticket.id,
                        ticket_no: ticket.ticket_no.clone(),
                        reason,
                    });
                    continue;
                }

                if let Err(reason) = validate_role_permission(&from_status, &to_status, &req.operator_role) {
                    let _ = add_audit_log(
                        &conn,
                        &ticket.id,
                        &ticket.ticket_no,
                        &req.operator,
                        &req.operator_role,
                        "批量更新失败",
                        &from_status,
                        &from_status,
                        Some(&reason),
                        req.remark.as_deref(),
                        None,
                        Some(ticket.version),
                        Some(ticket.version),
                    );
                    failures.push(BatchFailure {
                        ticket_id: ticket.id,
                        ticket_no: ticket.ticket_no.clone(),
                        reason,
                    });
                    continue;
                }

                let new_handler = get_next_handler(&to_status).to_string();
                let new_version = ticket.version + 1;
                let now = Utc::now();

                let update_result = conn.execute(
                    "UPDATE production_tickets SET
                        status = ?, current_handler = ?, version = ?, updated_at = ?
                     WHERE id = ?",
                    params![
                        to_status,
                        new_handler,
                        new_version,
                        now.to_rfc3339(),
                        ticket.id.to_string(),
                    ],
                );

                match update_result {
                    Ok(_) => {
                        let action = format!("批量状态变更: {} -> {}", from_status, to_status);
                        let _ = add_audit_log(
                            &conn,
                            &ticket.id,
                            &ticket.ticket_no,
                            &req.operator,
                            &req.operator_role,
                            &action,
                            &from_status,
                            &to_status,
                            None,
                            req.remark.as_deref(),
                            None,
                            Some(ticket.version),
                            Some(new_version),
                        );
                        successes += 1;
                    }
                    Err(e) => {
                        let reason = format!("更新失败: {}", e);
                        let _ = add_audit_log(
                            &conn,
                            &ticket.id,
                            &ticket.ticket_no,
                            &req.operator,
                            &req.operator_role,
                            "批量更新失败",
                            &from_status,
                            &from_status,
                            Some(&reason),
                            req.remark.as_deref(),
                            None,
                            Some(ticket.version),
                            Some(ticket.version),
                        );
                        failures.push(BatchFailure {
                            ticket_id: ticket.id,
                            ticket_no: ticket.ticket_no.clone(),
                            reason,
                        });
                    }
                }
            }
            Err(_) => {
                let reason = "工单不存在".to_string();
                let _ = add_audit_log_str(
                    &conn,
                    &ticket_id.to_string(),
                    "未知",
                    &req.operator,
                    &req.operator_role,
                    "批量更新失败",
                    "未知",
                    "未知",
                    Some(&reason),
                    req.remark.as_deref(),
                    None,
                    None,
                    None,
                );
                failures.push(BatchFailure {
                    ticket_id: *ticket_id,
                    ticket_no: "未知".to_string(),
                    reason,
                });
            }
        }
    }

    Json(BatchUpdateResult {
        success_count: successes,
        failed_count: failures.len(),
        failures,
    })
}

#[get("/tickets/export?<status>&<process_module>&<warning_level>&<responsible_person>&<correction_type>&<last_correction_operator>&<version_min>&<version_max>&<keyword>")]
pub fn export_tickets(
    state: &State<DbState>,
    status: Option<String>,
    process_module: Option<String>,
    warning_level: Option<String>,
    responsible_person: Option<String>,
    correction_type: Option<String>,
    last_correction_operator: Option<String>,
    version_min: Option<i32>,
    version_max: Option<i32>,
    keyword: Option<String>,
) -> Result<Vec<u8>, String> {
    let conn = rusqlite::Connection::open(&state.db_path).map_err(|e| e.to_string())?;

    let mut conditions: Vec<String> = Vec::new();
    let mut param_values: Vec<String> = Vec::new();

    if let Some(s) = status {
        conditions.push("status = ?".to_string());
        param_values.push(s);
    }
    if let Some(m) = process_module {
        conditions.push("process_module = ?".to_string());
        param_values.push(m);
    }
    if let Some(w) = warning_level {
        conditions.push("warning_level = ?".to_string());
        param_values.push(w);
    }
    if let Some(r) = responsible_person {
        conditions.push("responsible_person LIKE ?".to_string());
        param_values.push(format!("%{}%", r));
    }
    if let Some(ct) = correction_type {
        conditions.push("last_correction_type = ?".to_string());
        param_values.push(ct);
    }
    if let Some(lco) = last_correction_operator {
        conditions.push("last_correction_operator LIKE ?".to_string());
        param_values.push(format!("%{}%", lco));
    }
    if let Some(vmin) = version_min {
        conditions.push("version >= ?".to_string());
        param_values.push(vmin.to_string());
    }
    if let Some(vmax) = version_max {
        conditions.push("version <= ?".to_string());
        param_values.push(vmax.to_string());
    }
    if let Some(k) = keyword {
        conditions.push("(ticket_no LIKE ? OR product_name LIKE ? OR product_model LIKE ? OR batch_no LIKE ? OR correction_note LIKE ?)".to_string());
        param_values.push(format!("%{}%", k));
        param_values.push(format!("%{}%", k));
        param_values.push(format!("%{}%", k));
        param_values.push(format!("%{}%", k));
        param_values.push(format!("%{}%", k));
    }

    let where_clause = if conditions.is_empty() {
        String::from("")
    } else {
        format!("WHERE {}", conditions.join(" AND "))
    };

    let sql = format!(
        "SELECT * FROM production_tickets {} ORDER BY deadline ASC",
        where_clause
    );

    let params_refs: Vec<&dyn ToSql> = param_values.iter().map(|s| s as &dyn ToSql).collect();
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let ticket_iter = stmt.query_map(params_refs.as_slice(), |row| row_to_ticket(row))
        .map_err(|e| e.to_string())?;

    let tickets: Vec<ProductionTicket> = ticket_iter.filter_map(|t| t.ok()).collect();

    let mut wtr = csv::Writer::from_writer(vec![]);

    let _ = wtr.write_record(&[
        "生产流转单号",
        "产品名称",
        "产品型号",
        "批次号",
        "数量",
        "流程模块",
        "状态",
        "当前处理人",
        "责任人",
        "截止时间",
        "预警等级",
        "版本",
        "补正备注",
        "最近补录类型",
        "最近补录操作人",
        "最近补录版本变化",
        "补录关联审计ID",
        "创建时间",
        "更新时间",
        "数据导出时间",
    ]);

    let export_time = Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();

    for ticket in tickets {
        let ver_change = if ticket.last_correction_version_from.is_some() && ticket.last_correction_version.is_some() {
            format!(
                "V{}→V{}",
                ticket.last_correction_version_from.unwrap(),
                ticket.last_correction_version.unwrap()
            )
        } else {
            String::from("")
        };
        let ct_display = ticket.last_correction_type.clone().map(|t|
            match t.as_str() {
                "initial_correction" => "初始补正".to_string(),
                "review_supplement" => "复核补录".to_string(),
                "manager_remark" => "经理备注".to_string(),
                _ => t,
            }
        ).unwrap_or_default();
        let _ = wtr.write_record(&[
            ticket.ticket_no,
            ticket.product_name,
            ticket.product_model,
            ticket.batch_no,
            ticket.quantity.to_string(),
            module_display(&ticket.process_module),
            status_display(&ticket.status),
            role_display(&ticket.current_handler),
            ticket.responsible_person,
            ticket.deadline.format("%Y-%m-%d %H:%M:%S").to_string(),
            warning_display(&ticket.warning_level),
            format!("V{}", ticket.version),
            ticket.correction_note.unwrap_or_default(),
            ct_display,
            ticket.last_correction_operator.unwrap_or_default(),
            ver_change,
            ticket.last_correction_audit_id.unwrap_or_default(),
            ticket.created_at.format("%Y-%m-%d %H:%M:%S").to_string(),
            ticket.updated_at.format("%Y-%m-%d %H:%M:%S").to_string(),
            export_time.clone(),
        ]);
    }

    let data = wtr.into_inner().map_err(|e| e.to_string())?;
    Ok(data)
}

fn status_display(s: &str) -> String {
    TicketStatus::from_str(s)
        .map(|t| t.to_display().to_string())
        .unwrap_or_else(|| s.to_string())
}

fn module_display(m: &str) -> String {
    ProcessModule::from_str(m)
        .map(|p| p.to_display().to_string())
        .unwrap_or_else(|| m.to_string())
}

fn warning_display(w: &str) -> String {
    WarningLevel::from_str(w)
        .map(|wl| wl.to_display().to_string())
        .unwrap_or_else(|| w.to_string())
}

fn role_display(r: &str) -> String {
    Role::from_str(r)
        .map(|role| role.to_display().to_string())
        .unwrap_or_else(|| r.to_string())
}
