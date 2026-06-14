use crate::db::DbPool;
use crate::models::new_uuid;
use bcrypt::DEFAULT_COST;
use chrono::{Duration, Utc};

pub async fn seed_demo_data(pool: &DbPool) -> Result<(), sqlx::Error> {
    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users")
        .fetch_one(pool)
        .await?;

    if count > 0 {
        println!("演示数据已存在，跳过初始化");
        return Ok(());
    }

    println!("正在初始化演示数据...");

    let clerk_id = new_uuid();
    let supervisor_id = new_uuid();
    let manager_id = new_uuid();

    let clerk_pw = bcrypt::hash("123456", DEFAULT_COST).unwrap();
    let supervisor_pw = bcrypt::hash("123456", DEFAULT_COST).unwrap();
    let manager_pw = bcrypt::hash("123456", DEFAULT_COST).unwrap();

    sqlx::query(
        r#"
        INSERT INTO users (id, username, password_hash, name, role, created_at)
        VALUES (?, ?, ?, ?, 'clerk', ?)
        "#,
    )
    .bind(&clerk_id)
    .bind("clerk")
    .bind(&clerk_pw)
    .bind("王小丫（前厅登记员）")
    .bind(Utc::now().to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO users (id, username, password_hash, name, role, created_at)
        VALUES (?, ?, ?, ?, 'supervisor', ?)
        "#,
    )
    .bind(&supervisor_id)
    .bind("supervisor")
    .bind(&supervisor_pw)
    .bind("李主管（客房审核主管）")
    .bind(Utc::now().to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO users (id, username, password_hash, name, role, created_at)
        VALUES (?, ?, ?, ?, 'manager', ?)
        "#,
    )
    .bind(&manager_id)
    .bind("manager")
    .bind(&manager_pw)
    .bind("张经理（值班经理/复核负责人）")
    .bind(Utc::now().to_rfc3339())
    .execute(pool)
    .await?;

    seed_normal_task(pool, &clerk_id, &supervisor_id, &manager_id).await?;
    seed_missing_evidence_task(pool, &clerk_id, &supervisor_id).await?;
    seed_overdue_task(pool, &clerk_id, &supervisor_id).await?;
    seed_returned_task(pool, &clerk_id, &supervisor_id).await?;
    seed_near_due_task(pool, &clerk_id, &supervisor_id).await?;
    seed_reviewed_task(pool, &clerk_id, &supervisor_id, &manager_id).await?;
    seed_resubmitted_task(pool, &clerk_id, &supervisor_id).await?;

    println!("演示数据初始化完成");
    Ok(())
}

