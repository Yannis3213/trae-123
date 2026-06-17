use crate::db::DbPool;
use crate::models::*;
use anyhow::{Result, anyhow};
use chrono::Local;
use sqlx::Row;

pub async fn get_ledger_list(
    pool: &DbPool,
    page: i64,
    page_size: i64,
    batch_no: Option<&str>,
    source: Option<&str>,
) -> Result<PaginatedResponse<ImportBatch>> {
    let offset = (page - 1) * page_size;

    let mut query = String::from("SELECT * FROM import_batches WHERE 1=1");
    let mut count_query = String::from("SELECT COUNT(*) FROM import_batches WHERE 1=1");
    let mut params: Vec<String> = Vec::new();

    if let Some(bn) = batch_no {
        if !bn.is_empty() {
            let like = format!("%{}%", bn);
            query.push_str(" AND batch_no LIKE ?");
            count_query.push_str(" AND batch_no LIKE ?");
            params.push(like);
        }
    }

    if let Some(s) = source {
        if !s.is_empty() {
            query.push_str(" AND source = ?");
            count_query.push_str(" AND source = ?");
            params.push(s.to_string());
        }
    }

    query.push_str(" ORDER BY created_at DESC LIMIT ? OFFSET ?");

    let mut query_builder = sqlx::query_as::<_, ImportBatch>(&query);
    let mut count_builder = sqlx::query_scalar::<_, i64>(&count_query);

    for p in &params {
        query_builder = query_builder.bind(p);
        count_builder = count_builder.bind(p);
    }

    query_builder = query_builder.bind(page_size).bind(offset);

    let list = query_builder.fetch_all(pool).await?;
    let total = count_builder.fetch_one(pool).await?;

    Ok(PaginatedResponse {
        list,
        total,
        page,
        page_size,
    })
}

pub async fn get_batch_detail(pool: &DbPool, batch_no: &str) -> Result<Option<serde_json::Value>> {
    let batch = sqlx::query_as::<_, ImportBatch>(
        "SELECT * FROM import_batches WHERE batch_no = ?"
    )
    .bind(batch_no)
    .fetch_optional(pool)
    .await?;

    if batch.is_none() {
        return Ok(None);
    }
    let batch = batch.unwrap();

    let orders = sqlx::query_as::<_, crate::models::ServiceOrder>(
        "SELECT * FROM service_orders WHERE batch_id = ? ORDER BY created_at DESC"
    )
    .bind(batch.id)
    .fetch_all(pool)
    .await?;

    let diffs = sqlx::query(
        "SELECT * FROM import_diffs WHERE batch_id = ? ORDER BY created_at DESC"
    )
    .bind(batch.id)
    .fetch_all(pool)
    .await?;

    let duplicates = sqlx::query(
        "SELECT * FROM import_duplicates WHERE batch_id = ? ORDER BY created_at DESC"
    )
    .bind(batch.id)
    .fetch_all(pool)
    .await?;

    let diff_list: Vec<serde_json::Value> = diffs.iter().map(|row| {
        serde_json::json!({
            "order_no": row.try_get::<String, _>("order_no").unwrap_or_default(),
            "field_name": row.try_get::<String, _>("field_name").unwrap_or_default(),
            "old_value": row.try_get::<Option<String>, _>("old_value").unwrap_or_default(),
            "new_value": row.try_get::<Option<String>, _>("new_value").unwrap_or_default(),
        })
    }).collect();

    let dup_list: Vec<serde_json::Value> = duplicates.iter().map(|row| {
        serde_json::json!({
            "order_no": row.try_get::<String, _>("order_no").unwrap_or_default(),
            "duplicate_reason": row.try_get::<String, _>("duplicate_reason").unwrap_or_default(),
        })
    }).collect();

    Ok(Some(serde_json::json!({
        "batch_info": batch,
        "orders": orders,
        "diffs": diff_list,
        "duplicates": dup_list,
    })))
}

pub async fn create_batch(
    pool: &DbPool,
    batch_no: &str,
    source: &str,
    operator: &str,
) -> Result<ImportBatch> {
    let result = sqlx::query(
        r#"INSERT INTO import_batches (batch_no, source, operator) VALUES (?, ?, ?)"#
    )
    .bind(batch_no)
    .bind(source)
    .bind(operator)
    .execute(pool)
    .await?;

    let id = result.last_insert_rowid();

    let batch = sqlx::query_as::<_, ImportBatch>(
        "SELECT * FROM import_batches WHERE id = ?"
    )
    .bind(id)
    .fetch_one(pool)
    .await?;

    Ok(batch)
}

