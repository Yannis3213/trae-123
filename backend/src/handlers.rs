use actix_web::{web, HttpResponse};
use chrono::Utc;

use crate::db::*;
use crate::models::*;

type Db = web::Data<DbPool>;

fn json_error(code: &str, error: &str) -> HttpResponse {
    HttpResponse::build(match code {
        "CONFLICT" => actix_web::http::StatusCode::CONFLICT,
        "BAD_REQUEST" => actix_web::http::StatusCode::BAD_REQUEST,
        "NOT_FOUND" => actix_web::http::StatusCode::NOT_FOUND,
        _ => actix_web::http::StatusCode::INTERNAL_SERVER_ERROR,
    })
    .json(ErrorResponse {
        error: error.to_string(),
        code: code.to_string(),
    })
}

fn internal_error(e: &str) -> HttpResponse {
    json_error("INTERNAL_ERROR", e)
}

fn row_to_application(row: &rusqlite::Row) -> rusqlite::Result<Application> {
    let end_str: String = row.get(6)?;
    let today = chrono::Local::now().date_naive();
    let end_date = chrono::NaiveDate::parse_from_str(&end_str, "%Y-%m-%d").unwrap_or(today);
    let days = (end_date - today).num_days();
    Ok(Application {
        id: row.get(0)?,
        employee_name: row.get(1)?,
        employee_id: row.get(2)?,
        department: row.get(3)?,
        position: row.get(4)?,
        hire_date: row.get(5)?,
        probation_end_date: end_str,
        status: row.get(7)?,
        priority: row.get(8)?,
        current_handler: row.get(9)?,
        current_handler_role: row.get(10)?,
        responsible_person: row.get(11)?,
        version: row.get(12)?,
        created_at: row.get(13)?,
        updated_at: row.get(14)?,
        exception_tags: Vec::new(),
        is_overdue: days < 0,
        days_to_end: days,
    })
}

fn compute_exception_tags(conn: &rusqlite::Connection, app: &Application) -> Vec<String> {
    let mut tags = Vec::new();
    let today = chrono::Local::now().date_naive();

    if app.status == "returned" {
        tags.push("returned".to_string());
    }

    if app.status != "synchronized" {
        if let Ok(end_date) = chrono::NaiveDate::parse_from_str(&app.probation_end_date, "%Y-%m-%d") {
            if end_date < today {
                tags.push("overdue".to_string());
            }
        }

        let has_evaluation: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM attachments WHERE application_id = ?1 AND category = 'evaluation')",
            rusqlite::params![app.id],
            |row| row.get(0),
        ).unwrap_or(false);

        if !has_evaluation {
            tags.push("missing_materials".to_string());
        }
    }

    tags
}

pub async fn list_applications(
    db: Db,
    query: web::Query<ListQuery>,
) -> HttpResponse {
    let conn = match db.lock() {
        Ok(c) => c,
        Err(e) => return internal_error(&format!("DB lock error: {}", e)),
    };

    let mut sql = String::from(
        "SELECT id, employee_name, employee_id, department, position, hire_date, probation_end_date, status, priority, current_handler, current_handler_role, responsible_person, version, created_at, updated_at FROM applications WHERE 1=1",
    );
    let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = Vec::new();
    let mut param_idx = 1;

    if let Some(ref status) = query.status {
        if !status.is_empty() {
            sql.push_str(&format!(" AND status = ?{}", param_idx));
            params.push(Box::new(status.clone()));
            param_idx += 1;
        }
    }

    if let Some(ref role) = query.role {
        if !role.is_empty() {
            if role == "hrbp_lead" {
                let today_str = chrono::Local::now().date_naive().format("%Y-%m-%d").to_string();
                sql.push_str(&format!(" AND (current_handler_role = ?{} OR (status = 'pending_review' AND probation_end_date < '{}'))", param_idx, today_str));
                params.push(Box::new(role.clone()));
                param_idx += 1;
            } else {
                sql.push_str(&format!(" AND current_handler_role = ?{}", param_idx));
                params.push(Box::new(role.clone()));
                param_idx += 1;
            }
        }
    }

    if let Some(ref keyword) = query.keyword {
        if !keyword.is_empty() {
            let pattern = format!("%{}%", keyword);
            sql.push_str(&format!(
                " AND (employee_name LIKE ?{} OR employee_id LIKE ?{} OR department LIKE ?{})",
                param_idx, param_idx + 1, param_idx + 2
            ));
            params.push(Box::new(pattern.clone()));
            params.push(Box::new(pattern.clone()));
            params.push(Box::new(pattern));
            param_idx += 3;
        }
    }

    sql.push_str(" ORDER BY created_at DESC");

    let count_sql = sql.replace(
        "SELECT id, employee_name, employee_id, department, position, hire_date, probation_end_date, status, priority, current_handler, current_handler_role, responsible_person, version, created_at, updated_at",
        "SELECT COUNT(*)",
    );

    let param_refs: Vec<&dyn rusqlite::types::ToSql> = params.iter().map(|p| p.as_ref()).collect();

    let total: i64 = match conn.query_row(&count_sql, param_refs.as_slice(), |row| row.get(0)) {
        Ok(t) => t,
        Err(e) => return internal_error(&format!("Count error: {}", e)),
    };

    let param_refs2: Vec<&dyn rusqlite::types::ToSql> = params.iter().map(|p| p.as_ref()).collect();

    let mut stmt = match conn.prepare(&sql) {
        Ok(s) => s,
        Err(e) => return internal_error(&format!("Prepare error: {}", e)),
    };

    let rows = match stmt.query_map(param_refs2.as_slice(), |row| row_to_application(row)) {
        Ok(r) => r,
        Err(e) => return internal_error(&format!("Query error: {}", e)),
    };

    let mut data = Vec::new();
    for row in rows {
        match row {
            Ok(mut app) => {
                app.exception_tags = compute_exception_tags(&conn, &app);
                data.push(app);
            }
            Err(e) => return internal_error(&format!("Row error: {}", e)),
        }
    }

    HttpResponse::Ok().json(ListResponse { data, total })
}

