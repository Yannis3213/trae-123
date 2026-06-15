use actix_web::{web, HttpResponse};
use sqlx::SqlitePool;
use uuid::Uuid;
use chrono::Utc;

use crate::models::*;
use crate::middleware::auth::{get_user_id, get_user_role};
use crate::db;
use crate::services::ticket as ticket_service;

pub async fn list_tickets(
    pool: web::Data<SqlitePool>,
    query: web::Query<TicketListQuery>,
    req: web::HttpRequest,
) -> HttpResponse {
    let user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };
    let user_role = get_user_role(&req).unwrap_or_default();

    match db::list_tickets(&pool, &query.into_inner(), &user_id, &user_role).await {
        Ok((items, total)) => {
            let page = query.page.unwrap_or(1);
            let page_size = query.page_size.unwrap_or(20);
            HttpResponse::Ok().json(PaginatedResponse {
                items,
                total,
                page,
                page_size,
            })
        }
        Err(e) => HttpResponse::InternalServerError().json(ErrorResponse {
            error: format!("查询工单列表失败: {}", e),
            error_code: "db_error".to_string(),
            details: None,
        }),
    }
}

pub async fn get_ticket(
    pool: web::Data<SqlitePool>,
    path: web::Path<Uuid>,
    req: web::HttpRequest,
) -> HttpResponse {
    let ticket_id = path.into_inner();
    let _user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };

    match db::get_ticket_by_id(&pool, &ticket_id).await {
        Ok(Some(ticket)) => HttpResponse::Ok().json(ticket),
        Ok(None) => HttpResponse::NotFound().json(ErrorResponse {
            error: "工单不存在".to_string(),
            error_code: "ticket_not_found".to_string(),
            details: None,
        }),
        Err(e) => HttpResponse::InternalServerError().json(ErrorResponse {
            error: format!("查询工单失败: {}", e),
            error_code: "db_error".to_string(),
            details: None,
        }),
    }
}

pub async fn create_ticket(
    pool: web::Data<SqlitePool>,
    body: web::Json<CreateTicketRequest>,
    req: web::HttpRequest,
) -> HttpResponse {
    let user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };
    let user_role = get_user_role(&req).unwrap_or_default();

    let allowed_roles = [ROLE_REGISTRAR, ROLE_SUPERVISOR, ROLE_REVIEWER];
    if !allowed_roles.contains(&user_role.as_str()) && user_role.as_str() != ROLE_DISPATCH {
        return HttpResponse::Forbidden().json(ErrorResponse {
            error: "无权限创建工单，仅投诉登记员、审核主管、复核负责人和派单客服可创建".to_string(),
            error_code: "permission_denied".to_string(),
            details: Some(serde_json::json!({"required_role": "投诉登记员"})),
        });
    }

    let now = Utc::now();
    let ticket_id = Uuid::new_v4();
    let ticket_no = format!("TS{}{:04}", now.format("%Y%m"), 0);

    let count_row = sqlx::query("SELECT COUNT(*) as cnt FROM complaint_tickets WHERE strftime('%Y%m', created_at) = ?")
        .bind(now.format("%Y%m").to_string())
        .fetch_one(pool.get_ref())
        .await;

    let seq = match count_row {
        Ok(row) => row.get::<i64, _>("cnt") as i32 + 1,
        Err(_) => 1,
    };

    let ticket_no = format!("TS{}{:04}", now.format("%Y%m"), seq);

    let priority = body.priority.clone().unwrap_or_else(|| "medium".to_string());
    let source = body.source.clone().unwrap_or_else(|| SOURCE_ONLINE.to_string());

    let user = match db::get_user_by_id(&pool, &user_id).await {
        Ok(Some(u)) => u,
        _ => return internal_error("获取用户信息失败"),
    };

    let ticket = ComplaintTicket {
        id: ticket_id,
        ticket_no: ticket_no.clone(),
        title: body.title.clone(),
        content: body.content.clone(),
        customer_name: body.customer_name.clone(),
        customer_phone: body.customer_phone.clone(),
        service_type: body.service_type.clone(),
        status: STATUS_PENDING_DISPATCH.to_string(),
        status_name: status_name(STATUS_PENDING_DISPATCH).to_string(),
        current_handler: None,
        current_handler_name: None,
        current_handler_role: None,
        priority: priority.clone(),
        version: 1,
        deadline: body.deadline,
        is_overdue: false,
        source: source.clone(),
        source_name: source_name(&source).to_string(),
        batch_id: None,
        created_by: user_id,
        created_by_name: user.name.clone(),
        created_at: now,
        updated_at: now,
        closed_at: None,
    };

    if let Err(e) = db::create_ticket(&pool, &ticket).await {
        return HttpResponse::InternalServerError().json(ErrorResponse {
            error: format!("创建工单失败: {}", e),
            error_code: "db_error".to_string(),
            details: None,
        });
    }

    let seq_no = match db::get_next_sequence(&pool, &ticket_id).await {
        Ok(s) => s,
        Err(_) => 1,
    };

    let record = ProcessingRecord {
        id: Uuid::new_v4(),
        ticket_id,
        action: "create".to_string(),
        action_name: "创建工单".to_string(),
        from_status: "".to_string(),
        to_status: STATUS_PENDING_DISPATCH.to_string(),
        operator: user_id,
        operator_name: user.name.clone(),
        operator_role: user.role.clone(),
        operator_role_name: user.role_name.clone(),
        remark: Some("创建投诉工单".to_string()),
        sequence: seq_no,
        created_at: now,
    };

    let _ = db::create_processing_record(&pool, &record).await;

    HttpResponse::Created().json(ticket)
}