pub async fn update_batch_stats(
    pool: &DbPool,
    batch_id: i64,
    total: i64,
    success: i64,
    diff: i64,
    duplicate: i64,
) -> Result<()> {
    sqlx::query(
        r#"UPDATE import_batches 
           SET total_count = ?, success_count = ?, diff_count = ?, duplicate_count = ?
           WHERE id = ?"#
    )
    .bind(total)
    .bind(success)
    .bind(diff)
    .bind(duplicate)
    .bind(batch_id)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn add_diff(
    pool: &DbPool,
    batch_id: i64,
    order_no: &str,
    field_name: &str,
    old_value: Option<&str>,
    new_value: Option<&str>,
) -> Result<()> {
    sqlx::query(
        r#"INSERT INTO import_diffs (batch_id, order_no, field_name, old_value, new_value)
           VALUES (?, ?, ?, ?, ?)"#
    )
    .bind(batch_id)
    .bind(order_no)
    .bind(field_name)
    .bind(old_value)
    .bind(new_value)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn add_duplicate(
    pool: &DbPool,
    batch_id: i64,
    order_no: &str,
    reason: &str,
) -> Result<()> {
    sqlx::query(
        r#"INSERT INTO import_duplicates (batch_id, order_no, duplicate_reason)
           VALUES (?, ?, ?)"#
    )
    .bind(batch_id)
    .bind(order_no)
    .bind(reason)
    .execute(pool)
    .await?;
    Ok(())
}

pub fn generate_batch_no() -> String {
    let now = Local::now();
    let rand: u32 = random_num(1000);
    format!("PC{}{:03}", now.format("%Y%m%d"), rand)
}

fn random_num(max: u32) -> u32 {
    use std::time::{SystemTime, UNIX_EPOCH};
    let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos() as u32;
    now % max
}

pub async fn parse_csv_and_import(
    pool: &DbPool,
    content: &str,
    batch_id: i64,
    batch_no: &str,
    source: &str,
    operator: &str,
    created_by: i64,
) -> Result<BatchImportResult> {
    let mut total = 0;
    let mut success = 0;
    let mut duplicate = 0;
    let mut diff = 0;
    let mut failures: Vec<ImportFailure> = Vec::new();

    let mut lines = content.lines();
    let _header = lines.next();

    for (idx, line) in lines.enumerate() {
        if line.trim().is_empty() {
            continue;
        }
        total += 1;

        let fields: Vec<&str> = line.split(',').collect();
        if fields.len() < 9 {
            failures.push(ImportFailure {
                order_no: format!("行{}", idx + 2),
                reason: "字段数量不足".to_string(),
            });
            continue;
        }

        let order_no = fields[0].trim().to_string();
        let plate_number = fields[1].trim().to_string();
        let owner_name = fields[2].trim().to_string();
        let owner_phone = fields[3].trim().to_string();
        let vehicle_model = fields.get(4).map(|s| s.trim().to_string()).unwrap_or_default();
        let mileage = fields.get(5).map(|s| s.trim().to_string()).unwrap_or_default();
        let service_type = fields.get(6).map(|s| s.trim().to_string()).unwrap_or_default();
        let package_name = fields.get(7).map(|s| s.trim().to_string()).unwrap_or_default();
        let service_date = fields.get(8).map(|s| s.trim().to_string()).unwrap_or_default();

        if order_no.is_empty() {
            failures.push(ImportFailure {
                order_no: format!("行{}", idx + 2),
                reason: "服务单号不能为空".to_string(),
            });
            continue;
        }

        let existing = sqlx::query_as::<_, crate::models::ServiceOrder>(
            "SELECT * FROM service_orders WHERE order_no = ?"
        )
        .bind(&order_no)
        .fetch_optional(pool)
        .await?;

        if let Some(existing_order) = existing {
            duplicate += 1;
            add_duplicate(pool, batch_id, &order_no, "服务单号已存在").await?;

            let mut has_diff = false;
            if existing_order.plate_number != plate_number {
                add_diff(pool, batch_id, &order_no, "plate_number", 
                    Some(&existing_order.plate_number), Some(&plate_number)).await?;
                has_diff = true;
            }
            if existing_order.owner_name != owner_name {
                add_diff(pool, batch_id, &order_no, "owner_name", 
                    Some(&existing_order.owner_name), Some(&owner_name)).await?;
                has_diff = true;
            }
            if has_diff {
                diff += 1;
            }
            continue;
        }

        let result = sqlx::query(
            r#"INSERT INTO service_orders
               (order_no, plate_number, owner_name, owner_phone, vehicle_model, mileage,
                service_type, package_name, status, service_date, created_by, source, batch_id,
                reminder_sent, package_verified, satisfaction_followed)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, 0, 0, 0)"#
        )
        .bind(&order_no)
        .bind(&plate_number)
        .bind(&owner_name)
        .bind(&owner_phone)
        .bind(&vehicle_model)
        .bind(&mileage)
        .bind(&service_type)
        .bind(&package_name)
        .bind(&service_date)
        .bind(created_by)
        .bind(source)
        .bind(batch_id)
        .execute(pool)
        .await;

        match result {
            Ok(_) => {
                success += 1;
                let new_id = result.unwrap().last_insert_rowid();
                crate::services::order_service::add_record(
                    pool, new_id, "create", None, Some("pending"),
                    operator, "service_advisor", Some("批量导入创建")
                ).await?;
            }
            Err(e) => {
                failures.push(ImportFailure {
                    order_no: order_no.clone(),
                    reason: e.to_string(),
                });
            }
        }
    }

    update_batch_stats(pool, batch_id, total, success, diff, duplicate).await?;

    Ok(BatchImportResult {
        batch_no: batch_no.to_string(),
        total,
        success,
        duplicate,
        diff,
        failures,
    })
}
