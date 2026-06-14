use sqlx::SqlitePool;

use crate::models::*;

pub struct Repository;

impl Repository {
    pub async fn list_orders(
        pool: &SqlitePool,
        status: Option<&str>,
        role: Option<&str>,
        keyword: Option<&str>,
        page: i64,
        page_size: i64,
    ) -> Result<(Vec<ReplacementOrder>, i64), sqlx::Error> {
        let offset = (page - 1) * page_size;
        let mut conditions = vec!["1=1".to_string()];
        let mut count_conditions = vec!["1=1".to_string()];

        if let Some(s) = status {
            conditions.push(format!("status = '{}'", s.replace('\'', "''")));
            count_conditions.push(format!("status = '{}'", s.replace('\'', "''")));
        }
        if let Some(r) = role {
            conditions.push(format!("current_role = '{}'", r.replace('\'', "''")));
            count_conditions.push(format!("current_role = '{}'", r.replace('\'', "''")));
        }
        if let Some(k) = keyword {
            let escaped = k.replace('\'', "''");
            conditions.push(format!(
                "(order_no LIKE '%{}%' OR station_name LIKE '%{}%' OR spare_part_name LIKE '%{}%')",
                escaped, escaped, escaped
            ));
            count_conditions.push(format!(
                "(order_no LIKE '%{}%' OR station_name LIKE '%{}%' OR spare_part_name LIKE '%{}%')",
                escaped, escaped, escaped
            ));
        }

        let where_clause = conditions.join(" AND ");
        let count_where = count_conditions.join(" AND ");

        let count_sql = format!(
            "SELECT COUNT(*) as count FROM replacement_orders WHERE {}",
            count_where
        );
        let count_row: (i64,) = sqlx::query_as(&count_sql).fetch_one(pool).await?;
        let total = count_row.0;

        let sql = format!(
            "SELECT * FROM replacement_orders WHERE {} ORDER BY created_at DESC LIMIT {} OFFSET {}",
            where_clause, page_size, offset
        );
        let orders = sqlx::query_as::<_, ReplacementOrder>(&sql)
            .fetch_all(pool)
            .await?;

        Ok((orders, total))
    }

    pub async fn get_order(pool: &SqlitePool, id: &str) -> Result<Option<ReplacementOrder>, sqlx::Error> {
        sqlx::query_as::<_, ReplacementOrder>(
            "SELECT * FROM replacement_orders WHERE id = ?",
        )
        .bind(id)
        .fetch_optional(pool)
        .await
    }

