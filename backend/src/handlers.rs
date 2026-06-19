use axum::{
    extract::{Query, State},
    response::Json,
    routing::{get, post, put},
    Router,
};
use chrono::{Duration, Utc};
use rusqlite::params;
use serde_json::json;
use std::sync::Arc;
use uuid::Uuid;

use crate::database::Database;
use crate::models::*;

pub type AppState = Arc<Database>;

pub fn create_router(state: AppState) -> Router {
    Router::new()
        .route("/api/auth/login", post(login))
        .route("/api/applications", get(list_applications))
        .route("/api/applications", post(create_application))
        .route("/api/applications/:id", get(get_application))
        .route("/api/applications/:id/status", put(update_status))
        .route("/api/applications/:id/audit", get(get_audit_logs))
        .route("/api/applications/:id/corrections", get(get_corrections))
        .route("/api/corrections/:id/resolve", put(resolve_correction))
        .route("/api/batch/import", post(batch_import))
        .route("/api/batch/records", get(list_batch_records))
        .route("/api/batch/records/:id", get(get_batch_detail))
        .route("/api/health", get(health_check))
        .with_state(state)
}

async fn health_check() -> Json<ApiResponse<String>> {
    Json(ApiResponse::ok("ok".to_string()))
}

async fn login(
    State(state): State<AppState>,
    Json(req): Json<LoginRequest>,
) -> Json<ApiResponse<LoginResponse>> {
    let conn = state.conn.lock().unwrap();
    let result = conn.query_row(
        "SELECT id, username, password, role, real_name, created_at FROM users WHERE username = ?1",
        params![req.username],
        |row| {
            Ok(User {
                id: row.get(0)?,
                username: row.get(1)?,
                password: row.get(2)?,
                role: row.get(3)?,
                real_name: row.get(4)?,
                created_at: row.get(5)?,
            })
        },
    );
    match result {
        Ok(user) => {
            if user.password != req.password {
                return Json(ApiResponse::error("密码错误"));
            }
            let token = format!("token_{}", Uuid::new_v4());
            let resp = LoginResponse {
                token,
                user: UserInfo {
                    id: user.id,
                    username: user.username,
                    role: user.role,
                    real_name: user.real_name,
                },
            };
            Json(ApiResponse::ok(resp))
        }
        Err(_) => Json(ApiResponse::error("用户不存在")),
    }
}

fn find_app(conn: &rusqlite::Connection, id: &str) -> Option<FosterApplication> {
    conn.query_row(
        r#"SELECT id, clue_no, owner_name, owner_phone, pet_name, pet_type, pet_breed,
           pet_age, pet_gender, appointment_date, start_date, end_date, status,
           health_check_status, pickup_confirm_status, current_handler, deadline,
           is_overdue, created_at, updated_at FROM foster_applications WHERE id = ?1"#,
        params![id],
        |row| {
            Ok(FosterApplication {
                id: row.get(0)?,
                clue_no: row.get(1)?,
                owner_name: row.get(2)?,
                owner_phone: row.get(3)?,
                pet_name: row.get(4)?,
                pet_type: row.get(5)?,
                pet_breed: row.get(6)?,
                pet_age: row.get(7)?,
                pet_gender: row.get(8)?,
                appointment_date: row.get(9)?,
                start_date: row.get(10)?,
                end_date: row.get(11)?,
                status: row.get(12)?,
                health_check_status: row.get(13)?,
                pickup_confirm_status: row.get(14)?,
                current_handler: row.get(15)?,
                deadline: row.get(16)?,
                is_overdue: row.get(17)?,
                created_at: row.get(18)?,
                updated_at: row.get(19)?,
            })
        },
    ).ok()
}