pub async fn update_ticket(
    pool: web::Data<SqlitePool>,
    path: web::Path<Uuid>,
    body: web::Json<UpdateTicketRequest>,
    req: web::HttpRequest,
) -> HttpResponse {
    let ticket_id = path.into_inner();
    let user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };
    let user_role = get_user_role(&req).unwrap_or_default();

    let mut ticket = match db::get_ticket_by_id(&pool, &ticket_id).await {
        Ok(Some(t)) => t,
        Ok(None) => return not_found_response("工单不存在"),
        Err(e) => return internal_error(&format!("查询工单失败: {}", e)),
    };

    if ticket.version != body.version {
        return HttpResponse::Conflict().json(ErrorResponse {
            error: "版本冲突，工单已被其他人修改，请刷新后重试".to_string(),
            error_code: "version_conflict".to_string(),
            details: Some(serde_json::json!({
                "current_version": ticket.version,
                "provided_version": body.version
            })),
        });
    }

    let can_edit = user_role == ROLE_REGISTRAR
        || user_role == ROLE_SUPERVISOR
        || user_role == ROLE_REVIEWER
        || ticket.current_handler == Some(user_id);

    if !can_edit {
        return HttpResponse::Forbidden().json(ErrorResponse {
            error: "无权限修改此工单".to_string(),
            error_code: "permission_denied".to_string(),
            details: None,
        });
    }

    if ticket.status == STATUS_CLOSED {
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: "已关闭的工单不能修改，请先重新打开".to_string(),
            error_code: "ticket_closed".to_string(),
            details: None,
        });
    }

    if let Some(title) = &body.title {
        ticket.title = title.clone();
    }
    if let Some(content) = &body.content {
        ticket.content = content.clone();
    }
    if let Some(customer_name) = &body.customer_name {
        ticket.customer_name = customer_name.clone();
    }
    if let Some(customer_phone) = &body.customer_phone {
        ticket.customer_phone = customer_phone.clone();
    }
    if let Some(service_type) = &body.service_type {
        ticket.service_type = service_type.clone();
    }
    if let Some(priority) = &body.priority {
        ticket.priority = priority.clone();
    }
    if body.deadline.is_some() {
        ticket.deadline = body.deadline;
    }

    ticket.version += 1;
    ticket.updated_at = Utc::now();

    if let Err(e) = db::update_ticket(&pool, &ticket).await {
        return internal_error(&format!("更新工单失败: {}", e));
    }

    let seq_no = match db::get_next_sequence(&pool, &ticket_id).await {
        Ok(s) => s,
        Err(_) => 1,
    };

    let user = match db::get_user_by_id(&pool, &user_id).await {
        Ok(Some(u)) => u,
        _ => return internal_error("获取用户信息失败"),
    };

    let record = ProcessingRecord {
        id: Uuid::new_v4(),
        ticket_id,
        action: "update".to_string(),
        action_name: "更新信息".to_string(),
        from_status: ticket.status.clone(),
        to_status: ticket.status.clone(),
        operator: user_id,
        operator_name: user.name,
        operator_role: user.role,
        operator_role_name: user.role_name,
        remark: Some("更新工单基本信息".to_string()),
        sequence: seq_no,
        created_at: Utc::now(),
    };

    let _ = db::create_processing_record(&pool, &record).await;

    HttpResponse::Ok().json(ticket)
}

