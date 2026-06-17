use rocket::http::Status;
use rocket::serde::json::Json;
use rocket::State;
use uuid::Uuid;

use crate::db::{
    execute, get_all_batch_imports, get_all_users, get_audits_by_ticket, get_batch_import_by_id,
    get_batch_item_by_id, get_items_by_batch, get_ticket_by_id, get_ticket_by_no, get_tickets,
    get_user_by_id, get_user_by_username, insert_audit, insert_batch_import, insert_batch_item,
    insert_ticket, update_ticket_status, validate_batch_row, Db,
};
use crate::models::{
    AuditTrail, BatchImport, BatchImportDetail, BatchImportItem, BatchImportRequest,
    BatchImportRow, CorrectRequest, CreateTicketRequest, LoginRequest, ProcessRequest,
    ReturnRequest, RetryRequest, ServiceTicket, UpdateTicketRequest, User, VerifyRequest,
};

fn now() -> String {
    chrono::Utc::now().to_rfc3339()
}

fn valid_transition(from: &str, to: &str) -> bool {
    matches!(
        (from, to),
        ("registered", "processing")
            | ("processing", "verified")
            | ("processing", "returned")
            | ("returned", "registered")
            | ("verified", "archived")
            | ("registered", "conflict")
            | ("conflict", "registered")
    )
}

fn get_user_name_or_unknown(conn: &rusqlite::Connection, user_id: Option<&str>) -> String {
    user_id
        .and_then(|id| get_user_by_id(conn, id).ok().flatten())
        .map(|u| u.display_name)
        .unwrap_or_else(|| "未知用户".to_string())
}

#[post("/api/auth/login", format = "json", data = "<req>")]
pub async fn login(db: &State<Db>, req: Json<LoginRequest>) -> Result<Json<User>, Status> {
    let username = req.username.clone();
    let password = req.password.clone();

    let user_opt = execute(db, move |conn| get_user_by_username(conn, &username)).await;

    match user_opt {
        Ok(Some(user)) if user.password == password => Ok(Json(user)),
        _ => Err(Status::Unauthorized),
    }
}

#[get("/api/users")]
pub async fn list_users(db: &State<Db>) -> Result<Json<Vec<User>>, Status> {
    execute(db, |conn| get_all_users(conn))
        .await
        .map(Json)
        .map_err(|_| Status::InternalServerError)
}

#[get("/api/tickets?<status>&<assigned_to>&<priority>")]
pub async fn list_tickets(
    db: &State<Db>,
    status: Option<String>,
    assigned_to: Option<String>,
    priority: Option<String>,
) -> Result<Json<Vec<ServiceTicket>>, Status> {
    execute(db, move |conn| {
        get_tickets(
            conn,
            status.as_deref(),
            assigned_to.as_deref(),
            priority.as_deref(),
        )
    })
    .await
    .map(Json)
    .map_err(|_| Status::InternalServerError)
}

#[get("/api/tickets/<id>")]
pub async fn get_ticket(db: &State<Db>, id: String) -> Result<Json<ServiceTicket>, Status> {
    let ticket_opt = execute(db, move |conn| get_ticket_by_id(conn, &id)).await;
    match ticket_opt {
        Ok(Some(ticket)) => Ok(Json(ticket)),
        Ok(None) => Err(Status::NotFound),
        Err(_) => Err(Status::InternalServerError),
    }
}

#[post("/api/tickets", format = "json", data = "<req>")]
pub async fn create_ticket(
    db: &State<Db>,
    req: Json<CreateTicketRequest>,
) -> Result<Json<ServiceTicket>, Status> {
    let data = req.into_inner();

    if !matches!(
        data.priority.as_str(),
        "low" | "medium" | "high" | "urgent"
    ) {
        return Err(Status::BadRequest);
    }

    if data.ticket_no.trim().is_empty()
        || data.customer_name.trim().is_empty()
        || data.customer_contact.trim().is_empty()
        || data.description.trim().is_empty()
        || data.due_at.trim().is_empty()
    {
        return Err(Status::BadRequest);
    }

    let ticket = ServiceTicket {
        id: Uuid::new_v4().to_string(),
        ticket_no: data.ticket_no.clone(),
        customer_name: data.customer_name,
        customer_contact: data.customer_contact,
        service_type: data.service_type,
        priority: data.priority,
        description: data.description,
        status: "registered".to_string(),
        evidence: None,
        exception_reason: None,
        assigned_to: data.assigned_to.clone(),
        created_by: data.created_by.clone(),
        reviewed_by: None,
        registered_at: now(),
        processed_at: None,
        verified_at: None,
        archived_at: None,
        due_at: data.due_at,
        retry_count: 0,
        last_retry_at: None,
    };

    let ticket_id = ticket.id.clone();
    let operator_id = ticket.created_by.clone();
    let ticket_clone = ticket.clone();

    let result = execute(db, move |conn| {
        let existing = get_ticket_by_no(conn, &ticket_clone.ticket_no)?;
        if existing.is_some() {
            return Err(rusqlite::Error::SqliteFailure(
                rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_CONSTRAINT),
                Some("工单号已存在".to_string()),
            ));
        }
        insert_ticket(conn, &ticket_clone)?;
        let operator_name = get_user_name_or_unknown(conn, operator_id.as_deref());
        let remark = format!("创建工单 {}", ticket_clone.ticket_no);
        let audit = AuditTrail::new(
            &ticket_id,
            "register",
            None,
            Some("registered"),
            operator_id.as_deref(),
            &operator_name,
            Some(&remark),
            None,
        );
        insert_audit(conn, &audit)?;
        Ok(ticket_clone)
    })
    .await;

    match result {
        Ok(t) => Ok(Json(t)),
        Err(_) => Err(Status::BadRequest),
    }
}