fn find_app_by_clue(conn: &rusqlite::Connection, clue: &str) -> Option<FosterApplication> {
    conn.query_row(
        r#"SELECT id, clue_no, owner_name, owner_phone, pet_name, pet_type, pet_breed,
           pet_age, pet_gender, appointment_date, start_date, end_date, status,
           health_check_status, pickup_confirm_status, current_handler, deadline,
           is_overdue, created_at, updated_at FROM foster_applications WHERE clue_no = ?1"#,
        params![clue],
        |row| {
            Ok(FosterApplication {
                id: row.get(0)?,
                clue_no: row.get(1)?,
                owner_name: row.get(2)?,
                owner_phone: row.get(3)?,
                pet_name: row.get(4)?,
                pet_type: row.get(5)?,
                pet_breed: row.get(6)?,
                pet_age: row.get(7)?,
                pet_gender: row.get(8)?,
                appointment_date: row.get(9)?,
                start_date: row.get(10)?,
                end_date: row.get(11)?,
                status: row.get(12)?,
                health_check_status: row.get(13)?,
                pickup_confirm_status: row.get(14)?,
                current_handler: row.get(15)?,
                deadline: row.get(16)?,
                is_overdue: row.get(17)?,
                created_at: row.get(18)?,
                updated_at: row.get(19)?,
            })
        },
    ).ok()
}

fn get_user_name(conn: &rusqlite::Connection, uid: &str) -> String {
    conn.query_row(
        "SELECT real_name FROM users WHERE id = ?1",
        params![uid],
        |row| row.get::<_, String>(0),
    ).unwrap_or_else(|_| "未知".to_string())
}

fn check_overdue_for_app(conn: &rusqlite::Connection, app: &FosterApplication) -> bool {
    if let Some(dl) = &app.deadline {
        if let Ok(deadline_dt) = chrono::DateTime::parse_from_rfc3339(dl) {
            if Utc::now() > deadline_dt && app.status != "signed" {
                if app.is_overdue == 0 {
                    let _ = conn.execute(
                        "UPDATE foster_applications SET is_overdue = 1, updated_at = ?1 WHERE id = ?2",
                        params![Utc::now().to_rfc3339(), app.id],
                    );
                }
                return true;
            }
        }
    }
    false
}

async fn list_applications(
    State(state): State<AppState>,
    Query(q): Query<ApplicationQueryParams>,
) -> Json<ApiResponse<Vec<FosterApplication>>> {
    let conn = state.conn.lock().unwrap();
    let mut sql = r#"SELECT id, clue_no, owner_name, owner_phone, pet_name, pet_type, pet_breed,
           pet_age, pet_gender, appointment_date, start_date, end_date, status,
           health_check_status, pickup_confirm_status, current_handler, deadline,
           is_overdue, created_at, updated_at FROM foster_applications WHERE 1=1"#.to_string();
    let mut args: Vec<String> = Vec::new();

    if let Some(v) = &q.clue_no {
        sql.push_str(" AND clue_no LIKE ?");
        args.push(format!("%{}%", v));
    }
    if let Some(v) = &q.status {
        sql.push_str(" AND status = ?");
        args.push(v.clone());
    }
    if let Some(v) = &q.owner_name {
        sql.push_str(" AND owner_name LIKE ?");
        args.push(format!("%{}%", v));
    }
    if let Some(v) = &q.handler_id {
        sql.push_str(" AND current_handler = ?");
        args.push(v.clone());
    }
    if let Some(true) = q.overdue_only {
        sql.push_str(" AND is_overdue = 1");
    }
    if let Some(v) = &q.health_check_status {
        sql.push_str(" AND health_check_status = ?");
        args.push(v.clone());
    }
    if let Some(v) = &q.pickup_confirm_status {
        sql.push_str(" AND pickup_confirm_status = ?");
        args.push(v.clone());
    }
    sql.push_str(" ORDER BY created_at DESC");

    let mut stmt = conn.prepare(&sql).unwrap();
    let param_refs: Vec<&dyn rusqlite::ToSql> = args.iter().map(|s| s as &dyn rusqlite::ToSql).collect();
    let rows = stmt.query_map(param_refs.as_slice(), |row| {
        Ok(FosterApplication {
            id: row.get(0)?,
            clue_no: row.get(1)?,
            owner_name: row.get(2)?,
            owner_phone: row.get(3)?,
            pet_name: row.get(4)?,
            pet_type: row.get(5)?,
            pet_breed: row.get(6)?,
            pet_age: row.get(7)?,
            pet_gender: row.get(8)?,
            appointment_date: row.get(9)?,
            start_date: row.get(10)?,
            end_date: row.get(11)?,
            status: row.get(12)?,
            health_check_status: row.get(13)?,
            pickup_confirm_status: row.get(14)?,
            current_handler: row.get(15)?,
            deadline: row.get(16)?,
            is_overdue: row.get(17)?,
            created_at: row.get(18)?,
            updated_at: row.get(19)?,
        })
    }).unwrap();

    let mut results: Vec<FosterApplication> = Vec::new();
    for row in rows {
        if let Ok(app) = row {
            check_overdue_for_app(&conn, &app);
            let updated = find_app(&conn, &app.id).unwrap_or(app);
            results.push(updated);
        }
    }
    Json(ApiResponse::ok(results))
}