async fn seed_normal_task(
    pool: &DbPool,
    clerk_id: &str,
    supervisor_id: &str,
    _manager_id: &str,
) -> Result<(), sqlx::Error> {
    let task_id = new_uuid();
    let now = Utc::now();
    let deadline = (now + Duration::days(3)).to_rfc3339();

    sqlx::query(
        r#"
        INSERT INTO room_tasks
        (id, room_number, task_type, title, description, status, current_handler_role,
         created_by, created_by_name, assigned_to, assigned_to_name, deadline, version,
         has_cleaning_evidence, has_quality_evidence, has_status_evidence,
         is_overdue, is_near_due, created_at, updated_at)
        VALUES (?, '1023', 'cleaning', '豪华大床房清扫', 'VIP客人退房后全面清扫，需重点检查卫生间和床品',
                'pending_review', 'supervisor', ?, '王小丫（前厅登记员）', ?, '李主管（客房审核主管）', ?, 4, 1, 1, 1, 0, 0, ?, ?)
        "#,
    )
    .bind(&task_id)
    .bind(clerk_id)
    .bind(supervisor_id)
    .bind(&deadline)
    .bind(now.to_rfc3339())
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    let att1 = new_uuid();
    let att2 = new_uuid();
    let att3 = new_uuid();

    sqlx::query(
        r#"
        INSERT INTO attachments (id, task_id, type, file_name, file_url, description, uploaded_by, uploaded_by_name, created_at)
        VALUES (?, ?, 'cleaning', '清扫记录单.jpg', '/att/clean1.jpg', '客房清扫完成确认单', ?, '王小丫（前厅登记员）', ?)
        "#,
    )
    .bind(&att1)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO attachments (id, task_id, type, file_name, file_url, description, uploaded_by, uploaded_by_name, created_at)
        VALUES (?, ?, 'quality', '质检报告.jpg', '/att/quality1.jpg', '客房质检复核通过', ?, '王小丫（前厅登记员）', ?)
        "#,
    )
    .bind(&att2)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO attachments (id, task_id, type, file_name, file_url, description, uploaded_by, uploaded_by_name, created_at)
        VALUES (?, ?, 'status', '房态更新截图.png', '/att/status1.jpg', '房态已更新为可售', ?, '王小丫（前厅登记员）', ?)
        "#,
    )
    .bind(&att3)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    let rec1 = new_uuid();
    let rec2 = new_uuid();
    let rec3 = new_uuid();
    let rec4 = new_uuid();

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '创建任务', NULL, 'pending_review', ?, '王小丫（前厅登记员）', 'clerk', '任务已创建', 1, ?)
        "#,
    )
    .bind(&rec1)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '添加清扫证据', 'pending_review', 'pending_review', ?, '王小丫（前厅登记员）', 'clerk', '上传清扫记录单', 2, ?)
        "#,
    )
    .bind(&rec2)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '添加质检证据', 'pending_review', 'pending_review', ?, '王小丫（前厅登记员）', 'clerk', '上传质检报告', 3, ?)
        "#,
    )
    .bind(&rec3)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '添加房态证据', 'pending_review', 'pending_review', ?, '王小丫（前厅登记员）', 'clerk', '上传房态截图', 4, ?)
        "#,
    )
    .bind(&rec4)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    Ok(())
}

async fn seed_missing_evidence_task(
    pool: &DbPool,
    clerk_id: &str,
    supervisor_id: &str,
) -> Result<(), sqlx::Error> {
    let task_id = new_uuid();
    let now = Utc::now();
    let deadline = (now + Duration::days(2)).to_rfc3339();

    sqlx::query(
        r#"
        INSERT INTO room_tasks
        (id, room_number, task_type, title, description, status, current_handler_role,
         created_by, created_by_name, assigned_to, assigned_to_name, deadline, version,
         has_cleaning_evidence, has_quality_evidence, has_status_evidence,
         is_overdue, is_near_due, created_at, updated_at)
        VALUES (?, '805', 'deep_clean', '行政套房深度清洁', '月度深度清洁任务，缺质检和房态更新证据',
                'pending_review', 'supervisor', ?, '王小丫（前厅登记员）', ?, '李主管（客房审核主管）', ?, 2, 1, 0, 0, 0, 0, ?, ?)
        "#,
    )
    .bind(&task_id)
    .bind(clerk_id)
    .bind(supervisor_id)
    .bind(&deadline)
    .bind(now.to_rfc3339())
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    let att1 = new_uuid();
    sqlx::query(
        r#"
        INSERT INTO attachments (id, task_id, type, file_name, file_url, description, uploaded_by, uploaded_by_name, created_at)
        VALUES (?, ?, 'cleaning', '深度清扫记录.pdf', '/att/deep_clean1.pdf', '深度清扫记录单', ?, '王小丫（前厅登记员）', ?)
        "#,
    )
    .bind(&att1)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    let rec1 = new_uuid();
    let rec2 = new_uuid();

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '创建任务', NULL, 'pending_review', ?, '王小丫（前厅登记员）', 'clerk', '创建深度清洁任务', 1, ?)
        "#,
    )
    .bind(&rec1)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '添加清扫证据', 'pending_review', 'pending_review', ?, '王小丫（前厅登记员）', 'clerk', '只有清扫证据', 2, ?)
        "#,
    )
    .bind(&rec2)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    Ok(())
}