#[put("/api/tickets/<id>", format = "json", data = "<req>")]
pub async fn update_ticket(
    db: &State<Db>,
    id: String,
    req: Json<UpdateTicketRequest>,
) -> Result<Json<ServiceTicket>, Status> {
    let data = req.into_inner();

    if let Some(ref priority) = data.priority {
        if !matches!(priority.as_str(), "low" | "medium" | "high" | "urgent") {
            return Err(Status::BadRequest);
        }
    }

    let id_clone = id.clone();
    let result = execute(db, move |conn| {
        let existing = match get_ticket_by_id(conn, &id_clone)? {
            Some(t) => t,
            None => return Ok(None),
        };

        let mut updated = existing.clone();
        let mut changed_fields: Vec<&str> = Vec::new();

        if let Some(v) = data.customer_name.clone() {
            updated.customer_name = v;
            changed_fields.push("客户名称");
        }
        if let Some(v) = data.customer_contact.clone() {
            updated.customer_contact = v;
            changed_fields.push("联系方式");
        }
        if let Some(v) = data.service_type.clone() {
            updated.service_type = v;
            changed_fields.push("服务类型");
        }
        if let Some(v) = data.priority.clone() {
            updated.priority = v;
            changed_fields.push("优先级");
        }
        if let Some(v) = data.description.clone() {
            updated.description = v;
            changed_fields.push("描述");
        }
        if let Some(v) = data.due_at.clone() {
            updated.due_at = v;
            changed_fields.push("截止时间");
        }
        if let Some(v) = data.assigned_to.clone() {
            updated.assigned_to = Some(v);
            changed_fields.push("处理人");
        }

        let old_status = existing.status.clone();
        let new_status = data.status.clone().unwrap_or_else(|| old_status.clone());
        let status_changed = old_status != new_status;

        if status_changed && !valid_transition(&old_status, &new_status) {
            return Err(rusqlite::Error::SqliteFailure(
                rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_MISMATCH),
                Some("状态转换不合法".to_string()),
            ));
        }

        updated.status = new_status.clone();

        conn.execute(
            "UPDATE service_tickets SET
                customer_name = ?1, customer_contact = ?2, service_type = ?3,
                priority = ?4, description = ?5, due_at = ?6, assigned_to = ?7,
                status = ?8 WHERE id = ?9",
            rusqlite::params![
                updated.customer_name,
                updated.customer_contact,
                updated.service_type,
                updated.priority,
                updated.description,
                updated.due_at,
                updated.assigned_to,
                updated.status,
                id_clone,
            ],
        )?;

        if status_changed || !changed_fields.is_empty() {
            let remark = if !changed_fields.is_empty() {
                format!("更新字段: {}", changed_fields.join(", "))
            } else {
                "更新工单".to_string()
            };
            let operator_name = "系统操作".to_string();
            let audit = AuditTrail::new(
                &id_clone,
                if status_changed { "update_status" } else { "update_status" },
                if status_changed { Some(&old_status) } else { None },
                if status_changed { Some(&new_status) } else { None },
                None,
                &operator_name,
                Some(&remark),
                None,
            );
            insert_audit(conn, &audit)?;
        }

        Ok(Some(updated))
    })
    .await;

    match result {
        Ok(Some(t)) => Ok(Json(t)),
        Ok(None) => Err(Status::NotFound),
        Err(_) => Err(Status::BadRequest),
    }
}

#[put("/api/tickets/<id>/process", format = "json", data = "<req>")]
pub async fn process_ticket(
    db: &State<Db>,
    id: String,
    req: Json<ProcessRequest>,
) -> Result<Json<Vec<ServiceTicket>>, Status> {
    let data = req.into_inner();
    let id_clone = id.clone();
    let evidence = data.evidence.clone();
    let operator_id = data.operator_id.clone();

    let result = execute(db, move |conn| {
        let mut ticket = match get_ticket_by_id(conn, &id_clone)? {
            Some(t) => t,
            None => return Ok(None),
        };

        if ticket.status != "registered" {
            return Err(rusqlite::Error::SqliteFailure(
                rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_MISMATCH),
                Some("只有已登记工单可办理".to_string()),
            ));
        }

        let old_status = ticket.status.clone();
        ticket.status = "processing".to_string();
        ticket.evidence = Some(evidence);
        ticket.processed_at = Some(now());

        conn.execute(
            "UPDATE service_tickets SET status = ?1, evidence = ?2, processed_at = ?3 WHERE id = ?4",
            rusqlite::params![ticket.status, ticket.evidence, ticket.processed_at, id_clone],
        )?;

        let operator_name = get_user_name_or_unknown(conn, Some(&operator_id));
        let audit = AuditTrail::new(
            &id_clone,
            "process",
            Some(&old_status),
            Some(&ticket.status),
            Some(&operator_id),
            &operator_name,
            Some("工单办理"),
            ticket.evidence.as_deref(),
        );
        insert_audit(conn, &audit)?;

        let all = get_tickets(conn, None, None, None)?;
        Ok(Some(all))
    })
    .await;

    match result {
        Ok(Some(tickets)) => Ok(Json(tickets)),
        Ok(None) => Err(Status::NotFound),
        Err(_) => Err(Status::BadRequest),
    }
}

