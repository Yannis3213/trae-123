use rocket::serde::json::Json;
use rocket::{State, http::Status};
use uuid::Uuid;
use sqlx;
use chrono::Utc;

use crate::db::DbConn;
use crate::models::*;
use crate::services;
use crate::services::auth_guard::AuthUser;

#[post("/import", data = "<body>")]
pub async fn batch_import(
    db: &State<DbConn>,
    user: AuthUser,
    body: Json<BatchImportRequest>,
) -> Result<Json<BatchImport>, Status> {
    let user_role = user.role.clone();

    if !services::can_batch_import(&user_role) {
        return Err(Status::Forbidden);
    }

    let batch_id = Uuid::new_v4().to_string();
    let batch_no = format!("BATCH-{}-{}", Utc::now().format("%Y%m%d"), &batch_id[..6].to_uppercase());
    let file_name = body.file_name.clone().unwrap_or_else(|| "import_data.json".to_string());
    let total_count = body.items.len() as i32;

    let mut success_count = 0;
    let mut fail_count = 0;

    for (idx, item) in body.items.iter().enumerate() {
        let row_index = idx as i32 + 1;
        let batch_item_id = Uuid::new_v4().to_string();

        let raw_data = serde_json::to_string(item).unwrap_or_default();

        let validation_result = validate_receivable_item(item);

        match validation_result {
            Ok(_) => {
                let receivable_id = Uuid::new_v4().to_string();
                let receivable_no = item.receivable_no.clone().unwrap_or_else(|| {
                    format!("YS-{}-{}", Utc::now().format("%Y%m%d"), &receivable_id[..6].to_uppercase())
                });
                let status_enum = ReceivableStatus::PendingCorrection;
                let status = status_enum.as_str();
                let current_handler = services::get_next_handler(&status_enum);
                let currency = item.currency.clone().unwrap_or_else(|| "CNY".to_string());
                let receivable_type = item.receivable_type.clone().unwrap_or_else(|| "应收账款".to_string());
                let business_unit = item.business_unit.clone().unwrap_or_else(|| "供应链金融部".to_string());

                let insert_result = sqlx::query(
                    r#"INSERT INTO receivables 
                       (id, receivable_no, customer_name, customer_id, amount, currency,
                        due_date, contract_no, invoice_no, status, current_handler,
                        receivable_type, business_unit, remark)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"#
                )
                .bind(&receivable_id)
                .bind(&receivable_no)
                .bind(&item.customer_name)
                .bind(&item.customer_id)
                .bind(item.amount)
                .bind(&currency)
                .bind(&item.due_date)
                .bind(&item.contract_no)
                .bind(&item.invoice_no)
                .bind(status)
                .bind(&current_handler)
                .bind(&receivable_type)
                .bind(&business_unit)
                .bind(&item.remark)
                .execute(db.inner().as_ref())
                .await;

                match insert_result {
                    Ok(_) => {
                        sqlx::query(
                            r#"INSERT INTO batch_items 
                               (id, batch_id, row_index, receivable_id, status, error_message, raw_data)
                               VALUES (?, ?, ?, ?, 'success', NULL, ?)"#
                        )
                        .bind(&batch_item_id)
                        .bind(&batch_id)
                        .bind(row_index)
                        .bind(&receivable_id)
                        .bind(&raw_data)
                        .execute(db.inner().as_ref())
                        .await
                        .ok();

                        let audit_id = Uuid::new_v4().to_string();
                        sqlx::query(
                            r#"INSERT INTO audit_trails 
                               (id, receivable_id, action, from_status, to_status, operator_id, 
                                operator_name, operator_role, remark, batch_id)
                               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"#
                        )
                        .bind(&audit_id)
                        .bind(&receivable_id)
                        .bind("批量导入")
                        .bind(None::<String>)
                        .bind(Some(status))
                        .bind(&user.id)
                        .bind(&user.name)
                        .bind(user_role.as_str())
                        .bind(Some(format!("批量导入，批次：{}", batch_no)))
                        .bind(&batch_id)
                        .execute(db.inner().as_ref())
                        .await
                        .ok();

                        success_count += 1;
                    }
                    Err(e) => {
                        sqlx::query(
                            r#"INSERT INTO batch_items 
                               (id, batch_id, row_index, receivable_id, status, error_message, raw_data)
                               VALUES (?, ?, ?, NULL, 'fail', ?, ?)"#
                        )
                        .bind(&batch_item_id)
                        .bind(&batch_id)
                        .bind(row_index)
                        .bind(format!("数据库插入失败: {}", e))
                        .bind(&raw_data)
                        .execute(db.inner().as_ref())
                        .await
                        .ok();
                        fail_count += 1;
                    }
                }
            }
            Err(error_msg) => {
                sqlx::query(
                    r#"INSERT INTO batch_items 
                       (id, batch_id, row_index, receivable_id, status, error_message, raw_data)
                       VALUES (?, ?, ?, NULL, 'fail', ?, ?)"#
                )
                .bind(&batch_item_id)
                .bind(&batch_id)
                .bind(row_index)
                .bind(error_msg)
                .bind(&raw_data)
                .execute(db.inner().as_ref())
                .await
                .ok();
                fail_count += 1;
            }
        }
    }

    sqlx::query(
        r#"INSERT INTO batch_imports 
           (id, batch_no, operator_id, operator_name, total_count, success_count, fail_count, file_name)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)"#
    )
    .bind(&batch_id)
    .bind(&batch_no)
    .bind(&user.id)
    .bind(&user.name)
    .bind(total_count)
    .bind(success_count)
    .bind(fail_count)
    .bind(&file_name)
    .execute(db.inner().as_ref())
    .await
    .map_err(|e| {
        eprintln!("Error creating batch import: {}", e);
        Status::InternalServerError
    })?;

    let batch = sqlx::query_as::<_, BatchImport>("SELECT * FROM batch_imports WHERE id = ?")
        .bind(&batch_id)
        .fetch_one(db.inner().as_ref())
        .await
        .map_err(|e| {
            eprintln!("Error fetching batch import: {}", e);
            Status::InternalServerError
        })?;

    Ok(Json(batch))
}

