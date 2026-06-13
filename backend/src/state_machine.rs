use chrono::{Duration, Local};
use sqlx::SqlitePool;
use uuid::Uuid;
use crate::models::*;
use crate::auth::*;

pub struct TransitionResult {
    pub success: bool,
    pub error: Option<String>,
    pub new_status: Option<String>,
    pub new_version: Option<i64>,
    pub process_id: Option<String>,
}

pub async fn transition(
    pool: &SqlitePool,
    record_id: &str,
    action: &str,
    operator_id: &str,
    expected_version: i64,
    comment: Option<&str>,
    new_attachments: &[AttachmentReq],
    batch_id: Option<&str>,
) -> TransitionResult {
    let result: Result<TransitionResult, anyhow::Error> = (|| async move {
        let mut tx = pool.begin().await?;

        let rec: Option<FollowUpRecord> = sqlx::query_as::<_, FollowUpRecord>(
            "SELECT * FROM follow_up_records WHERE id = ?"
        )
        .bind(record_id)
        .fetch_optional(&mut *tx)
        .await?;

        let rec = match rec {
            Some(r) => r,
            None => {
                tx.commit().await?;
                return Ok(TransitionResult { success: false, error: Some("记录不存在".into()), new_status: None, new_version: None, process_id: None });
            }
        };

        if rec.version != expected_version {
            tx.commit().await?;
            return Ok(TransitionResult {
                success: false,
                error: Some(format!("版本冲突：当前版本v{}，你提交的是v{}，请刷新后重试", rec.version, expected_version)),
                new_status: None, new_version: None, process_id: None,
            });
        }

        let urole = match user_role(operator_id) {
            Some(r) => r,
            None => {
                tx.commit().await?;
                return Ok(TransitionResult { success: false, error: Some("无效操作员".into()), new_status: None, new_version: None, process_id: None });
            }
        };

        let perm = can_act_on(action, &urole, &rec.status, rec.current_responsible_role.as_deref(), rec.current_handler.as_deref(), operator_id);
        if !perm.allowed {
            log_exception(&mut tx, record_id, if action.contains("OVERDUE") { "PERM_OVERDUE_PUSH" } else { "PERMISSION_DENIED" },
                &perm.message, operator_id, &urole, action, batch_id).await?;
            tx.commit().await?;
            return Ok(TransitionResult { success: false, error: Some(perm.message), new_status: None, new_version: None, process_id: None });
        }

        let existing_attachments: Vec<Attachment> = sqlx::query_as::<_, Attachment>(
            "SELECT * FROM attachments WHERE record_id = ? ORDER BY uploaded_at ASC"
        ).bind(record_id).fetch_all(&mut *tx).await?;

        let mut all_attachments = existing_attachments.clone();
        let now_ts = Local::now();
        for (i, a) in new_attachments.iter().enumerate() {
            all_attachments.push(Attachment {
                id: Uuid::new_v4().to_string(),
                record_id: record_id.to_string(),
                category: a.category.clone(),
                file_name: a.file_name.clone(),
                file_url: a.file_url.clone(),
                uploaded_by: operator_id.to_string(),
                uploaded_at: now_ts + Duration::seconds(i as i64),
                expire_date: None,
            });
        }

        let ev_chk = validate_evidence_for_action(&all_attachments, action, &rec.next_follow_up_date);
        if !ev_chk.ok {
            let msg = format!("证据校验失败：{}", ev_chk.details.join("；"));
            log_exception(&mut tx, record_id, "EVIDENCE_CHECK_FAILED", &msg, operator_id, &urole, action, batch_id).await?;
            tx.commit().await?;
            return Ok(TransitionResult { success: false, error: Some(msg), new_status: None, new_version: None, process_id: None });
        }

        let (from_status, to_status, new_resp_role, new_handler) = match action {
            "SUBMIT" => {
                let to = if rec.return_count > 0 && rec.status == STATUS_RETURNED { STATUS_RESUBMITTED } else { STATUS_PENDING_REVIEW };
                (rec.status.clone(), to.to_string(), Some(ROLE_SUPERVISOR.to_string()), Some("u_sup_01".to_string()))
            }
            "RESUBMIT" => (rec.status.clone(), STATUS_RESUBMITTED.to_string(), Some(ROLE_SUPERVISOR.to_string()), Some("u_sup_01".to_string())),
            "REVIEW_PASS" => (rec.status.clone(), STATUS_PENDING_APPROVAL.to_string(), Some(ROLE_REVIEWER.to_string()), Some("u_rev_01".to_string())),
            "REVIEW_RETURN" => (rec.status.clone(), STATUS_RETURNED.to_string(), Some(ROLE_REGISTRAR.to_string()), Some(rec.created_by.clone())),
            "APPROVE_PASS" | "ARCHIVE" => (rec.status.clone(), STATUS_ARCHIVED.to_string(), None, None),
            "APPROVE_RETURN" => (rec.status.clone(), STATUS_RETURNED.to_string(), Some(ROLE_REGISTRAR.to_string()), Some(rec.created_by.clone())),
            "MARK_OVERDUE" => (rec.status.clone(), STATUS_OVERDUE.to_string(), rec.current_responsible_role.clone(), rec.current_handler.clone()),
            "BATCH_OVERDUE_PUSH" => {
                match rec.status.as_str() {
                    STATUS_OVERDUE => {
                        if rec.current_responsible_role.as_deref() == Some(ROLE_SUPERVISOR) {
                            (rec.status.clone(), STATUS_PENDING_APPROVAL.to_string(), Some(ROLE_REVIEWER.to_string()), Some("u_rev_01".to_string()))
                        } else if rec.current_responsible_role.as_deref() == Some(ROLE_REVIEWER) {
                            let msg = "跨角色拦截：该记录处于待复核，需由复核负责人（院区主任）推进".to_string();
                            log_exception(&mut tx, record_id, "CROSS_ROLE_BLOCK", &msg, operator_id, &urole, action, batch_id).await?;
                            tx.commit().await?;
                            return Ok(TransitionResult { success: false, error: Some(msg), new_status: None, new_version: None, process_id: None });
                        } else {
                            let msg = "该逾期记录当前无负责角色，无法推进".to_string();
                            log_exception(&mut tx, record_id, "NO_RESPONSIBLE", &msg, operator_id, &urole, action, batch_id).await?;
                            tx.commit().await?;
                            return Ok(TransitionResult { success: false, error: Some(msg), new_status: None, new_version: None, process_id: None });
                        }
                    }
                    _ => {
                        let msg = format!("状态冲突：只有已逾期记录可批量推进，当前为{}", status_name(&rec.status));
                        log_exception(&mut tx, record_id, "STATUS_CONFLICT", &msg, operator_id, &urole, action, batch_id).await?;
                        tx.commit().await?;
                        return Ok(TransitionResult { success: false, error: Some(msg), new_status: None, new_version: None, process_id: None });
                    }
                }
            }
            _ => {
                tx.commit().await?;
                return Ok(TransitionResult { success: false, error: Some("未知动作".into()), new_status: None, new_version: None, process_id: None });
            }
        };

        let new_version = rec.version + 1;
        let now = Local::now();

        let (rev_dl, appr_dl) = match to_status.as_str() {
            STATUS_PENDING_REVIEW | STATUS_RESUBMITTED => {
                (Some((now.date_naive() + Duration::days(3)).format("%Y-%m-%d").to_string()), None)
            }
            STATUS_PENDING_APPROVAL => {
                (rec.review_deadline.clone(), Some((now.date_naive() + Duration::days(5)).format("%Y-%m-%d").to_string()))
            }
            STATUS_RETURNED => (None, None),
            STATUS_ARCHIVED => (None, None),
            STATUS_OVERDUE => (rec.review_deadline.clone(), rec.approval_deadline.clone()),
            _ => (rec.review_deadline.clone(), rec.approval_deadline.clone()),
        };

        let new_return_count = if matches!(action, "REVIEW_RETURN" | "APPROVE_RETURN") {
            rec.return_count + 1
        } else { rec.return_count };

        let new_resubmit_count = if matches!(action, "RESUBMIT") {
            rec.resubmit_count + 1
        } else if matches!(action, "SUBMIT") && rec.status == STATUS_RETURNED {
            rec.resubmit_count + 1
        } else { rec.resubmit_count };

        sqlx::query(
            r#"
            UPDATE follow_up_records SET
                status = ?, version = ?, current_handler = ?, current_responsible_role = ?,
                updated_at = ?, review_deadline = ?, approval_deadline = ?,
                return_count = ?, resubmit_count = ?
            WHERE id = ? AND version = ?
            "#
        )
        .bind(&to_status).bind(new_version).bind(new_handler.as_deref()).bind(new_resp_role.as_deref())
        .bind(now.to_rfc3339()).bind(rev_dl).bind(appr_dl)
        .bind(new_return_count).bind(new_resubmit_count)
        .bind(record_id).bind(expected_version)
        .execute(&mut *tx).await?;

        for a in new_attachments {
            use chrono::{Duration, NaiveDate};
            let exp = match a.category.as_str() {
                ATCH_APPOINTMENT => Some((Local::now().date_naive() + Duration::days(90)).format("%Y-%m-%d").to_string()),
                ATCH_COURSE => Some((Local::now().date_naive() + Duration::days(30)).format("%Y-%m-%d").to_string()),
                ATCH_FOLLOWUP_EFFECT => Some((Local::now().date_naive() + Duration::days(180)).format("%Y-%m-%d").to_string()),
                ATCH_PRESCRIPTION => Some((Local::now().date_naive() + Duration::days(15)).format("%Y-%m-%d").to_string()),
                ATCH_MEDICAL => Some((Local::now().date_naive() + Duration::days(365)).format("%Y-%m-%d").to_string()),
                _ => None,
            };
            sqlx::query(
                "INSERT INTO attachments (id, record_id, category, file_name, file_url, uploaded_by, uploaded_at, expire_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
            )
            .bind(Uuid::new_v4().to_string()).bind(record_id).bind(&a.category).bind(&a.file_name).bind(&a.file_url)
            .bind(operator_id).bind(now.to_rfc3339()).bind(exp)
            .execute(&mut *tx).await?;
        }

        if !new_attachments.is_empty() {
            let cat_names: Vec<String> = new_attachments.iter().map(|a| {
                let cn = match a.category.as_str() {
                    ATCH_APPOINTMENT => "预约凭证",
                    ATCH_COURSE => "疗程记录",
                    ATCH_FOLLOWUP_EFFECT => "复诊疗效",
                    ATCH_PRESCRIPTION => "处方笺",
                    ATCH_MEDICAL => "病历",
                    _ => "其他",
                };
                let exp = match a.category.as_str() {
                    ATCH_APPOINTMENT => (Local::now().date_naive() + chrono::Duration::days(90)).format("%Y-%m-%d").to_string(),
                    ATCH_COURSE => (Local::now().date_naive() + chrono::Duration::days(30)).format("%Y-%m-%d").to_string(),
                    ATCH_FOLLOWUP_EFFECT => (Local::now().date_naive() + chrono::Duration::days(180)).format("%Y-%m-%d").to_string(),
                    ATCH_PRESCRIPTION => (Local::now().date_naive() + chrono::Duration::days(15)).format("%Y-%m-%d").to_string(),
                    ATCH_MEDICAL => (Local::now().date_naive() + chrono::Duration::days(365)).format("%Y-%m-%d").to_string(),
                    _ => "无".into(),
                };
                format!("{}（{}，有效期至 {}）", a.file_name, cn, exp)
            }).collect();
            let note = format!("上传 {} 个附件：{}", new_attachments.len(), cat_names.join("；"));
            sqlx::query(
                "INSERT INTO audit_notes (id, record_id, note_type, content, operator_id, created_at) VALUES (?, ?, 'ATTACHMENT_NOTE', ?, ?, ?)"
            )
            .bind(Uuid::new_v4().to_string()).bind(record_id).bind(&note)
            .bind(operator_id).bind(now.to_rfc3339())
            .execute(&mut *tx).await?;
        }

        let max_order: Option<i64> = sqlx::query_scalar(
            "SELECT MAX(step_order) FROM process_records WHERE record_id = ?"
        ).bind(record_id).fetch_optional(&mut *tx).await?;
        let step_order = max_order.unwrap_or(0) + 1;
        let proc_id = Uuid::new_v4().to_string();
        let uname = user_name(operator_id);

        sqlx::query(
            "INSERT INTO process_records (id, record_id, step_order, action, from_status, to_status, operator_id, operator_name, operator_role, comment, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(&proc_id).bind(record_id).bind(step_order)
        .bind(action).bind(&from_status).bind(&to_status)
        .bind(operator_id).bind(&uname).bind(&urole)
        .bind(comment).bind(now.to_rfc3339())
        .execute(&mut *tx).await?;

        if matches!(action, "REVIEW_RETURN" | "APPROVE_RETURN") {
            let note = format!("退回补正原因：{}", comment.unwrap_or("无"));
            sqlx::query(
                "INSERT INTO audit_notes (id, record_id, note_type, content, operator_id, created_at) VALUES (?, ?, 'RETURN_NOTE', ?, ?, ?)"
            )
            .bind(Uuid::new_v4().to_string()).bind(record_id).bind(note)
            .bind(operator_id).bind(now.to_rfc3339())
            .execute(&mut *tx).await?;
        }

        tx.commit().await?;

        Ok(TransitionResult {
            success: true,
            error: None,
            new_status: Some(to_status),
            new_version: Some(new_version),
            process_id: Some(proc_id),
        })
    })().await;

    result.unwrap_or_else(|e| {
        log::error!("transition error: {:?}", e);
        TransitionResult { success: false, error: Some(format!("系统错误：{:?}", e)), new_status: None, new_version: None, process_id: None }
    })
}

async fn log_exception(
    tx: &mut sqlx::Transaction<'_, sqlx::Sqlite>,
    record_id: &str,
    code: &str,
    msg: &str,
    operator_id: &str,
    urole: &str,
    action: &str,
    batch_id: Option<&str>,
) -> Result<(), anyhow::Error> {
    let now = Local::now();
    sqlx::query(
        "INSERT INTO exception_logs (id, record_id, error_code, error_message, operator_id, operator_role, attempted_action, created_at, batch_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(Uuid::new_v4().to_string()).bind(record_id).bind(code).bind(msg)
    .bind(operator_id).bind(urole).bind(action)
    .bind(now.to_rfc3339()).bind(batch_id)
    .execute(&mut **tx).await?;
    Ok(())
}

pub async fn create_record(
    pool: &SqlitePool,
    req: &CreateRecordReq,
) -> Result<String, anyhow::Error> {
    let id = format!("REC_{}", Uuid::new_v4().to_string().split('-').next().unwrap_or("NEW")).to_uppercase();
    let now = Local::now();
    let urole = user_role(&req.operator_id).unwrap_or(ROLE_REGISTRAR.to_string());

    if urole != ROLE_REGISTRAR {
        anyhow::bail!("跨角色拦截：只有复诊登记员可新建记录");
    }

    let nd = chrono::NaiveDate::parse_from_str(&req.next_follow_up_date, "%Y-%m-%d")
        .unwrap_or_else(|_| now.date_naive() + Duration::days(7));

    sqlx::query(
        r#"
        INSERT INTO follow_up_records (id, patient_name, patient_id_card, contact_phone, initial_diagnosis, follow_up_plan,
            next_follow_up_date, status, version, current_handler, current_responsible_role,
            created_by, created_at, updated_at, review_deadline, approval_deadline, return_count, resubmit_count, clinic_area)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'DRAFT', 1, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)
        "#
    )
    .bind(&id).bind(&req.patient_name).bind(req.patient_id_card.as_deref()).bind(req.contact_phone.as_deref())
    .bind(&req.initial_diagnosis).bind(&req.follow_up_plan)
    .bind(nd.format("%Y-%m-%d").to_string())
    .bind(Some(&req.operator_id)).bind(Some(ROLE_REGISTRAR))
    .bind(&req.operator_id).bind(now.to_rfc3339()).bind(now.to_rfc3339())
    .bind::<Option<String>>(None).bind::<Option<String>>(None)
    .bind(req.clinic_area.as_deref().unwrap_or("南院区中医馆"))
    .execute(pool).await?;

    if let Some(atts) = &req.attachments {
        for a in atts {
            use chrono::{Duration, NaiveDate};
            let exp = match a.category.as_str() {
                ATCH_APPOINTMENT => Some((Local::now().date_naive() + Duration::days(90)).format("%Y-%m-%d").to_string()),
                ATCH_COURSE => Some((Local::now().date_naive() + Duration::days(30)).format("%Y-%m-%d").to_string()),
                ATCH_FOLLOWUP_EFFECT => Some((Local::now().date_naive() + Duration::days(180)).format("%Y-%m-%d").to_string()),
                ATCH_PRESCRIPTION => Some((Local::now().date_naive() + Duration::days(15)).format("%Y-%m-%d").to_string()),
                ATCH_MEDICAL => Some((Local::now().date_naive() + Duration::days(365)).format("%Y-%m-%d").to_string()),
                _ => None,
            };
            sqlx::query(
                "INSERT INTO attachments (id, record_id, category, file_name, file_url, uploaded_by, uploaded_at, expire_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
            )
            .bind(Uuid::new_v4().to_string()).bind(&id).bind(&a.category).bind(&a.file_name).bind(&a.file_url)
            .bind(&req.operator_id).bind(now.to_rfc3339()).bind(exp)
            .execute(pool).await?;
        }

        if !atts.is_empty() {
            let cat_names: Vec<String> = atts.iter().map(|a| {
                let cn = match a.category.as_str() {
                    ATCH_APPOINTMENT => "预约凭证",
                    ATCH_COURSE => "疗程记录",
                    ATCH_FOLLOWUP_EFFECT => "复诊疗效",
                    ATCH_PRESCRIPTION => "处方笺",
                    ATCH_MEDICAL => "病历",
                    _ => "其他",
                };
                let exp = match a.category.as_str() {
                    ATCH_APPOINTMENT => (Local::now().date_naive() + chrono::Duration::days(90)).format("%Y-%m-%d").to_string(),
                    ATCH_COURSE => (Local::now().date_naive() + chrono::Duration::days(30)).format("%Y-%m-%d").to_string(),
                    ATCH_FOLLOWUP_EFFECT => (Local::now().date_naive() + chrono::Duration::days(180)).format("%Y-%m-%d").to_string(),
                    ATCH_PRESCRIPTION => (Local::now().date_naive() + chrono::Duration::days(15)).format("%Y-%m-%d").to_string(),
                    ATCH_MEDICAL => (Local::now().date_naive() + chrono::Duration::days(365)).format("%Y-%m-%d").to_string(),
                    _ => "无".into(),
                };
                format!("{}（{}，有效期至 {}）", a.file_name, cn, exp)
            }).collect();
            let note = format!("上传 {} 个附件：{}", atts.len(), cat_names.join("；"));
            sqlx::query(
                "INSERT INTO audit_notes (id, record_id, note_type, content, operator_id, created_at) VALUES (?, ?, 'ATTACHMENT_NOTE', ?, ?, ?)"
            )
            .bind(Uuid::new_v4().to_string()).bind(&id).bind(&note)
            .bind(&req.operator_id).bind(now.to_rfc3339())
            .execute(pool).await?;
        }
    }

    let proc_id = Uuid::new_v4().to_string();
    let uname = user_name(&req.operator_id);
    sqlx::query(
        "INSERT INTO process_records (id, record_id, step_order, action, from_status, to_status, operator_id, operator_name, operator_role, comment, created_at) VALUES (?, ?, 1, 'CREATE', '', 'DRAFT', ?, ?, ?, ?, ?)"
    )
    .bind(proc_id).bind(&id).bind(&req.operator_id).bind(&uname).bind(&urole)
    .bind(Some("登记建档".to_string())).bind(now.to_rfc3339())
    .execute(pool).await?;

    Ok(id)
}
