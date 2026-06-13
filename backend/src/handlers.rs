use actix_web::{web, HttpResponse, Responder, get, post, put};
use crate::models::*;
use crate::AppState;
use crate::auth::*;
use crate::state_machine::*;
use uuid::Uuid;
use chrono::Local;

pub fn configure_routes(cfg: &mut web::ServiceConfig) {
    cfg
        .route("/api/health", web::get().to(health))
        .route("/api/users", web::get().to(list_users))
        .route("/api/roles", web::get().to(list_roles))
        .route("/api/stats", web::get().to(get_stats))
        .route("/api/records", web::get().to(list_records))
        .route("/api/records", web::post().to(create_record_handler))
        .route("/api/records/{id}", web::get().to(get_record_detail))
        .route("/api/records/{id}/action", web::post().to(do_action))
        .route("/api/batch/action", web::post().to(batch_action))
        .route("/api/batch/overdue_push", web::post().to(batch_overdue_push))
        .route("/api/warnings", web::get().to(list_warnings));
}

async fn health() -> impl Responder {
    HttpResponse::Ok().json(ApiResp::ok(serde_json::json!({"status": "ok", "port": 8105})))
}

async fn list_users() -> impl Responder {
    HttpResponse::Ok().json(ApiResp::ok(all_users()))
}

async fn list_roles() -> impl Responder {
    HttpResponse::Ok().json(ApiResp::ok(all_roles()))
}

async fn get_stats(
    state: web::Data<AppState>,
    q: web::Query<ListQuery>,
) -> impl Responder {
    let pool = &state.pool;

    let rows: Vec<(String, i64)> = sqlx::query_as(
        "SELECT status, COUNT(*) FROM follow_up_records GROUP BY status"
    ).fetch_all(pool).await.unwrap_or_default();
    let map: std::collections::HashMap<String, i64> = rows.into_iter().collect();

    let mut total = 0;
    for (_, v) in &map { total += *v; }

    let all_records: Vec<FollowUpRecord> = sqlx::query_as::<_, FollowUpRecord>(
        "SELECT * FROM follow_up_records"
    ).fetch_all(pool).await.unwrap_or_default();

    let (mut wn, mut wf, mut wo) = (0i64, 0i64, 0i64);
    for r in &all_records {
        if let Some(w) = warn_for_record(r) {
            match w.level.as_str() {
                "NORMAL" => wn += 1,
                "NEAR" => wf += 1,
                "OVERDUE" => wo += 1,
                _ => {}
            }
        }
    }

    let stats = StatsResult {
        total,
        draft: *map.get(STATUS_DRAFT).unwrap_or(&0),
        pending_review: *map.get(STATUS_PENDING_REVIEW).unwrap_or(&0),
        pending_approval: *map.get(STATUS_PENDING_APPROVAL).unwrap_or(&0),
        returned: *map.get(STATUS_RETURNED).unwrap_or(&0),
        resubmitted: *map.get(STATUS_RESUBMITTED).unwrap_or(&0),
        archived: *map.get(STATUS_ARCHIVED).unwrap_or(&0),
        overdue: *map.get(STATUS_OVERDUE).unwrap_or(&0),
        warn_normal: wn,
        warn_near: wf,
        warn_overdue: wo,
    };

    HttpResponse::Ok().json(ApiResp::ok(stats))
}

