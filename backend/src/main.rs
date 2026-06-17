mod db;

use poem::{get, handler, listener::TcpListener, middleware::Cors, post, web::Json, web::Path, web::Query, EndpointExt, Route, Server};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::Mutex;
use db::*;

#[derive(Clone)]
struct AppState {
    db: Arc<Mutex<Database>>,
}

#[derive(Debug, Serialize, Deserialize)]
struct ApiResponse<T> {
    code: i32,
    message: String,
    data: Option<T>,
}

impl<T> ApiResponse<T> {
    fn success(data: T) -> Self {
        ApiResponse {
            code: 0,
            message: "success".to_string(),
            data: Some(data),
        }
    }

    fn error(message: &str) -> Self {
        ApiResponse {
            code: -1,
            message: message.to_string(),
            data: None,
        }
    }
}

#[derive(Debug, Deserialize)]
struct LoginRequest {
    username: String,
    password: String,
}

#[derive(Debug, Serialize)]
struct TaskListResponse {
    list: Vec<PromotionTask>,
    total: i64,
}

#[derive(Debug, Deserialize)]
struct ListTaskParams {
    status: Option<String>,
    store: Option<String>,
    current_role: Option<String>,
    keyword: Option<String>,
    overdue_level: Option<String>,
    page: Option<i64>,
    page_size: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct CreateTaskRequest {
    title: String,
    description: Option<String>,
    category: Option<String>,
    promotion_type: Option<String>,
    store: String,
    start_date: String,
    end_date: String,
    deadline: String,
    budget: f64,
    created_by: i64,
    evidence: Option<EvidenceInline>,
}

#[derive(Debug, Deserialize, Clone)]
struct EvidenceInline {
    evidence_type: Option<String>,
    title: Option<String>,
    description: Option<String>,
    file_url: Option<String>,
    file_name: Option<String>,
}

#[derive(Debug, Deserialize)]
struct AssignTaskRequest {
    task_id: i64,
    store_manager_id: i64,
    process_deadline: String,
    operator_id: i64,
    operator_name: String,
    operator_role: String,
    remark: Option<String>,
    evidence: Option<EvidenceInline>,
}

#[derive(Debug, Deserialize)]
struct ProcessTaskRequest {
    task_id: i64,
    operator_id: i64,
    operator_name: String,
    operator_role: String,
    remark: Option<String>,
    evidence_url: Option<String>,
    evidence: Option<EvidenceInline>,
}

#[derive(Debug, Deserialize)]
struct SubmitReviewRequest {
    task_id: i64,
    area_supervisor_id: i64,
    actual_cost: f64,
    review_deadline: String,
    operator_id: i64,
    operator_name: String,
    operator_role: String,
    remark: Option<String>,
    evidence_url: Option<String>,
    evidence: Option<EvidenceInline>,
}

#[derive(Debug, Deserialize)]
struct ReturnTaskRequest {
    task_id: i64,
    return_reason: String,
    operator_id: i64,
    operator_name: String,
    operator_role: String,
    evidence: Option<EvidenceInline>,
}

#[derive(Debug, Deserialize)]
struct ReviewTaskRequest {
    task_id: i64,
    operator_id: i64,
    operator_name: String,
    operator_role: String,
    remark: Option<String>,
    evidence_url: Option<String>,
    evidence: Option<EvidenceInline>,
}

#[derive(Debug, Deserialize)]
struct ArchiveTaskRequest {
    task_id: i64,
    operator_id: i64,
    operator_name: String,
    operator_role: String,
    remark: Option<String>,
    evidence: Option<EvidenceInline>,
}

#[derive(Debug, Deserialize)]
struct BatchOperationRequest {
    task_ids: Vec<i64>,
    operator_id: i64,
    operator_name: String,
    operator_role: String,
    action: String,
    store_manager_id: Option<i64>,
    process_deadline: Option<String>,
    area_supervisor_id: Option<i64>,
    review_deadline: Option<String>,
    actual_cost: Option<f64>,
    return_reason: Option<String>,
    remark: Option<String>,
    evidence: Option<EvidenceInline>,
}

#[derive(Debug, Serialize)]
struct BatchOperationResult {
    success_count: i64,
    failed_count: i64,
    failed_details: Vec<BatchFailedDetail>,
}

#[derive(Debug, Serialize)]
struct BatchFailedDetail {
    task_id: i64,
    task_no: Option<String>,
    from_status: Option<String>,
    to_status: Option<String>,
    reason: String,
}

#[derive(Debug, Deserialize)]
struct ListAuditParams {
    task_id: Option<i64>,
    task_no: Option<String>,
    operator_name: Option<String>,
    operator_role: Option<String>,
    action: Option<String>,
    date_from: Option<String>,
    date_to: Option<String>,
    page: Option<i64>,
    page_size: Option<i64>,
}

#[derive(Debug, Serialize)]
struct AuditListResponse {
    list: Vec<AuditLog>,
    total: i64,
}

#[derive(Debug, Deserialize)]
struct AddEvidenceRequest {
    uploader_id: i64,
    uploader_name: Option<String>,
    evidence_type: String,
    title: String,
    description: Option<String>,
    file_url: Option<String>,
    file_name: Option<String>,
    file_size: Option<i64>,
    operator_id: i64,
    operator_name: String,
    operator_role: String,
    remark: Option<String>,
}

#[handler]
async fn health() -> Json<ApiResponse<String>> {
    Json(ApiResponse::success("ok".to_string()))
}

#[handler]
async fn login(
    body: Json<LoginRequest>,
    state: poem::web::Data<&AppState>,
) -> Json<ApiResponse<User>> {
    let db = state.db.lock().await;
    match get_user_by_username(&db.conn, &body.username) {
        Ok(Some(user)) => Json(ApiResponse::success(user)),
        Ok(None) => Json(ApiResponse::error("用户不存在")),
        Err(e) => Json(ApiResponse::error(&format!("登录失败: {}", e))),
    }
}

#[handler]
async fn list_users(
    query: Query<ListTaskParams>,
    state: poem::web::Data<&AppState>,
) -> Json<ApiResponse<Vec<User>>> {
    let db = state.db.lock().await;
    let role = query.0.current_role.as_deref().unwrap_or("all");
    let result = if role == "all" {
        Err(anyhow::anyhow!("需指定角色"))
    } else {
        list_users_by_role(&db.conn, role).map_err(|e| anyhow::anyhow!(e))
    };
    match result {
        Ok(users) => Json(ApiResponse::success(users)),
        Err(e) => Json(ApiResponse::error(&format!("获取用户列表失败: {}", e))),
    }
}

#[handler]
async fn list_tasks_handler(
    query: Query<ListTaskParams>,
    state: poem::web::Data<&AppState>,
) -> Json<ApiResponse<TaskListResponse>> {
    let mut db = state.db.lock().await;
    let _ = db.update_overdue_status();
    drop(db);

    let db = state.db.lock().await;
    let page = query.page.unwrap_or(1);
    let page_size = query.page_size.unwrap_or(20);
    let offset = (page - 1) * page_size;

    match list_tasks(
        &db.conn,
        query.status.as_deref(),
        query.store.as_deref(),
        query.current_role.as_deref(),
        query.keyword.as_deref(),
        query.overdue_level.as_deref(),
        page_size,
        offset,
    ) {
        Ok((list, total)) => Json(ApiResponse::success(TaskListResponse { list, total })),
        Err(e) => Json(ApiResponse::error(&format!("获取任务列表失败: {}", e))),
    }
}

#[handler]
async fn get_task_handler(
    id: Path<i64>,
    state: poem::web::Data<&AppState>,
) -> Json<ApiResponse<PromotionTask>> {
    let mut db = state.db.lock().await;
    let _ = db.update_overdue_status();
    drop(db);

    let db = state.db.lock().await;
    match get_task_by_id(&db.conn, id.0) {
        Ok(Some(task)) => Json(ApiResponse::success(task)),
        Ok(None) => Json(ApiResponse::error("任务不存在")),
        Err(e) => Json(ApiResponse::error(&format!("获取任务详情失败: {}", e))),
    }
}

fn build_evidence_and_audit(
    conn: &Connection,
    task_id: i64,
    task_no: &str,
    operator_id: i64,
    operator_name: &str,
    operator_role: &str,
    action: &str,
    from_status: Option<&str>,
    to_status: &str,
    remark: Option<&str>,
    evidence_url: Option<&str>,
    evidence: Option<EvidenceInline>,
) -> rusqlite::Result<i64> {
    let has_evidence = evidence.is_some();
    let evidence_id = if let Some(ref ev) = evidence {
        let eid = add_evidence(
            conn,
            task_id,
            None,
            operator_id,
            Some(operator_name),
            ev.evidence_type.as_deref().unwrap_or(match action {
                "process" | "correct" => "process",
                "submit" => "process",
                "review" => "review",
                "return" => "correction",
                "archive" => "archive",
                _ => "process",
            }),
            ev.title.as_deref().unwrap_or(&format!("{}证据", match action {
                "process" => "过程",
                "correct" => "补正",
                "submit" => "提交复核",
                "review" => "复核",
                "return" => "退回补正",
                "archive" => "归档",
                _ => "",
            })),
            ev.description.as_deref(),
            ev.file_url.as_deref(),
            ev.file_name.as_deref(),
            None,
        )?;
        Some(eid)
    } else {
        None
    };

    let final_url = evidence_url
        .map(|s| s.to_string())
        .or_else(|| evidence.as_ref().and_then(|e| e.file_url.clone()));

    let log_id = add_audit_log(
        conn,
        task_id,
        Some(task_no),
        operator_id,
        operator_name,
        operator_role,
        action,
        from_status,
        to_status,
        remark,
        final_url.as_deref(),
        evidence_id,
    )?;

    if let Some(eid) = evidence_id {
        conn.execute(
            "UPDATE task_evidences SET audit_log_id = ?1 WHERE id = ?2",
            params![log_id, eid],
        )?;
    }

    if has_evidence && evidence_id.is_none() {
        return Err(rusqlite::Error::SqliteFailure(
            rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_MISMATCH),
            Some("证据写入失败".to_string()),
        ));
    }