#[put("/api/tickets/<id>/verify", format = "json", data = "<req>")]
pub async fn verify_ticket(
    db: &State<Db>,
    id: String,
    req: Json<VerifyRequest>,
) -> Result<Json<ServiceTicket>, Status> {
    let data = req.into_inner();
    let id_clone = id.clone();
    let remark = data.remark.clone();
    let operator_id = data.operator_id.clone();

    let result = execute(db, move |conn| {
        let mut ticket = match get_ticket_by_id(conn, &id_clone)? {
            Some(t) => t,
            None => return Ok(None),
        };

        if ticket.status != "processing" {
            return Err(rusqlite::Error::SqliteFailure(
                rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_MISMATCH),
                Some("只有办理中工单可核验".to_string()),
            ));
        }

        let old_status = ticket.status.clone();
        ticket.status = "verified".to_string();
        ticket.verified_at = Some(now());
        ticket.reviewed_by = Some(operator_id.clone());

        conn.execute(
            "UPDATE service_tickets SET status = ?1, verified_at = ?2, reviewed_by = ?3 WHERE id = ?4",
            rusqlite::params![ticket.status, ticket.verified_at, ticket.reviewed_by, id_clone],
        )?;

        let operator_name = get_user_name_or_unknown(conn, Some(&operator_id));
        let audit = AuditTrail::new(
            &id_clone,
            "verify",
            Some(&old_status),
            Some(&ticket.status),
            Some(&operator_id),
            &operator_name,
            remark.as_deref(),
            None,
        );
        insert_audit(conn, &audit)?;

        Ok(Some(ticket))
    })
    .await;

    match result {
        Ok(Some(t)) => Ok(Json(t)),
        Ok(None) => Err(Status::NotFound),
        Err(_) => Err(Status::BadRequest),
    }
}

#[put("/api/tickets/<id>/return", format = "json", data = "<req>")]
pub async fn return_ticket(
    db: &State<Db>,
    id: String,
    req: Json<ReturnRequest>,
) -> Result<Json<ServiceTicket>, Status> {
    let data = req.into_inner();
    let id_clone = id.clone();
    let exception_reason = data.exception_reason.clone();
    let operator_id = data.operator_id.clone();

    let result = execute(db, move |conn| {
        let mut ticket = match get_ticket_by_id(conn, &id_clone)? {
            Some(t) => t,
            None => return Ok(None),
        };

        if ticket.status != "processing" {
            return Err(rusqlite::Error::SqliteFailure(
                rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_MISMATCH),
                Some("只有办理中工单可退回".to_string()),
            ));
        }

        let old_status = ticket.status.clone();
        ticket.status = "returned".to_string();
        ticket.exception_reason = Some(exception_reason.clone());
        ticket.reviewed_by = Some(operator_id.clone());

        conn.execute(
            "UPDATE service_tickets SET status = ?1, exception_reason = ?2, reviewed_by = ?3 WHERE id = ?4",
            rusqlite::params![ticket.status, ticket.exception_reason, ticket.reviewed_by, id_clone],
        )?;

        let operator_name = get_user_name_or_unknown(conn, Some(&operator_id));
        let audit = AuditTrail::new(
            &id_clone,
            "return",
            Some(&old_status),
            Some(&ticket.status),
            Some(&operator_id),
            &operator_name,
            Some(&exception_reason),
            None,
        );
        insert_audit(conn, &audit)?;

        Ok(Some(ticket))
    })
    .await;

    match result {
        Ok(Some(t)) => Ok(Json(t)),
        Ok(None) => Err(Status::NotFound),
        Err(_) => Err(Status::BadRequest),
    }
}

#[put("/api/tickets/<id>/correct", format = "json", data = "<req>")]
pub async fn correct_ticket(
    db: &State<Db>,
    id: String,
    req: Json<CorrectRequest>,
) -> Result<Json<ServiceTicket>, Status> {
    let data = req.into_inner();
    let id_clone = id.clone();
    let remark = data.remark.clone();
    let operator_id = data.operator_id.clone();

    let result = execute(db, move |conn| {
        let mut ticket = match get_ticket_by_id(conn, &id_clone)? {
            Some(t) => t,
            None => return Ok(None),
        };

        if ticket.status != "returned" {
            return Err(rusqlite::Error::SqliteFailure(
                rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_MISMATCH),
                Some("只有已退回工单可补正".to_string()),
            ));
        }

        let old_status = ticket.status.clone();
        ticket.status = "registered".to_string();
        if let Some(desc) = data.description.clone() {
            ticket.description = desc;
        }
        if let Some(contact) = data.customer_contact.clone() {
            ticket.customer_contact = contact;
        }
        ticket.exception_reason = None;

        conn.execute(
            "UPDATE service_tickets SET status = ?1, description = ?2, customer_contact = ?3, exception_reason = ?4 WHERE id = ?5",
            rusqlite::params![
                ticket.status, ticket.description, ticket.customer_contact,
                ticket.exception_reason, id_clone
            ],
        )?;

        let operator_name = get_user_name_or_unknown(conn, Some(&operator_id));
        let audit = AuditTrail::new(
            &id_clone,
            "correct",
            Some(&old_status),
            Some(&ticket.status),
            Some(&operator_id),
            &operator_name,
            Some(&remark),
            None,
        );
        insert_audit(conn, &audit)?;

        Ok(Some(ticket))
    })
    .await;

    match result {
        Ok(Some(t)) => Ok(Json(t)),
        Ok(None) => Err(Status::NotFound),
        Err(_) => Err(Status::BadRequest),
    }
}

