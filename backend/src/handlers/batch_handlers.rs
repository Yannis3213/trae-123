use actix_web::{web, HttpResponse, Responder, post, Error};
use crate::AppState;
use crate::models::*;
use crate::middleware::auth::{AuthenticatedUser, check_permission};
use rusqlite::params;
use chrono::Utc;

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
) -> Result<(), rusqlite::Error> {
    use uuid::Uuid;
    let log_id = Uuid::new_v4().to_string();
    db.execute(
        "INSERT INTO operation_logs 
         (id, application_id, operator_id, operator_name, operation_type, 
          from_status, to_status, remark, exception_type, exception_reason, correction_content)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        params![
            log_id, application_id, operator_id, operator_name, operation_type,
            from_status, to_status, remark, exception_type, exception_reason, correction_content
        ],
    )?;
    Ok(())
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

#[post("/applications/batch-accept")]
pub async fn batch_accept(
    user: AuthenticatedUser,
    state: web::Data<AppState>,
    req: web::Json<BatchActionRequest>,
) -> Result<HttpResponse, Error> {
    let db = state.db.lock().unwrap();
    let operator_id = &user.user_id;
    let operator_name = &user.real_name;

    if let Err(err_msg) = check_permission(&user, "batch_accept") {
        for id in &req.ids {
            add_operation_log(
                &db, id, operator_id, operator_name,
                "batch_accept_attempt", None, None,
                None, Some("permission"), Some(&err_msg), None,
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
                add_operation_log(
                    &db, id, operator_id, operator_name,
                    "batch_accept_attempt", None, None,
                    None, Some("status"), Some(err_msg), None,
                ).ok();
                results.push(BatchResultItem {
                    id: id.clone(),
                    application_no: "未知".to_string(),
                    success: false,
                    error_type: Some("status".to_string()),
                    error_message: Some(err_msg.to_string()),
                });
                continue;
            }
        };

        if status != "pending_accept" {
            let err_msg = format!("状态异常：状态为{}，无法受理", status_to_text(&status));
            add_operation_log(
                &db, &app_id, operator_id, operator_name,
                "batch_accept_attempt", Some(&status), Some(&status),
                None, Some("status"), Some(&err_msg), None,
            ).ok();
            results.push(BatchResultItem {
                id: app_id.clone(),
                application_no: app_no.clone(),
                success: false,
                error_type: Some("status".to_string()),
                error_message: Some(err_msg),
            });
            continue;
        }

        if is_overdue == 1 {
            let err_msg = "时限问题：逾期单据不能批量受理，请单独处理";
            add_operation_log(
                &db, &app_id, operator_id, operator_name,
                "batch_accept_attempt", Some(&status), Some(&status),
                None, Some("deadline"), Some(err_msg), None,
            ).ok();
            results.push(BatchResultItem {
                id: app_id.clone(),
                application_no: app_no.clone(),
                success: false,
                error_type: Some("deadline".to_string()),
                error_message: Some(err_msg.to_string()),
            });
            continue;
        }

        match db.execute(
            "UPDATE meter_replacement_applications SET status = 'accepted', accepted_by = ?1, accepted_at = ?2, updated_at = ?3 WHERE id = ?4",
            params![operator_name, now, now, app_id],
        ) {
            Ok(_) => {
                add_operation_log(
                    &db, &app_id, operator_id, operator_name,
                    "batch_accept", Some("pending_accept"), Some("accepted"),
                    None, None, None, None,
                ).ok();

                results.push(BatchResultItem {
                    id: app_id,
                    application_no: app_no,
                    success: true,
                    error_type: None,
                    error_message: None,
                });
            }
            Err(e) => {
                let err_msg = e.to_string();
                add_operation_log(
                    &db, &app_id, operator_id, operator_name,
                    "batch_accept_attempt", Some(&status), Some(&status),
                    None, Some("other"), Some(&err_msg), None,
                ).ok();
                results.push(BatchResultItem {
                    id: app_id,
                    application_no: app_no,
                    success: false,
                    error_type: Some("other".to_string()),
                    error_message: Some(err_msg),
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
    let db = state.db.lock().unwrap();
    let operator_id = &user.user_id;
    let operator_name = &user.real_name;

    if let Err(err_msg) = check_permission(&user, "batch_dispatch") {
        for id in &req.ids {
            add_operation_log(
                &db, id, operator_id, operator_name,
                "batch_dispatch_attempt", None, None,
                None, Some("permission"), Some(&err_msg), None,
            ).ok();
        }
        return Ok(build_error_response(&err_msg, Some("permission")));
    }
    
    let mut results: Vec<BatchResultItem> = Vec::new();
    let now = Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();

    let team = match &req.construction_team {
        Some(t) if !t.trim().is_empty() => t.trim().to_string(),
        _ => {
            let err_msg = "材料不全：施工队不能为空";
            for id in &req.ids {
                let app_result = db.query_row(
                    "SELECT id, application_no, status FROM meter_replacement_applications WHERE id = ?1",
                    params![id],
                    |row| {
                        Ok((
                            row.get::<_, String>(0).unwrap_or_else(|_| id.clone()),
                            row.get::<_, String>(1).unwrap_or_else(|_| "未知".to_string()),
                            row.get::<_, String>(2).ok(),
                        ))
                    },
                );
                let (app_id, _, status) = app_result.unwrap_or((id.clone(), "未知".to_string(), None));
                add_operation_log(
                    &db, &app_id, operator_id, operator_name,
                    "batch_dispatch_attempt", status.as_deref(), status.as_deref(),
                    None, Some("material"), Some(err_msg), None,
                ).ok();
            }
            return Ok(HttpResponse::BadRequest().json(ApiResponse::<()> {
                success: false,
                message: err_msg.to_string(),
                data: None,
                exception_type: Some("material".to_string()),
            }));
        }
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
                add_operation_log(
                    &db, id, operator_id, operator_name,
                    "batch_dispatch_attempt", None, None,
                    None, Some("status"), Some(err_msg), None,
                ).ok();
                results.push(BatchResultItem {
                    id: id.clone(),
                    application_no: "未知".to_string(),
                    success: false,
                    error_type: Some("status".to_string()),
                    error_message: Some(err_msg.to_string()),
                });
                continue;
            }
        };

        if status != "accepted" {
            let err_msg = format!("状态异常：状态为{}，无法派单", status_to_text(&status));
            add_operation_log(
                &db, &app_id, operator_id, operator_name,
                "batch_dispatch_attempt", Some(&status), Some(&status),
                None, Some("status"), Some(&err_msg), None,
            ).ok();
            results.push(BatchResultItem {
                id: app_id.clone(),
                application_no: app_no.clone(),
                success: false,
                error_type: Some("status".to_string()),
                error_message: Some(err_msg),
            });
            continue;
        }

        if is_overdue == 1 {
            let err_msg = "时限问题：逾期单据不能批量派单，请单独处理";
            add_operation_log(
                &db, &app_id, operator_id, operator_name,
                "batch_dispatch_attempt", Some(&status), Some(&status),
                None, Some("deadline"), Some(err_msg), None,
            ).ok();
            results.push(BatchResultItem {
                id: app_id.clone(),
                application_no: app_no.clone(),
                success: false,
                error_type: Some("deadline".to_string()),
                error_message: Some(err_msg.to_string()),
            });
            continue;
        }

        match db.execute(
            "UPDATE meter_replacement_applications SET status = 'under_construction', construction_team = ?1, updated_at = ?2 WHERE id = ?3",
            params![team, now, app_id],
        ) {
            Ok(_) => {
                add_operation_log(
                    &db, &app_id, operator_id, operator_name,
                    "batch_dispatch", Some("accepted"), Some("under_construction"),
                    None, None, None, None,
                ).ok();

                results.push(BatchResultItem {
                    id: app_id,
                    application_no: app_no,
                    success: true,
                    error_type: None,
                    error_message: None,
                });
            }
            Err(e) => {
                let err_msg = e.to_string();
                add_operation_log(
                    &db, &app_id, operator_id, operator_name,
                    "batch_dispatch_attempt", Some(&status), Some(&status),
                    None, Some("other"), Some(&err_msg), None,
                ).ok();
                results.push(BatchResultItem {
                    id: app_id,
                    application_no: app_no,
                    success: false,
                    error_type: Some("other".to_string()),
                    error_message: Some(err_msg),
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
    let db = state.db.lock().unwrap();
    let operator_id = &user.user_id;
    let operator_name = &user.real_name;

    if let Err(err_msg) = check_permission(&user, "batch_finish_construction") {
        for id in &req.ids {
            add_operation_log(
                &db, id, operator_id, operator_name,
                "batch_finish_construction_attempt", None, None,
                None, Some("permission"), Some(&err_msg), None,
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
                add_operation_log(
                    &db, id, operator_id, operator_name,
                    "batch_finish_construction_attempt", None, None,
                    None, Some("status"), Some(err_msg), None,
                ).ok();
                results.push(BatchResultItem {
                    id: id.clone(),
                    application_no: "未知".to_string(),
                    success: false,
                    error_type: Some("status".to_string()),
                    error_message: Some(err_msg.to_string()),
                });
                continue;
            }
        };

        if status != "under_construction" {
            let err_msg = format!("状态异常：状态为{}，无法完成施工", status_to_text(&status));
            add_operation_log(
                &db, &app_id, operator_id, operator_name,
                "batch_finish_construction_attempt", Some(&status), Some(&status),
                None, Some("status"), Some(&err_msg), None,
            ).ok();
            results.push(BatchResultItem {
                id: app_id.clone(),
                application_no: app_no.clone(),
                success: false,
                error_type: Some("status".to_string()),
                error_message: Some(err_msg),
            });
            continue;
        }

        if is_overdue == 1 {
            let err_msg = "时限问题：逾期单据不能批量完工，请单独处理";
            add_operation_log(
                &db, &app_id, operator_id, operator_name,
                "batch_finish_construction_attempt", Some(&status), Some(&status),
                None, Some("deadline"), Some(err_msg), None,
            ).ok();
            results.push(BatchResultItem {
                id: app_id.clone(),
                application_no: app_no.clone(),
                success: false,
                error_type: Some("deadline".to_string()),
                error_message: Some(err_msg.to_string()),
            });
            continue;
        }

        match db.execute(
            "UPDATE meter_replacement_applications SET status = 'pending_inspection', construction_finish_at = ?1, updated_at = ?2 WHERE id = ?3",
            params![now, now, app_id],
        ) {
            Ok(_) => {
                add_operation_log(
                    &db, &app_id, operator_id, operator_name,
                    "batch_finish_construction", Some("under_construction"), Some("pending_inspection"),
                    None, None, None, None,
                ).ok();

                results.push(BatchResultItem {
                    id: app_id,
                    application_no: app_no,
                    success: true,
                    error_type: None,
                    error_message: None,
                });
            }
            Err(e) => {
                let err_msg = e.to_string();
                add_operation_log(
                    &db, &app_id, operator_id, operator_name,
                    "batch_finish_construction_attempt", Some(&status), Some(&status),
                    None, Some("other"), Some(&err_msg), None,
                ).ok();
                results.push(BatchResultItem {
                    id: app_id,
                    application_no: app_no,
                    success: false,
                    error_type: Some("other".to_string()),
                    error_message: Some(err_msg),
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
