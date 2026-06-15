use actix_web::{web, HttpResponse};
use sqlx::SqlitePool;
use uuid::Uuid;
use chrono::Utc;
use serde::Deserialize;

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

    let allowed_roles = [ROLE_REGISTRAR, ROLE_SUPERVISOR];
    if !allowed_roles.contains(&user_role.as_str()) {
        return HttpResponse::Forbidden().json(ErrorResponse {
            error: "无权限创建工单，仅投诉登记员和审核主管可创建".to_string(),
            error_code: "permission_denied".to_string(),
            details: Some(serde_json::json!({"required_role": "投诉登记员"})),
        });
    }

    let now = Utc::now();
    let ticket_id = Uuid::new_v4();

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
        batch_no: None,
        offline_ticket_no: None,
        has_offline_record: false,
        online_offline_conflict: false,
        conflict_details: None,
        processing_stage: Some(STAGE_REGISTRATION.to_string()),
        processing_stage_name: Some("登记阶段".to_string()),
        review_status: None,
        reviewed_by: None,
        reviewed_by_name: None,
        reviewed_at: None,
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
        return version_conflict_response(ticket.version, body.version);
    }

    let can_edit = user_role == ROLE_REGISTRAR
        || user_role == ROLE_SUPERVISOR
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

    if let Err(e) = ticket_service::validate_dispatch(
        &pool, &ticket_id, &body.handler_id, &user_id, &user_role, body.version
    ).await {
        if e.contains("版本冲突") {
            let ticket = db::get_ticket_by_id(&pool, &ticket_id).await
                .ok().flatten();
            let current_v = ticket.as_ref().map(|t| t.version).unwrap_or(0);
            return version_conflict_response(current_v, body.version);
        }
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: e,
            error_code: "invalid_operation".to_string(),
            details: None,
        });
    }

    let mut ticket = match db::get_ticket_by_id(&pool, &ticket_id).await {
        Ok(Some(t)) => t,
        _ => return internal_error("获取工单失败"),
    };

    let handler = match db::get_user_by_id(&pool, &body.handler_id).await {
        Ok(Some(u)) => u,
        _ => return internal_error("获取处理人失败"),
    };

    let operator = match db::get_user_by_id(&pool, &user_id).await {
        Ok(Some(u)) => u,
        _ => return internal_error("获取操作用户失败"),
    };

    let from_status = ticket.status.clone();
    ticket.status = STATUS_PROCESSING.to_string();
    ticket.status_name = status_name(STATUS_PROCESSING).to_string();
    ticket.current_handler = Some(handler.id);
    ticket.current_handler_name = Some(handler.name.clone());
    ticket.current_handler_role = Some(handler.role.clone());
    ticket.processing_stage = Some(STAGE_INSPECTION.to_string());
    ticket.processing_stage_name = Some("督导核查".to_string());
    ticket.version += 1;
    ticket.updated_at = Utc::now();

    if let Err(e) = db::update_ticket(&pool, &ticket).await {
        return internal_error(&format!("派单失败: {}", e));
    }

    let seq_no = match db::get_next_sequence(&pool, &ticket_id).await {
        Ok(s) => s,
        Err(_) => 1,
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

    let operator = match db::get_user_by_id(&pool, &user_id).await {
        Ok(Some(u)) => u,
        _ => return internal_error("获取操作用户失败"),
    };

    let action = body.action.clone();
    let from_status = ticket.status.clone();
    let mut to_status = ticket.status.clone();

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
            if user_role != ROLE_INSPECTOR || ticket.current_handler != Some(user_id) {
                return HttpResponse::Forbidden().json(ErrorResponse {
                    error: "仅当前服务督导可执行核查".to_string(),
                    error_code: "permission_denied".to_string(),
                    details: None,
                });
            }
            let missing = ticket_service::check_required_evidence(&pool, &ticket_id, "inspect").await
                .unwrap_or_default();
            if !missing.is_empty() {
                let missing_names: Vec<String> = missing.iter().map(|m| evidence_type_name(m).to_string()).collect();
                return HttpResponse::BadRequest().json(ErrorResponse {
                    error: format!("缺少必要证据：{}", missing_names.join("、")),
                    error_code: "missing_evidence".to_string(),
                    details: Some(serde_json::json!({
                        "missing_evidence": missing,
                        "missing_evidence_names": missing_names,
                        "required_by": "服务督导核查"
                    })),
                });
            }
        }
        "submit_to_city_manager" => {
            if user_role != ROLE_INSPECTOR && user_role != ROLE_SUPERVISOR {
                return HttpResponse::Forbidden().json(ErrorResponse {
                    error: "仅服务督导或审核主管可提交城市经理确认".to_string(),
                    error_code: "permission_denied".to_string(),
                    details: None,
                });
            }
            if user_role == ROLE_INSPECTOR && ticket.current_handler != Some(user_id) {
                return HttpResponse::Forbidden().json(ErrorResponse {
                    error: "您不是当前处理人，无权提交".to_string(),
                    error_code: "permission_denied".to_string(),
                    details: None,
                });
            }
            let missing = ticket_service::check_required_evidence(&pool, &ticket_id, "submit_to_city_manager").await
                .unwrap_or_default();
            if !missing.is_empty() {
                let missing_names: Vec<String> = missing.iter().map(|m| evidence_type_name(m).to_string()).collect();
                return HttpResponse::BadRequest().json(ErrorResponse {
                    error: format!("缺少必要证据：{}，无法提交城市经理确认", missing_names.join("、")),
                    error_code: "missing_evidence".to_string(),
                    details: Some(serde_json::json!({
                        "missing_evidence": missing,
                        "missing_evidence_names": missing_names,
                        "required_by": "城市经理确认前置"
                    })),
                });
            }

            let city_managers = match db::list_users(&pool, Some(ROLE_CITY_MANAGER)).await {
                Ok(list) => list,
                Err(_) => vec![],
            };
            if let Some(cm) = city_managers.first() {
                ticket.current_handler = Some(cm.id);
                ticket.current_handler_name = Some(cm.name.clone());
                ticket.current_handler_role = Some(cm.role.clone());
            }
            ticket.processing_stage = Some(STAGE_CITY_MANAGER_CONFIRM.to_string());
            ticket.processing_stage_name = Some("城市经理确认".to_string());
        }
        "city_manager_confirm" => {
            if user_role != ROLE_CITY_MANAGER {
                return HttpResponse::Forbidden().json(ErrorResponse {
                    error: "仅城市经理可确认关闭".to_string(),
                    error_code: "permission_denied".to_string(),
                    details: None,
                });
            }
            let missing = ticket_service::check_required_evidence(&pool, &ticket_id, "city_manager_confirm").await
                .unwrap_or_default();
            if !missing.is_empty() {
                let missing_names: Vec<String> = missing.iter().map(|m| evidence_type_name(m).to_string()).collect();
                return HttpResponse::BadRequest().json(ErrorResponse {
                    error: format!("缺少必要证据：{}，无法确认关闭", missing_names.join("、")),
                    error_code: "missing_evidence".to_string(),
                    details: Some(serde_json::json!({
                        "missing_evidence": missing,
                        "missing_evidence_names": missing_names,
                        "required_by": "城市经理确认"
                    })),
                });
            }

            ticket.status = STATUS_REVIEW.to_string();
            ticket.status_name = status_name(STATUS_REVIEW).to_string();
            ticket.processing_stage = Some(STAGE_REVIEW.to_string());
            ticket.processing_stage_name = Some("复核归档".to_string());
            ticket.review_status = Some(REVIEW_STATUS_PENDING.to_string());

            let reviewers = match db::list_users(&pool, Some(ROLE_REVIEWER)).await {
                Ok(list) => list,
                Err(_) => vec![],
            };
            if let Some(r) = reviewers.first() {
                ticket.current_handler = Some(r.id);
                ticket.current_handler_name = Some(r.name.clone());
                ticket.current_handler_role = Some(r.role.clone());
            }
            to_status = STATUS_REVIEW.to_string();
        }
        "review_archive" => {
            if user_role != ROLE_REVIEWER {
                return HttpResponse::Forbidden().json(ErrorResponse {
                    error: "仅平台复核负责人可复核归档".to_string(),
                    error_code: "permission_denied".to_string(),
                    details: None,
                });
            }
            let missing = ticket_service::check_required_evidence(&pool, &ticket_id, "review_archive").await
                .unwrap_or_default();
            if !missing.is_empty() {
                let missing_names: Vec<String> = missing.iter().map(|m| evidence_type_name(m).to_string()).collect();
                return HttpResponse::BadRequest().json(ErrorResponse {
                    error: format!("证据不完整，无法归档。缺少：{}", missing_names.join("、")),
                    error_code: "missing_evidence".to_string(),
                    details: Some(serde_json::json!({
                        "missing_evidence": missing,
                        "missing_evidence_names": missing_names,
                        "required_by": "复核归档"
                    })),
                });
            }

            ticket.status = STATUS_CLOSED.to_string();
            ticket.status_name = status_name(STATUS_CLOSED).to_string();
            ticket.processing_stage = Some(STAGE_ARCHIVED.to_string());
            ticket.processing_stage_name = Some("已归档".to_string());
            ticket.review_status = Some(REVIEW_STATUS_PASSED.to_string());
            ticket.reviewed_by = Some(user_id);
            ticket.reviewed_by_name = Some(operator.name.clone());
            ticket.reviewed_at = Some(Utc::now());
            ticket.closed_at = Some(Utc::now());
            ticket.current_handler = None;
            ticket.current_handler_name = None;
            ticket.current_handler_role = None;
            to_status = STATUS_CLOSED.to_string();
        }
        "review_reject" => {
            if user_role != ROLE_REVIEWER {
                return HttpResponse::Forbidden().json(ErrorResponse {
                    error: "仅平台复核负责人可驳回".to_string(),
                    error_code: "permission_denied".to_string(),
                    details: None,
                });
            }
            ticket.review_status = Some(REVIEW_STATUS_REJECTED.to_string());
            ticket.reviewed_by = Some(user_id);
            ticket.reviewed_by_name = Some(operator.name.clone());
            ticket.reviewed_at = Some(Utc::now());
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
        action_name: action_name(&action).to_string(),
        from_status,
        to_status,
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

    let (return_to_role, return_to_role_name) = match ticket_service::validate_return(
        &pool, &ticket_id, &user_id, &user_role, body.version
    ).await {
        Ok(r) => r,
        Err(e) => {
            if e.contains("版本冲突") {
                if let Ok(Some(t)) = db::get_ticket_by_id(&pool, &ticket_id).await {
                    return version_conflict_response(t.version, body.version);
                }
            }
            return HttpResponse::BadRequest().json(ErrorResponse {
                error: e,
                error_code: "invalid_operation".to_string(),
                details: None,
            });
        }
    };

    let mut ticket = match db::get_ticket_by_id(&pool, &ticket_id).await {
        Ok(Some(t)) => t,
        _ => return internal_error("获取工单失败"),
    };

    let operator = match db::get_user_by_id(&pool, &user_id).await {
        Ok(Some(u)) => u,
        _ => return internal_error("获取操作用户失败"),
    };

    let target_users = match db::list_users(&pool, Some(&return_to_role)).await {
        Ok(list) => list,
        Err(_) => vec![],
    };

    let from_status = ticket.status.clone();
    ticket.status = STATUS_RETURNED.to_string();
    ticket.status_name = status_name(STATUS_RETURNED).to_string();

    if let Some(u) = target_users.first() {
        ticket.current_handler = Some(u.id);
        ticket.current_handler_name = Some(u.name.clone());
        ticket.current_handler_role = Some(u.role.clone());
    }

    let required_str = body.required_evidence.as_ref()
        .map(|v| v.iter().map(|e| evidence_type_name(e).to_string()).collect::<Vec<_>>().join("、"))
        .unwrap_or_default();

    let remark_text = if required_str.is_empty() {
        format!("退回补正，需{}补正材料。原因：{}", return_to_role_name, body.reason)
    } else {
        format!("退回补正，需{}补正以下证据：{}。原因：{}", return_to_role_name, required_str, body.reason)
    };

    ticket.version += 1;
    ticket.updated_at = Utc::now();

    if let Err(e) = db::update_ticket(&pool, &ticket).await {
        return internal_error(&format!("退回工单失败: {}", e));
    }

    let seq_no = match db::get_next_sequence(&pool, &ticket_id).await {
        Ok(s) => s,
        Err(_) => 1,
    };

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
        remark: Some(remark_text),
        sequence: seq_no,
        created_at: Utc::now(),
    };

    let _ = db::create_processing_record(&pool, &record).await;

    HttpResponse::Ok().json(ErrorResponse {
        error: format!("工单已退回，需{}补正", return_to_role_name),
        error_code: "returned".to_string(),
        details: Some(serde_json::json!({
            "return_to_role": return_to_role,
            "return_to_role_name": return_to_role_name,
            "reason": body.reason,
            "required_evidence": body.required_evidence.clone().unwrap_or_default(),
            "ticket": ticket
        })),
    })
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

    if ticket.status != STATUS_PROCESSING && ticket.status != STATUS_RETURNED {
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: format!("当前状态为「{}」，不能直接关闭，请按流程提交城市经理确认和复核", ticket.status_name),
            error_code: "invalid_status".to_string(),
            details: None,
        });
    }

    if user_role != ROLE_CITY_MANAGER && user_role != ROLE_SUPERVISOR && user_role != ROLE_REVIEWER {
        return HttpResponse::Forbidden().json(ErrorResponse {
            error: "无权限关闭工单，仅城市经理、审核主管和复核负责人可关闭".to_string(),
            error_code: "permission_denied".to_string(),
            details: None,
        });
    }

    let operator = match db::get_user_by_id(&pool, &user_id).await {
        Ok(Some(u)) => u,
        _ => return internal_error("获取操作用户失败"),
    };

    let from_status = ticket.status.clone();
    ticket.status = STATUS_CLOSED.to_string();
    ticket.status_name = status_name(STATUS_CLOSED).to_string();
    ticket.processing_stage = Some(STAGE_ARCHIVED.to_string());
    ticket.processing_stage_name = Some("已归档".to_string());
    ticket.current_handler = None;
    ticket.current_handler_name = None;
    ticket.current_handler_role = None;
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

    if ticket.status != STATUS_CLOSED && ticket.status != STATUS_RETURNED {
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: format!("当前状态为「{}」，不能重新打开", ticket.status_name),
            error_code: "invalid_status".to_string(),
            details: None,
        });
    }

    if user_role != ROLE_REVIEWER && user_role != ROLE_SUPERVISOR {
        return HttpResponse::Forbidden().json(ErrorResponse {
            error: "无权限重开工单，仅审核主管和复核负责人可重开".to_string(),
            error_code: "permission_denied".to_string(),
            details: None,
        });
    }

    let operator = match db::get_user_by_id(&pool, &user_id).await {
        Ok(Some(u)) => u,
        _ => return internal_error("获取操作用户失败"),
    };

    let from_status = ticket.status.clone();
    ticket.status = STATUS_PROCESSING.to_string();
    ticket.status_name = status_name(STATUS_PROCESSING).to_string();
    ticket.processing_stage = Some(STAGE_INSPECTION.to_string());
    ticket.processing_stage_name = Some("督导核查".to_string());
    ticket.closed_at = None;
    ticket.review_status = None;
    ticket.reviewed_by = None;
    ticket.reviewed_by_name = None;
    ticket.reviewed_at = None;
    ticket.version += 1;
    ticket.updated_at = Utc::now();

    if let Err(e) = db::update_ticket(&pool, &ticket).await {
        return internal_error(&format!("重开工单失败: {}", e));
    }

    let seq_no = match db::get_next_sequence(&pool, &ticket_id).await {
        Ok(s) => s,
        Err(_) => 1,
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
        remark: body.remark.clone(),
        sequence: seq_no,
        created_at: Utc::now(),
    };

    let _ = db::create_processing_record(&pool, &record).await;

    HttpResponse::Ok().json(ticket)
}

