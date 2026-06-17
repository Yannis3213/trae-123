use crate::db::DbPool;
use crate::models::*;
use anyhow::{Result, anyhow};
use chrono::Local;

pub fn check_action_permission(operator_role: &str, action: &str, order_status: &str) -> Result<()> {
    match (operator_role, action, order_status) {
        ("service_advisor", "create", _) => Ok(()),
        ("service_advisor", "update", "pending") | ("service_advisor", "update", "approved") => Ok(()),
        ("service_advisor", "submit", "pending") => Ok(()),
        ("service_advisor", "correct", "pending") | ("service_advisor", "correct", "approved") => Ok(()),
        ("service_advisor", "upload_process", "pending") | ("service_advisor", "upload_process", "approved") => Ok(()),
        ("service_advisor", "upload_satisfaction", "pending") | ("service_advisor", "upload_satisfaction", "approved") => Ok(()),
        ("service_advisor", "upload_package", "pending") | ("service_advisor", "upload_package", "approved") => Ok(()),

        ("technician", "verify_pass", "pending") => Ok(()),
        ("technician", "verify_reject", "pending") => Ok(()),
        ("technician", "upload_process", "pending") | ("technician", "upload_process", "approved") => Ok(()),
        ("technician", "upload_package", "pending") | ("technician", "upload_package", "approved") => Ok(()),

        ("aftersales_manager", "approve_pass", "approved") => Ok(()),
        ("aftersales_manager", "approve_reject", "approved") => Ok(()),
        ("aftersales_manager", "upload_process", "pending") | ("aftersales_manager", "upload_process", "approved") => Ok(()),
        ("aftersales_manager", "upload_package", "pending") | ("aftersales_manager", "upload_package", "approved") => Ok(()),
        ("aftersales_manager", "upload_satisfaction", "approved") | ("aftersales_manager", "upload_satisfaction", "synced") => Ok(()),

        _ => Err(anyhow!(
            "权限不足：角色({})在状态({})下不允许执行操作({})",
            operator_role, order_status, action
        )),
    }
}

