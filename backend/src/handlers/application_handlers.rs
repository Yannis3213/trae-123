use actix_web::{web, HttpResponse, Responder, get, post, put, delete};
use crate::AppState;
use crate::models::*;
use rusqlite::params;
use uuid::Uuid;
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

#[get("/applications")]
pub async fn get_applications(
    state: web::Data<AppState>,
    query: web::Query<ApplicationQueryParams>,
) -> impl Responder {
    let db = state.db.lock().unwrap();
    
    let page = query.page.unwrap_or(1);
    let page_size = query.page_size.unwrap_or(20);
    let offset = (page - 1) * page_size;

    let mut conditions: Vec<String> = Vec::new();
    let mut params_vec: Vec<String> = Vec::new();

    if let Some(status) = &query.status {
        if !status.is_empty() {
            conditions.push("status = ?".to_string());
            params_vec.push(status.clone());
        }
    }
    if let Some(priority) = &query.priority {
        if !priority.is_empty() {
            conditions.push("priority = ?".to_string());
            params_vec.push(priority.clone());
        }
    }
    if let Some(keyword) = &query.keyword {
        if !keyword.is_empty() {
            conditions.push("(customer_name LIKE ? OR customer_phone LIKE ? OR application_no LIKE ? OR customer_address LIKE ?)".to_string());
            let kw = format!("%{}%", keyword);
            params_vec.push(kw.clone());
            params_vec.push(kw.clone());
            params_vec.push(kw.clone());
            params_vec.push(kw);
        }
    }
    if let Some(is_overdue) = &query.is_overdue {
        if !is_overdue.is_empty() {
            conditions.push("is_overdue = ?".to_string());
            params_vec.push(is_overdue.clone());
        }
    }

    let where_clause = if conditions.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", conditions.join(" AND "))
    };

    let count_sql = format!("SELECT COUNT(*) FROM meter_replacement_applications {}", where_clause);
    let total: i64 = db.query_row(&count_sql, rusqlite::params_from_iter(params_vec.iter()), |row| row.get(0)).unwrap_or(0);

    let sql = format!(
        "SELECT id, application_no, customer_name, customer_phone, customer_address, old_meter_no, new_meter_no,
                meter_type, replacement_reason, status, priority, deadline, is_overdue,
                applicant_id, applicant_name, accepted_by, accepted_at, construction_team,
                construction_start_at, construction_finish_at, inspector, inspected_at, inspection_result,
                remark, created_at, updated_at
         FROM meter_replacement_applications {} ORDER BY is_overdue DESC, priority DESC, deadline ASC, created_at DESC LIMIT ? OFFSET ?",
        where_clause
    );

    let mut stmt = db.prepare(&sql).unwrap();
    let mut params_all = params_vec.clone();
    params_all.push(page_size.to_string());
    params_all.push(offset.to_string());

    let applications: Vec<MeterReplacementApplication> = stmt
        .query_map(rusqlite::params_from_iter(params_all.iter()), row_to_application)
        .unwrap()
        .filter_map(Result::ok)
        .collect();

    HttpResponse::Ok().json(ApiResponse {
        success: true,
        message: "获取成功".to_string(),
        data: Some(ListResponse {
            items: applications,
            total,
            page,
            page_size,
        }),
    })
}

#[get("/applications/{id}")]
pub async fn get_application_detail(
    state: web::Data<AppState>,
    id: web::Path<String>,
) -> impl Responder {
    let db = state.db.lock().unwrap();
    
    let result = db.query_row(
        "SELECT id, application_no, customer_name, customer_phone, customer_address, old_meter_no, new_meter_no,
                meter_type, replacement_reason, status, priority, deadline, is_overdue,
                applicant_id, applicant_name, accepted_by, accepted_at, construction_team,
                construction_start_at, construction_finish_at, inspector, inspected_at, inspection_result,
                remark, created_at, updated_at
         FROM meter_replacement_applications WHERE id = ?1",
        params![id.into_inner()],
        row_to_application,
    );

    match result {
        Ok(app) => HttpResponse::Ok().json(ApiResponse {
            success: true,
            message: "获取成功".to_string(),
            data: Some(app),
        }),
        Err(_) => HttpResponse::NotFound().json(ApiResponse::<()> {
            success: false,
            message: "申请不存在".to_string(),
            data: None,
        }),
    }
}