    pub async fn create_order(pool: &SqlitePool, order: &ReplacementOrder) -> Result<(), sqlx::Error> {
        sqlx::query(
            "INSERT INTO replacement_orders (id, order_no, station_name, spare_part_name, spare_part_code, quantity, reason, related_work_order, status, version, current_handler, current_role, is_overdue, has_exception, import_batch_id, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&order.id)
        .bind(&order.order_no)
        .bind(&order.station_name)
        .bind(&order.spare_part_name)
        .bind(&order.spare_part_code)
        .bind(order.quantity)
        .bind(&order.reason)
        .bind(&order.related_work_order)
        .bind(&order.status)
        .bind(order.version)
        .bind(&order.current_handler)
        .bind(&order.current_role)
        .bind(order.is_overdue)
        .bind(order.has_exception)
        .bind(&order.import_batch_id)
        .bind(&order.created_by)
        .bind(&order.created_at)
        .bind(&order.updated_at)
        .execute(pool)
        .await?;
        Ok(())
    }

    pub async fn update_order_status(
        pool: &SqlitePool,
        id: &str,
        status: &str,
        version: i32,
        current_handler: &str,
        current_role: &str,
        has_exception: i32,
    ) -> Result<(), sqlx::Error> {
        sqlx::query(
            "UPDATE replacement_orders SET status = ?, version = ?, current_handler = ?, current_role = ?, has_exception = ?, updated_at = datetime('now') WHERE id = ?",
        )
        .bind(status)
        .bind(version)
        .bind(current_handler)
        .bind(current_role)
        .bind(has_exception)
        .bind(id)
        .execute(pool)
        .await?;
        Ok(())
    }

    pub async fn create_process_record(pool: &SqlitePool, record: &ProcessRecord) -> Result<(), sqlx::Error> {
        sqlx::query(
            "INSERT INTO process_records (id, order_id, role, handler, action, from_status, to_status, version_from, version_to, remark, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&record.id)
        .bind(&record.order_id)
        .bind(&record.role)
        .bind(&record.handler)
        .bind(&record.action)
        .bind(&record.from_status)
        .bind(&record.to_status)
        .bind(record.version_from)
        .bind(record.version_to)
        .bind(&record.remark)
        .bind(&record.created_at)
        .execute(pool)
        .await?;
        Ok(())
    }

    pub async fn create_audit_note(pool: &SqlitePool, note: &AuditNote) -> Result<(), sqlx::Error> {
        sqlx::query(
            "INSERT INTO audit_notes (id, order_id, content, operator, role, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .bind(&note.id)
        .bind(&note.order_id)
        .bind(&note.content)
        .bind(&note.operator)
        .bind(&note.role)
        .bind(&note.created_at)
        .execute(pool)
        .await?;
        Ok(())
    }

    pub async fn create_exception_reason(pool: &SqlitePool, reason: &ExceptionReason) -> Result<(), sqlx::Error> {
        sqlx::query(
            "INSERT INTO exception_reasons (id, order_id, type, description, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .bind(&reason.id)
        .bind(&reason.order_id)
        .bind(&reason.r#type)
        .bind(&reason.description)
        .bind(&reason.created_by)
        .bind(&reason.created_at)
        .execute(pool)
        .await?;
        Ok(())
    }

    pub async fn get_process_records(pool: &SqlitePool, order_id: &str) -> Result<Vec<ProcessRecord>, sqlx::Error> {
        sqlx::query_as::<_, ProcessRecord>(
            "SELECT * FROM process_records WHERE order_id = ? ORDER BY created_at ASC",
        )
        .bind(order_id)
        .fetch_all(pool)
        .await
    }

    pub async fn get_attachments(pool: &SqlitePool, order_id: &str) -> Result<Vec<Attachment>, sqlx::Error> {
        sqlx::query_as::<_, Attachment>(
            "SELECT * FROM attachments WHERE order_id = ? ORDER BY uploaded_at ASC",
        )
        .bind(order_id)
        .fetch_all(pool)
        .await
    }

    pub async fn create_attachment(pool: &SqlitePool, att: &Attachment) -> Result<(), sqlx::Error> {
        sqlx::query(
            "INSERT INTO attachments (id, order_id, filename, file_type, file_size, file_path, is_evidence, uploaded_by, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&att.id)
        .bind(&att.order_id)
        .bind(&att.filename)
        .bind(&att.file_type)
        .bind(att.file_size)
        .bind(&att.file_path)
        .bind(att.is_evidence)
        .bind(&att.uploaded_by)
        .bind(&att.uploaded_at)
        .execute(pool)
        .await?;
        Ok(())
    }

    pub async fn get_exception_reasons(pool: &SqlitePool, order_id: &str) -> Result<Vec<ExceptionReason>, sqlx::Error> {
        sqlx::query_as::<_, ExceptionReason>(
            "SELECT * FROM exception_reasons WHERE order_id = ? ORDER BY created_at ASC",
        )
        .bind(order_id)
        .fetch_all(pool)
        .await
    }

    pub async fn get_audit_notes(pool: &SqlitePool, order_id: &str) -> Result<Vec<AuditNote>, sqlx::Error> {
        sqlx::query_as::<_, AuditNote>(
            "SELECT * FROM audit_notes WHERE order_id = ? ORDER BY created_at ASC",
        )
        .bind(order_id)
        .fetch_all(pool)
        .await
    }

    pub async fn get_import_batch(pool: &SqlitePool, id: &str) -> Result<Option<ImportBatch>, sqlx::Error> {
        sqlx::query_as::<_, ImportBatch>(
            "SELECT * FROM import_batches WHERE id = ?",
        )
        .bind(id)
        .fetch_optional(pool)
        .await
    }

    pub async fn get_import_results(pool: &SqlitePool, batch_id: &str) -> Result<Vec<ImportResult>, sqlx::Error> {
        sqlx::query_as::<_, ImportResult>(
            "SELECT * FROM import_results WHERE batch_id = ? ORDER BY row_index ASC",
        )
        .bind(batch_id)
        .fetch_all(pool)
        .await
    }

    pub async fn create_import_batch(pool: &SqlitePool, batch: &ImportBatch) -> Result<(), sqlx::Error> {
        sqlx::query(
            "INSERT INTO import_batches (id, batch_no, source, total, success_count, fail_count, conflict_count, imported_by, imported_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&batch.id)
        .bind(&batch.batch_no)
        .bind(&batch.source)
        .bind(batch.total)
        .bind(batch.success_count)
        .bind(batch.fail_count)
        .bind(batch.conflict_count)
        .bind(&batch.imported_by)
        .bind(&batch.imported_at)
        .execute(pool)
        .await?;
        Ok(())
    }

    pub async fn create_import_result(pool: &SqlitePool, result: &ImportResult) -> Result<(), sqlx::Error> {
        sqlx::query(
            "INSERT INTO import_results (id, batch_id, row_index, order_no, success, conflict_type, error, differences) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&result.id)
        .bind(&result.batch_id)
        .bind(result.row_index)
        .bind(&result.order_no)
        .bind(result.success)
        .bind(&result.conflict_type)
        .bind(&result.error)
        .bind(&result.differences)
        .execute(pool)
        .await?;
        Ok(())
    }

    pub async fn update_import_batch_counts(pool: &SqlitePool, batch_id: &str, success_count: i32, fail_count: i32, conflict_count: i32) -> Result<(), sqlx::Error> {
        sqlx::query(
            "UPDATE import_batches SET success_count = ?, fail_count = ?, conflict_count = ? WHERE id = ?",
        )
        .bind(success_count)
        .bind(fail_count)
        .bind(conflict_count)
        .bind(batch_id)
        .execute(pool)
        .await?;
        Ok(())
    }

    pub async fn find_order_by_station_and_part(
        pool: &SqlitePool,
        station_name: &str,
        spare_part_code: &str,
    ) -> Result<Option<ReplacementOrder>, sqlx::Error> {
        sqlx::query_as::<_, ReplacementOrder>(
            "SELECT * FROM replacement_orders WHERE station_name = ? AND spare_part_code = ?",
        )
        .bind(station_name)
        .bind(spare_part_code)
        .fetch_optional(pool)
        .await
    }

    pub async fn get_audit_trail(
        pool: &SqlitePool,
        order_id: Option<&str>,
        role: Option<&str>,
        action: Option<&str>,
        start_date: Option<&str>,
        end_date: Option<&str>,
        page: i64,
        page_size: i64,
    ) -> Result<(Vec<ProcessRecord>, i64), sqlx::Error> {
        let offset = (page - 1) * page_size;
        let mut conditions = vec!["1=1".to_string()];

        if let Some(oid) = order_id {
            conditions.push(format!("order_id = '{}'", oid.replace('\'', "''")));
        }
        if let Some(r) = role {
            conditions.push(format!("role = '{}'", r.replace('\'', "''")));
        }
        if let Some(a) = action {
            conditions.push(format!("action = '{}'", a.replace('\'', "''")));
        }
        if let Some(sd) = start_date {
            conditions.push(format!("created_at >= '{}'", sd.replace('\'', "''")));
        }
        if let Some(ed) = end_date {
            conditions.push(format!("created_at <= '{}'", ed.replace('\'', "''")));
        }

        let where_clause = conditions.join(" AND ");

        let count_sql = format!(
            "SELECT COUNT(*) as count FROM process_records WHERE {}",
            where_clause
        );
        let count_row: (i64,) = sqlx::query_as(&count_sql).fetch_one(pool).await?;
        let total = count_row.0;

        let sql = format!(
            "SELECT * FROM process_records WHERE {} ORDER BY created_at DESC LIMIT {} OFFSET {}",
            where_clause, page_size, offset
        );
        let records = sqlx::query_as::<_, ProcessRecord>(&sql)
            .fetch_all(pool)
            .await?;

        Ok((records, total))
    }

    pub async fn count_orders(pool: &SqlitePool) -> Result<i64, sqlx::Error> {
        let row: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM replacement_orders")
            .fetch_one(pool)
            .await?;
        Ok(row.0)
    }

    pub async fn count_evidence_attachments(pool: &SqlitePool, order_id: &str) -> Result<i64, sqlx::Error> {
        let row: (i64,) = sqlx::query_as(
            "SELECT COUNT(*) FROM attachments WHERE order_id = ? AND is_evidence = 1",
        )
        .bind(order_id)
        .fetch_one(pool)
        .await?;
        Ok(row.0)
    }

    pub async fn count_import_batches(pool: &SqlitePool) -> Result<i64, sqlx::Error> {
        let row: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM import_batches")
            .fetch_one(pool)
            .await?;
        Ok(row.0)
    }

}