pub async fn get_orders(
    pool: &DbPool,
    status: Option<&str>,
    search: Option<&str>,
    page: i64,
    page_size: i64,
) -> Result<PaginatedResponse<ServiceOrder>> {
    let offset = (page - 1) * page_size;

    let mut query = String::from("SELECT * FROM service_orders WHERE 1=1");
    let mut count_query = String::from("SELECT COUNT(*) FROM service_orders WHERE 1=1");
    let mut params: Vec<String> = Vec::new();

    if let Some(s) = status {
        if !s.is_empty() {
            query.push_str(" AND status = ?");
            count_query.push_str(" AND status = ?");
            params.push(s.to_string());
        }
    }

    if let Some(s) = search {
        if !s.is_empty() {
            let like = format!("%{}%", s);
            query.push_str(" AND (order_no LIKE ? OR plate_number LIKE ? OR owner_name LIKE ?)");
            count_query.push_str(" AND (order_no LIKE ? OR plate_number LIKE ? OR owner_name LIKE ?)");
            params.push(like.clone());
            params.push(like.clone());
            params.push(like);
        }
    }

    query.push_str(" ORDER BY created_at DESC LIMIT ? OFFSET ?");

    let mut query_builder = sqlx::query_as::<_, ServiceOrder>(&query);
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

pub async fn get_order_by_id(pool: &DbPool, id: i64) -> Result<Option<ServiceOrder>> {
    let order = sqlx::query_as::<_, ServiceOrder>(
        "SELECT * FROM service_orders WHERE id = ?"
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;
    Ok(order)
}

pub async fn get_order_detail(pool: &DbPool, id: i64) -> Result<Option<ServiceOrderDetail>> {
    let order = get_order_by_id(pool, id).await?;
    if order.is_none() {
        return Ok(None);
    }
    let order = order.unwrap();

    let attachments = sqlx::query_as::<_, Attachment>(
        "SELECT * FROM attachments WHERE order_id = ? ORDER BY created_at DESC"
    )
    .bind(id)
    .fetch_all(pool)
    .await?;

    let process_records = sqlx::query_as::<_, ProcessRecord>(
        "SELECT * FROM process_records WHERE order_id = ? ORDER BY created_at DESC"
    )
    .bind(id)
    .fetch_all(pool)
    .await?;

    let audit_notes = sqlx::query_as::<_, AuditNote>(
        "SELECT * FROM audit_notes WHERE order_id = ? ORDER BY created_at DESC"
    )
    .bind(id)
    .fetch_all(pool)
    .await?;

    let exception_reasons = sqlx::query_as::<_, ExceptionReason>(
        "SELECT * FROM exception_reasons WHERE order_id = ? ORDER BY created_at DESC"
    )
    .bind(id)
    .fetch_all(pool)
    .await?;

    Ok(Some(ServiceOrderDetail {
        order,
        attachments,
        process_records,
        audit_notes,
        exception_reasons,
    }))
}

pub async fn create_order(pool: &DbPool, data: OrderCreate, created_by: i64, created_by_name: &str, operator_role: &str) -> Result<ServiceOrder> {
    if let Err(e) = check_action_permission(operator_role, "create", "pending") {
        let _ = add_record(pool, 0, "permission_denied", None, None, created_by_name, operator_role, Some(&e.to_string())).await;
        return Err(e);
    }
    let order_no = if let Some(no) = data.order_no {
        no
    } else {
        generate_order_no()
    };

    let existing = sqlx::query_as::<_, ServiceOrder>(
        "SELECT * FROM service_orders WHERE order_no = ?"
    )
    .bind(&order_no)
    .fetch_optional(pool)
    .await?;

    if existing.is_some() {
        return Err(anyhow!("服务单号已存在"));
    }

    let source = data.source.unwrap_or_else(|| "manual".to_string());

    let result = sqlx::query(
        r#"INSERT INTO service_orders
           (order_no, plate_number, owner_name, owner_phone, vehicle_model, mileage,
            service_type, package_name, status, service_date, created_by, source,
            reminder_sent, package_verified, satisfaction_followed)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?)"#
    )
    .bind(&order_no)
    .bind(&data.plate_number)
    .bind(&data.owner_name)
    .bind(&data.owner_phone)
    .bind(data.vehicle_model.unwrap_or_default())
    .bind(data.mileage.unwrap_or_default())
    .bind(data.service_type.unwrap_or_default())
    .bind(data.package_name.unwrap_or_default())
    .bind(&data.service_date)
    .bind(created_by)
    .bind(&source)
    .bind(if data.reminder_sent.unwrap_or(false) { 1 } else { 0 })
    .bind(if data.package_verified.unwrap_or(false) { 1 } else { 0 })
    .bind(if data.satisfaction_followed.unwrap_or(false) { 1 } else { 0 })
    .execute(pool)
    .await?;

    let id = result.last_insert_rowid();

    add_record(pool, id, "create", None, Some("pending"), created_by_name, operator_role, Some("新建保养服务单")).await?;

    let order = get_order_by_id(pool, id).await?;
    order.ok_or_else(|| anyhow!("创建失败"))
}

pub async fn update_order(pool: &DbPool, id: i64, data: OrderUpdate, operator: &str, operator_role: &str) -> Result<ServiceOrder> {
    let order = get_order_by_id(pool, id).await?;
    if order.is_none() {
        return Err(anyhow!("服务单不存在"));
    }
    let order = order.unwrap();

    if let Err(e) = check_action_permission(operator_role, "update", &order.status) {
        let _ = add_record(pool, id, "permission_denied", Some(&order.status), None, operator, operator_role, Some(&e.to_string())).await;
        return Err(e);
    }

    sqlx::query(
        r#"UPDATE service_orders SET
           plate_number = COALESCE(?, plate_number),
           owner_name = COALESCE(?, owner_name),
           owner_phone = COALESCE(?, owner_phone),
           vehicle_model = COALESCE(?, vehicle_model),
           mileage = COALESCE(?, mileage),
           service_type = COALESCE(?, service_type),
           package_name = COALESCE(?, package_name),
           service_date = COALESCE(?, service_date),
           updated_at = CURRENT_TIMESTAMP
           WHERE id = ?"#
    )
    .bind(data.plate_number)
    .bind(data.owner_name)
    .bind(data.owner_phone)
    .bind(data.vehicle_model)
    .bind(data.mileage)
    .bind(data.service_type)
    .bind(data.package_name)
    .bind(data.service_date)
    .bind(id)
    .execute(pool)
    .await?;

    add_record(pool, id, "update", None, None, operator, operator_role, Some("编辑服务单信息")).await?;

    let updated = get_order_by_id(pool, id).await?;
    updated.ok_or_else(|| anyhow!("更新失败"))
}

pub async fn submit_order(pool: &DbPool, id: i64, operator: &str, operator_role: &str, remark: Option<&str>) -> Result<ServiceOrder> {
    let order = get_order_by_id(pool, id).await?;
    if order.is_none() {
        return Err(anyhow!("服务单不存在"));
    }
    let order = order.unwrap();

    if let Err(e) = check_action_permission(operator_role, "submit", &order.status) {
        let _ = add_record(pool, id, "permission_denied", Some(&order.status), None, operator, operator_role, Some(&e.to_string())).await;
        return Err(e);
    }

    if order.status != "pending" {
        return Err(anyhow!("只有待审核状态的服务单可以提交"));
    }

    add_record(pool, id, "submit", Some(&order.status), Some("pending"), operator, operator_role, remark).await?;

    let updated = get_order_by_id(pool, id).await?;
    updated.ok_or_else(|| anyhow!("提交失败"))
}

pub async fn verify_pass(pool: &DbPool, id: i64, operator: &str, operator_role: &str, remark: Option<&str>) -> Result<ServiceOrder> {
    let order = get_order_by_id(pool, id).await?;
    if order.is_none() {
        return Err(anyhow!("服务单不存在"));
    }
    let order = order.unwrap();

    if let Err(e) = check_action_permission(operator_role, "verify_pass", &order.status) {
        let _ = add_record(pool, id, "permission_denied", Some(&order.status), None, operator, operator_role, Some(&e.to_string())).await;
        return Err(e);
    }

    if order.status != "pending" {
        return Err(anyhow!("只有待审核状态的服务单可以核验"));
    }

    sqlx::query(
        "UPDATE service_orders SET status = 'approved', updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    )
    .bind(id)
    .execute(pool)
    .await?;

    add_record(pool, id, "verify_pass", Some("pending"), Some("approved"), operator, operator_role, remark).await?;

    let updated = get_order_by_id(pool, id).await?;
    updated.ok_or_else(|| anyhow!("核验失败"))
}

pub async fn verify_reject(pool: &DbPool, id: i64, reject_reason: &str, operator: &str, operator_role: &str, remark: Option<&str>) -> Result<ServiceOrder> {
    let order = get_order_by_id(pool, id).await?;
    if order.is_none() {
        return Err(anyhow!("服务单不存在"));
    }
    let order = order.unwrap();

    if let Err(e) = check_action_permission(operator_role, "verify_reject", &order.status) {
        let _ = add_record(pool, id, "permission_denied", Some(&order.status), None, operator, operator_role, Some(&e.to_string())).await;
        return Err(e);
    }

    if order.status != "pending" {
        return Err(anyhow!("只有待审核状态的服务单可以核验"));
    }

    sqlx::query(
        r#"INSERT INTO exception_reasons (order_id, reason, type, reporter, reporter_role) VALUES (?, ?, 'verify_reject', ?, ?)"#
    )
    .bind(id)
    .bind(reject_reason)
    .bind(operator)
    .bind(operator_role)
    .execute(pool)
    .await?;

    add_record(pool, id, "verify_reject", Some("pending"), Some("pending"), operator, operator_role, Some(reject_reason)).await?;

    let updated = get_order_by_id(pool, id).await?;
    updated.ok_or_else(|| anyhow!("核验失败"))
}

pub async fn approve_pass(pool: &DbPool, id: i64, operator: &str, operator_role: &str, remark: Option<&str>) -> Result<ServiceOrder> {
    let order = get_order_by_id(pool, id).await?;
    if order.is_none() {
        return Err(anyhow!("服务单不存在"));
    }
    let order = order.unwrap();

    if let Err(e) = check_action_permission(operator_role, "approve_pass", &order.status) {
        let _ = add_record(pool, id, "permission_denied", Some(&order.status), None, operator, operator_role, Some(&e.to_string())).await;
        return Err(e);
    }

    if order.status != "approved" {
        return Err(anyhow!("只有审核通过状态的服务单可以复核"));
    }

    // 复核通过前检查是否有满意回访证据
    let sat_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM attachments WHERE order_id = ? AND type = 'satisfaction'"
    )
    .bind(id)
    .fetch_one(pool)
    .await?;

    if sat_count == 0 {
        return Err(anyhow!("复核通过前需上传满意回访证据"));
    }

    sqlx::query(
        "UPDATE service_orders SET status = 'synced', satisfaction_followed = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    )
    .bind(id)
    .execute(pool)
    .await?;

    add_record(pool, id, "approve_pass", Some("approved"), Some("synced"), operator, operator_role, remark).await?;

    let updated = get_order_by_id(pool, id).await?;
    updated.ok_or_else(|| anyhow!("复核失败"))
}

pub async fn approve_reject(pool: &DbPool, id: i64, reject_reason: &str, operator: &str, operator_role: &str, remark: Option<&str>) -> Result<ServiceOrder> {
    let order = get_order_by_id(pool, id).await?;
    if order.is_none() {
        return Err(anyhow!("服务单不存在"));
    }
    let order = order.unwrap();

    if let Err(e) = check_action_permission(operator_role, "approve_reject", &order.status) {
        let _ = add_record(pool, id, "permission_denied", Some(&order.status), None, operator, operator_role, Some(&e.to_string())).await;
        return Err(e);
    }

    if order.status != "approved" {
        return Err(anyhow!("只有审核通过状态的服务单可以复核"));
    }

    sqlx::query(
        r#"INSERT INTO exception_reasons (order_id, reason, type, reporter, reporter_role) VALUES (?, ?, 'approve_reject', ?, ?)"#
    )
    .bind(id)
    .bind(reject_reason)
    .bind(operator)
    .bind(operator_role)
    .execute(pool)
    .await?;

    add_record(pool, id, "approve_reject", Some("approved"), Some("approved"), operator, operator_role, Some(reject_reason)).await?;

    let updated = get_order_by_id(pool, id).await?;
    updated.ok_or_else(|| anyhow!("复核失败"))
}

pub async fn correct_order(pool: &DbPool, id: i64, correct_content: &str, operator: &str, operator_role: &str, remark: Option<&str>) -> Result<ServiceOrder> {
    let order = get_order_by_id(pool, id).await?;
    if order.is_none() {
        return Err(anyhow!("服务单不存在"));
    }
    let order = order.unwrap();

    if let Err(e) = check_action_permission(operator_role, "correct", &order.status) {
        let _ = add_record(pool, id, "permission_denied", Some(&order.status), None, operator, operator_role, Some(&e.to_string())).await;
        return Err(e);
    }

    add_record(pool, id, "correct", Some(&order.status), Some(&order.status), operator, operator_role, Some(correct_content)).await?;

    let updated = get_order_by_id(pool, id).await?;
    updated.ok_or_else(|| anyhow!("补正失败"))
}

pub async fn batch_action(
    pool: &DbPool,
    ids: &[i64],
    action: &str,
    operator: &str,
    operator_role: &str,
    remark: Option<&str>,
) -> Result<BatchActionResult> {
    let action_perm = match action {
        "verify-pass" => "verify_pass",
        "approve-pass" => "approve_pass",
        _ => return Err(anyhow!("不支持的操作")),
    };

    let mut success_count = 0;
    let mut fail_count = 0;
    let mut failures = Vec::new();

    for &id in ids {
        let result = async {
            let order = get_order_by_id(pool, id).await?
                .ok_or_else(|| anyhow!("服务单不存在"))?;

            if let Err(e) = check_action_permission(operator_role, action_perm, &order.status) {
                let _ = add_record(pool, id, "permission_denied", Some(&order.status), None, operator, operator_role, Some(&e.to_string())).await;
                return Err(e);
            }

            match action {
                "verify-pass" => verify_pass(pool, id, operator, operator_role, remark).await,
                "approve-pass" => approve_pass(pool, id, operator, operator_role, remark).await,
                _ => Err(anyhow!("不支持的操作")),
            }
        }.await;

        match result {
            Ok(_) => success_count += 1,
            Err(e) => {
                fail_count += 1;
                failures.push(BatchFailure {
                    id,
                    reason: e.to_string(),
                });
            }
        }
    }

    Ok(BatchActionResult {
        success_count,
        fail_count,
        failures,
    })
}

pub async fn add_record(
    pool: &DbPool,
    order_id: i64,
    action: &str,
    from_status: Option<&str>,
    to_status: Option<&str>,
    operator: &str,
    operator_role: &str,
    remark: Option<&str>,
) -> Result<()> {
    sqlx::query(
        r#"INSERT INTO process_records 
           (order_id, action, from_status, to_status, operator, operator_role, remark)
           VALUES (?, ?, ?, ?, ?, ?, ?)"#
    )
    .bind(order_id)
    .bind(action)
    .bind(from_status)
    .bind(to_status)
    .bind(operator)
    .bind(operator_role)
    .bind(remark)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn get_records(pool: &DbPool, order_id: i64) -> Result<Vec<ProcessRecord>> {
    let records = sqlx::query_as::<_, ProcessRecord>(
        "SELECT * FROM process_records WHERE order_id = ? ORDER BY created_at DESC"
    )
    .bind(order_id)
    .fetch_all(pool)
    .await?;
    Ok(records)
}

pub async fn get_audit_notes(pool: &DbPool, order_id: i64) -> Result<Vec<AuditNote>> {
    let notes = sqlx::query_as::<_, AuditNote>(
        "SELECT * FROM audit_notes WHERE order_id = ? ORDER BY created_at DESC"
    )
    .bind(order_id)
    .fetch_all(pool)
    .await?;
    Ok(notes)
}

pub async fn add_audit_note(pool: &DbPool, order_id: i64, content: &str, author: &str, author_role: &str) -> Result<AuditNote> {
    let result = sqlx::query(
        "INSERT INTO audit_notes (order_id, content, author, author_role) VALUES (?, ?, ?, ?)"
    )
    .bind(order_id)
    .bind(content)
    .bind(author)
    .bind(author_role)
    .execute(pool)
    .await?;

    let id = result.last_insert_rowid();
    let note = sqlx::query_as::<_, AuditNote>(
        "SELECT * FROM audit_notes WHERE id = ?"
    )
    .bind(id)
    .fetch_one(pool)
    .await?;

    Ok(note)
}

pub async fn get_attachments(pool: &DbPool, order_id: i64) -> Result<Vec<Attachment>> {
    let attachments = sqlx::query_as::<_, Attachment>(
        "SELECT * FROM attachments WHERE order_id = ? ORDER BY created_at DESC"
    )
    .bind(order_id)
    .fetch_all(pool)
    .await?;
    Ok(attachments)
}

pub async fn add_attachment(
    pool: &DbPool,
    order_id: i64,
    type_: &str,
    name: &str,
    file_path: &str,
    file_size: &str,
    uploader: &str,
    uploader_role: &str,
) -> Result<Attachment> {
    let result = sqlx::query(
        r#"INSERT INTO attachments (order_id, type, name, file_path, file_size, uploader, uploader_role)
           VALUES (?, ?, ?, ?, ?, ?, ?)"#
    )
    .bind(order_id)
    .bind(type_)
    .bind(name)
    .bind(file_path)
    .bind(file_size)
    .bind(uploader)
    .bind(uploader_role)
    .execute(pool)
    .await?;

    let id = result.last_insert_rowid();
    let att = sqlx::query_as::<_, Attachment>(
        "SELECT * FROM attachments WHERE id = ?"
    )
    .bind(id)
    .fetch_one(pool)
    .await?;

    Ok(att)
}

pub async fn delete_attachment(pool: &DbPool, id: i64) -> Result<bool> {
    let result = sqlx::query("DELETE FROM attachments WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

pub async fn upload_attachment(
    pool: &DbPool,
    order_id: i64,
    type_: &str,
    file_name: &str,
    file_size: i64,
    file_content: &[u8],
    uploader: &str,
    operator_role: &str,
    remark: Option<&str>,
) -> Result<Attachment> {
    let valid_types = ["process", "satisfaction", "package"];
    if !valid_types.contains(&type_) {
        return Err(anyhow!("无效的附件类型: {}", type_));
    }

    let order = get_order_by_id(pool, order_id).await?
        .ok_or_else(|| anyhow!("服务单不存在"))?;

    let action = format!("upload_{}", type_);
    if let Err(e) = check_action_permission(operator_role, &action, &order.status) {
        let _ = add_record(pool, order_id, "permission_denied", Some(&order.status), None, uploader, operator_role, Some(&e.to_string())).await;
        return Err(e);
    }

    // 保存文件到 data/attachments 目录
    let upload_dir = std::path::Path::new("data/attachments");
    tokio::fs::create_dir_all(&upload_dir).await?;

    let ext = std::path::Path::new(file_name)
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("bin");
    let file_id = uuid::Uuid::new_v4().to_string();
    let saved_name = format!("{}_{}.{}", order_id, file_id, ext);
    let file_path = upload_dir.join(&saved_name);
    tokio::fs::write(&file_path, file_content).await?;

    let file_size_str = format!("{}", file_size);
    let saved_path_str = file_path.to_string_lossy().to_string();

    let att = add_attachment(
        pool, order_id, type_, file_name, &saved_path_str, &file_size_str, uploader, operator_role
    ).await?;

    // 记录处理记录
    let action = format!("upload_{}", type_);
    let record_remark = match remark {
        Some(r) if !r.is_empty() => format!("上传附件: {} - {}", file_name, r),
        _ => format!("上传附件: {}", file_name),
    };
    add_record(
        pool, order_id, &action, None, None,
        uploader, operator_role, Some(&record_remark)
    ).await?;

    // 如果上传了满意回访证据，同步更新 service_orders 表
    if type_ == "satisfaction" {
        sqlx::query(
            "UPDATE service_orders SET satisfaction_evidence = ?, satisfaction_followed = 1 WHERE id = ?"
        )
        .bind(&saved_path_str)
        .bind(order_id)
        .execute(pool)
        .await?;
    }

    // 如果上传了套餐凭证，同步更新 package_verified
    if type_ == "package" {
        sqlx::query(
            "UPDATE service_orders SET package_verified = 1 WHERE id = ?"
        )
        .bind(order_id)
        .execute(pool)
        .await?;
    }

    Ok(att)
}

fn generate_order_no() -> String {
    let now = Local::now();
    let rand: u32 = rand(10000);
    format!("BY{}{:04}", now.format("%Y%m%d"), rand)
}

fn rand(max: u32) -> u32 {
    use std::time::{SystemTime, UNIX_EPOCH};
    let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos() as u32;
    now % max
}