    Ok(log_id)
}

#[handler]
async fn create_task_handler(
    body: Json<CreateTaskRequest>,
    state: poem::web::Data<&AppState>,
) -> Json<ApiResponse<i64>> {
    let db = state.db.lock().await;
    let now = chrono::Local::now();
    let task_no = format!("CX{}", now.format("%Y%m%d%H%M%S"));

    let task_id = match create_task(
        &db.conn,
        &task_no,
        &body.title,
        body.description.as_deref(),
        body.category.as_deref(),
        body.promotion_type.as_deref(),
        &body.store,
        &body.start_date,
        &body.end_date,
        &body.deadline,
        body.budget,
        body.created_by,
    ) {
        Ok(id) => id,
        Err(e) => return Json(ApiResponse::error(&format!("创建任务失败: {}", e))),
    };

    let user = match get_user_by_id(&db.conn, body.created_by) {
        Ok(Some(u)) => u,
        _ => return Json(ApiResponse::error("获取用户信息失败")),
    };

    let evidence = body.evidence.clone();
    let _ = build_evidence_and_audit(
        &db.conn,
        task_id,
        &task_no,
        body.created_by,
        &user.name,
        &user.role,
        "create",
        None,
        "pending_assign",
        Some("创建促销任务"),
        None,
        evidence,
    );

    Json(ApiResponse::success(task_id))
}

