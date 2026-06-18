use actix_web::{web, HttpResponse, Responder, post, Error};
use crate::AppState;
use crate::models::*;
use crate::middleware::auth::{AuthenticatedUser, check_permission};
use rusqlite::params;
use chrono::Utc;
use uuid::Uuid;

fn add_operation_log(
    db: &rusqlite::Connection,
    application_id: &str,
    operator_id: &str,
    operator_name: &str,
    operation_type: &str,
    from_status: Option<&str>,
    to_status: Option<&str>,
    remark: Option<&str>,
    exception_type: Option<&str>,
    exception_reason: Option<&str>,
    correction_content: Option<&str>,
    batch_id: Option<&str>,
    exception_category: Option<&str>,
) -> Result<String, rusqlite::Error> {
    let log_id = Uuid::new_v4().to_string();
    db.execute(
        "INSERT INTO operation_logs 
         (id, application_id, operator_id, operator_name, operation_type, batch_id,
          from_status, to_status, remark, exception_type, exception_category, exception_reason, correction_content)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            log_id, application_id, operator_id, operator_name, operation_type, batch_id,
            from_status, to_status, remark, exception_type, exception_category, exception_reason, correction_content
        ],
    )?;
    Ok(log_id)
}

fn build_error_response(
    message: &str,
    exception_type: Option<&str>,
) -> HttpResponse {
    let body = serde_json::json!({
        "success": false,
        "message": message,
        "exception_type": exception_type,
        "data": null
    });
    HttpResponse::BadRequest().json(body)
}

fn get_exception_category(exception_type: Option<&str>) -> Option<&str> {
    match exception_type {
        Some("material") => Some("材料缺失"),
        Some("permission") => Some("权限不足"),
        Some("deadline") => Some("时限逾期"),
        Some("status") => Some("状态异常"),
        Some("other") => Some("系统异常"),
        _ => None,
    }
}

fn build_status_summary(
    success: bool,
    from_status: &str,
    to_status: &str,
    exception_category: Option<&str>,
    error_message: Option<&str>,
) -> String {
    if success {
        format!("{} → {}", status_to_text(from_status), status_to_text(to_status))
    } else {
        let cat = exception_category.unwrap_or("异常");
        let msg = error_message.unwrap_or("处理失败");
        format!("{} × {}：{}", status_to_text(from_status), cat, msg)
    }
}