pub async fn get_application(db: Db, path: web::Path<String>) -> HttpResponse {
    let id = path.into_inner();
    let conn = match db.lock() {
        Ok(c) => c,
        Err(e) => return internal_error(&format!("DB lock error: {}", e)),
    };

    let app = match query_application(&conn, &id) {
        Ok(Some(a)) => a,
        Ok(None) => return json_error("NOT_FOUND", "申请记录不存在"),
        Err(e) => return internal_error(&e),
    };

    let attachments = match query_attachments(&conn, &id) {
        Ok(a) => a,
        Err(e) => return internal_error(&e),
    };

    let processing_records = match query_processing_records(&conn, &id) {
        Ok(r) => r,
        Err(e) => return internal_error(&e),
    };

    let audit_notes = match query_audit_notes(&conn, &id) {
        Ok(n) => n,
        Err(e) => return internal_error(&e),
    };

    let exception_reasons = match query_exception_reasons(&conn, &id) {
        Ok(r) => r,
        Err(e) => return internal_error(&e),
    };

    HttpResponse::Ok().json(ApplicationDetail {
        application: app,
        attachments,
        processing_records,
        audit_notes,
        exception_reasons,
    })
}

pub async fn create_application(
    db: Db,
    body: web::Json<CreateApplicationRequest>,
) -> HttpResponse {
    let conn = match db.lock() {
        Ok(c) => c,
        Err(e) => return internal_error(&format!("DB lock error: {}", e)),
    };

    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let priority = body.priority.clone().unwrap_or_else(|| "normal".to_string());

    match conn.execute(
        "INSERT INTO applications (id, employee_name, employee_id, department, position, hire_date, probation_end_date, status, priority, current_handler, current_handler_role, responsible_person, version, created_at, updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7,'pending_review',?8,'','',?9,1,?10,?10)",
        rusqlite::params![
            id, body.employee_name, body.employee_id, body.department,
            body.position, body.hire_date, body.probation_end_date,
            priority, body.responsible_person, now
        ],
    ) {
        Ok(_) => {}
        Err(e) => return internal_error(&format!("Insert error: {}", e)),
    }

    let app = match query_application(&conn, &id) {
        Ok(Some(a)) => a,
        _ => return internal_error("Failed to read back application"),
    };

    HttpResponse::Ok().json(app)
}

pub async fn update_application(
    db: Db,
    path: web::Path<String>,
    body: web::Json<UpdateApplicationRequest>,
) -> HttpResponse {
    let id = path.into_inner();
    let conn = match db.lock() {
        Ok(c) => c,
        Err(e) => return internal_error(&format!("DB lock error: {}", e)),
    };

    let existing = match query_application(&conn, &id) {
        Ok(Some(a)) => a,
        Ok(None) => return json_error("NOT_FOUND", "申请记录不存在"),
        Err(e) => return internal_error(&e),
    };

    if existing.version != body.version {
        return json_error(
            "CONFLICT",
            &format!(
                "状态冲突：数据已被其他人修改，当前处理人为{}({})，请刷新后重试",
                existing.current_handler, existing.current_handler_role
            ),
        );
    }

    let now = Utc::now().to_rfc3339();
    let new_version = existing.version + 1;

    let employee_name = body.employee_name.as_ref().unwrap_or(&existing.employee_name);
    let employee_id = body.employee_id.as_ref().unwrap_or(&existing.employee_id);
    let department = body.department.as_ref().unwrap_or(&existing.department);
    let position = body.position.as_ref().unwrap_or(&existing.position);
    let hire_date = body.hire_date.as_ref().unwrap_or(&existing.hire_date);
    let probation_end_date = body.probation_end_date.as_ref().unwrap_or(&existing.probation_end_date);
    let status = body.status.as_ref().unwrap_or(&existing.status);
    let priority = body.priority.as_ref().unwrap_or(&existing.priority);
    let current_handler = body.current_handler.as_ref().unwrap_or(&existing.current_handler);
    let current_handler_role = body.current_handler_role.as_ref().unwrap_or(&existing.current_handler_role);
    let responsible_person = body.responsible_person.as_ref().unwrap_or(&existing.responsible_person);

    match conn.execute(
        "UPDATE applications SET employee_name=?1, employee_id=?2, department=?3, position=?4, hire_date=?5, probation_end_date=?6, status=?7, priority=?8, current_handler=?9, current_handler_role=?10, responsible_person=?11, version=?12, updated_at=?13 WHERE id=?14 AND version=?15",
        rusqlite::params![
            employee_name, employee_id, department, position, hire_date, probation_end_date,
            status, priority, current_handler, current_handler_role, responsible_person,
            new_version, now, id, existing.version
        ],
    ) {
        Ok(rows) => {
            if rows == 0 {
                return json_error(
                    "CONFLICT",
                    &format!(
                        "状态冲突：数据已被其他人修改，当前处理人为{}({})，请刷新后重试",
                        existing.current_handler, existing.current_handler_role
                    ),
                );
            }
        }
        Err(e) => return internal_error(&format!("Update error: {}", e)),
    }

    let app = match query_application(&conn, &id) {
        Ok(Some(a)) => a,
        _ => return internal_error("Failed to read back application"),
    };

    HttpResponse::Ok().json(app)
}

