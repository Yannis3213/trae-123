use axum::{
    extract::{Path, State, Query},
    Json,
};
use serde::{Deserialize, Serialize};
use crate::db::DbPool;
use crate::models::{DrillPlan, Attachment, ProcessingLog, AuditNote, AnomalyCause, Role, Status};
use crate::utils::{
    ApiResponse, is_overdue, is_approaching, check_evidence_required,
    validate_role_permission, check_status_transition, get_user_role,
    insert_processing_log, insert_audit_note, insert_anomaly_cause, now_str,
    normalize_datetime_str,
};

const BUSINESS_TYPE: &str = "plan";
const APPROACHING_THRESHOLD_DAYS: i64 = 2;

#[derive(Debug, Deserialize)]
pub struct ListQuery {
    pub status: Option<String>,
    pub keyword: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct PlanWithFlags {
    #[serde(flatten)]
    pub base: DrillPlan,
    pub overdue: bool,
    pub approaching: bool,
}

#[derive(Debug, Deserialize)]
pub struct CreatePlanRequest {
    pub appointment_id: String,
    pub title: String,
    pub plan_content: String,
    pub deadline_at: String,
    pub operator_id: String,
}

#[derive(Debug, Deserialize)]
pub struct UpdatePlanRequest {
    pub title: Option<String>,
    pub plan_content: Option<String>,
    pub deadline_at: Option<String>,
    pub evidence_json: Option<String>,
    pub version: i32,
    pub operator_id: String,
}

#[derive(Debug, Deserialize)]
pub struct ApproveRequest {
    pub operator_id: String,
}

#[derive(Debug, Deserialize)]
pub struct SyncRequest {
    pub operator_id: String,
}

#[derive(Debug, Deserialize)]
pub struct RejectRequest {
    pub operator_id: String,
    pub anomaly_reason: String,
}

#[derive(Debug, Deserialize)]
pub struct BatchRequest {
    pub ids: Vec<String>,
    pub action: String,
    pub operator_id: String,
    pub anomaly_reason: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct BatchFailure {
    pub id: String,
    pub cause_type: String,
    pub message: String,
}

#[derive(Debug, Serialize)]
pub struct BatchResult {
    pub success_ids: Vec<String>,
    pub failures: Vec<BatchFailure>,
}

#[derive(Debug, Deserialize)]
pub struct AuditNoteRequest {
    pub note: String,
    pub author_id: String,
}

#[derive(Debug, Deserialize)]
pub struct AnomalyCauseRequest {
    pub cause_type: String,
    pub description: String,
    pub reporter_id: String,
}

#[derive(Debug, Deserialize)]
pub struct UpdateEvidenceRequest {
    pub evidence_json: String,
    pub operator_id: String,
}

#[derive(Debug, Serialize)]
pub struct PlanDetail {
    #[serde(flatten)]
    pub base: DrillPlan,
    pub overdue: bool,
    pub approaching: bool,
    pub attachments: Vec<Attachment>,
    pub processing_logs: Vec<ProcessingLog>,
    pub audit_notes: Vec<AuditNote>,
    pub anomaly_causes: Vec<AnomalyCause>,
}

fn select_sql() -> &'static str {
    "SELECT id, appointment_id, title, plan_content, status, reviewer_id, evidence_json, anomaly_reason, deadline_at, created_at, updated_at, version FROM drill_plans"
}

fn map_row(row: &rusqlite::Row) -> rusqlite::Result<DrillPlan> {
    Ok(DrillPlan {
        id: row.get(0)?,
        appointment_id: row.get(1)?,
        title: row.get(2)?,
        plan_content: row.get(3)?,
        status: row.get(4)?,
        reviewer_id: row.get(5)?,
        evidence_json: row.get(6)?,
        anomaly_reason: row.get(7)?,
        deadline_at: row.get(8)?,
        created_at: row.get(9)?,
        updated_at: row.get(10)?,
        version: row.get(11)?,
    })
}

pub async fn list_plans(
    State(pool): State<DbPool>,
    Query(query): Query<ListQuery>,
) -> Json<ApiResponse<Vec<PlanWithFlags>>> {
    let conn = pool.lock().await;

    let mut sql = format!("{} WHERE 1=1", select_sql());
    let mut params: Vec<String> = Vec::new();

    if let Some(status) = &query.status {
        sql.push_str(" AND status = ?");
        params.push(status.clone());
    }

    if let Some(keyword) = &query.keyword {
        sql.push_str(" AND (title LIKE ? OR plan_content LIKE ?)");
        let like = format!("%{}%", keyword);
        params.push(like.clone());
        params.push(like);
    }

    sql.push_str(" ORDER BY created_at DESC");

    let mut stmt = match conn.prepare(&sql) {
        Ok(s) => s,
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    let param_refs: Vec<&dyn rusqlite::ToSql> = params.iter().map(|p| p as &dyn rusqlite::ToSql).collect();
    let rows = match stmt.query_map(param_refs.as_slice(), map_row) {
        Ok(r) => r,
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    let mut results = Vec::new();
    for row in rows {
        match row {
            Ok(plan) => {
                let overdue = is_overdue(&plan.deadline_at);
                let approaching = is_approaching(&plan.deadline_at, APPROACHING_THRESHOLD_DAYS);
                results.push(PlanWithFlags {
                    base: plan,
                    overdue,
                    approaching,
                });
            }
            Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
        }
    }

    Json(ApiResponse::success(results))
}

pub async fn get_plan(
    Path(id): Path<String>,
    State(pool): State<DbPool>,
) -> Json<ApiResponse<PlanDetail>> {
    let conn = pool.lock().await;

    let plan_result = conn.query_row(
        &format!("{} WHERE id = ?1", select_sql()),
        [&id],
        map_row,
    );

    let plan = match plan_result {
        Ok(p) => p,
        Err(rusqlite::Error::QueryReturnedNoRows) => {
            return Json(ApiResponse::error(404, "方案不存在"));
        }
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    let attachments = match query_attachments(&conn, &id) {
        Ok(v) => v,
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    let processing_logs = match query_processing_logs(&conn, &id) {
        Ok(v) => v,
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    let audit_notes = match query_audit_notes(&conn, &id) {
        Ok(v) => v,
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    let anomaly_causes = match query_anomaly_causes(&conn, &id) {
        Ok(v) => v,
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    let overdue = is_overdue(&plan.deadline_at);
    let approaching = is_approaching(&plan.deadline_at, APPROACHING_THRESHOLD_DAYS);

    Json(ApiResponse::success(PlanDetail {
        base: plan,
        overdue,
        approaching,
        attachments,
        processing_logs,
        audit_notes,
        anomaly_causes,
    }))
}

pub async fn create_plan(
    State(pool): State<DbPool>,
    Json(req): Json<CreatePlanRequest>,
) -> Json<ApiResponse<DrillPlan>> {
    let conn = pool.lock().await;

    let user_role = match get_user_role(&conn, &req.operator_id) {
        Some(r) => r,
        None => return Json(ApiResponse::error(403, "越权")),
    };

    if let Err(e) = validate_role_permission(&user_role, &[Role::Clerk]) {
        return Json(ApiResponse::error(403, &e));
    }

    let appointment_exists: bool = match conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM drill_appointments WHERE id = ?1)",
        [&req.appointment_id],
        |row| row.get::<_, i32>(0),
    ) {
        Ok(v) => v == 1,
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    if !appointment_exists {
        return Json(ApiResponse::error(400, "关联的演练预约不存在"));
    }

    let deadline_at = normalize_datetime_str(&req.deadline_at);
    let plan = DrillPlan::new(
        &req.appointment_id,
        &req.title,
        &req.plan_content,
        &deadline_at,
    );

    if let Err(e) = conn.execute(
        "INSERT INTO drill_plans (id, appointment_id, title, plan_content, status, reviewer_id, evidence_json, anomaly_reason, deadline_at, created_at, updated_at, version) 
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
        rusqlite::params![
            plan.id, plan.appointment_id, plan.title, plan.plan_content,
            plan.status, plan.reviewer_id, plan.evidence_json,
            plan.anomaly_reason, plan.deadline_at, plan.created_at,
            plan.updated_at, plan.version
        ],
    ) {
        return Json(ApiResponse::error(500, &format!("创建失败: {}", e)));
    }

    if let Err(e) = insert_processing_log(
        &conn,
        BUSINESS_TYPE,
        &plan.id,
        "创建",
        &req.operator_id,
        None,
        Some("待审核"),
        Some("创建演练方案"),
    ) {
        return Json(ApiResponse::error(500, &format!("日志写入失败: {}", e)));
    }

    Json(ApiResponse::success(plan))
}

pub async fn update_plan(
    Path(id): Path<String>,
    State(pool): State<DbPool>,
    Json(req): Json<UpdatePlanRequest>,
) -> Json<ApiResponse<DrillPlan>> {
    let conn = pool.lock().await;

    let user_role = match get_user_role(&conn, &req.operator_id) {
        Some(r) => r,
        None => return Json(ApiResponse::error(403, "越权")),
    };

    if let Err(e) = validate_role_permission(&user_role, &[Role::Clerk]) {
        return Json(ApiResponse::error(403, &e));
    }

    let current_result = conn.query_row(
        &format!("{} WHERE id = ?1", select_sql()),
        [&id],
        map_row,
    );

    let mut current = match current_result {
        Ok(p) => p,
        Err(rusqlite::Error::QueryReturnedNoRows) => {
            return Json(ApiResponse::error(404, "方案不存在"));
        }
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    if let Err(e) = check_status_transition(&current.status, &Status::Pending) {
        return Json(ApiResponse::error(409, &e));
    }

    if current.version != req.version {
        return Json(ApiResponse::error(409, "旧版本"));
    }

    let old_status = current.status.clone();
    if let Some(t) = req.title { current.title = t; }
    if let Some(c) = req.plan_content { current.plan_content = c; }
    if let Some(d) = req.deadline_at { current.deadline_at = normalize_datetime_str(&d); }
    if let Some(e) = req.evidence_json { current.evidence_json = Some(e); }

    current.updated_at = now_str();
    current.version += 1;

    if let Err(e) = conn.execute(
        "UPDATE drill_plans SET title = ?1, plan_content = ?2, evidence_json = ?3, deadline_at = ?4, updated_at = ?5, version = ?6 WHERE id = ?7 AND version = ?8",
        rusqlite::params![
            current.title, current.plan_content, current.evidence_json,
            current.deadline_at, current.updated_at, current.version,
            id, req.version
        ],
    ) {
        return Json(ApiResponse::error(500, &format!("更新失败: {}", e)));
    }

    if let Err(e) = insert_processing_log(
        &conn,
        BUSINESS_TYPE,
        &id,
        "更新",
        &req.operator_id,
        Some(&old_status),
        Some(&current.status),
        Some("更新方案信息"),
    ) {
        return Json(ApiResponse::error(500, &format!("日志写入失败: {}", e)));
    }

    Json(ApiResponse::success(current))
}

pub async fn approve_plan(
    Path(id): Path<String>,
    State(pool): State<DbPool>,
    Json(req): Json<ApproveRequest>,
) -> Json<ApiResponse<DrillPlan>> {
    let conn = pool.lock().await;

    let user_role = match get_user_role(&conn, &req.operator_id) {
        Some(r) => r,
        None => return Json(ApiResponse::error(403, "越权")),
    };

    if let Err(e) = validate_role_permission(&user_role, &[Role::StationChief, Role::FireOfficer]) {
        return Json(ApiResponse::error(403, &e));
    }

    let current_result = conn.query_row(
        &format!("{} WHERE id = ?1", select_sql()),
        [&id],
        map_row,
    );

    let mut current = match current_result {
        Ok(p) => p,
        Err(rusqlite::Error::QueryReturnedNoRows) => {
            return Json(ApiResponse::error(404, "方案不存在"));
        }
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    if let Err(e) = check_status_transition(&current.status, &Status::Pending) {
        return Json(ApiResponse::error(409, &e));
    }

    if let Err(e) = check_evidence_required(&current.evidence_json) {
        return Json(ApiResponse::error(400, &e));
    }

    let old_status = current.status.clone();
    let old_version = current.version;
    current.status = Status::Approved.to_str().to_string();
    current.reviewer_id = Some(req.operator_id.clone());
    current.updated_at = now_str();
    current.version += 1;

    if let Err(e) = conn.execute(
        "UPDATE drill_plans SET status = ?1, reviewer_id = ?2, updated_at = ?3, version = ?4 WHERE id = ?5 AND version = ?6",
        rusqlite::params![
            current.status, current.reviewer_id, current.updated_at, current.version,
            id, old_version
        ],
    ) {
        return Json(ApiResponse::error(500, &format!("更新失败: {}", e)));
    }

    if let Err(e) = insert_processing_log(
        &conn,
        BUSINESS_TYPE,
        &id,
        "审核通过",
        &req.operator_id,
        Some(&old_status),
        Some(&current.status),
        Some("审核通过，演练方案已批准"),
    ) {
        return Json(ApiResponse::error(500, &format!("日志写入失败: {}", e)));
    }

    Json(ApiResponse::success(current))
}

pub async fn sync_plan(
    Path(id): Path<String>,
    State(pool): State<DbPool>,
    Json(req): Json<SyncRequest>,
) -> Json<ApiResponse<DrillPlan>> {
    let conn = pool.lock().await;

    let current_result = conn.query_row(
        &format!("{} WHERE id = ?1", select_sql()),
        [&id],
        map_row,
    );

    let mut current = match current_result {
        Ok(p) => p,
        Err(rusqlite::Error::QueryReturnedNoRows) => {
            return Json(ApiResponse::error(404, "方案不存在"));
        }
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    if let Err(e) = check_status_transition(&current.status, &Status::Approved) {
        return Json(ApiResponse::error(409, &e));
    }

    let old_status = current.status.clone();
    let old_version = current.version;
    current.status = Status::Synced.to_str().to_string();
    current.updated_at = now_str();
    current.version += 1;

    if let Err(e) = conn.execute(
        "UPDATE drill_plans SET status = ?1, updated_at = ?2, version = ?3 WHERE id = ?4 AND version = ?5",
        rusqlite::params![
            current.status, current.updated_at, current.version, id, old_version
        ],
    ) {
        return Json(ApiResponse::error(500, &format!("更新失败: {}", e)));
    }

    if let Err(e) = insert_processing_log(
        &conn,
        BUSINESS_TYPE,
        &id,
        "已同步",
        &req.operator_id,
        Some(&old_status),
        Some(&current.status),
        Some("方案已同步至外部系统"),
    ) {
        return Json(ApiResponse::error(500, &format!("日志写入失败: {}", e)));
    }

    Json(ApiResponse::success(current))
}

pub async fn reject_plan(
    Path(id): Path<String>,
    State(pool): State<DbPool>,
    Json(req): Json<RejectRequest>,
) -> Json<ApiResponse<DrillPlan>> {
    let conn = pool.lock().await;

    if req.anomaly_reason.trim().is_empty() {
        return Json(ApiResponse::error(400, "拒绝原因不能为空"));
    }

    let current_result = conn.query_row(
        &format!("{} WHERE id = ?1", select_sql()),
        [&id],
        map_row,
    );

    let mut current = match current_result {
        Ok(p) => p,
        Err(rusqlite::Error::QueryReturnedNoRows) => {
            return Json(ApiResponse::error(404, "方案不存在"));
        }
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    let old_status = current.status.clone();
    let old_version = current.version;
    current.status = Status::Rejected.to_str().to_string();
    current.anomaly_reason = Some(req.anomaly_reason.clone());
    current.updated_at = now_str();
    current.version += 1;

    if let Err(e) = conn.execute(
        "UPDATE drill_plans SET status = ?1, anomaly_reason = ?2, updated_at = ?3, version = ?4 WHERE id = ?5 AND version = ?6",
        rusqlite::params![
            current.status, current.anomaly_reason, current.updated_at, current.version,
            id, old_version
        ],
    ) {
        return Json(ApiResponse::error(500, &format!("更新失败: {}", e)));
    }

    if let Err(e) = insert_processing_log(
        &conn,
        BUSINESS_TYPE,
        &id,
        "拒绝",
        &req.operator_id,
        Some(&old_status),
        Some(&current.status),
        Some(&format!("拒绝原因: {}", req.anomaly_reason)),
    ) {
        return Json(ApiResponse::error(500, &format!("日志写入失败: {}", e)));
    }

    if let Err(e) = insert_anomaly_cause(
        &conn,
        BUSINESS_TYPE,
        &id,
        "状态冲突",
        &req.anomaly_reason,
        &req.operator_id,
    ) {
        return Json(ApiResponse::error(500, &format!("异常原因写入失败: {}", e)));
    }

    Json(ApiResponse::success(current))
}

pub async fn batch_process(
    State(pool): State<DbPool>,
    Json(req): Json<BatchRequest>,
) -> Json<ApiResponse<BatchResult>> {
    let conn = pool.lock().await;

    let user_role = match get_user_role(&conn, &req.operator_id) {
        Some(r) => r,
        None => {
            let failures: Vec<BatchFailure> = req.ids.iter().map(|id| BatchFailure {
                id: id.clone(),
                cause_type: "越权".to_string(),
                message: "越权".to_string(),
            }).collect();
            return Json(ApiResponse::success(BatchResult {
                success_ids: vec![],
                failures,
            }));
        }
    };

    let mut success_ids = Vec::new();
    let mut failures = Vec::new();

    for id in &req.ids {
        match process_single(&conn, id, &req.action, &req.operator_id, &user_role, &req.anomaly_reason) {
            Ok(()) => success_ids.push(id.clone()),
            Err((cause_type, message)) => {
                failures.push(BatchFailure {
                    id: id.clone(),
                    cause_type,
                    message,
                });
            }
        }
    }

    Json(ApiResponse::success(BatchResult {
        success_ids,
        failures,
    }))
}

fn process_single(
    conn: &rusqlite::Connection,
    id: &str,
    action: &str,
    operator_id: &str,
    user_role: &str,
    anomaly_reason: &Option<String>,
) -> Result<(), (String, String)> {
    let current_result = conn.query_row(
        &format!("{} WHERE id = ?1", select_sql()),
        [id],
        map_row,
    );

    let mut current = match current_result {
        Ok(p) => p,
        Err(rusqlite::Error::QueryReturnedNoRows) => {
            return Err(("状态冲突".to_string(), "方案不存在".to_string()));
        }
        Err(_) => {
            return Err(("状态冲突".to_string(), "数据库错误".to_string()));
        }
    };

    match action {
        "approve" => {
            validate_role_permission(user_role, &[Role::StationChief, Role::FireOfficer])
                .map_err(|e| (e.clone(), e))?;
            check_status_transition(&current.status, &Status::Pending)
                .map_err(|e| (e.clone(), e))?;
            check_evidence_required(&current.evidence_json)
                .map_err(|e| (e.clone(), e))?;

            let old_status = current.status.clone();
            let old_version = current.version;
            current.status = Status::Approved.to_str().to_string();
            current.reviewer_id = Some(operator_id.to_string());
            current.updated_at = now_str();
            current.version += 1;

            conn.execute(
                "UPDATE drill_plans SET status = ?1, reviewer_id = ?2, updated_at = ?3, version = ?4 WHERE id = ?5 AND version = ?6",
                rusqlite::params![
                    current.status, current.reviewer_id, current.updated_at, current.version,
                    id, old_version
                ],
            ).map_err(|_| ("旧版本".to_string(), "旧版本".to_string()))?;

            insert_processing_log(
                conn, BUSINESS_TYPE, id, "审核通过", operator_id,
                Some(&old_status), Some(&current.status), Some("批量审核通过"),
            ).map_err(|_| ("状态冲突".to_string(), "日志写入失败".to_string()))?;
        }
        "sync" => {
            check_status_transition(&current.status, &Status::Approved)
                .map_err(|e| (e.clone(), e))?;

            let old_status = current.status.clone();
            let old_version = current.version;
            current.status = Status::Synced.to_str().to_string();
            current.updated_at = now_str();
            current.version += 1;

            conn.execute(
                "UPDATE drill_plans SET status = ?1, updated_at = ?2, version = ?3 WHERE id = ?4 AND version = ?5",
                rusqlite::params![current.status, current.updated_at, current.version, id, old_version],
            ).map_err(|_| ("旧版本".to_string(), "旧版本".to_string()))?;

            insert_processing_log(
                conn, BUSINESS_TYPE, id, "已同步", operator_id,
                Some(&old_status), Some(&current.status), Some("批量标记已同步"),
            ).map_err(|_| ("状态冲突".to_string(), "日志写入失败".to_string()))?;
        }
        "reject" => {
            let reason = anomaly_reason.as_deref().unwrap_or("");
            if reason.trim().is_empty() {
                return Err(("状态冲突".to_string(), "拒绝原因不能为空".to_string()));
            }

            let old_status = current.status.clone();
            let old_version = current.version;
            current.status = Status::Rejected.to_str().to_string();
            current.anomaly_reason = Some(reason.to_string());
            current.updated_at = now_str();
            current.version += 1;

            conn.execute(
                "UPDATE drill_plans SET status = ?1, anomaly_reason = ?2, updated_at = ?3, version = ?4 WHERE id = ?5 AND version = ?6",
                rusqlite::params![
                    current.status, current.anomaly_reason, current.updated_at, current.version,
                    id, old_version
                ],
            ).map_err(|_| ("旧版本".to_string(), "旧版本".to_string()))?;

            insert_processing_log(
                conn, BUSINESS_TYPE, id, "拒绝", operator_id,
                Some(&old_status), Some(&current.status), Some(&format!("批量拒绝: {}", reason)),
            ).map_err(|_| ("状态冲突".to_string(), "日志写入失败".to_string()))?;

            insert_anomaly_cause(
                conn, BUSINESS_TYPE, id, "状态冲突", reason, operator_id,
            ).map_err(|_| ("状态冲突".to_string(), "异常原因写入失败".to_string()))?;
        }
        _ => {
            return Err(("状态冲突".to_string(), format!("未知操作: {}", action)));
        }
    }

    Ok(())
}

pub async fn add_audit_note(
    Path(id): Path<String>,
    State(pool): State<DbPool>,
    Json(req): Json<AuditNoteRequest>,
) -> Json<ApiResponse<()>> {
    let conn = pool.lock().await;

    let exists: bool = match conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM drill_plans WHERE id = ?1)",
        [&id],
        |row| row.get::<_, i32>(0),
    ) {
        Ok(v) => v == 1,
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    if !exists {
        return Json(ApiResponse::error(404, "方案不存在"));
    }

    if let Err(e) = insert_audit_note(&conn, BUSINESS_TYPE, &id, &req.note, &req.author_id) {
        return Json(ApiResponse::error(500, &format!("写入失败: {}", e)));
    }

    if let Err(e) = insert_processing_log(
        &conn,
        BUSINESS_TYPE,
        &id,
        "添加备注",
        &req.author_id,
        None,
        None,
        Some(&format!("添加审核备注: {}", req.note)),
    ) {
        return Json(ApiResponse::error(500, &format!("日志写入失败: {}", e)));
    }

    Json(ApiResponse::success_msg("备注添加成功"))
}

pub async fn add_anomaly_cause(
    Path(id): Path<String>,
    State(pool): State<DbPool>,
    Json(req): Json<AnomalyCauseRequest>,
) -> Json<ApiResponse<()>> {
    let conn = pool.lock().await;

    let exists: bool = match conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM drill_plans WHERE id = ?1)",
        [&id],
        |row| row.get::<_, i32>(0),
    ) {
        Ok(v) => v == 1,
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    if !exists {
        return Json(ApiResponse::error(404, "方案不存在"));
    }

    if let Err(e) = insert_anomaly_cause(&conn, BUSINESS_TYPE, &id, &req.cause_type, &req.description, &req.reporter_id) {
        return Json(ApiResponse::error(500, &format!("写入失败: {}", e)));
    }

    if let Err(e) = insert_processing_log(
        &conn,
        BUSINESS_TYPE,
        &id,
        "添加异常原因",
        &req.reporter_id,
        None,
        None,
        Some(&format!("添加异常原因[{}]: {}", req.cause_type, req.description)),
    ) {
        return Json(ApiResponse::error(500, &format!("日志写入失败: {}", e)));
    }

    Json(ApiResponse::success_msg("异常原因添加成功"))
}

pub async fn update_evidence(
    Path(id): Path<String>,
    State(pool): State<DbPool>,
    Json(req): Json<UpdateEvidenceRequest>,
) -> Json<ApiResponse<DrillPlan>> {
    let conn = pool.lock().await;

    let current_result = conn.query_row(
        &format!("{} WHERE id = ?1", select_sql()),
        [&id],
        map_row,
    );

    let mut current = match current_result {
        Ok(p) => p,
        Err(rusqlite::Error::QueryReturnedNoRows) => {
            return Json(ApiResponse::error(404, "方案不存在"));
        }
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    let old_status = current.status.clone();
    let old_version = current.version;
    current.evidence_json = Some(req.evidence_json.clone());
    current.updated_at = now_str();
    current.version += 1;

    if let Err(_e) = conn.execute(
        "UPDATE drill_plans SET evidence_json = ?1, updated_at = ?2, version = ?3 WHERE id = ?4 AND version = ?5",
        rusqlite::params![
            current.evidence_json, current.updated_at, current.version, id, old_version
        ],
    ) {
        return Json(ApiResponse::error(409, "旧版本"));
    }

    if let Err(e) = insert_processing_log(
        &conn,
        BUSINESS_TYPE,
        &id,
        "补正证据",
        &req.operator_id,
        Some(&old_status),
        Some(&current.status),
        Some("更新evidence_json，补正证据材料"),
    ) {
        return Json(ApiResponse::error(500, &format!("日志写入失败: {}", e)));
    }

    Json(ApiResponse::success(current))
}

fn query_attachments(conn: &rusqlite::Connection, business_id: &str) -> Result<Vec<Attachment>, rusqlite::Error> {
    let mut stmt = conn.prepare(
        "SELECT id, business_type, business_id, file_name, file_path, file_size, uploaded_by, created_at FROM attachments WHERE business_type = ?1 AND business_id = ?2 ORDER BY created_at DESC"
    )?;
    let rows = stmt.query_map([BUSINESS_TYPE, business_id], |row| {
        Ok(Attachment {
            id: row.get(0)?,
            business_type: row.get(1)?,
            business_id: row.get(2)?,
            file_name: row.get(3)?,
            file_path: row.get(4)?,
            file_size: row.get(5)?,
            uploaded_by: row.get(6)?,
            created_at: row.get(7)?,
        })
    })?;
    Ok(rows.filter_map(|r| r.ok()).collect())
}

fn query_processing_logs(conn: &rusqlite::Connection, business_id: &str) -> Result<Vec<ProcessingLog>, rusqlite::Error> {
    let mut stmt = conn.prepare(
        "SELECT id, business_type, business_id, action, operator_id, old_status, new_status, remark, created_at FROM processing_logs WHERE business_type = ?1 AND business_id = ?2 ORDER BY created_at DESC"
    )?;
    let rows = stmt.query_map([BUSINESS_TYPE, business_id], |row| {
        Ok(ProcessingLog {
            id: row.get(0)?,
            business_type: row.get(1)?,
            business_id: row.get(2)?,
            action: row.get(3)?,
            operator_id: row.get(4)?,
            old_status: row.get(5)?,
            new_status: row.get(6)?,
            remark: row.get(7)?,
            created_at: row.get(8)?,
        })
    })?;
    Ok(rows.filter_map(|r| r.ok()).collect())
}

fn query_audit_notes(conn: &rusqlite::Connection, business_id: &str) -> Result<Vec<AuditNote>, rusqlite::Error> {
    let mut stmt = conn.prepare(
        "SELECT id, business_type, business_id, note, author_id, created_at FROM audit_notes WHERE business_type = ?1 AND business_id = ?2 ORDER BY created_at DESC"
    )?;
    let rows = stmt.query_map([BUSINESS_TYPE, business_id], |row| {
        Ok(AuditNote {
            id: row.get(0)?,
            business_type: row.get(1)?,
            business_id: row.get(2)?,
            note: row.get(3)?,
            author_id: row.get(4)?,
            created_at: row.get(5)?,
        })
    })?;
    Ok(rows.filter_map(|r| r.ok()).collect())
}

fn query_anomaly_causes(conn: &rusqlite::Connection, business_id: &str) -> Result<Vec<AnomalyCause>, rusqlite::Error> {
    let mut stmt = conn.prepare(
        "SELECT id, business_type, business_id, cause_type, description, reporter_id, created_at FROM anomaly_causes WHERE business_type = ?1 AND business_id = ?2 ORDER BY created_at DESC"
    )?;
    let rows = stmt.query_map([BUSINESS_TYPE, business_id], |row| {
        Ok(AnomalyCause {
            id: row.get(0)?,
            business_type: row.get(1)?,
            business_id: row.get(2)?,
            cause_type: row.get(3)?,
            description: row.get(4)?,
            reporter_id: row.get(5)?,
            created_at: row.get(6)?,
        })
    })?;
    Ok(rows.filter_map(|r| r.ok()).collect())
}
