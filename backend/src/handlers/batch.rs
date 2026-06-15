use actix_web::{web, HttpResponse};
use actix_multipart::Multipart;
use futures_util::StreamExt;
use sqlx::SqlitePool;
use uuid::Uuid;
use chrono::Utc;
use std::io::Write;

use crate::models::*;
use crate::middleware::auth::{get_user_id, get_user_role};
use crate::db;
use crate::services::ticket as ticket_service;

pub async fn batch_import(
    pool: web::Data<SqlitePool>,
    mut payload: Multipart,
    req: web::HttpRequest,
) -> HttpResponse {
    let user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };
    let user_role = get_user_role(&req).unwrap_or_default();

    if user_role != ROLE_REGISTRAR && user_role != ROLE_SUPERVISOR {
        return HttpResponse::Forbidden().json(ErrorResponse {
            error: "无权限批量导入，仅投诉登记员和审核主管可批量导入".to_string(),
            error_code: "permission_denied".to_string(),
            details: None,
        });
    }

    let upload_dir = std::path::Path::new("uploads");
    if let Err(e) = std::fs::create_dir_all(&upload_dir) {
        return internal_error(&format!("创建上传目录失败: {}", e));
    }

    let mut csv_content: Option<String> = None;
    let mut file_name = String::from("import.csv");

    while let Some(item) = payload.next().await {
        let mut field = match item {
            Ok(f) => f,
            Err(e) => {
                return HttpResponse::BadRequest().json(ErrorResponse {
                    error: format!("解析上传文件失败: {}", e),
                    error_code: "upload_error".to_string(),
                    details: None,
                });
            }
        };

        let field_name = field.name().unwrap_or("").to_string();

        if field_name != "file" {
            continue;
        }

        file_name = field
            .filename()
            .unwrap_or("import.csv")
            .to_string();

        let mut content = Vec::new();
        while let Some(chunk) = field.next().await {
            let data = match chunk {
                Ok(d) => d,
                Err(e) => {
                    return HttpResponse::BadRequest().json(ErrorResponse {
                        error: format!("读取文件数据失败: {}", e),
                        error_code: "upload_error".to_string(),
                        details: None,
                    });
                }
            };
            content.extend_from_slice(&data);
        }

        csv_content = Some(String::from_utf8_lossy(&content).to_string());
    }

    let csv_content = match csv_content {
        Some(c) => c,
        None => {
            return HttpResponse::BadRequest().json(ErrorResponse {
                error: "未找到上传的文件".to_string(),
                error_code: "no_file".to_string(),
                details: None,
            });
        }
    };

    let batch_id = Uuid::new_v4();
    let now = Utc::now();
    let batch_no = format!("BATCH{}{:04}", now.format("%Y%m%d"), now.timestamp_millis() % 10000);

    let operator = match db::get_user_by_id(&pool, &user_id).await {
        Ok(Some(u)) => u,
        _ => return internal_error("获取操作用户失败"),
    };

    let batch = ImportBatch {
        id: batch_id,
        batch_no: batch_no.clone(),
        file_name: file_name.clone(),
        total_count: 0,
        success_count: 0,
        fail_count: 0,
        status: "completed".to_string(),
        imported_by: user_id,
        imported_by_name: operator.name.clone(),
        imported_at: now,
    };

    if let Err(e) = db::create_import_batch(&pool, &batch).await {
        return internal_error(&format!("创建导入批次失败: {}", e));
    }

    let mut reader = csv::ReaderBuilder::new()
        .has_headers(true)
        .from_reader(csv_content.as_bytes());

    let mut results: Vec<BatchImportItemResult> = Vec::new();
    let mut success_count = 0;
    let mut fail_count = 0;
    let mut row_no = 0;

    for result in reader.records() {
        row_no += 1;

        let record = match result {
            Ok(r) => r,
            Err(e) => {
                fail_count += 1;
                results.push(BatchImportItemResult {
                    row_no,
                    success: false,
                    ticket_no: None,
                    ticket_id: None,
                    error_message: Some(format!("CSV解析错误: {}", e)),
                    error_type: Some("parse_error".to_string()),
                });
                continue;
            }
        };

        if record.len() < 5 {
            fail_count += 1;
            results.push(BatchImportItemResult {
                row_no,
                success: false,
                ticket_no: None,
                ticket_id: None,
                error_message: Some("列数不足，至少需要：工单号、标题、客户姓名、客户电话、服务类型".to_string()),
                error_type: Some("validation_error".to_string()),
            });
            continue;
        }

        let ticket_no = record.get(0).unwrap_or("").trim().to_string();
        let title = record.get(1).unwrap_or("").trim().to_string();
        let customer_name = record.get(2).unwrap_or("").trim().to_string();
        let customer_phone = record.get(3).unwrap_or("").trim().to_string();
        let service_type = record.get(4).unwrap_or("").trim().to_string();
        let content = record.get(5).unwrap_or("").trim().to_string();
        let priority = record.get(6).unwrap_or("medium").trim().to_string();
        let offline_ticket_no = record.get(7).map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
        let source = record.get(8).unwrap_or("batch_import").trim().to_string();

        if ticket_no.is_empty() || title.is_empty() || customer_name.is_empty() || customer_phone.is_empty() {
            fail_count += 1;
            let import_record = ImportRecord {
                id: Uuid::new_v4(),
                batch_id,
                row_no,
                ticket_no: Some(ticket_no.clone()),
                ticket_id: None,
                status: IMPORT_STATUS_FAILED.to_string(),
                error_message: Some("必填字段不能为空".to_string()),
                raw_data: Some(format!("{:?}", record.iter().collect::<Vec<_>>())),
                created_at: Utc::now(),
            };
            let _ = db::create_import_record(&pool, &import_record).await;

            results.push(BatchImportItemResult {
                row_no,
                success: false,
                ticket_no: Some(ticket_no),
                ticket_id: None,
                error_message: Some("必填字段不能为空：工单号、标题、客户姓名、客户电话".to_string()),
                error_type: Some("validation_error".to_string()),
            });
            continue;
        }

        let existing = db::get_ticket_by_no(&pool, &ticket_no).await.ok().flatten();
        if existing.is_some() {
            fail_count += 1;
            let import_record = ImportRecord {
                id: Uuid::new_v4(),
                batch_id,
                row_no,
                ticket_no: Some(ticket_no.clone()),
                ticket_id: None,
                status: IMPORT_STATUS_CONFLICT.to_string(),
                error_message: Some("工单号已存在，重复回填已拦截".to_string()),
                raw_data: Some(format!("{:?}", record.iter().collect::<Vec<_>>())),
                created_at: Utc::now(),
            };
            let _ = db::create_import_record(&pool, &import_record).await;

            results.push(BatchImportItemResult {
                row_no,
                success: false,
                ticket_no: Some(ticket_no.clone()),
                ticket_id: None,
                error_message: Some(format!("工单号「{}」已存在，重复回填已拦截", ticket_no)),
                error_type: Some("duplicate_ticket".to_string()),
            });
            continue;
        }

        if let Some(ref offline_no) = offline_ticket_no {
            let offline_exists = db::check_offline_ticket_exists(&pool, offline_no).await.unwrap_or(false);
            if offline_exists {
                fail_count += 1;
                let import_record = ImportRecord {
                    id: Uuid::new_v4(),
                    batch_id,
                    row_no,
                    ticket_no: Some(ticket_no.clone()),
                    ticket_id: None,
                    status: IMPORT_STATUS_CONFLICT.to_string(),
                    error_message: Some(format!("线下工单号「{}」已存在台账，线上线下冲突已拦截", offline_no)),
                    raw_data: Some(format!("{:?}", record.iter().collect::<Vec<_>>())),
                    created_at: Utc::now(),
                };
                let _ = db::create_import_record(&pool, &import_record).await;

                results.push(BatchImportItemResult {
                    row_no,
                    success: false,
                    ticket_no: Some(ticket_no),
                    ticket_id: None,
                    error_message: Some(format!("线下台账「{}」已存在，线上线下冲突，覆盖请求已拦截", offline_no)),
                    error_type: Some("online_offline_conflict".to_string()),
                });
                continue;
            }
        }

        let ticket_id = Uuid::new_v4();
        let now = Utc::now();

        let ticket = ComplaintTicket {
            id: ticket_id,
            ticket_no: ticket_no.clone(),
            title: title.clone(),
            content: if content.is_empty() { title.clone() } else { content },
            customer_name: customer_name.clone(),
            customer_phone: customer_phone.clone(),
            service_type: service_type.clone(),
            status: STATUS_PENDING_DISPATCH.to_string(),
            status_name: status_name(STATUS_PENDING_DISPATCH).to_string(),
            current_handler: None,
            current_handler_name: None,
            current_handler_role: None,
            priority: if priority.is_empty() { "medium".to_string() } else { priority },
            version: 1,
            deadline: None,
            is_overdue: false,
            source: if source.is_empty() { SOURCE_BATCH_IMPORT.to_string() } else { source.clone() },
            source_name: source_name(if source.is_empty() { SOURCE_BATCH_IMPORT } else { &source }).to_string(),
            batch_id: Some(batch_id),
            batch_no: Some(batch_no.clone()),
            offline_ticket_no: offline_ticket_no.clone(),
            has_offline_record: offline_ticket_no.is_some(),
            online_offline_conflict: false,
            conflict_details: None,
            processing_stage: Some(STAGE_REGISTRATION.to_string()),
            processing_stage_name: Some("登记阶段".to_string()),
            review_status: None,
            reviewed_by: None,
            reviewed_by_name: None,
            reviewed_at: None,
            created_by: user_id,
            created_by_name: operator.name.clone(),
            created_at: now,
            updated_at: now,
            closed_at: None,
        };

        match db::create_ticket(&pool, &ticket).await {
            Ok(_) => {
                success_count += 1;

                let seq_no = db::get_next_sequence(&pool, &ticket_id).await.unwrap_or(1);
                let record_item = ProcessingRecord {
                    id: Uuid::new_v4(),
                    ticket_id,
                    action: "batch_import".to_string(),
                    action_name: "批量导入".to_string(),
                    from_status: "".to_string(),
                    to_status: STATUS_PENDING_DISPATCH.to_string(),
                    operator: user_id,
                    operator_name: operator.name.clone(),
                    operator_role: operator.role.clone(),
                    operator_role_name: operator.role_name.clone(),
                    remark: Some(format!("批次号：{}，文件名：{}", batch_no, file_name)),
                    sequence: seq_no,
                    created_at: now,
                };
                let _ = db::create_processing_record(&pool, &record_item).await;

                let import_record = ImportRecord {
                    id: Uuid::new_v4(),
                    batch_id,
                    row_no,
                    ticket_no: Some(ticket_no.clone()),
                    ticket_id: Some(ticket_id),
                    status: IMPORT_STATUS_SUCCESS.to_string(),
                    error_message: None,
                    raw_data: Some(format!("{:?}", record.iter().collect::<Vec<_>>())),
                    created_at: Utc::now(),
                };
                let _ = db::create_import_record(&pool, &import_record).await;

                results.push(BatchImportItemResult {
                    row_no,
                    success: true,
                    ticket_no: Some(ticket_no),
                    ticket_id: Some(ticket_id),
                    error_message: None,
                    error_type: None,
                });
            }
            Err(e) => {
                fail_count += 1;

                let import_record = ImportRecord {
                    id: Uuid::new_v4(),
                    batch_id,
                    row_no,
                    ticket_no: Some(ticket_no.clone()),
                    ticket_id: None,
                    status: IMPORT_STATUS_FAILED.to_string(),
                    error_message: Some(format!("创建工单失败: {}", e)),
                    raw_data: Some(format!("{:?}", record.iter().collect::<Vec<_>>())),
                    created_at: Utc::now(),
                };
                let _ = db::create_import_record(&pool, &import_record).await;

                results.push(BatchImportItemResult {
                    row_no,
                    success: false,
                    ticket_no: Some(ticket_no),
                    ticket_id: None,
                    error_message: Some(format!("系统错误: {}", e)),
                    error_type: Some("db_error".to_string()),
                });
            }
        }
    }

    let total_count = success_count + fail_count;
    if let Err(e) = db::update_import_batch_counts(&pool, &batch_id, total_count, success_count, fail_count).await {
        eprintln!("更新批次统计失败: {}", e);
    }

    HttpResponse::Ok().json(BatchImportResult {
        batch_id,
        batch_no: batch_no.clone(),
        total: total_count,
        success: success_count,
        fail: fail_count,
        results,
    })
}

