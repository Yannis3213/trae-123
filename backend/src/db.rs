use chrono::{DateTime, Duration, NaiveDate, SecondsFormat, Utc};
use sqlx::SqlitePool;
use std::collections::HashMap;
use std::path::Path;

use crate::{
    auth::hash_password,
    error::AppError,
    models::{
        AnnualFeeOrder, Attachment, AttachmentView, BatchImportRequest, BatchImportResponse,
        CorrectionRecord, CorrectionView, CreateOrderRequest, FailureRecord, FailureView,
        ImportBatch, ImportBatchItem, ImportOrderRow, ImportResultRow, OrderDetailView,
        OrderWithOwner, ProcessingTrace, ReviewRecord, ReviewView, SideSummaryFlat, TraceView,
        User, new_uuid,
    },
};

pub async fn init_db() -> Result<SqlitePool, AppError> {
    let data_dir = Path::new("./data");
    if !data_dir.exists() {
        std::fs::create_dir_all(data_dir)
            .map_err(|e| AppError::Internal(format!("创建data目录失败: {}", e)))?;
    }
    let db_path = "sqlite:./data/app.db?mode=rwc";
    let pool = SqlitePool::connect(db_path).await?;
    let schema = include_str!("schema.sql");
    sqlx::query(schema).execute(&pool).await?;
    run_seed(&pool).await?;
    Ok(pool)
}