#[handler]
async fn assign_task_handler(
    body: Json<AssignTaskRequest>,
    state: poem::web::Data<&AppState>,
) -> Json<ApiResponse<String>> {
    let db = state.db.lock().await;
    let task = match get_task_by_id(&db.conn, body.task_id) {
        Ok(Some(t)) => t,
        Ok(None) => return Json(ApiResponse::error("任务不存在")),
        Err(e) => return Json(ApiResponse::error(&format!("获取任务失败: {}", e))),
    };

    if task.status != "pending_assign" && task.status != "returned" {
        return Json(ApiResponse::error("当前状态不支持分派操作"));
    }

    if let Err(e) = assign_task(
        &db.conn,
        body.task_id,
        body.store_manager_id,
        &body.process_deadline,
    ) {
        return Json(ApiResponse::error(&format!("分派任务失败: {}", e)));
    }

    let manager = match get_user_by_id(&db.conn, body.store_manager_id) {
        Ok(Some(u)) => u,
        _ => return Json(ApiResponse::error("门店主管不存在")),
    };

    let remark = format!(
        "分派给 {} 处理，{}",
        manager.name,
        body.remark.as_deref().unwrap_or("")
    );

    let evidence = body.evidence.clone();
    let _ = build_evidence_and_audit(
        &db.conn,
        body.task_id,
        &task.task_no,
        body.operator_id,
        &body.operator_name,
        &body.operator_role,
        "assign",
        Some(&task.status),
        "assigned",
        Some(&remark),
        None,
        evidence,
    );

    Json(ApiResponse::success("分派成功".to_string()))
}

