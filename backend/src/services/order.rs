use crate::models::*;
use crate::utils::{AppError, AppResult, Claims, generate_order_no};
use chrono::Utc;
use sqlx::SqlitePool;

pub struct OrderService;

impl OrderService {
    pub async fn get_orders(
        pool: &SqlitePool,
        params: OrderQueryParams,
        claims: &Claims,
    ) -> AppResult<PaginatedResponse<ReplenishmentOrder>> {
        let page = params.page.unwrap_or(1);
        let page_size = params.page_size.unwrap_or(20);
        let offset = (page - 1) * page_size;

        let mut sql = "SELECT * FROM replenishment_orders WHERE 1=1".to_string();
        let mut count_sql = "SELECT COUNT(*) FROM replenishment_orders WHERE 1=1".to_string();
        let mut conditions: Vec<String> = Vec::new();

        match claims.role {
            UserRole::Clerk => {
                conditions.push(format!("created_by = {}", claims.user_id));
            }
            UserRole::Supervisor => {
                conditions.push("status IN ('submitted', 'corrected', 'returned')".to_string());
            }
            UserRole::Reviewer => {
                conditions.push("status IN ('approved', 'reviewed', 'archived')".to_string());
            }
        }

        if let Some(status) = &params.status {
            conditions.push(format!("status = '{}'", status));
        }
        if let Some(order_no) = &params.order_no {
            conditions.push(format!("order_no LIKE '%{}%'", order_no));
        }
        if let Some(batch_no) = &params.batch_no {
            conditions.push(format!("batch_no LIKE '%{}%'", batch_no));
        }
        if let Some(start_date) = &params.start_date {
            conditions.push(format!("created_at >= '{}'", start_date));
        }
        if let Some(end_date) = &params.end_date {
            conditions.push(format!("created_at <= '{} 23:59:59'", end_date));
        }

        if !conditions.is_empty() {
            let where_clause = conditions.join(" AND ");
            sql.push_str(" AND ");
            sql.push_str(&where_clause);
            count_sql.push_str(" AND ");
            count_sql.push_str(&where_clause);
        }

        sql.push_str(" ORDER BY created_at DESC LIMIT ? OFFSET ?");

        let orders = sqlx::query_as::<_, ReplenishmentOrder>(&sql)
            .bind(page_size)
            .bind(offset)
            .fetch_all(pool)
            .await?;

        let total: i64 = sqlx::query_scalar(&count_sql)
            .fetch_one(pool)
            .await?;

        Ok(PaginatedResponse {
            data: orders,
            total,
            page,
            page_size,
        })
    }

    pub async fn get_order_detail(
        pool: &SqlitePool,
        order_id: i64,
        claims: &Claims,
    ) -> AppResult<OrderDetailResponse> {
        let order = sqlx::query_as::<_, ReplenishmentOrder>(
            "SELECT * FROM replenishment_orders WHERE id = ?"
        )
        .bind(order_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::NotFoundError("补货计划单不存在".to_string()))?;

        if matches!(claims.role, UserRole::Clerk) && order.created_by != claims.user_id {
            return Err(AppError::AuthorizationError("无权查看此补货计划单".to_string()));
        }

        let items = sqlx::query_as::<_, OrderItem>(
            "SELECT * FROM order_items WHERE replenishment_order_id = ? ORDER BY id"
        )
        .bind(order_id)
        .fetch_all(pool)
        .await?;

        let overseas_info = sqlx::query_as::<_, OverseasWarehouseInfo>(
            "SELECT * FROM overseas_warehouse_info WHERE replenishment_order_id = ?"
        )
        .bind(order_id)
        .fetch_optional(pool)
        .await?;

        let customs_info = sqlx::query_as::<_, CustomsDocument>(
            "SELECT * FROM customs_documents WHERE replenishment_order_id = ?"
        )
        .bind(order_id)
        .fetch_optional(pool)
        .await?;

        let audit_trails = sqlx::query_as::<_, AuditTrail>(
            "SELECT * FROM audit_trails WHERE replenishment_order_id = ? ORDER BY created_at DESC"
        )
        .bind(order_id)
        .fetch_all(pool)
        .await?;

        let offline_ledger = sqlx::query_as::<_, OfflineLedger>(
            "SELECT * FROM offline_ledgers WHERE replenishment_order_id = ? ORDER BY version DESC LIMIT 1"
        )
        .bind(order_id)
        .fetch_optional(pool)
        .await?;

        Ok(OrderDetailResponse {
            order,
            items,
            overseas_info,
            customs_info,
            audit_trails,
            offline_ledger,
        })
    }