async fn list_records(
    state: web::Data<AppState>,
    q: web::Query<ListQuery>,
) -> impl Responder {
    let pool = &state.pool;
    let role = q.role.clone().unwrap_or_default();
    let user_id = q.user_id.clone().unwrap_or_default();
    let status_filter = q.status.clone().unwrap_or_default();
    let keyword = q.keyword.clone().unwrap_or_default();
    let warn_level = q.warn_level.clone().unwrap_or_default();

    let viewable = role_viewable_statuses(&role);

    let records: Vec<FollowUpRecord> = sqlx::query_as::<_, FollowUpRecord>(
        "SELECT * FROM follow_up_records ORDER BY created_at DESC"
    ).fetch_all(pool).await.unwrap_or_default();

    let mut filtered: Vec<FollowUpRecord> = records.into_iter().filter(|r| {
        if !role.is_empty() && !viewable.iter().any(|s| s == &r.status) {
            return false;
        }
        if !status_filter.is_empty() {
            if status_filter == "ALL" || status_filter == "待处理" {
                if r.status == STATUS_ARCHIVED { return false; }
            } else {
                if r.status != status_filter { return false; }
            }
        }
        if !keyword.is_empty() {
            let kw = keyword.to_lowercase();
            let hit = r.patient_name.to_lowercase().contains(&kw)
                || r.initial_diagnosis.to_lowercase().contains(&kw)
                || r.follow_up_plan.to_lowercase().contains(&kw);
            if !hit { return false; }
        }
        if matches!(role.as_str(), ROLE_REGISTRAR) {
            if r.created_by != user_id && r.current_handler.as_deref() != Some(&user_id)
                && !matches!(r.status.as_str(), STATUS_PENDING_REVIEW | STATUS_RESUBMITTED | STATUS_PENDING_APPROVAL | STATUS_ARCHIVED | STATUS_OVERDUE) {
                return false;
            }
        } else if matches!(role.as_str(), ROLE_SUPERVISOR) {
            let mine = r.current_handler.as_deref() == Some(&user_id)
                || matches!(r.current_responsible_role.as_deref(), Some(ROLE_SUPERVISOR));
            if !mine && !matches!(r.status.as_str(), STATUS_RETURNED | STATUS_ARCHIVED | STATUS_OVERDUE | STATUS_PENDING_APPROVAL) {
                return false;
            }
        } else if matches!(role.as_str(), ROLE_REVIEWER) {
            let mine = r.current_handler.as_deref() == Some(&user_id)
                || matches!(r.current_responsible_role.as_deref(), Some(ROLE_REVIEWER));
            if !mine && !matches!(r.status.as_str(), STATUS_RETURNED | STATUS_RESUBMITTED | STATUS_ARCHIVED | STATUS_OVERDUE) {
                return false;
            }
        }
        true
    }).collect();

    if !warn_level.is_empty() {
        filtered = filtered.into_iter().filter(|r| {
            if let Some(w) = warn_for_record(r) {
                w.level == warn_level
            } else {
                warn_level == "NONE"
            }
        }).collect();
    }

    let rec_ids: Vec<String> = filtered.iter().map(|r| r.id.clone()).collect();
    let atts: Vec<Attachment> = if rec_ids.is_empty() { vec![] } else {
        let placeholders: Vec<String> = rec_ids.iter().map(|_| "?".to_string()).collect();
        let sql = format!("SELECT * FROM attachments WHERE record_id IN ({})", placeholders.join(","));
        let mut qb = sqlx::query_as::<_, Attachment>(&sql);
        for rid in &rec_ids { qb = qb.bind(rid); }
        qb.fetch_all(pool).await.unwrap_or_default()
    };

    let cats_by_rec: std::collections::HashMap<String, Vec<Attachment>> = {
        let mut m: std::collections::HashMap<String, Vec<Attachment>> = std::collections::HashMap::new();
        for a in atts {
            m.entry(a.record_id.clone()).or_default().push(a);
        }
        m
    };

    let mut list: Vec<RecordListItem> = filtered.into_iter().map(|r| {
        let rec_atts = cats_by_rec.get(&r.id).cloned().unwrap_or_default();
        let mut can_act = false;
        let mut denied_reason: Option<String> = None;
        if !role.is_empty() && !user_id.is_empty() {
            let actions = ["SUBMIT", "REVIEW_PASS", "REVIEW_RETURN", "RESUBMIT",
                "APPROVE_PASS", "APPROVE_RETURN", "ARCHIVE", "BATCH_OVERDUE_PUSH"];
            for act in actions {
                let p = can_act_on(act, &role, &r.status,
                    r.current_responsible_role.as_deref(),
                    r.current_handler.as_deref(), &user_id);
                if p.allowed {
                    can_act = true;
                    break;
                } else if denied_reason.is_none() {
                    denied_reason = Some(p.message);
                }
            }
        }
        RecordListItem {
            warn: warn_for_record(&r),
            evidence: compute_evidence(&rec_atts, &r.next_follow_up_date),
            record: r,
            can_act,
            denied_reason: if can_act { None } else { denied_reason },
        }
    }).collect();

    list.retain(|item| item.can_act);

    let total = list.len() as u32;
    let page = q.page.unwrap_or(1);
    let page_size = q.page_size.unwrap_or(50);
    let start = ((page - 1) * page_size) as usize;
    let paged: Vec<RecordListItem> = list.into_iter().skip(start).take(page_size as usize).collect();

    HttpResponse::Ok().json(ApiResp::ok(serde_json::json!({
        "items": paged,
        "total": total,
        "page": page,
        "page_size": page_size,
    })))
}

