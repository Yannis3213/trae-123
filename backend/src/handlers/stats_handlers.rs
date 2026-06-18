use actix_web::{web, HttpResponse, Responder, get, Error};
use crate::AppState;
use crate::models::*;
use crate::middleware::auth::{AuthenticatedUser, check_permission};
use rusqlite::params;
use uuid::Uuid;

#[get("/statistics")]
pub async fn get_statistics(
    _user: AuthenticatedUser,
    state: web::Data<AppState>,
) -> Result<HttpResponse, Error> {
    let db = state.db.lock().unwrap();
    
    let total: i64 = db.query_row("SELECT COUNT(*) FROM meter_replacement_applications", [], |row| row.get(0)).unwrap_or(0);
    let pending_accept: i64 = db.query_row("SELECT COUNT(*) FROM meter_replacement_applications WHERE status = 'pending_accept'", [], |row| row.get(0)).unwrap_or(0);
    let accepted: i64 = db.query_row("SELECT COUNT(*) FROM meter_replacement_applications WHERE status = 'accepted'", [], |row| row.get(0)).unwrap_or(0);
    let under_construction: i64 = db.query_row("SELECT COUNT(*) FROM meter_replacement_applications WHERE status = 'under_construction'", [], |row| row.get(0)).unwrap_or(0);
    let pending_inspection: i64 = db.query_row("SELECT COUNT(*) FROM meter_replacement_applications WHERE status = 'pending_inspection'", [], |row| row.get(0)).unwrap_or(0);
    let completed: i64 = db.query_row("SELECT COUNT(*) FROM meter_replacement_applications WHERE status = 'completed'", [], |row| row.get(0)).unwrap_or(0);
    let overdue: i64 = db.query_row("SELECT COUNT(*) FROM meter_replacement_applications WHERE is_overdue = 1", [], |row| row.get(0)).unwrap_or(0);
    let urgent: i64 = db.query_row("SELECT COUNT(*) FROM meter_replacement_applications WHERE priority = 'urgent'", [], |row| row.get(0)).unwrap_or(0);

    Ok(HttpResponse::Ok().json(ApiResponse {
        success: true,
        message: "获取成功".to_string(),
        data: Some(StatisticsData {
            total,
            pending_accept,
            accepted,
            under_construction,
            pending_inspection,
            completed,
            overdue,
            urgent,
        }),
        exception_type: None,
    }))
}

#[get("/notifications")]
pub async fn get_notifications(
    _user: AuthenticatedUser,
    state: web::Data<AppState>,
) -> Result<HttpResponse, Error> {
    let db = state.db.lock().unwrap();
    
    let mut stmt = db.prepare(
        "SELECT id, user_id, title, content, is_read, related_application_id, created_at
         FROM notifications ORDER BY created_at DESC LIMIT 20"
    ).unwrap();

    let notifications: Vec<Notification> = stmt
        .query_map([], |row| {
            Ok(Notification {
                id: row.get(0)?,
                user_id: row.get(1)?,
                title: row.get(2)?,
                content: row.get(3)?,
                is_read: row.get(4)?,
                related_application_id: row.get(5)?,
                created_at: row.get(6)?,
            })
        })
        .unwrap()
        .filter_map(Result::ok)
        .collect();

    Ok(HttpResponse::Ok().json(ApiResponse {
        success: true,
        message: "获取成功".to_string(),
        data: Some(notifications),
        exception_type: None,
    }))
}

fn add_export_operation_log(
    db: &rusqlite::Connection,
    operator_id: &str,
    operator_name: &str,
    success: bool,
    exception_type: Option<&str>,
    exception_reason: Option<&str>,
) -> Result<(), rusqlite::Error> {
    let log_id = Uuid::new_v4().to_string();
    let operation_type = if success { "export".to_string() } else { "export_attempt".to_string() };
    let remark = Some("批量导出".to_string());
    db.execute(
        "INSERT INTO operation_logs 
         (id, application_id, operator_id, operator_name, operation_type, 
          from_status, to_status, remark, exception_type, exception_reason, correction_content)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        params![
            log_id, "SYSTEM", operator_id, operator_name, operation_type,
            None::<String>, None::<String>, remark,
            exception_type.map(|s| s.to_string()),
            exception_reason.map(|s| s.to_string()),
            None::<String>
        ],
    )?;
    Ok(())
}

#[get("/export")]
pub async fn export_applications(
    user: AuthenticatedUser,
    state: web::Data<AppState>,
) -> Result<HttpResponse, Error> {
    let db = state.db.lock().unwrap();
    let operator_id = &user.user_id;
    let operator_name = &user.real_name;

    if let Err(err_msg) = check_permission(&user, "export") {
        add_export_operation_log(
            &db, operator_id, operator_name,
            false, Some("permission"), Some(&err_msg),
        ).ok();
        let body = serde_json::json!({
            "success": false,
            "message": err_msg,
            "exception_type": "permission",
            "data": null
        });
        return Ok(HttpResponse::Forbidden().json(body));
    }
    
    let mut stmt = db.prepare(
        "SELECT application_no, customer_name, customer_phone, customer_address, old_meter_no, 
                new_meter_no, meter_type, replacement_reason, status, priority, deadline, 
                is_overdue, applicant_name, accepted_by, construction_team, inspector, 
                inspection_result, created_at
         FROM meter_replacement_applications ORDER BY created_at DESC"
    ).unwrap();

    let mut csv_content = String::from("申请编号,客户姓名,客户电话,客户地址,旧表编号,新表编号,表具类型,更换原因,状态,优先级,截止日期,是否逾期,申请人,受理人,施工队,验收人,验收结果,创建时间\n");

    let rows = stmt.query_map([], |row| {
        Ok((
            row.get::<_, String>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, String>(2)?,
            row.get::<_, String>(3)?,
            row.get::<_, String>(4)?,
            row.get::<_, Option<String>>(5)?,
            row.get::<_, String>(6)?,
            row.get::<_, String>(7)?,
            row.get::<_, String>(8)?,
            row.get::<_, String>(9)?,
            row.get::<_, String>(10)?,
            row.get::<_, i32>(11)?,
            row.get::<_, String>(12)?,
            row.get::<_, Option<String>>(13)?,
            row.get::<_, Option<String>>(14)?,
            row.get::<_, Option<String>>(15)?,
            row.get::<_, Option<String>>(16)?,
            row.get::<_, String>(17)?,
        ))
    }).unwrap();

    for row_result in rows {
        if let Ok(row) = row_result {
            csv_content.push_str(&format!(
                "{},{},{},{},{},{},{},{},{},{},{},{},{},{},{},{},{},{}\n",
                row.0, row.1, row.2, row.3, row.4,
                row.5.unwrap_or_else(|| "".to_string()),
                row.6, row.7,
                status_to_text(&row.8),
                priority_to_text(&row.9),
                row.10,
                if row.11 == 1 { "是" } else { "否" },
                row.12,
                row.13.unwrap_or_else(|| "".to_string()),
                row.14.unwrap_or_else(|| "".to_string()),
                row.15.unwrap_or_else(|| "".to_string()),
                row.16.unwrap_or_else(|| "".to_string()),
                row.17,
            ));
        }
    }

    add_export_operation_log(
        &db, operator_id, operator_name,
        true, None, None,
    ).ok();

    Ok(HttpResponse::Ok()
        .content_type("text/csv; charset=utf-8")
        .append_header(("Content-Disposition", "attachment; filename=\"gas_meter_replacements.csv\""))
        .body(csv_content))
}