fn check_required_evidence(conn: &rusqlite::Connection, app_id: &str) -> Result<Vec<String>, String> {
    let attachments = query_attachments(conn, app_id)?;
    let has_evaluation = attachments.iter().any(|a| a.category == "evaluation");
    let has_contract = attachments.iter().any(|a| a.category == "contract");

    let mut missing = Vec::new();
    if !has_evaluation {
        missing.push("试用期评价表".to_string());
    }
    if !has_contract {
        missing.push("劳动合同".to_string());
    }
    Ok(missing)
}

fn is_overdue(app: &Application) -> bool {
    let today = chrono::Local::now().date_naive();
    match chrono::NaiveDate::parse_from_str(&app.probation_end_date, "%Y-%m-%d") {
        Ok(end_date) => end_date < today,
        Err(_) => false,
    }
}

fn insert_audit_note(conn: &rusqlite::Connection, app_id: &str, note: &str, created_by: &str) {
    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let _ = conn.execute(
        "INSERT INTO audit_notes (id, application_id, note, created_by, created_at) VALUES (?1,?2,?3,?4,?5)",
        rusqlite::params![id, app_id, note, created_by, now],
    );
}

fn insert_exception_reason(conn: &rusqlite::Connection, app_id: &str, reason_type: &str, description: &str, created_by: &str) {
    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let _ = conn.execute(
        "INSERT INTO exception_reasons (id, application_id, reason_type, description, created_by, created_at, resolved) VALUES (?1,?2,?3,?4,?5,?6,0)",
        rusqlite::params![id, app_id, reason_type, description, created_by, now],
    );
}

fn insert_failed_record(
    conn: &rusqlite::Connection,
    app_id: &str,
    action: &str,
    handler: &str,
    handler_role: &str,
    msg: &str,
    failure_type: &str,
    req_ver: i32,
    cur_ver: i32,
) {
    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let comment = if msg.is_empty() {
        format!("{}失败", action)
    } else {
        format!("{}失败：{}", action, msg)
    };
    let _ = conn.execute(
        "INSERT INTO processing_records (id, application_id, action, handler, handler_role, comment, created_at, failure_type, requested_version, current_version) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
        rusqlite::params![id, app_id, action, handler, handler_role, comment, now, failure_type, req_ver, cur_ver],
    );
}

fn validate_handler_match(app: &Application, handler: &str, role: &str) -> Option<String> {
    if app.current_handler_role != role {
        return Some(format!(
            "角色不匹配：当前处理角色为{}({})，您的角色为{}，无权办理此单据",
            app.current_handler, app.current_handler_role, role
        ));
    }
    if !app.current_handler.is_empty() && &app.current_handler != handler {
        return Some(format!(
            "处理人不匹配：当前处理人为{}，您为{}，属于冒名办理，已被拦截",
            app.current_handler, handler
        ));
    }
    None
}