async fn create_record_handler(
    state: web::Data<AppState>,
    req: web::Json<CreateRecordReq>,
) -> impl Responder {
    match create_record(&state.pool, &req).await {
        Ok(id) => HttpResponse::Ok().json(ApiResp::ok(serde_json::json!({"id": id, "version": 1}))),
        Err(e) => HttpResponse::Ok().json(ApiResp::<serde_json::Value>::err(4003, &e.to_string())),
    }
}

async fn get_record_detail(
    state: web::Data<AppState>,
    path: web::Path<String>,
    q: web::Query<ListQuery>,
) -> impl Responder {
    let pool = &state.pool;
    let id = path.into_inner();
    let role = q.role.clone().unwrap_or_default();
    let user_id = q.user_id.clone().unwrap_or_default();

    let rec: Option<FollowUpRecord> = sqlx::query_as::<_, FollowUpRecord>(
        "SELECT * FROM follow_up_records WHERE id = ?"
    ).bind(&id).fetch_optional(pool).await.ok().flatten();

    let rec = match rec {
        Some(r) => r,
        None => return HttpResponse::Ok().json(ApiResp::<RecordDetail>::err(4004, "记录不存在")),
    };

    let view_check = if !role.is_empty() && !user_id.is_empty() {
        can_view_record(&role, &rec.status, rec.current_responsible_role.as_deref(), &rec.created_by, &user_id)
    } else {
        PermissionCheck { allowed: true, message: "".into() }
    };

    let urole = if !role.is_empty() {
        Some(role.clone())
    } else {
        user_role(&user_id)
    };

    let mut allowed_actions: Vec<String> = Vec::new();
    if view_check.allowed {
        if let Some(ur) = &urole {
            for act in ["SUBMIT", "REVIEW_PASS", "REVIEW_RETURN", "RESUBMIT",
                         "APPROVE_PASS", "APPROVE_RETURN", "ARCHIVE"] {
                let act_perm = can_act_on(act, ur, &rec.status,
                    rec.current_responsible_role.as_deref(),
                    rec.current_handler.as_deref(), &user_id);
                if act_perm.allowed {
                    allowed_actions.push(act.to_string());
                }
            }
        }
    }

    let permission = PermissionResult {
        can_view: view_check.allowed,
        can_act: !allowed_actions.is_empty(),
        denied_reason: if view_check.allowed { None } else { Some(view_check.message.clone()) },
        allowed_actions,
    };

    if !view_check.allowed {
        let log_role = urole.clone().unwrap_or_default();
        let _ = sqlx::query(
            "INSERT INTO exception_logs (id, record_id, error_code, error_message, operator_id, operator_role, attempted_action, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(Uuid::new_v4().to_string()).bind(&id).bind("PERMISSION_DENIED")
        .bind(&format!("无权查看详情：{}", view_check.message))
        .bind(&user_id).bind(&log_role).bind("VIEW_DETAIL")
        .bind(Local::now().to_rfc3339())
        .execute(pool).await;

        let mut sanitized = rec.clone();
        sanitized.patient_id_card = sanitize_id_card(&sanitized.patient_id_card);
        sanitized.contact_phone = sanitize_phone(&sanitized.contact_phone);
        sanitized.initial_diagnosis = "***".into();
        sanitized.follow_up_plan = "***".into();

        return HttpResponse::Ok().json(ApiResp::ok(RecordDetail {
            record: sanitized,
            attachments: None,
            process_records: None,
            audit_notes: None,
            exceptions: None,
            evidence_summary: None,
            permission,
        }));
    }

    let atts: Vec<Attachment> = sqlx::query_as::<_, Attachment>(
        "SELECT * FROM attachments WHERE record_id = ? ORDER BY uploaded_at"
    ).bind(&id).fetch_all(pool).await.unwrap_or_default();

    let procs: Vec<ProcessRecord> = sqlx::query_as::<_, ProcessRecord>(
        "SELECT * FROM process_records WHERE record_id = ? ORDER BY step_order"
    ).bind(&id).fetch_all(pool).await.unwrap_or_default();

    let notes: Vec<AuditNote> = sqlx::query_as::<_, AuditNote>(
        "SELECT * FROM audit_notes WHERE record_id = ? ORDER BY created_at DESC"
    ).bind(&id).fetch_all(pool).await.unwrap_or_default();

    let excs: Vec<ExceptionLog> = sqlx::query_as::<_, ExceptionLog>(
        "SELECT * FROM exception_logs WHERE record_id = ? ORDER BY created_at DESC"
    ).bind(&id).fetch_all(pool).await.unwrap_or_default();

    HttpResponse::Ok().json(ApiResp::ok(RecordDetail {
        evidence_summary: Some(compute_evidence(&atts, &rec.next_follow_up_date)),
        record: rec,
        attachments: Some(atts),
        process_records: Some(procs),
        audit_notes: Some(notes),
        exceptions: Some(excs),
        permission,
    }))
}

fn sanitize_id_card(s: &Option<String>) -> Option<String> {
    let s = s.as_ref()?;
    if s.len() <= 6 { return Some("***".into()); }
    Some(format!("{}****{}", &s[..3], &s[s.len()-3..]))
}

fn sanitize_phone(s: &Option<String>) -> Option<String> {
    let s = s.as_ref()?;
    if s.len() <= 6 { return Some("***".into()); }
    Some(format!("{}****{}", &s[..3], &s[s.len()-2..]))
}

async fn do_action(
    state: web::Data<AppState>,
    path: web::Path<String>,
    req: web::Json<serde_json::Value>,
) -> impl Responder {
    let id = path.into_inner();
    let action = match req.get("action").and_then(|v| v.as_str()) {
        Some(a) => a.to_string(),
        None => return HttpResponse::Ok().json(ApiResp::<serde_json::Value>::err(4000, "缺少action参数")),
    };
    let operator_id = req.get("operator_id").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let expected_version = req.get("expected_version").and_then(|v| v.as_i64()).unwrap_or(-1);
    let comment = req.get("comment").and_then(|v| v.as_str()).map(|s| s.to_string());
    let attachments = req.get("attachments")
        .and_then(|v| serde_json::from_value::<Vec<AttachmentReq>>(v.clone()).ok())
        .unwrap_or_default();

    let r = transition(&state.pool, &id, &action, &operator_id, expected_version,
        comment.as_deref(), &attachments, None).await;

    if r.success {
        HttpResponse::Ok().json(ApiResp::ok(serde_json::json!({
            "success": true,
            "new_status": r.new_status,
            "new_version": r.new_version,
            "process_id": r.process_id,
        })))
    } else {
        HttpResponse::Ok().json(ApiResp::<serde_json::Value>::err(4009, r.error.as_deref().unwrap_or("操作失败")))
    }
}

async fn batch_action(
    state: web::Data<AppState>,
    req: web::Json<BatchReq>,
) -> impl Responder {
    let batch_id = Uuid::new_v4().to_string();
    let mut results = Vec::new();

    for rid in &req.record_ids {
        let rec: Option<FollowUpRecord> = sqlx::query_as::<_, FollowUpRecord>(
            "SELECT * FROM follow_up_records WHERE id = ?"
        ).bind(rid).fetch_optional(&state.pool).await.ok().flatten();

        let (pname, v) = rec.as_ref()
            .map(|r| (r.patient_name.clone(), r.version))
            .unwrap_or(("未知".into(), -1));

        let r = transition(&state.pool, rid, &req.action, &req.operator_id, v,
            req.comment.as_deref(), req.attachments.as_deref().unwrap_or(&[]),
            Some(&batch_id)).await;

        results.push(BatchResultItem {
            record_id: rid.clone(),
            patient_name: pname,
            success: r.success,
            result: if r.success { r.new_status.clone() } else { None },
            error: r.error,
            version: r.new_version,
        });
    }

    HttpResponse::Ok().json(ApiResp::ok(serde_json::json!({
        "batch_id": batch_id,
        "results": results,
    })))
}

async fn batch_overdue_push(
    state: web::Data<AppState>,
    req: web::Json<BatchOverduePushReq>,
) -> impl Responder {
    let batch_id = Uuid::new_v4().to_string();
    let mut results = Vec::new();

    for rid in &req.record_ids {
        let rec: Option<FollowUpRecord> = sqlx::query_as::<_, FollowUpRecord>(
            "SELECT * FROM follow_up_records WHERE id = ?"
        ).bind(rid).fetch_optional(&state.pool).await.ok().flatten();

        let (pname, v) = rec.as_ref()
            .map(|r| (r.patient_name.clone(), r.version))
            .unwrap_or(("未知".into(), -1));

        let r = transition(&state.pool, rid, "BATCH_OVERDUE_PUSH", &req.operator_id, v,
            Some("批量逾期推进"), &[], Some(&batch_id)).await;

        results.push(BatchResultItem {
            record_id: rid.clone(),
            patient_name: pname,
            success: r.success,
            result: if r.success {
                r.new_status.clone()
            } else {
                Some("failed".into())
            },
            error: r.error,
            version: r.new_version,
        });
    }

    HttpResponse::Ok().json(ApiResp::ok(serde_json::json!({
        "batch_id": batch_id,
        "results": results,
    })))
}

async fn list_warnings(
    state: web::Data<AppState>,
    q: web::Query<ListQuery>,
) -> impl Responder {
    let pool = &state.pool;
    let records: Vec<FollowUpRecord> = sqlx::query_as::<_, FollowUpRecord>(
        "SELECT * FROM follow_up_records WHERE status != 'ARCHIVED'"
    ).fetch_all(pool).await.unwrap_or_default();

    let mut warns = Vec::new();
    for r in records {
        if let Some(w) = warn_for_record(&r) {
            warns.push(serde_json::json!({
                "record_id": r.id,
                "patient_name": r.patient_name,
                "status": r.status,
                "status_label": status_name(&r.status),
                "warn_level": w.level,
                "warn_label": w.label,
                "days_left": w.days_left,
                "deadline_type": w.deadline_type,
                "review_deadline": r.review_deadline,
                "approval_deadline": r.approval_deadline,
                "current_responsible_role": r.current_responsible_role,
                "current_responsible_name": r.current_responsible_role.as_ref().map(|rr| role_name(rr).to_string()),
                "version": r.version,
            }));
        }
    }

    let warn_level = q.warn_level.clone().unwrap_or_default();
    if !warn_level.is_empty() {
        warns = warns.into_iter().filter(|w| w.get("warn_level").and_then(|v| v.as_str()) == Some(warn_level.as_str())).collect();
    }

    warns.sort_by(|a, b| {
        let ord = |s: &str| match s { "OVERDUE" => 0, "NEAR" => 1, _ => 2 };
        let la = a.get("warn_level").and_then(|v| v.as_str()).unwrap_or("");
        let lb = b.get("warn_level").and_then(|v| v.as_str()).unwrap_or("");
        ord(la).cmp(&ord(lb))
            .then(a.get("days_left").and_then(|v| v.as_i64()).unwrap_or(0).cmp(&b.get("days_left").and_then(|v| v.as_i64()).unwrap_or(0)))
    });

    HttpResponse::Ok().json(ApiResp::ok(warns))
}
