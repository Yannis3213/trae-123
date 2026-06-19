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
        .route("/api/config", get(get_system_config))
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

fn map_foster_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<FosterApplication> {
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
        current_handler_name: row.get(16)?,
        deadline: row.get(17)?,
        is_overdue: row.get(18)?,
        last_conflict_reason: row.get(19)?,
        last_correction_target: row.get(20)?,
        last_preserved_status: row.get(21)?,
        created_at: row.get(22)?,
        updated_at: row.get(23)?,
    })
}

const APP_FIELDS: &str = r#"id, clue_no, owner_name, owner_phone, pet_name, pet_type, pet_breed,
    pet_age, pet_gender, appointment_date, start_date, end_date, status,
    health_check_status, pickup_confirm_status, current_handler, current_handler_name,
    deadline, is_overdue, last_conflict_reason, last_correction_target,
    last_preserved_status, created_at, updated_at"#;

fn find_app(conn: &rusqlite::Connection, id: &str) -> Option<FosterApplication> {
    let sql = format!("SELECT {} FROM foster_applications WHERE id = ?1", APP_FIELDS);
    conn.query_row(&sql, params![id], map_foster_row).ok()
}

fn find_app_by_clue(conn: &rusqlite::Connection, clue: &str) -> Option<FosterApplication> {
    let sql = format!("SELECT {} FROM foster_applications WHERE clue_no = ?1", APP_FIELDS);
    conn.query_row(&sql, params![clue], map_foster_row).ok()
}

fn get_user_name(conn: &rusqlite::Connection, uid: &str) -> String {
    conn.query_row(
        "SELECT real_name FROM users WHERE id = ?1",
        params![uid],
        |row| row.get::<_, String>(0),
    ).unwrap_or_else(|_| "未知".to_string())
}

fn format_handler(name: &str, id: &str) -> String {
    format!("{}({})", name, id)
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

fn write_audit(conn: &rusqlite::Connection, audit: &AuditLog) {
    conn.execute(
        r#"INSERT INTO audit_logs
        (id, application_id, clue_no, operator_id, operator_name, action, action_type,
         from_status, to_status, reason, evidence, correction_target,
         previous_handler_id, previous_result, status_conflict, preserved_status, created_at)
        VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17)"#,
        params![
            audit.id, audit.application_id, audit.clue_no,
            audit.operator_id, audit.operator_name, audit.action, audit.action_type,
            audit.from_status, audit.to_status, audit.reason, audit.evidence,
            audit.correction_target, audit.previous_handler_id, audit.previous_result,
            audit.status_conflict, audit.preserved_status, audit.created_at,
        ],
    ).unwrap();
}

fn write_correction(conn: &rusqlite::Connection, corr: &CorrectionRequest) {
    conn.execute(
        r#"INSERT INTO correction_requests
        (id, application_id, clue_no, requester_id, requester_name,
         target_handler, target_handler_id, reason, field_list,
         conflict_type, status, created_at)
        VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)"#,
        params![
            corr.id, corr.application_id, corr.clue_no,
            corr.requester_id, corr.requester_name,
            corr.target_handler, corr.target_handler_id,
            corr.reason, corr.field_list, corr.conflict_type,
            corr.status, corr.created_at,
        ],
    ).unwrap();
}