async fn get_application(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
) -> Json<ApiResponse<FosterApplication>> {
    let conn = state.conn.lock().unwrap();
    match find_app(&conn, &id) {
        Some(app) => {
            check_overdue_for_app(&conn, &app);
            let updated = find_app(&conn, &id).unwrap();
            Json(ApiResponse::ok(updated))
        }
        None => Json(ApiResponse::error("申请不存在")),
    }
}

async fn create_application(
    State(state): State<AppState>,
    Json(req): Json<CreateApplicationRequest>,
) -> Json<ApiResponse<FosterApplication>> {
    let conn = state.conn.lock().unwrap();
    if find_app_by_clue(&conn, &req.clue_no).is_some() {
        return Json(ApiResponse::error("线索编号已存在"));
    }
    if req.pet_age <= 0 || req.pet_age > 30 {
        return Json(ApiResponse::error("宠物年龄必须在1-30之间"));
    }
    let id = format!("FA{}", Uuid::new_v4().to_string().replace("-", "").get(0..8).unwrap());
    let now = Utc::now();
    let deadline = now.checked_add_signed(Duration::days(2)).unwrap().to_rfc3339();
    conn.execute(
        r#"INSERT INTO foster_applications
        (id, clue_no, owner_name, owner_phone, pet_name, pet_type, pet_breed,
         pet_age, pet_gender, appointment_date, start_date, end_date, status,
         health_check_status, pickup_confirm_status, current_handler, deadline,
         is_overdue, created_at, updated_at)
        VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20)"#,
        params![
            id, req.clue_no, req.owner_name, req.owner_phone, req.pet_name,
            req.pet_type, req.pet_breed, req.pet_age, req.pet_gender,
            req.appointment_date, req.start_date, req.end_date,
            "pending_sign", "pending", "pending",
            req.handler_id, deadline, 0,
            now.to_rfc3339(), now.to_rfc3339()
        ],
    ).unwrap();

    let log_id = Uuid::new_v4().to_string();
    let op_name = req.handler_id.as_ref().map(|h| get_user_name(&conn, h)).unwrap_or("系统".to_string());
    conn.execute(
        r#"INSERT INTO audit_logs
        (id, application_id, clue_no, operator_id, operator_name, action,
         from_status, to_status, status_conflict, created_at)
        VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)"#,
        params![
            log_id, id, req.clue_no,
            req.handler_id.clone().unwrap_or("system".to_string()),
            op_name, "创建登记", None::<String>, "pending_sign", 0, now.to_rfc3339()
        ],
    ).unwrap();

    let created = find_app(&conn, &id).unwrap();
    Json(ApiResponse::ok(created))
}