fn process_single(
    conn: &rusqlite::Connection,
    app_id: &str,
    action: &str,
    role: &str,
    handler: &str,
    comment: &str,
    version: i32,
) -> ProcessResponse {
    let existing = match query_application(conn, app_id) {
        Ok(Some(a)) => a,
        Ok(None) => {
            return ProcessResponse {
                success: false,
                message: "申请记录不存在".to_string(),
                application: None,
                failure_type: String::new(),
                requested_version: version,
                current_version: 0,
            }
        }
        Err(e) => {
            return ProcessResponse {
                success: false,
                message: e,
                application: None,
                failure_type: String::new(),
                requested_version: version,
                current_version: 0,
            }
        }
    };

    if existing.version != version {
        let msg = format!(
            "状态冲突：数据已被其他人修改，当前处理人为{}({})，请刷新后重试",
            existing.current_handler, existing.current_handler_role
        );
        insert_audit_note(conn, app_id, &format!("版本冲突拦截：{} 尝试操作但版本不匹配（请求v{}，实际v{}）", handler, version, existing.version), "系统");
        insert_exception_reason(conn, app_id, "version_conflict", &format!("{}尝试操作版本不匹配，请求v{}实际v{}", handler, version, existing.version), "系统");
        insert_failed_record(conn, app_id, action, handler, role, &msg, "version_conflict", version, existing.version);
        return ProcessResponse {
            success: false,
            message: msg,
            application: None,
            failure_type: "version_conflict".to_string(),
            requested_version: version,
            current_version: existing.version,
        };
    }

    if action != "force_advance_overdue" {
        if let Some(msg) = validate_handler_match(&existing, handler, role) {
            insert_audit_note(conn, app_id, &format!("权限拦截：{}", msg), "系统");
            let ftype = if msg.contains("处理人不匹配") { "impersonation_attempt" } else { "unauthorized_attempt" };
            insert_exception_reason(conn, app_id, ftype, &format!("{}尝试越权办理：{}", handler, msg), "系统");
            insert_failed_record(conn, app_id, action, handler, role, &msg, ftype, version, existing.version);
            return ProcessResponse {
                success: false,
                message: msg,
                application: None,
                failure_type: ftype.to_string(),
                requested_version: version,
                current_version: existing.version,
            };
        }
    } else {
        if role != "hrbp_lead" {
            let msg = format!("逾期推进仅HRBP负责人可执行，当前角色{}无此权限", role);
            insert_audit_note(conn, app_id, &format!("逾期推进权限拦截：{}", msg), "系统");
            insert_exception_reason(conn, app_id, "unauthorized_attempt", &format!("{}尝试非HRBP角色执行逾期推进", handler), "系统");
            insert_failed_record(conn, app_id, action, handler, role, &msg, "unauthorized_attempt", version, existing.version);
            return ProcessResponse {
                success: false,
                message: msg,
                application: None,
                failure_type: "unauthorized_attempt".to_string(),
                requested_version: version,
                current_version: existing.version,
            };
        }
        if handler != "刘负责人" {
            let msg = format!("逾期推进处理人不匹配：HRBP负责人应为刘负责人，您为{}，属于冒名办理，已被拦截", handler);
            insert_audit_note(conn, app_id, &format!("逾期推进冒名拦截：{}", msg), "系统");
            insert_exception_reason(conn, app_id, "impersonation_attempt", &format!("{}冒充HRBP负责人尝试逾期推进", handler), "系统");
            insert_failed_record(conn, app_id, action, handler, role, &msg, "impersonation_attempt", version, existing.version);
            return ProcessResponse {
                success: false,
                message: msg,
                application: None,
                failure_type: "impersonation_attempt".to_string(),
                requested_version: version,
                current_version: existing.version,
            };
        }
    }

    let overdue = is_overdue(&existing);

    let (new_status, new_handler, new_handler_role) = match (existing.status.as_str(), action, role, overdue) {
        ("pending_review", "approve", "compensation_supervisor", true) => {
            let msg = "该申请已逾期，普通审批已被拦截。请联系HRBP负责人使用「逾期推进」功能办理。".to_string();
            insert_audit_note(conn, app_id, &format!("逾期拦截：{}尝试普通审批已被拦截，提示使用逾期推进", handler), "系统");
            insert_exception_reason(conn, app_id, "overdue_approval_blocked", &msg, "系统");
            insert_failed_record(conn, app_id, action, handler, role, &msg, "overdue_approval_blocked", version, existing.version);
            return ProcessResponse {
                success: false,
                message: msg,
                application: None,
                failure_type: "overdue_approval_blocked".to_string(),
                requested_version: version,
                current_version: existing.version,
            };
        }
        ("pending_review", "approve", "compensation_supervisor", false) => {
            match check_required_evidence(conn, app_id) {
                Ok(missing) if !missing.is_empty() => {
                    let msg = format!("缺少必要材料：{}，请联系人事专员补充", missing.join("、"));
                    insert_audit_note(conn, app_id, &format!("缺料拦截：{}", msg), handler);
                    insert_exception_reason(conn, app_id, "missing_material", &msg, handler);
                    insert_failed_record(conn, app_id, action, handler, role, &msg, "missing_material", version, existing.version);
                    return ProcessResponse {
                        success: false,
                        message: msg,
                        application: None,
                        failure_type: "missing_material".to_string(),
                        requested_version: version,
                        current_version: existing.version,
                    };
                }
                Err(e) => {
                    return ProcessResponse {
                        success: false,
                        message: e,
                        application: None,
                        failure_type: String::new(),
                        requested_version: version,
                        current_version: existing.version,
                    };
                }
                _ => {}
            }
            ("approved".to_string(), "刘负责人".to_string(), "hrbp_lead".to_string())
        }
        ("pending_review", "return", "compensation_supervisor", _) => {
            ("returned".to_string(), existing.responsible_person.clone(), "hr_specialist".to_string())
        }
        ("returned", "submit", "hr_specialist", _) => {
            ("pending_review".to_string(), "李主管".to_string(), "compensation_supervisor".to_string())
        }
        ("approved", "sync", "hrbp_lead", _) => {
            ("synchronized".to_string(), "".to_string(), "".to_string())
        }
        ("pending_review", "force_advance_overdue", "hrbp_lead", true) => {
            match check_required_evidence(conn, app_id) {
                Ok(missing) if !missing.is_empty() => {
                    let msg = format!("逾期推进失败：缺少必要材料{}，请先联系人事专员补充", missing.join("、"));
                    insert_audit_note(conn, app_id, &format!("逾期推进缺料拦截：{}", msg), handler);
                    insert_exception_reason(conn, app_id, "missing_material", &msg, handler);
                    insert_failed_record(conn, app_id, action, handler, role, &msg, "missing_material", version, existing.version);
                    return ProcessResponse {
                        success: false,
                        message: msg,
                        application: None,
                        failure_type: "missing_material".to_string(),
                        requested_version: version,
                        current_version: existing.version,
                    };
                }
                Err(e) => {
                    return ProcessResponse {
                        success: false,
                        message: e,
                        application: None,
                        failure_type: String::new(),
                        requested_version: version,
                        current_version: existing.version,
                    };
                }
                _ => {}
            }
            insert_audit_note(
                conn, app_id,
                &format!("逾期强制推进：由HRBP负责人{}执行，逾期已{}天，强制推进至审核通过",
                    handler,
                    (chrono::Local::now().date_naive() - chrono::NaiveDate::parse_from_str(&existing.probation_end_date, "%Y-%m-%d").unwrap_or_default()).num_days()
                ),
                handler,
            );
            insert_exception_reason(conn, app_id, "overdue_advanced", "逾期强制推进至审核通过", handler);
            ("approved".to_string(), "刘负责人".to_string(), "hrbp_lead".to_string())
        }
        ("pending_review", "force_advance_overdue", "hrbp_lead", false) => {
            let msg = "逾期推进仅适用于已逾期的申请，该申请尚未逾期".to_string();
            insert_audit_note(conn, app_id, &format!("逾期推进状态拦截：{}", msg), "系统");
            insert_exception_reason(conn, app_id, "invalid_state", &msg, "系统");
            insert_failed_record(conn, app_id, action, handler, role, &msg, "invalid_state", version, existing.version);
            return ProcessResponse {
                success: false,
                message: msg,
                application: None,
                failure_type: "invalid_state".to_string(),
                requested_version: version,
                current_version: existing.version,
            };
        }
        ("pending_review", "force_advance_overdue", role, _) => {
            let msg = format!("逾期推进仅HRBP负责人可执行，当前角色{}无此权限", role);
            insert_audit_note(conn, app_id, &format!("逾期推进权限拦截：{}", msg), "系统");
            insert_exception_reason(conn, app_id, "unauthorized_attempt", &msg, "系统");
            insert_failed_record(conn, app_id, action, handler, role, &msg, "unauthorized_attempt", version, existing.version);
            return ProcessResponse {
                success: false,
                message: msg,
                application: None,
                failure_type: "unauthorized_attempt".to_string(),
                requested_version: version,
                current_version: existing.version,
            };
        }
        _ => {
            let msg = format!(
                "无法执行操作：当前状态为'{}'，角色'{}'无法执行'{}'操作",
                existing.status, role, action
            );
            insert_audit_note(conn, app_id, &format!("状态/角色不匹配拦截：{}", msg), "系统");
            insert_exception_reason(conn, app_id, "invalid_state", &msg, "系统");
            insert_failed_record(conn, app_id, action, handler, role, &msg, "invalid_state", version, existing.version);
            return ProcessResponse {
                success: false,
                message: msg,
                application: None,
                failure_type: "invalid_state".to_string(),
                requested_version: version,
                current_version: existing.version,
            };
        }
    };

    let now = Utc::now().to_rfc3339();
    let new_version = existing.version + 1;
    let record_id = uuid::Uuid::new_v4().to_string();

    let action_label = match action {
        "approve" => "审批通过",
        "return" => "已退回",
        "submit" => "已重新提交",
        "sync" => "已同步",
        "force_advance_overdue" => "逾期强制推进",
        _ => action,
    };

    let record_comment = if comment.is_empty() {
        action_label.to_string()
    } else {
        format!("{}：{}", action_label, comment)
    };

    if let Err(e) = conn.execute(
        "INSERT INTO processing_records (id, application_id, action, handler, handler_role, comment, created_at, failure_type, requested_version, current_version) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
        rusqlite::params![record_id, app_id, action, handler, role, record_comment, now, "", version, new_version],
    ) {
        return ProcessResponse {
            success: false,
            message: format!("记录处理日志失败: {}", e),
            application: None,
            failure_type: String::new(),
            requested_version: version,
            current_version: existing.version,
        };
    }

    match conn.execute(
        "UPDATE applications SET status=?1, current_handler=?2, current_handler_role=?3, version=?4, updated_at=?5 WHERE id=?6 AND version=?7",
        rusqlite::params![new_status, new_handler, new_handler_role, new_version, now, app_id, existing.version],
    ) {
        Ok(rows) => {
            if rows == 0 {
                let msg = format!(
                    "状态冲突：数据已被其他人修改，当前处理人为{}({})，请刷新后重试",
                    existing.current_handler, existing.current_handler_role
                );
                insert_failed_record(conn, app_id, action, handler, role, &msg, "version_conflict", version, existing.version);
                return ProcessResponse {
                    success: false,
                    message: msg,
                    application: None,
                    failure_type: "version_conflict".to_string(),
                    requested_version: version,
                    current_version: existing.version,
                };
            }
        }
        Err(e) => {
            return ProcessResponse {
                success: false,
                message: format!("更新状态失败: {}", e),
                application: None,
                failure_type: String::new(),
                requested_version: version,
                current_version: existing.version,
            };
        }
    }

    let updated = match query_application(conn, app_id) {
        Ok(Some(a)) => a,
        _ => {
            return ProcessResponse {
                success: false,
                message: "更新成功但读取失败".to_string(),
                application: None,
                failure_type: String::new(),
                requested_version: version,
                current_version: existing.version,
            }
        }
    };

    ProcessResponse {
        success: true,
        message: action_label.to_string(),
        application: Some(updated.clone()),
        failure_type: String::new(),
        requested_version: version,
        current_version: updated.version,
    }
}