async fn list_applications(
    State(state): State<AppState>,
    Query(q): Query<ApplicationQueryParams>,
) -> Json<ApiResponse<Vec<FosterApplication>>> {
    let conn = state.conn.lock().unwrap();
    let mut sql = format!("SELECT {} FROM foster_applications WHERE 1=1", APP_FIELDS);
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
    let rows = stmt.query_map(param_refs.as_slice(), map_foster_row).unwrap();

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

    let handler_name = req.handler_id.as_ref().map(|h| get_user_name(&conn, h));

    conn.execute(
        r#"INSERT INTO foster_applications
        (id, clue_no, owner_name, owner_phone, pet_name, pet_type, pet_breed,
         pet_age, pet_gender, appointment_date, start_date, end_date, status,
         health_check_status, pickup_confirm_status, current_handler, current_handler_name,
         deadline, is_overdue, last_conflict_reason, last_correction_target,
         last_preserved_status, created_at, updated_at)
        VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,
                ?18,?19,?20,?21,?22,?23,?24)"#,
        params![
            id, req.clue_no, req.owner_name, req.owner_phone, req.pet_name,
            req.pet_type, req.pet_breed, req.pet_age, req.pet_gender,
            req.appointment_date, req.start_date, req.end_date,
            "pending_sign", "pending", "pending",
            req.handler_id, handler_name,
            deadline, 0,
            None::<String>, None::<String>, None::<String>,
            now.to_rfc3339(), now.to_rfc3339()
        ],
    ).unwrap();

    let log_id = Uuid::new_v4().to_string();
    let op_name = req.handler_id.as_ref().map(|h| get_user_name(&conn, h)).unwrap_or("系统".to_string());
    write_audit(&conn, &AuditLog {
        id: log_id,
        application_id: Some(id.clone()),
        clue_no: Some(req.clue_no.clone()),
        operator_id: req.handler_id.clone().unwrap_or("system".to_string()),
        operator_name: op_name,
        action: "创建登记".to_string(),
        action_type: "create".to_string(),
        from_status: None,
        to_status: Some("pending_sign".to_string()),
        reason: None,
        evidence: None,
        correction_target: None,
        previous_handler_id: None,
        previous_result: None,
        status_conflict: 0,
        preserved_status: None,
        created_at: now.to_rfc3339(),
    });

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
    let now_str = now.to_rfc3339();
    let operator_name = get_user_name(&conn, &req.operator_id);

    // 统一冲突检测：按优先级 处理人冲突 -> 材料缺失 -> 退回无意见 -> 补正无原因
    let mut conflict_type: Option<&str> = None;        // handler / missing_evidence / return_no_opinion / correction_no_reason
    let mut conflict_reason: Option<String> = None;
    let mut target_handler_id: Option<String> = None;  // 补正目标ID
    let mut target_handler_name: Option<String> = None;// 补正目标姓名
    let mut action_label: &str = "";
    let mut action_type: &str = "status_change";

    let current_h_id = app.current_handler.clone();
    let current_h_name = app.current_handler_name.clone();

    // 规则1：签收时 处理人不一致 + 未提供上一处理人结果 -> 冲突，补正目标=当前处理人
    if req.to_status == "signed" {
        if let Some(cur_id) = &current_h_id {
            if cur_id != &req.operator_id && req.previous_handler_result.is_none() {
                conflict_type = Some("handler_conflict");
                target_handler_id = Some(cur_id.clone());
                target_handler_name = current_h_name.clone();
                let t_name = target_handler_name.clone().unwrap_or("未知".to_string());
                conflict_reason = Some(format!(
                    "状态冲突：当前处理人 {} 与操作人 {} 不一致，进入签收前必须检查上一处理人 {} 的处理结果，上一结果未提供",
                    t_name, operator_name, t_name
                ));
                action_label = "状态冲突-保留原值";
                action_type = "conflict_handler";
            }
        }
    }

    // 规则2：签收时 材料/健康/接回 校验未通过 -> 冲突，补正目标=当前处理人(或操作人如果有前手结果)
    if req.to_status == "signed" && conflict_type.is_none() {
        let mut missing: Vec<&str> = Vec::new();
        if app.health_check_status != "passed" { missing.push("健康检查报告未通过"); }
        if app.pickup_confirm_status != "confirmed" { missing.push("接回确认未完成"); }
        if req.evidence.is_none() { missing.push("缺少证据链上传"); }
        if !missing.is_empty() {
            conflict_type = Some("missing_evidence");
            // 如果是处理人自己操作，补正目标就是他自己；如果带了前手结果由第二人操作，补正目标仍是当前处理人
            let tid = current_h_id.clone().unwrap_or_else(|| req.operator_id.clone());
            let tname = current_h_name.clone().unwrap_or_else(|| operator_name.clone());
            target_handler_id = Some(tid);
            target_handler_name = Some(tname);
            conflict_reason = Some(format!("签收前校验失败，缺少：{}", missing.join("、")));
            action_label = "材料缺失-退回补正";
            action_type = "conflict_missing";
        }
    }

    // 规则3：异常回传时 未填退回意见 -> 冲突，补正目标=操作人自己
    if req.to_status == "abnormal_return" && conflict_type.is_none() {
        if req.return_opinion.is_none() {
            conflict_type = Some("return_no_opinion");
            target_handler_id = Some(req.operator_id.clone());
            target_handler_name = Some(operator_name.clone());
            conflict_reason = Some("退回补正操作必须填写退回意见".to_string());
            action_label = "退回未填写意见";
            action_type = "conflict_return";
        }
    }

    // 规则4：待签收(补正) 未填补正原因 -> 冲突，补正目标=操作人自己
    if req.to_status == "pending_sign" && conflict_type.is_none() {
        if req.correction_reason.is_none() {
            conflict_type = Some("correction_no_reason");
            target_handler_id = Some(req.operator_id.clone());
            target_handler_name = Some(operator_name.clone());
            conflict_reason = Some("状态改为待签收（补正）必须填写补正原因".to_string());
            action_label = "补正原因缺失";
            action_type = "conflict_correction";
        }
    }

    let is_conflict = conflict_type.is_some();
    let preserved_status = if is_conflict { Some(app.status.clone()) } else { None };
    let final_status = if is_conflict { app.status.clone() } else { req.to_status.clone() };

    let need_correction_display = if is_conflict {
        match (&target_handler_name, &target_handler_id) {
            (Some(n), Some(i)) => Some(format_handler(n, i)),
            _ => None,
        }
    } else { None };

    // 写审计日志(统一)
    let log_id = Uuid::new_v4().to_string();
    let evidence_str = req.evidence.as_ref().map(|e| e.to_string());
    let reason_for_log = if is_conflict {
        conflict_reason.clone()
    } else if req.to_status == "abnormal_return" {
        req.return_opinion.clone()
    } else if req.to_status == "pending_sign" {
        req.correction_reason.clone()
    } else {
        None
    };
    let prev_handler_id_for_log = current_h_id.clone();
    let prev_result_for_log = req.previous_handler_result.clone();
    let correction_target_display = if is_conflict {
        need_correction_display.clone()
    } else if req.to_status == "abnormal_return" {
        // 正常退回时，目标=当前处理人
        match (&current_h_name, &current_h_id) {
            (Some(n), Some(i)) => Some(format_handler(n, i)),
            _ => None,
        }
    } else { None };

    let action_final = if is_conflict {
        action_label
    } else {
        match req.to_status.as_str() {
            "signed" => "签收完成",
            "abnormal_return" => "退回补正",
            "pending_sign" => "补正材料",
            _ => "状态变更",
        }
    };
    let action_type_final = if is_conflict { action_type } else { "status_change" };

    write_audit(&conn, &AuditLog {
        id: log_id,
        application_id: Some(app.id.clone()),
        clue_no: Some(app.clue_no.clone()),
        operator_id: req.operator_id.clone(),
        operator_name: operator_name.clone(),
        action: action_final.to_string(),
        action_type: action_type_final.to_string(),
        from_status: Some(app.status.clone()),
        to_status: Some(final_status.clone()),
        reason: reason_for_log.clone(),
        evidence: evidence_str.clone(),
        correction_target: correction_target_display.clone(),
        previous_handler_id: prev_handler_id_for_log,
        previous_result: prev_result_for_log,
        status_conflict: if is_conflict { 1 } else { 0 },
        preserved_status: preserved_status.clone(),
        created_at: now_str.clone(),
    });

    // 冲突时：写 correction_requests + 更新主表三字段
    if is_conflict {
        let corr_id = Uuid::new_v4().to_string();
        let conflict_type_str = conflict_type.unwrap_or("unknown");
        let field_list = match conflict_type_str {
            "handler_conflict" => json!(["previous_handler_result"]).to_string(),
            "missing_evidence" => json!(["health_check_report", "pickup_confirmation", "evidence_chain"]).to_string(),
            "return_no_opinion" => json!(["return_opinion"]).to_string(),
            "correction_no_reason" => json!(["correction_reason"]).to_string(),
            _ => json!(["unknown"]).to_string(),
        };

        let target_disp = match (&target_handler_name, &target_handler_id) {
            (Some(n), Some(i)) => format_handler(n, i),
            _ => "未知".to_string(),
        };

        write_correction(&conn, &CorrectionRequest {
            id: corr_id,
            application_id: app.id.clone(),
            clue_no: app.clue_no.clone(),
            requester_id: req.operator_id.clone(),
            requester_name: operator_name.clone(),
            target_handler: target_disp.clone(),
            target_handler_id: target_handler_id.clone(),
            reason: conflict_reason.clone().unwrap_or_default(),
            field_list,
            conflict_type: conflict_type_str.to_string(),
            status: "pending".to_string(),
            created_at: now_str.clone(),
            resolved_at: None,
        });

        // 更新主表三字段
        conn.execute(
            r#"UPDATE foster_applications
            SET last_conflict_reason = ?1,
                last_correction_target = ?2,
                last_preserved_status = ?3,
                updated_at = ?4
            WHERE id = ?5"#,
            params![
                conflict_reason.clone(),
                target_disp,
                preserved_status.clone(),
                now_str,
                app.id
            ],
        ).unwrap();

        let resp = UpdateStatusResponse {
            success: false,
            conflict: true,
            message: format!("操作失败：{}", conflict_reason.clone().unwrap_or_default()),
            need_correction_from: need_correction_display,
            preserved_status,
            conflict_reason,
        };
        return Json(ApiResponse::ok(resp));
    }

    // 正常流转：更新状态 + 清空冲突三字段 + 更新处理人姓名(如果有新分配)
    let mut health = app.health_check_status;
    let mut pickup = app.pickup_confirm_status;
    if let Some(h) = req.health_check_status.clone() { health = h; }
    if let Some(p) = req.pickup_confirm_status.clone() { pickup = p; }

    // 签收时如果带了前手结果且操作人不是当前处理人，则变更处理人为当前操作人
    let new_handler_id = if req.to_status == "signed" && current_h_id.as_deref() != Some(&req.operator_id) {
        Some(req.operator_id.clone())
    } else {
        current_h_id.clone()
    };
    let new_handler_name = new_handler_id.as_ref().map(|h| get_user_name(&conn, h));

    conn.execute(
        r#"UPDATE foster_applications
        SET status = ?1,
            health_check_status = ?2,
            pickup_confirm_status = ?3,
            current_handler = ?4,
            current_handler_name = ?5,
            updated_at = ?6,
            is_overdue = CASE WHEN ?1 = 'signed' THEN 0 ELSE is_overdue END,
            last_conflict_reason = NULL,
            last_correction_target = NULL,
            last_preserved_status = NULL
        WHERE id = ?7"#,
        params![
            final_status, health, pickup,
            new_handler_id, new_handler_name,
            now_str, app.id
        ],
    ).unwrap();

    // 正常退回时也需要写一条 correction_requests (状态待处理，类型 return)
    if req.to_status == "abnormal_return" {
        let corr_id = Uuid::new_v4().to_string();
        let target_disp = correction_target_display.clone().unwrap_or_default();
        write_correction(&conn, &CorrectionRequest {
            id: corr_id,
            application_id: app.id.clone(),
            clue_no: app.clue_no.clone(),
            requester_id: req.operator_id.clone(),
            requester_name: operator_name.clone(),
            target_handler: target_disp,
            target_handler_id: current_h_id.clone(),
            reason: reason_for_log.clone().unwrap_or_default(),
            field_list: json!(["health_check_report", "pickup_confirmation", "evidence_chain"]).to_string(),
            conflict_type: "return".to_string(),
            status: "pending".to_string(),
            created_at: now_str,
            resolved_at: None,
        });
    }

    let resp = UpdateStatusResponse {
        success: true,
        conflict: false,
        message: format!("状态已更新为：{}", match final_status.as_str() {
            "signed" => "签收完成",
            "abnormal_return" => "异常回传",
            _ => "待签收",
        }),
        need_correction_from: None,
        preserved_status: None,
        conflict_reason: None,
    };
    Json(ApiResponse::ok(resp))
}