async fn update_status(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
    Json(req): Json<UpdateStatusRequest>,
) -> Json<ApiResponse<UpdateStatusResponse>> {
    let conn = state.conn.lock().unwrap();
    let app = match find_app(&conn, &id) {
        Some(a) => a,
        None => return Json(ApiResponse::error("申请不存在")),
    };

    if req.to_status != "pending_sign" && req.to_status != "abnormal_return" && req.to_status != "signed" {
        return Json(ApiResponse::error("无效的目标状态，仅允许：待签收、异常回传、签收完成"));
    }

    check_overdue_for_app(&conn, &app);
    let app = find_app(&conn, &id).unwrap();
    let now = Utc::now();
    let operator_name = get_user_name(&conn, &req.operator_id);
    let mut conflict = false;
    let mut need_correction: Option<String> = None;
    let mut preserved_status: Option<String> = None;
    let mut final_status = req.to_status.clone();
    let mut action = "";
    let mut reason_str: Option<String> = None;
    let mut evidence_str: Option<String> = None;
    let mut correction_target: Option<String> = None;
    let mut previous_result: Option<String> = None;

    if let Some(current_h) = &app.current_handler {
        if current_h != &req.operator_id && req.to_status == "signed" {
            if req.previous_handler_result.is_none() {
                conflict = true;
                preserved_status = Some(app.status.clone());
                final_status = app.status.clone();
                need_correction = Some(format!("{}({})", get_user_name(&conn, current_h), current_h));
                action = "状态冲突-保留原值";
                reason_str = Some(format!(
                    "状态冲突：当前处理人{}和操作人{}不一致，进入下一步签收前必须检查上一处理人{}的处理结果，上一结果未提供",
                    get_user_name(&conn, current_h), operator_name, get_user_name(&conn, current_h)
                ));
            } else {
                previous_result = req.previous_handler_result.clone();
            }
        }
    }

    if req.to_status == "signed" && !conflict {
        let mut missing: Vec<&str> = Vec::new();
        if app.health_check_status != "passed" {
            missing.push("健康检查报告未通过");
        }
        if app.pickup_confirm_status != "confirmed" {
            missing.push("接回确认未完成");
        }
        if req.evidence.is_none() {
            missing.push("缺少证据链上传");
        }
        if !missing.is_empty() {
            preserved_status = Some(app.status.clone());
            final_status = app.status.clone();
            conflict = true;
            need_correction = req.previous_handler_result.as_ref().map(|_| operator_name.clone()).or_else(|| {
                app.current_handler.as_ref().map(|h| format!("{}({})", get_user_name(&conn, h), h))
            });
            action = "材料缺失-退回补正";
            reason_str = Some(format!("签收前校验失败，缺少：{}", missing.join("、")));
        } else {
            action = "签收完成";
            evidence_str = req.evidence.as_ref().map(|e| e.to_string());
        }
    }

    if req.to_status == "abnormal_return" && !conflict {
        if req.return_opinion.is_none() {
            preserved_status = Some(app.status.clone());
            final_status = app.status.clone();
            conflict = true;
            need_correction = Some(format!("{}({})", operator_name, req.operator_id));
            action = "退回未填写意见";
            reason_str = Some("退回补正操作必须填写退回意见".to_string());
        } else {
            action = "退回补正";
            reason_str = req.return_opinion.clone();
            let target_h = app.current_handler.clone().unwrap_or_else(|| req.operator_id.clone());
            let target_name = get_user_name(&conn, &target_h);
            correction_target = Some(format!("{}({})", target_name, target_h));

            let corr_id = Uuid::new_v4().to_string();
            conn.execute(
                r#"INSERT INTO correction_requests
                (id, application_id, clue_no, requester_id, requester_name,
                 target_handler, reason, field_list, status, created_at)
                VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)"#,
                params![
                    corr_id, app.id, app.clue_no,
                    req.operator_id, operator_name,
                    correction_target.clone().unwrap(),
                    req.return_opinion.clone().unwrap(),
                    json!(["health_check_report", "pickup_confirmation", "evidence_chain"]).to_string(),
                    "pending", now.to_rfc3339()
                ],
            ).unwrap();
        }
    }

    if req.to_status == "pending_sign" && !conflict {
        if req.correction_reason.is_none() {
            preserved_status = Some(app.status.clone());
            final_status = app.status.clone();
            conflict = true;
            need_correction = Some(format!("{}({})", operator_name, req.operator_id));
            action = "补正原因缺失";
            reason_str = Some("状态改为待签收（补正）必须填写补正原因".to_string());
        } else {
            action = "补正材料";
            reason_str = req.correction_reason.clone();
        }
    }

    if !conflict {
        let mut health = app.health_check_status;
        let mut pickup = app.pickup_confirm_status;
        if let Some(h) = req.health_check_status { health = h; }
        if let Some(p) = req.pickup_confirm_status { pickup = p; }

        conn.execute(
            r#"UPDATE foster_applications SET
                status = ?1, health_check_status = ?2, pickup_confirm_status = ?3,
                updated_at = ?4, is_overdue = CASE WHEN ?1 = 'signed' THEN 0 ELSE is_overdue END
                WHERE id = ?5"#,
            params![final_status, health, pickup, now.to_rfc3339(), app.id],
        ).unwrap();
    }

    let log_id = Uuid::new_v4().to_string();
    conn.execute(
        r#"INSERT INTO audit_logs
        (id, application_id, clue_no, operator_id, operator_name, action,
         from_status, to_status, reason, evidence, correction_target,
         previous_result, status_conflict, created_at)
        VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14)"#,
        params![
            log_id, app.id, app.clue_no,
            req.operator_id, operator_name, action,
            Some(app.status), Some(final_status.clone()),
            reason_str, evidence_str, correction_target,
            previous_result, if conflict { 1 } else { 0 },
            now.to_rfc3339()
        ],
    ).unwrap();

    let resp = UpdateStatusResponse {
        success: !conflict,
        conflict,
        message: if conflict {
            format!("操作失败：{}", preserved_status.as_ref().map(|_| "状态冲突/校验未通过，原值已保留".to_string()).unwrap_or_default())
        } else {
            format!("状态已更新为：{}", match final_status.as_str() {
                "signed" => "签收完成",
                "abnormal_return" => "异常回传",
                _ => "待签收",
            })
        },
        need_correction_from: need_correction,
        preserved_status,
    };
    Json(ApiResponse::ok(resp))
}