pub async fn assign_ticket(
    pool: web::Data<SqlitePool>,
    path: web::Path<Uuid>,
    body: web::Json<AssignTicketRequest>,
    req: web::HttpRequest,
) -> HttpResponse {
    let ticket_id = path.into_inner();
    let user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };
    let user_role = get_user_role(&req).unwrap_or_default();

    let mut ticket = match db::get_ticket_by_id(&pool, &ticket_id).await {
        Ok(Some(t)) => t,
        Ok(None) => return not_found_response("工单不存在"),
        Err(e) => return internal_error(&format!("查询工单失败: {}", e)),
    };

    if ticket.version != body.version {
        return version_conflict_response(ticket.version, body.version);
    }

    if user_role != ROLE_DISPATCH && user_role != ROLE_SUPERVISOR && user_role != ROLE_REGISTRAR {
        return HttpResponse::Forbidden().json(ErrorResponse {
            error: "无权限派单，仅派单客服、审核主管和投诉登记员可派单".to_string(),
            error_code: "permission_denied".to_string(),
            details: None,
        });
    }

    if ticket.status != STATUS_PENDING_DISPATCH && ticket.status != STATUS_RETURNED {
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: format!("当前状态为「{}」，不能派单。仅待派发和退回补正状态可派单", ticket.status_name),
            error_code: "invalid_status".to_string(),
            details: Some(serde_json::json!({
                "current_status": ticket.status,
                "allowed_statuses": [STATUS_PENDING_DISPATCH, STATUS_RETURNED]
            })),
        });
    }

    let handler = match db::get_user_by_id(&pool, &body.handler_id).await {
        Ok(Some(u)) => u,
        Ok(None) => return not_found_response("处理人不存在"),
        Err(e) => return internal_error(&format!("查询处理人失败: {}", e)),
    };

    let from_status = ticket.status.clone();
    ticket.status = STATUS_PROCESSING.to_string();
    ticket.status_name = status_name(STATUS_PROCESSING).to_string();
    ticket.current_handler = Some(handler.id);
    ticket.current_handler_name = Some(handler.name.clone());
    ticket.current_handler_role = Some(handler.role.clone());
    ticket.version += 1;
    ticket.updated_at = Utc::now();

    if let Err(e) = db::update_ticket(&pool, &ticket).await {
        return internal_error(&format!("派单失败: {}", e));
    }

    let seq_no = match db::get_next_sequence(&pool, &ticket_id).await {
        Ok(s) => s,
        Err(_) => 1,
    };

    let operator = match db::get_user_by_id(&pool, &user_id).await {
        Ok(Some(u)) => u,
        _ => return internal_error("获取操作用户失败"),
    };

    let record = ProcessingRecord {
        id: Uuid::new_v4(),
        ticket_id,
        action: "assign".to_string(),
        action_name: "派单".to_string(),
        from_status,
        to_status: STATUS_PROCESSING.to_string(),
        operator: user_id,
        operator_name: operator.name,
        operator_role: operator.role,
        operator_role_name: operator.role_name,
        remark: body.remark.clone(),
        sequence: seq_no,
        created_at: Utc::now(),
    };

    let _ = db::create_processing_record(&pool, &record).await;

    HttpResponse::Ok().json(ticket)
}