#[get("/applications/{id}/logs")]
pub async fn get_application_logs(
    state: web::Data<AppState>,
    id: web::Path<String>,
) -> impl Responder {
    let db = state.db.lock().unwrap();
    
    let mut stmt = db.prepare(
        "SELECT id, application_id, operator_id, operator_name, operation_type, 
                from_status, to_status, remark, exception_type, exception_reason, 
                correction_content, created_at
         FROM operation_logs WHERE application_id = ?1 ORDER BY created_at DESC"
    ).unwrap();

    let logs: Vec<OperationLog> = stmt
        .query_map(params![id.into_inner()], |row| {
            Ok(OperationLog {
                id: row.get(0)?,
                application_id: row.get(1)?,
                operator_id: row.get(2)?,
                operator_name: row.get(3)?,
                operation_type: row.get(4)?,
                from_status: row.get(5)?,
                to_status: row.get(6)?,
                remark: row.get(7)?,
                exception_type: row.get(8)?,
                exception_reason: row.get(9)?,
                correction_content: row.get(10)?,
                created_at: row.get(11)?,
            })
        })
        .unwrap()
        .filter_map(Result::ok)
        .collect();

    HttpResponse::Ok().json(ApiResponse {
        success: true,
        message: "获取成功".to_string(),
        data: Some(logs),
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

#[put("/applications/{id}/accept")]
pub async fn accept_application(
    state: web::Data<AppState>,
    id: web::Path<String>,
    req: web::Json<AcceptApplicationRequest>,
) -> impl Responder {
    let app_id = id.into_inner();
    let db = state.db.lock().unwrap();
    
    let current: Result<MeterReplacementApplication, _> = db.query_row(
        "SELECT id, application_no, customer_name, customer_phone, customer_address, old_meter_no, new_meter_no,
                meter_type, replacement_reason, status, priority, deadline, is_overdue,
                applicant_id, applicant_name, accepted_by, accepted_at, construction_team,
                construction_start_at, construction_finish_at, inspector, inspected_at, inspection_result,
                remark, created_at, updated_at
         FROM meter_replacement_applications WHERE id = ?1",
        params![app_id],
        row_to_application,
    );

    let app = match current {
        Ok(a) => a,
        Err(_) => {
            return HttpResponse::NotFound().json(ApiResponse::<()> {
                success: false,
                message: "申请不存在".to_string(),
                data: None,
            });
        }
    };

    if app.status != "pending_accept" {
        return HttpResponse::BadRequest().json(ApiResponse::<()> {
            success: false,
            message: format!("状态异常：当前状态为{}，无法受理", status_to_text(&app.status)),
            data: None,
        });
    }

    let now = Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();
    
    db.execute(
        "UPDATE meter_replacement_applications SET status = 'accepted', accepted_by = ?1, accepted_at = ?2, updated_at = ?3 WHERE id = ?4",
        params![req.operator_name, now, now, app_id],
    ).unwrap();

    add_operation_log(
        &db,
        &app_id,
        &req.operator_id,
        &req.operator_name,
        "accept",
        Some("pending_accept"),
        Some("accepted"),
        req.remark.as_deref(),
        None, None, None,
    ).unwrap();

    HttpResponse::Ok().json(ApiResponse::<()> {
        success: true,
        message: "受理成功".to_string(),
        data: None,
    })
}

#[put("/applications/{id}/dispatch")]
pub async fn dispatch_construction(
    state: web::Data<AppState>,
    id: web::Path<String>,
    req: web::Json<DispatchConstructionRequest>,
) -> impl Responder {
    let app_id = id.into_inner();
    let db = state.db.lock().unwrap();
    
    let current = db.query_row(
        "SELECT id, application_no, customer_name, customer_phone, customer_address, old_meter_no, new_meter_no,
                meter_type, replacement_reason, status, priority, deadline, is_overdue,
                applicant_id, applicant_name, accepted_by, accepted_at, construction_team,
                construction_start_at, construction_finish_at, inspector, inspected_at, inspection_result,
                remark, created_at, updated_at
         FROM meter_replacement_applications WHERE id = ?1",
        params![app_id],
        row_to_application,
    );

    let app = match current {
        Ok(a) => a,
        Err(_) => {
            return HttpResponse::NotFound().json(ApiResponse::<()> {
                success: false,
                message: "申请不存在".to_string(),
                data: None,
            });
        }
    };

    if app.status != "accepted" {
        return HttpResponse::BadRequest().json(ApiResponse::<()> {
            success: false,
            message: format!("状态异常：当前状态为{}，无法派单", status_to_text(&app.status)),
            data: None,
        });
    }

    let now = Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();
    
    db.execute(
        "UPDATE meter_replacement_applications SET status = 'under_construction', construction_team = ?1, new_meter_no = ?2, updated_at = ?3 WHERE id = ?4",
        params![req.construction_team, req.new_meter_no, now, app_id],
    ).unwrap();

    add_operation_log(
        &db,
        &app_id,
        &req.operator_id,
        &req.operator_name,
        "dispatch",
        Some("accepted"),
        Some("under_construction"),
        req.remark.as_deref(),
        None, None, None,
    ).unwrap();

    HttpResponse::Ok().json(ApiResponse::<()> {
        success: true,
        message: "派单成功".to_string(),
        data: None,
    })
}

#[put("/applications/{id}/start-construction")]
pub async fn start_construction(
    state: web::Data<AppState>,
    id: web::Path<String>,
    req: web::Json<StartConstructionRequest>,
) -> impl Responder {
    let app_id = id.into_inner();
    let db = state.db.lock().unwrap();
    
    let current = db.query_row(
        "SELECT id, application_no, customer_name, customer_phone, customer_address, old_meter_no, new_meter_no,
                meter_type, replacement_reason, status, priority, deadline, is_overdue,
                applicant_id, applicant_name, accepted_by, accepted_at, construction_team,
                construction_start_at, construction_finish_at, inspector, inspected_at, inspection_result,
                remark, created_at, updated_at
         FROM meter_replacement_applications WHERE id = ?1",
        params![app_id],
        row_to_application,
    );

    let app = match current {
        Ok(a) => a,
        Err(_) => {
            return HttpResponse::NotFound().json(ApiResponse::<()> {
                success: false,
                message: "申请不存在".to_string(),
                data: None,
            });
        }
    };

    if app.status != "under_construction" {
        return HttpResponse::BadRequest().json(ApiResponse::<()> {
            success: false,
            message: format!("状态异常：当前状态为{}，无法开始施工", status_to_text(&app.status)),
            data: None,
        });
    }

    let now = Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();
    
    db.execute(
        "UPDATE meter_replacement_applications SET construction_start_at = ?1, updated_at = ?2 WHERE id = ?3",
        params![now, now, app_id],
    ).unwrap();

    add_operation_log(
        &db,
        &app_id,
        &req.operator_id,
        &req.operator_name,
        "start_construction",
        Some("under_construction"),
        Some("under_construction"),
        req.remark.as_deref(),
        None, None, None,
    ).unwrap();

    HttpResponse::Ok().json(ApiResponse::<()> {
        success: true,
        message: "施工开始".to_string(),
        data: None,
    })
}

#[put("/applications/{id}/finish-construction")]
pub async fn finish_construction(
    state: web::Data<AppState>,
    id: web::Path<String>,
    req: web::Json<FinishConstructionRequest>,
) -> impl Responder {
    let app_id = id.into_inner();
    let db = state.db.lock().unwrap();
    
    let current = db.query_row(
        "SELECT id, application_no, customer_name, customer_phone, customer_address, old_meter_no, new_meter_no,
                meter_type, replacement_reason, status, priority, deadline, is_overdue,
                applicant_id, applicant_name, accepted_by, accepted_at, construction_team,
                construction_start_at, construction_finish_at, inspector, inspected_at, inspection_result,
                remark, created_at, updated_at
         FROM meter_replacement_applications WHERE id = ?1",
        params![app_id],
        row_to_application,
    );

    let app = match current {
        Ok(a) => a,
        Err(_) => {
            return HttpResponse::NotFound().json(ApiResponse::<()> {
                success: false,
                message: "申请不存在".to_string(),
                data: None,
            });
        }
    };

    if app.status != "under_construction" {
        return HttpResponse::BadRequest().json(ApiResponse::<()> {
            success: false,
            message: format!("状态异常：当前状态为{}，无法完成施工", status_to_text(&app.status)),
            data: None,
        });
    }

    let now = Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();
    
    db.execute(
        "UPDATE meter_replacement_applications SET status = 'pending_inspection', construction_finish_at = ?1, new_meter_no = COALESCE(?2, new_meter_no), updated_at = ?3 WHERE id = ?4",
        params![now, req.new_meter_no, now, app_id],
    ).unwrap();

    add_operation_log(
        &db,
        &app_id,
        &req.operator_id,
        &req.operator_name,
        "finish_construction",
        Some("under_construction"),
        Some("pending_inspection"),
        req.remark.as_deref(),
        None, None, None,
    ).unwrap();

    HttpResponse::Ok().json(ApiResponse::<()> {
        success: true,
        message: "施工完成，等待验收".to_string(),
        data: None,
    })
}

#[put("/applications/{id}/inspect")]
pub async fn inspect_application(
    state: web::Data<AppState>,
    id: web::Path<String>,
    req: web::Json<InspectRequest>,
) -> impl Responder {
    let app_id = id.into_inner();
    let db = state.db.lock().unwrap();
    
    let current = db.query_row(
        "SELECT id, application_no, customer_name, customer_phone, customer_address, old_meter_no, new_meter_no,
                meter_type, replacement_reason, status, priority, deadline, is_overdue,
                applicant_id, applicant_name, accepted_by, accepted_at, construction_team,
                construction_start_at, construction_finish_at, inspector, inspected_at, inspection_result,
                remark, created_at, updated_at
         FROM meter_replacement_applications WHERE id = ?1",
        params![app_id],
        row_to_application,
    );

    let app = match current {
        Ok(a) => a,
        Err(_) => {
            return HttpResponse::NotFound().json(ApiResponse::<()> {
                success: false,
                message: "申请不存在".to_string(),
                data: None,
            });
        }
    };

    if app.status != "pending_inspection" {
        return HttpResponse::BadRequest().json(ApiResponse::<()> {
            success: false,
            message: format!("状态异常：当前状态为{}，无法验收", status_to_text(&app.status)),
            data: None,
        });
    }

    let now = Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();
    let (new_status, result) = if req.result == "pass" {
        ("completed", "合格")
    } else if req.result == "fail" {
        ("under_construction", "不合格")
    } else {
        return HttpResponse::BadRequest().json(ApiResponse::<()> {
            success: false,
            message: "无效的验收结果".to_string(),
            data: None,
        });
    };

    db.execute(
        "UPDATE meter_replacement_applications SET status = ?1, inspector = ?2, inspected_at = ?3, inspection_result = ?4, updated_at = ?5 WHERE id = ?6",
        params![new_status, req.operator_name, now, result, now, app_id],
    ).unwrap();

    add_operation_log(
        &db,
        &app_id,
        &req.operator_id,
        &req.operator_name,
        "inspect",
        Some("pending_inspection"),
        Some(new_status),
        req.remark.as_deref(),
        None, None, None,
    ).unwrap();

    HttpResponse::Ok().json(ApiResponse::<()> {
        success: true,
        message: if new_status == "completed" { "验收通过".to_string() } else { "验收不合格，需返工".to_string() },
        data: None,
    })
}

#[put("/applications/{id}/correction")]
pub async fn request_correction(
    state: web::Data<AppState>,
    id: web::Path<String>,
    req: web::Json<CorrectionRequest>,
) -> impl Responder {
    let app_id = id.into_inner();
    let db = state.db.lock().unwrap();
    
    let current = db.query_row(
        "SELECT id, application_no, customer_name, customer_phone, customer_address, old_meter_no, new_meter_no,
                meter_type, replacement_reason, status, priority, deadline, is_overdue,
                applicant_id, applicant_name, accepted_by, accepted_at, construction_team,
                construction_start_at, construction_finish_at, inspector, inspected_at, inspection_result,
                remark, created_at, updated_at
         FROM meter_replacement_applications WHERE id = ?1",
        params![app_id],
        row_to_application,
    );

    let app = match current {
        Ok(a) => a,
        Err(_) => {
            return HttpResponse::NotFound().json(ApiResponse::<()> {
                success: false,
                message: "申请不存在".to_string(),
                data: None,
            });
        }
    };

    if req.correction_content.trim().is_empty() {
        return HttpResponse::BadRequest().json(ApiResponse::<()> {
            success: false,
            message: "材料不全：补正内容不能为空".to_string(),
            data: None,
        });
    }

    add_operation_log(
        &db,
        &app_id,
        &req.operator_id,
        &req.operator_name,
        "correction",
        Some(&app.status),
        Some(&app.status),
        None,
        None,
        None,
        Some(&req.correction_content),
    ).unwrap();

    HttpResponse::Ok().json(ApiResponse::<()> {
        success: true,
        message: "补正要求已记录".to_string(),
        data: None,
    })
}

#[put("/applications/{id}/exception")]
pub async fn record_exception(
    state: web::Data<AppState>,
    id: web::Path<String>,
    req: web::Json<ExceptionRequest>,
) -> impl Responder {
    let app_id = id.into_inner();
    let db = state.db.lock().unwrap();
    
    let current = db.query_row(
        "SELECT id, application_no, customer_name, customer_phone, customer_address, old_meter_no, new_meter_no,
                meter_type, replacement_reason, status, priority, deadline, is_overdue,
                applicant_id, applicant_name, accepted_by, accepted_at, construction_team,
                construction_start_at, construction_finish_at, inspector, inspected_at, inspection_result,
                remark, created_at, updated_at
         FROM meter_replacement_applications WHERE id = ?1",
        params![app_id],
        row_to_application,
    );

    let app = match current {
        Ok(a) => a,
        Err(_) => {
            return HttpResponse::NotFound().json(ApiResponse::<()> {
                success: false,
                message: "申请不存在".to_string(),
                data: None,
            });
        }
    };

    let valid_types = ["material", "permission", "deadline", "status", "other"];
    if !valid_types.contains(&req.exception_type.as_str()) {
        return HttpResponse::BadRequest().json(ApiResponse::<()> {
            success: false,
            message: "异常类型无效".to_string(),
            data: None,
        });
    }

    if req.exception_reason.trim().is_empty() {
        return HttpResponse::BadRequest().json(ApiResponse::<()> {
            success: false,
            message: "异常原因不能为空".to_string(),
            data: None,
        });
    }

    add_operation_log(
        &db,
        &app_id,
        &req.operator_id,
        &req.operator_name,
        "exception",
        Some(&app.status),
        Some(&app.status),
        req.remark.as_deref(),
        Some(&req.exception_type),
        Some(&req.exception_reason),
        None,
    ).unwrap();

    HttpResponse::Ok().json(ApiResponse::<()> {
        success: true,
        message: "异常已记录".to_string(),
        data: None,
    })
}