async fn seed_overdue_task(
    pool: &DbPool,
    clerk_id: &str,
    supervisor_id: &str,
) -> Result<(), sqlx::Error> {
    let task_id = new_uuid();
    let now = Utc::now();
    let deadline = (now - Duration::days(1)).to_rfc3339();

    sqlx::query(
        r#"
        INSERT INTO room_tasks
        (id, room_number, task_type, title, description, status, current_handler_role,
         created_by, created_by_name, assigned_to, assigned_to_name, deadline, version,
         has_cleaning_evidence, has_quality_evidence, has_status_evidence,
         is_overdue, is_near_due, created_at, updated_at)
        VALUES (?, '3012', 'maintenance', '维修后复检房态', '空调维修后需复检并更新房态，已逾期1天',
                'pending_review', 'supervisor', ?, '王小丫（前厅登记员）', ?, '李主管（客房审核主管）', ?, 1, 0, 0, 0, 1, 0, ?, ?)
        "#,
    )
    .bind(&task_id)
    .bind(clerk_id)
    .bind(supervisor_id)
    .bind(&deadline)
    .bind(now.to_rfc3339())
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    let ex_id = new_uuid();
    sqlx::query(
        r#"
        INSERT INTO exception_reasons (id, task_id, type, reason, operator_id, operator_name, created_at)
        VALUES (?, ?, 'overdue', '任务已逾期，当前责任人：李主管（客房审核主管）', 'system', '系统', ?)
        "#,
    )
    .bind(&ex_id)
    .bind(&task_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    let rec1 = new_uuid();
    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '创建任务', NULL, 'pending_review', ?, '王小丫（前厅登记员）', 'clerk', '维修后复检任务', 1, ?)
        "#,
    )
    .bind(&rec1)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    let rec2 = new_uuid();
    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '系统标记逾期', 'pending_review', 'pending_review', 'system', '系统', 'system', '任务已逾期，当前责任人：李主管（客房审核主管）', 1, ?)
        "#,
    )
    .bind(&rec2)
    .bind(&task_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    Ok(())
}

async fn seed_returned_task(
    pool: &DbPool,
    clerk_id: &str,
    supervisor_id: &str,
) -> Result<(), sqlx::Error> {
    let task_id = new_uuid();
    let now = Utc::now();
    let deadline = (now + Duration::days(1)).to_rfc3339();

    sqlx::query(
        r#"
        INSERT INTO room_tasks
        (id, room_number, task_type, title, description, status, current_handler_role,
         created_by, created_by_name, assigned_to, assigned_to_name, deadline, version,
         has_cleaning_evidence, has_quality_evidence, has_status_evidence,
         is_overdue, is_near_due, created_at, updated_at)
        VALUES (?, '508', 'cleaning', '标准双床房清扫', '客人投诉房间有异味，主管已退回要求补正',
                'returned', 'clerk', ?, '王小丫（前厅登记员）', ?, '王小丫（前厅登记员）', ?, 3, 1, 1, 0, 0, 1, ?, ?)
        "#,
    )
    .bind(&task_id)
    .bind(clerk_id)
    .bind(clerk_id)
    .bind(&deadline)
    .bind(now.to_rfc3339())
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    let att1 = new_uuid();
    let att2 = new_uuid();

    sqlx::query(
        r#"
        INSERT INTO attachments (id, task_id, type, file_name, file_url, description, uploaded_by, uploaded_by_name, created_at)
        VALUES (?, ?, 'cleaning', '清扫记录.jpg', '/att/clean_ret1.jpg', '第一次清扫记录', ?, '王小丫（前厅登记员）', ?)
        "#,
    )
    .bind(&att1)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO attachments (id, task_id, type, file_name, file_url, description, uploaded_by, uploaded_by_name, created_at)
        VALUES (?, ?, 'quality', '质检初检.jpg', '/att/quality_ret1.jpg', '质检初检未通过', ?, '李主管（客房审核主管）', ?)
        "#,
    )
    .bind(&att2)
    .bind(&task_id)
    .bind(supervisor_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    let ex_id = new_uuid();
    sqlx::query(
        r#"
        INSERT INTO exception_reasons (id, task_id, type, reason, operator_id, operator_name, created_at)
        VALUES (?, ?, 'returned', '房间有异味，质检不合格，请重新清扫并上传房态更新证据，已退回给王小丫（前厅登记员）补正', ?, '李主管（客房审核主管）', ?)
        "#,
    )
    .bind(&ex_id)
    .bind(&task_id)
    .bind(supervisor_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    let rec1 = new_uuid();
    let rec2 = new_uuid();
    let rec3 = new_uuid();

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '创建任务', NULL, 'pending_review', ?, '王小丫（前厅登记员）', 'clerk', '创建清扫任务', 1, ?)
        "#,
    )
    .bind(&rec1)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '添加清扫证据', 'pending_review', 'pending_review', ?, '王小丫（前厅登记员）', 'clerk', '上传清扫记录单', 2, ?)
        "#,
    )
    .bind(&rec2)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '主管审核退回', 'pending_review', 'returned', ?, '李主管（客房审核主管）', 'supervisor', '房间有异味需重新清扫，另缺房态更新证据，已退回给王小丫（前厅登记员）补正', 3, ?)
        "#,
    )
    .bind(&rec3)
    .bind(&task_id)
    .bind(supervisor_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    Ok(())
}