pub async fn process_ticket(
    pool: web::Data<SqlitePool>,
    path: web::Path<Uuid>,
    body: web::Json<ProcessTicketRequest>,
    req: web::HttpRequest,
) -> HttpResponse {
    let ticket_id = path.into_inner();
    let user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };
    let user_role = get_user_role(&req).unwrap_or_default();

    let mut ticket = match db::get_ticket_by_id(&pool, &ticket_id).await {
        Ok(Some(t)) => t,
        Ok(None) => return not_found_response("工单不存在"),
        Err(e) => return internal_error(&format!("查询工单失败: {}", e)),
    };

    if ticket.version != body.version {
        return version_conflict_response(ticket.version, body.version);
    }

    if ticket.current_handler != Some(user_id) && user_role != ROLE_SUPERVISOR && user_role != ROLE_REVIEWER {
        return HttpResponse::Forbidden().json(ErrorResponse {
            error: "无权限处理此工单，仅当前处理人、审核主管和复核负责人可处理".to_string(),
            error_code: "permission_denied".to_string(),
            details: None,
        });
    }

    if ticket.status != STATUS_PROCESSING {
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: format!("当前状态为「{}」，不能处理。仅处理中状态可更新处理进度", ticket.status_name),
            error_code: "invalid_status".to_string(),
            details: None,
        });
    }

    let operator = match db::get_user_by_id(&pool, &user_id).await {
        Ok(Some(u)) => u,
        _ => return internal_error("获取操作用户失败"),
    };

    let action = body.action.clone();
    let action_display = action.clone();

    match action.as_str() {
        "accept" => {
            if ticket.current_handler != Some(user_id) {
                return HttpResponse::Forbidden().json(ErrorResponse {
                    error: "仅当前处理人可接单".to_string(),
                    error_code: "permission_denied".to_string(),
                    details: None,
                });
            }
        }
        "inspect" => {
            let has_complaint_evidence = db::has_evidence_type(&pool, &ticket_id, EVIDENCE_TYPE_COMPLAINT).await
                .unwrap_or(false);
            if !has_complaint_evidence && user_role == ROLE_INSPECTOR {
                return HttpResponse::BadRequest().json(ErrorResponse {
                    error: "缺少投诉材料证据，请先上传投诉材料后再进行核查".to_string(),
                    error_code: "missing_evidence".to_string(),
                    details: Some(serde_json::json!({
                        "required_evidence": [EVIDENCE_TYPE_COMPLAINT],
                        "missing_evidence": [EVIDENCE_TYPE_COMPLAINT]
                    })),
                });
            }
        }
        "forward_to_city_manager" => {
            if user_role != ROLE_INSPECTOR && user_role != ROLE_SUPERVISOR {
                return HttpResponse::Forbidden().json(ErrorResponse {
                    error: "仅服务督导和审核主管可将工单转交城市经理确认".to_string(),
                    error_code: "permission_denied".to_string(),
                    details: None,
                });
            }
        }
        _ => {}
    }

    ticket.version += 1;
    ticket.updated_at = Utc::now();

    if let Err(e) = db::update_ticket(&pool, &ticket).await {
        return internal_error(&format!("更新工单失败: {}", e));
    }

    let seq_no = match db::get_next_sequence(&pool, &ticket_id).await {
        Ok(s) => s,
        Err(_) => 1,
    };

    let record = ProcessingRecord {
        id: Uuid::new_v4(),
        ticket_id,
        action: action.clone(),
        action_name: action_name(&action_display).to_string(),
        from_status: ticket.status.clone(),
        to_status: ticket.status.clone(),
        operator: user_id,
        operator_name: operator.name,
        operator_role: operator.role,
        operator_role_name: operator.role_name,
        remark: body.remark.clone(),
        sequence: seq_no,
        created_at: Utc::now(),
    };

    let _ = db::create_processing_record(&pool, &record).await;

    HttpResponse::Ok().json(ticket)
}

