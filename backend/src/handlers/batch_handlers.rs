use actix_web::{web, HttpResponse, Responder, post, get};
use crate::AppState;
use crate::models::*;
use rusqlite::params;
use chrono::Utc;

fn row_to_application(row: &rusqlite::Row) -> rusqlite::Result<MeterReplacementApplication> {
    Ok(MeterReplacementApplication {
        id: row.get(0)?,
        application_no: row.get(1)?,
        customer_name: row.get(2)?,
        customer_phone: row.get(3)?,
        customer_address: row.get(4)?,
        old_meter_no: row.get(5)?,
        new_meter_no: row.get(6)?,
        meter_type: row.get(7)?,
        replacement_reason: row.get(8)?,
        status: row.get(9)?,
        priority: row.get(10)?,
        deadline: row.get(11)?,
        is_overdue: row.get(12)?,
        applicant_id: row.get(13)?,
        applicant_name: row.get(14)?,
        accepted_by: row.get(15)?,
        accepted_at: row.get(16)?,
        construction_team: row.get(17)?,
        construction_start_at: row.get(18)?,
        construction_finish_at: row.get(19)?,
        inspector: row.get(20)?,
        inspected_at: row.get(21)?,
        inspection_result: row.get(22)?,
        remark: row.get(23)?,
        created_at: row.get(24)?,
        updated_at: row.get(25)?,
    })
}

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

#[post("/applications/batch-accept")]
pub async fn batch_accept(
    state: web::Data<AppState>,
    req: web::Json<BatchActionRequest>,
) -> impl Responder {
    let db = state.db.lock().unwrap();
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
                results.push(BatchResultItem {
                    id: id.clone(),
                    application_no: "未知".to_string(),
                    success: false,
                    error_type: Some("status".to_string()),
                    error_message: Some("申请不存在".to_string()),
                });
                continue;
            }
        };

        if status != "pending_accept" {
            results.push(BatchResultItem {
                id: app_id.clone(),
                application_no: app_no.clone(),
                success: false,
                error_type: Some("status".to_string()),
                error_message: Some(format!("状态为{}，无法受理", status_to_text(&status))),
            });
            continue;
        }

        if is_overdue == 1 {
            results.push(BatchResultItem {
                id: app_id.clone(),
                application_no: app_no.clone(),
                success: false,
                error_type: Some("deadline".to_string()),
                error_message: Some("逾期单据不能批量受理，请单独处理".to_string()),
            });
            continue;
        }

        match db.execute(
            "UPDATE meter_replacement_applications SET status = 'accepted', accepted_by = ?1, accepted_at = ?2, updated_at = ?3 WHERE id = ?4",
            params![req.operator_name, now, now, app_id],
        ) {
            Ok(_) => {
                add_operation_log(
                    &db,
                    &app_id,
                    &req.operator_id,
                    &req.operator_name,
                    "batch_accept",
                    Some("pending_accept"),
                    Some("accepted"),
                    None,
                    None, None, None,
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
                results.push(BatchResultItem {
                    id: app_id,
                    application_no: app_no,
                    success: false,
                    error_type: Some("other".to_string()),
                    error_message: Some(e.to_string()),
                });
            }
        }
    }

    let success_count = results.iter().filter(|r| r.success).count();
    let failed_count = results.iter().filter(|r| !r.success).count();

    HttpResponse::Ok().json(ApiResponse {
        success: true,
        message: format!("批量受理完成：成功{}条，失败{}条", success_count, failed_count),
        data: Some(BatchActionResponse {
            total: results.len(),
            success_count,
            failed_count,
            results,
        }),
    })
}

