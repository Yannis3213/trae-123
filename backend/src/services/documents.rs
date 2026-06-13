use crate::db::repository::Repository;
use crate::models::audit::AuditLog;
use crate::models::attachment::{Attachment, UploadAttachmentRequest};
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
                if ts == "待复核" || ts == "已复查" {
                    return Err("运营主管无权限推进至复核或复查状态".to_string());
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

fn determine_next_handler_role(action: &str, target_status: &str) -> String {
    match target_status {
        "待补录" => "客户经理".to_string(),
        "待复核" => "支行行长".to_string(),
        "异常" | "待确认" => "运营主管".to_string(),
        "已复查" => "运营主管".to_string(),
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

    let doc = DocumentInspection::new(
        doc_no,
        body.customer_name.clone(),
        body.customer_no.clone(),
        body.doc_type.clone(),
        body.doc_year,
        user_id.clone(),
        body.deadline,
        body.remark.clone(),
    );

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
            match repo.get_doc_detail(d).await {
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
    match repo.get_document(&id).await {
        Ok(Some(d)) => match repo.get_doc_detail(d).await {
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
                || (role_str == "支行行长" && status_str == "待复核");
            if !allowed_bypass {
                return Err(format!("当前处理人不是你，由他人处理中"));
            }
        }
    }

    let target_status = match item.target_status.as_deref() {
        Some(ts) => ts.to_string(),
        None => match item.action.as_str() {
            "推进" => {
                if doc.status == "待确认" { "待复核".to_string() }
                else if doc.status == "异常" { "待补录".to_string() }
                else { doc.status.clone() }
            }
            "标记异常" => "异常".to_string(),
            "标记补录" => "待补录".to_string(),
            "补录" => "待确认".to_string(),
            "复核" => "已复查".to_string(),
            "复查" => "已复查".to_string(),
            "退回" => {
                if doc.status == "待复核" { "异常".to_string() }
                else { "待补录".to_string() }
            }
            _ => doc.status.clone(),
        },
    };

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

    if target_status == "已复查" {
        new_doc.current_handler = None;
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
                Ok(Some(d)) => match repo.get_doc_detail(d).await {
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

    let mut results: Vec<BatchProcessResultItem> = Vec::new();
    let mut success_count = 0usize;
    let mut fail_count = 0usize;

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
            }
            Err(e) => {
                fail_count += 1;
                results.push(BatchProcessResultItem {
                    doc_id: item.doc_id.clone(),
                    doc_no: doc_no.clone(),
                    success: false,
                    reason: Some(e),
                });
            }
        }
    }

    let resp = BatchProcessResponse {
        total: body.items.len(),
        success_count,
        fail_count,
        items: results,
    };

    HttpResponse::Ok().json(ApiResponse::success(resp))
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
            None,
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