#[handler]
async fn process_task_handler(
    body: Json<ProcessTaskRequest>,
    state: poem::web::Data<&AppState>,
) -> Json<ApiResponse<String>> {
    let db = state.db.lock().await;
    let task = match get_task_by_id(&db.conn, body.task_id) {
        Ok(Some(t)) => t,
        Ok(None) => return Json(ApiResponse::error("任务不存在")),
        Err(e) => return Json(ApiResponse::error(&format!("获取任务失败: {}", e))),
    };

    if task.status != "assigned" && task.status != "returned" {
        return Json(ApiResponse::error("当前状态不支持处理操作"));
    }

    let action = if task.status == "returned" { "correct" } else { "process" };
    let evidence = body.evidence.clone();

    let tx = match db.conn.unchecked_transaction() {
        Ok(tx) => tx,
        Err(e) => return Json(ApiResponse::error(&format!("开启事务失败: {}", e))),
    };

    if let Err(e) = tx.execute(
        "UPDATE promotion_tasks SET status = 'in_progress', current_role = 'store_manager', updated_at = datetime('now', 'localtime') WHERE id = ?1",
        params![body.task_id],
    ) {
        let _ = tx.rollback();
        return Json(ApiResponse::error(&format!("处理任务失败: {}", e)));
    }

    if let Err(e) = build_evidence_and_audit(
        &tx,
        body.task_id,
        &task.task_no,
        body.operator_id,
        &body.operator_name,
        &body.operator_role,
        action,
        Some(&task.status),
        "in_progress",
        body.remark.as_deref(),
        body.evidence_url.as_deref(),
        evidence,
    ) {
        let _ = tx.rollback();
        return Json(ApiResponse::error(&format!("证据写入失败，操作已回滚: {}", e)));
    }

    if let Err(e) = tx.commit() {
        return Json(ApiResponse::error(&format!("提交事务失败: {}", e)));
    }

    Json(ApiResponse::success("处理成功".to_string()))
}

#[handler]
async fn submit_review_handler(
    body: Json<SubmitReviewRequest>,
    state: poem::web::Data<&AppState>,
) -> Json<ApiResponse<String>> {
    let db = state.db.lock().await;
    let task = match get_task_by_id(&db.conn, body.task_id) {
        Ok(Some(t)) => t,
        Ok(None) => return Json(ApiResponse::error("任务不存在")),
        Err(e) => return Json(ApiResponse::error(&format!("获取任务失败: {}", e))),
    };

    if task.status != "in_progress" && task.status != "returned" {
        return Json(ApiResponse::error("当前状态不支持提交复核"));
    }

    let evidence = body.evidence.clone();
    if evidence.is_some() {
        let ev = evidence.as_ref().unwrap();
        let etype = ev.evidence_type.as_deref().unwrap_or("");
        let etitle = ev.title.as_deref().unwrap_or("");
        let eurl = ev.file_url.as_deref().unwrap_or("");
        if etype.is_empty() || etitle.is_empty() || eurl.is_empty() {
            return Json(ApiResponse::error("证据类型、标题、文件链接为必填项"));
        }
    }

    let tx = match db.conn.unchecked_transaction() {
        Ok(tx) => tx,
        Err(e) => return Json(ApiResponse::error(&format!("开启事务失败: {}", e))),
    };

    let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    if let Err(e) = tx.execute(
        "UPDATE promotion_tasks 
         SET area_supervisor_id = ?1, actual_cost = ?2, status = 'pending_review', 
             current_role = 'area_supervisor', review_deadline = ?3, updated_at = ?4
         WHERE id = ?5",
        params![body.area_supervisor_id, body.actual_cost, body.review_deadline, now, body.task_id],
    ) {
        let _ = tx.rollback();
        return Json(ApiResponse::error(&format!("提交复核失败: {}", e)));
    }

    if let Err(e) = build_evidence_and_audit(
        &tx,
        body.task_id,
        &task.task_no,
        body.operator_id,
        &body.operator_name,
        &body.operator_role,
        "submit",
        Some(&task.status),
        "pending_review",
        body.remark.as_deref(),
        body.evidence_url.as_deref(),
        evidence,
    ) {
        let _ = tx.rollback();
        return Json(ApiResponse::error(&format!("证据或审计写入失败，提交复核已回滚: {}", e)));
    }

    if let Err(e) = tx.commit() {
        return Json(ApiResponse::error(&format!("提交事务失败: {}", e)));
    }

    Json(ApiResponse::success("提交复核成功".to_string()))
}

#[handler]
async fn return_task_handler(
    body: Json<ReturnTaskRequest>,
    state: poem::web::Data<&AppState>,
) -> Json<ApiResponse<String>> {
    let db = state.db.lock().await;
    let task = match get_task_by_id(&db.conn, body.task_id) {
        Ok(Some(t)) => t,
        Ok(None) => return Json(ApiResponse::error("任务不存在")),
        Err(e) => return Json(ApiResponse::error(&format!("获取任务失败: {}", e))),
    };

    if task.status != "pending_review" {
        return Json(ApiResponse::error("当前状态不支持退回操作"));
    }

    let evidence = body.evidence.clone();

    let tx = match db.conn.unchecked_transaction() {
        Ok(tx) => tx,
        Err(e) => return Json(ApiResponse::error(&format!("开启事务失败: {}", e))),
    };

    let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    if let Err(e) = tx.execute(
        "UPDATE promotion_tasks 
         SET status = 'returned', current_role = 'store_manager', 
             return_reason = ?1, updated_at = ?2
         WHERE id = ?3",
        params![body.return_reason, now, body.task_id],
    ) {
        let _ = tx.rollback();
        return Json(ApiResponse::error(&format!("退回任务失败: {}", e)));
    }

    if let Err(e) = build_evidence_and_audit(
        &tx,
        body.task_id,
        &task.task_no,
        body.operator_id,
        &body.operator_name,
        &body.operator_role,
        "return",
        Some(&task.status),
        "returned",
        Some(&body.return_reason),
        None,
        evidence,
    ) {
        let _ = tx.rollback();
        return Json(ApiResponse::error(&format!("证据写入失败，操作已回滚: {}", e)));
    }

    if let Err(e) = tx.commit() {
        return Json(ApiResponse::error(&format!("提交事务失败: {}", e)));
    }

    Json(ApiResponse::success("退回成功".to_string()))
}