async fn get_audit_logs(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
) -> Json<ApiResponse<Vec<AuditLog>>> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn.prepare(
        r#"SELECT id, application_id, clue_no, operator_id, operator_name, action,
           from_status, to_status, reason, evidence, correction_target,
           previous_result, status_conflict, created_at
           FROM audit_logs WHERE application_id = ?1 ORDER BY created_at DESC"#
    ).unwrap();
    let rows = stmt.query_map(params![id], |row| {
        Ok(AuditLog {
            id: row.get(0)?,
            application_id: row.get(1)?,
            clue_no: row.get(2)?,
            operator_id: row.get(3)?,
            operator_name: row.get(4)?,
            action: row.get(5)?,
            from_status: row.get(6)?,
            to_status: row.get(7)?,
            reason: row.get(8)?,
            evidence: row.get(9)?,
            correction_target: row.get(10)?,
            previous_result: row.get(11)?,
            status_conflict: row.get(12)?,
            created_at: row.get(13)?,
        })
    }).unwrap();
    let mut logs: Vec<AuditLog> = Vec::new();
    for row in rows { if let Ok(l) = row { logs.push(l); } }
    Json(ApiResponse::ok(logs))
}

async fn get_corrections(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
) -> Json<ApiResponse<Vec<CorrectionRequest>>> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn.prepare(
        r#"SELECT id, application_id, clue_no, requester_id, requester_name,
           target_handler, reason, field_list, status, created_at, resolved_at
           FROM correction_requests WHERE application_id = ?1 ORDER BY created_at DESC"#
    ).unwrap();
    let rows = stmt.query_map(params![id], |row| {
        Ok(CorrectionRequest {
            id: row.get(0)?,
            application_id: row.get(1)?,
            clue_no: row.get(2)?,
            requester_id: row.get(3)?,
            requester_name: row.get(4)?,
            target_handler: row.get(5)?,
            reason: row.get(6)?,
            field_list: row.get(7)?,
            status: row.get(8)?,
            created_at: row.get(9)?,
            resolved_at: row.get(10)?,
        })
    }).unwrap();
    let mut list: Vec<CorrectionRequest> = Vec::new();
    for row in rows { if let Ok(c) = row { list.push(c); } }
    Json(ApiResponse::ok(list))
}

