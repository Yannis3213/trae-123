use crate::models::{AnomalyCategory, ExpiryGroup, TaskStatus};
use chrono::{Duration, Utc};
use sqlx::SqlitePool;
use uuid::Uuid;

pub async fn seed_sample_data(pool: &SqlitePool) -> Result<(), String> {
    let count: Option<i64> = sqlx::query_scalar("SELECT COUNT(*) FROM renewal_tasks")
        .fetch_optional(pool)
        .await
        .map_err(|e| e.to_string())?;

    if count.unwrap_or(0) > 0 {
        return Ok(());
    }

    let now = Utc::now();

    let sample_tasks: Vec<(&str, &str, &str, f64, chrono::DateTime<Utc>, TaskStatus,
        Option<&str>, Option<&str>, Option<&str>, Option<&str>, chrono::DateTime<Utc>)> = vec![
        (
            "RN202606001", "华东智造科技有限公司", "HT2024010088", 580000.0_f64,
            now + Duration::days(25),
            TaskStatus::PendingVerification,
            Some("auditor01"), Some("renewal_auditor"),
            Some("csm01"), Some("consultant01"),
            now + Duration::days(10),
        ),
        (
            "RN202606002", "北方数据服务集团", "HT2024020102", 1260000.0_f64,
            now + Duration::days(12),
            TaskStatus::VerificationFailed,
            Some("registrar01"), Some("renewal_registrar"),
            Some("csm01"), Some("consultant01"),
            now + Duration::days(5),
        ),
        (
            "RN202606003", "南方创新软件股份", "HT2024030215", 320000.0_f64,
            now + Duration::days(60),
            TaskStatus::Verified,
            Some("auditor01"), Some("renewal_auditor"),
            Some("csm01"), None,
            now + Duration::days(20),
        ),
        (
            "RN202606004", "云端互联教育科技", "HT2024040067", 890000.0_f64,
            now + Duration::days(5),
            TaskStatus::PendingReview,
            Some("reviewer01"), Some("cs_review_lead"),
            None, Some("consultant01"),
            now + Duration::days(2),
        ),
        (
            "RN202606005", "蓝海医疗信息系统", "HT2023050033", 1750000.0_f64,
            now - Duration::days(3),
            TaskStatus::PendingVerification,
            Some("auditor01"), Some("renewal_auditor"),
            Some("csm01"), Some("consultant01"),
            now - Duration::days(1),
        ),
        (
            "RN202606006", "锦绣物流智能平台", "HT2024060188", 450000.0_f64,
            now + Duration::days(90),
            TaskStatus::Archived,
            None, None,
            Some("csm01"), None,
            now - Duration::days(5),
        ),
        (
            "RN202606007", "星辰文化传媒集团", "HT2024070099", 720000.0_f64,
            now + Duration::days(7),
            TaskStatus::Draft,
            Some("registrar01"), Some("renewal_registrar"),
            None, Some("consultant01"),
            now + Duration::days(3),
        ),
        (
            "RN202606008", "九鼎金融风控科技", "HT2024080234", 2180000.0_f64,
            now - Duration::days(15),
            TaskStatus::VerificationFailed,
            Some("registrar01"), Some("renewal_registrar"),
            Some("csm01"), Some("consultant01"),
            now - Duration::days(10),
        ),
    ];

    for (task_no, customer, contract, amount, expiry, status, handler, handler_role,
        csm, consultant, deadline) in sample_tasks
    {
        let task_id = Uuid::new_v4();
        sqlx::query(
            r#"INSERT INTO renewal_tasks
            (id, task_no, customer_name, contract_no, renewal_amount, expiry_date,
             status, current_handler, current_handler_role, assignee_csm,
             assignee_consultant, owner_dept, version, created_at, updated_at, deadline)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '客户成功一部', 1, ?, ?, ?)"#
        )
        .bind(task_id.to_string())
        .bind(task_no)
        .bind(customer)
        .bind(contract)
        .bind(amount)
        .bind(expiry.to_rfc3339())
        .bind(status.as_str())
        .bind(handler)
        .bind(handler_role)
        .bind(csm)
        .bind(consultant)
        .bind(now.to_rfc3339())
        .bind(now.to_rfc3339())
        .bind(deadline.to_rfc3339())
        .execute(pool)
        .await
        .map_err(|e| e.to_string())?;

        match status {
            TaskStatus::PendingVerification | TaskStatus::Verified |
            TaskStatus::PendingReview | TaskStatus::Archived => {
                seed_complete_material(pool, &task_id, customer, csm, consultant).await?;
            }
            TaskStatus::VerificationFailed | TaskStatus::ReviewFailed => {
                seed_partial_material(pool, &task_id, customer).await?;
            }
            _ => {}
        }

        if matches!(status, TaskStatus::PendingVerification) && now > expiry {
            let anomaly_id = Uuid::new_v4();
            sqlx::query(
                r#"INSERT INTO anomaly_records
                (id, task_id, category, description, detected_at, detected_by, resolved)
                VALUES (?, ?, ?, ?, ?, 'system', 0)"#
            )
            .bind(anomaly_id.to_string())
            .bind(task_id.to_string())
            .bind(AnomalyCategory::Timeline.as_str())
            .bind(format!("合同已逾期{}天，请尽快处理", (now - expiry).num_days()))
            .bind(now.to_rfc3339())
            .execute(pool)
            .await
            .map_err(|e| e.to_string())?;
        }

        if matches!(status, TaskStatus::VerificationFailed) {
            let process_id = Uuid::new_v4();
            sqlx::query(
                r#"INSERT INTO processing_records
                (id, task_id, action, from_status, to_status, handler, handler_role,
                 opinion, processed_at, version_before, version_after)
                VALUES (?, ?, '核验失败', 'pending_verification', 'verification_failed',
                        'auditor01', 'renewal_auditor', ?, ?, 1, 2)"#
            )
            .bind(process_id.to_string())
            .bind(task_id.to_string())
            .bind(format!(
                "核验不通过：{}。请续费登记员补正客户跟进记录和商务确认函签字页后重新提交。",
                if customer.contains("北方") { "商务确认函未签字" } else { "跟进记录缺失最近两周内容" }
            ))
            .bind(now.to_rfc3339())
            .execute(pool)
            .await
            .map_err(|e| e.to_string())?;

            let audit_id = Uuid::new_v4();
            sqlx::query(
                r#"INSERT INTO audit_notes
                (id, task_id, content, author, author_role, created_at, record_type)
                VALUES (?, ?, ?, 'auditor01', 'renewal_auditor', ?, 'reject')"#
            )
            .bind(audit_id.to_string())
            .bind(task_id.to_string())
            .bind("系统自动记录：核验退回，已通知登记员补正相关材料")
            .bind(now.to_rfc3339())
            .execute(pool)
            .await
            .map_err(|e| e.to_string())?;
        }

        if matches!(status, TaskStatus::Archived) {
            let process_id = Uuid::new_v4();
            sqlx::query(
                r#"INSERT INTO processing_records
                (id, task_id, action, from_status, to_status, handler, handler_role,
                 opinion, processed_at, version_before, version_after)
                VALUES (?, ?, '复核归档', 'pending_review', 'archived',
                        'reviewer01', 'cs_review_lead',
                        '材料完整，流程合规，同意归档。续费金额45万元，合同续约3年。',
                        ?, 3, 4)"#
            )
            .bind(process_id.to_string())
            .bind(task_id.to_string())
            .bind(deadline.to_rfc3339())
            .execute(pool)
            .await
            .map_err(|e| e.to_string())?;
        }
    }

    Ok(())
}