async fn get_audit_logs(
    State(state): State<AppState>,
    axum::extract::Path(id): axum::extract::Path<String>,
) -> Json<ApiResponse<Vec<AuditLog>>> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn.prepare(
        r#"SELECT id, application_id, clue_no, operator_id, operator_name, action, action_type,
           from_status, to_status, reason, evidence, correction_target,
           previous_handler_id, previous_result, status_conflict, preserved_status, created_at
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
            action_type: row.get(6)?,
            from_status: row.get(7)?,
            to_status: row.get(8)?,
            reason: row.get(9)?,
            evidence: row.get(10)?,
            correction_target: row.get(11)?,
            previous_handler_id: row.get(12)?,
            previous_result: row.get(13)?,
            status_conflict: row.get(14)?,
            preserved_status: row.get(15)?,
            created_at: row.get(16)?,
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
           target_handler, target_handler_id, reason, field_list, conflict_type,
           status, created_at, resolved_at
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
            target_handler_id: row.get(6)?,
            reason: row.get(7)?,
            field_list: row.get(8)?,
            conflict_type: row.get(9)?,
            status: row.get(10)?,
            created_at: row.get(11)?,
            resolved_at: row.get(12)?,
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
    let now_str = now.to_rfc3339();

    let app_id = conn.query_row(
        "SELECT application_id FROM correction_requests WHERE id = ?1",
        params![cid],
        |row| row.get::<_, String>(0),
    ).unwrap();

    conn.execute(
        "UPDATE correction_requests SET status = 'resolved', resolved_at = ?1 WHERE id = ?2",
        params![now_str, cid],
    ).unwrap();

    // 恢复待签收状态 + 清空冲突三字段
    let handler_name = if !operator_id.is_empty() {
        Some(get_user_name(&conn, operator_id))
    } else { None };
    conn.execute(
        r#"UPDATE foster_applications
        SET status = 'pending_sign',
            current_handler = ?1,
            current_handler_name = ?2,
            updated_at = ?3,
            last_conflict_reason = NULL,
            last_correction_target = NULL,
            last_preserved_status = NULL
        WHERE id = ?4"#,
        params![
            if operator_id.is_empty() { None } else { Some(operator_id) },
            handler_name,
            now_str,
            app_id
        ],
    ).unwrap();

    let clue = conn.query_row(
        "SELECT clue_no FROM foster_applications WHERE id = ?1",
        params![app_id],
        |row| row.get::<_, String>(0),
    ).unwrap_or_default();

    write_audit(&conn, &AuditLog {
        id: Uuid::new_v4().to_string(),
        application_id: Some(app_id.clone()),
        clue_no: Some(clue),
        operator_id: operator_id.to_string(),
        operator_name,
        action: "补正完成".to_string(),
        action_type: "correction_resolved".to_string(),
        from_status: Some("abnormal_return".to_string()),
        to_status: Some("pending_sign".to_string()),
        reason: Some(note.to_string()),
        evidence: None,
        correction_target: None,
        previous_handler_id: None,
        previous_result: None,
        status_conflict: 0,
        preserved_status: None,
        created_at: now_str,
    });

    Json(ApiResponse::ok("补正已完成，状态已恢复为待签收".to_string()))
}

