use rocket::serde::json::Json;
use rocket::{State, http::Status};
use uuid::Uuid;
use sqlx;
use chrono::Utc;

use crate::db::DbConn;
use crate::models::*;
use crate::services;
use crate::services::auth_guard::AuthUser;

#[get("/?<page>&<page_size>&<status>&<keyword>&<customer_name>&<receivable_type>")]
pub async fn list_receivables(
    db: &State<DbConn>,
    user: AuthUser,
    page: Option<i32>,
    page_size: Option<i32>,
    status: Option<String>,
    keyword: Option<String>,
    customer_name: Option<String>,
    receivable_type: Option<String>,
) -> Result<Json<PaginatedResponse<Receivable>>, Status> {
    let user_role = user.role;

    let page = page.unwrap_or(1);
    let page_size = page_size.unwrap_or(10);
    let offset = (page - 1) * page_size;

    let mut where_clauses: Vec<String> = Vec::new();
    let mut params: Vec<String> = Vec::new();

    if let Some(s) = status {
        if let Some(status_enum) = ReceivableStatus::from_str(&s) {
            if services::can_view_status(&user_role, &status_enum) {
                where_clauses.push("status = ?".to_string());
                params.push(s);
            } else {
                where_clauses.push("1 = 0".to_string());
            }
        } else {
            where_clauses.push("1 = 0".to_string());
        }
    } else {
        let viewable_statuses = services::get_viewable_statuses(&user_role);
        if viewable_statuses.is_empty() {
            where_clauses.push("1 = 0".to_string());
        } else {
            let placeholders: Vec<String> = viewable_statuses.iter().map(|_| "?".to_string()).collect();
            where_clauses.push(format!("status IN ({})", placeholders.join(", ")));
            for s in &viewable_statuses {
                params.push(s.as_str().to_string());
            }
        }
    }

    if let Some(kw) = keyword {
        where_clauses.push("(receivable_no LIKE ? OR customer_name LIKE ?)".to_string());
        params.push(format!("%{}%", kw));
        params.push(format!("%{}%", kw));
    }

    if let Some(cn) = customer_name {
        where_clauses.push("customer_name LIKE ?".to_string());
        params.push(format!("%{}%", cn));
    }

    if let Some(rt) = receivable_type {
        where_clauses.push("receivable_type = ?".to_string());
        params.push(rt);
    }

    let where_sql = if where_clauses.is_empty() {
        "".to_string()
    } else {
        format!("WHERE {}", where_clauses.join(" AND "))
    };

    let count_sql = format!("SELECT COUNT(*) FROM receivables {}", where_sql);
    let mut query = sqlx::query_scalar::<_, i64>(&count_sql);
    for p in &params {
        query = query.bind(p);
    }
    let total = query.fetch_one(db.inner().as_ref()).await.unwrap_or(0);

    let sql = format!(
        "SELECT * FROM receivables {} ORDER BY created_at DESC LIMIT ? OFFSET ?",
        where_sql
    );
    let mut query = sqlx::query_as::<_, Receivable>(&sql);
    for p in &params {
        query = query.bind(p);
    }
    query = query.bind(page_size).bind(offset);

    let items = query.fetch_all(db.inner().as_ref()).await
        .map_err(|e| {
            eprintln!("Error listing receivables: {}", e);
            Status::InternalServerError
        })?;

    Ok(Json(PaginatedResponse {
        items,
        total,
        page,
        page_size,
    }))
}

#[get("/<id>")]
pub async fn get_receivable(
    db: &State<DbConn>,
    user: AuthUser,
    id: &str,
) -> Result<Json<Receivable>, Status> {
    let user_role = user.role;

    let receivable = sqlx::query_as::<_, Receivable>("SELECT * FROM receivables WHERE id = ?")
        .bind(id)
        .fetch_optional(db.inner().as_ref())
        .await
        .map_err(|e| {
            eprintln!("Error fetching receivable: {}", e);
            Status::InternalServerError
        })?
        .ok_or(Status::NotFound)?;

    if let Some(status_enum) = ReceivableStatus::from_str(&receivable.status) {
        if !services::can_view_status(&user_role, &status_enum) {
            return Err(Status::Forbidden);
        }
    } else {
        return Err(Status::Forbidden);
    }

    Ok(Json(receivable))
}

