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
                error: "没有上传任何文件".to_string(),
                error_code: "no_file_uploaded".to_string(),
                details: None,
            });
        }
    };

    let batch_id = Uuid::new_v4();
    let now = Utc::now();
    let batch_no = format!("IMP{}{:04}", now.format("%Y%m%d"), Utc::now().timestamp() % 10000);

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

    let lines: Vec<&str> = csv_content.lines().collect();
    if lines.len() < 2 {
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: "CSV文件内容为空或格式错误".to_string(),
            error_code: "invalid_csv".to_string(),
            details: None,
        });
    }

    let headers: Vec<&str> = lines[0].split(',').map(|s| s.trim()).collect();

    let mut results: Vec<BatchImportItemResult> = Vec::new();
    let mut success_count = 0;
    let mut fail_count = 0;
    let total_count = (lines.len() - 1) as i32;

    for (row_idx, line) in lines.iter().skip(1).enumerate() {
        let row_no = (row_idx + 1) as i32;
        let fields: Vec<&str> = line.split(',').map(|s| s.trim()).collect();

        let mut title = String::new();
        let mut content = String::new();
        let mut customer_name = String::new();
        let mut customer_phone = String::new();
        let mut service_type = String::from("其他");
        let mut priority = String::from("medium");
        let mut source_ticket_no: Option<String> = None;
        let mut source_str = String::from(SOURCE_BATCH_IMPORT);

        for (i, header) in headers.iter().enumerate() {
            if i >= fields.len() {
                break;
            }
            let value = fields[i];
            match header.to_lowercase().as_str() {
                "标题" | "title" => title = value.to_string(),
                "内容" | "content" | "投诉内容" => content = value.to_string(),
                "客户姓名" | "客户名" | "customer_name" => customer_name = value.to_string(),
                "客户电话" | "联系电话" | "customer_phone" => customer_phone = value.to_string(),
                "服务类型" | "service_type" => service_type = value.to_string(),
                "优先级" | "priority" => priority = value.to_string(),
                "工单号" | "ticket_no" | "原工单号" => source_ticket_no = Some(value.to_string()),
                "来源" | "source" => source_str = value.to_string(),
                _ => {}
            }
        }

        let mut error_msg: Option<String> = None;
        let mut error_type: Option<String> = None;

        if title.trim().is_empty() {
            error_msg = Some("标题不能为空".to_string());
            error_type = Some("validation_error".to_string());
        }
        if customer_name.trim().is_empty() {
            error_msg = Some("客户姓名不能为空".to_string());
            error_type = Some("validation_error".to_string());
        }
        if customer_phone.trim().is_empty() {
            error_msg = Some("客户电话不能为空".to_string());
            error_type = Some("validation_error".to_string());
        }

        if let Some(tno) = &source_ticket_no {
            if !tno.trim().is_empty() {
                match db::get_ticket_by_no(&pool, tno).await {
                    Ok(Some(_)) => {
                        error_msg = Some(format!("工单号 {} 已存在，请勿重复导入", tno));
                        error_type = Some("duplicate_ticket".to_string());
                    }
                    Ok(None) => {}
                    Err(e) => {
                        error_msg = Some(format!("数据库查询错误: {}", e));
                        error_type = Some("db_error".to_string());
                    }
                }
            }
        }

        let ticket_id = Uuid::new_v4();
        let seq = total_count - row_no + 1;
        let ticket_no = if let Some(tno) = &source_ticket_no {
            if !tno.trim().is_empty() {
                tno.clone()
            } else {
                format!("TS{}{:04}", now.format("%Y%m"), seq)
            }
        } else {
            format!("TS{}{:04}", now.format("%Y%m"), seq)
        };

        let ticket = ComplaintTicket {
            id: ticket_id,
            ticket_no: ticket_no.clone(),
            title: title.clone(),
            content: content.clone(),
            customer_name: customer_name.clone(),
            customer_phone: customer_phone.clone(),
            service_type: service_type.clone(),
            status: STATUS_PENDING_DISPATCH.to_string(),
            status_name: status_name(STATUS_PENDING_DISPATCH).to_string(),
            current_handler: None,
            current_handler_name: None,
            current_handler_role: None,
            priority: priority.clone(),
            version: 1,
            deadline: None,
            is_overdue: false,
            source: source_str.clone(),
            source_name: source_name(&source_str).to_string(),
            batch_id: Some(batch_id),
            created_by: user_id,
            created_by_name: operator.name.clone(),
            created_at: now,
            updated_at: now,
            closed_at: None,
        };

        let success = error_msg.is_none();
        if success {
            match db::create_ticket(&pool, &ticket).await {
                Ok(_) => {
                    success_count += 1;
                    let seq_no = match db::get_next_sequence(&pool, &ticket_id).await {
                        Ok(s) => s,
                        Err(_) => 1,
                    };

                    let record = ProcessingRecord {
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
                        remark: Some(format!("批量导入，批次号：{}", batch_no)),
                        sequence: seq_no,
                        created_at: now,
                    };
                    let _ = db::create_processing_record(&pool, &record).await;
                }
                Err(e) => {
                    fail_count += 1;
                    error_msg = Some(format!("创建工单失败: {}", e));
                    error_type = Some("db_error".to_string());
                }
            }
        } else {
            fail_count += 1;
        }

        let import_record = ImportRecord {
            id: Uuid::new_v4(),
            batch_id,
            row_no,
            ticket_no: if success { Some(ticket_no.clone()) } else { None },
            ticket_id: if success { Some(ticket_id) } else { None },
            status: if success { "success".to_string() } else { "failed".to_string() },
            error_message: error_msg.clone(),
            raw_data: Some(line.to_string()),
            created_at: now,
        };

        let _ = db::create_import_record(&pool, &import_record).await;

        results.push(BatchImportItemResult {
            row_no,
            success,
            ticket_no: if success { Some(ticket_no) } else { None },
            ticket_id: if success { Some(ticket_id) } else { None },
            error_message: error_msg,
            error_type,
        });
    }

    let mut batch = batch;
    batch.total_count = total_count;
    batch.success_count = success_count;
    batch.fail_count = fail_count;
    let _ = db::update_import_batch(&pool, &batch).await;

    HttpResponse::Ok().json(BatchImportResult {
        batch_id,
        batch_no,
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

    let action = body.action.clone();
    let remark = body.remark.clone();
    let handler_id = body.handler_id;

    if body.ticket_ids.is_empty() {
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: "没有选择任何工单".to_string(),
            error_code: "empty_selection".to_string(),
            details: None,
        });
    }

    let mut results: Vec<BatchProcessItemResult> = Vec::new();
    let mut success_count = 0;
    let mut fail_count = 0;

    let operator = match db::get_user_by_id(&pool, &user_id).await {
        Ok(Some(u)) => u,
        _ => return internal_error("获取操作用户失败"),
    };

    for ticket_id in &body.ticket_ids {
        let ticket = match db::get_ticket_by_id(&pool, ticket_id).await {
            Ok(Some(t)) => t,
            Ok(None) => {
                fail_count += 1;
                results.push(BatchProcessItemResult {
                    ticket_id: *ticket_id,
                    ticket_no: String::new(),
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
                    ticket_no: String::new(),
                    success: false,
                    error_message: Some(format!("数据库错误: {}", e)),
                    error_type: Some("db_error".to_string()),
                });
                continue;
            }
        };

        let (success, error_msg, error_type) = process_batch_action(
            &pool,
            ticket.clone(),
            &action,
            &user_id,
            &user_role,
            handler_id,
            &remark,
            &operator,
        ).await;

        if success {
            success_count += 1;
        } else {
            fail_count += 1;
        }

        results.push(BatchProcessItemResult {
            ticket_id: *ticket_id,
            ticket_no: ticket.ticket_no.clone(),
            success,
            error_message: error_msg,
            error_type,
        });
    }

    HttpResponse::Ok().json(BatchProcessResult {
        total: body.ticket_ids.len() as i32,
        success: success_count as i32,
        fail: fail_count as i32,
        results,
    })
}