pub async fn process_application(
    db: Db,
    path: web::Path<String>,
    body: web::Json<ProcessRequest>,
) -> HttpResponse {
    let id = path.into_inner();
    let conn = match db.lock() {
        Ok(c) => c,
        Err(e) => return internal_error(&format!("DB lock error: {}", e)),
    };

    let result = process_single(
        &conn,
        &id,
        &body.action,
        &body.role,
        &body.handler,
        &body.comment,
        body.version,
    );

    if result.success {
        HttpResponse::Ok().json(result)
    } else {
        let status = if result.message.contains("状态冲突") {
            actix_web::http::StatusCode::CONFLICT
        } else {
            actix_web::http::StatusCode::BAD_REQUEST
        };
        HttpResponse::build(status).json(result)
    }
}

pub async fn batch_process(
    db: Db,
    body: web::Json<BatchProcessRequest>,
) -> HttpResponse {
    let conn = match db.lock() {
        Ok(c) => c,
        Err(e) => return internal_error(&format!("DB lock error: {}", e)),
    };

    let mut results = Vec::new();

    for item in &body.items {
        let app_id = &item.application_id;
        let req_version = item.version;

        let existing_opt = match query_application(&conn, app_id) {
            Ok(a) => a,
            Err(e) => {
                results.push(BatchProcessItemResult {
                    application_id: app_id.clone(),
                    employee_name: String::new(),
                    success: false,
                    message: e,
                    failure_type: String::new(),
                    requested_version: req_version,
                    current_version: 0,
                });
                continue;
            }
        };

        let (existing, emp_name) = match existing_opt {
            Some(a) => {
                let emp_name = a.employee_name.clone();
                let actual_version = a.version;
                if req_version != actual_version {
                    let msg = format!(
                        "版本冲突：该申请已被他人更新（当前版本v{}，您提交的版本v{}），请刷新后重试",
                        actual_version, req_version
                    );
                    insert_audit_note(&conn, app_id, &format!("批量版本冲突拦截：{}", msg), "系统");
                    insert_exception_reason(&conn, app_id, "version_conflict", &format!("{}尝试批量操作版本不匹配，请求v{}实际v{}", &body.handler, req_version, actual_version), "系统");
                    insert_failed_record(&conn, app_id, &body.action, &body.handler, &body.role, &msg, "version_conflict", req_version, actual_version);
                    results.push(BatchProcessItemResult {
                        application_id: app_id.clone(),
                        employee_name: emp_name,
                        success: false,
                        message: msg,
                        failure_type: "version_conflict".to_string(),
                        requested_version: req_version,
                        current_version: actual_version,
                    });
                    continue;
                }
                (a, emp_name)
            }
            None => {
                results.push(BatchProcessItemResult {
                    application_id: app_id.clone(),
                    employee_name: String::new(),
                    success: false,
                    message: "申请记录不存在".to_string(),
                    failure_type: String::new(),
                    requested_version: req_version,
                    current_version: 0,
                });
                continue;
            }
        };

        let result = process_single(
            &conn,
            app_id,
            &body.action,
            &body.role,
            &body.handler,
            &body.comment,
            req_version,
        );

        results.push(BatchProcessItemResult {
            application_id: app_id.clone(),
            employee_name: emp_name,
            success: result.success,
            message: result.message,
            failure_type: result.failure_type,
            requested_version: result.requested_version,
            current_version: result.current_version,
        });
    }

    HttpResponse::Ok().json(BatchProcessResponse { results })
}

