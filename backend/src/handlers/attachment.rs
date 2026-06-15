use actix_web::{web, HttpResponse, http::header};
use actix_multipart::Multipart;
use futures_util::StreamExt;
use sqlx::SqlitePool;
use uuid::Uuid;
use chrono::Utc;
use std::io::Write;

use crate::models::*;
use crate::middleware::auth::{get_user_id, get_user_role};
use crate::db;

pub async fn list_attachments(
    pool: web::Data<SqlitePool>,
    path: web::Path<Uuid>,
    req: web::HttpRequest,
) -> HttpResponse {
    let ticket_id = path.into_inner();
    let _user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };

    match db::list_attachments(&pool, &ticket_id).await {
        Ok(attachments) => HttpResponse::Ok().json(attachments),
        Err(e) => HttpResponse::InternalServerError().json(ErrorResponse {
            error: format!("获取附件列表失败: {}", e),
            error_code: "db_error".to_string(),
            details: None,
        }),
    }
}

pub async fn upload_attachment(
    pool: web::Data<SqlitePool>,
    path: web::Path<Uuid>,
    mut payload: Multipart,
    req: web::HttpRequest,
) -> HttpResponse {
    let ticket_id = path.into_inner();
    let user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };
    let user_role = get_user_role(&req).unwrap_or_default();

    let ticket = match db::get_ticket_by_id(&pool, &ticket_id).await {
        Ok(Some(t)) => t,
        Ok(None) => return not_found_response("工单不存在"),
        Err(e) => return internal_error(&format!("查询工单失败: {}", e)),
    };

    if ticket.status == STATUS_CLOSED {
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: "工单已关闭，不能上传附件".to_string(),
            error_code: "ticket_closed".to_string(),
            details: None,
        });
    }

    let can_upload = user_role == ROLE_REGISTRAR
        || user_role == ROLE_SUPERVISOR
        || user_role == ROLE_REVIEWER
        || user_role == ROLE_INSPECTOR
        || user_role == ROLE_CITY_MANAGER
        || ticket.current_handler == Some(user_id);

    if !can_upload {
        return HttpResponse::Forbidden().json(ErrorResponse {
            error: "无权限上传附件".to_string(),
            error_code: "permission_denied".to_string(),
            details: None,
        });
    }

    let upload_dir = std::path::Path::new("uploads");
    if let Err(e) = std::fs::create_dir_all(&upload_dir) {
        return internal_error(&format!("创建上传目录失败: {}", e));
    }

    let mut attachments: Vec<Attachment> = Vec::new();
    let mut evidence_type = String::from(EVIDENCE_TYPE_COMPLAINT);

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

        if field_name == "evidence_type" {
            let mut value_bytes = Vec::new();
            while let Some(chunk) = field.next().await {
                match chunk {
                    Ok(data) => value_bytes.extend_from_slice(&data),
                    Err(e) => {
                        return HttpResponse::BadRequest().json(ErrorResponse {
                            error: format!("读取表单字段失败: {}", e),
                            error_code: "upload_error".to_string(),
                            details: None,
                        });
                    }
                }
            }
            evidence_type = String::from_utf8_lossy(&value_bytes).to_string();
            continue;
        }

        if field_name != "file" {
            continue;
        }

        let original_filename = field
            .filename()
            .unwrap_or("unnamed")
            .to_string();

        let ext = std::path::Path::new(&original_filename)
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_string();

        let file_uuid = Uuid::new_v4();
        let file_name = format!("{}.{}", file_uuid, ext);
        let file_path = upload_dir.join(&file_name);

        let mut file = match std::fs::File::create(&file_path) {
            Ok(f) => f,
            Err(e) => {
                return HttpResponse::InternalServerError().json(ErrorResponse {
                    error: format!("创建文件失败: {}", e),
                    error_code: "file_error".to_string(),
                    details: None,
                });
            }
        };

        let mut file_size: i64 = 0;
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
            file_size += data.len() as i64;
            if let Err(e) = file.write_all(&data) {
                return HttpResponse::InternalServerError().json(ErrorResponse {
                    error: format!("写入文件失败: {}", e),
                    error_code: "file_error".to_string(),
                    details: None,
                });
            }
        }

        let attachment = Attachment {
            id: file_uuid,
            ticket_id,
            file_name: original_filename.clone(),
            file_path: file_path.to_string_lossy().to_string(),
            file_type: format!("application/{}", ext),
            file_size,
            evidence_type: evidence_type.clone(),
            evidence_name: evidence_type_name(&evidence_type).to_string(),
            uploaded_by: user_id,
            uploaded_by_name: String::new(),
            uploaded_at: Utc::now(),
        };

        attachments.push(attachment);
    }

    if attachments.is_empty() {
        return HttpResponse::BadRequest().json(ErrorResponse {
            error: "没有上传任何文件".to_string(),
            error_code: "no_file_uploaded".to_string(),
            details: None,
        });
    }

    let operator = match db::get_user_by_id(&pool, &user_id).await {
        Ok(Some(u)) => u,
        _ => return internal_error("获取操作用户失败"),
    };

    let mut saved_attachments: Vec<Attachment> = Vec::new();
    for mut att in attachments {
        att.uploaded_by_name = operator.name.clone();
        match db::create_attachment(&pool, &att).await {
            Ok(_) => saved_attachments.push(att),
            Err(e) => {
                return internal_error(&format!("保存附件记录失败: {}", e));
            }
        }
    }

    if ticket.status == STATUS_RETURNED {
        let seq_no = match db::get_next_sequence(&pool, &ticket_id).await {
            Ok(s) => s,
            Err(_) => 1,
        };

        let record = ProcessingRecord {
            id: Uuid::new_v4(),
            ticket_id,
            action: "upload_evidence".to_string(),
            action_name: "上传证据".to_string(),
            from_status: ticket.status.clone(),
            to_status: ticket.status.clone(),
            operator: user_id,
            operator_name: operator.name.clone(),
            operator_role: operator.role.clone(),
            operator_role_name: operator.role_name.clone(),
            remark: Some("补充上传证据材料".to_string()),
            sequence: seq_no,
            created_at: Utc::now(),
        };

        let _ = db::create_processing_record(&pool, &record).await;
    }

    HttpResponse::Created().json(saved_attachments)
}