#[post("/", data = "<body>")]
pub async fn create_receivable(
    db: &State<DbConn>,
    user: AuthUser,
    body: Json<BatchImportItem>,
) -> Result<Json<Receivable>, Status> {
    let user_role = user.role;

    if !services::can_create(&user_role) {
        return Err(Status::Forbidden);
    }

    let id = Uuid::new_v4().to_string();
    let receivable_no = body.receivable_no.clone().unwrap_or_else(|| {
        format!("YS-{}-{}", Utc::now().format("%Y%m%d"), &id[..8].to_uppercase())
    });
    let status_enum = ReceivableStatus::PendingCorrection;
    let status = status_enum.as_str();
    let current_handler = services::get_next_handler(&status_enum);
    let currency = body.currency.clone().unwrap_or_else(|| "CNY".to_string());
    let receivable_type = body.receivable_type.clone().unwrap_or_else(|| "应收账款".to_string());
    let business_unit = body.business_unit.clone().unwrap_or_else(|| "供应链金融部".to_string());

    sqlx::query(
        r#"INSERT INTO receivables 
           (id, receivable_no, customer_name, customer_id, amount, currency,
            due_date, contract_no, invoice_no, status, current_handler,
            receivable_type, business_unit, remark)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"#
    )
    .bind(&id)
    .bind(&receivable_no)
    .bind(&body.customer_name)
    .bind(&body.customer_id)
    .bind(body.amount)
    .bind(&currency)
    .bind(&body.due_date)
    .bind(&body.contract_no)
    .bind(&body.invoice_no)
    .bind(status)
    .bind(&current_handler)
    .bind(&receivable_type)
    .bind(&business_unit)
    .bind(&body.remark)
    .execute(db.inner().as_ref())
    .await
    .map_err(|e| {
        eprintln!("Error creating receivable: {}", e);
        Status::InternalServerError
    })?;

    let audit_id = Uuid::new_v4().to_string();
    sqlx::query(
        r#"INSERT INTO audit_trails 
           (id, receivable_id, action, from_status, to_status, operator_id, 
            operator_name, operator_role, remark)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"#
    )
    .bind(&audit_id)
    .bind(&id)
    .bind("创建")
    .bind(None::<String>)
    .bind(Some(status))
    .bind(&user.id)
    .bind(&user.name)
    .bind(user_role.as_str())
    .bind(Some("新建应收确权单"))
    .execute(db.inner().as_ref())
    .await
    .map_err(|e| {
        eprintln!("Error creating audit trail: {}", e);
        Status::InternalServerError
    })?;

    let receivable = sqlx::query_as::<_, Receivable>("SELECT * FROM receivables WHERE id = ?")
        .bind(&id)
        .fetch_one(db.inner().as_ref())
        .await
        .map_err(|_| Status::InternalServerError)?;

    Ok(Json(receivable))
}

#[put("/<id>/status", data = "<body>")]
pub async fn update_status(
    db: &State<DbConn>,
    user: AuthUser,
    id: &str,
    body: Json<StatusUpdateRequest>,
) -> Result<Json<Receivable>, Status> {
    let user_role = user.role;

    let receivable = sqlx::query_as::<_, Receivable>("SELECT * FROM receivables WHERE id = ?")
        .bind(id)
        .fetch_optional(db.inner().as_ref())
        .await
        .map_err(|e| {
            eprintln!("Error fetching receivable for status update: {}", e);
            Status::InternalServerError
        })?
        .ok_or(Status::NotFound)?;

    let from_status = ReceivableStatus::from_str(&receivable.status)
        .ok_or(Status::BadRequest)?;
    let to_status = ReceivableStatus::from_str(&body.status)
        .ok_or(Status::BadRequest)?;

    if !services::can_transition_status(&user_role, &from_status, &to_status) {
        return Err(Status::Forbidden);
    }

    let current_handler = services::get_next_handler(&to_status);
    let new_version = receivable.version + 1;
    let action = services::get_action_name(&from_status, &to_status);

    sqlx::query(
        r#"UPDATE receivables 
           SET status = ?, current_handler = ?, version = ?, 
               updated_at = datetime('now'), correction_reason = ?
           WHERE id = ?"#
    )
    .bind(&body.status)
    .bind(&current_handler)
    .bind(new_version)
    .bind(&body.correction_reason)
    .bind(id)
    .execute(db.inner().as_ref())
    .await
    .map_err(|e| {
        eprintln!("Error updating status: {}", e);
        Status::InternalServerError
    })?;

    let audit_id = Uuid::new_v4().to_string();
    sqlx::query(
        r#"INSERT INTO audit_trails 
           (id, receivable_id, action, from_status, to_status, operator_id, 
            operator_name, operator_role, remark)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"#
    )
    .bind(&audit_id)
    .bind(id)
    .bind(&action)
    .bind(Some(&receivable.status))
    .bind(Some(&body.status))
    .bind(&user.id)
    .bind(&user.name)
    .bind(user_role.as_str())
    .bind(&body.remark)
    .execute(db.inner().as_ref())
    .await
    .map_err(|e| {
        eprintln!("Error creating audit trail: {}", e);
        Status::InternalServerError
    })?;

    let updated = sqlx::query_as::<_, Receivable>("SELECT * FROM receivables WHERE id = ?")
        .bind(id)
        .fetch_one(db.inner().as_ref())
        .await
        .map_err(|e| {
            eprintln!("Error fetching updated receivable: {}", e);
            Status::InternalServerError
        })?;

    Ok(Json(updated))
}