async fn seed_near_due_task(
    pool: &DbPool,
    clerk_id: &str,
    supervisor_id: &str,
) -> Result<(), sqlx::Error> {
    let task_id = new_uuid();
    let now = Utc::now();
    let deadline = (now + Duration::hours(12)).to_rfc3339();

    sqlx::query(
        r#"
        INSERT INTO room_tasks
        (id, room_number, task_type, title, description, status, current_handler_role,
         created_by, created_by_name, assigned_to, assigned_to_name, deadline, version,
         has_cleaning_evidence, has_quality_evidence, has_status_evidence,
         is_overdue, is_near_due, created_at, updated_at)
        VALUES (?, '1208', 'turn_down', '夜床服务', '今晚有VIP入住，需在12小时内完成夜床服务并复核',
                'pending_review', 'supervisor', ?, '王小丫（前厅登记员）', ?, '李主管（客房审核主管）', ?, 2, 1, 0, 0, 0, 1, ?, ?)
        "#,
    )
    .bind(&task_id)
    .bind(clerk_id)
    .bind(supervisor_id)
    .bind(&deadline)
    .bind(now.to_rfc3339())
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    let att1 = new_uuid();
    sqlx::query(
        r#"
        INSERT INTO attachments (id, task_id, type, file_name, file_url, description, uploaded_by, uploaded_by_name, created_at)
        VALUES (?, ?, 'cleaning', '夜床清扫.jpg', '/att/turndown1.jpg', '夜床清扫完成', ?, '王小丫（前厅登记员）', ?)
        "#,
    )
    .bind(&att1)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    let rec1 = new_uuid();
    let rec2 = new_uuid();

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '创建任务', NULL, 'pending_review', ?, '王小丫（前厅登记员）', 'clerk', '创建夜床服务任务', 1, ?)
        "#,
    )
    .bind(&rec1)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '添加清扫证据', 'pending_review', 'pending_review', ?, '王小丫（前厅登记员）', 'clerk', '夜床清扫完成，上传证据', 2, ?)
        "#,
    )
    .bind(&rec2)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    Ok(())
}