#[handler]
async fn review_task_handler(
    body: Json<ReviewTaskRequest>,
    state: poem::web::Data<&AppState>,
) -> Json<ApiResponse<String>> {
    let db = state.db.lock().await;
    let task = match get_task_by_id(&db.conn, body.task_id) {
        Ok(Some(t)) => t,
        Ok(None) => return Json(ApiResponse::error("任务不存在")),
        Err(e) => return Json(ApiResponse::error(&format!("获取任务失败: {}", e))),
    };

    if task.status != "pending_review" {
        return Json(ApiResponse::error("当前状态不支持复核操作"));
    }

    if body.remark.as_deref().unwrap_or("").is_empty() {
        return Json(ApiResponse::error("复核意见为必填项"));
    }

    let evidence = body.evidence.clone();
    if evidence.is_some() {
        let ev = evidence.as_ref().unwrap();
        let etype = ev.evidence_type.as_deref().unwrap_or("");
        let etitle = ev.title.as_deref().unwrap_or("");
        let eurl = ev.file_url.as_deref().unwrap_or("");
        if etype.is_empty() || etitle.is_empty() || eurl.is_empty() {
            return Json(ApiResponse::error("证据类型、标题、文件链接为必填项"));
        }
    }

    let tx = match db.conn.unchecked_transaction() {
        Ok(tx) => tx,
        Err(e) => return Json(ApiResponse::error(&format!("开启事务失败: {}", e))),
    };

    let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    if let Err(e) = tx.execute(
        "UPDATE promotion_tasks 
         SET status = 'reviewed', current_role = 'buyer', 
             return_reason = NULL, updated_at = ?1
         WHERE id = ?2",
        params![now, body.task_id],
    ) {
        let _ = tx.rollback();
        return Json(ApiResponse::error(&format!("复核任务失败: {}", e)));
    }

    if let Err(e) = build_evidence_and_audit(
        &tx,
        body.task_id,
        &task.task_no,
        body.operator_id,
        &body.operator_name,
        &body.operator_role,
        "review",
        Some(&task.status),
        "reviewed",
        body.remark.as_deref(),
        body.evidence_url.as_deref(),
        evidence,
    ) {
        let _ = tx.rollback();
        return Json(ApiResponse::error(&format!("证据或审计写入失败，复核通过已回滚: {}", e)));
    }

    if let Err(e) = tx.commit() {
        return Json(ApiResponse::error(&format!("提交事务失败: {}", e)));
    }

    Json(ApiResponse::success("复核通过".to_string()))
}

#[handler]
async fn archive_task_handler(
    body: Json<ArchiveTaskRequest>,
    state: poem::web::Data<&AppState>,
) -> Json<ApiResponse<String>> {
    let db = state.db.lock().await;
    let task = match get_task_by_id(&db.conn, body.task_id) {
        Ok(Some(t)) => t,
        Ok(None) => return Json(ApiResponse::error("任务不存在")),
        Err(e) => return Json(ApiResponse::error(&format!("获取任务失败: {}", e))),
    };

    if task.status != "reviewed" {
        return Json(ApiResponse::error("当前状态不支持归档操作"));
    }

    let evidence = body.evidence.clone();

    let tx = match db.conn.unchecked_transaction() {
        Ok(tx) => tx,
        Err(e) => return Json(ApiResponse::error(&format!("开启事务失败: {}", e))),
    };

    let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    if let Err(e) = tx.execute(
        "UPDATE promotion_tasks 
         SET status = 'completed', current_role = 'buyer', updated_at = ?1
         WHERE id = ?2",
        params![now, body.task_id],
    ) {
        let _ = tx.rollback();
        return Json(ApiResponse::error(&format!("归档任务失败: {}", e)));
    }

    if let Err(e) = build_evidence_and_audit(
        &tx,
        body.task_id,
        &task.task_no,
        body.operator_id,
        &body.operator_name,
        &body.operator_role,
        "archive",
        Some(&task.status),
        "completed",
        body.remark.as_deref(),
        None,
        evidence,
    ) {
        let _ = tx.rollback();
        return Json(ApiResponse::error(&format!("证据写入失败，操作已回滚: {}", e)));
    }

    if let Err(e) = tx.commit() {
        return Json(ApiResponse::error(&format!("提交事务失败: {}", e)));
    }

    Json(ApiResponse::success("归档成功".to_string()))
}

