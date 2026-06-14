use crate::db::repository::Repository;
use crate::models::audit::AuditLog;
use crate::models::attachment::{Attachment, UploadAttachmentRequest};
use crate::models::batch_process::{BatchProcessItem, BatchProcessRecord};
use crate::models::document::{
    BatchProcessRequest, BatchProcessResponse, BatchProcessResultItem, CreateDocRequest,
    DocDetail, DocListResponse, DocQueryParams, DocumentInspection, ProcessDocRequest,
};
use crate::models::ledger::{ImportLedgerRequest, OfflineLedger};
use crate::models::response::ApiResponse;
use crate::services::auth::get_user_id_from_extensions;
use actix_web::{web, HttpRequest, HttpResponse, Responder};
use chrono::NaiveDateTime;
use std::collections::HashMap;

fn determine_next_handler(role: &str, status: &str, created_by: &str) -> (String, String) {
    let handler_role = match status {
        "待补录" => "客户经理",
        "待复核" => "支行行长",
        "异常" | "待确认" => "运营主管",
        "已复查" => "运营主管",
        _ => "运营主管",
    }.to_string();
    (handler_role, created_by.to_string())
}

fn validate_role_action(role: &str, action: &str, current_status: &str, target_status: Option<&str>) -> Result<(), String> {
    match role {
        "客户经理" => {
            if action != "建单" && action != "查看" {
                if action == "补录" && current_status == "待补录" {
                    return Ok(());
                }
                return Err(format!("客户经理无权限执行「{}」操作", action));
            }
        }
        "运营主管" => {
            let allowed = vec!["推进", "标记异常", "标记补录", "补录", "查看"];
            if !allowed.contains(&action) {
                return Err(format!("运营主管无权限执行「{}」操作", action));
            }
            if let Some(ts) = target_status {
                if ts == "已复查" {
                    return Err("运营主管无权限推进至复查状态".to_string());
                }
            }
        }
        "支行行长" => {
            let allowed = vec!["复核", "复查", "退回", "查看"];
            if !allowed.contains(&action) {
                return Err(format!("支行行长无权限执行「{}」操作", action));
            }
        }
        _ => return Err("未知角色".to_string()),
    }
    Ok(())
}

fn validate_status_transition(from: &str, to: &str) -> Result<(), String> {
    let transitions: HashMap<&str, Vec<&str>> = [
        ("待确认", vec!["异常", "待补录", "待复核"]),
        ("异常", vec!["待补录", "待确认", "已复查"]),
        ("待补录", vec!["待确认", "异常"]),
        ("待复核", vec!["已复查", "异常", "待补录"]),
        ("已复查", vec![]),
    ].iter().cloned().collect();

    let allowed = transitions.get(from).cloned().unwrap_or_default();
    if from == to {
        return Ok(());
    }
    if !allowed.contains(&to) {
        return Err(format!("状态变更不合法：{} → {}", from, to));
    }
    Ok(())
}

fn determine_next_handler_role(_action: &str, target_status: &str) -> String {
    match target_status {
        "待补录" => "客户经理".to_string(),
        "待复核" => "支行行长".to_string(),
        "已复查" => "支行行长".to_string(),
        "异常" | "待确认" => "运营主管".to_string(),
        _ => "运营主管".to_string(),
    }
}

pub async fn create_document(
    req: HttpRequest,
    repo: web::Data<Repository>,
    body: web::Json<CreateDocRequest>,
) -> impl Responder {
    let (user_id, username, role) = match get_user_id_from_extensions(&req) {
        Ok(v) => v,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error(401, &e.to_string())),
    };

    if role != "客户经理" {
        return HttpResponse::Forbidden().json(ApiResponse::<()>::error(403, "只有客户经理可以创建资料年检单"));
    }

    let now = chrono::Utc::now().naive_utc();
    let doc_no = format!("NJ{}{:06}", now.format("%Y%m%d%H%M%S"), rand::random::<u32>() % 100000);

    let mut doc = DocumentInspection::new(
        doc_no,
        body.customer_name.clone(),
        body.customer_no.clone(),
        body.doc_type.clone(),
        body.doc_year,
        user_id.clone(),
        body.deadline,
        body.remark.clone(),
    );

    if let Ok(Some(handler_id)) = repo.find_user_by_role("运营主管").await {
        doc.current_handler = Some(handler_id);
    }

    let doc_id = doc.id.clone();
    let doc_no = doc.doc_no.clone();

    if let Err(e) = repo.create_document(&doc).await {
        return HttpResponse::InternalServerError().json(ApiResponse::<()>::error(500, &e.to_string()));
    }

    let log = AuditLog::new(
        Some(doc_id.clone()),
        user_id.clone(),
        "建单".to_string(),
        None,
        Some("待确认".to_string()),
        Some(format!("客户经理 {} 创建资料年检单", username)),
        None,
    );
    let _ = repo.create_audit_log(&log).await;

    match repo.get_document(&doc_id).await {
        Ok(Some(d)) => {
            match repo.get_doc_detail(d, &role, &user_id).await {
                Ok(detail) => HttpResponse::Ok().json(ApiResponse::success(detail)),
                Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()>::error(500, &e.to_string())),
            }
        }
        _ => HttpResponse::InternalServerError().json(ApiResponse::<()>::error(500, "创建失败")),
    }
}