#[put("/api/tickets/<id>/archive")]
pub async fn archive_ticket(db: &State<Db>, id: String) -> Result<Json<ServiceTicket>, Status> {
    let id_clone = id.clone();

    let result = execute(db, move |conn| {
        let mut ticket = match get_ticket_by_id(conn, &id_clone)? {
            Some(t) => t,
            None => return Ok(None),
        };

        if ticket.status != "verified" {
            return Err(rusqlite::Error::SqliteFailure(
                rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_MISMATCH),
                Some("只有已核验工单可归档".to_string()),
            ));
        }

        let old_status = ticket.status.clone();
        ticket.status = "archived".to_string();
        ticket.archived_at = Some(now());

        conn.execute(
            "UPDATE service_tickets SET status = ?1, archived_at = ?2 WHERE id = ?3",
            rusqlite::params![ticket.status, ticket.archived_at, id_clone],
        )?;

        let operator_name = "系统操作".to_string();
        let audit = AuditTrail::new(
            &id_clone,
            "archive",
            Some(&old_status),
            Some(&ticket.status),
            None,
            &operator_name,
            Some("复核归档"),
            None,
        );
        insert_audit(conn, &audit)?;

        Ok(Some(ticket))
    })
    .await;

    match result {
        Ok(Some(t)) => Ok(Json(t)),
        Ok(None) => Err(Status::NotFound),
        Err(_) => Err(Status::BadRequest),
    }
}

#[get("/api/tickets/<id>/audit")]
pub async fn get_ticket_audit(
    db: &State<Db>,
    id: String,
) -> Result<Json<Vec<AuditTrail>>, Status> {
    execute(db, move |conn| {
        let ticket = get_ticket_by_id(conn, &id)?;
        if ticket.is_none() {
            return Err(rusqlite::Error::QueryReturnedNoRows);
        }
        get_audits_by_ticket(conn, &id)
    })
    .await
    .map(Json)
    .map_err(|_| Status::NotFound)
}