#[post("/applications/batch-accept")]
pub async fn batch_accept(
    user: AuthenticatedUser,
    state: web::Data<AppState>,
    req: web::Json<BatchActionRequest>,
) -> Result<HttpResponse, Error> {
    let batch_id = Uuid::new_v4().to_string();
    println!("Batch ID: {}", batch_id);

    let db = state.db.lock().unwrap();
    let operator_id = &user.user_id;
    let operator_name = &user.real_name;

    if let Err(err_msg) = check_permission(&user, "batch_accept") {
        let ex_cat = get_exception_category(Some("permission"));
        for id in &req.ids {
            add_operation_log(
                &db, id, operator_id, operator_name,
                "batch_accept_attempt", None, None,
                None, Some("permission"), Some(&err_msg), None,
                Some(&batch_id), ex_cat,
            ).ok();
        }
        return Ok(build_error_response(&err_msg, Some("permission")));
    }
    
    let mut results: Vec<BatchResultItem> = Vec::new();
    let now = Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();

    for id in &req.ids {
        let app_result = db.query_row(
            "SELECT id, application_no, status, is_overdue FROM meter_replacement_applications WHERE id = ?1",
            params![id],
            |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, i32>(3)?,
                ))
            },
        );

        let (app_id, app_no, status, is_overdue) = match app_result {
            Ok(a) => a,
            Err(_) => {
                let err_msg = "申请不存在";
                let ex_type = Some("status");
                let ex_cat = get_exception_category(ex_type);
                let log_id = add_operation_log(
                    &db, id, operator_id, operator_name,
                    "batch_accept_attempt", None, None,
                    None, ex_type, Some(err_msg), None,
                    Some(&batch_id), ex_cat,
                ).ok();
                let from_status = "unknown".to_string();
                let to_status = from_status.clone();
                let summary = build_status_summary(false, &from_status, &to_status, ex_cat, Some(err_msg));
                results.push(BatchResultItem {
                    id: id.clone(),
                    application_no: "未知".to_string(),
                    success: false,
                    error_type: Some("status".to_string()),
                    error_message: Some(err_msg.to_string()),
                    log_id,
                    batch_id: Some(batch_id.clone()),
                    from_status: Some(from_status),
                    to_status: Some(to_status),
                    status_summary: Some(summary),
                });
                continue;
            }
        };

        if status != "pending_accept" {
            let err_msg = format!("状态异常：状态为{}，无法受理", status_to_text(&status));
            let ex_type = Some("status");
            let ex_cat = get_exception_category(ex_type);
            let log_id = add_operation_log(
                &db, &app_id, operator_id, operator_name,
                "batch_accept_attempt", Some(&status), Some(&status),
                None, ex_type, Some(&err_msg), None,
                Some(&batch_id), ex_cat,
            ).ok();
            let to_status = status.clone();
            let summary = build_status_summary(false, &status, &to_status, ex_cat, Some(&err_msg));
            results.push(BatchResultItem {
                id: app_id.clone(),
                application_no: app_no.clone(),
                success: false,
                error_type: Some("status".to_string()),
                error_message: Some(err_msg),
                log_id,
                batch_id: Some(batch_id.clone()),
                from_status: Some(status.clone()),
                to_status: Some(to_status),
                status_summary: Some(summary),
            });
            continue;
        }

        if is_overdue == 1 {
            let err_msg = "时限问题：逾期单据不能批量受理，请单独处理";
            let ex_type = Some("deadline");
            let ex_cat = get_exception_category(ex_type);
            let log_id = add_operation_log(
                &db, &app_id, operator_id, operator_name,
                "batch_accept_attempt", Some(&status), Some(&status),
                None, ex_type, Some(err_msg), None,
                Some(&batch_id), ex_cat,
            ).ok();
            let to_status = status.clone();
            let summary = build_status_summary(false, &status, &to_status, ex_cat, Some(err_msg));
            results.push(BatchResultItem {
                id: app_id.clone(),
                application_no: app_no.clone(),
                success: false,
                error_type: Some("deadline".to_string()),
                error_message: Some(err_msg.to_string()),
                log_id,
                batch_id: Some(batch_id.clone()),
                from_status: Some(status.clone()),
                to_status: Some(to_status),
                status_summary: Some(summary),
            });
            continue;
        }

        match db.execute(
            "UPDATE meter_replacement_applications SET status = 'accepted', accepted_by = ?1, accepted_at = ?2, updated_at = ?3 WHERE id = ?4",
            params![operator_name, now, now, app_id],
        ) {
            Ok(_) => {
                let from_s = "pending_accept";
                let to_s = "accepted";
                let log_id = add_operation_log(
                    &db, &app_id, operator_id, operator_name,
                    "batch_accept", Some(from_s), Some(to_s),
                    None, None, None, None,
                    Some(&batch_id), None,
                ).ok();
                let summary = build_status_summary(true, from_s, to_s, None, None);
                results.push(BatchResultItem {
                    id: app_id,
                    application_no: app_no,
                    success: true,
                    error_type: None,
                    error_message: None,
                    log_id,
                    batch_id: Some(batch_id.clone()),
                    from_status: Some(from_s.to_string()),
                    to_status: Some(to_s.to_string()),
                    status_summary: Some(summary),
                });
            }
            Err(e) => {
                let err_msg = e.to_string();
                let ex_type = Some("other");
                let ex_cat = get_exception_category(ex_type);
                let log_id = add_operation_log(
                    &db, &app_id, operator_id, operator_name,
                    "batch_accept_attempt", Some(&status), Some(&status),
                    None, ex_type, Some(&err_msg), None,
                    Some(&batch_id), ex_cat,
                ).ok();
                let to_status = status.clone();
                let summary = build_status_summary(false, &status, &to_status, ex_cat, Some(&err_msg));
                results.push(BatchResultItem {
                    id: app_id,
                    application_no: app_no,
                    success: false,
                    error_type: Some("other".to_string()),
                    error_message: Some(err_msg),
                    log_id,
                    batch_id: Some(batch_id.clone()),
                    from_status: Some(status),
                    to_status: Some(to_status),
                    status_summary: Some(summary),
                });
            }
        }
    }

    let success_count = results.iter().filter(|r| r.success).count();
    let failed_count = results.iter().filter(|r| !r.success).count();

    Ok(HttpResponse::Ok().json(ApiResponse {
        success: true,
        message: format!("批量受理完成：成功{}条，失败{}条", success_count, failed_count),
        data: Some(BatchActionResponse {
            total: results.len(),
            success_count,
            failed_count,
            results,
        }),
        exception_type: None,
    }))
}

