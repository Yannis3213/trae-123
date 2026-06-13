use sqlx::SqlitePool;
use anyhow::Result;

pub async fn init_schema(pool: &SqlitePool) -> Result<()> {
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS follow_up_records (
            id TEXT PRIMARY KEY,
            patient_name TEXT NOT NULL,
            patient_id_card TEXT,
            contact_phone TEXT,
            initial_diagnosis TEXT NOT NULL,
            follow_up_plan TEXT NOT NULL,
            next_follow_up_date TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'DRAFT',
            version INTEGER NOT NULL DEFAULT 1,
            current_handler TEXT,
            current_responsible_role TEXT,
            created_by TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            review_deadline TEXT,
            approval_deadline TEXT,
            return_count INTEGER NOT NULL DEFAULT 0,
            resubmit_count INTEGER NOT NULL DEFAULT 0,
            clinic_area TEXT
        );
        "#
    ).execute(pool).await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS attachments (
            id TEXT PRIMARY KEY,
            record_id TEXT NOT NULL,
            category TEXT NOT NULL,
            file_name TEXT NOT NULL,
            file_url TEXT NOT NULL,
            uploaded_by TEXT NOT NULL,
            uploaded_at TEXT NOT NULL,
            expire_date TEXT,
            FOREIGN KEY (record_id) REFERENCES follow_up_records(id)
        );
        "#
    ).execute(pool).await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS process_records (
            id TEXT PRIMARY KEY,
            record_id TEXT NOT NULL,
            step_order INTEGER NOT NULL DEFAULT 0,
            action TEXT NOT NULL,
            from_status TEXT NOT NULL,
            to_status TEXT NOT NULL,
            operator_id TEXT NOT NULL,
            operator_name TEXT NOT NULL,
            operator_role TEXT NOT NULL,
            comment TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (record_id) REFERENCES follow_up_records(id)
        );
        "#
    ).execute(pool).await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS audit_notes (
            id TEXT PRIMARY KEY,
            record_id TEXT NOT NULL,
            note_type TEXT NOT NULL,
            content TEXT NOT NULL,
            operator_id TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (record_id) REFERENCES follow_up_records(id)
        );
        "#
    ).execute(pool).await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS exception_logs (
            id TEXT PRIMARY KEY,
            record_id TEXT NOT NULL,
            error_code TEXT NOT NULL,
            error_message TEXT NOT NULL,
            operator_id TEXT NOT NULL,
            operator_role TEXT NOT NULL,
            attempted_action TEXT NOT NULL,
            created_at TEXT NOT NULL,
            batch_id TEXT
        );
        "#
    ).execute(pool).await?;

    let idx_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM follow_up_records"
    ).fetch_one(pool).await?;

    if idx_count == 0 {
        log::info!("Database empty, seeding initial data...");
        seed_initial_data(pool).await?;
    }

    Ok(())
}