fn unauthorized_response() -> HttpResponse {
    HttpResponse::Unauthorized().json(ErrorResponse {
        error: "未登录或登录已过期".to_string(),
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
        error: format!("版本冲突：当前版本 v{}，您提交的是 v{}，工单状态保留原值，请刷新后重试", current, provided),
        error_code: "version_conflict".to_string(),
        details: Some(serde_json::json!({
            "current_version": current,
            "provided_version": provided,
            "status_preserved": true
        })),
    })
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
        Err(e) => internal_error(&format!("获取统计失败: {}", e)),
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
        Err(e) => internal_error(&format!("获取处理记录失败: {}", e)),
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
        Err(e) => internal_error(&format!("获取审计备注失败: {}", e)),
    }
}

#[derive(Debug, Deserialize)]
pub struct AddNoteRequest {
    pub content: String,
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

    let user = match db::get_user_by_id(&pool, &user_id).await {
        Ok(Some(u)) => u,
        _ => return internal_error("获取用户信息失败"),
    };

    let note = AuditNote {
        id: Uuid::new_v4(),
        ticket_id,
        content: body.content.clone(),
        created_by: user_id,
        created_by_name: user.name,
        created_by_role: user.role,
        created_by_role_name: user.role_name,
        created_at: Utc::now(),
    };

    match db::create_audit_note(&pool, &note).await {
        Ok(_) => HttpResponse::Created().json(note),
        Err(e) => internal_error(&format!("添加备注失败: {}", e)),
    }
}
