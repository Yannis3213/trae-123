use rocket::serde::json::Json;
use rocket::State;
use crate::db::Db;
use crate::models::*;
use chrono::Utc;

fn write_log(
    conn: &rusqlite::Connection,
    requisition_id: &str,
    action: &str,
    operator: &str,
    operator_role: &str,
    detail: &str,
    version: Option<i32>,
    err_code: Option<&str>,
) -> Result<(), String> {
    let log_id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().naive_utc().format("%Y-%m-%dT%H:%M:%S").to_string();
    conn.execute(
        "INSERT INTO operation_logs (id, requisition_id, action, operator, operator_role, detail, version, err_code, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        rusqlite::params![log_id, requisition_id, action, operator, operator_role, detail, version, err_code, now],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

#[post("/auth/login", data = "<input>")]
pub fn login(db: &State<Db>, input: Json<LoginInput>) -> Json<ApiResponse<LoginResponse>> {
    let conn = db.0.lock().map_err(|e| e.to_string()).unwrap();
    let mut stmt = conn.prepare("SELECT id, username, password, display_name, role, store_name FROM users WHERE username = ?1")
        .map_err(|e| e.to_string()).unwrap();
    let user_result = stmt.query_row(rusqlite::params![input.username], |row| {
        Ok(User {
            id: row.get(0)?,
            username: row.get(1)?,
            password: row.get(2)?,
            display_name: row.get(3)?,
            role: row.get(4)?,
            store_name: row.get(5)?,
        })
    });

    match user_result {
        Ok(user) if user.password == input.password => {
            Json(ApiResponse::success(LoginResponse {
                token: format!("token-{}", user.id),
                user,
            }))
        }
        Ok(_) => Json(ApiResponse::error("密码错误".to_string(), Some(ERR_INVALID_INPUT.to_string()))),
        Err(_) => Json(ApiResponse::error("用户不存在".to_string(), Some(ERR_NOT_FOUND.to_string()))),
    }
}

#[get("/users")]
pub fn get_users(db: &State<Db>) -> Json<ApiResponse<Vec<User>>> {
    let conn = db.0.lock().unwrap();
    let mut stmt = conn.prepare("SELECT id, username, password, display_name, role, store_name FROM users").unwrap();
    let users: Vec<User> = stmt.query_map([], |row| {
        Ok(User {
            id: row.get(0)?,
            username: row.get(1)?,
            password: row.get(2)?,
            display_name: row.get(3)?,
            role: row.get(4)?,
            store_name: row.get(5)?,
        })
    }).unwrap().filter_map(|u| u.ok()).collect();
    Json(ApiResponse::success(users))
}

fn row_to_requisition(row: &rusqlite::Row) -> rusqlite::Result<Requisition> {
    Ok(Requisition {
        id: row.get(0)?,
        title: row.get(1)?,
        store_name: row.get(2)?,
        responsible_person: row.get(3)?,
        responsible_person_id: row.get(4)?,
        priority: row.get(5)?,
        deadline: row.get(6)?,
        status: row.get(7)?,
        stage: row.get(8)?,
        inspection_category: row.get(9)?,
        inspection_items: row.get(10)?,
        rectification_items: row.get(11)?,
        review_items: row.get(12)?,
        evidence_urls: row.get(13)?,
        rejection_reason: row.get(14)?,
        version: row.get(15)?,
        created_at: row.get(16)?,
        updated_at: row.get(17)?,
    })
}

#[get("/requisitions?<status>&<stage>&<responsible_person>&<priority>&<deadline_from>&<deadline_to>&<store_name>&<keyword>")]
pub fn list_requisitions(
    db: &State<Db>,
    status: Option<&str>,
    stage: Option<&str>,
    responsible_person: Option<&str>,
    priority: Option<&str>,
    deadline_from: Option<&str>,
    deadline_to: Option<&str>,
    store_name: Option<&str>,
    keyword: Option<&str>,
) -> Json<ApiResponse<Vec<Requisition>>> {
    let conn = db.0.lock().unwrap();
    let mut sql = String::from(
        "SELECT id, title, store_name, responsible_person, responsible_person_id, priority, deadline, status, stage, inspection_category, inspection_items, rectification_items, review_items, evidence_urls, rejection_reason, version, created_at, updated_at FROM requisitions WHERE 1=1"
    );
    let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = Vec::new();

    if let Some(s) = status {
        if s == "pending_submit" {
            sql.push_str(" AND status = 'draft'");
        } else if s == "rejected" {
            sql.push_str(" AND status = 'rejected'");
        } else if s == "resubmit" {
            sql.push_str(" AND status = 'resubmitted'");
        } else {
            sql.push_str(" AND status = ?");
            params.push(Box::new(s.to_string()));
        }
    }
    if let Some(s) = stage {
        sql.push_str(" AND stage = ?");
        params.push(Box::new(s.to_string()));
    }
    if let Some(s) = responsible_person {
        sql.push_str(" AND responsible_person = ?");
        params.push(Box::new(s.to_string()));
    }
    if let Some(s) = priority {
        sql.push_str(" AND priority = ?");
        params.push(Box::new(s.to_string()));
    }
    if let Some(s) = deadline_from {
        sql.push_str(" AND deadline >= ?");
        params.push(Box::new(s.to_string()));
    }
    if let Some(s) = deadline_to {
        sql.push_str(" AND deadline <= ?");
        params.push(Box::new(s.to_string()));
    }
    if let Some(s) = store_name {
        sql.push_str(" AND store_name = ?");
        params.push(Box::new(s.to_string()));
    }
    if let Some(s) = keyword {
        sql.push_str(" AND (title LIKE ? OR inspection_category LIKE ?)");
        let kw = format!("%{}%", s);
        params.push(Box::new(kw.clone()));
        params.push(Box::new(kw));
    }

    sql.push_str(" ORDER BY updated_at DESC");

    let param_refs: Vec<&dyn rusqlite::types::ToSql> = params.iter().map(|p| p.as_ref()).collect();
    let mut stmt = conn.prepare(&sql).unwrap();
    let results: Vec<Requisition> = stmt.query_map(param_refs.as_slice(), |row| row_to_requisition(row))
        .unwrap()
        .filter_map(|r| r.ok())
        .collect();
    Json(ApiResponse::success(results))
}

#[get("/requisitions/<id>")]
pub fn get_requisition(db: &State<Db>, id: &str) -> Json<ApiResponse<Requisition>> {
    let conn = db.0.lock().unwrap();
    let result = conn.query_row(
        "SELECT id, title, store_name, responsible_person, responsible_person_id, priority, deadline, status, stage, inspection_category, inspection_items, rectification_items, review_items, evidence_urls, rejection_reason, version, created_at, updated_at FROM requisitions WHERE id = ?1",
        rusqlite::params![id],
        |row| row_to_requisition(row),
    );
    match result {
        Ok(r) => Json(ApiResponse::success(r)),
        Err(_) => Json(ApiResponse::error("整改单不存在".to_string(), Some(ERR_NOT_FOUND.to_string()))),
    }
}

#[post("/requisitions", data = "<input>")]
pub fn create_requisition(db: &State<Db>, input: Json<CreateRequisitionInput>) -> Json<ApiResponse<Requisition>> {
    let conn = db.0.lock().map_err(|e| e.to_string()).unwrap();
    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().naive_utc().format("%Y-%m-%dT%H:%M:%S").to_string();

    conn.execute(
        "INSERT INTO requisitions (id, title, store_name, responsible_person, responsible_person_id, priority, deadline, status, stage, inspection_category, inspection_items, rectification_items, review_items, evidence_urls, rejection_reason, version, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'draft', 'registration', ?8, ?9, ?10, ?11, ?12, NULL, 1, ?13, ?14)",
        rusqlite::params![id, input.title, input.store_name, input.responsible_person, input.responsible_person_id, input.priority, input.deadline, input.inspection_category, input.inspection_items, input.rectification_items, input.review_items, input.evidence_urls, now, now],
    ).map_err(|e: rusqlite::Error| -> String { e.to_string() }).unwrap();

    let _ = write_log(&conn, &id, "create", &input.responsible_person, "store_manager", "创建巡检整改单", Some(1), None);

    let result = conn.query_row(
        "SELECT id, title, store_name, responsible_person, responsible_person_id, priority, deadline, status, stage, inspection_category, inspection_items, rectification_items, review_items, evidence_urls, rejection_reason, version, created_at, updated_at FROM requisitions WHERE id = ?1",
        rusqlite::params![id],
        |row| row_to_requisition(row),
    ).map_err(|e| e.to_string());

    match result {
        Ok(r) => Json(ApiResponse::success(r)),
        Err(e) => Json(ApiResponse::error(e, Some(ERR_INVALID_INPUT.to_string()))),
    }
}

#[put("/requisitions/<id>", data = "<input>")]
pub fn update_requisition(db: &State<Db>, id: &str, input: Json<UpdateRequisitionInput>) -> Json<ApiResponse<Requisition>> {
    let conn = db.0.lock().map_err(|e| e.to_string()).unwrap();

    let existing: Option<Requisition> = conn.query_row(
        "SELECT id, title, store_name, responsible_person, responsible_person_id, priority, deadline, status, stage, inspection_category, inspection_items, rectification_items, review_items, evidence_urls, rejection_reason, version, created_at, updated_at FROM requisitions WHERE id = ?1",
        rusqlite::params![id],
        |row| row_to_requisition(row),
    ).ok();

    let existing = match existing {
        Some(e) => e,
        None => return Json(ApiResponse::error("整改单不存在".to_string(), Some(ERR_NOT_FOUND.to_string()))),
    };

    if existing.version != input.version {
        let _ = write_log(&conn, id, "update_failed", &input.responsible_person.clone().unwrap_or(existing.responsible_person.clone()), "store_manager", &format!("旧版本冲突：当前版本{}，请求版本{}", existing.version, input.version), Some(existing.version), Some(ERR_VERSION_CONFLICT));
        return Json(ApiResponse::error(format!("旧版本冲突：当前版本{}，请刷新后重试", existing.version), Some(ERR_VERSION_CONFLICT.to_string())));
    }

    if existing.status != "draft" && existing.status != "rejected" && existing.status != "resubmitted" {
        return Json(ApiResponse::error("当前状态不允许编辑".to_string(), Some(ERR_STATUS_CONFLICT.to_string())));
    }

    let now = Utc::now().naive_utc().format("%Y-%m-%dT%H:%M:%S").to_string();
    let title = input.title.as_ref().unwrap_or(&existing.title);
    let store_name = input.store_name.as_ref().unwrap_or(&existing.store_name);
    let responsible_person = input.responsible_person.as_ref().unwrap_or(&existing.responsible_person);
    let responsible_person_id = input.responsible_person_id.as_ref().unwrap_or(&existing.responsible_person_id);
    let priority = input.priority.as_ref().unwrap_or(&existing.priority);
    let deadline = input.deadline.as_ref().unwrap_or(&existing.deadline);
    let inspection_category = input.inspection_category.as_ref().unwrap_or(&existing.inspection_category);
    let inspection_items = input.inspection_items.as_ref().unwrap_or(&existing.inspection_items);
    let rectification_items = input.rectification_items.as_ref().unwrap_or(&existing.rectification_items);
    let review_items = input.review_items.as_ref().unwrap_or(&existing.review_items);
    let evidence_urls = input.evidence_urls.as_ref().unwrap_or(&existing.evidence_urls);
    let new_version = existing.version + 1;

    conn.execute(
        "UPDATE requisitions SET title=?1, store_name=?2, responsible_person=?3, responsible_person_id=?4, priority=?5, deadline=?6, inspection_category=?7, inspection_items=?8, rectification_items=?9, review_items=?10, evidence_urls=?11, version=?12, updated_at=?13 WHERE id=?14",
        rusqlite::params![title, store_name, responsible_person, responsible_person_id, priority, deadline, inspection_category, inspection_items, rectification_items, review_items, evidence_urls, new_version, now, id],
    ).map_err(|e| e.to_string()).unwrap();

    let _ = write_log(&conn, id, "update", responsible_person, "store_manager", "编辑更新整改单", Some(new_version), None);

    let result = conn.query_row(
        "SELECT id, title, store_name, responsible_person, responsible_person_id, priority, deadline, status, stage, inspection_category, inspection_items, rectification_items, review_items, evidence_urls, rejection_reason, version, created_at, updated_at FROM requisitions WHERE id = ?1",
        rusqlite::params![id],
        |row| row_to_requisition(row),
    ).map_err(|e| e.to_string());

    match result {
        Ok(r) => Json(ApiResponse::success(r)),
        Err(e) => Json(ApiResponse::error(e, Some(ERR_INVALID_INPUT.to_string()))),
    }
}

#[post("/requisitions/<id>/action", data = "<input>")]
pub fn change_status(db: &State<Db>, id: &str, input: Json<StatusChangeInput>) -> Json<ApiResponse<Requisition>> {
    let conn = db.0.lock().map_err(|e| e.to_string()).unwrap();

    let existing: Option<Requisition> = conn.query_row(
        "SELECT id, title, store_name, responsible_person, responsible_person_id, priority, deadline, status, stage, inspection_category, inspection_items, rectification_items, review_items, evidence_urls, rejection_reason, version, created_at, updated_at FROM requisitions WHERE id = ?1",
        rusqlite::params![id],
        |row| row_to_requisition(row),
    ).ok();

    let existing = match existing {
        Some(e) => e,
        None => return Json(ApiResponse::error("整改单不存在".to_string(), Some(ERR_NOT_FOUND.to_string()))),
    };

    if existing.version != input.version {
        let _ = write_log(&conn, id, "action_failed", &input.operator_name, &input.operator_role, &format!("旧版本冲突：当前版本{}，请求版本{}", existing.version, input.version), Some(existing.version), Some(ERR_VERSION_CONFLICT));
        return Json(ApiResponse::error(format!("旧版本冲突：当前版本{}，请刷新后重试", existing.version), Some(ERR_VERSION_CONFLICT.to_string())));
    }

    let now = Utc::now().naive_utc().format("%Y-%m-%dT%H:%M:%S").to_string();

    enum ActionResult {
        Success { new_status: String, new_stage: String, action_label: String, detail: String },
        Error { msg: String, code: &'static str },
    }

    let result = match input.action.as_str() {
        "submit" => {
            if existing.status != "draft" && existing.status != "rejected" && existing.status != "resubmitted" {
                ActionResult::Error { msg: format!("状态冲突：{}当前为{}，不允许提交", id, existing.status), code: ERR_STATUS_CONFLICT }
            } else if existing.evidence_urls == "[]" || existing.evidence_urls.is_empty() {
                ActionResult::Error { msg: format!("缺证据：{}未上传整改证据", id), code: ERR_MISSING_EVIDENCE }
            } else if input.operator_role != "store_manager" {
                ActionResult::Error { msg: format!("越权：{}需门店店长提交", id), code: ERR_UNAUTHORIZED }
            } else {
                ActionResult::Success { new_status: "submitted".to_string(), new_stage: "verification".to_string(), action_label: "submit".to_string(), detail: "提交整改单进入核验阶段".to_string() }
            }
        }
        "verify" => {
            if existing.status != "submitted" {
                ActionResult::Error { msg: format!("状态冲突：{}当前为{}，不允许核验", id, existing.status), code: ERR_STATUS_CONFLICT }
            } else if input.operator_role != "qc_specialist" {
                ActionResult::Error { msg: format!("越权：{}需品控专员核验", id), code: ERR_UNAUTHORIZED }
            } else {
                ActionResult::Success { new_status: "verified".to_string(), new_stage: "archive".to_string(), action_label: "verify".to_string(), detail: "核验通过，进入复核归档阶段".to_string() }
            }
        }
        "review" => {
            if existing.status != "verified" {
                ActionResult::Error { msg: format!("状态冲突：{}当前为{}，不允许复核", id, existing.status), code: ERR_STATUS_CONFLICT }
            } else if input.operator_role != "operations_manager" {
                ActionResult::Error { msg: format!("越权：{}需营运经理复核", id), code: ERR_UNAUTHORIZED }
            } else {
                ActionResult::Success { new_status: "archived".to_string(), new_stage: "archive".to_string(), action_label: "review".to_string(), detail: "复核通过，已归档".to_string() }
            }
        }
        "reject" => {
            if existing.status != "submitted" && existing.status != "verified" {
                ActionResult::Error { msg: format!("状态冲突：{}当前为{}，不允许退回", id, existing.status), code: ERR_STATUS_CONFLICT }
            } else if input.operator_role != "qc_specialist" && input.operator_role != "operations_manager" {
                ActionResult::Error { msg: format!("越权：{}需品控专员或营运经理退回", id), code: ERR_UNAUTHORIZED }
            } else {
                let reason = input.reason.as_deref().unwrap_or("未说明原因");
                ActionResult::Success { new_status: "rejected".to_string(), new_stage: "registration".to_string(), action_label: "reject".to_string(), detail: format!("退回整改单，原因：{}", reason) }
            }
        }
        "resubmit" => {
            if existing.status != "rejected" {
                ActionResult::Error { msg: format!("状态冲突：{}当前为{}，只有被退回的单据可以重新提交", id, existing.status), code: ERR_STATUS_CONFLICT }
            } else if input.operator_role != "store_manager" {
                ActionResult::Error { msg: format!("越权：{}需门店店长重新提交", id), code: ERR_UNAUTHORIZED }
            } else {
                ActionResult::Success { new_status: "resubmitted".to_string(), new_stage: "registration".to_string(), action_label: "resubmit".to_string(), detail: "重新提交整改单".to_string() }
            }
        }
        _ => ActionResult::Error { msg: format!("未知操作：{}", input.action), code: ERR_INVALID_INPUT },
    };

    match result {
        ActionResult::Error { msg, code } => {
            let _ = write_log(&conn, id, &format!("{}_failed", input.action), &input.operator_name, &input.operator_role, &msg, Some(existing.version), Some(code));
            return Json(ApiResponse::error(msg, Some(code.to_string())));
        }
        ActionResult::Success { new_status, new_stage, action_label, detail } => {
            let new_version = if input.action == "reject" { existing.version + 1 } else { existing.version };

            conn.execute(
                "UPDATE requisitions SET status=?1, stage=?2, rejection_reason=?3, version=?4, updated_at=?5 WHERE id=?6",
                rusqlite::params![new_status, new_stage, input.reason, new_version, now, id],
            ).map_err(|e| e.to_string()).unwrap();

            let _ = write_log(&conn, id, &action_label, &input.operator_name, &input.operator_role, &detail, Some(new_version), None);

            let result = conn.query_row(
                "SELECT id, title, store_name, responsible_person, responsible_person_id, priority, deadline, status, stage, inspection_category, inspection_items, rectification_items, review_items, evidence_urls, rejection_reason, version, created_at, updated_at FROM requisitions WHERE id = ?1",
                rusqlite::params![id],
                |row| row_to_requisition(row),
            ).map_err(|e| e.to_string());

            match result {
                Ok(r) => Json(ApiResponse::success(r)),
                Err(e) => Json(ApiResponse::error(e, Some(ERR_INVALID_INPUT.to_string()))),
            }
        }
    }
}

struct BatchCheckResult {
    can_proceed: bool,
    new_status: String,
    new_stage: String,
    action_label: String,
    detail: String,
    err_code: String,
}

fn check_batch_action(action: &str, existing: &Requisition, operator_role: &str, rid: &str) -> BatchCheckResult {
    match action {
        "submit" => {
            if existing.status != "draft" && existing.status != "rejected" && existing.status != "resubmitted" {
                return BatchCheckResult { can_proceed: false, new_status: String::new(), new_stage: String::new(), action_label: String::new(), detail: format!("状态冲突：{}当前为{}，不允许提交", rid, existing.status), err_code: ERR_STATUS_CONFLICT.to_string() };
            }
            if existing.evidence_urls == "[]" || existing.evidence_urls.is_empty() {
                return BatchCheckResult { can_proceed: false, new_status: String::new(), new_stage: String::new(), action_label: String::new(), detail: format!("缺证据：{}未上传整改证据", rid), err_code: ERR_MISSING_EVIDENCE.to_string() };
            }
            if operator_role != "store_manager" {
                return BatchCheckResult { can_proceed: false, new_status: String::new(), new_stage: String::new(), action_label: String::new(), detail: format!("越权：{}需门店店长提交", rid), err_code: ERR_UNAUTHORIZED.to_string() };
            }
            BatchCheckResult { can_proceed: true, new_status: "submitted".to_string(), new_stage: "verification".to_string(), action_label: "submit".to_string(), detail: "提交整改单进入核验阶段".to_string(), err_code: String::new() }
        }
        "verify" => {
            if existing.status != "submitted" {
                return BatchCheckResult { can_proceed: false, new_status: String::new(), new_stage: String::new(), action_label: String::new(), detail: format!("状态冲突：{}当前为{}，不允许核验", rid, existing.status), err_code: ERR_STATUS_CONFLICT.to_string() };
            }
            if operator_role != "qc_specialist" {
                return BatchCheckResult { can_proceed: false, new_status: String::new(), new_stage: String::new(), action_label: String::new(), detail: format!("越权：{}需品控专员核验", rid), err_code: ERR_UNAUTHORIZED.to_string() };
            }
            BatchCheckResult { can_proceed: true, new_status: "verified".to_string(), new_stage: "archive".to_string(), action_label: "verify".to_string(), detail: "核验通过，进入复核归档阶段".to_string(), err_code: String::new() }
        }
        "review" => {
            if existing.status != "verified" {
                return BatchCheckResult { can_proceed: false, new_status: String::new(), new_stage: String::new(), action_label: String::new(), detail: format!("状态冲突：{}当前为{}，不允许复核", rid, existing.status), err_code: ERR_STATUS_CONFLICT.to_string() };
            }
            if operator_role != "operations_manager" {
                return BatchCheckResult { can_proceed: false, new_status: String::new(), new_stage: String::new(), action_label: String::new(), detail: format!("越权：{}需营运经理复核", rid), err_code: ERR_UNAUTHORIZED.to_string() };
            }
            BatchCheckResult { can_proceed: true, new_status: "archived".to_string(), new_stage: "archive".to_string(), action_label: "review".to_string(), detail: "复核通过，已归档".to_string(), err_code: String::new() }
        }
        "reject" => {
            if existing.status != "submitted" && existing.status != "verified" {
                return BatchCheckResult { can_proceed: false, new_status: String::new(), new_stage: String::new(), action_label: String::new(), detail: format!("状态冲突：{}当前为{}，不允许退回", rid, existing.status), err_code: ERR_STATUS_CONFLICT.to_string() };
            }
            if operator_role != "qc_specialist" && operator_role != "operations_manager" {
                return BatchCheckResult { can_proceed: false, new_status: String::new(), new_stage: String::new(), action_label: String::new(), detail: format!("越权：{}需品控专员或营运经理退回", rid), err_code: ERR_UNAUTHORIZED.to_string() };
            }
            BatchCheckResult { can_proceed: true, new_status: "rejected".to_string(), new_stage: "registration".to_string(), action_label: "reject".to_string(), detail: "批量退回整改单".to_string(), err_code: String::new() }
        }
        _ => BatchCheckResult { can_proceed: false, new_status: String::new(), new_stage: String::new(), action_label: String::new(), detail: format!("未知操作：{}", action), err_code: ERR_INVALID_INPUT.to_string() },
    }
}

#[post("/requisitions/batch", data = "<input>")]
pub fn batch_action(db: &State<Db>, input: Json<BatchActionInput>) -> Json<ApiResponse<BatchResult>> {
    let mut success_ids = Vec::new();
    let mut failed = Vec::new();

    for item in &input.items {
        let conn = db.0.lock().unwrap();
        let existing: Option<Requisition> = conn.query_row(
            "SELECT id, title, store_name, responsible_person, responsible_person_id, priority, deadline, status, stage, inspection_category, inspection_items, rectification_items, review_items, evidence_urls, rejection_reason, version, created_at, updated_at FROM requisitions WHERE id = ?1",
            rusqlite::params![item.id],
            |row| row_to_requisition(row),
        ).ok();

        let existing = match existing {
            Some(e) => e,
            None => {
                failed.push(BatchFailure { requisition_id: item.id.clone(), reason: "整改单不存在".to_string(), err_code: ERR_NOT_FOUND.to_string() });
                continue;
            }
        };

        if existing.version != item.version {
            let detail = format!("旧版本冲突：{}当前版本{}，请求版本{}", item.id, existing.version, item.version);
            let _ = write_log(&conn, &item.id, &format!("{}_failed", input.action), &input.operator_name, &input.operator_role, &detail, Some(existing.version), Some(ERR_VERSION_CONFLICT));
            failed.push(BatchFailure { requisition_id: item.id.clone(), reason: detail, err_code: ERR_VERSION_CONFLICT.to_string() });
            continue;
        }

        let now = Utc::now().naive_utc().format("%Y-%m-%dT%H:%M:%S").to_string();
        let check = check_batch_action(&input.action, &existing, &input.operator_role, &item.id);

        if !check.can_proceed {
            let _ = write_log(&conn, &item.id, &format!("{}_failed", input.action), &input.operator_name, &input.operator_role, &check.detail, Some(existing.version), Some(check.err_code.as_str()));
            failed.push(BatchFailure { requisition_id: item.id.clone(), reason: check.detail, err_code: check.err_code });
            continue;
        }

        let new_version = if input.action == "reject" { existing.version + 1 } else { existing.version };

        match conn.execute(
            "UPDATE requisitions SET status=?1, stage=?2, version=?3, updated_at=?4 WHERE id=?5",
            rusqlite::params![check.new_status, check.new_stage, new_version, now, item.id],
        ) {
            Ok(_) => {
                let _ = write_log(&conn, &item.id, &check.action_label, &input.operator_name, &input.operator_role, &check.detail, Some(new_version), None);
                success_ids.push(item.id.clone());
            }
            Err(e) => {
                failed.push(BatchFailure { requisition_id: item.id.clone(), reason: e.to_string(), err_code: ERR_INVALID_INPUT.to_string() });
            }
        }
    }

    Json(ApiResponse::success(BatchResult { success_ids, failed }))
}

#[get("/requisitions/<id>/logs")]
pub fn get_operation_logs(db: &State<Db>, id: &str) -> Json<ApiResponse<Vec<OperationLog>>> {
    let conn = db.0.lock().unwrap();
    let mut stmt = conn.prepare(
        "SELECT id, requisition_id, action, operator, operator_role, detail, version, err_code, created_at FROM operation_logs WHERE requisition_id = ?1 ORDER BY created_at DESC"
    ).unwrap();
    let logs: Vec<OperationLog> = stmt.query_map(rusqlite::params![id], |row| {
        Ok(OperationLog {
            id: row.get(0)?,
            requisition_id: row.get(1)?,
            action: row.get(2)?,
            operator: row.get(3)?,
            operator_role: row.get(4)?,
            detail: row.get(5)?,
            version: row.get(6)?,
            err_code: row.get(7)?,
            created_at: row.get(8)?,
        })
    }).unwrap().filter_map(|l| l.ok()).collect();
    Json(ApiResponse::success(logs))
}

#[get("/requisitions/stats")]
pub fn get_stats(db: &State<Db>) -> Json<ApiResponse<StatsResponse>> {
    let conn = db.0.lock().unwrap();
    let now_str = Utc::now().naive_utc().format("%Y-%m-%dT%H:%M:%S").to_string();
    let near_due_str = (Utc::now() + chrono::Duration::days(3)).naive_utc().format("%Y-%m-%dT%H:%M:%S").to_string();

    let total: i64 = conn.query_row("SELECT COUNT(*) FROM requisitions", [], |row| row.get(0)).unwrap_or(0);
    let overdue_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM requisitions WHERE deadline < ?1 AND status NOT IN ('archived')",
        rusqlite::params![now_str], |row| row.get(0)
    ).unwrap_or(0);
    let near_due_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM requisitions WHERE deadline >= ?1 AND deadline <= ?2 AND status NOT IN ('archived')",
        rusqlite::params![now_str, near_due_str], |row| row.get(0)
    ).unwrap_or(0);
    let normal_count = total - overdue_count - near_due_count;

    let mut by_status = std::collections::HashMap::new();
    let mut stmt = conn.prepare("SELECT status, COUNT(*) FROM requisitions GROUP BY status").unwrap();
    let rows: Vec<(String, i64)> = stmt.query_map([], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
    }).unwrap().filter_map(|r| r.ok()).collect();
    for (k, v) in rows { by_status.insert(k, v); }

    let mut by_stage = std::collections::HashMap::new();
    let mut stmt = conn.prepare("SELECT stage, COUNT(*) FROM requisitions GROUP BY stage").unwrap();
    let rows: Vec<(String, i64)> = stmt.query_map([], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
    }).unwrap().filter_map(|r| r.ok()).collect();
    for (k, v) in rows { by_stage.insert(k, v); }

    let mut by_priority = std::collections::HashMap::new();
    let mut stmt = conn.prepare("SELECT priority, COUNT(*) FROM requisitions GROUP BY priority").unwrap();
    let rows: Vec<(String, i64)> = stmt.query_map([], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
    }).unwrap().filter_map(|r| r.ok()).collect();
    for (k, v) in rows { by_priority.insert(k, v); }

    Json(ApiResponse::success(StatsResponse { total, by_status, by_stage, by_priority, overdue_count, near_due_count, normal_count }))
}

#[post("/seed/reset")]
pub fn reset_seed(db: &State<Db>) -> Json<ApiResponse<String>> {
    match db.reset_seed() {
        Ok(_) => Json(ApiResponse::success("种子数据已重置".to_string())),
        Err(e) => Json(ApiResponse::error(e, Some(ERR_INVALID_INPUT.to_string()))),
    }
}