    pub async fn create_order(
        pool: &SqlitePool,
        req: CreateOrderRequest,
        claims: &Claims,
    ) -> AppResult<ReplenishmentOrder> {
        if !matches!(claims.role, UserRole::Clerk) {
            return Err(AppError::AuthorizationError("只有补货计划登记员可以新增补货计划单".to_string()));
        }

        Self::validate_order_no_unique(pool, &req.order_no, None).await?;

        let total_amount: f64 = req.items.iter().map(|i| i.unit_price * i.quantity as f64).sum();
        let total_quantity: i64 = req.items.iter().map(|i| i.quantity).sum();

        let mut tx = pool.begin().await?;

        let order_id = sqlx::query(
            r#"INSERT INTO replenishment_orders 
               (order_no, batch_no, source, status, total_amount, total_quantity, 
                overseas_warehouse, customs_declaration_no, remarks, created_by)
               VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?)"#
        )
        .bind(&req.order_no)
        .bind(&req.batch_no)
        .bind(&req.source)
        .bind(total_amount)
        .bind(total_quantity)
        .bind(&req.overseas_warehouse)
        .bind(&req.customs_declaration_no)
        .bind(&req.remarks)
        .bind(claims.user_id)
        .execute(&mut *tx)
        .await?
        .last_insert_rowid();

