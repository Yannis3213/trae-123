use crate::auth::hash_password;
use crate::models::{DataCategory, InspectionStatus, UserRole, new_id};
use anyhow::Result;
use chrono::Utc;
use sqlx::sqlite::{SqlitePool, SqlitePoolOptions};
use std::collections::HashMap;

pub type DbPool = SqlitePool;

pub async fn init_pool(database_url: &str) -> Result<DbPool> {
    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect(database_url)
        .await?;
    Ok(pool)
}

pub async fn run_migrations(pool: &DbPool) -> Result<()> {
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            display_name TEXT NOT NULL,
            role TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        "#,
    )
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS unit_inspections (
            id TEXT PRIMARY KEY,
            batch_no TEXT NOT NULL,
            unit_name TEXT NOT NULL,
            unit_address TEXT NOT NULL,
            unit_contact TEXT NOT NULL,
            unit_phone TEXT NOT NULL,
            inspection_type TEXT NOT NULL,
            import_source TEXT NOT NULL,
            status TEXT NOT NULL,
            data_category TEXT NOT NULL,
            evidence TEXT,
            exception_reason TEXT,
            correction_note TEXT,
            imported_record_json TEXT,
            online_record_json TEXT,
            created_by TEXT NOT NULL,
            handled_by TEXT,
            reviewed_by TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            submitted_at TEXT,
            handled_at TEXT,
            reviewed_at TEXT,
            FOREIGN KEY (created_by) REFERENCES users(id)
        )
        "#,
    )
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS audit_logs (
            id TEXT PRIMARY KEY,
            inspection_id TEXT NOT NULL,
            user_id TEXT NOT NULL,
            user_name TEXT NOT NULL,
            user_role TEXT NOT NULL,
            action TEXT NOT NULL,
            from_status TEXT,
            to_status TEXT,
            remark TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (inspection_id) REFERENCES unit_inspections(id),
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
        "#,
    )
    .execute(pool)
    .await?;

    Ok(())
}