pub async fn list_documents(
    req: HttpRequest,
    repo: web::Data<Repository>,
    query: web::Query<DocQueryParams>,
) -> impl Responder {
    let (user_id, _, role) = match get_user_id_from_extensions(&req) {
        Ok(v) => v,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error(401, &e.to_string())),
    };

    match repo.list_documents(&query.into_inner(), &role, &user_id).await {
        Ok(list) => HttpResponse::Ok().json(ApiResponse::success(list)),
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()>::error(500, &e.to_string())),
    }
}

pub async fn get_document_detail(
    req: HttpRequest,
    repo: web::Data<Repository>,
    path: web::Path<String>,
) -> impl Responder {
    let _ = match get_user_id_from_extensions(&req) {
        Ok(v) => v,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error(401, &e.to_string())),
    };

    let id = path.into_inner();
    let (user_id, _, role) = match get_user_id_from_extensions(&req) {
        Ok(v) => v,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error(401, &e.to_string())),
    };

    match repo.get_document(&id).await {
        Ok(Some(d)) => match repo.get_doc_detail(d, &role, &user_id).await {
            Ok(detail) => HttpResponse::Ok().json(ApiResponse::success(detail)),
            Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()>::error(500, &e.to_string())),
        },
        Ok(None) => HttpResponse::NotFound().json(ApiResponse::<()>::error(404, "单据不存在")),
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()>::error(500, &e.to_string())),
    }
}

async fn process_single(
    repo: &Repository,
    user_id: &str,
    username: &str,
    role: &str,
    item: &ProcessDocRequest,
) -> Result<(), String> {
    let doc = repo.get_document(&item.doc_id).await
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "单据不存在".to_string())?;

    if item.version != doc.version {
        return Err(format!("版本冲突：当前版本为 {}，提交版本为 {}", doc.version, item.version));
    }

    validate_role_action(role, &item.action, &doc.status, item.target_status.as_deref())?;

    if let Some(current_handler) = &doc.current_handler {
        if current_handler != user_id && item.action != "查看" {
            let role_str: &str = role;
            let status_str: &str = &doc.status;
            let allowed_bypass = (role_str == "运营主管" && status_str == "待确认")
                || (role_str == "运营主管" && status_str == "异常")
                || (role_str == "运营主管" && status_str == "待补录")
                || (role_str == "支行行长" && status_str == "待复核")
                || (role_str == "支行行长" && status_str == "异常");
            if !allowed_bypass {
                return Err(format!("当前处理人不是你，由他人处理中"));
            }
        }
    }

    use crate::models::document::resolve_target_internal_status;
    let target_status = resolve_target_internal_status(
        &item.action,
        &doc.status,
        role,
        item.target_display_status.as_deref(),
        item.target_status.as_deref(),
    );

    validate_status_transition(&doc.status, &target_status)?;

    let need_evidence = matches!(target_status.as_str(), "已复查" | "待复核");
    if need_evidence {
        let has_evidence = item.evidence_ids.as_ref().map(|v| !v.is_empty()).unwrap_or(false);
        let has_attachments = repo.get_attachments(&doc.id).await
            .map(|v| !v.is_empty())
            .unwrap_or(false);
        if !has_evidence && !has_attachments {
            return Err("缺少必要证据，无法推进该状态".to_string());
        }
    }

    let mut new_doc = doc.clone();
    let old_version = new_doc.version;
    new_doc.version += 1;
    new_doc.status = target_status.clone();
    new_doc.handler_role = determine_next_handler_role(&item.action, &target_status);

    if target_status == "已复查" {
        new_doc.current_handler = None;
    } else if target_status == "待补录" {
        new_doc.current_handler = Some(doc.created_by.clone());
    } else {
        let next_role = determine_next_handler_role(&item.action, &target_status);
        if let Ok(Some(uid)) = repo.find_user_by_role(&next_role).await {
            new_doc.current_handler = Some(uid);
        }
    }

    if item.exception_reason.is_some() {
        new_doc.exception_reason = item.exception_reason.clone();
    }
    if item.next_action.is_some() {
        new_doc.next_action = item.next_action.clone();
    }
    if item.missing_docs.is_some() {
        new_doc.missing_docs = item.missing_docs.clone();
    }
    if item.remark.is_some() {
        new_doc.remark = item.remark.clone();
    }
    if let Some(ev) = &item.evidence_ids {
        new_doc.evidence_ids = Some(ev.join(","));
    }

    let updated = repo.update_document_version_checked(&new_doc, old_version).await
        .map_err(|e| e.to_string())?;
    if !updated {
        return Err("版本冲突，单据已被他人修改".to_string());
    }

    let log = AuditLog::new(
        Some(doc.id.clone()),
        user_id.to_string(),
        item.action.clone(),
        Some(doc.status.clone()),
        Some(target_status),
        item.remark.clone(),
        item.exception_reason.clone(),
    );
    let _ = repo.create_audit_log(&log).await;

    Ok(())
}

