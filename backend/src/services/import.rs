use crate::models::*;
use crate::services::OrderService;
use crate::utils::{AppError, AppResult, Claims, generate_batch_no, import_parser::*, generate_order_no};
use chrono::Utc;
use sqlx::SqlitePool;
use std::path::Path;
use std::fs;

pub struct ImportService;

impl ImportService {
    pub async fn batch_import(
        pool: &SqlitePool,
        file_path: &str,
        file_name: &str,
        source: &str,
        claims: &Claims,
    ) -> AppResult<BatchImportResult> {
        if !matches!(claims.role, UserRole::Clerk) {
            return Err(AppError::AuthorizationError("只有补货计划登记员可以进行批量导入".to_string()));
        }

        let batch_no = generate_batch_no();
        let file_type = detect_file_type(file_name)?;

        let rows = match file_type {
            ImportFileType::Csv => parse_csv(file_path)?,
            ImportFileType::Excel => parse_excel(file_path)?,
        };

        if rows.is_empty() {
            return Err(AppError::BatchImportError("导入文件为空".to_string()));
        }

        let total_count = rows.len() as i64;
        let mut success_count = 0;
        let mut failed_count = 0;
        let mut duplicate_count = 0;
        let mut errors: Vec<ImportError> = Vec::new();
        let mut success_orders: Vec<ReplenishmentOrder> = Vec::new();

        let mut tx = pool.begin().await?;

        let batch_id = sqlx::query(
            r#"INSERT INTO batch_imports 
               (batch_no, source, file_name, total_count, success_count, failed_count, duplicate_count, imported_by)
               VALUES (?, ?, ?, ?, 0, 0, 0, ?)"#
        )
        .bind(&batch_no)
        .bind(source)
        .bind(file_name)
        .bind(total_count)
        .bind(claims.user_id)
        .execute(&mut *tx)
        .await?
        .last_insert_rowid();

        for row in &rows {
            let validation_errors = validate_row(row);
            if !validation_errors.is_empty() {
                failed_count += 1;
                for (error_code, error_message, field_name) in validation_errors {
                    sqlx::query(
                        r#"INSERT INTO import_errors 
                           (batch_import_id, row_number, order_no, error_code, error_message, field_name, field_value)
                           VALUES (?, ?, ?, ?, ?, ?, ?)"#
                    )
                    .bind(batch_id)
                    .bind(row.row_number)
                    .bind(&row.order_no)
                    .bind(&error_code)
                    .bind(&error_message)
                    .bind(&field_name)
                    .bind(row.data.get(field_name.as_deref().unwrap_or("")).cloned())
                    .execute(&mut *tx)
                    .await?;
                }
                continue;
            }

            let existing_count: i64 = sqlx::query_scalar(
                "SELECT COUNT(*) FROM replenishment_orders WHERE order_no = ?"
            )
            .bind(&row.order_no)
            .fetch_one(&mut *tx)
            .await?;

            if existing_count > 0 {
                duplicate_count += 1;

                let existing_order_no: String = sqlx::query_scalar(
                    "SELECT order_no FROM replenishment_orders WHERE order_no = ?"
                )
                .bind(&row.order_no)
                .fetch_one(&mut *tx)
                .await
                .unwrap_or_default();

                sqlx::query(
                    r#"INSERT INTO import_errors 
                       (batch_import_id, row_number, order_no, error_code, error_message, field_name)
                       VALUES (?, ?, ?, '4003', '补货计划单号已存在，已自动拦截', '补货计划单号')"#
                )
                .bind(batch_id)
                .bind(row.row_number)
                .bind(&row.order_no)
                .execute(&mut *tx)
                .await?;

                sqlx::query(
                    r#"INSERT INTO offline_ledgers 
                       (replenishment_order_id, batch_no, source, original_data, is_duplicate, duplicate_order_no)
                       VALUES (0, ?, ?, ?, 1, ?)"#
                )
                .bind(&batch_no)
                .bind(source)
                .bind(&serde_json::to_string(&row.data)?)
                .bind(&existing_order_no)
                .execute(&mut *tx)
                .await?;

                continue;
            }

            match parse_import_row(row) {
                Ok(mut create_req) => {
                    if create_req.order_no.is_empty() {
                        create_req.order_no = generate_order_no();
                    }
                    if create_req.batch_no.is_none() {
                        create_req.batch_no = Some(batch_no.clone());
                    }
                    if create_req.source.is_empty() {
                        create_req.source = source.to_string();
                    }

                    let total_amount: f64 = create_req.items.iter().map(|i| i.unit_price * i.quantity as f64).sum();
                    let total_quantity: i64 = create_req.items.iter().map(|i| i.quantity).sum();

                    let order_id = sqlx::query(
                        r#"INSERT INTO replenishment_orders 
                           (order_no, batch_no, source, status, total_amount, total_quantity, 
                            overseas_warehouse, customs_declaration_no, remarks, created_by)
                           VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?)"#
                    )
                    .bind(&create_req.order_no)
                    .bind(&create_req.batch_no)
                    .bind(&create_req.source)
                    .bind(total_amount)
                    .bind(total_quantity)
                    .bind(&create_req.overseas_warehouse)
                    .bind(&create_req.customs_declaration_no)
                    .bind(&create_req.remarks)
                    .bind(claims.user_id)
                    .execute(&mut *tx)
                    .await?
                    .last_insert_rowid();

                    for item in &create_req.items {
                        let amount = item.unit_price * item.quantity as f64;
                        sqlx::query(
                            r#"INSERT INTO order_items 
                               (replenishment_order_id, sku, product_name, quantity, unit_price, amount,
                                currency, origin_country, hs_code, weight_per_unit, volume_per_unit, remarks)
                               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"#
                        )
                        .bind(order_id)
                        .bind(&item.sku)
                        .bind(&item.product_name)
                        .bind(item.quantity)
                        .bind(item.unit_price)
                        .bind(amount)
                        .bind(&item.currency)
                        .bind(&item.origin_country)
                        .bind(&item.hs_code)
                        .bind(item.weight_per_unit)
                        .bind(item.volume_per_unit)
                        .bind(&item.remarks)
                        .execute(&mut *tx)
                        .await?;
                    }

                    if let Some(overseas) = &create_req.overseas_info {
                        sqlx::query(
                            r#"INSERT INTO overseas_warehouse_info 
                               (replenishment_order_id, warehouse_code, warehouse_name, 
                                expected_delivery_date, logistics_provider, shipping_method, insurance_amount, status)
                               VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')"#
                        )
                        .bind(order_id)
                        .bind(&overseas.warehouse_code)
                        .bind(&overseas.warehouse_name)
                        .bind(&overseas.expected_delivery_date)
                        .bind(&overseas.logistics_provider)
                        .bind(&overseas.shipping_method)
                        .bind(overseas.insurance_amount)
                        .execute(&mut *tx)
                        .await?;
                    }

                    if let Some(customs) = &create_req.customs_info {
                        sqlx::query(
                            r#"INSERT INTO customs_documents 
                               (replenishment_order_id, declaration_no, customs_broker, 
                                declaration_type, documents, status)
                               VALUES (?, ?, ?, ?, ?, 'pending')"#
                        )
                        .bind(order_id)
                        .bind(&customs.declaration_no)
                        .bind(&customs.customs_broker)
                        .bind(&customs.declaration_type)
                        .bind(&customs.documents)
                        .execute(&mut *tx)
                        .await?;
                    }

                    sqlx::query(
                        r#"INSERT INTO audit_trails 
                           (replenishment_order_id, operation_type, old_status, new_status,
                            operator_id, operator_name, remarks)
                           VALUES (?, 'batch_import', NULL, 'draft', ?, ?, '批量导入创建')"#
                    )
                    .bind(order_id)
                    .bind(claims.user_id)
                    .bind(&claims.real_name)
                    .execute(&mut *tx)
                    .await?;

                    sqlx::query(
                        r#"INSERT INTO offline_ledgers 
                           (replenishment_order_id, batch_no, source, original_data, is_duplicate)
                           VALUES (?, ?, ?, ?, 0)"#
                    )
                    .bind(order_id)
                    .bind(&batch_no)
                    .bind(&create_req.source)
                    .bind(&serde_json::to_string(&create_req)?)
                    .execute(&mut *tx)
                    .await?;

                    let order = sqlx::query_as::<_, ReplenishmentOrder>(
                        "SELECT * FROM replenishment_orders WHERE id = ?"
                    )
                    .bind(order_id)
                    .fetch_one(&mut *tx)
                    .await?;

                    success_orders.push(order);
                    success_count += 1;
                }
                Err(e) => {
                    failed_count += 1;
                    sqlx::query(
                        r#"INSERT INTO import_errors 
                           (batch_import_id, row_number, order_no, error_code, error_message)
                           VALUES (?, ?, ?, '4000', ?)"#
                    )
                    .bind(batch_id)
                    .bind(row.row_number)
                    .bind(&row.order_no)
                    .bind(e.to_string())
                    .execute(&mut *tx)
                    .await?;
                }
            }
        }