pub async fn seed_data(pool: &DbPool) -> Result<()> {
    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users")
        .fetch_one(pool)
        .await?;
    if count > 0 {
        return Ok(());
    }

    let clerk_id = new_id();
    let supervisor_id = new_id();
    let chief_id = new_id();
    let now = Utc::now().to_rfc3339();

    sqlx::query(
        "INSERT INTO users (id, username, password_hash, display_name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(&clerk_id)
    .bind("clerk")
    .bind(&hash_password("123456")?)
    .bind("李文员")
    .bind(UserRole::Clerk.to_str())
    .bind(&now)
    .execute(pool)
    .await?;

    sqlx::query(
        "INSERT INTO users (id, username, password_hash, display_name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(&supervisor_id)
    .bind("supervisor")
    .bind(&hash_password("123456")?)
    .bind("王监督员")
    .bind(UserRole::Supervisor.to_str())
    .bind(&now)
    .execute(pool)
    .await?;

    sqlx::query(
        "INSERT INTO users (id, username, password_hash, display_name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(&chief_id)
    .bind("chief")
    .bind(&hash_password("123456")?)
    .bind("张站长")
    .bind(UserRole::StationChief.to_str())
    .bind(&now)
    .execute(pool)
    .await?;

    let demo_data = vec![
        (
            "BATCH-2024-001",
            "平安大酒店",
            "江城区人民路88号",
            "陈经理",
            "13800138001",
            "年度例行检查",
            "消防平台批量导入",
            DataCategory::Smooth,
            InspectionStatus::SignCompleted,
            None,
            None,
            Some(&supervisor_id),
            Some(&chief_id),
            None,
        ),
        (
            "BATCH-2024-001",
            "鑫荣商贸有限公司",
            "江城区建设路22号",
            "刘总",
            "13800138002",
            "专项检查",
            "消防平台批量导入",
            DataCategory::MissingMaterial,
            InspectionStatus::ExceptionReturn,
            None,
            Some("缺少灭火器年检报告、消防培训记录缺失"),
            Some(&supervisor_id),
            None,
            Some("需补充：1.灭火器有效期证明 2.员工消防培训签到表"),
        ),
        (
            "BATCH-2024-001",
            "阳光小区物业",
            "江城区滨江路168号",
            "赵主任",
            "13800138003",
            "季度检查",
            "消防平台批量导入",
            DataCategory::Timeout,
            InspectionStatus::PendingSign,
            None,
            Some("距上次检查已超过规定时限30天"),
            None,
            None,
            None,
        ),
        (
            "BATCH-2024-002",
            "华盛电子厂",
            "高新区科技大道55号",
            "孙厂长",
            "13800138004",
            "节前安全检查",
            "Excel 批量导入",
            DataCategory::ReturnCorrection,
            InspectionStatus::PendingSign,
            None,
            Some("退回补正：消防通道宽度不达标"),
            None,
            None,
            Some("已补正：重新测量消防通道宽度，上传整改照片"),
        ),
        (
            "BATCH-2024-002",
            "城东加油站",
            "江城区东环路3号",
            "周站长",
            "13800138005",
            "危化品专项检查",
            "Excel 批量导入",
            DataCategory::StatusConflict,
            InspectionStatus::ExceptionReturn,
            None,
            Some("状态冲突：导入显示已合格，线上系统显示待整改"),
            Some(&supervisor_id),
            None,
            None,
        ),
        (
            "BATCH-2024-002",
            "星光幼儿园",
            "江城区文教路12号",
            "吴园长",
            "13800138006",
            "开学安全检查",
            "消防平台批量导入",
            DataCategory::Smooth,
            InspectionStatus::SignCompleted,
            Some("现场照片3张，消防设施完好"),
            None,
            Some(&supervisor_id),
            Some(&chief_id),
            None,
        ),
        (
            "BATCH-2024-003",
            "城西大型超市",
            "江城区商业大道88号",
            "刘经理",
            "13800138007",
            "人员密集场所检查",
            "Excel 批量导入",
            DataCategory::Smooth,
            InspectionStatus::PendingSign,
            Some("消防通道畅通，灭火器有效"),
            None,
            Some(&supervisor_id),
            None,
            None,
        ),
    ];

    for (i, data) in demo_data.iter().enumerate() {
        let id = new_id();
        let base_time = Utc::now()
            .checked_sub_signed(chrono::Duration::hours(((5 - i) * 5 + 10) as i64))
            .unwrap_or(Utc::now());
        let created_at = base_time.to_rfc3339();

        let imported_record = serde_json::json!({
            "unit_name": data.1,
            "unit_address": data.2,
            "contact": data.3,
            "phone": data.4,
            "last_inspection_date": "2024-09-01",
            "fire_extinguisher_count": if i == 1 { "未知" } else { "12" },
            "emergency_exit": "合格",
            "inspector": "导入系统",
        });

        let online_record = if data.7 == DataCategory::StatusConflict {
            Some(serde_json::json!({
                "unit_name": data.1,
                "unit_address": data.2,
                "contact": "周副主任",
                "phone": "13900139005",
                "last_inspection_date": "2024-08-15",
                "fire_extinguisher_count": "8",
                "emergency_exit": "待整改",
                "inspector": "线上系统",
            }))
        } else if data.7 == DataCategory::MissingMaterial {
            Some(serde_json::json!({
                "unit_name": data.1,
                "unit_address": data.2,
                "contact": data.3,
                "phone": data.4,
                "last_inspection_date": "2024-07-20",
                "fire_extinguisher_count": "缺失数据",
                "emergency_exit": "合格",
                "inspector": "线上系统",
            }))
        } else {
            None
        };

        let submitted_at = Some(
            base_time
                .checked_add_signed(chrono::Duration::minutes(5))
                .unwrap()
                .to_rfc3339(),
        );
        let handled_at = data.11.map(|_| {
            base_time
                .checked_add_signed(chrono::Duration::hours(1))
                .unwrap()
                .to_rfc3339()
        });
        let reviewed_at = data.12.map(|_| {
            base_time
                .checked_add_signed(chrono::Duration::hours(2))
                .unwrap()
                .to_rfc3339()
        });

        sqlx::query(
            r#"
            INSERT INTO unit_inspections (
                id, batch_no, unit_name, unit_address, unit_contact, unit_phone,
                inspection_type, import_source, status, data_category,
                evidence, exception_reason, correction_note,
                imported_record_json, online_record_json,
                created_by, handled_by, reviewed_by,
                created_at, updated_at, submitted_at, handled_at, reviewed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            "#,
        )
        .bind(&id)
        .bind(data.0)
        .bind(data.1)
        .bind(data.2)
        .bind(data.3)
        .bind(data.4)
        .bind(data.5)
        .bind(data.6)
        .bind(data.8.to_str())
        .bind(data.7.to_str())
        .bind(data.9)
        .bind(data.10)
        .bind(data.13)
        .bind(Some(imported_record.to_string()))
        .bind(online_record.map(|v| v.to_string()))
        .bind(&clerk_id)
        .bind(data.11)
        .bind(data.12)
        .bind(&created_at)
        .bind(&created_at)
        .bind(&submitted_at)
        .bind(&handled_at)
        .bind(&reviewed_at)
        .execute(pool)
        .await?;

        let mut offset_minutes = 0i64;
        macro_rules! add_log {
            ($action:expr, $role:expr, $user_name:expr, $user_id:expr, $from:expr, $to:expr, $remark:expr) => {{
                offset_minutes += 10;
                let log_id = new_id();
                let t = base_time
                    .checked_add_signed(chrono::Duration::minutes(offset_minutes))
                    .unwrap()
                    .to_rfc3339();
                let _ = sqlx::query(
                    r#"
                    INSERT INTO audit_logs (
                        id, inspection_id, user_id, user_name, user_role, action,
                        from_status, to_status, remark, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    "#,
                )
                .bind(&log_id)
                .bind(&id)
                .bind($user_id)
                .bind($user_name)
                .bind($role.to_str())
                .bind($action)
                .bind($from)
                .bind($to)
                .bind($remark)
                .bind(&t)
                .execute(pool)
                .await;
            }};
        }

        add_log!(
            "create",
            UserRole::Clerk,
            "李文员",
            &clerk_id,
            None::<&str>,
            Some(InspectionStatus::PendingSign.to_str()),
            Some("创建单位检查单")
        );

        add_log!(
            "submit",
            UserRole::Clerk,
            "李文员",
            &clerk_id,
            Some(InspectionStatus::PendingSign.to_str()),
            Some(InspectionStatus::PendingSign.to_str()),
            Some("消防文员提交，待监督员办理")
        );

        match data.7 {
            DataCategory::Smooth => {
                add_log!(
                    "handle",
                    UserRole::Supervisor,
                    "王监督员",
                    &supervisor_id,
                    Some(InspectionStatus::PendingSign.to_str()),
                    Some(InspectionStatus::PendingSign.to_str()),
                    Some("监督员核验通过，流转至站点负责人确认（待负责人复核）")
                );
                if data.12.is_some() {
                    add_log!(
                        "review",
                        UserRole::StationChief,
                        "张站长",
                        &chief_id,
                        Some(InspectionStatus::PendingSign.to_str()),
                        Some(InspectionStatus::SignCompleted.to_str()),
                        Some("站点负责人确认签收完成，流程闭环")
                    );
                }
            }
            DataCategory::MissingMaterial => {
                add_log!(
                    "handle",
                    UserRole::Supervisor,
                    "王监督员",
                    &supervisor_id,
                    Some(InspectionStatus::PendingSign.to_str()),
                    Some(InspectionStatus::ExceptionReturn.to_str()),
                    Some("监督员核验发现缺少材料，异常回传给文员（待文员补正）")
                );
            }
            DataCategory::Timeout => {
                add_log!(
                    "remark",
                    UserRole::Clerk,
                    "李文员",
                    &clerk_id,
                    None::<&str>,
                    None::<&str>,
                    Some("该检查单距上次检查已超过规定时限30天（待监督员办理）")
                );
            }
            DataCategory::ReturnCorrection => {
                add_log!(
                    "handle",
                    UserRole::Supervisor,
                    "王监督员",
                    &supervisor_id,
                    Some(InspectionStatus::PendingSign.to_str()),
                    Some(InspectionStatus::ExceptionReturn.to_str()),
                    Some("监督员核验：消防通道宽度不达标，退回补正（待文员补正）")
                );
                add_log!(
                    "correction_submit",
                    UserRole::Clerk,
                    "李文员",
                    &clerk_id,
                    Some(InspectionStatus::ExceptionReturn.to_str()),
                    Some(InspectionStatus::PendingSign.to_str()),
                    Some("文员补正材料后重新提交（补正重提，待监督员再次核验）")
                );
            }
            DataCategory::StatusConflict => {
                add_log!(
                    "handle",
                    UserRole::Supervisor,
                    "王监督员",
                    &supervisor_id,
                    Some(InspectionStatus::PendingSign.to_str()),
                    Some(InspectionStatus::ExceptionReturn.to_str()),
                    Some("监督员核验：导入记录与线上系统状态冲突，异常回传（待文员补正）")
                );
            }
        }
    }

    Ok(())
}

pub fn compute_diff(
    imported_json: Option<&str>,
    online_json: Option<&str>,
) -> Vec<crate::models::InspectionDiffField> {
    let mut result = Vec::new();
    let (Some(imp), Some(onl)) = (imported_json, online_json) else {
        return result;
    };
    let imported: HashMap<String, serde_json::Value> =
        serde_json::from_str(imp).unwrap_or_default();
    let online: HashMap<String, serde_json::Value> = serde_json::from_str(onl).unwrap_or_default();
    let labels: HashMap<&str, &str> = [
        ("unit_name", "单位名称"),
        ("unit_address", "单位地址"),
        ("contact", "联系人"),
        ("phone", "联系电话"),
        ("last_inspection_date", "上次检查日期"),
        ("fire_extinguisher_count", "灭火器数量"),
        ("emergency_exit", "消防通道"),
        ("inspector", "检查人"),
    ]
    .iter()
    .cloned()
    .collect();
    let mut keys: Vec<String> = imported.keys().chain(online.keys()).cloned().collect();
    keys.sort();
    keys.dedup();
    for key in keys {
        let iv = imported.get(&key).map(|v| v.to_string().trim_matches('"').to_string());
        let ov = online.get(&key).map(|v| v.to_string().trim_matches('"').to_string());
        if iv != ov {
            result.push(crate::models::InspectionDiffField {
                field_name: key.clone(),
                field_label: labels.get(key.as_str()).unwrap_or(&key.as_str()).to_string(),
                imported_value: iv,
                online_value: ov,
            });
        }
    }
    result
}