async fn batch_import(
    State(state): State<AppState>,
    Json(req): Json<BatchImportRequest>,
) -> Json<ApiResponse<BatchImportResponse>> {
    let conn = state.conn.lock().unwrap();
    let batch_id = Uuid::new_v4().to_string();
    let now = Utc::now();
    let now_str = now.to_rfc3339();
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
                 health_check_status, pickup_confirm_status, current_handler, current_handler_name,
                 deadline, is_overdue, last_conflict_reason, last_correction_target,
                 last_preserved_status, created_at, updated_at)
                VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,
                        ?18,?19,?20,?21,?22,?23,?24)"#,
                params![
                    id, clue, item.owner_name, item.owner_phone, item.pet_name,
                    item.pet_type, item.pet_breed, item.pet_age, item.pet_gender,
                    item.appointment_date, item.start_date, item.end_date,
                    "pending_sign", "pending", "pending",
                    None::<String>, None::<String>,
                    deadline, 0,
                    None::<String>, None::<String>, None::<String>,
                    now_str.clone(), now_str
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
                    if success { 1 } else { 0 }, err.clone(), now_str],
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
            req.items.len() as i32, success_count, failed_count, now_str
        ],
    ).unwrap();

    // 批量审计日志
    let audit_id = Uuid::new_v4().to_string();
    write_audit(&conn, &AuditLog {
        id: audit_id,
        application_id: None,
        clue_no: None,
        operator_id: req.operator_id.clone(),
        operator_name: req.operator_name.clone(),
        action: format!("批量导入：{}", req.filename),
        action_type: "batch_import".to_string(),
        from_status: None,
        to_status: None,
        reason: Some(format!("成功 {} 条，失败 {} 条", success_count, failed_count)),
        evidence: None,
        correction_target: None,
        previous_handler_id: None,
        previous_result: None,
        status_conflict: 0,
        preserved_status: None,
        created_at: now_str,
    });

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
) -> Json<ApiResponse<Vec<BatchImportResultItem>>> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn.prepare(
        r#"SELECT row_index, clue_no, success, error_message
           FROM batch_import_items WHERE batch_id = ?1 ORDER BY row_index ASC"#
    ).unwrap();
    let rows = stmt.query_map(params![id], |row| {
        Ok(BatchImportResultItem {
            row_index: row.get(0)?,
            clue_no: row.get(1)?,
            success: row.get::<_, i32>(2)? == 1,
            error_message: row.get(3)?,
        })
    }).unwrap();
    let mut list: Vec<BatchImportResultItem> = Vec::new();
    for row in rows { if let Ok(r) = row { list.push(r); } }
    Json(ApiResponse::ok(list))
}

