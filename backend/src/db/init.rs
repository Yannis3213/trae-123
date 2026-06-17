use super::*;
use crate::models::*;
use crate::utils::hash_password;
use rusqlite::{params, OptionalExtension};
use std::path::Path;
use uuid::Uuid;
use chrono::{Local, Duration};

const SCHEMA_SQL: &str = include_str!("../../db/schema.sql");

pub async fn init_database() -> anyhow::Result<DbPool> {
    let db_path = "data/app.db";
    if let Some(parent) = Path::new(db_path).parent() {
        std::fs::create_dir_all(parent)?;
    }

    let pool = create_pool(db_path)?;
    let conn = pool.lock().await;

    conn.execute_batch(SCHEMA_SQL)?;

    let user_count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0))?;
    if user_count == 0 {
        seed_users(&conn)?;
    }

    let appointment_count: i64 = conn.query_row("SELECT COUNT(*) FROM drill_appointments", [], |row| row.get(0))?;
    if appointment_count == 0 {
        seed_appointments_and_related(&conn)?;
    }

    drop(conn);
    Ok(pool)
}

fn seed_users(conn: &rusqlite::Connection) -> anyhow::Result<()> {
    let users = vec![
        ("clerk", "123456", "消防文员"),
        ("fire_officer", "123456", "防火监督员"),
        ("station_chief", "123456", "站点负责人"),
    ];

    for (username, password, role) in users {
        let user = User::new(username, &hash_password(password), role);
        conn.execute(
            "INSERT INTO users (id, username, password_hash, role, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![user.id, user.username, user.password_hash, user.role, user.created_at],
        )?;
    }

    Ok(())
}

fn get_user_id_by_username(conn: &rusqlite::Connection, username: &str) -> anyhow::Result<String> {
    let id: Option<String> = conn.query_row(
        "SELECT id FROM users WHERE username = ?1",
        params![username],
        |row| row.get(0),
    ).optional()?;
    Ok(id.unwrap_or_default())
}