#[handler]
async fn batch_operation_handler(
    body: Json<BatchOperationRequest>,
    state: poem::web::Data<&AppState>,
) -> Json<ApiResponse<BatchOperationResult>> {
    let mut success_count = 0i64;
    let mut failed_count = 0i64;
    let mut failed_details = Vec::new();

    if body.evidence.is_none() {
        return Json(ApiResponse::error("批量操作必须提供证据材料"));
    }
    let ev = body.evidence.as_ref().unwrap();
    let etype = ev.evidence_type.as_deref().unwrap_or("");
    let etitle = ev.title.as_deref().unwrap_or("");
    let eurl = ev.file_url.as_deref().unwrap_or("");
    if etype.is_empty() || etitle.is_empty() || eurl.is_empty() {
        return Json(ApiResponse::error("批量操作证据类型、标题、文件链接为必填项"));
    }

    let db = state.db.lock().await;

    let action_map: [(&str, &str, &str); 4] = [
        ("assign", "assign", "assigned"),
        ("submit-review", "submit", "pending_review"),
        ("review", "review", "reviewed"),
        ("archive", "archive", "completed"),
    ];
    let (action, to_status) = match action_map.iter().find(|&&(a, _, _)| a == body.action) {
        Some(&(_, a, t)) => (a, t),
        None => return Json(ApiResponse::error("不支持的批量操作")),
    };

    for &task_id in &body.task_ids {
        let task = match get_task_by_id(&db.conn, task_id) {
            Ok(Some(t)) => t,
            Ok(None) => {
                failed_count += 1;
                failed_details.push(BatchFailedDetail {
                    task_id,
                    task_no: None,
                    from_status: None,
                    to_status: None,
                    reason: "任务不存在".to_string(),
                });
                continue;
            }
            Err(e) => {
                failed_count += 1;
                failed_details.push(BatchFailedDetail {
                    task_id,
                    task_no: None,
                    from_status: None,
                    to_status: None,
                    reason: format!("获取任务失败: {}", e),
                });
                continue;
            }
        };

        let status_check = match body.action.as_str() {
            "assign" => task.status == "pending_assign",
            "submit-review" => task.status == "in_progress",
            "review" => task.status == "pending_review",
            "archive" => task.status == "reviewed",
            _ => false,
        };

        if !status_check {
            failed_count += 1;
            failed_details.push(BatchFailedDetail {
                task_id,
                task_no: Some(task.task_no.clone()),
                from_status: Some(task.status.clone()),
                to_status: Some(to_status.to_string()),
                reason: format!("当前状态[{}]不支持{}操作", task.status, match body.action.as_str() {
                    "assign" => "分派",
                    "submit-review" => "提交复核",
                    "review" => "复核",
                    "archive" => "归档",
                    _ => "",
                }),
            });
            continue;
        }

        let tx = match db.conn.unchecked_transaction() {
            Ok(tx) => tx,
            Err(e) => {
                failed_count += 1;
                failed_details.push(BatchFailedDetail {
                    task_id,
                    task_no: Some(task.task_no.clone()),
                    from_status: Some(task.status.clone()),
                    to_status: Some(to_status.to_string()),
                    reason: format!("开启事务失败: {}", e),
                });
                continue;
            }
        };

        let update_result = match body.action.as_str() {
            "assign" => {
                let sm_id = body.store_manager_id.unwrap_or(0);
                if sm_id == 0 {
                    failed_count += 1;
                    failed_details.push(BatchFailedDetail {
                        task_id,
                        task_no: Some(task.task_no.clone()),
                        from_status: Some(task.status.clone()),
                        to_status: Some(to_status.to_string()),
                        reason: "批量分派需指定门店主管".to_string(),
                    });
                    continue;
                }
                let dl = body.process_deadline.clone().unwrap_or_default();
                let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
                tx.execute(
                    "UPDATE promotion_tasks SET store_manager_id=?1, status='assigned', current_role='store_manager', process_deadline=?2, updated_at=?3 WHERE id=?4",
                    params![sm_id, dl, now, task_id],
                )
            }
            "submit-review" => {
                let as_id = body.area_supervisor_id.unwrap_or(0);
                if as_id == 0 {
                    failed_count += 1;
                    failed_details.push(BatchFailedDetail {
                        task_id,
                        task_no: Some(task.task_no.clone()),
                        from_status: Some(task.status.clone()),
                        to_status: Some(to_status.to_string()),
                        reason: "批量提交复核需指定区域督导".to_string(),
                    });
                    continue;
                }
                let ac = body.actual_cost.unwrap_or(0.0);
                let rdl = body.review_deadline.clone().unwrap_or_default();
                let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
                tx.execute(
                    "UPDATE promotion_tasks SET area_supervisor_id=?1, actual_cost=?2, status='pending_review', current_role='area_supervisor', review_deadline=?3, updated_at=?4 WHERE id=?5",
                    params![as_id, ac, rdl, now, task_id],
                )
            }
            "review" => {
                let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
                tx.execute(
                    "UPDATE promotion_tasks SET status='reviewed', current_role='buyer', return_reason=NULL, updated_at=?1 WHERE id=?2",
                    params![now, task_id],
                )
            }
            "archive" => {
                let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
                tx.execute(
                    "UPDATE promotion_tasks SET status='completed', current_role='buyer', updated_at=?1 WHERE id=?2",
                    params![now, task_id],
                )
            }
            _ => Err(rusqlite::Error::InvalidParameterName("不支持的批量操作".to_string())),
        };

        if let Err(e) = update_result {
            let _ = tx.rollback();
            failed_count += 1;
            failed_details.push(BatchFailedDetail {
                task_id,
                task_no: Some(task.task_no.clone()),
                from_status: Some(task.status.clone()),
                to_status: Some(to_status.to_string()),
                reason: format!("状态更新失败: {}", e),
            });
            continue;
        }

        let evidence_clone = body.evidence.clone();
        if let Err(e) = build_evidence_and_audit(
            &tx,
            task_id,
            &task.task_no,
            body.operator_id,
            &body.operator_name,
            &body.operator_role,
            action,
            Some(&task.status),
            to_status,
            body.remark.as_deref(),
            None,
            evidence_clone,
        ) {
            let _ = tx.rollback();
            failed_count += 1;
            failed_details.push(BatchFailedDetail {
                task_id,
                task_no: Some(task.task_no.clone()),
                from_status: Some(task.status.clone()),
                to_status: Some(to_status.to_string()),
                reason: format!("证据/审计写入失败，操作已回滚: {}", e),
            });
            continue;
        }

        if let Err(e) = tx.commit() {
            failed_count += 1;
            failed_details.push(BatchFailedDetail {
                task_id,
                task_no: Some(task.task_no.clone()),
                from_status: Some(task.status.clone()),
                to_status: Some(to_status.to_string()),
                reason: format!("提交事务失败: {}", e),
            });
            continue;
        }

        success_count += 1;
    }

    Json(ApiResponse::success(BatchOperationResult {
        success_count,
        failed_count,
        failed_details,
    }))
}