pub async fn warning_queue(db: Db, query: web::Query<WarningQuery>) -> HttpResponse {
    let conn = match db.lock() {
        Ok(c) => c,
        Err(e) => return internal_error(&format!("DB lock error: {}", e)),
    };

    let mut sql = String::from(
        "SELECT id, employee_name, employee_id, department, position, hire_date, probation_end_date, status, priority, current_handler, current_handler_role, responsible_person, version, created_at, updated_at FROM applications WHERE status NOT IN ('synchronized')",
    );
    let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = Vec::new();
    let mut param_idx = 1;

    if let Some(ref role) = query.role {
        if !role.is_empty() {
            if role == "hrbp_lead" {
                let today_str = chrono::Local::now().date_naive().format("%Y-%m-%d").to_string();
                sql.push_str(&format!(" AND (current_handler_role = ?{} OR (status = 'pending_review' AND probation_end_date < '{}'))", param_idx, today_str));
                params.push(Box::new(role.clone()));
                param_idx += 1;
            } else {
                sql.push_str(&format!(" AND current_handler_role = ?{}", param_idx));
                params.push(Box::new(role.clone()));
                param_idx += 1;
            }
        }
    }

    sql.push_str(" ORDER BY probation_end_date ASC");

    let param_refs: Vec<&dyn rusqlite::types::ToSql> = params.iter().map(|p| p.as_ref()).collect();

    let mut stmt = match conn.prepare(&sql) {
        Ok(s) => s,
        Err(e) => return internal_error(&format!("Prepare error: {}", e)),
    };

    let rows = match stmt.query_map(param_refs.as_slice(), |row| row_to_application(row)) {
        Ok(r) => r,
        Err(e) => return internal_error(&format!("Query error: {}", e)),
    };

    let today = chrono::Local::now().date_naive();
    let mut data = Vec::new();

    for row in rows {
        match row {
            Ok(app) => {
                let warning_level = match chrono::NaiveDate::parse_from_str(&app.probation_end_date, "%Y-%m-%d") {
                    Ok(end_date) => {
                        let diff = (end_date - today).num_days();
                        if diff < 0 {
                            "overdue".to_string()
                        } else if diff <= 7 {
                            "approaching".to_string()
                        } else {
                            "normal".to_string()
                        }
                    }
                    Err(_) => "normal".to_string(),
                };

                data.push(WarningItem {
                    application: app,
                    warning_level,
                });
            }
            Err(e) => return internal_error(&format!("Row error: {}", e)),
        }
    }

    HttpResponse::Ok().json(WarningListResponse { data })
}

