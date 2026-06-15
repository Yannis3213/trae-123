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
        if services::can_view_status(&user_role, &s) {
            where_clauses.push("status = ?".to_string());
            params.push(s);
        } else {
            where_clauses.push("1 = 0".to_string());
        }
    } else {
        match user_role {
            UserRole::Registrar => {
                where_clauses.push("status = ?".to_string());
                params.push("pending_correction".to_string());
            }
            UserRole::Auditor => {
                where_clauses.push("status IN (?, ?)".to_string());
                params.push("under_review".to_string());
                params.push("pending_correction".to_string());
            }
            UserRole::Reviewer => {
                where_clauses.push("status IN (?, ?)".to_string());
                params.push("under_review".to_string());
                params.push("completed".to_string());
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

    if !services::can_view_status(&user_role, &receivable.status) {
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

    if user_role != UserRole::Registrar {
        return Err(Status::Forbidden);
    }

    let id = Uuid::new_v4().to_string();
    let receivable_no = body.receivable_no.clone().unwrap_or_else(|| {
        format!("YS-{}-{}", Utc::now().format("%Y%m%d"), &id[..8].to_uppercase())
    });
    let status = "pending_correction";
    let current_handler = services::get_next_handler(status);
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

    if !services::can_transition_status(&user_role, &receivable.status, &body.status) {
        return Err(Status::Forbidden);
    }

    let current_handler = services::get_next_handler(&body.status);
    let new_version = receivable.version + 1;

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

    let action = match body.status.as_str() {
        "pending_correction" => "退回补正",
        "under_review" => "提交审核",
        "completed" => "办结归档",
        _ => "状态变更",
    };

    let audit_id = Uuid::new_v4().to_string();
    sqlx::query(
        r#"INSERT INTO audit_trails 
           (id, receivable_id, action, from_status, to_status, operator_id, 
            operator_name, operator_role, remark)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"#
    )
    .bind(&audit_id)
    .bind(id)
    .bind(action)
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

#[get("/statistics")]
pub async fn statistics(
    db: &State<DbConn>,
    user: AuthUser,
) -> Result<Json<StatisticsResponse>, Status> {
    let user_role = user.role;

    let (status_filter, params): (String, Vec<String>) = match user_role {
        UserRole::Registrar => {
            ("WHERE status = ?".to_string(), vec!["pending_correction".to_string()])
        }
        UserRole::Auditor => {
            ("WHERE status IN (?, ?)".to_string(), vec!["under_review".to_string(), "pending_correction".to_string()])
        }
        UserRole::Reviewer => {
            ("WHERE status IN (?, ?)".to_string(), vec!["under_review".to_string(), "completed".to_string()])
        }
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