pub async fn process_document(
    req: HttpRequest,
    repo: web::Data<Repository>,
    body: web::Json<ProcessDocRequest>,
) -> impl Responder {
    let (user_id, username, role) = match get_user_id_from_extensions(&req) {
        Ok(v) => v,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error(401, &e.to_string())),
    };

    match process_single(&repo, &user_id, &username, &role, &body).await {
        Ok(()) => {
            match repo.get_document(&body.doc_id).await {
                Ok(Some(d)) => match repo.get_doc_detail(d, &role, &user_id).await {
                    Ok(detail) => HttpResponse::Ok().json(ApiResponse::success_with_msg(detail, "操作成功")),
                    Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()>::error(500, &e.to_string())),
                },
                _ => HttpResponse::Ok().json(ApiResponse::<()>::success_with_msg((), "操作成功")),
            }
        }
        Err(e) => HttpResponse::BadRequest().json(ApiResponse::<()>::error(400, &e)),
    }
}

pub async fn batch_process_documents(
    req: HttpRequest,
    repo: web::Data<Repository>,
    body: web::Json<BatchProcessRequest>,
) -> impl Responder {
    let (user_id, username, role) = match get_user_id_from_extensions(&req) {
        Ok(v) => v,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error(401, &e.to_string())),
    };

    let now = chrono::Utc::now().naive_utc();
    let batch_no = format!("BATCH{}{:06}", now.format("%Y%m%d%H%M%S"), rand::random::<u32>() % 100000);

    let mut results: Vec<BatchProcessResultItem> = Vec::new();
    let mut success_count = 0usize;
    let mut fail_count = 0usize;
    let mut items_to_persist: Vec<BatchProcessItem> = Vec::new();

    for item in &body.items {
        let doc_no = repo.get_document(&item.doc_id).await
            .ok()
            .flatten()
            .map(|d| d.doc_no.clone())
            .unwrap_or_else(|| "未知".to_string());

        match process_single(&repo, &user_id, &username, &role, item).await {
            Ok(()) => {
                success_count += 1;
                results.push(BatchProcessResultItem {
                    doc_id: item.doc_id.clone(),
                    doc_no: doc_no.clone(),
                    success: true,
                    reason: None,
                });
                items_to_persist.push(BatchProcessItem::new(
                    String::new(),
                    item.doc_id.clone(),
                    doc_no,
                    Some(item.action.clone()),
                    item.target_status.clone(),
                    item.target_display_status.clone(),
                    Some(item.version),
                    item.evidence_ids.as_ref().map(|v| v.join(",")),
                    item.remark.clone(),
                    None,
                    0,
                    true,
                    None,
                    0,
                ));
            }
            Err(e) => {
                fail_count += 1;
                results.push(BatchProcessResultItem {
                    doc_id: item.doc_id.clone(),
                    doc_no: doc_no.clone(),
                    success: false,
                    reason: Some(e.clone()),
                });
                items_to_persist.push(BatchProcessItem::new(
                    String::new(),
                    item.doc_id.clone(),
                    doc_no,
                    Some(item.action.clone()),
                    item.target_status.clone(),
                    item.target_display_status.clone(),
                    Some(item.version),
                    item.evidence_ids.as_ref().map(|v| v.join(",")),
                    item.remark.clone(),
                    None,
                    0,
                    false,
                    Some(e),
                    0,
                ));
            }
        }
    }

    let record = BatchProcessRecord::new(
        batch_no,
        results.first().map(|r| r.doc_no.clone()).unwrap_or_else(|| "批量处理".to_string()).chars().take(2).collect::<String>() + &role,
        body.items.len() as i32,
        success_count as i32,
        fail_count as i32,
        user_id.clone(),
        body.items.first().and_then(|i| i.remark.clone()),
    );

    let batch_id = record.id.clone();
    let _ = repo.create_batch_process_record(&record).await;

    for mut item in items_to_persist {
        item.batch_id = batch_id.clone();
        let _ = repo.create_batch_process_item(&item).await;
    }

    let _ = repo.create_audit_log(&AuditLog::new(
        None,
        user_id,
        format!("批量处理({}条)", body.items.len()),
        None,
        None,
        Some(format!("成功 {} 条，失败 {} 条，批次号 {}", success_count, fail_count, record.batch_no)),
        None,
    )).await;

    let resp = BatchProcessResponse {
        total: body.items.len(),
        success_count,
        fail_count,
        items: results,
    };

    HttpResponse::Ok().json(ApiResponse::success(resp))
}