#[post("/applications/batch-dispatch")]
pub async fn batch_dispatch(
    state: web::Data<AppState>,
    req: web::Json<BatchActionRequest>,
) -> impl Responder {
    let db = state.db.lock().unwrap();
    let mut results: Vec<BatchResultItem> = Vec::new();
    let now = Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();

    let team = match &req.construction_team {
        Some(t) if !t.is_empty() => t.clone(),
        _ => {
            return HttpResponse::BadRequest().json(ApiResponse::<()> {
                success: false,
                message: "材料不全：施工队不能为空".to_string(),
                data: None,
            });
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
                results.push(BatchResultItem {
                    id: id.clone(),
                    application_no: "未知".to_string(),
                    success: false,
                    error_type: Some("status".to_string()),
                    error_message: Some("申请不存在".to_string()),
                });
                continue;
            }
        };

        if status != "accepted" {
            results.push(BatchResultItem {
                id: app_id.clone(),
                application_no: app_no.clone(),
                success: false,
                error_type: Some("status".to_string()),
                error_message: Some(format!("状态为{}，无法派单", status_to_text(&status))),
            });
            continue;
        }

        if is_overdue == 1 {
            results.push(BatchResultItem {
                id: app_id.clone(),
                application_no: app_no.clone(),
                success: false,
                error_type: Some("deadline".to_string()),
                error_message: Some("逾期单据不能批量派单，请单独处理".to_string()),
            });
            continue;
        }

        match db.execute(
            "UPDATE meter_replacement_applications SET status = 'under_construction', construction_team = ?1, updated_at = ?2 WHERE id = ?3",
            params![team, now, app_id],
        ) {
            Ok(_) => {
                add_operation_log(
                    &db,
                    &app_id,
                    &req.operator_id,
                    &req.operator_name,
                    "batch_dispatch",
                    Some("accepted"),
                    Some("under_construction"),
                    None,
                    None, None, None,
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
                results.push(BatchResultItem {
                    id: app_id,
                    application_no: app_no,
                    success: false,
                    error_type: Some("other".to_string()),
                    error_message: Some(e.to_string()),
                });
            }
        }
    }

    let success_count = results.iter().filter(|r| r.success).count();
    let failed_count = results.iter().filter(|r| !r.success).count();

    HttpResponse::Ok().json(ApiResponse {
        success: true,
        message: format!("批量派单完成：成功{}条，失败{}条", success_count, failed_count),
        data: Some(BatchActionResponse {
            total: results.len(),
            success_count,
            failed_count,
            results,
        }),
    })
}

#[post("/applications/batch-complete-construction")]
pub async fn batch_complete_construction(
    state: web::Data<AppState>,
    req: web::Json<BatchActionRequest>,
) -> impl Responder {
    let db = state.db.lock().unwrap();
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
                results.push(BatchResultItem {
                    id: id.clone(),
                    application_no: "未知".to_string(),
                    success: false,
                    error_type: Some("status".to_string()),
                    error_message: Some("申请不存在".to_string()),
                });
                continue;
            }
        };

        if status != "under_construction" {
            results.push(BatchResultItem {
                id: app_id.clone(),
                application_no: app_no.clone(),
                success: false,
                error_type: Some("status".to_string()),
                error_message: Some(format!("状态为{}，无法完成施工", status_to_text(&status))),
            });
            continue;
        }

        if is_overdue == 1 {
            results.push(BatchResultItem {
                id: app_id.clone(),
                application_no: app_no.clone(),
                success: false,
                error_type: Some("deadline".to_string()),
                error_message: Some("逾期单据不能批量完成施工，请单独处理".to_string()),
            });
            continue;
        }

        match db.execute(
            "UPDATE meter_replacement_applications SET status = 'pending_inspection', construction_finish_at = ?1, updated_at = ?2 WHERE id = ?3",
            params![now, now, app_id],
        ) {
            Ok(_) => {
                add_operation_log(
                    &db,
                    &app_id,
                    &req.operator_id,
                    &req.operator_name,
                    "batch_finish_construction",
                    Some("under_construction"),
                    Some("pending_inspection"),
                    None,
                    None, None, None,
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
                results.push(BatchResultItem {
                    id: app_id,
                    application_no: app_no,
                    success: false,
                    error_type: Some("other".to_string()),
                    error_message: Some(e.to_string()),
                });
            }
        }
    }

    let success_count = results.iter().filter(|r| r.success).count();
    let failed_count = results.iter().filter(|r| !r.success).count();

    HttpResponse::Ok().json(ApiResponse {
        success: true,
        message: format!("批量完工完成：成功{}条，失败{}条", success_count, failed_count),
        data: Some(BatchActionResponse {
            total: results.len(),
            success_count,
            failed_count,
            results,
        }),
    })
}