#[post("/api/batch-import", format = "json", data = "<req>")]
pub async fn batch_import(
    db: &State<Db>,
    req: Json<BatchImportRequest>,
) -> Result<Json<BatchImportDetail>, Status> {
    let data = req.into_inner();
    let file_name = data.file_name.clone();
    let imported_by = data.imported_by.clone();
    let rows = data.rows.clone();

    let result: rusqlite::Result<BatchImportDetail> = execute(db, move |conn| {
        let batch_id = Uuid::new_v4().to_string();
        let batch_no = format!("BATCH{}", chrono::Utc::now().format("%Y%m%d%H%M%S"));
        let ts = now();

        let total = rows.len() as i64;
        let mut new_count = 0i64;
        let mut overwrite_count = 0i64;
        let mut conflict_count = 0i64;
        let mut fail_count = 0i64;
        let mut items: Vec<BatchImportItem> = Vec::new();

        let operator_name = get_user_name_or_unknown(conn, imported_by.as_deref());

        let mut batch = BatchImport {
            id: batch_id.clone(),
            batch_no: batch_no.clone(),
            file_name: file_name.clone(),
            total_count: total,
            success_count: 0,
            new_count: 0,
            overwrite_count: 0,
            conflict_count: 0,
            fail_count: 0,
            status: "processing".to_string(),
            imported_by: imported_by.clone(),
            imported_at: ts.clone(),
            error_log: None,
        };
        insert_batch_import(conn, &batch)?;

        for (idx, row) in rows.iter().enumerate() {
            let row_index = (idx + 1) as i64;

            let row_overwrite = row.overwrite.or(data.overwrite).unwrap_or(false);
            let effective_row = BatchImportRow {
                overwrite: Some(row_overwrite),
                ..row.clone()
            };

            let raw_data = serde_json::to_string(&effective_row).unwrap_or_default();

            let item_id = Uuid::new_v4().to_string();

            let validation = validate_batch_row(&effective_row);
            if validation.is_err() {
                fail_count += 1;
                let item = BatchImportItem {
                    id: item_id.clone(),
                    batch_id: batch_id.clone(),
                    ticket_no: effective_row.ticket_no.clone(),
                    row_index,
                    action: "fail".to_string(),
                    status: "failed".to_string(),
                    ticket_id: None,
                    error_message: Some(validation.err().unwrap()),
                    retry_count: 0,
                    last_retry_at: None,
                    raw_data,
                    created_at: ts.clone(),
                };
                insert_batch_item(conn, &item)?;
                items.push(item);
                continue;
            }

            let existing = get_ticket_by_no(conn, &effective_row.ticket_no)?;

            match existing {
                None => {
                    let ticket = ServiceTicket {
                        id: Uuid::new_v4().to_string(),
                        ticket_no: effective_row.ticket_no.clone(),
                        customer_name: effective_row.customer_name.clone(),
                        customer_contact: effective_row.customer_contact.clone(),
                        service_type: effective_row.service_type.clone(),
                        priority: effective_row.priority.clone(),
                        description: effective_row.description.clone(),
                        status: "registered".to_string(),
                        evidence: None,
                        exception_reason: None,
                        assigned_to: effective_row.assigned_to.clone(),
                        created_by: imported_by.clone(),
                        reviewed_by: None,
                        registered_at: ts.clone(),
                        processed_at: None,
                        verified_at: None,
                        archived_at: None,
                        due_at: effective_row.due_at.clone(),
                        retry_count: 0,
                        last_retry_at: None,
                    };
                    let ticket_id = ticket.id.clone();
                    insert_ticket(conn, &ticket)?;

                    let assignee_name = get_user_name_or_unknown(conn, effective_row.assigned_to.as_deref());
                    let remark = if effective_row.assigned_to.is_some() {
                        format!("批量导入创建工单，指派给{}", assignee_name)
                    } else {
                        "批量导入创建工单".to_string()
                    };
                    let audit = AuditTrail::new(
                        &ticket_id,
                        "import",
                        None,
                        Some("registered"),
                        imported_by.as_deref(),
                        &operator_name,
                        Some(&remark),
                        None,
                    );
                    insert_audit(conn, &audit)?;

                    new_count += 1;
                    let item = BatchImportItem {
                        id: item_id.clone(),
                        batch_id: batch_id.clone(),
                        ticket_no: effective_row.ticket_no.clone(),
                        row_index,
                        action: "new".to_string(),
                        status: "success".to_string(),
                        ticket_id: Some(ticket_id),
                        error_message: None,
                        retry_count: 0,
                        last_retry_at: None,
                        raw_data,
                        created_at: ts.clone(),
                    };
                    insert_batch_item(conn, &item)?;
                    items.push(item);
                }
                Some(existing_ticket) => {
                    if effective_row.overwrite.unwrap_or(false) {
                        let mut ticket = existing_ticket.clone();
                        ticket.customer_name = effective_row.customer_name.clone();
                        ticket.customer_contact = effective_row.customer_contact.clone();
                        ticket.service_type = effective_row.service_type.clone();
                        ticket.priority = effective_row.priority.clone();
                        ticket.description = effective_row.description.clone();
                        ticket.due_at = effective_row.due_at.clone();
                        if effective_row.assigned_to.is_some() {
                            ticket.assigned_to = effective_row.assigned_to.clone();
                        }
                        ticket.status = "registered".to_string();

                        conn.execute(
                            "UPDATE service_tickets SET customer_name = ?1, customer_contact = ?2,
                             service_type = ?3, priority = ?4, description = ?5, due_at = ?6,
                             assigned_to = ?7, status = ?8 WHERE id = ?9",
                            rusqlite::params![
                                ticket.customer_name, ticket.customer_contact, ticket.service_type,
                                ticket.priority, ticket.description, ticket.due_at, ticket.assigned_to,
                                ticket.status, ticket.id
                            ],
                        )?;

                        let assignee_name = ticket.assigned_to.as_ref()
                            .and_then(|id| get_user_by_id(conn, id).ok().flatten())
                            .map(|u| u.display_name.clone())
                            .unwrap_or_else(|| "未指定".to_string());
                        let remark = format!("批量导入覆盖工单，指派给{}", assignee_name);
                        let audit = AuditTrail::new(
                            &ticket.id,
                            "import",
                            None,
                            None,
                            imported_by.as_deref(),
                            &operator_name,
                            Some(&remark),
                            None,
                        );
                        insert_audit(conn, &audit)?;

                        overwrite_count += 1;
                        let item = BatchImportItem {
                            id: item_id.clone(),
                            batch_id: batch_id.clone(),
                            ticket_no: effective_row.ticket_no.clone(),
                            row_index,
                            action: "overwrite".to_string(),
                            status: "success".to_string(),
                            ticket_id: Some(ticket.id.clone()),
                            error_message: None,
                            retry_count: 0,
                            last_retry_at: None,
                            raw_data,
                            created_at: ts.clone(),
                        };
                        insert_batch_item(conn, &item)?;
                        items.push(item);
                    } else {
                        conflict_count += 1;
                        update_ticket_status(conn, &existing_ticket.id, "conflict")?;

                        let assignee_name = get_user_name_or_unknown(conn, effective_row.assigned_to.as_deref());
                        let remark = format!("批量导入冲突：工单号已存在，指派给{}，未指定覆盖", assignee_name);
                        let audit = AuditTrail::new(
                            &existing_ticket.id,
                            "conflict",
                            Some(&existing_ticket.status),
                            Some("conflict"),
                            imported_by.as_deref(),
                            &operator_name,
                            Some(&remark),
                            None,
                        );
                        insert_audit(conn, &audit)?;

                        let item = BatchImportItem {
                            id: item_id.clone(),
                            batch_id: batch_id.clone(),
                            ticket_no: effective_row.ticket_no.clone(),
                            row_index,
                            action: "conflict".to_string(),
                            status: "failed".to_string(),
                            ticket_id: Some(existing_ticket.id.clone()),
                            error_message: Some("工单号已存在且未指定覆盖".to_string()),
                            retry_count: 0,
                            last_retry_at: None,
                            raw_data,
                            created_at: ts.clone(),
                        };
                        insert_batch_item(conn, &item)?;
                        items.push(item);
                    }
                }
            }
        }

        let success = new_count + overwrite_count;
        let batch_status = if fail_count + conflict_count == 0 {
            "completed"
        } else if success == 0 {
            "failed"
        } else {
            "partial"
        };

        batch.success_count = success;
        batch.new_count = new_count;
        batch.overwrite_count = overwrite_count;
        batch.conflict_count = conflict_count;
        batch.fail_count = fail_count;
        batch.status = batch_status.to_string();

        conn.execute(
            "UPDATE batch_imports SET success_count = ?1, new_count = ?2, overwrite_count = ?3,
             conflict_count = ?4, fail_count = ?5, status = ?6 WHERE id = ?7",
            rusqlite::params![
                batch.success_count, batch.new_count, batch.overwrite_count,
                batch.conflict_count, batch.fail_count, batch.status, batch.id
            ],
        )?;

        Ok(BatchImportDetail { batch, items })
    })
    .await;

    match result {
        Ok(detail) => Ok(Json(detail)),
        Err(_) => Err(Status::InternalServerError),
    }
}