pub async fn list_batch_records(
    req: HttpRequest,
    repo: web::Data<Repository>,
) -> impl Responder {
    let _ = match get_user_id_from_extensions(&req) {
        Ok(v) => v,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error(401, &e.to_string())),
    };

    let records: Vec<BatchProcessRecord> = match sqlx::query_as::<_, BatchProcessRecord>(
        "SELECT * FROM batch_process_records ORDER BY created_at DESC LIMIT 50"
    )
    .fetch_all(&repo.pool)
    .await
    {
        Ok(r) => r,
        Err(e) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error(500, &e.to_string())),
    };

    HttpResponse::Ok().json(ApiResponse::success(records))
}

pub async fn get_batch_items(
    req: HttpRequest,
    repo: web::Data<Repository>,
    path: web::Path<String>,
) -> impl Responder {
    let _ = match get_user_id_from_extensions(&req) {
        Ok(v) => v,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error(401, &e.to_string())),
    };

    let batch_id = path.into_inner();
    let items: Vec<BatchProcessItem> = match sqlx::query_as::<_, BatchProcessItem>(
        "SELECT * FROM batch_process_items WHERE batch_id = ? ORDER BY created_at DESC"
    )
    .bind(&batch_id)
    .fetch_all(&repo.pool)
    .await
    {
        Ok(r) => r,
        Err(e) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error(500, &e.to_string())),
    };

    HttpResponse::Ok().json(ApiResponse::success(items))
}