pub async fn close_ticket(
    pool: web::Data<SqlitePool>,
    path: web::Path<Uuid>,
    body: web::Json<CloseTicketRequest>,
    req: web::HttpRequest,
) -> HttpResponse {
    let ticket_id = path.into_inner();
    let user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };
    let user_role = get_user_role(&req).unwrap_or_default();

    let mut ticket = match db::get_ticket_by_id(&pool, &ticket_id).await {
        Ok(Some(t)) => t,
        Ok(None) => return not_found_response("工单不存在"),
        Err(e) => return internal_error(&format!("查询工单失败: {}", e)),
    };

    if ticket.version != body.version {
        return version_conflict_response(ticket.version, body.version);
    }

    if user_role != ROLE_CITY_MANAGER && user_role != ROLE_REVIEWER && user_role != ROLE_SUPERVISOR {
        return HttpResponse::Forbidden().json(ErrorResponse {
            error: "无权限关闭工单，仅城市经理、复核负责人和审核主管可关闭".to_string(),
            error_code: "permission_denied".to_string(),
            details: None,
        });
    }

    if ticket.status == STATUS_CLOSED {
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: "工单已关闭，不能重复关闭".to_string(),
            error_code: "already_closed".to_string(),
            details: None,
        });
    }

    if ticket.status != STATUS_PROCESSING && ticket.status != STATUS_INSPECTION {
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: format!("当前状态为「{}」，不能关闭。仅处理中和核查中状态可关闭", ticket.status_name),
            error_code: "invalid_status".to_string(),
            details: None,
        });
    }

    let has_resolution = db::has_evidence_type(&pool, &ticket_id, EVIDENCE_TYPE_RESOLUTION).await
        .unwrap_or(false);
    if !has_resolution && user_role == ROLE_CITY_MANAGER {
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: "缺少办结证明，请先上传办结证明后再关闭工单".to_string(),
            error_code: "missing_evidence".to_string(),
            details: Some(serde_json::json!({
                "required_evidence": [EVIDENCE_TYPE_RESOLUTION],
                "missing_evidence": [EVIDENCE_TYPE_RESOLUTION]
            })),
        });
    }

    let from_status = ticket.status.clone();
    ticket.status = STATUS_CLOSED.to_string();
    ticket.status_name = status_name(STATUS_CLOSED).to_string();
    ticket.closed_at = Some(Utc::now());
    ticket.version += 1;
    ticket.updated_at = Utc::now();

    if let Err(e) = db::update_ticket(&pool, &ticket).await {
        return internal_error(&format!("关闭工单失败: {}", e));
    }

    let seq_no = match db::get_next_sequence(&pool, &ticket_id).await {
        Ok(s) => s,
        Err(_) => 1,
    };

    let operator = match db::get_user_by_id(&pool, &user_id).await {
        Ok(Some(u)) => u,
        _ => return internal_error("获取操作用户失败"),
    };

    let record = ProcessingRecord {
        id: Uuid::new_v4(),
        ticket_id,
        action: "close".to_string(),
        action_name: "关闭工单".to_string(),
        from_status,
        to_status: STATUS_CLOSED.to_string(),
        operator: user_id,
        operator_name: operator.name,
        operator_role: operator.role,
        operator_role_name: operator.role_name,
        remark: Some(body.resolution.clone()),
        sequence: seq_no,
        created_at: Utc::now(),
    };

    let _ = db::create_processing_record(&pool, &record).await;

    HttpResponse::Ok().json(ticket)
}