async fn get_system_config(
    State(state): State<AppState>,
    headers: axum::http::HeaderMap,
) -> Json<ApiResponse<SystemConfigDetail>> {
    let conn = state.conn.lock().unwrap();
    let get_value = |key: &str| -> String {
        conn.query_row(
            "SELECT value FROM system_config WHERE key = ?1",
            params![key],
            |row| row.get::<_, String>(0),
        ).unwrap_or_default()
    };
    let origins_raw = get_value("allowed_origins");
    let origins: Vec<String> = serde_json::from_str(&origins_raw).unwrap_or_else(|_| {
        origins_raw.split(',').map(|s| s.trim().to_string()).collect()
    });
    let config = SystemConfig {
        frontend_port: get_value("frontend_port"),
        backend_port: get_value("backend_port"),
        api_base_url: get_value("api_base_url"),
        allowed_origins: origins.clone(),
        data_version: get_value("data_version"),
        db_path: get_value("db_path"),
        initialized_at: get_value("initialized_at"),
    };

    let init_audit = conn.query_row(
        r#"SELECT id, application_id, clue_no, operator_id, operator_name, action, action_type,
           from_status, to_status, reason, evidence, correction_target,
           previous_handler_id, previous_result, status_conflict, preserved_status, created_at
           FROM audit_logs WHERE action_type = 'config_init' ORDER BY created_at ASC LIMIT 1"#,
        [],
        |row| {
            Ok(AuditLog {
                id: row.get(0)?,
                application_id: row.get(1)?,
                clue_no: row.get(2)?,
                operator_id: row.get(3)?,
                operator_name: row.get(4)?,
                action: row.get(5)?,
                action_type: row.get(6)?,
                from_status: row.get(7)?,
                to_status: row.get(8)?,
                reason: row.get(9)?,
                evidence: row.get(10)?,
                correction_target: row.get(11)?,
                previous_handler_id: row.get(12)?,
                previous_result: row.get(13)?,
                status_conflict: row.get(14)?,
                preserved_status: row.get(15)?,
                created_at: row.get(16)?,
            })
        },
    ).ok();

    let request_origin = headers
        .get("origin")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_string());
    let matched_origin = request_origin.as_ref().and_then(|o| {
        origins.iter().find(|allowed| *allowed == o).cloned()
    });
    let is_allowed = matched_origin.is_some();
    let cors_match = CorsMatchInfo {
        request_origin: request_origin.clone(),
        is_allowed,
        matched_origin,
    };

    Json(ApiResponse::ok(SystemConfigDetail {
        config,
        init_audit,
        cors_match,
    }))
}