async fn process_batch_action(
    pool: &SqlitePool,
    mut ticket: ComplaintTicket,
    action: &str,
    user_id: &Uuid,
    user_role: &str,
    handler_id: Option<Uuid>,
    remark: &Option<String>,
    operator: &crate::models::User,
) -> (bool, Option<String>, Option<String>) {
    match action {
        "assign" => {
            if user_role != ROLE_DISPATCH && user_role != ROLE_SUPERVISOR && user_role != ROLE_REGISTRAR {
                return (false, Some("无权限派单".to_string()), Some("permission_denied".to_string()));
            }
            if ticket.status != STATUS_PENDING_DISPATCH && ticket.status != STATUS_RETURNED {
                return (false, Some(format!("状态「{}」不能派单", ticket.status_name)), Some("invalid_status".to_string()));
            }
            let handler = match handler_id {
                Some(hid) => match db::get_user_by_id(pool, &hid).await {
                    Ok(Some(u)) => u,
                    Ok(None) => return (false, Some("处理人不存在".to_string()), Some("not_found".to_string())),
                    Err(e) => return (false, Some(format!("查询处理人失败: {}", e)), Some("db_error".to_string())),
                },
                None => return (false, Some("缺少处理人".to_string()), Some("validation_error".to_string())),
            };

            let from_status = ticket.status.clone();
            ticket.status = STATUS_PROCESSING.to_string();
            ticket.status_name = status_name(STATUS_PROCESSING).to_string();
            ticket.current_handler = Some(handler.id);
            ticket.current_handler_name = Some(handler.name.clone());
            ticket.current_handler_role = Some(handler.role.clone());
            ticket.version += 1;
            ticket.updated_at = Utc::now();

            if let Err(e) = db::update_ticket(pool, &ticket).await {
                return (false, Some(format!("更新工单失败: {}", e)), Some("db_error".to_string()));
            }

            let seq_no = match db::get_next_sequence(pool, &ticket.id).await {
                Ok(s) => s,
                Err(_) => 1,
            };

            let record = ProcessingRecord {
                id: Uuid::new_v4(),
                ticket_id: ticket.id,
                action: "assign".to_string(),
                action_name: "派单".to_string(),
                from_status,
                to_status: STATUS_PROCESSING.to_string(),
                operator: *user_id,
                operator_name: operator.name.clone(),
                operator_role: operator.role.clone(),
                operator_role_name: operator.role_name.clone(),
                remark: remark.clone(),
                sequence: seq_no,
                created_at: Utc::now(),
            };
            let _ = db::create_processing_record(pool, &record).await;

            (true, None, None)
        }
        "close" => {
            if user_role != ROLE_CITY_MANAGER && user_role != ROLE_REVIEWER && user_role != ROLE_SUPERVISOR {
                return (false, Some("无权限关闭工单".to_string()), Some("permission_denied".to_string()));
            }
            if ticket.status == STATUS_CLOSED {
                return (false, Some("工单已关闭".to_string()), Some("already_closed".to_string()));
            }
            if ticket.status != STATUS_PROCESSING && ticket.status != STATUS_INSPECTION {
                return (false, Some(format!("状态「{}」不能关闭", ticket.status_name)), Some("invalid_status".to_string()));
            }

            let from_status = ticket.status.clone();
            ticket.status = STATUS_CLOSED.to_string();
            ticket.status_name = status_name(STATUS_CLOSED).to_string();
            ticket.closed_at = Some(Utc::now());
            ticket.version += 1;
            ticket.updated_at = Utc::now();

            if let Err(e) = db::update_ticket(pool, &ticket).await {
                return (false, Some(format!("关闭工单失败: {}", e)), Some("db_error".to_string()));
            }

            let seq_no = match db::get_next_sequence(pool, &ticket.id).await {
                Ok(s) => s,
                Err(_) => 1,
            };

            let record = ProcessingRecord {
                id: Uuid::new_v4(),
                ticket_id: ticket.id,
                action: "close".to_string(),
                action_name: "关闭工单".to_string(),
                from_status,
                to_status: STATUS_CLOSED.to_string(),
                operator: *user_id,
                operator_name: operator.name.clone(),
                operator_role: operator.role.clone(),
                operator_role_name: operator.role_name.clone(),
                remark: remark.clone(),
                sequence: seq_no,
                created_at: Utc::now(),
            };
            let _ = db::create_processing_record(pool, &record).await;

            (true, None, None)
        }
        "return" => {
            if user_role != ROLE_INSPECTOR && user_role != ROLE_SUPERVISOR && user_role != ROLE_REVIEWER && user_role != ROLE_CITY_MANAGER {
                return (false, Some("无权限退回工单".to_string()), Some("permission_denied".to_string()));
            }
            if ticket.status != STATUS_PROCESSING && ticket.status != STATUS_INSPECTION {
                return (false, Some(format!("状态「{}」不能退回", ticket.status_name)), Some("invalid_status".to_string()));
            }

            let from_status = ticket.status.clone();
            ticket.status = STATUS_RETURNED.to_string();
            ticket.status_name = status_name(STATUS_RETURNED).to_string();
            ticket.current_handler = None;
            ticket.current_handler_name = None;
            ticket.current_handler_role = None;
            ticket.version += 1;
            ticket.updated_at = Utc::now();

            if let Err(e) = db::update_ticket(pool, &ticket).await {
                return (false, Some(format!("退回工单失败: {}", e)), Some("db_error".to_string()));
            }

            let seq_no = match db::get_next_sequence(pool, &ticket.id).await {
                Ok(s) => s,
                Err(_) => 1,
            };

            let record = ProcessingRecord {
                id: Uuid::new_v4(),
                ticket_id: ticket.id,
                action: "return".to_string(),
                action_name: "退回补正".to_string(),
                from_status,
                to_status: STATUS_RETURNED.to_string(),
                operator: *user_id,
                operator_name: operator.name.clone(),
                operator_role: operator.role.clone(),
                operator_role_name: operator.role_name.clone(),
                remark: remark.clone(),
                sequence: seq_no,
                created_at: Utc::now(),
            };
            let _ = db::create_processing_record(pool, &record).await;

            (true, None, None)
        }
        _ => {
            (false, Some(format!("不支持的批量操作: {}", action)), Some("invalid_action".to_string()))
        }
    }
}

pub async fn list_batches(
    pool: web::Data<SqlitePool>,
    req: web::HttpRequest,
) -> HttpResponse {
    let _user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };

    match db::list_import_batches(&pool).await {
        Ok(batches) => HttpResponse::Ok().json(batches),
        Err(e) => HttpResponse::InternalServerError().json(ErrorResponse {
            error: format!("查询批次列表失败: {}", e),
            error_code: "db_error".to_string(),
            details: None,
        }),
    }
}

pub async fn get_batch(
    pool: web::Data<SqlitePool>,
    path: web::Path<Uuid>,
    req: web::HttpRequest,
) -> HttpResponse {
    let batch_id = path.into_inner();
    let _user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };

    let batch = match db::get_import_batch(&pool, &batch_id).await {
        Ok(Some(b)) => b,
        Ok(None) => return not_found_response("批次不存在"),
        Err(e) => return internal_error(&format!("查询批次失败: {}", e)),
    };

    let records = match db::list_import_records(&pool, &batch_id).await {
        Ok(r) => r,
        Err(e) => return internal_error(&format!("查询导入记录失败: {}", e)),
    };

    HttpResponse::Ok().json(serde_json::json!({
        "batch": batch,
        "records": records
    }))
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