#[post("/batch-status", data = "<body>")]
pub async fn batch_update_status(
    db: &State<DbConn>,
    user: AuthUser,
    body: Json<BatchStatusUpdateRequest>,
) -> Result<Json<BatchStatusUpdateResponse>, Status> {
    let user_role = user.role.clone();

    if !services::can_batch_update_status(&user_role) {
        return Err(Status::Forbidden);
    }

    let to_status = ReceivableStatus::from_str(&body.status)
        .ok_or(Status::BadRequest)?;

    let mut success_count = 0;
    let mut failed_items: Vec<BatchStatusUpdateFailedItem> = Vec::new();

    for id in &body.ids {
        match process_single_status_update(
            db,
            &user,
            id,
            &to_status,
            &body.remark,
            &body.correction_reason,
        ).await {
            Ok(_) => {
                success_count += 1;
            }
            Err((e, receivable_opt)) => {
                let (error_msg, error_code) = if e == Status::NotFound {
                    ("记录不存在".to_string(), "not_found".to_string())
                } else if e == Status::Forbidden {
                    ("无权限执行此状态变更".to_string(), "forbidden".to_string())
                } else if e == Status::BadRequest {
                    ("无效的状态值".to_string(), "invalid_status".to_string())
                } else {
                    ("操作失败".to_string(), "internal_error".to_string())
                };
                failed_items.push(BatchStatusUpdateFailedItem {
                    id: id.clone(),
                    receivable_no: receivable_opt.as_ref().map(|r| r.receivable_no.clone()),
                    customer_name: receivable_opt.as_ref().map(|r| r.customer_name.clone()),
                    error: error_msg,
                    error_code,
                });
            }
        }
    }

    Ok(Json(BatchStatusUpdateResponse {
        success_count,
        failed_count: failed_items.len() as i32,
        failed_items,
    }))
}

async fn process_single_status_update(
    db: &State<DbConn>,
    user: &AuthUser,
    id: &str,
    to_status: &ReceivableStatus,
    remark: &Option<String>,
    correction_reason: &Option<String>,
) -> Result<(), (Status, Option<Receivable>)> {
    let user_role = user.role.clone();

    let receivable = sqlx::query_as::<_, Receivable>("SELECT * FROM receivables WHERE id = ?")
        .bind(id)
        .fetch_optional(db.inner().as_ref())
        .await
        .map_err(|e| {
            eprintln!("Error fetching receivable for batch update: {}", e);
            (Status::InternalServerError, None)
        })?
        .ok_or((Status::NotFound, None))?;

    let from_status = ReceivableStatus::from_str(&receivable.status)
        .ok_or((Status::BadRequest, Some(receivable.clone())))?;

    if !services::can_transition_status(&user_role, &from_status, to_status) {
        return Err((Status::Forbidden, Some(receivable.clone())));
    }

    let current_handler = services::get_next_handler(to_status);
    let new_version = receivable.version + 1;
    let action = services::get_action_name(&from_status, to_status);
    let to_status_str = to_status.as_str();

    let receivable_clone = receivable.clone();
    sqlx::query(
        r#"UPDATE receivables 
           SET status = ?, current_handler = ?, version = ?, 
               updated_at = datetime('now'), correction_reason = ?
           WHERE id = ?"#
    )
    .bind(to_status_str)
    .bind(&current_handler)
    .bind(new_version)
    .bind(correction_reason)
    .bind(id)
    .execute(db.inner().as_ref())
    .await
    .map_err(|e| {
        eprintln!("Error updating status in batch: {}", e);
        (Status::InternalServerError, Some(receivable_clone.clone()))
    })?;

    let audit_id = Uuid::new_v4().to_string();
    let receivable_clone2 = receivable.clone();
    sqlx::query(
        r#"INSERT INTO audit_trails 
           (id, receivable_id, action, from_status, to_status, operator_id, 
            operator_name, operator_role, remark)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"#
    )
    .bind(&audit_id)
    .bind(id)
    .bind(&action)
    .bind(Some(&receivable.status))
    .bind(Some(to_status_str))
    .bind(&user.id)
    .bind(&user.name)
    .bind(user_role.as_str())
    .bind(remark)
    .execute(db.inner().as_ref())
    .await
    .map_err(|e| {
        eprintln!("Error creating audit trail in batch: {}", e);
        (Status::InternalServerError, Some(receivable_clone2.clone()))
    })?;

    Ok(())
}