#[get("/api/batch-import")]
pub async fn list_batch_imports(
    db: &State<Db>,
) -> Result<Json<Vec<BatchImport>>, Status> {
    execute(db, |conn| get_all_batch_imports(conn))
        .await
        .map(Json)
        .map_err(|_| Status::InternalServerError)
}

#[get("/api/batch-import/<id>")]
pub async fn get_batch_import_detail(
    db: &State<Db>,
    id: String,
) -> Result<Json<BatchImportDetail>, Status> {
    let id_clone = id.clone();
    let result: rusqlite::Result<Option<BatchImportDetail>> = execute(db, move |conn| {
        let batch = match get_batch_import_by_id(conn, &id_clone)? {
            Some(b) => b,
            None => return Ok(None),
        };
        let items = get_items_by_batch(conn, &id_clone)?;
        Ok(Some(BatchImportDetail { batch, items }))
    })
    .await;

    match result {
        Ok(Some(detail)) => Ok(Json(detail)),
        Ok(None) => Err(Status::NotFound),
        Err(_) => Err(Status::InternalServerError),
    }
}

fn process_single_row(
    conn: &rusqlite::Connection,
    item: &BatchImportItem,
    request_overwrite: Option<bool>,
    operator_id: Option<&str>,
) -> rusqlite::Result<BatchImportItem> {
    let mut row: BatchImportRow = match serde_json::from_str(&item.raw_data) {
        Ok(r) => r,
        Err(e) => {
            let mut updated = item.clone();
            updated.status = "failed".to_string();
            updated.error_message = Some(format!("解析数据失败: {}", e));
            updated.retry_count += 1;
            updated.last_retry_at = Some(now());
            conn.execute(
                "UPDATE batch_import_items SET status = ?1, error_message = ?2, retry_count = ?3, last_retry_at = ?4 WHERE id = ?5",
                rusqlite::params![
                    updated.status, updated.error_message, updated.retry_count,
                    updated.last_retry_at, updated.id
                ],
            )?;
            return Ok(updated);
        }
    };

    // 优先级：请求级（重试时强制覆盖）> 行级 > false
    let effective_overwrite = request_overwrite.or(row.overwrite).unwrap_or(false);
    row.overwrite = Some(effective_overwrite);
    let now_ts = now();

    if let Err(e) = validate_batch_row(&row) {
        let mut updated = item.clone();
        updated.status = "failed".to_string();
        updated.error_message = Some(e);
        updated.retry_count += 1;
        updated.last_retry_at = Some(now_ts.clone());
        let new_raw = serde_json::to_string(&row).unwrap_or_else(|_| item.raw_data.clone());
        conn.execute(
            "UPDATE batch_import_items SET status = ?1, error_message = ?2, retry_count = ?3, last_retry_at = ?4, raw_data = ?5 WHERE id = ?6",
            rusqlite::params![
                updated.status, updated.error_message, updated.retry_count,
                updated.last_retry_at, new_raw, updated.id
            ],
        )?;
        return Ok(updated);
    }

    let operator_name = get_user_name_or_unknown(conn, operator_id);
    let existing = get_ticket_by_no(conn, &row.ticket_no)?;
    let new_raw = serde_json::to_string(&row).unwrap_or_else(|_| item.raw_data.clone());

    match existing {
        None => {
            let ticket = ServiceTicket {
                id: Uuid::new_v4().to_string(),
                ticket_no: row.ticket_no.clone(),
                customer_name: row.customer_name.clone(),
                customer_contact: row.customer_contact.clone(),
                service_type: row.service_type.clone(),
                priority: row.priority.clone(),
                description: row.description.clone(),
                status: "registered".to_string(),
                evidence: None,
                exception_reason: None,
                assigned_to: row.assigned_to.clone(),
                created_by: operator_id.map(|s| s.to_string()),
                reviewed_by: None,
                registered_at: now_ts.clone(),
                processed_at: None,
                verified_at: None,
                archived_at: None,
                due_at: row.due_at.clone(),
                retry_count: item.retry_count + 1,
                last_retry_at: Some(now_ts.clone()),
            };
            let ticket_id = ticket.id.clone();
            insert_ticket(conn, &ticket)?;

            let assignee_name = get_user_name_or_unknown(conn, row.assigned_to.as_deref());
            let remark = format!("重试批量导入创建工单（行号：{}），指派给{}", item.row_index, assignee_name);
            let audit = AuditTrail::new(
                &ticket_id,
                "retry",
                None,
                Some("registered"),
                operator_id,
                &operator_name,
                Some(&remark),
                None,
            );
            insert_audit(conn, &audit)?;

            let mut updated = item.clone();
            updated.action = "new".to_string();
            updated.status = "retried".to_string();
            updated.ticket_id = Some(ticket_id);
            updated.error_message = None;
            updated.retry_count += 1;
            updated.last_retry_at = Some(now_ts.clone());
            conn.execute(
                "UPDATE batch_import_items SET action = ?1, status = ?2, ticket_id = ?3, error_message = ?4, retry_count = ?5, last_retry_at = ?6, raw_data = ?7 WHERE id = ?8",
                rusqlite::params![
                    updated.action, updated.status, updated.ticket_id, updated.error_message,
                    updated.retry_count, updated.last_retry_at, new_raw, updated.id
                ],
            )?;
            Ok(updated)
        }
        Some(existing_ticket) => {
            if effective_overwrite {
                let mut ticket = existing_ticket.clone();
                let old_ticket_status = ticket.status.clone();
                ticket.customer_name = row.customer_name.clone();
                ticket.customer_contact = row.customer_contact.clone();
                ticket.service_type = row.service_type.clone();
                ticket.priority = row.priority.clone();
                ticket.description = row.description.clone();
                ticket.due_at = row.due_at.clone();
                if row.assigned_to.is_some() {
                    ticket.assigned_to = row.assigned_to.clone();
                }
                ticket.status = "registered".to_string();
                ticket.retry_count += 1;
                ticket.last_retry_at = Some(now_ts.clone());

                conn.execute(
                    "UPDATE service_tickets SET customer_name = ?1, customer_contact = ?2,
                     service_type = ?3, priority = ?4, description = ?5, due_at = ?6,
                     assigned_to = ?7, status = ?8, retry_count = ?9, last_retry_at = ?10 WHERE id = ?11",
                    rusqlite::params![
                        ticket.customer_name, ticket.customer_contact, ticket.service_type,
                        ticket.priority, ticket.description, ticket.due_at, ticket.assigned_to,
                        ticket.status, ticket.retry_count, ticket.last_retry_at, ticket.id
                    ],
                )?;

                let assignee_name = ticket.assigned_to.as_ref()
                    .and_then(|id| get_user_by_id(conn, id).ok().flatten())
                    .map(|u| u.display_name.clone())
                    .unwrap_or_else(|| "未指定".to_string());
                let remark = format!("重试批量导入覆盖工单（行号：{}），指派给{}", item.row_index, assignee_name);
                let audit = AuditTrail::new(
                    &ticket.id,
                    "retry",
                    Some(&old_ticket_status),
                    Some("registered"),
                    operator_id,
                    &operator_name,
                    Some(&remark),
                    None,
                );
                insert_audit(conn, &audit)?;

                let mut updated = item.clone();
                updated.action = "overwrite".to_string();
                updated.status = "retried".to_string();
                updated.ticket_id = Some(ticket.id.clone());
                updated.error_message = None;
                updated.retry_count += 1;
                updated.last_retry_at = Some(now_ts.clone());
                conn.execute(
                    "UPDATE batch_import_items SET action = ?1, status = ?2, ticket_id = ?3, error_message = ?4, retry_count = ?5, last_retry_at = ?6, raw_data = ?7 WHERE id = ?8",
                    rusqlite::params![
                        updated.action, updated.status, updated.ticket_id, updated.error_message,
                        updated.retry_count, updated.last_retry_at, new_raw, updated.id
                    ],
                )?;
                Ok(updated)
            } else {
                let old_status = existing_ticket.status.clone();
                let assignee_name = get_user_name_or_unknown(conn, row.assigned_to.as_deref());
                let remark = format!("重试批量导入冲突：工单号已存在（行号：{}），指派给{}，未指定覆盖", item.row_index, assignee_name);
                let audit = AuditTrail::new(
                    &existing_ticket.id,
                    "conflict",
                    Some(&old_status),
                    Some(&old_status),
                    operator_id,
                    &operator_name,
                    Some(&remark),
                    None,
                );
                insert_audit(conn, &audit)?;

                let mut updated = item.clone();
                updated.action = "conflict".to_string();
                updated.status = "failed".to_string();
                updated.error_message = Some("工单号已存在且未指定覆盖".to_string());
                updated.retry_count += 1;
                updated.last_retry_at = Some(now_ts.clone());
                conn.execute(
                    "UPDATE batch_import_items SET action = ?1, status = ?2, error_message = ?3, retry_count = ?4, last_retry_at = ?5, raw_data = ?6 WHERE id = ?7",
                    rusqlite::params![
                        updated.action, updated.status, updated.error_message,
                        updated.retry_count, updated.last_retry_at, new_raw, updated.id
                    ],
                )?;
                Ok(updated)
            }
        }
    }
}