fn validate_receivable_item(item: &BatchImportItem) -> Result<(), String> {
    if item.customer_name.trim().is_empty() {
        return Err("客户名称不能为空".to_string());
    }
    if item.amount <= 0.0 {
        return Err("金额必须大于0".to_string());
    }
    if item.due_date.trim().is_empty() {
        return Err("到期日期不能为空".to_string());
    }
    if item.customer_name.len() > 100 {
        return Err("客户名称不能超过100个字符".to_string());
    }
    Ok(())
}

#[get("/results?<page>&<page_size>")]
pub async fn batch_results(
    db: &State<DbConn>,
    _user: AuthUser,
    page: Option<i32>,
    page_size: Option<i32>,
) -> Result<Json<PaginatedResponse<BatchImport>>, Status> {
    let page = page.unwrap_or(1);
    let page_size = page_size.unwrap_or(10);
    let offset = (page - 1) * page_size;

    let total: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM batch_imports")
        .fetch_one(db.inner().as_ref())
        .await
        .unwrap_or(0);

    let items = sqlx::query_as::<_, BatchImport>(
        "SELECT * FROM batch_imports ORDER BY created_at DESC LIMIT ? OFFSET ?"
    )
    .bind(page_size)
    .bind(offset)
    .fetch_all(db.inner().as_ref())
    .await
    .map_err(|e| {
        eprintln!("Error fetching batch results: {}", e);
        Status::InternalServerError
    })?;

    Ok(Json(PaginatedResponse {
        items,
        total,
        page,
        page_size,
    }))
}

#[get("/<id>/items?<page>&<page_size>&<status>")]
pub async fn batch_detail(
    db: &State<DbConn>,
    _user: AuthUser,
    id: &str,
    page: Option<i32>,
    page_size: Option<i32>,
    status: Option<String>,
) -> Result<Json<PaginatedResponse<BatchItem>>, Status> {
    let page = page.unwrap_or(1);
    let page_size = page_size.unwrap_or(20);
    let offset = (page - 1) * page_size;

    let where_clause = if let Some(s) = status {
        format!("WHERE batch_id = ? AND status = '{}'", s)
    } else {
        "WHERE batch_id = ?".to_string()
    };

    let count_sql = format!("SELECT COUNT(*) FROM batch_items {}", where_clause);
    let total: i64 = sqlx::query_scalar(&count_sql)
        .bind(id)
        .fetch_one(db.inner().as_ref())
        .await
        .unwrap_or(0);

    let sql = format!(
        "SELECT * FROM batch_items {} ORDER BY row_index ASC LIMIT ? OFFSET ?",
        where_clause
    );
    let items = sqlx::query_as::<_, BatchItem>(&sql)
        .bind(id)
        .bind(page_size)
        .bind(offset)
        .fetch_all(db.inner().as_ref())
        .await
        .map_err(|e| {
            eprintln!("Error fetching batch items: {}", e);
            Status::InternalServerError
        })?;

    Ok(Json(PaginatedResponse {
        items,
        total,
        page,
        page_size,
    }))
}