async fn resolve_correction(
    State(state): State<AppState>,
    axum::extract::Path(cid): axum::extract::Path<String>,
    Json(body): Json<serde_json::Value>,
) -> Json<ApiResponse<String>> {
    let conn = state.conn.lock().unwrap();
    let operator_id = body["operator_id"].as_str().unwrap_or("");
    let operator_name = get_user_name(&conn, operator_id);
    let note = body["note"].as_str().unwrap_or("已完成补正");
    let now = Utc::now();

    let app_id = conn.query_row(
        "SELECT application_id FROM correction_requests WHERE id = ?1",
        params![cid],
        |row| row.get::<_, String>(0),
    ).unwrap();

    conn.execute(
        "UPDATE correction_requests SET status = 'resolved', resolved_at = ?1 WHERE id = ?2",
        params![now.to_rfc3339(), cid],
    ).unwrap();

    let log_id = Uuid::new_v4().to_string();
    let clue = conn.query_row(
        "SELECT clue_no FROM foster_applications WHERE id = ?1",
        params![app_id],
        |row| row.get::<_, String>(0),
    ).unwrap_or_default();
    conn.execute(
        r#"INSERT INTO audit_logs
        (id, application_id, clue_no, operator_id, operator_name, action,
         from_status, to_status, reason, status_conflict, created_at)
        VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)"#,
        params![
            log_id, app_id, clue,
            operator_id, operator_name, "补正完成",
            "abnormal_return", "pending_sign",
            Some(note.to_string()), 0, now.to_rfc3339()
        ],
    ).unwrap();

    conn.execute(
        "UPDATE foster_applications SET status = 'pending_sign', updated_at = ?1 WHERE id = ?2",
        params![now.to_rfc3339(), app_id],
    ).unwrap();

    Json(ApiResponse::ok("补正已完成，状态已恢复为待签收".to_string()))
}

async fn batch_import(
    State(state): State<AppState>,
    Json(req): Json<BatchImportRequest>,
) -> Json<ApiResponse<BatchImportResponse>> {
    let conn = state.conn.lock().unwrap();
    let batch_id = Uuid::new_v4().to_string();
    let now = Utc::now();
    let mut success_count = 0i32;
    let mut failed_count = 0i32;
    let mut items: Vec<BatchImportResultItem> = Vec::new();

    for item in &req.items {
        let mut err: Option<String> = None;
        let mut clue_out: Option<String> = None;

        if item.pet_age <= 0 || item.pet_age > 30 {
            err = Some(format!("字段校验失败：宠物年龄必须在1-30之间，收到值：{}", item.pet_age));
        } else if find_app_by_clue(&conn, &item.clue_no.clone().unwrap_or_default()).is_some() {
            err = Some(format!("线索编号重复：{} 已存在", item.clue_no.clone().unwrap_or_default()));
        } else if item.owner_phone.len() < 11 {
            err = Some("字段校验失败：主人手机号长度不足11位".to_string());
        }

        let success = err.is_none();
        if success {
            let clue = item.clue_no.clone().unwrap();
            let id = format!("FA{}", Uuid::new_v4().to_string().replace("-", "").get(0..8).unwrap());
            let deadline = now.checked_add_signed(Duration::days(2)).unwrap().to_rfc3339();
            let r = conn.execute(
                r#"INSERT INTO foster_applications
                (id, clue_no, owner_name, owner_phone, pet_name, pet_type, pet_breed,
                 pet_age, pet_gender, appointment_date, start_date, end_date, status,
                 health_check_status, pickup_confirm_status, current_handler, deadline,
                 is_overdue, created_at, updated_at)
                VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20)"#,
                params![
                    id, clue, item.owner_name, item.owner_phone, item.pet_name,
                    item.pet_type, item.pet_breed, item.pet_age, item.pet_gender,
                    item.appointment_date, item.start_date, item.end_date,
                    "pending_sign", "pending", "pending",
                    None::<String>, deadline, 0,
                    now.to_rfc3339(), now.to_rfc3339()
                ],
            );
            if r.is_ok() {
                success_count += 1;
                clue_out = Some(clue);
            } else {
                err = Some(format!("数据库写入失败：{}", r.err().unwrap()));
                failed_count += 1;
            }
        } else {
            failed_count += 1;
        }

        let item_id = Uuid::new_v4().to_string();
        conn.execute(
            r#"INSERT INTO batch_import_items
            (id, batch_id, clue_no, row_index, success, error_message, created_at)
            VALUES (?1,?2,?3,?4,?5,?6,?7)"#,
            params![item_id, batch_id, clue_out.clone(), item.row_index,
                    if success { 1 } else { 0 }, err.clone(), now.to_rfc3339()],
        ).unwrap();

        items.push(BatchImportResultItem {
            row_index: item.row_index,
            clue_no: clue_out,
            success,
            error_message: err,
        });
    }

    conn.execute(
        r#"INSERT INTO batch_imports
        (id, filename, operator_id, operator_name, total_count,
         success_count, failed_count, created_at)
        VALUES (?1,?2,?3,?4,?5,?6,?7,?8)"#,
        params![
            batch_id, req.filename, req.operator_id, req.operator_name,
            req.items.len() as i32, success_count, failed_count, now.to_rfc3339()
        ],
    ).unwrap();

    Json(ApiResponse::ok(BatchImportResponse {
        batch_id: batch_id.clone(),
        total_count: req.items.len() as i32,
        success_count,
        failed_count,
        items,
    }))
}