fn update_batch_stats(conn: &rusqlite::Connection, batch_id: &str) -> rusqlite::Result<()> {
    let items = get_items_by_batch(conn, batch_id)?;
    let total = items.len() as i64;
    let new_count = items.iter().filter(|i| i.action == "new").count() as i64;
    let overwrite_count = items.iter().filter(|i| i.action == "overwrite").count() as i64;
    let conflict_count = items.iter().filter(|i| i.action == "conflict").count() as i64;
    let fail_count = items.iter().filter(|i| i.action == "fail").count() as i64;
    let success_count = new_count + overwrite_count;

    let failed_items = items
        .iter()
        .filter(|i| i.status == "failed" && (i.action == "conflict" || i.action == "fail"))
        .count() as i64;

    let batch_status = if failed_items == 0 {
        "completed"
    } else if success_count == 0 && total > 0 {
        "failed"
    } else {
        "partial"
    };

    conn.execute(
        "UPDATE batch_imports SET total_count = ?1, success_count = ?2, new_count = ?3,
         overwrite_count = ?4, conflict_count = ?5, fail_count = ?6, status = ?7 WHERE id = ?8",
        rusqlite::params![
            total, success_count, new_count, overwrite_count, conflict_count, fail_count,
            batch_status, batch_id
        ],
    )?;
    Ok(())
}