pub async fn return_ticket(
    pool: web::Data<SqlitePool>,
    path: web::Path<Uuid>,
    body: web::Json<ReturnTicketRequest>,
    req: web::HttpRequest,
) -> HttpResponse {
    let ticket_id = path.into_inner();
    let user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };
    let user_role = get_user_role(&req).unwrap_or_default();

    let mut ticket = match db::get_ticket_by_id(&pool, &ticket_id).await {
        Ok(Some(t)) => t,
        Ok(None) => return not_found_response("工单不存在"),
        Err(e) => return internal_error(&format!("查询工单失败: {}", e)),
    };

    if ticket.version != body.version {
        return version_conflict_response(ticket.version, body.version);
    }

    if user_role != ROLE_INSPECTOR && user_role != ROLE_SUPERVISOR && user_role != ROLE_REVIEWER && user_role != ROLE_CITY_MANAGER {
        return HttpResponse::Forbidden().json(ErrorResponse {
            error: "无权限退回工单，仅服务督导、审核主管、城市经理和复核负责人可退回".to_string(),
            error_code: "permission_denied".to_string(),
            details: None,
        });
    }

    if ticket.status != STATUS_PROCESSING && ticket.status != STATUS_INSPECTION {
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: format!("当前状态为「{}」，不能退回。仅处理中和核查中状态可退回补正", ticket.status_name),
            error_code: "invalid_status".to_string(),
            details: None,
        });
    }

    let from_status = ticket.status.clone();
    ticket.status = STATUS_RETURNED.to_string();
    ticket.status_name = status_name(STATUS_RETURNED).to_string();
    ticket.current_handler = None;
    ticket.current_handler_name = None;
    ticket.current_handler_role = None;
    ticket.version += 1;
    ticket.updated_at = Utc::now();

    if let Err(e) = db::update_ticket(&pool, &ticket).await {
        return internal_error(&format!("退回工单失败: {}", e));
    }

    let seq_no = match db::get_next_sequence(&pool, &ticket_id).await {
        Ok(s) => s,
        Err(_) => 1,
    };

    let operator = match db::get_user_by_id(&pool, &user_id).await {
        Ok(Some(u)) => u,
        _ => return internal_error("获取操作用户失败"),
    };

    let mut remark = body.reason.clone();
    if let Some(req_evidence) = &body.required_evidence {
        let evidence_names: Vec<String> = req_evidence.iter()
            .map(|e| evidence_type_name(e).to_string())
            .collect();
        remark = format!("{}\n需补正材料：{}", remark, evidence_names.join("、"));
    }

    let record = ProcessingRecord {
        id: Uuid::new_v4(),
        ticket_id,
        action: "return".to_string(),
        action_name: "退回补正".to_string(),
        from_status,
        to_status: STATUS_RETURNED.to_string(),
        operator: user_id,
        operator_name: operator.name,
        operator_role: operator.role,
        operator_role_name: operator.role_name,
        remark: Some(remark),
        sequence: seq_no,
        created_at: Utc::now(),
    };

    let _ = db::create_processing_record(&pool, &record).await;

    HttpResponse::Ok().json(ticket)
}

pub async fn reopen_ticket(
    pool: web::Data<SqlitePool>,
    path: web::Path<Uuid>,
    body: web::Json<ReopenTicketRequest>,
    req: web::HttpRequest,
) -> HttpResponse {
    let ticket_id = path.into_inner();
    let user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };
    let user_role = get_user_role(&req).unwrap_or_default();

    let mut ticket = match db::get_ticket_by_id(&pool, &ticket_id).await {
        Ok(Some(t)) => t,
        Ok(None) => return not_found_response("工单不存在"),
        Err(e) => return internal_error(&format!("查询工单失败: {}", e)),
    };

    if ticket.version != body.version {
        return version_conflict_response(ticket.version, body.version);
    }

    if user_role != ROLE_REVIEWER && user_role != ROLE_SUPERVISOR && user_role != ROLE_CITY_MANAGER {
        return HttpResponse::Forbidden().json(ErrorResponse {
            error: "无权限重开工单，仅审核主管、城市经理和复核负责人可重开".to_string(),
            error_code: "permission_denied".to_string(),
            details: None,
        });
    }

    if ticket.status != STATUS_CLOSED {
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: format!("当前状态为「{}」，不能重开。仅已关闭状态可重新打开", ticket.status_name),
            error_code: "invalid_status".to_string(),
            details: None,
        });
    }

    let from_status = ticket.status.clone();
    ticket.status = STATUS_PROCESSING.to_string();
    ticket.status_name = status_name(STATUS_PROCESSING).to_string();
    ticket.closed_at = None;
    ticket.version += 1;
    ticket.updated_at = Utc::now();

    if let Err(e) = db::update_ticket(&pool, &ticket).await {
        return internal_error(&format!("重开工单失败: {}", e));
    }

    let seq_no = match db::get_next_sequence(&pool, &ticket_id).await {
        Ok(s) => s,
        Err(_) => 1,
    };

    let operator = match db::get_user_by_id(&pool, &user_id).await {
        Ok(Some(u)) => u,
        _ => return internal_error("获取操作用户失败"),
    };

    let record = ProcessingRecord {
        id: Uuid::new_v4(),
        ticket_id,
        action: "reopen".to_string(),
        action_name: "重新打开".to_string(),
        from_status,
        to_status: STATUS_PROCESSING.to_string(),
        operator: user_id,
        operator_name: operator.name,
        operator_role: operator.role,
        operator_role_name: operator.role_name,
        remark: Some(body.reason.clone()),
        sequence: seq_no,
        created_at: Utc::now(),
    };

    let _ = db::create_processing_record(&pool, &record).await;

    HttpResponse::Ok().json(ticket)
}