#[handler]
async fn get_audit_logs_handler(
    id: Path<i64>,
    state: poem::web::Data<&AppState>,
) -> Json<ApiResponse<Vec<AuditLog>>> {
    let db = state.db.lock().await;
    match list_audit_logs(&db.conn, id.0) {
        Ok(logs) => Json(ApiResponse::success(logs)),
        Err(e) => Json(ApiResponse::error(&format!("获取审计日志失败: {}", e))),
    }
}

#[handler]
async fn list_all_audit_handler(
    query: Query<ListAuditParams>,
    state: poem::web::Data<&AppState>,
) -> Json<ApiResponse<AuditListResponse>> {
    let db = state.db.lock().await;
    let page = query.page.unwrap_or(1);
    let page_size = query.page_size.unwrap_or(20);
    let offset = (page - 1) * page_size;

    match list_all_audit_logs(
        &db.conn,
        query.task_id,
        query.task_no.as_deref(),
        query.operator_name.as_deref(),
        query.operator_role.as_deref(),
        query.action.as_deref(),
        query.date_from.as_deref(),
        query.date_to.as_deref(),
        page_size,
        offset,
    ) {
        Ok((list, total)) => Json(ApiResponse::success(AuditListResponse { list, total })),
        Err(e) => Json(ApiResponse::error(&format!("获取全量审计日志失败: {}", e))),
    }
}

#[handler]
async fn get_evidences_handler(
    id: Path<i64>,
    state: poem::web::Data<&AppState>,
) -> Json<ApiResponse<Vec<TaskEvidence>>> {
    let db = state.db.lock().await;
    match list_evidences(&db.conn, id.0) {
        Ok(evidences) => Json(ApiResponse::success(evidences)),
        Err(e) => Json(ApiResponse::error(&format!("获取证据列表失败: {}", e))),
    }
}