async fn seed_reviewed_task(
    pool: &DbPool,
    clerk_id: &str,
    supervisor_id: &str,
    manager_id: &str,
) -> Result<(), sqlx::Error> {
    let task_id = new_uuid();
    let now = Utc::now();
    let deadline = (now + Duration::days(5)).to_rfc3339();

    sqlx::query(
        r#"
        INSERT INTO room_tasks
        (id, room_number, task_type, title, description, status, current_handler_role,
         created_by, created_by_name, assigned_to, assigned_to_name, deadline, version,
         has_cleaning_evidence, has_quality_evidence, has_status_evidence,
         is_overdue, is_near_due, created_at, updated_at)
        VALUES (?, '606', 'cleaning', '豪华套房清扫', '主管已审核通过，待经理复核归档',
                'reviewed', 'manager', ?, '王小丫（前厅登记员）', ?, '张经理（值班经理/复核负责人）', ?, 6, 1, 1, 1, 0, 0, ?, ?)
        "#,
    )
    .bind(&task_id)
    .bind(clerk_id)
    .bind(manager_id)
    .bind(&deadline)
    .bind(now.to_rfc3339())
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    let att1 = new_uuid();
    let att2 = new_uuid();
    let att3 = new_uuid();

    sqlx::query(
        r#"
        INSERT INTO attachments (id, task_id, type, file_name, file_url, description, uploaded_by, uploaded_by_name, created_at)
        VALUES (?, ?, 'cleaning', '套房清扫记录.jpg', '/att/suite_clean.jpg', '套房清扫完整记录', ?, '王小丫（前厅登记员）', ?)
        "#,
    )
    .bind(&att1)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO attachments (id, task_id, type, file_name, file_url, description, uploaded_by, uploaded_by_name, created_at)
        VALUES (?, ?, 'quality', '套房质检报告.jpg', '/att/suite_quality.jpg', '质检评分95分', ?, '李主管（客房审核主管）', ?)
        "#,
    )
    .bind(&att2)
    .bind(&task_id)
    .bind(supervisor_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO attachments (id, task_id, type, file_name, file_url, description, uploaded_by, uploaded_by_name, created_at)
        VALUES (?, ?, 'status', '房态确认截图.png', '/att/suite_status.png', '房态已更新为VD', ?, '王小丫（前厅登记员）', ?)
        "#,
    )
    .bind(&att3)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    let rec1 = new_uuid();
    let rec2 = new_uuid();
    let rec3 = new_uuid();
    let rec4 = new_uuid();
    let rec5 = new_uuid();
    let rec6 = new_uuid();

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '创建任务', NULL, 'pending_review', ?, '王小丫（前厅登记员）', 'clerk', '创建套房清扫任务', 1, ?)
        "#,
    )
    .bind(&rec1)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '添加清扫证据', 'pending_review', 'pending_review', ?, '王小丫（前厅登记员）', 'clerk', '上传套房清扫记录单', 2, ?)
        "#,
    )
    .bind(&rec2)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '添加房态证据', 'pending_review', 'pending_review', ?, '王小丫（前厅登记员）', 'clerk', '上传房态更新截图', 3, ?)
        "#,
    )
    .bind(&rec3)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '添加质检证据', 'pending_review', 'pending_review', ?, '李主管（客房审核主管）', 'supervisor', '主管现场质检并上传报告', 4, ?)
        "#,
    )
    .bind(&rec4)
    .bind(&task_id)
    .bind(supervisor_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '主管预审', 'pending_review', 'pending_review', ?, '李主管（客房审核主管）', 'supervisor', '证据齐全，准备正式审核', 5, ?)
        "#,
    )
    .bind(&rec5)
    .bind(&task_id)
    .bind(supervisor_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '主管审核通过', 'pending_review', 'reviewed', ?, '李主管（客房审核主管）', 'supervisor', '质检合格，证据齐全，通过审核，已交接给张经理（值班经理/复核负责人）', 6, ?)
        "#,
    )
    .bind(&rec6)
    .bind(&task_id)
    .bind(supervisor_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    Ok(())
}