        sqlx::query(
            "UPDATE batch_imports SET success_count = ?, failed_count = ?, duplicate_count = ? WHERE id = ?"
        )
        .bind(success_count)
        .bind(failed_count)
        .bind(duplicate_count)
        .bind(batch_id)
        .execute(&mut *tx)
        .await?;

        tx.commit().await?;

        let batch = sqlx::query_as::<_, BatchImport>(
            "SELECT * FROM batch_imports WHERE id = ?"
        )
        .bind(batch_id)
        .fetch_one(pool)
        .await?;

        let import_errors = sqlx::query_as::<_, ImportError>(
            "SELECT * FROM import_errors WHERE batch_import_id = ? ORDER BY row_number"
        )
        .bind(batch_id)
        .fetch_all(pool)
        .await?;

        let _ = fs::remove_file(file_path);

        Ok(BatchImportResult {
            batch,
            errors: import_errors,
            success_orders,
        })
    }

    pub async fn get_batch_imports(
        pool: &SqlitePool,
        claims: &Claims,
    ) -> AppResult<Vec<BatchImport>> {
        let batches = match claims.role {
            UserRole::Clerk => {
                sqlx::query_as::<_, BatchImport>(
                    "SELECT * FROM batch_imports WHERE imported_by = ? ORDER BY imported_at DESC LIMIT 100"
                )
                .bind(claims.user_id)
                .fetch_all(pool)
                .await?
            }
            _ => {
                sqlx::query_as::<_, BatchImport>(
                    "SELECT * FROM batch_imports ORDER BY imported_at DESC LIMIT 100"
                )
                .fetch_all(pool)
                .await?
            }
        };

        Ok(batches)
    }

    pub async fn get_batch_import_result(
        pool: &SqlitePool,
        batch_id: i64,
        claims: &Claims,
    ) -> AppResult<BatchImportResult> {
        let batch = sqlx::query_as::<_, BatchImport>(
            "SELECT * FROM batch_imports WHERE id = ?"
        )
        .bind(batch_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::NotFoundError("批量导入记录不存在".to_string()))?;

        if matches!(claims.role, UserRole::Clerk) && batch.imported_by != claims.user_id {
            return Err(AppError::AuthorizationError("无权查看此批量导入记录".to_string()));
        }

        let errors = sqlx::query_as::<_, ImportError>(
            "SELECT * FROM import_errors WHERE batch_import_id = ? ORDER BY row_number"
        )
        .bind(batch_id)
        .fetch_all(pool)
        .await?;

        let success_orders = if batch.batch_no.is_empty() {
            Vec::new()
        } else {
            sqlx::query_as::<_, ReplenishmentOrder>(
                "SELECT * FROM replenishment_orders WHERE batch_no = ? ORDER BY created_at"
            )
            .bind(&batch.batch_no)
            .fetch_all(pool)
            .await?
        };

        Ok(BatchImportResult {
            batch,
            errors,
            success_orders,
        })
    }
}