pub async fn batch_process(
    pool: web::Data<SqlitePool>,
    body: web::Json<BatchProcessRequest>,
    req: web::HttpRequest,
) -> HttpResponse {
    let user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };
    let user_role = get_user_role(&req).unwrap_or_default();

    let operator = match db::get_user_by_id(&pool, &user_id).await {
        Ok(Some(u)) => u,
        _ => return internal_error("获取操作用户失败"),
    };

    let action = body.action.clone();
    let remark = body.remark.clone();

    let mut results: Vec<BatchProcessItemResult> = Vec::new();
    let mut success_count = 0;
    let mut fail_count = 0;

    for ticket_id in &body.ticket_ids {
        let ticket = match db::get_ticket_by_id(&pool, ticket_id).await {
            Ok(Some(t)) => t,
            Ok(None) => {
                fail_count += 1;
                results.push(BatchProcessItemResult {
                    ticket_id: *ticket_id,
                    ticket_no: "未知".to_string(),
                    success: false,
                    error_message: Some("工单不存在".to_string()),
                    error_type: Some("not_found".to_string()),
                });
                continue;
            }
            Err(e) => {
                fail_count += 1;
                results.push(BatchProcessItemResult {
                    ticket_id: *ticket_id,
                    ticket_no: "未知".to_string(),
                    success: false,
                    error_message: Some(format!("查询失败: {}", e)),
                    error_type: Some("db_error".to_string()),
                });
                continue;
            }
        };

        let (success, error_msg, error_type) = match action.as_str() {
            "dispatch" => {
                if user_role != ROLE_DISPATCH && user_role != ROLE_SUPERVISOR {
                    (false, "无权限批量派单".to_string(), "permission_denied".to_string())
                } else if ticket.status != STATUS_PENDING_DISPATCH && ticket.status != STATUS_RETURNED {
                    (false, format!("状态「{}」不能派单", ticket.status_name), "invalid_status".to_string())
                } else {
                    match &body.handler_id {
                        Some(handler_id) => {
                            let handler = db::get_user_by_id(&pool, handler_id).await.ok().flatten();
                            if handler.is_none() {
                                (false, "处理人不存在".to_string(), "invalid_handler".to_string())
                            } else {
                                let handler = handler.unwrap();
                                let mut t = ticket.clone();
                                t.status = STATUS_PROCESSING.to_string();
                                t.status_name = status_name(STATUS_PROCESSING).to_string();
                                t.current_handler = Some(handler.id);
                                t.current_handler_name = Some(handler.name);
                                t.current_handler_role = Some(handler.role);
                                t.processing_stage = Some(STAGE_INSPECTION.to_string());
                                t.processing_stage_name = Some("督导核查".to_string());
                                t.version += 1;
                                t.updated_at = Utc::now();

                                match db::update_ticket(&pool, &t).await {
                                    Ok(_) => {
                                        let seq = db::get_next_sequence(&pool, ticket_id).await.unwrap_or(1);
                                        let rec = ProcessingRecord {
                                            id: Uuid::new_v4(),
                                            ticket_id: *ticket_id,
                                            action: "batch_dispatch".to_string(),
                                            action_name: "批量派单".to_string(),
                                            from_status: ticket.status.clone(),
                                            to_status: STATUS_PROCESSING.to_string(),
                                            operator: user_id,
                                            operator_name: operator.name.clone(),
                                            operator_role: operator.role.clone(),
                                            operator_role_name: operator.role_name.clone(),
                                            remark: remark.clone(),
                                            sequence: seq,
                                            created_at: Utc::now(),
                                        };
                                        let _ = db::create_processing_record(&pool, &rec).await;
                                        (true, "".to_string(), "".to_string())
                                    }
                                    Err(e) => (false, format!("更新失败: {}", e), "db_error".to_string()),
                                }
                            }
                        }
                        None => (false, "缺少处理人ID".to_string(), "missing_handler".to_string()),
                    }
                }
            }
            "close" => {
                if user_role != ROLE_CITY_MANAGER && user_role != ROLE_SUPERVISOR && user_role != ROLE_REVIEWER {
                    (false, "无权限批量关闭".to_string(), "permission_denied".to_string())
                } else if ticket.status == STATUS_CLOSED {
                    (false, "工单已关闭".to_string(), "already_closed".to_string())
                } else {
                    let mut t = ticket.clone();
                    t.status = STATUS_CLOSED.to_string();
                    t.status_name = status_name(STATUS_CLOSED).to_string();
                    t.processing_stage = Some(STAGE_ARCHIVED.to_string());
                    t.processing_stage_name = Some("已归档".to_string());
                    t.closed_at = Some(Utc::now());
                    t.current_handler = None;
                    t.current_handler_name = None;
                    t.current_handler_role = None;
                    t.version += 1;
                    t.updated_at = Utc::now();

                    match db::update_ticket(&pool, &t).await {
                        Ok(_) => {
                            let seq = db::get_next_sequence(&pool, ticket_id).await.unwrap_or(1);
                            let rec = ProcessingRecord {
                                id: Uuid::new_v4(),
                                ticket_id: *ticket_id,
                                action: "batch_close".to_string(),
                                action_name: "批量关闭".to_string(),
                                from_status: ticket.status.clone(),
                                to_status: STATUS_CLOSED.to_string(),
                                operator: user_id,
                                operator_name: operator.name.clone(),
                                operator_role: operator.role.clone(),
                                operator_role_name: operator.role_name.clone(),
                                remark: remark.clone(),
                                sequence: seq,
                                created_at: Utc::now(),
                            };
                            let _ = db::create_processing_record(&pool, &rec).await;
                            (true, "".to_string(), "".to_string())
                        }
                        Err(e) => (false, format!("更新失败: {}", e), "db_error".to_string()),
                    }
                }
            }
            "return" => {
                if user_role != ROLE_SUPERVISOR && user_role != ROLE_REVIEWER && user_role != ROLE_CITY_MANAGER {
                    (false, "无权限批量退回".to_string(), "permission_denied".to_string())
                } else if ticket.status != STATUS_PROCESSING && ticket.status != STATUS_REVIEW {
                    (false, format!("状态「{}」不能退回", ticket.status_name), "invalid_status".to_string())
                } else {
                    let mut t = ticket.clone();
                    t.status = STATUS_RETURNED.to_string();
                    t.status_name = status_name(STATUS_RETURNED).to_string();
                    t.version += 1;
                    t.updated_at = Utc::now();

                    match db::update_ticket(&pool, &t).await {
                        Ok(_) => {
                            let seq = db::get_next_sequence(&pool, ticket_id).await.unwrap_or(1);
                            let rec = ProcessingRecord {
                                id: Uuid::new_v4(),
                                ticket_id: *ticket_id,
                                action: "batch_return".to_string(),
                                action_name: "批量退回".to_string(),
                                from_status: ticket.status.clone(),
                                to_status: STATUS_RETURNED.to_string(),
                                operator: user_id,
                                operator_name: operator.name.clone(),
                                operator_role: operator.role.clone(),
                                operator_role_name: operator.role_name.clone(),
                                remark: remark.clone(),
                                sequence: seq,
                                created_at: Utc::now(),
                            };
                            let _ = db::create_processing_record(&pool, &rec).await;
                            (true, "".to_string(), "".to_string())
                        }
                        Err(e) => (false, format!("更新失败: {}", e), "db_error".to_string()),
                    }
                }
            }
            _ => (false, format!("不支持的批量操作: {}", action), "invalid_action".to_string()),
        };

        if success {
            success_count += 1;
            results.push(BatchProcessItemResult {
                ticket_id: *ticket_id,
                ticket_no: ticket.ticket_no.clone(),
                success: true,
                error_message: None,
                error_type: None,
            });
        } else {
            fail_count += 1;
            results.push(BatchProcessItemResult {
                ticket_id: *ticket_id,
                ticket_no: ticket.ticket_no.clone(),
                success: false,
                error_message: Some(error_msg),
                error_type: Some(error_type),
            });
        }
    }

    HttpResponse::Ok().json(BatchProcessResult {
        total: body.ticket_ids.len() as i32,
        success: success_count,
        fail: fail_count,
        results,
    })
}