#[post("/api/batch-import/<batch_id>/retry/<item_id>", format = "json", data = "<req>")]
pub async fn retry_batch_item(
    db: &State<Db>,
    batch_id: String,
    item_id: String,
    req: Json<RetryRequest>,
) -> Result<Json<BatchImportDetail>, Status> {
    let data = req.into_inner();
    let overwrite_req = data.overwrite;
    let operator_id = data.operator_id.clone();
    let batch_id_clone = batch_id.clone();
    let item_id_clone = item_id.clone();

    let result: rusqlite::Result<Option<BatchImportDetail>> = execute(db, move |conn| {
        let _batch = match get_batch_import_by_id(conn, &batch_id_clone)? {
            Some(b) => b,
            None => return Ok(None),
        };

        let item = match get_batch_item_by_id(conn, &item_id_clone)? {
            Some(i) if i.batch_id == batch_id_clone => i,
            _ => return Ok(None),
        };

        let op_id = operator_id.as_deref();
        process_single_row(conn, &item, overwrite_req, op_id)?;

        update_batch_stats(conn, &batch_id_clone)?;

        let updated_batch = get_batch_import_by_id(conn, &batch_id_clone)?.unwrap();
        let items = get_items_by_batch(conn, &batch_id_clone)?;

        Ok(Some(BatchImportDetail {
            batch: updated_batch,
            items,
        }))
    })
    .await;

    match result {
        Ok(Some(detail)) => Ok(Json(detail)),
        Ok(None) => Err(Status::NotFound),
        Err(_) => Err(Status::InternalServerError),
    }
}

#[post("/api/batch-import/<batch_id>/retry-all", format = "json", data = "<req>")]
pub async fn retry_all_failed(
    db: &State<Db>,
    batch_id: String,
    req: Json<RetryRequest>,
) -> Result<Json<BatchImportDetail>, Status> {
    let data = req.into_inner();
    let overwrite_req = data.overwrite;
    let operator_id = data.operator_id.clone();
    let batch_id_clone = batch_id.clone();

    let result: rusqlite::Result<Option<BatchImportDetail>> = execute(db, move |conn| {
        let batch = match get_batch_import_by_id(conn, &batch_id_clone)? {
            Some(b) => b,
            None => return Ok(None),
        };
        let _ = batch;

        let items = get_items_by_batch(conn, &batch_id_clone)?;
        let op_id = operator_id.as_deref();

        for item in &items {
            if item.status == "failed" {
                process_single_row(conn, item, overwrite_req, op_id)?;
            }
        }

        update_batch_stats(conn, &batch_id_clone)?;

        let updated_batch = get_batch_import_by_id(conn, &batch_id_clone)?.unwrap();
        let updated_items = get_items_by_batch(conn, &batch_id_clone)?;

        Ok(Some(BatchImportDetail {
            batch: updated_batch,
            items: updated_items,
        }))
    })
    .await;

    match result {
        Ok(Some(detail)) => Ok(Json(detail)),
        Ok(None) => Err(Status::NotFound),
        Err(_) => Err(Status::InternalServerError),
    }
}

pub fn get_routes() -> Vec<rocket::Route> {
    rocket::routes![
        login,
        list_users,
        list_tickets,
        get_ticket,
        create_ticket,
        update_ticket,
        process_ticket,
        verify_ticket,
        return_ticket,
        correct_ticket,
        archive_ticket,
        get_ticket_audit,
        batch_import,
        list_batch_imports,
        get_batch_import_detail,
        retry_batch_item,
        retry_all_failed,
    ]
}
