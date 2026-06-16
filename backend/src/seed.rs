//! SQLite 种子数据初始化
//!
//! 包含以下演示数据：
//! - 4 个用户（登记员/审核主管/复核负责人/药房管理员）
//! - 14 条理疗服务单（10 条自建 + 4 条导入创建，覆盖全部状态流转）
//! - 7 条接诊记录（含接诊助理、坐诊医师、完整四诊信息）
//! - 完整审计轨迹（每条服务单的 create/transfer/visit/archive 全流程）
//! - 2 个导入批次（8 条导入记录，含成功/失败/冲突/覆盖场景）
//! - 3 条通知数据
//!
//! 状态流转：pending_assignment → transferred → visited → archived
//! 其中 archived 仅在详情和审计中显示，不在列表标签中展示
//!
//! 状态分布：
//! - pending_assignment: 7 条（登记员可见）
//! - transferred: 3 条（审核主管可见）
//! - visited: 2 条（复核负责人、药房管理员可见）
//! - archived: 2 条（药房管理员可见）

use anyhow::Result;
use sqlx::SqlitePool;
use crate::auth::{hash_password, new_uuid};
use chrono::Utc;
use serde_json;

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
        ("陈玉兰", "女", 50, "膝关节骨性关节炎", "艾灸、推拿、穴位注射", "2024-06-19", "15:30", "visited", Some(reviewer_id.clone())),
        ("刘志强", "男", 38, "腰肌劳损", "推拿、拔罐、红外线", "2024-06-20", "08:30", "transferred", Some(supervisor_id.clone())),
        ("赵美华", "女", 55, "偏头痛", "针灸、头部按摩", "2024-06-20", "11:00", "pending_assignment", None),
        ("孙德厚", "男", 70, "中风后遗症", "康复训练、针灸、推拿", "2024-06-21", "09:30", "transferred", Some(supervisor_id.clone())),
        ("周小芳", "女", 32, "痛经", "艾灸、暖宫理疗", "2024-06-21", "16:00", "visited", Some(reviewer_id.clone())),
        ("钱海洋", "男", 28, "颈椎病", "颈椎牵引、针灸", "2024-06-22", "09:00", "archived", Some(reviewer_id.clone())),
        ("吴丽娟", "女", 42, "腰椎间盘突出", "推拿、拔罐、针灸", "2024-06-22", "10:00", "archived", Some(reviewer_id.clone())),
    ];

    let mut order_ids = Vec::new();
    let mut order_nos = Vec::new();

    for (i, (name, gender, age, diagnosis, items, date, time, status, rev_id)) in demo_orders.iter().enumerate() {
        let order_id = new_uuid();
        let order_no = format!("TSO-2024061{:04}-{}", i + 1, &order_id[..6]);
        order_ids.push(order_id.clone());
        order_nos.push(order_no.clone());

        let sup_id = if *status == "transferred" || *status == "visited" || *status == "archived" {
            Some(supervisor_id.clone())
        } else {
            None
        };

        let rev_final = if *status == "archived" || *status == "visited" { rev_id.clone() } else { None };

        sqlx::query(
            r#"
            INSERT INTO therapy_service_orders
            (id, order_no, patient_name, patient_gender, patient_age, diagnosis,
             therapy_items, schedule_date, schedule_time, registrar_id, supervisor_id, reviewer_id, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
        .bind(&sup_id)
        .bind(&rev_final)
        .bind(status)
        .bind(Utc::now())
        .bind(Utc::now())
        .execute(pool)
        .await?;

        let audit_id1 = new_uuid();
        sqlx::query(
            "INSERT INTO audit_trails (id, order_id, action, operator_id, operator_name, operator_role, remark, created_at) VALUES (?, ?, 'create', ?, '张登记', 'registrar', '创建理疗服务单', ?)"
        )
        .bind(&audit_id1)
        .bind(&order_id)
        .bind(&registrar_id)
        .bind(Utc::now())
        .execute(pool)
        .await?;

        if *status == "transferred" || *status == "visited" || *status == "archived" {
            let audit_id2 = new_uuid();
            sqlx::query(
                "INSERT INTO audit_trails (id, order_id, action, operator_id, operator_name, operator_role, remark, created_at) VALUES (?, ?, 'transfer', ?, '李主管', 'supervisor', '转办理疗服务单，安排理疗师出诊', ?)"
            )
            .bind(&audit_id2)
            .bind(&order_id)
            .bind(&supervisor_id)
            .bind(Utc::now())
            .execute(pool)
            .await?;
        }

        if *status == "visited" || *status == "archived" {
            let audit_id3 = new_uuid();
            sqlx::query(
                "INSERT INTO audit_trails (id, order_id, action, operator_id, operator_name, operator_role, remark, created_at) VALUES (?, ?, 'visit', ?, '李主管', 'supervisor', '回访完成，患者反馈良好，症状明显缓解', ?)"
            )
            .bind(&audit_id3)
            .bind(&order_id)
            .bind(&supervisor_id)
            .bind(Utc::now())
            .execute(pool)
            .await?;
        }

        if *status == "archived" {
            let audit_id4 = new_uuid();
            sqlx::query(
                "INSERT INTO audit_trails (id, order_id, action, operator_id, operator_name, operator_role, remark, created_at) VALUES (?, ?, 'archive', ?, '王复核', 'reviewer', '复核通过，归档', ?)"
            )
            .bind(&audit_id4)
            .bind(&order_id)
            .bind(&reviewer_id)
            .bind(Utc::now())
            .execute(pool)
            .await?;
        }

        if *status != "pending_assignment" {
            let consult_id = new_uuid();
            sqlx::query(
                r#"
                INSERT INTO consultation_records
                (id, order_id, assistant_name, physician_name, chief_complaint, present_illness,
                 tongue_condition, pulse_condition, treatment_plan, prescription, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                "#
            )
            .bind(&consult_id)
            .bind(&order_id)
            .bind("小刘助理")
            .bind("陈医生")
            .bind(format!("{}患者主诉：{}", gender, diagnosis))
            .bind("患者自觉症状加重，活动受限，纳可，二便调")
            .bind("舌质淡红，苔薄白")
            .bind("脉弦细")
            .bind("针灸疏通经络，推拿松解粘连，配合物理治疗")
            .bind("当归15g 川芎10g 白芍15g 熟地20g 鸡血藤30g 水煎服")
            .bind(Utc::now())
            .execute(pool)
            .await?;
        }
    }

    let import_raw_template = |name: &str, gender: &str, age: i32, diagnosis: &str, items: &str, date: &str, time: &str| -> String {
        serde_json::json!({
            "patient_name": name,
            "patient_gender": gender,
            "patient_age": age,
            "diagnosis": diagnosis,
            "therapy_items": items,
            "schedule_date": date,
            "schedule_time": time,
            "remark": "导入创建"
        }).to_string()
    };

    let batch_id1 = new_uuid();
    let batch_no1 = "IMP-20240618001".to_string();
    sqlx::query(
        r#"
        INSERT INTO import_batches
        (id, batch_no, total_count, success_count, failed_count, conflict_count,
         overwrite_count, new_count, operator_id, operator_name, status, created_at)
        VALUES (?, ?, 5, 3, 1, 1, 0, 3, ?, '张登记', 'completed', ?)
        "#
    )
    .bind(&batch_id1)
    .bind(&batch_no1)
    .bind(&registrar_id)
    .bind(Utc::now())
    .execute(pool)
    .await?;

    let batch1_records = vec![
        ("success", 1, "郑成功", "男", 50, "腰肌劳损", "推拿、拔罐、红外线", "2024-06-23", "09:00", None::<String>, None::<String>),
        ("success", 2, "王小虎", "男", 35, "颈椎病", "颈椎牵引、针灸", "2024-06-23", "10:00", None, None),
        ("success", 3, "张大壮", "男", 42, "肩周炎", "针灸、电疗、热敷", "2024-06-23", "14:00", None, None),
        ("failed", 4, "李二狗", "男", 0, "未知", "推拿", "2024-06-23", "15:00", Some("字段校验失败：患者年龄必须大于0".to_string()), None),
        ("conflict", 5, "王大明", "男", 45, "腰椎间盘突出", "针灸、推拿、拔罐", "2024-06-18", "09:00", Some("冲突：同日期同时段已有相同患者的服务单".to_string()), Some(order_ids[0].clone())),
    ];

    let mut batch1_import_order_ids = Vec::new();

    for (idx, (status, row, name, gender, age, diagnosis, items, date, time, err, conf_id)) in batch1_records.into_iter().enumerate() {
        let rec_id = new_uuid();
        let order_no = format!("TSO-IMP-18{:04}-{}", idx + 1, &rec_id[..6]);
        let raw = import_raw_template(name, gender, age, diagnosis, items, date, time);

        sqlx::query(
            r#"
            INSERT INTO import_records
            (id, batch_id, row_index, order_no, status, error_message, conflict_order_id, retry_count, raw_data, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
            "#
        )
        .bind(&rec_id)
        .bind(&batch_id1)
        .bind(row)
        .bind(&order_no)
        .bind(status)
        .bind(&err)
        .bind(&conf_id)
        .bind(&raw)
        .bind(Utc::now())
        .bind(Utc::now())
        .execute(pool)
        .await?;

        if status == "success" {
            let new_order_id = new_uuid();
            batch1_import_order_ids.push(new_order_id.clone());

            sqlx::query(
                r#"
                INSERT INTO therapy_service_orders
                (id, order_no, patient_name, patient_gender, patient_age, diagnosis,
                 therapy_items, schedule_date, schedule_time, registrar_id, status, remark, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_assignment', '批量导入创建', ?, ?)
                "#
            )
            .bind(&new_order_id)
            .bind(&order_no)
            .bind(name)
            .bind(gender)
            .bind(age)
            .bind(diagnosis)
            .bind(items)
            .bind(date)
            .bind(time)
            .bind(&registrar_id)
            .bind(Utc::now())
            .bind(Utc::now())
            .execute(pool)
            .await?;

            let audit_id = new_uuid();
            sqlx::query(
                "INSERT INTO audit_trails (id, order_id, action, operator_id, operator_name, operator_role, remark, created_at) VALUES (?, ?, 'import_create', ?, '张登记', 'registrar', ?, ?)"
            )
            .bind(&audit_id)
            .bind(&new_order_id)
            .bind(&registrar_id)
            .bind(format!("批量导入创建，批次 IMP-20240618001 第{}行", row))
            .bind(Utc::now())
            .execute(pool)
            .await?;
        }
    }

    let batch_id2 = new_uuid();
    let batch_no2 = "IMP-20240619001".to_string();
    sqlx::query(
        r#"
        INSERT INTO import_batches
        (id, batch_no, total_count, success_count, failed_count, conflict_count,
         overwrite_count, new_count, operator_id, operator_name, status, created_at)
        VALUES (?, ?, 3, 2, 1, 1, 1, 1, ?, '张登记', 'completed', ?)
        "#
    )
    .bind(&batch_id2)
    .bind(&batch_no2)
    .bind(&registrar_id)
    .bind(Utc::now())
    .execute(pool)
    .await?;

    let failed_raw = import_raw_template("赵失败", "男", -1, "错误", "推拿", "2024-06-24", "09:00");
    let new_raw = import_raw_template("赵云飞", "男", 48, "腰腿痛", "针灸、推拿、中频理疗", "2024-06-24", "10:00");
    let overwrite_raw = import_raw_template("王大明", "男", 46, "腰椎间盘突出（复诊）", "针灸、推拿、拔罐、中药熏蒸", "2024-06-18", "09:00");

    let batch2_records = vec![
        ("success", 1, "赵云飞", "男", 48, None::<String>, None::<String>, 0, new_raw.clone(), true),
        ("failed", 2, "赵失败", "男", -1, Some("字段校验失败：年龄不能为负数".to_string()), None, 0, failed_raw.clone(), false),
        ("success", 3, "王大明（覆盖）", "男", 46, None, Some(order_ids[0].clone()), 1, overwrite_raw.clone(), false),
    ];

    for (idx, (status, row, name, gender, age, err, conf_id, retry, raw, is_new)) in batch2_records.into_iter().enumerate() {
        let rec_id = new_uuid();
        let order_no = format!("TSO-IMP-19{:04}-{}", idx + 1, &rec_id[..6]);

        sqlx::query(
            r#"
            INSERT INTO import_records
            (id, batch_id, row_index, order_no, status, error_message, conflict_order_id, retry_count, raw_data, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            "#
        )
        .bind(&rec_id)
        .bind(&batch_id2)
        .bind(row)
        .bind(&order_no)
        .bind(status)
        .bind(&err)
        .bind(&conf_id)
        .bind(retry)
        .bind(&raw)
        .bind(Utc::now())
        .bind(Utc::now())
        .execute(pool)
        .await?;

        if is_new && status == "success" {
            let new_order_id = new_uuid();
            sqlx::query(
                r#"
                INSERT INTO therapy_service_orders
                (id, order_no, patient_name, patient_gender, patient_age, diagnosis,
                 therapy_items, schedule_date, schedule_time, registrar_id, status, remark, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_assignment', '批量导入创建', ?, ?)
                "#
            )
            .bind(&new_order_id)
            .bind(&order_no)
            .bind(name)
            .bind(gender)
            .bind(age)
            .bind("腰腿痛")
            .bind("针灸、推拿、中频理疗")
            .bind("2024-06-24")
            .bind("10:00")
            .bind(&registrar_id)
            .bind(Utc::now())
            .bind(Utc::now())
            .execute(pool)
            .await?;

            let audit_id = new_uuid();
            sqlx::query(
                "INSERT INTO audit_trails (id, order_id, action, operator_id, operator_name, operator_role, remark, created_at) VALUES (?, ?, 'import_create', ?, '张登记', 'registrar', ?, ?)"
            )
            .bind(&audit_id)
            .bind(&new_order_id)
            .bind(&registrar_id)
            .bind(format!("批量导入创建，批次 IMP-20240619001 第{}行", row))
            .bind(Utc::now())
            .execute(pool)
            .await?;
        }

        if retry > 0 {
            if let Some(ref conflict_order_id) = conf_id {
                sqlx::query(
                    r#"
                    UPDATE therapy_service_orders SET
                        patient_name = '王大明',
                        patient_gender = '男',
                        patient_age = 46,
                        diagnosis = '腰椎间盘突出（复诊）',
                        therapy_items = '针灸、推拿、拔罐、中药熏蒸',
                        schedule_date = '2024-06-18',
                        schedule_time = '09:00',
                        remark = '导入覆盖更新',
                        updated_at = ?
                    WHERE id = ?
                    "#
                )
                .bind(Utc::now())
                .bind(conflict_order_id)
                .execute(pool)
                .await?;

                let audit_id = new_uuid();
                sqlx::query(
                    "INSERT INTO audit_trails (id, order_id, action, operator_id, operator_name, operator_role, remark, created_at) VALUES (?, ?, 'overwrite', ?, '张登记', 'registrar', ?, ?)"
                )
                .bind(&audit_id)
                .bind(conflict_order_id)
                .bind(&registrar_id)
                .bind(format!("导入覆盖更新，来自批次 IMP-20240619001 第{}行，原服务单为首次登记，本次更新诊断和理疗项目", row))
                .bind(Utc::now())
                .execute(pool)
                .await?;
            }
        }
    }

    let notify_titles = vec![
        ("supervisor", "新理疗服务单待办理", "患者 王大明 的理疗服务单待办理"),
        ("supervisor", "理疗服务单已转办", "患者 李秀英 的理疗服务单状态已变更"),
        ("reviewer", "理疗服务单已回访", "患者 陈玉兰 的理疗服务单已回访"),
    ];

    for (role, title, content) in notify_titles {
        let user_ids: Vec<(String,)> = sqlx::query_as(
            "SELECT id FROM users WHERE role = ?"
        )
        .bind(role)
        .fetch_all(pool)
        .await?;

        for (uid,) in user_ids {
            let nid = new_uuid();
            sqlx::query(
                "INSERT INTO notifications (id, user_id, title, content, order_id, is_read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)"
            )
            .bind(&nid)
            .bind(&uid)
            .bind(title)
            .bind(content)
            .bind::<Option<&str>>(None)
            .bind(Utc::now())
            .execute(pool)
            .await?;
        }
    }

    Ok(())
}