pub async fn get_stats(db: Db, query: web::Query<StatsQuery>) -> HttpResponse {
    let conn = match db.lock() {
        Ok(c) => c,
        Err(e) => return internal_error(&format!("DB lock error: {}", e)),
    };

    let is_hrbp = matches!(query.role, Some(ref r) if r == "hrbp_lead");
    let role_filter = match query.role {
        Some(ref r) if !r.is_empty() => {
            if r == "hrbp_lead" {
                let today_str = chrono::Local::now().date_naive().format("%Y-%m-%d").to_string();
                format!(" WHERE (current_handler_role = '{}' OR (status = 'pending_review' AND probation_end_date < '{}'))", r.replace('\'', "''"), today_str)
            } else {
                format!(" WHERE current_handler_role = '{}'", r.replace('\'', "''"))
            }
        }
        _ => String::new(),
    };

    let extra_hrbp_cond = |status_cond: &str| -> String {
        if is_hrbp {
            let today_str = chrono::Local::now().date_naive().format("%Y-%m-%d").to_string();
            format!(" AND (current_handler_role = 'hrbp_lead' OR ({} AND probation_end_date < '{}'))", status_cond, today_str)
        } else {
            format!(" AND current_handler_role = '{}'", query.role.as_ref().unwrap().replace('\'', "''"))
        }
    };

    let sql_total = format!("SELECT COUNT(*) FROM applications{}", role_filter);
    let sql_pending = format!("SELECT COUNT(*) FROM applications WHERE status = 'pending_review'{}", if role_filter.is_empty() { String::new() } else { extra_hrbp_cond("status = 'pending_review'") });
    let sql_approved = format!("SELECT COUNT(*) FROM applications WHERE status = 'approved'{}", if role_filter.is_empty() { String::new() } else { extra_hrbp_cond("status = 'approved'") });
    let sql_synced = format!("SELECT COUNT(*) FROM applications WHERE status = 'synchronized'{}", if role_filter.is_empty() { String::new() } else { extra_hrbp_cond("status = 'synchronized'") });
    let sql_returned = format!("SELECT COUNT(*) FROM applications WHERE status = 'returned'{}", if role_filter.is_empty() { String::new() } else { extra_hrbp_cond("status = 'returned'") });

    let today = chrono::Local::now().date_naive();
    let today_str = today.format("%Y-%m-%d").to_string();
    let sql_overdue = format!(
        "SELECT COUNT(*) FROM applications WHERE probation_end_date < '{}' AND status NOT IN ('synchronized'){}",
        today_str,
        if role_filter.is_empty() { String::new() } else { extra_hrbp_cond("status NOT IN ('synchronized')") }
    );

    let sql_missing = format!(
        "SELECT COUNT(*) FROM applications a WHERE a.status NOT IN ('synchronized') AND NOT EXISTS (SELECT 1 FROM attachments att WHERE att.application_id = a.id AND att.category = 'evaluation'){}",
        if role_filter.is_empty() { String::new() } else {
            if is_hrbp {
                let ts = chrono::Local::now().date_naive().format("%Y-%m-%d").to_string();
                format!(" AND (a.current_handler_role = 'hrbp_lead' OR (a.status = 'pending_review' AND a.probation_end_date < '{}'))", ts)
            } else {
                format!(" AND a.current_handler_role = '{}'", query.role.as_ref().unwrap().replace('\'', "''"))
            }
        }
    );

    let total: i64 = conn.query_row(&sql_total, [], |row| row.get(0)).unwrap_or(0);
    let pending_review: i64 = conn.query_row(&sql_pending, [], |row| row.get(0)).unwrap_or(0);
    let approved: i64 = conn.query_row(&sql_approved, [], |row| row.get(0)).unwrap_or(0);
    let synchronized: i64 = conn.query_row(&sql_synced, [], |row| row.get(0)).unwrap_or(0);
    let returned: i64 = conn.query_row(&sql_returned, [], |row| row.get(0)).unwrap_or(0);
    let overdue: i64 = conn.query_row(&sql_overdue, [], |row| row.get(0)).unwrap_or(0);
    let missing_materials: i64 = conn.query_row(&sql_missing, [], |row| row.get(0)).unwrap_or(0);

    let id_filter_sql = format!("SELECT id FROM applications{}", role_filter);
    let sql_failed_advances = format!("SELECT COUNT(*) FROM processing_records WHERE failure_type <> '' AND action = 'force_advance_overdue' AND application_id IN ({})", id_filter_sql);
    let sql_unauthorized = format!("SELECT COUNT(*) FROM exception_reasons WHERE reason_type = 'unauthorized_attempt' AND application_id IN ({})", id_filter_sql);
    let sql_impersonation = format!("SELECT COUNT(*) FROM exception_reasons WHERE reason_type = 'impersonation_attempt' AND application_id IN ({})", id_filter_sql);
    let sql_versions = format!("SELECT COUNT(*) FROM exception_reasons WHERE reason_type = 'version_conflict' AND application_id IN ({})", id_filter_sql);

    let failed_overdue_advances: i64 = conn.query_row(&sql_failed_advances, [], |row| row.get(0)).unwrap_or(0);
    let unauthorized_attempts: i64 = conn.query_row(&sql_unauthorized, [], |row| row.get(0)).unwrap_or(0);
    let impersonation_attempts: i64 = conn.query_row(&sql_impersonation, [], |row| row.get(0)).unwrap_or(0);
    let version_conflicts: i64 = conn.query_row(&sql_versions, [], |row| row.get(0)).unwrap_or(0);

    HttpResponse::Ok().json(StatsResponse {
        total,
        pending_review,
        approved,
        synchronized,
        returned,
        overdue,
        missing_materials,
        failed_overdue_advances,
        unauthorized_attempts,
        impersonation_attempts,
        version_conflicts,
    })
}