async fn seed_resubmitted_task(
    pool: &DbPool,
    clerk_id: &str,
    supervisor_id: &str,
) -> Result<(), sqlx::Error> {
    let task_id = new_uuid();
    let now = Utc::now();
    let deadline = (now + Duration::days(2)).to_rfc3339();

    sqlx::query(
        r#"
        INSERT INTO room_tasks
        (id, room_number, task_type, title, description, status, current_handler_role,
         created_by, created_by_name, assigned_to, assigned_to_name, deadline, version,
         has_cleaning_evidence, has_quality_evidence, has_status_evidence,
         is_overdue, is_near_due, created_at, updated_at)
        VALUES (?, '206', 'deep_clean', '商务套房深度清洁', '第一次审核因有异味被退回，补正后重新提交审核',
                'pending_review', 'supervisor', ?, '王小丫（前厅登记员）', ?, '李主管（客房审核主管）', ?, 6, 1, 1, 1, 0, 0, ?, ?)
        "#,
    )
    .bind(&task_id)
    .bind(clerk_id)
    .bind(supervisor_id)
    .bind(&deadline)
    .bind(now.to_rfc3339())
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    let att1 = new_uuid();
    let att2 = new_uuid();
    let att3 = new_uuid();

    sqlx::query(
        r#"
        INSERT INTO attachments (id, task_id, type, file_name, file_url, description, uploaded_by, uploaded_by_name, created_at)
        VALUES (?, ?, 'cleaning', '套房深度清洁记录.jpg', '/att/206_clean.jpg', '首次清扫记录', ?, '王小丫（前厅登记员）', ?)
        "#,
    )
    .bind(&att1)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO attachments (id, task_id, type, file_name, file_url, description, uploaded_by, uploaded_by_name, created_at)
        VALUES (?, ?, 'status', '房态更新截图.png', '/att/206_status.png', '房态更新为VD', ?, '王小丫（前厅登记员）', ?)
        "#,
    )
    .bind(&att2)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO attachments (id, task_id, type, file_name, file_url, description, uploaded_by, uploaded_by_name, created_at)
        VALUES (?, ?, 'quality', '补正后质检报告.jpg', '/att/206_quality2.jpg', '补正后重新质检，异味已消除', ?, '王小丫（前厅登记员）', ?)
        "#,
    )
    .bind(&att3)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    let ex_id = new_uuid();
    sqlx::query(
        r#"
        INSERT INTO exception_reasons (id, task_id, type, reason, operator_id, operator_name, created_at)
        VALUES (?, ?, 'returned', '房间有异味，质检不合格，请重新清洁并上传新的质检证据，已退回给王小丫（前厅登记员）补正', ?, '李主管（客房审核主管）', ?)
        "#,
    )
    .bind(&ex_id)
    .bind(&task_id)
    .bind(supervisor_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    let rec1 = new_uuid();
    let rec2 = new_uuid();
    let rec3 = new_uuid();
    let rec4 = new_uuid();
    let rec5 = new_uuid();
    let rec6 = new_uuid();

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '创建任务', NULL, 'pending_review', ?, '王小丫（前厅登记员）', 'clerk', '创建商务套房深度清洁任务', 1, ?)
        "#,
    )
    .bind(&rec1)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '添加清扫证据', 'pending_review', 'pending_review', ?, '王小丫（前厅登记员）', 'clerk', '上传深度清洁记录单', 2, ?)
        "#,
    )
    .bind(&rec2)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '添加房态证据', 'pending_review', 'pending_review', ?, '王小丫（前厅登记员）', 'clerk', '上传房态更新截图', 3, ?)
        "#,
    )
    .bind(&rec3)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '主管审核退回', 'pending_review', 'returned', ?, '李主管（客房审核主管）', 'supervisor', '房间有异味，质检不合格，已退回给王小丫（前厅登记员）补正', 4, ?)
        "#,
    )
    .bind(&rec4)
    .bind(&task_id)
    .bind(supervisor_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '添加质检证据（补正）', 'returned', 'returned', ?, '王小丫（前厅登记员）', 'clerk', '重新清洁后上传质检报告，异味已消除', 5, ?)
        "#,
    )
    .bind(&rec5)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO task_records
        (id, task_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, version_after, created_at)
        VALUES (?, ?, '补正重新提交', 'returned', 'pending_review', ?, '王小丫（前厅登记员）', 'clerk', '补正完成，已重新提交给李主管（客房审核主管）审核', 6, ?)
        "#,
    )
    .bind(&rec6)
    .bind(&task_id)
    .bind(clerk_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    Ok(())
}
