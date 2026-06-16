use anyhow::Result;
use sqlx::SqlitePool;
use crate::auth::{hash_password, new_uuid};
use chrono::Utc;

pub async fn seed_database(pool: &SqlitePool) -> Result<()> {
    let user_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users")
        .fetch_one(pool)
        .await?;

    if user_count > 0 {
        return Ok(());
    }

    let registrar_id = new_uuid();
    let supervisor_id = new_uuid();
    let reviewer_id = new_uuid();
    let pharmacy_id = new_uuid();

    sqlx::query(
        r#"
        INSERT INTO users (id, username, password_hash, real_name, role, created_at)
        VALUES (?, ?, ?, '张登记', 'registrar', ?)
        "#
    )
    .bind(&registrar_id)
    .bind("registrar")
    .bind(&hash_password("123456")?)
    .bind(Utc::now())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO users (id, username, password_hash, real_name, role, created_at)
        VALUES (?, ?, ?, '李主管', 'supervisor', ?)
        "#
    )
    .bind(&supervisor_id)
    .bind("supervisor")
    .bind(&hash_password("123456")?)
    .bind(Utc::now())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO users (id, username, password_hash, real_name, role, created_at)
        VALUES (?, ?, ?, '王复核', 'reviewer', ?)
        "#
    )
    .bind(&reviewer_id)
    .bind("reviewer")
    .bind(&hash_password("123456")?)
    .bind(Utc::now())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO users (id, username, password_hash, real_name, role, created_at)
        VALUES (?, ?, ?, '赵药管', 'pharmacy', ?)
        "#
    )
    .bind(&pharmacy_id)
    .bind("pharmacy")
    .bind(&hash_password("123456")?)
    .bind(Utc::now())
    .execute(pool)
    .await?;

    let demo_orders = vec![
        ("王大明", "男", 45, "腰椎间盘突出", "针灸、推拿、拔罐", "2024-06-18", "09:00", "pending_assignment", None),
        ("李秀英", "女", 58, "颈椎病", "颈椎牵引、中频理疗", "2024-06-18", "10:30", "transferred", Some(supervisor_id.clone())),
        ("张建国", "男", 62, "肩周炎", "针灸、电疗、热敷", "2024-06-19", "14:00", "pending_assignment", None),
        ("陈玉兰", "女", 50, "膝关节骨性关节炎", "艾灸、推拿、穴位注射", "2024-06-19", "15:30", "visited", Some(supervisor_id.clone())),
        ("刘志强", "男", 38, "腰肌劳损", "推拿、拔罐、红外线", "2024-06-20", "08:30", "transferred", Some(supervisor_id.clone())),
        ("赵美华", "女", 55, "偏头痛", "针灸、头部按摩", "2024-06-20", "11:00", "pending_assignment", None),
        ("孙德厚", "男", 70, "中风后遗症", "康复训练、针灸、推拿", "2024-06-21", "09:30", "pending_assignment", None),
        ("周小芳", "女", 32, "痛经", "艾灸、暖宫理疗", "2024-06-21", "16:00", "visited", Some(supervisor_id.clone())),
    ];

    for (i, (name, gender, age, diagnosis, items, date, time, status, sup_id)) in demo_orders.iter().enumerate() {
        let order_id = new_uuid();
        let order_no = format!("TSO-2024061{:04}-{}", i + 1, &order_id[..6]);

        sqlx::query(
            r#"
            INSERT INTO therapy_service_orders
            (id, order_no, patient_name, patient_gender, patient_age, diagnosis,
             therapy_items, schedule_date, schedule_time, registrar_id, supervisor_id, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            "#
        )
        .bind(&order_id)
        .bind(&order_no)
        .bind(name)
        .bind(gender)
        .bind(*age)
        .bind(diagnosis)
        .bind(items)
        .bind(date)
        .bind(time)
        .bind(&registrar_id)
        .bind(sup_id)
        .bind(status)
        .bind(Utc::now())
        .bind(Utc::now())
        .execute(pool)
        .await?;

        let audit_id = new_uuid();
        sqlx::query(
            "INSERT INTO audit_trails (id, order_id, action, operator_id, operator_name, operator_role, remark, created_at) VALUES (?, ?, 'create', ?, '张登记', 'registrar', '创建理疗服务单', ?)"
        )
        .bind(&audit_id)
        .bind(&order_id)
        .bind(&registrar_id)
        .bind(Utc::now())
        .execute(pool)
        .await?;

        if *status == "transferred" || *status == "visited" {
            let audit_id2 = new_uuid();
            sqlx::query(
                "INSERT INTO audit_trails (id, order_id, action, operator_id, operator_name, operator_role, remark, created_at) VALUES (?, ?, 'transfer', ?, '李主管', 'supervisor', '转办理疗服务单', ?)"
            )
            .bind(&audit_id2)
            .bind(&order_id)
            .bind(&supervisor_id)
            .bind(Utc::now())
            .execute(pool)
            .await?;
        }

        if *status == "visited" {
            let audit_id3 = new_uuid();
            sqlx::query(
                "INSERT INTO audit_trails (id, order_id, action, operator_id, operator_name, operator_role, remark, created_at) VALUES (?, ?, 'visit', ?, '李主管', 'supervisor', '回访完成', ?)"
            )
            .bind(&audit_id3)
            .bind(&order_id)
            .bind(&supervisor_id)
            .bind(Utc::now())
            .execute(pool)
            .await?;
        }
    }

    Ok(())
}