#[post("/applications/batch-dispatch")]
pub async fn batch_dispatch(
    user: AuthenticatedUser,
    state: web::Data<AppState>,
    req: web::Json<BatchActionRequest>,
) -> Result<HttpResponse, Error> {
    let batch_id = Uuid::new_v4().to_string();
    println!("Batch ID: {}", batch_id);

    let db = state.db.lock().unwrap();
    let operator_id = &user.user_id;
    let operator_name = &user.real_name;

    if let Err(err_msg) = check_permission(&user, "batch_dispatch") {
        let ex_cat = get_exception_category(Some("permission"));
        for id in &req.ids {
            add_operation_log(
                &db, id, operator_id, operator_name,
                "batch_dispatch_attempt", None, None,
                None, Some("permission"), Some(&err_msg), None,
                Some(&batch_id), ex_cat,
            ).ok();
        }
        return Ok(build_error_response(&err_msg, Some("permission")));
    }
    
    let mut results: Vec<BatchResultItem> = Vec::new();
    let now = Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();

    let team = match &req.construction_team {
        Some(t) if !t.trim().is_empty() => Some(t.trim().to_string()),
        _ => None,
    };

    for id in &req.ids {
        let app_result = db.query_row(
            "SELECT id, application_no, status, is_overdue FROM meter_replacement_applications WHERE id = ?1",
            params![id],
            |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, i32>(3)?,
                ))
            },
        );

        let (app_id, app_no, status, is_overdue) = match app_result {
            Ok(a) => a,
            Err(_) => {
                let err_msg = "申请不存在";
                let ex_type = Some("status");
                let ex_cat = get_exception_category(ex_type);
                let log_id = add_operation_log(
                    &db, id, operator_id, operator_name,
                    "batch_dispatch_attempt", None, None,
                    None, ex_type, Some(err_msg), None,
                    Some(&batch_id), ex_cat,
                ).ok();
                let from_status = "unknown".to_string();
                let to_status = from_status.clone();
                let summary = build_status_summary(false, &from_status, &to_status, ex_cat, Some(err_msg));
                results.push(BatchResultItem {
                    id: id.clone(),
                    application_no: "未知".to_string(),
                    success: false,
                    error_type: Some("status".to_string()),
                    error_message: Some(err_msg.to_string()),
                    log_id,
                    batch_id: Some(batch_id.clone()),
                    from_status: Some(from_status),
                    to_status: Some(to_status),
                    status_summary: Some(summary),
                });
                continue;
            }
        };

        let team = match &team {
            Some(t) => t.clone(),
            None => {
                let err_msg = "材料不全：施工队不能为空";
                let ex_type = Some("material");
                let ex_cat = get_exception_category(ex_type);
                let log_id = add_operation_log(
                    &db, &app_id, operator_id, operator_name,
                    "batch_dispatch_attempt", Some(&status), Some(&status),
                    None, ex_type, Some(err_msg), None,
                    Some(&batch_id), ex_cat,
                ).ok();
                let to_status = status.clone();
                let summary = build_status_summary(false, &status, &to_status, ex_cat, Some(err_msg));
                results.push(BatchResultItem {
                    id: app_id.clone(),
                    application_no: app_no.clone(),
                    success: false,
                    error_type: Some("material".to_string()),
                    error_message: Some(err_msg.to_string()),
                    log_id,
                    batch_id: Some(batch_id.clone()),
                    from_status: Some(status.clone()),
                    to_status: Some(to_status),
                    status_summary: Some(summary),
                });
                continue;
            }
        };

        if status != "accepted" {
            let err_msg = format!("状态异常：状态为{}，无法派单", status_to_text(&status));
            let ex_type = Some("status");
            let ex_cat = get_exception_category(ex_type);
            let log_id = add_operation_log(
                &db, &app_id, operator_id, operator_name,
                "batch_dispatch_attempt", Some(&status), Some(&status),
                None, ex_type, Some(&err_msg), None,
                Some(&batch_id), ex_cat,
            ).ok();
            let to_status = status.clone();
            let summary = build_status_summary(false, &status, &to_status, ex_cat, Some(&err_msg));
            results.push(BatchResultItem {
                id: app_id.clone(),
                application_no: app_no.clone(),
                success: false,
                error_type: Some("status".to_string()),
                error_message: Some(err_msg),
                log_id,
                batch_id: Some(batch_id.clone()),
                from_status: Some(status.clone()),
                to_status: Some(to_status),
                status_summary: Some(summary),
            });
            continue;
        }

        if is_overdue == 1 {
            let err_msg = "时限问题：逾期单据不能批量派单，请单独处理";
            let ex_type = Some("deadline");
            let ex_cat = get_exception_category(ex_type);
            let log_id = add_operation_log(
                &db, &app_id, operator_id, operator_name,
                "batch_dispatch_attempt", Some(&status), Some(&status),
                None, ex_type, Some(err_msg), None,
                Some(&batch_id), ex_cat,
            ).ok();
            let to_status = status.clone();
            let summary = build_status_summary(false, &status, &to_status, ex_cat, Some(err_msg));
            results.push(BatchResultItem {
                id: app_id.clone(),
                application_no: app_no.clone(),
                success: false,
                error_type: Some("deadline".to_string()),
                error_message: Some(err_msg.to_string()),
                log_id,
                batch_id: Some(batch_id.clone()),
                from_status: Some(status.clone()),
                to_status: Some(to_status),
                status_summary: Some(summary),
            });
            continue;
        }

        match db.execute(
            "UPDATE meter_replacement_applications SET status = 'under_construction', construction_team = ?1, updated_at = ?2 WHERE id = ?3",
            params![team, now, app_id],
        ) {
            Ok(_) => {
                let from_s = "accepted";
                let to_s = "under_construction";
                let log_id = add_operation_log(
                    &db, &app_id, operator_id, operator_name,
                    "batch_dispatch", Some(from_s), Some(to_s),
                    None, None, None, None,
                    Some(&batch_id), None,
                ).ok();
                let summary = build_status_summary(true, from_s, to_s, None, None);
                results.push(BatchResultItem {
                    id: app_id,
                    application_no: app_no,
                    success: true,
                    error_type: None,
                    error_message: None,
                    log_id,
                    batch_id: Some(batch_id.clone()),
                    from_status: Some(from_s.to_string()),
                    to_status: Some(to_s.to_string()),
                    status_summary: Some(summary),
                });
            }
            Err(e) => {
                let err_msg = e.to_string();
                let ex_type = Some("other");
                let ex_cat = get_exception_category(ex_type);
                let log_id = add_operation_log(
                    &db, &app_id, operator_id, operator_name,
                    "batch_dispatch_attempt", Some(&status), Some(&status),
                    None, ex_type, Some(&err_msg), None,
                    Some(&batch_id), ex_cat,
                ).ok();
                let to_status = status.clone();
                let summary = build_status_summary(false, &status, &to_status, ex_cat, Some(&err_msg));
                results.push(BatchResultItem {
                    id: app_id,
                    application_no: app_no,
                    success: false,
                    error_type: Some("other".to_string()),
                    error_message: Some(err_msg),
                    log_id,
                    batch_id: Some(batch_id.clone()),
                    from_status: Some(status),
                    to_status: Some(to_status),
                    status_summary: Some(summary),
                });
            }
        }
    }

    let success_count = results.iter().filter(|r| r.success).count();
    let failed_count = results.iter().filter(|r| !r.success).count();

    Ok(HttpResponse::Ok().json(ApiResponse {
        success: true,
        message: format!("批量派单完成：成功{}条，失败{}条", success_count, failed_count),
        data: Some(BatchActionResponse {
            total: results.len(),
            success_count,
            failed_count,
            results,
        }),
        exception_type: None,
    }))
}