pub async fn retry_batch_failed(
    req: HttpRequest,
    repo: web::Data<Repository>,
    body: web::Json<crate::models::batch_process::RetryBatchRequest>,
) -> impl Responder {
    let (user_id, username, role) = match get_user_id_from_extensions(&req) {
        Ok(v) => v,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error(401, &e.to_string())),
    };

    let failed = match repo.list_failed_batch_items(&body.batch_id).await {
        Ok(items) => items,
        Err(e) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error(500, &e.to_string())),
    };

    if failed.is_empty() {
        return HttpResponse::BadRequest().json(ApiResponse::<()>::error(400, "该批次没有失败项可重试"));
    }

    let mut retry_results: Vec<BatchProcessResultItem> = Vec::new();
    let mut success_count = 0usize;
    let mut fail_count = 0usize;

    for original_item in failed {
        let doc = match repo.get_document(&original_item.doc_id).await {
            Ok(Some(d)) => d,
            _ => {
                fail_count += 1;
                let reason = "单据不存在".to_string();
                retry_results.push(BatchProcessResultItem {
                    doc_id: original_item.doc_id.clone(),
                    doc_no: original_item.doc_no.clone(),
                    success: false,
                    reason: Some(reason.clone()),
                });
                let retry_seq = repo.get_retry_count_for_item(&original_item.id).await.unwrap_or(0) + 1;
                let new_record = BatchProcessItem::new(
                    original_item.batch_id.clone(),
                    original_item.doc_id.clone(),
                    original_item.doc_no.clone(),
                    original_item.action.clone(),
                    original_item.target_status.clone(),
                    original_item.target_display_status.clone(),
                    original_item.version,
                    original_item.evidence_ids.clone(),
                    Some(format!(
                        "第{}次重试 · {}",
                        retry_seq,
                        body.remark.clone().unwrap_or_default()
                    ).trim().to_string().into()),
                    Some(original_item.id.clone()),
                    retry_seq,
                    false,
                    Some(reason),
                    original_item.retry_count + 1,
                );
                let _ = repo.create_batch_process_item(&new_record).await;
                let _ = repo.increment_batch_item_retry(&original_item.id).await;
                continue;
            }
        };

        let saved_action = original_item.action.clone().unwrap_or_else(|| "推进".to_string());
        let saved_target_status = original_item.target_status.clone();
        let saved_target_display = original_item.target_display_status.clone();
        let saved_evidence_ids = original_item.evidence_ids.clone()
            .filter(|s| !s.is_empty())
            .map(|s| s.split(',').map(|x| x.to_string()).collect::<Vec<_>>());
        let retry_seq = repo.get_retry_count_for_item(&original_item.id).await.unwrap_or(0) + 1;
        let combined_remark = match (&original_item.audit_remark, &body.remark) {
            (Some(a), Some(b)) if !b.is_empty() => Some(format!("{}\n第{}次重试备注：{}", a, retry_seq, b)),
            (Some(a), _) => Some(a.clone()),
            (None, Some(b)) if !b.is_empty() => Some(format!("第{}次重试备注：{}", retry_seq, b)),
            _ => None,
        };

        let req_item = ProcessDocRequest {
            doc_id: original_item.doc_id.clone(),
            action: saved_action.clone(),
            target_status: saved_target_status.clone(),
            target_display_status: saved_target_display.clone(),
            exception_reason: None,
            next_action: None,
            missing_docs: None,
            remark: combined_remark.clone(),
            evidence_ids: saved_evidence_ids.clone(),
            version: doc.version,
        };

        let _ = repo.increment_batch_item_retry(&original_item.id).await;

        let (current_success, current_reason) = match process_single(&repo, &user_id, &username, &role, &req_item).await {
            Ok(()) => {
                success_count += 1;
                retry_results.push(BatchProcessResultItem {
                    doc_id: original_item.doc_id.clone(),
                    doc_no: original_item.doc_no.clone(),
                    success: true,
                    reason: None,
                });
                (true, None)
            }
            Err(e) => {
                fail_count += 1;
                let formatted = format!("第{}次重试：{}", retry_seq, e);
                retry_results.push(BatchProcessResultItem {
                    doc_id: original_item.doc_id.clone(),
                    doc_no: original_item.doc_no.clone(),
                    success: false,
                    reason: Some(formatted.clone()),
                });
                (false, Some(formatted))
            }
        };

        let new_item_record = BatchProcessItem::new(
            original_item.batch_id.clone(),
            original_item.doc_id.clone(),
            original_item.doc_no.clone(),
            Some(saved_action),
            saved_target_status,
            saved_target_display,
            Some(doc.version),
            saved_evidence_ids.as_ref().map(|v| v.join(",")),
            combined_remark,
            Some(original_item.id.clone()),
            retry_seq,
            current_success,
            current_reason,
            retry_seq,
        );
        let _ = repo.create_batch_process_item(&new_item_record).await;
    }

    let resp = BatchProcessResponse {
        total: retry_results.len(),
        success_count,
        fail_count,
        items: retry_results,
    };

    HttpResponse::Ok().json(ApiResponse::success_with_msg(resp, "重试完成，每次重试结果已持久化"))
}

pub async fn upload_attachment(
    req: HttpRequest,
    repo: web::Data<Repository>,
    body: web::Json<UploadAttachmentRequest>,
) -> impl Responder {
    let (user_id, _, _) = match get_user_id_from_extensions(&req) {
        Ok(v) => v,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error(401, &e.to_string())),
    };

    let att = Attachment::new(
        body.doc_id.clone(),
        body.file_name.clone(),
        body.file_type.clone(),
        body.evidence_type.clone(),
        user_id,
    );

    if let Err(e) = repo.create_attachment(&att).await {
        return HttpResponse::InternalServerError().json(ApiResponse::<()>::error(500, &e.to_string()));
    }

    HttpResponse::Ok().json(ApiResponse::success(att.id))
}