        for item in &req.items {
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

        if let Some(overseas) = &req.overseas_info {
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

        if let Some(customs) = &req.customs_info {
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

        Self::create_audit_trail(
            &mut *tx,
            order_id,
            "create",
            None,
            OrderStatus::Draft,
            claims,
            None,
            None,
            Some("创建补货计划单".to_string()),
        ).await?;

        Self::create_offline_ledger(
            &mut *tx,
            order_id,
            &req.batch_no,
            &req.source,
            &serde_json::to_string(&req)?,
        ).await?;

        tx.commit().await?;

        sqlx::query_as::<_, ReplenishmentOrder>(
            "SELECT * FROM replenishment_orders WHERE id = ?"
        )
        .bind(order_id)
        .fetch_one(pool)
        .await
        .map_err(|e| AppError::InternalError(format!("创建失败: {}", e)))
    }

    pub async fn validate_order_no_unique(
        pool: &SqlitePool,
        order_no: &str,
        exclude_id: Option<i64>,
    ) -> AppResult<()> {
        let mut sql = "SELECT COUNT(*) FROM replenishment_orders WHERE order_no = ?".to_string();
        if let Some(id) = exclude_id {
            sql.push_str(&format!(" AND id != {}", id));
        }

        let count: i64 = sqlx::query_scalar(&sql)
            .bind(order_no)
            .fetch_one(pool)
            .await?;

        if count > 0 {
            return Err(AppError::DuplicateError(format!("补货计划单号 [{}] 已存在", order_no)));
        }

        Ok(())
    }

    async fn create_audit_trail(
        tx: &mut sqlx::SqliteConnection,
        order_id: i64,
        operation_type: &str,
        old_status: Option<OrderStatus>,
        new_status: OrderStatus,
        claims: &Claims,
        evidence: Option<String>,
        exception_reason: Option<String>,
        remarks: Option<String>,
    ) -> AppResult<()> {
        sqlx::query(
            r#"INSERT INTO audit_trails 
               (replenishment_order_id, operation_type, old_status, new_status,
                operator_id, operator_name, evidence, exception_reason, remarks)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"#
        )
        .bind(order_id)
        .bind(operation_type)
        .bind(old_status.as_ref().map(|s| s.to_string()))
        .bind(new_status.to_string())
        .bind(claims.user_id)
        .bind(&claims.real_name)
        .bind(&evidence)
        .bind(&exception_reason)
        .bind(&remarks)
        .execute(&mut *tx)
        .await?;

        Ok(())
    }

    async fn create_offline_ledger(
        tx: &mut sqlx::SqliteConnection,
        order_id: i64,
        batch_no: &Option<String>,
        source: &str,
        original_data: &str,
    ) -> AppResult<()> {
        sqlx::query(
            r#"INSERT INTO offline_ledgers 
               (replenishment_order_id, batch_no, source, original_data)
               VALUES (?, ?, ?, ?)"#
        )
        .bind(order_id)
        .bind(batch_no.as_ref().unwrap_or(&"MANUAL".to_string()))
        .bind(source)
        .bind(original_data)
        .execute(tx)
        .await?;

        Ok(())
    }

    pub async fn submit_order(
        pool: &SqlitePool,
        order_id: i64,
        claims: &Claims,
        audit_req: AuditTrailRequest,
    ) -> AppResult<ReplenishmentOrder> {
        if !matches!(claims.role, UserRole::Clerk) {
            return Err(AppError::AuthorizationError("只有补货计划登记员可以提交补货计划单".to_string()));
        }

        let order = Self::get_order_by_id(pool, order_id).await?;

        if order.created_by != claims.user_id {
            return Err(AppError::AuthorizationError("只能提交自己创建的补货计划单".to_string()));
        }

        if !matches!(order.status_enum(), OrderStatus::Draft) {
            return Err(AppError::StatusConflictError(
                format!("当前状态 [{}] 不允许提交，需要 draft 状态", order.status)
            ));
        }

        let mut tx = pool.begin().await?;

        let now = Utc::now();
        sqlx::query(
            "UPDATE replenishment_orders SET status = 'submitted', submitted_at = ?, updated_at = ? WHERE id = ?"
        )
        .bind(now)
        .bind(now)
        .bind(order_id)
        .execute(&mut *tx)
        .await?;

        Self::create_audit_trail(
            &mut *tx,
            order_id,
            "submit",
            Some(order.status_enum()),
            OrderStatus::Submitted,
            claims,
            audit_req.evidence,
            audit_req.exception_reason,
            audit_req.remarks.or(Some("提交审核".to_string())),
        ).await?;

        tx.commit().await?;

        Self::get_order_by_id(pool, order_id).await
    }

    pub async fn return_order(
        pool: &SqlitePool,
        order_id: i64,
        claims: &Claims,
        audit_req: AuditTrailRequest,
    ) -> AppResult<ReplenishmentOrder> {
        if !matches!(claims.role, UserRole::Supervisor) {
            return Err(AppError::AuthorizationError("只有审核主管可以退回补货计划单".to_string()));
        }

        let order = Self::get_order_by_id(pool, order_id).await?;

        if !matches!(order.status_enum(), OrderStatus::Submitted | OrderStatus::Corrected) {
            return Err(AppError::StatusConflictError(
                format!("当前状态 [{}] 不允许退回，需要 submitted/corrected 状态", order.status)
            ));
        }

        if audit_req.exception_reason.is_none() {
            return Err(AppError::ValidationError("退回必须填写异常原因".to_string()));
        }

        let mut tx = pool.begin().await?;

        let now = Utc::now();
        sqlx::query(
            "UPDATE replenishment_orders SET status = 'returned', returned_at = ?, updated_at = ? WHERE id = ?"
        )
        .bind(now)
        .bind(now)
        .bind(order_id)
        .execute(&mut *tx)
        .await?;

        Self::create_audit_trail(
            &mut *tx,
            order_id,
            "return",
            Some(order.status_enum()),
            OrderStatus::Returned,
            claims,
            audit_req.evidence,
            audit_req.exception_reason,
            audit_req.remarks.or(Some("退回补正".to_string())),
        ).await?;

        tx.commit().await?;

        Self::get_order_by_id(pool, order_id).await
    }

    pub async fn approve_order(
        pool: &SqlitePool,
        order_id: i64,
        claims: &Claims,
        audit_req: AuditTrailRequest,
    ) -> AppResult<ReplenishmentOrder> {
        if !matches!(claims.role, UserRole::Supervisor) {
            return Err(AppError::AuthorizationError("只有审核主管可以审核通过".to_string()));
        }

        let order = Self::get_order_by_id(pool, order_id).await?;

        if !matches!(order.status_enum(), OrderStatus::Submitted | OrderStatus::Corrected) {
            return Err(AppError::StatusConflictError(
                format!("当前状态 [{}] 不允许审核通过，需要 submitted/corrected 状态", order.status)
            ));
        }

        let mut tx = pool.begin().await?;

        let now = Utc::now();
        sqlx::query(
            "UPDATE replenishment_orders SET status = 'approved', approved_at = ?, updated_at = ? WHERE id = ?"
        )
        .bind(now)
        .bind(now)
        .bind(order_id)
        .execute(&mut *tx)
        .await?;

        Self::create_audit_trail(
            &mut *tx,
            order_id,
            "approve",
            Some(order.status_enum()),
            OrderStatus::Approved,
            claims,
            audit_req.evidence,
            audit_req.exception_reason,
            audit_req.remarks.or(Some("审核通过".to_string())),
        ).await?;

        tx.commit().await?;

        Self::get_order_by_id(pool, order_id).await
    }

    pub async fn review_order(
        pool: &SqlitePool,
        order_id: i64,
        claims: &Claims,
        audit_req: AuditTrailRequest,
    ) -> AppResult<ReplenishmentOrder> {
        if !matches!(claims.role, UserRole::Reviewer) {
            return Err(AppError::AuthorizationError("只有复核负责人可以复核".to_string()));
        }

        let order = Self::get_order_by_id(pool, order_id).await?;

        if !matches!(order.status_enum(), OrderStatus::Approved) {
            return Err(AppError::StatusConflictError(
                format!("当前状态 [{}] 不允许复核，需要 approved 状态", order.status)
            ));
        }

        let mut tx = pool.begin().await?;

        let now = Utc::now();
        sqlx::query(
            "UPDATE replenishment_orders SET status = 'reviewed', reviewed_at = ?, updated_at = ? WHERE id = ?"
        )
        .bind(now)
        .bind(now)
        .bind(order_id)
        .execute(&mut *tx)
        .await?;

        Self::create_audit_trail(
            &mut *tx,
            order_id,
            "review",
            Some(order.status_enum()),
            OrderStatus::Reviewed,
            claims,
            audit_req.evidence,
            audit_req.exception_reason,
            audit_req.remarks.or(Some("复核通过".to_string())),
        ).await?;

        tx.commit().await?;

        Self::get_order_by_id(pool, order_id).await
    }

    pub async fn archive_order(
        pool: &SqlitePool,
        order_id: i64,
        claims: &Claims,
        audit_req: AuditTrailRequest,
    ) -> AppResult<ReplenishmentOrder> {
        if !matches!(claims.role, UserRole::Reviewer) {
            return Err(AppError::AuthorizationError("只有复核负责人可以归档".to_string()));
        }

        let order = Self::get_order_by_id(pool, order_id).await?;

        if !matches!(order.status_enum(), OrderStatus::Reviewed) {
            return Err(AppError::StatusConflictError(
                format!("当前状态 [{}] 不允许归档，需要 reviewed 状态", order.status)
            ));
        }

        let mut tx = pool.begin().await?;

        let now = Utc::now();
        sqlx::query(
            "UPDATE replenishment_orders SET status = 'archived', archived_at = ?, updated_at = ? WHERE id = ?"
        )
        .bind(now)
        .bind(now)
        .bind(order_id)
        .execute(&mut *tx)
        .await?;

        Self::create_audit_trail(
            &mut *tx,
            order_id,
            "archive",
            Some(order.status_enum()),
            OrderStatus::Archived,
            claims,
            audit_req.evidence,
            audit_req.exception_reason,
            audit_req.remarks.or(Some("已归档".to_string())),
        ).await?;

        tx.commit().await?;

        Self::get_order_by_id(pool, order_id).await
    }

    pub async fn correct_order(
        pool: &SqlitePool,
        order_id: i64,
        req: CreateOrderRequest,
        claims: &Claims,
        audit_req: AuditTrailRequest,
    ) -> AppResult<OrderDetailResponse> {
        if !matches!(claims.role, UserRole::Clerk) {
            return Err(AppError::AuthorizationError("只有补货计划登记员可以补正补货计划单".to_string()));
        }

        let order = Self::get_order_by_id(pool, order_id).await?;

        if order.created_by != claims.user_id {
            return Err(AppError::AuthorizationError("只能补正自己创建的补货计划单".to_string()));
        }

        if !matches!(order.status_enum(), OrderStatus::Returned) {
            return Err(AppError::StatusConflictError(
                format!("当前状态 [{}] 不允许补正，需要 returned 状态", order.status)
            ));
        }

        Self::validate_order_no_unique(pool, &req.order_no, Some(order_id)).await?;

        let total_amount: f64 = req.items.iter().map(|i| i.unit_price * i.quantity as f64).sum();
        let total_quantity: i64 = req.items.iter().map(|i| i.quantity).sum();

        let mut tx = pool.begin().await?;

        let now = Utc::now();
        sqlx::query(
            r#"UPDATE replenishment_orders 
               SET order_no = ?, batch_no = ?, source = ?, status = 'corrected',
                   total_amount = ?, total_quantity = ?, overseas_warehouse = ?,
                   customs_declaration_no = ?, remarks = ?, corrected_at = ?, updated_at = ?
               WHERE id = ?"#
        )
        .bind(&req.order_no)
        .bind(&req.batch_no)
        .bind(&req.source)
        .bind(total_amount)
        .bind(total_quantity)
        .bind(&req.overseas_warehouse)
        .bind(&req.customs_declaration_no)
        .bind(&req.remarks)
        .bind(now)
        .bind(now)
        .bind(order_id)
        .execute(&mut *tx)
        .await?;

        sqlx::query("DELETE FROM order_items WHERE replenishment_order_id = ?")
            .bind(order_id)
            .execute(&mut *tx)
            .await?;

        for item in &req.items {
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

        if let Some(overseas) = &req.overseas_info {
            sqlx::query("DELETE FROM overseas_warehouse_info WHERE replenishment_order_id = ?")
                .bind(order_id)
                .execute(&mut *tx)
                .await?;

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

        if let Some(customs) = &req.customs_info {
            sqlx::query("DELETE FROM customs_documents WHERE replenishment_order_id = ?")
                .bind(order_id)
                .execute(&mut *tx)
                .await?;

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

        let original_data = sqlx::query_scalar::<_, String>(
            "SELECT original_data FROM offline_ledgers WHERE replenishment_order_id = ? ORDER BY id DESC LIMIT 1"
        )
        .bind(order_id)
        .fetch_optional(&mut *tx)
        .await?;

        let current_data = serde_json::to_string(&req)?;
        let diff_data = serde_json::to_string(&req)?;
        let (diff_amount, diff_quantity) = if let Some(orig) = original_data {
            match serde_json::from_str::<CreateOrderRequest>(&orig) {
                Ok(orig_order) => {
                    let orig_total: f64 = orig_order.items.iter().map(|i| i.unit_price * i.quantity as f64).sum();
                    let orig_qty: i64 = orig_order.items.iter().map(|i| i.quantity).sum();
                    (total_amount - orig_total, total_quantity - orig_qty)
                }
                Err(_) => (0.0, 0),
            }
        } else {
            (0.0, 0)
        };

        sqlx::query(
            r#"UPDATE offline_ledgers 
               SET current_data = ?, diff_data = ?, diff_amount = ?, diff_quantity = ?, version = version + 1
               WHERE replenishment_order_id = ?"#
        )
        .bind(&current_data)
        .bind(&diff_data)
        .bind(diff_amount)
        .bind(diff_quantity)
        .bind(order_id)
        .execute(&mut *tx)
        .await?;

        Self::create_audit_trail(
            &mut *tx,
            order_id,
            "correct",
            Some(order.status_enum()),
            OrderStatus::Corrected,
            claims,
            audit_req.evidence,
            audit_req.exception_reason,
            audit_req.remarks.or(Some("补正完成".to_string())),
        ).await?;

        tx.commit().await?;

        Self::get_order_detail(pool, order_id, claims).await
    }

    pub async fn get_order_by_id(pool: &SqlitePool, order_id: i64) -> AppResult<ReplenishmentOrder> {
        sqlx::query_as::<_, ReplenishmentOrder>(
            "SELECT * FROM replenishment_orders WHERE id = ?"
        )
        .bind(order_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::NotFoundError("补货计划单不存在".to_string()))
    }

    pub async fn get_audit_trails(
        pool: &SqlitePool,
        order_id: i64,
        claims: &Claims,
    ) -> AppResult<Vec<AuditTrail>> {
        let order = Self::get_order_by_id(pool, order_id).await?;

        if matches!(claims.role, UserRole::Clerk) && order.created_by != claims.user_id {
            return Err(AppError::AuthorizationError("无权查看此补货计划单的审计轨迹".to_string()));
        }

        let trails = sqlx::query_as::<_, AuditTrail>(
            "SELECT * FROM audit_trails WHERE replenishment_order_id = ? ORDER BY created_at DESC"
        )
        .bind(order_id)
        .fetch_all(pool)
        .await?;

        Ok(trails)
    }
}