pub async fn get_stats(
    pool: web::Data<SqlitePool>,
    req: web::HttpRequest,
) -> HttpResponse {
    let user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };

    match db::get_ticket_stats(&pool, &user_id).await {
        Ok(stats) => HttpResponse::Ok().json(stats),
        Err(e) => HttpResponse::InternalServerError().json(ErrorResponse {
            error: format!("获取统计数据失败: {}", e),
            error_code: "db_error".to_string(),
            details: None,
        }),
    }
}

pub async fn get_audit_log(
    pool: web::Data<SqlitePool>,
    path: web::Path<Uuid>,
    req: web::HttpRequest,
) -> HttpResponse {
    let ticket_id = path.into_inner();
    let _user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };

    match db::list_processing_records(&pool, &ticket_id).await {
        Ok(records) => HttpResponse::Ok().json(records),
        Err(e) => HttpResponse::InternalServerError().json(ErrorResponse {
            error: format!("获取处理记录失败: {}", e),
            error_code: "db_error".to_string(),
            details: None,
        }),
    }
}

pub async fn get_notes(
    pool: web::Data<SqlitePool>,
    path: web::Path<Uuid>,
    req: web::HttpRequest,
) -> HttpResponse {
    let ticket_id = path.into_inner();
    let _user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };

    match db::list_audit_notes(&pool, &ticket_id).await {
        Ok(notes) => HttpResponse::Ok().json(notes),
        Err(e) => HttpResponse::InternalServerError().json(ErrorResponse {
            error: format!("获取备注失败: {}", e),
            error_code: "db_error".to_string(),
            details: None,
        }),
    }
}

pub async fn add_note(
    pool: web::Data<SqlitePool>,
    path: web::Path<Uuid>,
    body: web::Json<AddNoteRequest>,
    req: web::HttpRequest,
) -> HttpResponse {
    let ticket_id = path.into_inner();
    let user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };
    let user_role = get_user_role(&req).unwrap_or_default();

    let ticket_exists = match db::get_ticket_by_id(&pool, &ticket_id).await {
        Ok(Some(_)) => true,
        Ok(None) => false,
        Err(e) => return internal_error(&format!("查询工单失败: {}", e)),
    };

    if !ticket_exists {
        return not_found_response("工单不存在");
    }

    if body.content.trim().is_empty() {
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: "备注内容不能为空".to_string(),
            error_code: "empty_content".to_string(),
            details: None,
        });
    }

    let operator = match db::get_user_by_id(&pool, &user_id).await {
        Ok(Some(u)) => u,
        _ => return internal_error("获取操作用户失败"),
    };

    let note = AuditNote {
        id: Uuid::new_v4(),
        ticket_id,
        content: body.content.clone(),
        author: user_id,
        author_name: operator.name,
        author_role: user_role,
        created_at: Utc::now(),
    };

    if let Err(e) = db::create_audit_note(&pool, &note).await {
        return internal_error(&format!("添加备注失败: {}", e));
    }

    HttpResponse::Created().json(note)
}

fn unauthorized_response() -> HttpResponse {
    HttpResponse::Unauthorized().json(ErrorResponse {
        error: "未授权，请先登录".to_string(),
        error_code: "unauthorized".to_string(),
        details: None,
    })
}

fn not_found_response(msg: &str) -> HttpResponse {
    HttpResponse::NotFound().json(ErrorResponse {
        error: msg.to_string(),
        error_code: "not_found".to_string(),
        details: None,
    })
}

fn internal_error(msg: &str) -> HttpResponse {
    HttpResponse::InternalServerError().json(ErrorResponse {
        error: msg.to_string(),
        error_code: "internal_error".to_string(),
        details: None,
    })
}

fn version_conflict_response(current: i32, provided: i32) -> HttpResponse {
    HttpResponse::Conflict().json(ErrorResponse {
        error: "版本冲突，工单已被其他人修改，请刷新后重试".to_string(),
        error_code: "version_conflict".to_string(),
        details: Some(serde_json::json!({
            "current_version": current,
            "provided_version": provided
        })),
    })
}