#[get("/permissions")]
pub async fn get_permissions(
    _db: &State<DbConn>,
    user: AuthUser,
) -> Result<Json<PermissionInfoResponse>, Status> {
    let user_role = user.role;

    let viewable_statuses = services::get_viewable_statuses(&user_role)
        .iter()
        .map(|s| s.as_str().to_string())
        .collect();

    let mut allowed_actions: Vec<StatusTransitionInfo> = Vec::new();
    let viewable = services::get_viewable_statuses(&user_role);
    for from_status in &viewable {
        let transitions = services::get_allowed_transitions(&user_role, from_status);
        for to_status in transitions {
            let action_name = services::get_action_name(from_status, &to_status);
            allowed_actions.push(StatusTransitionInfo {
                from_status: from_status.as_str().to_string(),
                to_status: to_status.as_str().to_string(),
                action_name,
            });
        }
    }

    Ok(Json(PermissionInfoResponse {
        viewable_statuses,
        allowed_actions,
        can_create: services::can_create(&user_role),
        can_batch_import: services::can_batch_import(&user_role),
        can_batch_update: services::can_batch_update_status(&user_role),
    }))
}

#[get("/statistics")]
pub async fn statistics(
    db: &State<DbConn>,
    user: AuthUser,
) -> Result<Json<StatisticsResponse>, Status> {
    let user_role = user.role;

    let viewable_statuses = services::get_viewable_statuses(&user_role);
    let (status_filter, params): (String, Vec<String>) = if viewable_statuses.is_empty() {
        ("WHERE 1 = 0".to_string(), vec![])
    } else {
        let placeholders: Vec<String> = viewable_statuses.iter().map(|_| "?".to_string()).collect();
        let mut params = Vec::new();
        for s in &viewable_statuses {
            params.push(s.as_str().to_string());
        }
        (format!("WHERE status IN ({})", placeholders.join(", ")), params)
    };

    let count_sql = format!("SELECT COUNT(*) FROM receivables {}", status_filter);
    let mut query = sqlx::query_scalar::<_, i64>(&count_sql);
    for p in &params {
        query = query.bind(p);
    }
    let total_count = query.fetch_one(db.inner().as_ref()).await.unwrap_or(0);

    let pending_sql = "SELECT COUNT(*) FROM receivables WHERE status = 'pending_correction'";
    let pending_correction_count: i64 = sqlx::query_scalar(pending_sql)
        .fetch_one(db.inner().as_ref())
        .await
        .unwrap_or(0);

    let under_sql = "SELECT COUNT(*) FROM receivables WHERE status = 'under_review'";
    let under_review_count: i64 = sqlx::query_scalar(under_sql)
        .fetch_one(db.inner().as_ref())
        .await
        .unwrap_or(0);

    let completed_sql = "SELECT COUNT(*) FROM receivables WHERE status = 'completed'";
    let completed_count: i64 = sqlx::query_scalar(completed_sql)
        .fetch_one(db.inner().as_ref())
        .await
        .unwrap_or(0);

    let amount_sql = format!("SELECT COALESCE(SUM(amount), 0) FROM receivables {}", status_filter);
    let mut query = sqlx::query_scalar::<_, f64>(&amount_sql);
    for p in &params {
        query = query.bind(p);
    }
    let total_amount = query.fetch_one(db.inner().as_ref()).await.unwrap_or(0.0);

    let pending_amount_sql = "SELECT COALESCE(SUM(amount), 0) FROM receivables WHERE status = 'pending_correction'";
    let pending_correction_amount: f64 = sqlx::query_scalar(pending_amount_sql)
        .fetch_one(db.inner().as_ref())
        .await
        .unwrap_or(0.0);

    let under_amount_sql = "SELECT COALESCE(SUM(amount), 0) FROM receivables WHERE status = 'under_review'";
    let under_review_amount: f64 = sqlx::query_scalar(under_amount_sql)
        .fetch_one(db.inner().as_ref())
        .await
        .unwrap_or(0.0);

    let completed_amount_sql = "SELECT COALESCE(SUM(amount), 0) FROM receivables WHERE status = 'completed'";
    let completed_amount: f64 = sqlx::query_scalar(completed_amount_sql)
        .fetch_one(db.inner().as_ref())
        .await
        .unwrap_or(0.0);

    Ok(Json(StatisticsResponse {
        total_count,
        pending_correction_count,
        under_review_count,
        completed_count,
        total_amount,
        pending_correction_amount,
        under_review_amount,
        completed_amount,
    }))
}