pub async fn seed_initial_data(pool: &SqlitePool) -> Result<()> {
    use chrono::{Duration, Local, NaiveDate};
    use uuid::Uuid;
    use crate::models::*;

    let now = Local::now();
    let today = Local::now().date_naive();

    let seed_records: Vec<(&str, &str, &str, &str, chrono::NaiveDate, &str, Option<&str>, &str)> = vec![
        (
            "REC_DRAFT_001", "DRAFT", "周明辉", "高血压复诊",
            today + Duration::days(3), "u_reg_01", Some(ROLE_REGISTRAR),
            "下周三复查血压，调整用药"
        ),
        (
            "REC_DRAFT_002", "DRAFT", "吴秀兰", "糖尿病随访",
            today + Duration::days(5), "u_reg_01", Some(ROLE_REGISTRAR),
            "月中检查血糖血脂"
        ),
        (
            "REC_PENDREV_001", "PENDING_REVIEW", "孙建国", "冠心病术后复诊",
            today, "u_reg_01", Some(ROLE_SUPERVISOR),
            "支架植入术后3月复诊"
        ),
        (
            "REC_PENDREV_002", "PENDING_REVIEW", "钱丽娟", "慢性胃炎",
            today - Duration::days(1), "u_reg_01", Some(ROLE_SUPERVISOR),
            "幽门螺杆菌治疗后复查胃镜"
        ),
        (
            "REC_PENDAPP_001", "PENDING_APPROVAL", "郑国强", "脑梗恢复期",
            today - Duration::days(2), "u_sup_01", Some(ROLE_REVIEWER),
            "出院后第6周神经功能评估"
        ),
        (
            "REC_RETURNED_001", "RETURNED", "冯美玲", "甲状腺功能异常",
            today + Duration::days(7), "u_reg_01", Some(ROLE_REGISTRAR),
            "TSH复查，调整优甲乐剂量"
        ),
        (
            "REC_RESUB_001", "RESUBMITTED", "褚天保", "哮喘控制评估",
            today + Duration::days(1), "u_reg_01", Some(ROLE_SUPERVISOR),
            "肺功能检查，调整吸入剂"
        ),
        (
            "REC_ARCH_001", "ARCHIVED", "卫小红", "季节性过敏性鼻炎",
            today - Duration::days(10), "u_rev_01", None,
            "花粉季前预防性治疗"
        ),
        (
            "REC_ODUE_001", "OVERDUE", "蒋长根", "慢性阻塞性肺病",
            today - Duration::days(5), "u_sup_01", Some(ROLE_REVIEWER),
            "冬春季稳定期评估"
        ),
        (
            "REC_ODUE_002", "OVERDUE", "沈桂花", "骨质疏松随访",
            today - Duration::days(8), "u_reg_01", Some(ROLE_SUPERVISOR),
            "骨密度复查，钙剂方案调整"
        ),
    ];

    for (id, status, name, diag, next_dt, created_by, role, plan) in seed_records {
        let review_dl: Option<String> = if matches!(status, "PENDING_REVIEW" | "RESUBMITTED" | "OVERDUE")
            && matches!(role, Some(ROLE_SUPERVISOR) | Some(ROLE_REVIEWER)) {
            Some(next_dt.format("%Y-%m-%d").to_string())
        } else if matches!(status, "PENDING_REVIEW" | "RESUBMITTED") {
            Some((today + Duration::days(3)).format("%Y-%m-%d").to_string())
        } else { None };

        let approval_dl: Option<String> = if matches!(status, "PENDING_APPROVAL") {
            Some(next_dt.format("%Y-%m-%d").to_string())
        } else if matches!(status, "PENDING_APPROVAL") {
            Some((today + Duration::days(5)).format("%Y-%m-%d").to_string())
        } else { None };

        let (rev_dl, appr_dl) = (review_dl.clone(), approval_dl.clone());

        sqlx::query(
            r#"
            INSERT INTO follow_up_records (id, patient_name, initial_diagnosis, follow_up_plan,
                next_follow_up_date, status, version, current_handler, current_responsible_role,
                created_by, created_at, updated_at, review_deadline, approval_deadline,
                return_count, resubmit_count, clinic_area)
            VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, '南院区中医馆')
            "#
        )
        .bind(id).bind(name).bind(diag).bind(plan)
        .bind(next_dt.format("%Y-%m-%d").to_string())
        .bind(status)
        .bind(match role {
            Some(ROLE_SUPERVISOR) => Some("u_sup_01".to_string()),
            Some(ROLE_REVIEWER) => Some("u_rev_01".to_string()),
            Some(ROLE_REGISTRAR) => Some(created_by.to_string()),
            _ => None,
        })
        .bind(role)
        .bind(created_by)
        .bind(now.to_rfc3339()).bind(now.to_rfc3339())
        .bind(rev_dl).bind(appr_dl)
        .bind(if status == "RETURNED" { 1 } else { 0 })
        .bind(if status == "RESUBMITTED" { 1 } else { 0 })
        .execute(pool).await?;

        attach_seed_for(pool, id, status, diag, created_by).await?;
        seed_process_records(pool, id, status, created_by, name).await?;
    }

    sqlx::query(
        "UPDATE follow_up_records SET current_handler = ? WHERE id = ?"
    ).bind("u_sup_02").bind("REC_PENDREV_002").execute(pool).await?;

    sqlx::query(
        "UPDATE follow_up_records SET current_handler = ? WHERE id = ?"
    ).bind("u_rev_02").bind("REC_PENDAPP_001").execute(pool).await?;

    sqlx::query(
        "UPDATE follow_up_records SET current_handler = ?, current_responsible_role = ? WHERE id = ?"
    ).bind("u_sup_02").bind(ROLE_SUPERVISOR).bind("REC_ODUE_002").execute(pool).await?;

    sqlx::query(
        "UPDATE process_records SET operator_id = ?, operator_name = ? WHERE record_id = ? AND step_order = ?"
    ).bind("u_sup_02").bind("赵主管").bind("REC_PENDREV_002").bind(2).execute(pool).await?;

    sqlx::query(
        "UPDATE process_records SET operator_id = ?, operator_name = ? WHERE record_id = ? AND action = ?"
    ).bind("u_rev_02").bind("刘主任").bind("REC_PENDAPP_001").bind("REVIEW_PASS").execute(pool).await?;

    Ok(())
}