pub async fn run_seed(pool: &SqlitePool) -> Result<(), AppError> {
    let count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM users")
        .fetch_one(pool)
        .await?;
    if count.0 > 0 {
        return Ok(());
    }

    let password_hash = hash_password("password")?;

    let registrar_id = new_uuid();
    let supervisor_id = new_uuid();
    let reviewer_id = new_uuid();

    sqlx::query(
        "INSERT INTO users (id, username, password_hash, real_name, role) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(&registrar_id)
    .bind("registrar")
    .bind(&password_hash)
    .bind("张登记")
    .bind("registrar")
    .execute(pool)
    .await?;

    sqlx::query(
        "INSERT INTO users (id, username, password_hash, real_name, role) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(&supervisor_id)
    .bind("supervisor")
    .bind(&password_hash)
    .bind("李审核")
    .bind("supervisor")
    .execute(pool)
    .await?;

    sqlx::query(
        "INSERT INTO users (id, username, password_hash, real_name, role) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(&reviewer_id)
    .bind("reviewer")
    .bind(&password_hash)
    .bind("王复核")
    .bind("reviewer")
    .execute(pool)
    .await?;

    let batch_id = new_uuid();
    sqlx::query(
        "INSERT INTO import_batches (id, batch_no, imported_by, mode, total_count, success_count, fail_count) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&batch_id)
    .bind("BATCH-2026-001")
    .bind(&registrar_id)
    .bind("add")
    .bind(5_i64)
    .bind(5_i64)
    .bind(0_i64)
    .execute(pool)
    .await?;

    let scenarios = vec![
        "smooth",
        "missing_evidence",
        "overdue",
        "return_correction",
        "status_conflict",
    ];
    let statuses = vec![
        "signoff_completed",
        "pending_signoff",
        "pending_signoff",
        "exception_return",
        "pending_signoff",
    ];
    let today = Utc::now().date_naive();

    for (i, (scenario, status)) in scenarios.iter().zip(statuses.iter()).enumerate() {
        let order_id = new_uuid();
        let order_no = format!("AF-{}-{:04}", today.format("%Y%m"), i + 1);
        let patent_no = format!("CN202{}10000{:02}.{}", i, i + 10, 5 + i);
        let fee_year = 2020 + i as i32;
        let due_date = today + Duration::days(30 * i as i64);
        let (pay_date, pay_amount, voucher_no, evidence_count) = if *scenario == "smooth" {
            (
                Some(today),
                Some(500.0 + i as f64 * 100.0),
                Some(format!("V-{:06}", 1000 + i)),
                3_i64,
            )
        } else if *scenario == "overdue" {
            (
                Some(today - Duration::days(15)),
                Some(500.0 + i as f64 * 100.0 + 50.0),
                Some(format!("V-{:06}", 1000 + i)),
                2_i64,
            )
        } else if *scenario == "missing_evidence" {
            (
                Some(today),
                Some(500.0 + i as f64 * 100.0),
                Some(format!("V-{:06}", 1000 + i)),
                1_i64,
            )
        } else {
            (None, None, None, 0_i64)
        };

        let latest_exception_note = if *scenario == "return_correction" {
            Some("缴费凭证信息不完整，请补充".to_string())
        } else if *scenario == "status_conflict" {
            Some("系统状态与缴费记录存在冲突".to_string())
        } else {
            None
        };

        sqlx::query(
            "INSERT INTO annual_fee_orders (
                id, order_no, patent_no, patent_name, applicant, fee_year, fee_amount,
                due_date, pay_date, pay_amount, voucher_no, status, scenario, evidence_count,
                created_by, import_batch_id, latest_exception_note
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&order_id)
        .bind(&order_no)
        .bind(&patent_no)
        .bind(format!("发明专利名称{}", i + 1))
        .bind(format!("申请人公司{}号", i + 1))
        .bind(fee_year as i64)
        .bind(500.0 + i as f64 * 100.0)
        .bind(due_date)
        .bind(pay_date)
        .bind(pay_amount)
        .bind(voucher_no)
        .bind(*status)
        .bind(*scenario)
        .bind(evidence_count)
        .bind(&registrar_id)
        .bind(&batch_id)
        .bind(latest_exception_note)
        .execute(pool)
        .await?;

        let item_id = new_uuid();
        sqlx::query(
            "INSERT INTO import_batch_items (
                id, batch_id, row_index, order_no, patent_no, patent_name, result, action_taken, annual_fee_order_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&item_id)
        .bind(&batch_id)
        .bind(i as i64 + 1)
        .bind(&order_no)
        .bind(&patent_no)
        .bind(format!("发明专利名称{}", i + 1))
        .bind("success")
        .bind("insert")
        .bind(&order_id)
        .execute(pool)
        .await?;

        let trace_id = new_uuid();
        sqlx::query(
            "INSERT INTO processing_traces (
                id, order_id, operator_id, action, old_status, new_status, opinion, handler_name
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&trace_id)
        .bind(&order_id)
        .bind(&registrar_id)
        .bind("import")
        .bind::<Option<String>>(None)
        .bind(Some("pending_signoff"))
        .bind(Some("批量导入创建订单"))
        .bind(Some("张登记"))
        .execute(pool)
        .await?;

        if *scenario == "smooth" {
            let signoff_trace_id = new_uuid();
            sqlx::query(
                "INSERT INTO processing_traces (
                    id, order_id, operator_id, action, old_status, new_status, opinion, handler_name
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(&signoff_trace_id)
            .bind(&order_id)
            .bind(&supervisor_id)
            .bind("signoff")
            .bind(Some("pending_signoff"))
            .bind(Some("signoff_completed"))
            .bind(Some("审核通过，凭证齐全"))
            .bind(Some("李审核"))
            .execute(pool)
            .await?;

            let review_trace_id = new_uuid();
            sqlx::query(
                "INSERT INTO processing_traces (
                    id, order_id, operator_id, action, old_status, new_status, opinion, handler_name
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(&review_trace_id)
            .bind(&order_id)
            .bind(&reviewer_id)
            .bind("review")
            .bind(Some("signoff_completed"))
            .bind(Some("signoff_completed"))
            .bind(Some("复核通过，已归档"))
            .bind(Some("王复核"))
            .execute(pool)
            .await?;

            let review_id = new_uuid();
            sqlx::query(
                "INSERT INTO review_records (
                    id, order_id, trace_id, reviewer_id, review_opinion, review_result, archived, archived_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(&review_id)
            .bind(&order_id)
            .bind(&review_trace_id)
            .bind(&reviewer_id)
            .bind("凭证有效，缴费记录正确，同意归档")
            .bind("archive")
            .bind(1_i64)
            .bind(Some(Utc::now()))
            .execute(pool)
            .await?;
        }

        if *scenario == "return_correction" {
            let return_trace_id = new_uuid();
            sqlx::query(
                "INSERT INTO processing_traces (
                    id, order_id, operator_id, action, old_status, new_status, opinion, handler_name
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(&return_trace_id)
            .bind(&order_id)
            .bind(&supervisor_id)
            .bind("return")
            .bind(Some("pending_signoff"))
            .bind(Some("exception_return"))
            .bind(Some("凭证信息不完整，需补正"))
            .bind(Some("李审核"))
            .execute(pool)
            .await?;

            let correction_id = new_uuid();
            let deadline = today + Duration::days(7);
            sqlx::query(
                "INSERT INTO correction_records (
                    id, order_id, trace_id, correction_reason, correction_deadline, status
                ) VALUES (?, ?, ?, ?, ?, ?)",
            )
            .bind(&correction_id)
            .bind(&order_id)
            .bind(&return_trace_id)
            .bind("缴费凭证缺少必要签字，银行流水号不清晰")
            .bind(deadline)
            .bind("pending")
            .execute(pool)
            .await?;
        }

        if evidence_count > 0 {
            for j in 0..evidence_count {
                let attach_id = new_uuid();
                sqlx::query(
                    "INSERT INTO attachments (
                        id, order_id, file_name, file_type, file_size, uploader_id, category
                    ) VALUES (?, ?, ?, ?, ?, ?, ?)",
                )
                .bind(&attach_id)
                .bind(&order_id)
                .bind(format!("voucher_{}_{}.pdf", i, j))
                .bind("application/pdf")
                .bind(102400_i64)
                .bind(&registrar_id)
                .bind(if j == 0 { "voucher" } else { "evidence" })
                .execute(pool)
                .await?;
            }
        }

        if *scenario == "missing_evidence" || *scenario == "status_conflict" {
            let failure_id = new_uuid();
            let (f_type, f_reason) = if *scenario == "missing_evidence" {
                ("missing_evidence", "缴费凭证附件数量不足")
            } else {
                ("status_conflict", "系统状态与第三方缴费记录不一致")
            };
            sqlx::query(
                "INSERT INTO failure_records (
                    id, order_id, failure_type, failure_reason, operator_id
                ) VALUES (?, ?, ?, ?, ?)",
            )
            .bind(&failure_id)
            .bind(&order_id)
            .bind(f_type)
            .bind(f_reason)
            .bind(&supervisor_id)
            .execute(pool)
            .await?;
        }
    }

    Ok(())
}

pub async fn get_user_by_username(pool: &SqlitePool, username: &str) -> Result<Option<User>, AppError> {
    let user = sqlx::query_as::<_, User>(
        "SELECT * FROM users WHERE username = ?",
    )
    .bind(username)
    .fetch_optional(pool)
    .await?;
    Ok(user)
}

pub async fn get_user_by_id(pool: &SqlitePool, id: &str) -> Result<Option<User>, AppError> {
    let user = sqlx::query_as::<_, User>(
        "SELECT * FROM users WHERE id = ?",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;
    Ok(user)
}

pub async fn query_orders_by_role(
    pool: &SqlitePool,
    role: &str,
    user_id: &str,
    status_filter: Option<String>,
) -> Result<Vec<OrderWithOwner>, AppError> {
    let mut query = String::from("SELECT * FROM annual_fee_orders WHERE 1=1");
    let has_status_filter = status_filter.as_ref().map(|s| !s.is_empty()).unwrap_or(false);

    if has_status_filter {
        query.push_str(" AND status = ?");
    }

    query.push_str(" ORDER BY created_at DESC");

    let mut sql_query = sqlx::query_as::<_, AnnualFeeOrder>(&query);
    if has_status_filter {
        if let Some(status) = status_filter {
            sql_query = sql_query.bind(status);
        }
    }

    let orders = sql_query.fetch_all(pool).await?;

    let users: Vec<User> = sqlx::query_as::<_, User>("SELECT * FROM users")
        .fetch_all(pool)
        .await?;
    let name_map: HashMap<String, String> = users
        .into_iter()
        .map(|u| (u.id, u.real_name))
        .collect();
    let _ = (role, user_id);

    Ok(orders
        .into_iter()
        .map(|o| OrderWithOwner {
            created_by_name: name_map
                .get(&o.created_by)
                .cloned()
                .unwrap_or_else(|| "系统".into()),
            base: o,
        })
        .collect())
}

pub async fn get_order_detail(pool: &SqlitePool, order_id: &str) -> Result<OrderDetailView, AppError> {
    let order = sqlx::query_as::<_, AnnualFeeOrder>("SELECT * FROM annual_fee_orders WHERE id = ?")
        .bind(order_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("订单 {} 不存在", order_id)))?;

    let users: Vec<User> = sqlx::query_as::<_, User>("SELECT * FROM users")
        .fetch_all(pool)
        .await?;
    let name_map: HashMap<String, String> = users
        .into_iter()
        .map(|u| (u.id, u.real_name))
        .collect();

    let created_by_name = name_map
        .get(&order.created_by)
        .cloned()
        .unwrap_or_else(|| "系统".into());

    let traces =
        sqlx::query_as::<_, ProcessingTrace>("SELECT * FROM processing_traces WHERE order_id = ? ORDER BY created_at ASC")
            .bind(order_id)
            .fetch_all(pool)
            .await?;

    let traces: Vec<TraceView> = traces
        .into_iter()
        .map(|t| {
            let operator = t
                .handler_name
                .clone()
                .or_else(|| name_map.get(&t.operator_id).cloned())
                .unwrap_or_else(|| "系统".into());
            TraceView {
                id: t.id,
                time: format_datetime(t.created_at),
                operator,
                action: t.action,
                old_status: t.old_status,
                new_status: t.new_status,
                comment: t.opinion,
                audit_note: t.audit_note,
                handler_name: t.handler_name,
            }
        })
        .collect();

    let corrections =
        sqlx::query_as::<_, CorrectionRecord>("SELECT * FROM correction_records WHERE order_id = ? ORDER BY created_at DESC")
            .bind(order_id)
            .fetch_all(pool)
            .await?;

    let corrections: Vec<CorrectionView> = corrections
        .into_iter()
        .map(|c| CorrectionView {
            id: c.id,
            correction_reason: c.correction_reason,
            correction_content: c.correction_content,
            deadline: format_naive_date(c.correction_deadline),
            submitted_by: c.corrector_id.and_then(|id| name_map.get(&id).cloned()),
            submitted_at: c.corrected_at.map(|dt| format_datetime(Some(dt))),
            status: c.status,
        })
        .collect();

    let reviews =
        sqlx::query_as::<_, ReviewRecord>("SELECT * FROM review_records WHERE order_id = ? ORDER BY created_at DESC")
            .bind(order_id)
            .fetch_all(pool)
            .await?;

    let reviews: Vec<ReviewView> = reviews
        .into_iter()
        .map(|r| ReviewView {
            id: r.id,
            review_opinion: r.review_opinion,
            result: r.review_result,
            reviewer: name_map
                .get(&r.reviewer_id)
                .cloned()
                .unwrap_or_else(|| "未知".into()),
            reviewed_at: format_datetime(r.created_at),
            archived: r.archived.unwrap_or(0) == 1,
        })
        .collect();

    let attachments =
        sqlx::query_as::<_, Attachment>("SELECT * FROM attachments WHERE order_id = ? ORDER BY created_at ASC")
            .bind(order_id)
            .fetch_all(pool)
            .await?;

    let attachments: Vec<AttachmentView> = attachments
        .into_iter()
        .map(|a| {
            let size_kb = (a.file_size / 1024.max(1)).to_string();
            let attach_id = a.id.clone();
            AttachmentView {
                id: a.id,
                name: a.file_name,
                file_type: a.file_type,
                size: format!("{}KB", size_kb),
                uploaded_by: name_map
                    .get(&a.uploader_id)
                    .cloned()
                    .unwrap_or_else(|| "系统".into()),
                uploaded_at: format_datetime(a.created_at),
                category: a.category,
                url: format!("#/attachments/{}", attach_id),
            }
        })
        .collect();

    let failures =
        sqlx::query_as::<_, FailureRecord>("SELECT * FROM failure_records WHERE order_id = ? ORDER BY created_at DESC")
            .bind(order_id)
            .fetch_all(pool)
            .await?;

    let failures: Vec<FailureView> = failures
        .into_iter()
        .map(|f| FailureView {
            id: f.id,
            failure_type: f.failure_type,
            reason: f.failure_reason,
            detail: f.failure_detail,
            reported_at: format_datetime(f.created_at),
            reporter: f
                .operator_id
                .and_then(|id| name_map.get(&id).cloned())
                .unwrap_or_else(|| "系统校验".into()),
            retry_count: f.retry_count.unwrap_or(0),
            resolved: f.resolved.unwrap_or(0) == 1,
        })
        .collect();

    Ok(OrderDetailView {
        order,
        created_by_name,
        traces,
        attachments,
        corrections,
        reviews,
        failures,
    })
}

pub async fn create_order(
    pool: &SqlitePool,
    user_id: &str,
    req: CreateOrderRequest,
) -> Result<AnnualFeeOrder, AppError> {
    let existing: Option<(String,)> = sqlx::query_as("SELECT order_no FROM annual_fee_orders WHERE order_no = ?")
        .bind(&req.order_no)
        .fetch_optional(pool)
        .await?;
    if existing.is_some() {
        return Err(AppError::BadRequest(format!(
            "订单号 {} 已存在",
            req.order_no
        )));
    }

    let order_id = new_uuid();
    let due_date = NaiveDate::parse_from_str(&req.due_date, "%Y-%m-%d")
        .map_err(|_| AppError::BadRequest("到期日期格式错误，应为YYYY-MM-DD".to_string()))?;
    let pay_date = match req.pay_date {
        Some(d) => Some(
            NaiveDate::parse_from_str(&d, "%Y-%m-%d")
                .map_err(|_| AppError::BadRequest("缴费日期格式错误，应为YYYY-MM-DD".to_string()))?,
        ),
        None => None,
    };
    let scenario = req.scenario.unwrap_or_else(|| "smooth".to_string());
    let evidence_count = if req.voucher_no.is_some() { 1 } else { 0 };

    sqlx::query(
        "INSERT INTO annual_fee_orders (
            id, order_no, patent_no, patent_name, applicant, fee_year, fee_amount,
            due_date, pay_date, pay_amount, voucher_no, status, scenario, evidence_count, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&order_id)
    .bind(&req.order_no)
    .bind(&req.patent_no)
    .bind(&req.patent_name)
    .bind(&req.applicant)
    .bind(req.fee_year)
    .bind(req.fee_amount)
    .bind(due_date)
    .bind(pay_date)
    .bind(req.pay_amount)
    .bind(&req.voucher_no)
    .bind("pending_signoff")
    .bind(&scenario)
    .bind(evidence_count)
    .bind(user_id)
    .execute(pool)
    .await?;

    let trace_id = new_uuid();
    let user = get_user_by_id(pool, user_id).await?;
    let handler_name = user.as_ref().map(|u| u.real_name.clone());
    sqlx::query(
        "INSERT INTO processing_traces (
            id, order_id, operator_id, action, old_status, new_status, opinion, handler_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&trace_id)
    .bind(&order_id)
    .bind(user_id)
    .bind("create")
    .bind::<Option<String>>(None)
    .bind(Some("pending_signoff"))
    .bind(Some("手动创建订单"))
    .bind(handler_name)
    .execute(pool)
    .await?;

    let order = sqlx::query_as::<_, AnnualFeeOrder>("SELECT * FROM annual_fee_orders WHERE id = ?")
        .bind(&order_id)
        .fetch_one(pool)
        .await?;
    Ok(order)
}

pub async fn batch_import(
    pool: &SqlitePool,
    user_id: &str,
    req: BatchImportRequest,
) -> Result<BatchImportResponse, AppError> {
    let mode = req.mode.as_str();
    if !["add", "overwrite", "conflict_check"].contains(&mode) {
        return Err(AppError::BadRequest(format!(
            "不支持的导入模式: {}",
            mode
        )));
    }

    let retry_of_batch_id = req.retry_of_batch_id.clone();

    let mut tx = pool.begin().await?;

    let batch_id = new_uuid();
    let batch_no = format!(
        "BATCH-{}-{}",
        Utc::now().format("%Y%m%d%H%M%S"),
        &batch_id[..6]
    );
    let total_count = req.rows.len() as i64;

    let original_batch_items: HashMap<String, String> = if let Some(ref orig_batch_id) = retry_of_batch_id {
        let items: Vec<(String, String)> = sqlx::query_as(
            "SELECT order_no, id FROM import_batch_items WHERE batch_id = ?",
        )
        .bind(orig_batch_id)
        .fetch_all(&mut *tx)
        .await?;
        items.into_iter().collect()
    } else {
        HashMap::new()
    };

    sqlx::query(
        "INSERT INTO import_batches (id, batch_no, imported_by, mode, total_count, success_count, fail_count, retry_of_batch_id) VALUES (?, ?, ?, ?, ?, 0, 0, ?)",
    )
    .bind(&batch_id)
    .bind(&batch_no)
    .bind(user_id)
    .bind(mode)
    .bind(total_count)
    .bind(&retry_of_batch_id)
    .execute(&mut *tx)
    .await?;

    let mut results = Vec::new();
    let mut success_count = 0_i64;
    let mut fail_count = 0_i64;

    for (idx, row) in req.rows.iter().enumerate() {
        let row_index = (idx + 1) as i64;
        let is_retry = retry_of_batch_id.is_some();
        let original_batch_item_id = original_batch_items.get(&row.order_no).cloned();

        let result = process_import_row(&mut tx, user_id, &batch_id, row_index, row, mode).await;
        match result {
            Ok((import_result, order_id_opt)) => {
                let item_id = new_uuid();
                sqlx::query(
                    "INSERT INTO import_batch_items (
                        id, batch_id, row_index, order_no, patent_no, patent_name, result, action_taken, fail_reason, annual_fee_order_id, is_retry, original_batch_item_id
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                )
                .bind(&item_id)
                .bind(&batch_id)
                .bind(row_index)
                .bind(&row.order_no)
                .bind(&row.patent_no)
                .bind(&row.patent_name)
                .bind(&import_result.result)
                .bind(&import_result.action_taken)
                .bind(&import_result.fail_reason)
                .bind(&order_id_opt)
                .bind(if is_retry { 1_i64 } else { 0_i64 })
                .bind(&original_batch_item_id)
                .execute(&mut *tx)
                .await?;

                if import_result.result == "success" {
                    success_count += 1;
                } else {
                    fail_count += 1;
                    if let Some(order_id) = order_id_opt.clone() {
                        let failure_id = new_uuid();
                        sqlx::query(
                            "INSERT INTO failure_records (
                                id, order_id, batch_item_id, failure_type, failure_reason, failure_detail, operator_id
                            ) VALUES (?, ?, ?, ?, ?, ?, ?)",
                        )
                        .bind(&failure_id)
                        .bind(&order_id)
                        .bind(&item_id)
                        .bind("import_error")
                        .bind(import_result.fail_reason.clone().unwrap_or_default())
                        .bind::<Option<String>>(None)
                        .bind(user_id)
                        .execute(&mut *tx)
                        .await?;
                    }
                }
                results.push(import_result);
            }
            Err(e) => {
                fail_count += 1;
                let fail_reason = e.to_string();
                let item_id = new_uuid();
                sqlx::query(
                    "INSERT INTO import_batch_items (
                        id, batch_id, row_index, order_no, patent_no, patent_name, result, action_taken, fail_reason, is_retry, original_batch_item_id
                    ) VALUES (?, ?, ?, ?, ?, ?, 'fail', 'skip', ?, ?, ?)",
                )
                .bind(&item_id)
                .bind(&batch_id)
                .bind(row_index)
                .bind(&row.order_no)
                .bind(&row.patent_no)
                .bind(&row.patent_name)
                .bind(&fail_reason)
                .bind(if is_retry { 1_i64 } else { 0_i64 })
                .bind(&original_batch_item_id)
                .execute(&mut *tx)
                .await?;
                results.push(ImportResultRow {
                    row_index,
                    order_no: row.order_no.clone(),
                    result: "fail".to_string(),
                    action_taken: Some("skip".to_string()),
                    fail_reason: Some(fail_reason),
                    order_id: None,
                });
            }
        }
    }

    sqlx::query("UPDATE import_batches SET success_count = ?, fail_count = ? WHERE id = ?")
        .bind(success_count)
        .bind(fail_count)
        .bind(&batch_id)
        .execute(&mut *tx)
        .await?;

    tx.commit().await?;
    Ok(BatchImportResponse {
        batch_id,
        batch_no,
        results,
    })
}

async fn process_import_row(
    tx: &mut sqlx::Transaction<'_, sqlx::Sqlite>,
    user_id: &str,
    batch_id: &str,
    row_index: i64,
    row: &ImportOrderRow,
    mode: &str,
) -> Result<(ImportResultRow, Option<String>), AppError> {
    let existing: Option<(String, String)> = sqlx::query_as(
        "SELECT id, status FROM annual_fee_orders WHERE order_no = ?",
    )
    .bind(&row.order_no)
    .fetch_optional(&mut **tx)
    .await?;

    let due_date = NaiveDate::parse_from_str(&row.due_date, "%Y-%m-%d")
        .map_err(|_| AppError::BadRequest("到期日期格式错误".to_string()))?;
    let pay_date = match &row.pay_date {
        Some(d) => Some(
            NaiveDate::parse_from_str(d, "%Y-%m-%d")
                .map_err(|_| AppError::BadRequest("缴费日期格式错误".to_string()))?,
        ),
        None => None,
    };
    let evidence_count = if row.voucher_no.is_some() { 1 } else { 0 };

    let (result, action, order_id, fail_reason) = match (existing, mode) {
        (Some((id, _status)), "conflict_check") => {
            (
                "conflict",
                "conflict",
                Some(id),
                Some(format!("单号已存在，检测到冲突")),
            )
        }
        (Some((id, _)), "overwrite") => {
            sqlx::query(
                "UPDATE annual_fee_orders SET
                    patent_no = ?, patent_name = ?, applicant = ?, fee_year = ?, fee_amount = ?,
                    due_date = ?, pay_date = ?, pay_amount = ?, voucher_no = ?, scenario = ?,
                    evidence_count = ?, updated_at = CURRENT_TIMESTAMP, import_batch_id = ?
                WHERE id = ?",
            )
            .bind(&row.patent_no)
            .bind(&row.patent_name)
            .bind(&row.applicant)
            .bind(row.fee_year)
            .bind(row.fee_amount)
            .bind(due_date)
            .bind(pay_date)
            .bind(row.pay_amount)
            .bind(&row.voucher_no)
            .bind(&row.scenario)
            .bind(evidence_count)
            .bind(batch_id)
            .bind(&id)
            .execute(&mut **tx)
            .await?;

            let trace_id = new_uuid();
            sqlx::query(
                "INSERT INTO processing_traces (
                    id, order_id, operator_id, action, old_status, new_status, opinion, handler_name
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(&trace_id)
            .bind(&id)
            .bind(user_id)
            .bind("import")
            .bind::<Option<String>>(None)
            .bind::<Option<String>>(None)
            .bind(Some("批量导入覆盖更新"))
            .bind::<Option<String>>(None)
            .execute(&mut **tx)
            .await?;

            ("success", "update", Some(id), None)
        }
        (Some((id, _)), "add") => {
            (
                "fail",
                "skip",
                Some(id),
                Some(format!("订单号已存在，add模式跳过")),
            )
        }
        (None, _) => {
            let order_id = new_uuid();
            sqlx::query(
                "INSERT INTO annual_fee_orders (
                    id, order_no, patent_no, patent_name, applicant, fee_year, fee_amount,
                    due_date, pay_date, pay_amount, voucher_no, status, scenario, evidence_count,
                    created_by, import_batch_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(&order_id)
            .bind(&row.order_no)
            .bind(&row.patent_no)
            .bind(&row.patent_name)
            .bind(&row.applicant)
            .bind(row.fee_year)
            .bind(row.fee_amount)
            .bind(due_date)
            .bind(pay_date)
            .bind(row.pay_amount)
            .bind(&row.voucher_no)
            .bind("pending_signoff")
            .bind(&row.scenario)
            .bind(evidence_count)
            .bind(user_id)
            .bind(batch_id)
            .execute(&mut **tx)
            .await?;

            let trace_id = new_uuid();
            sqlx::query(
                "INSERT INTO processing_traces (
                    id, order_id, operator_id, action, old_status, new_status, opinion, handler_name
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(&trace_id)
            .bind(&order_id)
            .bind(user_id)
            .bind("import")
            .bind::<Option<String>>(None)
            .bind(Some("pending_signoff"))
            .bind(Some("批量导入创建"))
            .bind::<Option<String>>(None)
            .execute(&mut **tx)
            .await?;

            ("success", "insert", Some(order_id), None)
        }
        (Some((id, _)), _) => {
            (
                "fail",
                "skip",
                Some(id),
                Some(format!("不支持的导入模式或未知错误")),
            )
        }
    };

    Ok((
        ImportResultRow {
            row_index,
            order_no: row.order_no.clone(),
            result: result.to_string(),
            action_taken: Some(action.to_string()),
            fail_reason,
            order_id: order_id.clone(),
        },
        order_id,
    ))
}

pub async fn signoff_order(
    pool: &SqlitePool,
    order_id: &str,
    user_id: &str,
    opinion: &str,
    audit_note: Option<&str>,
) -> Result<(), AppError> {
    let order = sqlx::query_as::<_, AnnualFeeOrder>("SELECT * FROM annual_fee_orders WHERE id = ?")
        .bind(order_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("订单 {} 不存在", order_id)))?;

    if order.status != "pending_signoff" {
        return Err(AppError::BadRequest(format!(
            "当前状态 {} 不能执行签核",
            order.status
        )));
    }

    let user = get_user_by_id(pool, user_id).await?;
    let handler_name = user.as_ref().map(|u| u.real_name.clone());

    let mut tx = pool.begin().await?;

    sqlx::query(
        "UPDATE annual_fee_orders SET status = 'signoff_completed', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    )
    .bind(order_id)
    .execute(&mut *tx)
    .await?;

    let trace_id = new_uuid();
    sqlx::query(
        "INSERT INTO processing_traces (
            id, order_id, operator_id, action, old_status, new_status, opinion, audit_note, handler_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&trace_id)
    .bind(order_id)
    .bind(user_id)
    .bind("signoff")
    .bind(Some("pending_signoff"))
    .bind(Some("signoff_completed"))
    .bind(Some(opinion))
    .bind(audit_note)
    .bind(handler_name)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(())
}

pub async fn return_correction(
    pool: &SqlitePool,
    order_id: &str,
    user_id: &str,
    reason: &str,
    deadline: NaiveDate,
    opinion: &str,
) -> Result<(), AppError> {
    let order = sqlx::query_as::<_, AnnualFeeOrder>("SELECT * FROM annual_fee_orders WHERE id = ?")
        .bind(order_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("订单 {} 不存在", order_id)))?;

    if order.status != "pending_signoff" {
        return Err(AppError::BadRequest(format!(
            "当前状态 {} 不能执行退回",
            order.status
        )));
    }

    let user = get_user_by_id(pool, user_id).await?;
    let handler_name = user.as_ref().map(|u| u.real_name.clone());

    let mut tx = pool.begin().await?;

    sqlx::query(
        "UPDATE annual_fee_orders SET status = 'exception_return', latest_exception_note = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    )
    .bind(reason)
    .bind(order_id)
    .execute(&mut *tx)
    .await?;

    let trace_id = new_uuid();
    sqlx::query(
        "INSERT INTO processing_traces (
            id, order_id, operator_id, action, old_status, new_status, opinion, audit_note, handler_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&trace_id)
    .bind(order_id)
    .bind(user_id)
    .bind("return")
    .bind(Some("pending_signoff"))
    .bind(Some("exception_return"))
    .bind(Some(opinion))
    .bind(Some(reason))
    .bind(handler_name)
    .execute(&mut *tx)
    .await?;

    let correction_id = new_uuid();
    sqlx::query(
        "INSERT INTO correction_records (
            id, order_id, trace_id, correction_reason, correction_deadline, status
        ) VALUES (?, ?, ?, ?, ?, 'pending')",
    )
    .bind(&correction_id)
    .bind(order_id)
    .bind(&trace_id)
    .bind(reason)
    .bind(deadline)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(())
}

pub async fn submit_correction(
    pool: &SqlitePool,
    order_id: &str,
    correction_id: &str,
    user_id: &str,
    content: &str,
    voucher_no: Option<&str>,
    pay_date: Option<NaiveDate>,
    pay_amount: Option<f64>,
) -> Result<(), AppError> {
    let order = sqlx::query_as::<_, AnnualFeeOrder>("SELECT * FROM annual_fee_orders WHERE id = ?")
        .bind(order_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("订单 {} 不存在", order_id)))?;

    if order.status != "exception_return" {
        return Err(AppError::BadRequest(format!(
            "当前状态 {} 不能提交补正",
            order.status
        )));
    }

    let correction: Option<CorrectionRecord> =
        sqlx::query_as("SELECT * FROM correction_records WHERE id = ? AND order_id = ?")
            .bind(correction_id)
            .bind(order_id)
            .fetch_optional(pool)
            .await?;
    let correction = correction.ok_or_else(|| {
        AppError::NotFound(format!("补正记录 {} 不存在", correction_id))
    })?;
    if correction.status != "pending" {
        return Err(AppError::BadRequest("该补正记录已处理".to_string()));
    }

    let user = get_user_by_id(pool, user_id).await?;
    let handler_name = user.as_ref().map(|u| u.real_name.clone());
    let evidence_count = if voucher_no.is_some() { 2 } else { 1 };

    let mut tx = pool.begin().await?;

    sqlx::query(
        "UPDATE annual_fee_orders SET
            status = 'pending_signoff',
            voucher_no = COALESCE(?, voucher_no),
            pay_date = COALESCE(?, pay_date),
            pay_amount = COALESCE(?, pay_amount),
            evidence_count = ?,
            latest_exception_note = NULL,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?",
    )
    .bind(voucher_no)
    .bind(pay_date)
    .bind(pay_amount)
    .bind(evidence_count)
    .bind(order_id)
    .execute(&mut *tx)
    .await?;

    let trace_id = new_uuid();
    sqlx::query(
        "INSERT INTO processing_traces (
            id, order_id, operator_id, action, old_status, new_status, opinion, audit_note, handler_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&trace_id)
    .bind(order_id)
    .bind(user_id)
    .bind("correct")
    .bind(Some("exception_return"))
    .bind(Some("pending_signoff"))
    .bind(Some(content))
    .bind(Some(content))
    .bind(handler_name)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        "UPDATE correction_records SET
            corrector_id = ?,
            corrected_at = CURRENT_TIMESTAMP,
            correction_content = ?,
            status = 'completed'
        WHERE id = ?",
    )
    .bind(user_id)
    .bind(content)
    .bind(correction_id)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(())
}

pub async fn review_order(
    pool: &SqlitePool,
    order_id: &str,
    user_id: &str,
    opinion: &str,
    result: &str,
) -> Result<(), AppError> {
    if !["pass", "reject", "archive"].contains(&result) {
        return Err(AppError::BadRequest(format!(
            "不支持的复核结果: {}",
            result
        )));
    }

    let order = sqlx::query_as::<_, AnnualFeeOrder>("SELECT * FROM annual_fee_orders WHERE id = ?")
        .bind(order_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("订单 {} 不存在", order_id)))?;

    if order.status != "signoff_completed" {
        return Err(AppError::BadRequest(format!(
            "当前状态 {} 不能执行复核",
            order.status
        )));
    }

    let user = get_user_by_id(pool, user_id).await?;
    let handler_name = user.as_ref().map(|u| u.real_name.clone());

    let action = if result == "archive" || result == "pass" {
        "review"
    } else {
        "reject"
    };
    let archived = if result == "archive" { 1_i64 } else { 0_i64 };
    let archived_at = if result == "archive" {
        Some(Utc::now())
    } else {
        None
    };

    let mut tx = pool.begin().await?;

    if result == "reject" {
        sqlx::query(
            "UPDATE annual_fee_orders SET status = 'pending_signoff', latest_exception_note = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        )
        .bind(opinion)
        .bind(order_id)
        .execute(&mut *tx)
        .await?;
    }

    let trace_id = new_uuid();
    sqlx::query(
        "INSERT INTO processing_traces (
            id, order_id, operator_id, action, old_status, new_status, opinion, audit_note, handler_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&trace_id)
    .bind(order_id)
    .bind(user_id)
    .bind(action)
    .bind(Some(order.status.clone()))
    .bind(if result == "reject" {
        Some("pending_signoff".to_string())
    } else {
        Some(order.status.clone())
    })
    .bind(Some(opinion))
    .bind(Some(opinion))
    .bind(handler_name)
    .execute(&mut *tx)
    .await?;

    let review_id = new_uuid();
    sqlx::query(
        "INSERT INTO review_records (
            id, order_id, trace_id, reviewer_id, review_opinion, review_result, archived, archived_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&review_id)
    .bind(order_id)
    .bind(&trace_id)
    .bind(user_id)
    .bind(opinion)
    .bind(result)
    .bind(archived)
    .bind(archived_at)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(())
}

fn format_datetime(dt: Option<DateTime<Utc>>) -> String {
    match dt {
        Some(d) => d.to_rfc3339_opts(SecondsFormat::Secs, false),
        None => String::new(),
    }
}

fn format_naive_date(d: NaiveDate) -> String {
    d.format("%Y-%m-%d").to_string()
}

pub async fn get_side_summary(pool: &SqlitePool) -> Result<SideSummaryFlat, AppError> {
    let today = Utc::now().date_naive();
    let seven_days_later = today + Duration::days(7);
    let month_start = today.format("%Y-%m-01").to_string();

    let reminder_count: (i64,) = sqlx::query_as(
        "SELECT COUNT(*) FROM annual_fee_orders WHERE status = 'pending_signoff' AND due_date <= ?",
    )
    .bind(seven_days_later)
    .fetch_one(pool)
    .await?;

    let confirm_count: (i64,) = sqlx::query_as(
        "SELECT COUNT(*) FROM annual_fee_orders WHERE status = 'pending_signoff' AND (evidence_count IS NULL OR evidence_count = 0)",
    )
    .fetch_one(pool)
    .await?;

    let writeback_count: (i64,) = sqlx::query_as(
        "SELECT COUNT(*) FROM annual_fee_orders WHERE status = 'signoff_completed' AND (voucher_no IS NULL OR voucher_no = '')",
    )
    .fetch_one(pool)
    .await?;

    let my_todo = reminder_count.0;

    let month_processed: (i64,) = sqlx::query_as(
        "SELECT COUNT(*) FROM annual_fee_orders WHERE status = 'signoff_completed' AND updated_at >= ?",
    )
    .bind(month_start)
    .fetch_one(pool)
    .await?;

    let exception_status: (i64,) = sqlx::query_as(
        "SELECT COUNT(*) FROM annual_fee_orders WHERE status = 'exception_return'",
    )
    .fetch_one(pool)
    .await?;

    let exception_scenario: (i64,) = sqlx::query_as(
        "SELECT COUNT(*) FROM annual_fee_orders WHERE scenario IN ('missing_evidence', 'status_conflict')",
    )
    .fetch_one(pool)
    .await?;

    let exception_count = exception_status.0 + exception_scenario.0;

    let total: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM annual_fee_orders")
        .fetch_one(pool)
        .await?;
    let completed: (i64,) =
        sqlx::query_as("SELECT COUNT(*) FROM annual_fee_orders WHERE status = 'signoff_completed'")
            .fetch_one(pool)
            .await?;

    let completion_rate = if total.0 > 0 {
        ((completed.0 as f64 / total.0 as f64) * 1000.0).round() / 10.0
    } else {
        0.0
    };

    Ok(SideSummaryFlat {
        my_todo,
        month_processed: month_processed.0,
        exception_count,
        completion_rate,
        reminder_count: reminder_count.0,
        confirm_count: confirm_count.0,
        writeback_count: writeback_count.0,
    })
}

pub async fn get_failure_records(
    pool: &SqlitePool,
    order_id: &str,
) -> Result<Vec<FailureRecord>, AppError> {
    let records = sqlx::query_as::<_, FailureRecord>(
        "SELECT * FROM failure_records WHERE order_id = ? ORDER BY created_at DESC",
    )
    .bind(order_id)
    .fetch_all(pool)
    .await?;
    Ok(records)
}

pub async fn get_batch_items(
    pool: &SqlitePool,
    batch_id: &str,
) -> Result<Vec<ImportBatchItem>, AppError> {
    let items = sqlx::query_as::<_, ImportBatchItem>(
        "SELECT * FROM import_batch_items WHERE batch_id = ? ORDER BY row_index ASC",
    )
    .bind(batch_id)
    .fetch_all(pool)
    .await?;
    Ok(items)
}

pub async fn get_order_traces(
    pool: &SqlitePool,
    order_id: &str,
) -> Result<Vec<ProcessingTrace>, AppError> {
    let traces = sqlx::query_as::<_, ProcessingTrace>(
        "SELECT * FROM processing_traces WHERE order_id = ? ORDER BY created_at ASC",
    )
    .bind(order_id)
    .fetch_all(pool)
    .await?;
    Ok(traces)
}

pub async fn get_batch(pool: &SqlitePool, batch_id: &str) -> Result<Option<ImportBatch>, AppError> {
    let batch = sqlx::query_as::<_, ImportBatch>("SELECT * FROM import_batches WHERE id = ?")
        .bind(batch_id)
        .fetch_optional(pool)
        .await?;
    Ok(batch)
}