async fn list_batch_records(
    State(state): State<AppState>,
) -> Json<ApiResponse<Vec<BatchImportRecord>>> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn.prepare(
        r#"SELECT id, filename, operator_id, operator_name, total_count,
           success_count, failed_count, created_at
           FROM batch_imports ORDER BY created_at DESC"#
    ).unwrap();
    let rows = stmt.query_map([], |row| {
        Ok(BatchImportRecord {
            id: row.get(0)?,
            filename: row.get(1)?,
            operator_id: row.get(2)?,
            operator_name: row.get(3)?,
            total_count: row.get(4)?,
            success_count: row.get(5)?,
            failed_count: row.get(6)?,
            created_at: row.get(7)?,
        })
    }).unwrap();
    let mut list: Vec<BatchImportRecord> = Vec::new();
    for row in rows { if let Ok(r) = row { list.push(r); } }
    Json(ApiResponse::ok(list))
}

async fn get_batch_detail(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
) -> Json<ApiResponse<serde_json::Value>> {
    let conn = state.conn.lock().unwrap();
    let record = conn.query_row(
        r#"SELECT id, filename, operator_id, operator_name, total_count,
           success_count, failed_count, created_at
           FROM batch_imports WHERE id = ?1"#,
        params![id],
        |row| {
            Ok(json!({
                "id": row.get::<_, String>(0)?,
                "filename": row.get::<_, String>(1)?,
                "operator_id": row.get::<_, String>(2)?,
                "operator_name": row.get::<_, String>(3)?,
                "total_count": row.get::<_, i32>(4)?,
                "success_count": row.get::<_, i32>(5)?,
                "failed_count": row.get::<_, i32>(6)?,
                "created_at": row.get::<_, String>(7)?,
            }))
        },
    ).unwrap_or(json!({}));

    let mut stmt = conn.prepare(
        r#"SELECT row_index, clue_no, success, error_message, created_at
           FROM batch_import_items WHERE batch_id = ?1 ORDER BY row_index"#
    ).unwrap();
    let rows = stmt.query_map(params![id], |row| {
        let success_i: i32 = row.get(2)?;
        Ok(json!({
            "row_index": row.get::<_, i32>(0)?,
            "clue_no": row.get::<_, Option<String>>(1)?,
            "success": success_i == 1,
            "error_message": row.get::<_, Option<String>>(3)?,
            "created_at": row.get::<_, String>(4)?,
        }))
    }).unwrap();
    let mut items: Vec<serde_json::Value> = Vec::new();
    for row in rows { if let Ok(r) = row { items.push(r); } }

    Json(ApiResponse::ok(json!({
        "record": record,
        "items": items,
    })))
}