pub async fn import_ledger(
    req: HttpRequest,
    repo: web::Data<Repository>,
    body: web::Json<ImportLedgerRequest>,
) -> impl Responder {
    let (user_id, username, _) = match get_user_id_from_extensions(&req) {
        Ok(v) => v,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error(401, &e.to_string())),
    };

    let allowed_sources = vec![
        "线下柜面导入", "历史系统迁移", "银行核心系统",
        "外部系统对接", "Excel批量导入", "客户经理补录"
    ];
    if !allowed_sources.iter().any(|s| body.source.contains(s) || body.source == *s) {
        return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            400,
            &format!("来源「{}」不合法，允许的来源：{}", body.source, allowed_sources.join("、"))
        ));
    }

    if let Ok(Some(existing)) = repo.get_ledger_by_batch_and_doc(&body.batch_no, body.doc_id.as_deref()).await {
        if existing.content != body.content && !body.allow_overwrite {
            return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
                400,
                "同一批次号已存在不同内容，覆盖请求已被拦截。如确认覆盖请设置 allow_overwrite=true"
            ));
        }
        if body.source != existing.source && body.diff_info.as_ref().map(|s| s.trim().is_empty()).unwrap_or(true) {
            return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
                400,
                "来源变更（线上线下冲突）：必须填写差异信息说明"
            ));
        }
        if body.allow_overwrite && existing.content != body.content {
            return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
                400,
                "检测到重复回填且内容不同：为避免数据不一致，覆盖请求已被拒绝"
            ));
        }
    }

    if let Some(ref doc_id) = body.doc_id {
        if let Ok(Some(doc)) = repo.get_document(doc_id).await {
            if let Ok(ledgers) = repo.get_ledgers_by_doc(doc_id).await {
                if let Some(last) = ledgers.first() {
                    if doc.updated_at > last.imported_at {
                        let diff = body.diff_info.as_ref().map(|s| !s.trim().is_empty()).unwrap_or(false);
                        if !diff {
                            return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
                                400,
                                "线上线下冲突：单据在线下台账导入后有线上更新，必须填写差异说明"
                            ));
                        }
                    }
                }
            }
        }
    }

    if let Ok(true) = repo.check_duplicate_ledger(&body.batch_no, body.doc_id.as_deref()).await {
        return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            400,
            &format!("该批次号 {} 已存在，重复回填已被拒绝", body.batch_no),
        ));
    }

    let ledger = OfflineLedger::new(
        body.doc_id.clone(),
        body.batch_no.clone(),
        body.source.clone(),
        body.content.clone(),
        body.diff_info.clone(),
        user_id.clone(),
    );

    if let Err(e) = repo.create_ledger(&ledger).await {
        return HttpResponse::InternalServerError().json(ApiResponse::<()>::error(500, &e.to_string()));
    }

    if let Some(ref doc_id) = body.doc_id {
        let log = AuditLog::new(
            Some(doc_id.clone()),
            user_id,
            "导入离线台账".to_string(),
            None,
            None,
            Some(format!("批次号 {}，来源 {}", body.batch_no, body.source)),
            body.diff_info.clone(),
        );
        let _ = repo.create_audit_log(&log).await;
    }

    HttpResponse::Ok().json(ApiResponse::success_with_msg(ledger.id, "导入成功"))
}

pub async fn get_dashboard(
    req: HttpRequest,
    repo: web::Data<Repository>,
) -> impl Responder {
    let (user_id, _, role) = match get_user_id_from_extensions(&req) {
        Ok(v) => v,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error(401, &e.to_string())),
    };

    match repo.get_dashboard_summary(&role, &user_id).await {
        Ok(s) => HttpResponse::Ok().json(ApiResponse::success(s)),
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()>::error(500, &e.to_string())),
    }
}

pub async fn get_evidence_panel(
    req: HttpRequest,
    repo: web::Data<Repository>,
) -> impl Responder {
    let _ = match get_user_id_from_extensions(&req) {
        Ok(v) => v,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error(401, &e.to_string())),
    };

    match repo.get_evidence_summary().await {
        Ok(s) => HttpResponse::Ok().json(ApiResponse::success(s)),
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()>::error(500, &e.to_string())),
    }
}

pub async fn get_audit_logs(
    req: HttpRequest,
    repo: web::Data<Repository>,
) -> impl Responder {
    let _ = match get_user_id_from_extensions(&req) {
        Ok(v) => v,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error(401, &e.to_string())),
    };

    match repo.get_audit_logs(None).await {
        Ok(s) => HttpResponse::Ok().json(ApiResponse::success(s)),
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()>::error(500, &e.to_string())),
    }
}