#[handler]
async fn add_evidence_handler(
    id: Path<i64>,
    body: Json<AddEvidenceRequest>,
    state: poem::web::Data<&AppState>,
) -> Json<ApiResponse<i64>> {
    let db = state.db.lock().await;
    let task = match get_task_by_id(&db.conn, id.0) {
        Ok(Some(t)) => t,
        Ok(None) => return Json(ApiResponse::error("任务不存在")),
        Err(e) => return Json(ApiResponse::error(&format!("获取任务失败: {}", e))),
    };

    let evidence_id = match add_evidence(
        &db.conn,
        id.0,
        None,
        body.uploader_id,
        body.uploader_name.as_deref(),
        &body.evidence_type,
        &body.title,
        body.description.as_deref(),
        body.file_url.as_deref(),
        body.file_name.as_deref(),
        body.file_size,
    ) {
        Ok(eid) => eid,
        Err(e) => return Json(ApiResponse::error(&format!("添加证据失败: {}", e))),
    };

    let log_id = add_audit_log(
        &db.conn,
        id.0,
        Some(&task.task_no),
        body.operator_id,
        &body.operator_name,
        &body.operator_role,
        "evidence",
        Some(&task.status),
        &task.status,
        body.remark.as_deref().or(Some("补充证据材料")),
        body.file_url.as_deref(),
        Some(evidence_id),
    ).ok();

    if let (Some(_lid), Ok(_)) = (log_id, 
        db.conn.execute(
            "UPDATE task_evidences SET audit_log_id = ?1 WHERE id = ?2",
            params![log_id, evidence_id],
        )
    ) {}

    Json(ApiResponse::success(evidence_id))
}

#[handler]
async fn get_stats_handler(
    state: poem::web::Data<&AppState>,
) -> Json<ApiResponse<serde_json::Value>> {
    let mut db = state.db.lock().await;
    let _ = db.update_overdue_status();
    drop(db);

    let db = state.db.lock().await;
    match get_task_stats(&db.conn) {
        Ok(stats) => Json(ApiResponse::success(stats)),
        Err(e) => Json(ApiResponse::error(&format!("获取统计数据失败: {}", e))),
    }
}

#[handler]
async fn list_stores_handler(
    state: poem::web::Data<&AppState>,
) -> Json<ApiResponse<Vec<String>>> {
    let db = state.db.lock().await;
    match list_stores(&db.conn) {
        Ok(stores) => Json(ApiResponse::success(stores)),
        Err(e) => Json(ApiResponse::error(&format!("获取门店列表失败: {}", e))),
    }
}

#[tokio::main]
async fn main() -> Result<(), std::io::Error> {
    tracing_subscriber::fmt::init();

    let db_path = "../data/promotion.db";
    let schema_path = "../data/schema.sql";
    let seed_path = "../data/seed.sql";

    let db = Database::new(db_path).expect("Failed to open database");
    db.init_schema(schema_path).expect("Failed to init schema");
    let _ = db.seed_data(seed_path);
    let _ = db.update_overdue_status();

    let app_state = AppState {
        db: Arc::new(Mutex::new(db)),
    };

    let cors = Cors::new()
        .allow_origin("http://localhost:8010")
        .allow_methods(vec!["GET", "POST", "PUT", "DELETE", "OPTIONS"])
        .allow_headers(vec!["Content-Type", "Authorization"]);

    let app = Route::new()
        .at("/api/health", get(health))
        .at("/api/auth/login", post(login))
        .at("/api/users", get(list_users))
        .at("/api/tasks", get(list_tasks_handler).post(create_task_handler))
        .at("/api/tasks/:id", get(get_task_handler))
        .at("/api/tasks/assign", post(assign_task_handler))
        .at("/api/tasks/process", post(process_task_handler))
        .at("/api/tasks/submit-review", post(submit_review_handler))
        .at("/api/tasks/return", post(return_task_handler))
        .at("/api/tasks/review", post(review_task_handler))
        .at("/api/tasks/archive", post(archive_task_handler))
        .at("/api/tasks/batch", post(batch_operation_handler))
        .at("/api/tasks/:id/audit-logs", get(get_audit_logs_handler))
        .at("/api/tasks/:id/evidences", get(get_evidences_handler).post(add_evidence_handler))
        .at("/api/audit-logs", get(list_all_audit_handler))
        .at("/api/tasks/stats", get(get_stats_handler))
        .at("/api/stores", get(list_stores_handler))
        .with(cors)
        .data(app_state);

    tracing::info!("Server starting on http://localhost:3010");
    Server::new(TcpListener::bind("0.0.0.0:3010"))
        .run(app)
        .await
}