async fn attach_seed_for(pool: &SqlitePool, rid: &str, status: &str, diag: &str, by: &str) -> Result<()> {
    use chrono::{Duration, Local, NaiveDate};
    use uuid::Uuid;
    let now = Local::now();
    let today = now.date_naive();

    let mut items: Vec<(String, String, String, String, Option<String>)> = Vec::new();

    let mk_expire = |days: i64| -> Option<String> {
        Some((today + Duration::days(days)).format("%Y-%m-%d").to_string())
    };

    let ts_create = (now - Duration::days(14)).to_rfc3339();
    let ts_submit = (now - Duration::days(12)).to_rfc3339();
    let ts_review = (now - Duration::days(10)).to_rfc3339();
    let ts_approve = (now - Duration::days(8)).to_rfc3339();

    items.push((
        "APPOINTMENT".into(),
        format!("预约单-{}.pdf", rid),
        format!("/uploads/{}/appt.pdf", rid),
        ts_create.clone(),
        mk_expire(90),
    ));
    if !matches!(status, "DRAFT") {
        items.push((
            "COURSE".into(),
            format!("疗程记录-{}.xlsx", rid),
            format!("/uploads/{}/course.xlsx", rid),
            ts_submit.clone(),
            mk_expire(30),
        ));
    }
    if matches!(status, "PENDING_APPROVAL" | "ARCHIVED" | "OVERDUE") {
        items.push((
            "FOLLOWUP_EFFECT".into(),
            format!("效果回访-{}.doc", rid),
            format!("/uploads/{}/effect.doc", rid),
            ts_review.clone(),
            mk_expire(180),
        ));
    }
    if matches!(status, "PENDING_REVIEW" | "RESUBMITTED" | "PENDING_APPROVAL" | "ARCHIVED") {
        items.push((
            "PRESCRIPTION".into(),
            format!("处方笺-{}.png", rid),
            format!("/uploads/{}/rx.png", rid),
            ts_approve.clone(),
            mk_expire(15),
        ));
    }
    if matches!(status, "ARCHIVED") {
        items.push((
            "MEDICAL".into(),
            format!("病历摘要-{}.pdf", rid),
            format!("/uploads/{}/med.pdf", rid),
            ts_approve.clone(),
            mk_expire(365),
        ));
    }

    if matches!(status, "PENDING_REVIEW") && diag.contains("支架") {
        items.retain(|(_, _, u, _, _)| !u.contains("course"));
    }
    if matches!(status, "OVERDUE") && diag.contains("骨质疏松") {
        items.retain(|(_, _, u, _, _)| !u.contains("effect"));
    }

    for (cat, fname, furl, up_at, exp) in items {
        sqlx::query(
            "INSERT INTO attachments (id, record_id, category, file_name, file_url, uploaded_by, uploaded_at, expire_date)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(Uuid::new_v4().to_string())
        .bind(rid).bind(cat).bind(fname).bind(furl)
        .bind(by).bind(up_at).bind(exp)
        .execute(pool).await?;
    }

    Ok(())
}

async fn seed_process_records(pool: &SqlitePool, rid: &str, status: &str, created_by: &str, pname: &str) -> Result<()> {
    use chrono::{Duration, Local};
    use uuid::Uuid;
    let t0 = Local::now() - Duration::days(14);

    let users: std::collections::HashMap<&str, (&str, &str)> = [
        ("u_reg_01", ("李登记", "REGISTRAR")),
        ("u_sup_01", ("王主管", "SUPERVISOR")),
        ("u_rev_01", ("陈主任", "REVIEWER")),
    ].iter().cloned().collect();

    let mut order = 1;

    type InsTuple = (i64, String, String, String, String, String, String, Option<String>, String);

    let mut push = |action: &str, from_s: &str, to_s: &str, by: &str, comment: Option<&str>, days_ago: i64| -> InsTuple {
        let (uname, urole) = users.get(by).unwrap_or(&("系统", "SYSTEM"));
        let ts = (t0 + Duration::days(days_ago)).to_rfc3339();
        let current_order = order;
        order += 1;
        (current_order, action.to_string(), from_s.to_string(), to_s.to_string(), by.to_string(), uname.to_string(), urole.to_string(), comment.map(|s| s.to_string()), ts)
    };

    let mut inserts: Vec<InsTuple> = Vec::new();

    match status {
        "DRAFT" => {
            inserts.push(push("CREATE", "", "DRAFT", created_by, Some(&format!("初诊登记：{}", pname)), 0));
        }
        "PENDING_REVIEW" => {
            inserts.push(push("CREATE", "", "DRAFT", "u_reg_01", Some("建档案"), 0));
            inserts.push(push("SUBMIT", "DRAFT", "PENDING_REVIEW", "u_reg_01", Some("资料齐备，提交审核"), 2));
        }
        "RESUBMITTED" => {
            inserts.push(push("CREATE", "", "DRAFT", "u_reg_01", None, 0));
            inserts.push(push("SUBMIT", "DRAFT", "PENDING_REVIEW", "u_reg_01", None, 2));
            inserts.push(push("REVIEW_RETURN", "PENDING_REVIEW", "RETURNED", "u_sup_01", Some("缺少肺功能报告，请补充"), 4));
            inserts.push(push("RESUBMIT", "RETURNED", "RESUBMITTED", "u_reg_01", Some("已补充肺功能检查单"), 5));
        }
        "PENDING_APPROVAL" => {
            inserts.push(push("CREATE", "", "DRAFT", "u_reg_01", None, 0));
            inserts.push(push("SUBMIT", "DRAFT", "PENDING_REVIEW", "u_reg_01", None, 1));
            inserts.push(push("REVIEW_PASS", "PENDING_REVIEW", "PENDING_APPROVAL", "u_sup_01", Some("审核通过，呈复核"), 3));
        }
        "RETURNED" => {
            inserts.push(push("CREATE", "", "DRAFT", "u_reg_01", None, 0));
            inserts.push(push("SUBMIT", "DRAFT", "PENDING_REVIEW", "u_reg_01", None, 1));
            inserts.push(push("REVIEW_PASS", "PENDING_REVIEW", "PENDING_APPROVAL", "u_sup_01", None, 2));
            inserts.push(push("APPROVE_RETURN", "PENDING_APPROVAL", "RETURNED", "u_rev_01", Some("甲功检验单过期，请3天内复查后补正"), 3));
        }
        "ARCHIVED" => {
            inserts.push(push("CREATE", "", "DRAFT", "u_reg_01", None, 0));
            inserts.push(push("SUBMIT", "DRAFT", "PENDING_REVIEW", "u_reg_01", None, 1));
            inserts.push(push("REVIEW_PASS", "PENDING_REVIEW", "PENDING_APPROVAL", "u_sup_01", None, 2));
            inserts.push(push("APPROVE_PASS", "PENDING_APPROVAL", "ARCHIVED", "u_rev_01", Some("已复核归档"), 4));
        }
        "OVERDUE" => {
            if pname.contains("蒋") {
                inserts.push(push("CREATE", "", "DRAFT", "u_reg_01", None, 0));
                inserts.push(push("SUBMIT", "DRAFT", "PENDING_REVIEW", "u_reg_01", None, 1));
                inserts.push(push("REVIEW_PASS", "PENDING_REVIEW", "PENDING_APPROVAL", "u_sup_01", None, 3));
                inserts.push(push("MARK_OVERDUE", "PENDING_APPROVAL", "OVERDUE", "u_sup_01", Some("超期未复核"), 9));
            } else {
                inserts.push(push("CREATE", "", "DRAFT", "u_reg_01", None, 0));
                inserts.push(push("SUBMIT", "DRAFT", "PENDING_REVIEW", "u_reg_01", None, 1));
                inserts.push(push("MARK_OVERDUE", "PENDING_REVIEW", "OVERDUE", "u_reg_01", Some("超期未审核"), 11));
            }
        }
        _ => {}
    }

    let q = "INSERT INTO process_records (id, record_id, step_order, action, from_status, to_status, operator_id, operator_name, operator_role, comment, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
    for (step_order, action, from_s, to_s, by, uname, urole, comment, ts) in inserts {
        sqlx::query(q)
            .bind(Uuid::new_v4().to_string()).bind(rid).bind(step_order)
            .bind(action).bind(from_s).bind(to_s).bind(by).bind(uname).bind(urole)
            .bind(comment).bind(ts)
            .execute(pool).await?;
    }

    Ok(())
}

pub async fn check_indexes(pool: &SqlitePool) -> Result<()> {
    let _ = sqlx::query("CREATE INDEX IF NOT EXISTS idx_rec_status ON follow_up_records(status)").execute(pool).await?;
    let _ = sqlx::query("CREATE INDEX IF NOT EXISTS idx_rec_role ON follow_up_records(current_responsible_role)").execute(pool).await?;
    let _ = sqlx::query("CREATE INDEX IF NOT EXISTS idx_rec_handler ON follow_up_records(current_handler)").execute(pool).await?;
    let _ = sqlx::query("CREATE INDEX IF NOT EXISTS idx_attach_rec ON attachments(record_id)").execute(pool).await?;
    let _ = sqlx::query("CREATE INDEX IF NOT EXISTS idx_proc_rec ON process_records(record_id)").execute(pool).await?;
    let _ = sqlx::query("CREATE INDEX IF NOT EXISTS idx_exc_rec ON exception_logs(record_id)").execute(pool).await?;
    Ok(())
}