fn seed_appointments_and_related(conn: &rusqlite::Connection) -> anyhow::Result<()> {
    let clerk_id = get_user_id_by_username(conn, "clerk")?;
    let fire_officer_id = get_user_id_by_username(conn, "fire_officer")?;
    let station_chief_id = get_user_id_by_username(conn, "station_chief")?;

    let now = Local::now();

    let appointments = vec![
        (
            "高层建筑消防应急演练",
            "综合演练",
            "城市中心A座写字楼",
            now + Duration::days(3),
            now + Duration::days(7),
            "待审核",
            None::<String>,
            None::<String>,
        ),
        (
            "仓储物流园区灭火演练",
            "灭火演练",
            "北郊物流园3号仓库",
            now + Duration::days(1),
            now + Duration::days(5),
            "审核通过",
            Some(fire_officer_id.clone()),
            None::<String>,
        ),
        (
            "地铁站点疏散演练",
            "疏散演练",
            "地铁2号线人民广场站",
            now + Duration::days(10),
            now + Duration::days(14),
            "已同步",
            Some(fire_officer_id.clone()),
            None::<String>,
        ),
        (
            "化工园区泄漏处置演练",
            "专项演练",
            "东部化工区B-12厂区",
            now + Duration::days(-5),
            now + Duration::days(-1),
            "待审核",
            None::<String>,
            Some("演练时间已过，请重新预约".to_string()),
        ),
        (
            "学校校园消防宣传演练",
            "宣传演练",
            "第一中学操场",
            now + Duration::hours(12),
            now + Duration::days(2),
            "待审核",
            None::<String>,
            None::<String>,
        ),
        (
            "医院消防安全排查演练",
            "综合演练",
            "市中心医院住院部",
            now + Duration::days(-10),
            now + Duration::days(-5),
            "审核通过",
            Some(fire_officer_id.clone()),
            Some("临期紧急，请尽快处理方案".to_string()),
        ),
    ];

    let mut appointment_ids = Vec::new();

    for (title, drill_type, location, scheduled_at, deadline_at, status, handler_id, anomaly_reason) in appointments {
        let id = Uuid::new_v4().to_string();
        let scheduled_at_str = scheduled_at.format("%Y-%m-%d %H:%M:%S").to_string();
        let deadline_at_str = deadline_at.format("%Y-%m-%d %H:%M:%S").to_string();
        let now_str = now.format("%Y-%m-%d %H:%M:%S").to_string();

        conn.execute(
            "INSERT INTO drill_appointments (id, title, drill_type, location, scheduled_at, status, applicant_id, handler_id, evidence_json, anomaly_reason, deadline_at, created_at, updated_at, version) 
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
            params![
                id, title, drill_type, location, scheduled_at_str, status, clerk_id, handler_id,
                None::<String>, anomaly_reason, deadline_at_str, now_str, now_str, 1
            ],
        )?;
        appointment_ids.push((id, status.to_string(), handler_id));
    }

    let plans_data = vec![
        (0, "高层建筑消防应急演练方案", "包含人员疏散、火灾扑救、医疗救护三个模块", 5, "审核通过", Some(station_chief_id.clone())),
        (1, "仓储物流园区灭火演练方案", "重点演练初期火灾扑救和物资转移", 3, "待审核", None),
        (2, "地铁站点疏散演练方案", "模拟高峰期疏散，预计疏散500人", 14, "已同步", Some(station_chief_id.clone())),
        (5, "医院消防安全排查演练方案", "包含消防设施检查和应急通道测试", 5, "待审核", None),
    ];

    let mut plan_ids = Vec::new();

    for (appt_idx, title, content, deadline_offset, status, reviewer_id) in plans_data {
        if appt_idx < appointment_ids.len() {
            let (appt_id, _, _) = &appointment_ids[appt_idx];
            let id = Uuid::new_v4().to_string();
            let deadline = now + Duration::days(deadline_offset);
            let now_str = now.format("%Y-%m-%d %H:%M:%S").to_string();

            conn.execute(
                "INSERT INTO drill_plans (id, appointment_id, title, plan_content, status, reviewer_id, evidence_json, anomaly_reason, deadline_at, created_at, updated_at, version) 
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
                params![
                    id, appt_id, title, content, status, reviewer_id,
                    None::<String>, None::<String>,
                    deadline.format("%Y-%m-%d %H:%M:%S").to_string(),
                    now_str, now_str, 1
                ],
            )?;
            plan_ids.push((id, status.to_string(), reviewer_id));
        }
    }

    let records_data = vec![
        (0, "高层建筑消防应急演练记录", "实际疏散用时12分钟，比预期提前3分钟。发现3处应急标识不清问题。", 7, "审核通过", Some(fire_officer_id.clone())),
        (2, "地铁站点疏散演练记录", "疏散过程有序，共疏散486人，无人员受伤。", 10, "已同步", Some(fire_officer_id.clone())),
    ];

    for (plan_idx, title, content, deadline_offset, status, final_reviewer_id) in records_data {
        if plan_idx < plan_ids.len() {
            let (plan_id, _, _) = &plan_ids[plan_idx];
            let id = Uuid::new_v4().to_string();
            let deadline = now + Duration::days(deadline_offset);
            let now_str = now.format("%Y-%m-%d %H:%M:%S").to_string();

            conn.execute(
                "INSERT INTO drill_records (id, plan_id, title, record_content, status, final_reviewer_id, evidence_json, anomaly_reason, deadline_at, created_at, updated_at, version) 
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
                params![
                    id, plan_id, title, content, status, final_reviewer_id,
                    None::<String>, None::<String>,
                    deadline.format("%Y-%m-%d %H:%M:%S").to_string(),
                    now_str, now_str, 1
                ],
            )?;
        }
    }

    if let Some((first_appt_id, _, _)) = appointment_ids.first() {
        conn.execute(
            "INSERT INTO attachments (id, business_type, business_id, file_name, file_path, file_size, uploaded_by, created_at) 
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                Uuid::new_v4().to_string(), "appointment", first_appt_id,
                "现场照片.jpg", "/uploads/appointment_1.jpg", 1024000i64,
                clerk_id, now.format("%Y-%m-%d %H:%M:%S").to_string()
            ],
        )?;
    }

    if let Some((appt_id, _, _)) = appointment_ids.get(1) {
        conn.execute(
            "INSERT INTO processing_logs (id, business_type, business_id, action, operator_id, old_status, new_status, remark, created_at) 
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                Uuid::new_v4().to_string(), "appointment", appt_id,
                "审核通过", fire_officer_id,
                Some("待审核"), Some("审核通过"),
                Some("演练方案合理，场地条件符合要求".to_string()),
                now.format("%Y-%m-%d %H:%M:%S").to_string()
            ],
        )?;
    }

    if let Some((appt_id, _, _)) = appointment_ids.first() {
        conn.execute(
            "INSERT INTO audit_notes (id, business_type, business_id, note, author_id, created_at) 
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                Uuid::new_v4().to_string(), "appointment", appt_id,
                "建议增加高层缓降器使用训练环节", fire_officer_id,
                now.format("%Y-%m-%d %H:%M:%S").to_string()
            ],
        )?;
    }

    if let Some((appt_id, _, _)) = appointment_ids.get(3) {
        conn.execute(
            "INSERT INTO anomaly_causes (id, business_type, business_id, cause_type, description, reporter_id, created_at) 
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                Uuid::new_v4().to_string(), "appointment", appt_id,
                "状态冲突", "演练已过期但仍处于待审核状态", fire_officer_id,
                now.format("%Y-%m-%d %H:%M:%S").to_string()
            ],
        )?;
    }

    Ok(())
}