async fn seed_complete_material(
    pool: &SqlitePool,
    task_id: &Uuid,
    customer: &str,
    _csm: Option<&str>,
    _consultant: Option<&str>,
) -> Result<(), String> {
    let now = Utc::now();

    let risk_id = Uuid::new_v4();
    let attach1_id = Uuid::new_v4();
    sqlx::query(
        r#"INSERT INTO renewal_risks
        (id, task_id, risk_level, risk_description, mitigation_plan,
         assessment_date, assessor, evidence_attachment_id)
        VALUES (?, ?, ?, ?, ?, ?, 'csm01', ?)"#
    )
    .bind(risk_id.to_string())
    .bind(task_id.to_string())
    .bind("中")
    .bind(format!("{}存在竞品接触迹象，采购决策流程可能延长", customer))
    .bind("增加上门拜访频次，安排技术专家交流会，提前准备定制化方案")
    .bind(now.to_rfc3339())
    .bind(attach1_id.to_string())
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;

    sqlx::query(
        r#"INSERT INTO attachments
        (id, task_id, file_name, file_type, file_size, uploaded_by, uploaded_at, category)
        VALUES (?, ?, '风险评估报告.pdf', 'application/pdf', 2048576, 'csm01', ?, 'risk')"#
    )
    .bind(attach1_id.to_string())
    .bind(task_id.to_string())
    .bind(now.to_rfc3339())
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;

    for i in 0..3 {
        let follow_id = Uuid::new_v4();
        let attach_id = Uuid::new_v4();
        let follow_date = now - Duration::days((i * 7 + 1) as i64);
        sqlx::query(
            r#"INSERT INTO follow_up_records
            (id, task_id, follow_up_date, content, customer_feedback, next_step,
             handler, handler_role, evidence_attachment_id)
            VALUES (?, ?, ?, ?, ?, ?, 'csm01', 'customer_success_manager', ?)"#
        )
        .bind(follow_id.to_string())
        .bind(task_id.to_string())
        .bind(follow_date.to_rfc3339())
        .bind(match i {
            0 => format!("与{}CEO及CTO开展续约意向沟通，回顾本财年服务成效", customer),
            1 => "产品总监上门，现场演示新功能Roadmap，收集定制需求".to_string(),
            2 => "商务谈判：续约3年，总价含15%服务升级包".to_string(),
            _ => unreachable!(),
        })
        .bind(match i {
            0 => "客户对本财年服务整体满意，原则上同意续约，需等内部审批流程".to_string(),
            1 => "客户对新功能非常感兴趣，已将定制需求纳入采购考量".to_string(),
            2 => "商务条款已基本达成一致，等待客户法务审核合同".to_string(),
            _ => unreachable!(),
        })
        .bind(match i {
            0 => "下周安排技术团队上门做价值交付回顾".to_string(),
            1 => "两周内出具定制化方案报价单，启动商务流程".to_string(),
            2 => "催办客户合同审核，争取本周内签署".to_string(),
            _ => unreachable!(),
        })
        .bind(attach_id.to_string())
        .execute(pool)
        .await
        .map_err(|e| e.to_string())?;

        sqlx::query(
            r#"INSERT INTO attachments
            (id, task_id, file_name, file_type, file_size, uploaded_by, uploaded_at, category)
            VALUES (?, ?, ?, 'image/png', 1024000, 'csm01', ?, 'followup')"#
        )
        .bind(attach_id.to_string())
        .bind(task_id.to_string())
        .bind(format!("跟进记录-{}.png", i + 1))
        .bind(now.to_rfc3339())
        .execute(pool)
        .await
        .map_err(|e| e.to_string())?;
    }

    let bc_id = Uuid::new_v4();
    let signed_attach_id = Uuid::new_v4();
    sqlx::query(
        r#"INSERT INTO business_confirmations
        (id, task_id, confirmed, confirmation_date, confirmer,
         renewal_terms, discount_rate, signed_attachment_id, remarks)
        VALUES (?, ?, 1, ?, 'auditor01', ?, 0.08, ?, '客户方已加盖公章确认')"#
    )
    .bind(bc_id.to_string())
    .bind(task_id.to_string())
    .bind(now.to_rfc3339())
    .bind("续约3年，年服务费用含15%技术升级包，支持季度付款")
    .bind(signed_attach_id.to_string())
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;

    sqlx::query(
        r#"INSERT INTO attachments
        (id, task_id, file_name, file_type, file_size, uploaded_by, uploaded_at, category)
        VALUES (?, ?, '商务确认函-已签字.pdf', 'application/pdf', 3072000, 'auditor01', ?, 'confirmation')"#
    )
    .bind(signed_attach_id.to_string())
    .bind(task_id.to_string())
    .bind(now.to_rfc3339())
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;

    Ok(())
}

async fn seed_partial_material(
    pool: &SqlitePool,
    task_id: &Uuid,
    _customer: &str,
) -> Result<(), String> {
    let now = Utc::now();

    let risk_id = Uuid::new_v4();
    sqlx::query(
        r#"INSERT INTO renewal_risks
        (id, task_id, risk_level, risk_description, mitigation_plan,
         assessment_date, assessor, evidence_attachment_id)
        VALUES (?, ?, '高', '客户预算被砍，续约金额存在30%下浮风险',
                '准备降配方案和分阶段付款选项，协调销售侧共同推进',
                ?, 'csm01', NULL)"#
    )
    .bind(risk_id.to_string())
    .bind(task_id.to_string())
    .bind(now.to_rfc3339())
    .execute(pool)
    .await
    .map_err(|e| e.to_string())?;

    Ok(())
}

pub fn classify_expiry(expiry: chrono::DateTime<Utc>) -> ExpiryGroup {
    let now = Utc::now();
    if expiry < now {
        ExpiryGroup::Overdue
    } else if (expiry - now).num_days() <= 15 {
        ExpiryGroup::Imminent
    } else {
        ExpiryGroup::Normal
    }
}