#[post("/applications/batch-complete-construction")]
pub async fn batch_complete_construction(
    user: AuthenticatedUser,
    state: web::Data<AppState>,
    req: web::Json<BatchActionRequest>,
) -> Result<HttpResponse, Error> {
    let batch_id = Uuid::new_v4().to_string();
    println!("Batch ID: {}", batch_id);

    let db = state.db.lock().unwrap();
    let operator_id = &user.user_id;
    let operator_name = &user.real_name;

    if let Err(err_msg) = check_permission(&user, "batch_finish_construction") {
        let ex_cat = get_exception_category(Some("permission"));
        for id in &req.ids {
            add_operation_log(
                &db, id, operator_id, operator_name,
                "batch_finish_construction_attempt", None, None,
                None, Some("permission"), Some(&err_msg), None,
                Some(&batch_id), ex_cat,
            ).ok();
        }
        return Ok(build_error_response(&err_msg, Some("permission")));
    }
    
    let mut results: Vec<BatchResultItem> = Vec::new();
    let now = Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();

    for id in &req.ids {
        let app_result = db.query_row(
            "SELECT id, application_no, status, is_overdue FROM meter_replacement_applications WHERE id = ?1",
            params![id],
            |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, i32>(3)?,
                ))
            },
        );

        let (app_id, app_no, status, is_overdue) = match app_result {
            Ok(a) => a,
            Err(_) => {
                let err_msg = "申请不存在";
                let ex_type = Some("status");
                let ex_cat = get_exception_category(ex_type);
                let log_id = add_operation_log(
                    &db, id, operator_id, operator_name,
                    "batch_finish_construction_attempt", None, None,
                    None, ex_type, Some(err_msg), None,
                    Some(&batch_id), ex_cat,
                ).ok();
                let from_status = "unknown".to_string();
                let to_status = from_status.clone();
                let summary = build_status_summary(false, &from_status, &to_status, ex_cat, Some(err_msg));
                results.push(BatchResultItem {
                    id: id.clone(),
                    application_no: "未知".to_string(),
                    success: false,
                    error_type: Some("status".to_string()),
                    error_message: Some(err_msg.to_string()),
                    log_id,
                    batch_id: Some(batch_id.clone()),
                    from_status: Some(from_status),
                    to_status: Some(to_status),
                    status_summary: Some(summary),
                });
                continue;
            }
        };

        if status != "under_construction" {
            let err_msg = format!("状态异常：状态为{}，无法完成施工", status_to_text(&status));
            let ex_type = Some("status");
            let ex_cat = get_exception_category(ex_type);
            let log_id = add_operation_log(
                &db, &app_id, operator_id, operator_name,
                "batch_finish_construction_attempt", Some(&status), Some(&status),
                None, ex_type, Some(&err_msg), None,
                Some(&batch_id), ex_cat,
            ).ok();
            let to_status = status.clone();
            let summary = build_status_summary(false, &status, &to_status, ex_cat, Some(&err_msg));
            results.push(BatchResultItem {
                id: app_id.clone(),
                application_no: app_no.clone(),
                success: false,
                error_type: Some("status".to_string()),
                error_message: Some(err_msg),
                log_id,
                batch_id: Some(batch_id.clone()),
                from_status: Some(status.clone()),
                to_status: Some(to_status),
                status_summary: Some(summary),
            });
            continue;
        }

        if is_overdue == 1 {
            let err_msg = "时限问题：逾期单据不能批量完工，请单独处理";
            let ex_type = Some("deadline");
            let ex_cat = get_exception_category(ex_type);
            let log_id = add_operation_log(
                &db, &app_id, operator_id, operator_name,
                "batch_finish_construction_attempt", Some(&status), Some(&status),
                None, ex_type, Some(err_msg), None,
                Some(&batch_id), ex_cat,
            ).ok();
            let to_status = status.clone();
            let summary = build_status_summary(false, &status, &to_status, ex_cat, Some(err_msg));
            results.push(BatchResultItem {
                id: app_id.clone(),
                application_no: app_no.clone(),
                success: false,
                error_type: Some("deadline".to_string()),
                error_message: Some(err_msg.to_string()),
                log_id,
                batch_id: Some(batch_id.clone()),
                from_status: Some(status.clone()),
                to_status: Some(to_status),
                status_summary: Some(summary),
            });
            continue;
        }

        match db.execute(
            "UPDATE meter_replacement_applications SET status = 'pending_inspection', construction_finish_at = ?1, updated_at = ?2 WHERE id = ?3",
            params![now, now, app_id],
        ) {
            Ok(_) => {
                let from_s = "under_construction";
                let to_s = "pending_inspection";
                let log_id = add_operation_log(
                    &db, &app_id, operator_id, operator_name,
                    "batch_finish_construction", Some(from_s), Some(to_s),
                    None, None, None, None,
                    Some(&batch_id), None,
                ).ok();
                let summary = build_status_summary(true, from_s, to_s, None, None);
                results.push(BatchResultItem {
                    id: app_id,
                    application_no: app_no,
                    success: true,
                    error_type: None,
                    error_message: None,
                    log_id,
                    batch_id: Some(batch_id.clone()),
                    from_status: Some(from_s.to_string()),
                    to_status: Some(to_s.to_string()),
                    status_summary: Some(summary),
                });
            }
            Err(e) => {
                let err_msg = e.to_string();
                let ex_type = Some("other");
                let ex_cat = get_exception_category(ex_type);
                let log_id = add_operation_log(
                    &db, &app_id, operator_id, operator_name,
                    "batch_finish_construction_attempt", Some(&status), Some(&status),
                    None, ex_type, Some(&err_msg), None,
                    Some(&batch_id), ex_cat,
                ).ok();
                let to_status = status.clone();
                let summary = build_status_summary(false, &status, &to_status, ex_cat, Some(&err_msg));
                results.push(BatchResultItem {
                    id: app_id,
                    application_no: app_no,
                    success: false,
                    error_type: Some("other".to_string()),
                    error_message: Some(err_msg),
                    log_id,
                    batch_id: Some(batch_id.clone()),
                    from_status: Some(status),
                    to_status: Some(to_status),
                    status_summary: Some(summary),
                });
            }
        }
    }

    let success_count = results.iter().filter(|r| r.success).count();
    let failed_count = results.iter().filter(|r| !r.success).count();

    Ok(HttpResponse::Ok().json(ApiResponse {
        success: true,
        message: format!("批量完工完成：成功{}条，失败{}条", success_count, failed_count),
        data: Some(BatchActionResponse {
            total: results.len(),
            success_count,
            failed_count,
            results,
        }),
        exception_type: None,
    }))
}