pub async fn list_import_batches(
    pool: web::Data<SqlitePool>,
    query: web::Query<BatchListQuery>,
    req: web::HttpRequest,
) -> HttpResponse {
    let _user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };

    let page = query.page.unwrap_or(1);
    let page_size = query.page_size.unwrap_or(20);

    match db::list_import_batches_paginated(&pool, page, page_size).await {
        Ok((items, total)) => {
            HttpResponse::Ok().json(PaginatedResponse {
                items,
                total,
                page,
                page_size,
            })
        }
        Err(e) => HttpResponse::InternalServerError().json(ErrorResponse {
            error: format!("查询批次列表失败: {}", e),
            error_code: "db_error".to_string(),
            details: None,
        }),
    }
}

pub async fn get_import_batch_detail(
    pool: web::Data<SqlitePool>,
    path: web::Path<Uuid>,
    req: web::HttpRequest,
) -> HttpResponse {
    let _user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };
    let batch_id = path.into_inner();

    let batch = match db::get_import_batch_by_id(&pool, &batch_id).await {
        Ok(Some(b)) => b,
        Ok(None) => return HttpResponse::NotFound().json(ErrorResponse {
            error: "批次不存在".to_string(),
            error_code: "not_found".to_string(),
            details: None,
        }),
        Err(e) => return internal_error(&format!("查询批次失败: {}", e)),
    };

    let records = match db::list_import_records(&pool, &batch_id).await {
        Ok(r) => r,
        Err(e) => return internal_error(&format!("查询导入明细失败: {}", e)),
    };

    HttpResponse::Ok().json(serde_json::json!({
        "batch": batch,
        "records": records
    }))
}

#[derive(Debug, Deserialize)]
pub struct BatchListQuery {
    pub page: Option<i32>,
    pub page_size: Option<i32>,
}

fn unauthorized_response() -> HttpResponse {
    HttpResponse::Unauthorized().json(ErrorResponse {
        error: "未登录或登录已过期".to_string(),
        error_code: "unauthorized".to_string(),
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