pub async fn download_attachment(
    pool: web::Data<SqlitePool>,
    path: web::Path<Uuid>,
    req: web::HttpRequest,
) -> HttpResponse {
    let attachment_id = path.into_inner();
    let _user_id = match get_user_id(&req) {
        Some(id) => id,
        None => return unauthorized_response(),
    };

    let attachment = match db::get_attachment_by_id(&pool, &attachment_id).await {
        Ok(Some(a)) => a,
        Ok(None) => return not_found_response("附件不存在"),
        Err(e) => return internal_error(&format!("查询附件失败: {}", e)),
    };

    let file_path = std::path::Path::new(&attachment.file_path);
    if !file_path.exists() {
        return not_found_response("附件文件不存在");
    }

    match std::fs::read(file_path) {
        Ok(contents) => {
            let content_type = if attachment.file_name.to_lowercase().ends_with(".jpg")
                || attachment.file_name.to_lowercase().ends_with(".jpeg")
            {
                "image/jpeg"
            } else if attachment.file_name.to_lowercase().ends_with(".png") {
                "image/png"
            } else if attachment.file_name.to_lowercase().ends_with(".pdf") {
                "application/pdf"
            } else {
                "application/octet-stream"
            };

            let disposition = format!(
                "inline; filename=\"{}\"",
                attachment.file_name.replace('"', "\\\"")
            );

            HttpResponse::Ok()
                .content_type(content_type)
                .append_header((header::CONTENT_DISPOSITION, disposition))
                .body(contents)
        }
        Err(e) => HttpResponse::InternalServerError().json(ErrorResponse {
            error: format!("读取文件失败: {}", e),
            error_code: "file_error".to_string(),
            details: None,
        }),
    }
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