pub async fn add_attachment(db: Db, body: web::Json<AddAttachmentRequest>) -> HttpResponse {
    let conn = match db.lock() {
        Ok(c) => c,
        Err(e) => return internal_error(&format!("DB lock error: {}", e)),
    };

    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();

    match conn.execute(
        "INSERT INTO attachments (id, application_id, file_name, file_type, uploaded_by, uploaded_at, category) VALUES (?1,?2,?3,?4,?5,?6,?7)",
        rusqlite::params![id, body.application_id, body.file_name, body.file_type, body.uploaded_by, now, body.category],
    ) {
        Ok(_) => {}
        Err(e) => return internal_error(&format!("Insert error: {}", e)),
    }

    let attachment = Attachment {
        id,
        application_id: body.application_id.clone(),
        file_name: body.file_name.clone(),
        file_type: body.file_type.clone(),
        uploaded_by: body.uploaded_by.clone(),
        uploaded_at: now,
        category: body.category.clone(),
    };

    HttpResponse::Ok().json(attachment)
}

pub async fn delete_attachment(db: Db, path: web::Path<String>) -> HttpResponse {
    let id = path.into_inner();
    let conn = match db.lock() {
        Ok(c) => c,
        Err(e) => return internal_error(&format!("DB lock error: {}", e)),
    };

    match conn.execute("DELETE FROM attachments WHERE id = ?1", rusqlite::params![id]) {
        Ok(rows) => {
            if rows == 0 {
                json_error("NOT_FOUND", "附件不存在")
            } else {
                HttpResponse::Ok().json(serde_json::json!({ "success": true }))
            }
        }
        Err(e) => internal_error(&format!("Delete error: {}", e)),
    }
}

pub async fn add_audit_note(db: Db, body: web::Json<AddAuditNoteRequest>) -> HttpResponse {
    let conn = match db.lock() {
        Ok(c) => c,
        Err(e) => return internal_error(&format!("DB lock error: {}", e)),
    };

    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();

    match conn.execute(
        "INSERT INTO audit_notes (id, application_id, note, created_by, created_at) VALUES (?1,?2,?3,?4,?5)",
        rusqlite::params![id, body.application_id, body.note, body.created_by, now],
    ) {
        Ok(_) => {}
        Err(e) => return internal_error(&format!("Insert error: {}", e)),
    }

    let note = AuditNote {
        id,
        application_id: body.application_id.clone(),
        note: body.note.clone(),
        created_by: body.created_by.clone(),
        created_at: now,
    };

    HttpResponse::Ok().json(note)
}

pub async fn add_exception_reason(db: Db, body: web::Json<AddExceptionReasonRequest>) -> HttpResponse {
    let conn = match db.lock() {
        Ok(c) => c,
        Err(e) => return internal_error(&format!("DB lock error: {}", e)),
    };

    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();

    match conn.execute(
        "INSERT INTO exception_reasons (id, application_id, reason_type, description, created_by, created_at, resolved) VALUES (?1,?2,?3,?4,?5,?6,0)",
        rusqlite::params![id, body.application_id, body.reason_type, body.description, body.created_by, now],
    ) {
        Ok(_) => {}
        Err(e) => return internal_error(&format!("Insert error: {}", e)),
    }

    let reason = ExceptionReason {
        id,
        application_id: body.application_id.clone(),
        reason_type: body.reason_type.clone(),
        description: body.description.clone(),
        created_by: body.created_by.clone(),
        created_at: now,
        resolved: 0,
    };

    HttpResponse::Ok().json(reason)
}

pub async fn get_roles() -> HttpResponse {
    let roles = vec![
        RoleInfo {
            key: "hr_specialist".to_string(),
            label: "人事专员".to_string(),
            users: vec!["王专员".to_string()],
        },
        RoleInfo {
            key: "compensation_supervisor".to_string(),
            label: "薪酬主管".to_string(),
            users: vec!["李主管".to_string()],
        },
        RoleInfo {
            key: "hrbp_lead".to_string(),
            label: "HRBP负责人".to_string(),
            users: vec!["刘负责人".to_string()],
        },
    ];

    HttpResponse::Ok().json(roles)
}
