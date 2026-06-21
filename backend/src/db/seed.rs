use anyhow::Result;
use bcrypt::{hash, DEFAULT_COST};
use chrono::{DateTime, Duration, Utc};
use sqlx::SqlitePool;

use super::schema::new_uuid;

pub async fn seed(pool: &SqlitePool) -> Result<()> {
    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users")
        .fetch_one(pool)
        .await?;
    if count > 0 {
        return Ok(());
    }

    let adjuster_id = new_uuid();
    let confirmer_id = new_uuid();
    let registrar_id = new_uuid();
    let admin_id = new_uuid();

    let pw_hash = hash("123456", DEFAULT_COST)?;
    let now = Utc::now();

    sqlx::query(
        r#"
        INSERT INTO users (id, username, password_hash, role, name, department, created_at)
        VALUES (?, ?, ?, 'budget_adjuster', ?, '财务处', ?)
        "#,
    )
    .bind(&adjuster_id)
    .bind("adjuster01")
    .bind(&pw_hash)
    .bind("张三")
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO users (id, username, password_hash, role, name, department, created_at)
        VALUES (?, ?, ?, 'dept_confirmer', ?, '科研处', ?)
        "#,
    )
    .bind(&confirmer_id)
    .bind("confirmer01")
    .bind(&pw_hash)
    .bind("李四")
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO users (id, username, password_hash, role, name, department, created_at)
        VALUES (?, ?, ?, 'registrar', ?, '党政办', ?)
        "#,
    )
    .bind(&registrar_id)
    .bind("registrar01")
    .bind(&pw_hash)
    .bind("王五")
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO users (id, username, password_hash, role, name, department, created_at)
        VALUES (?, ?, ?, 'admin', ?, '信息中心', ?)
        "#,
    )
    .bind(&admin_id)
    .bind("admin")
    .bind(&pw_hash)
    .bind("管理员")
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    type DocTuple<'a> = (
        &'a str, &'a str, &'a str, f64, f64, &'a str, &'a str,
        Option<&'a String>, Option<&'a String>, Option<&'a String>,
        Option<&'a str>, Option<&'a str>, Option<&'a str>,
        Option<&'a str>, Option<&'a str>, Option<&'a str>,
        Option<&'a str>, Option<&'a str>, Option<&'a str>,
        Option<DateTime<Utc>>, DateTime<Utc>, DateTime<Utc>
    );
    let docs: Vec<DocTuple> = vec![
        (
            "BA20260001",
            "科研设备采购预算调整",
            "科研处",
            500000.0,
            80000.0,
            "因科研项目需要，新增高精度检测设备采购",
            "registered",
            Some(&adjuster_id),
            Some(&confirmer_id),
            Some(&registrar_id),
            Some("调整方案合理，同意调整"),
            Some("设备报价单.pdf"),
            None,
            Some("部门需求属实，同意"),
            Some("需求说明.pdf"),
            None,
            Some("材料齐全，已登记"),
            Some("登记凭证.jpg"),
            None,
            Some(now + Duration::days(30)),
            now - Duration::days(20),
            now - Duration::days(10),
        ),
        (
            "BA20260002",
            "实验室改造预算调整",
            "实验中心",
            300000.0,
            50000.0,
            "实验室安全设施升级改造",
            "dept_confirmed_pending_register",
            Some(&adjuster_id),
            Some(&confirmer_id),
            None,
            Some("同意调整，按流程推进"),
            Some("改造方案.pdf"),
            None,
            Some("部门确认通过"),
            Some("确认函.pdf"),
            None,
            None,
            None,
            None,
            Some(now + Duration::days(3)),
            now - Duration::days(15),
            now - Duration::days(5),
        ),
        (
            "BA20260003",
            "教学软件授权预算调整",
            "教务处",
            200000.0,
            35000.0,
            "新增教学软件站点授权数量",
            "adjusted_pending_dept",
            Some(&adjuster_id),
            None,
            None,
            Some("预算调整已完成"),
            Some("调价通知.pdf"),
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            Some(now + Duration::days(1)),
            now - Duration::days(10),
            now - Duration::days(2),
        ),
        (
            "BA20260004",
            "图书采购预算调整",
            "图书馆",
            150000.0,
            20000.0,
            "新增外文图书采购批次",
            "submitted_pending_adjust",
            Some(&adjuster_id),
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            Some(now + Duration::days(45)),
            now - Duration::days(5),
            now - Duration::days(5),
        ),
        (
            "BA20260005",
            "校园网络运维预算调整",
            "信息中心",
            180000.0,
            45000.0,
            "网络设备老化更新及带宽升级",
            "overdue",
            Some(&adjuster_id),
            Some(&confirmer_id),
            None,
            Some("调整意见待反馈"),
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            Some(now - Duration::days(3)),
            now - Duration::days(60),
            now - Duration::days(40),
        ),
        (
            "BA20260006",
            "学生活动经费预算调整",
            "学工部",
            80000.0,
            15000.0,
            "迎新活动及文化节活动经费追加",
            "approved",
            Some(&adjuster_id),
            Some(&confirmer_id),
            Some(&registrar_id),
            Some("同意调整方案"),
            Some("活动预算表.xlsx"),
            None,
            Some("情况属实"),
            None,
            None,
            Some("已完成登记备案"),
            Some("备案单.pdf"),
            None,
            Some(now + Duration::days(60)),
            now - Duration::days(30),
            now - Duration::days(3),
        ),
        (
            "BA20260007",
            "医疗设备维护预算调整",
            "校医院",
            120000.0,
            30000.0,
            "核磁共振设备年度维保合同增项",
            "rejected",
            Some(&adjuster_id),
            Some(&confirmer_id),
            None,
            None,
            None,
            Some("需补充设备故障记录和维修报价明细"),
            Some("材料不充分，退回补正"),
            None,
            None,
            None,
            None,
            None,
            Some(now + Duration::days(20)),
            now - Duration::days(25),
            now - Duration::days(8),
        ),
        (
            "BA20260008",
            "体育场馆修缮预算调整",
            "体育部",
            250000.0,
            60000.0,
            "运动场塑胶跑道翻新及灯光系统改造",
            "registered",
            Some(&adjuster_id),
            Some(&confirmer_id),
            Some(&registrar_id),
            Some("项目合理，同意调整"),
            Some("工程概算书.pdf"),
            None,
            Some("使用需求紧迫，同意"),
            Some("场馆使用记录.xlsx"),
            None,
            Some("手续完备，已登记"),
            Some("项目编号单.jpg"),
            None,
            Some(now + Duration::days(90)),
            now - Duration::days(40),
            now - Duration::days(1),
        ),
        (
            "BA20260009",
            "人才引进专项预算调整",
            "人事处",
            600000.0,
            150000.0,
            "高层次人才引进安家费及科研启动费",
            "adjusted_pending_dept",
            Some(&adjuster_id),
            None,
            None,
            Some("按人才引进政策核定调整"),
            Some("人才协议.pdf"),
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            Some(now + Duration::days(2)),
            now - Duration::days(12),
            now - Duration::days(1),
        ),
        (
            "BA20260010",
            "食堂设备更新预算调整",
            "后勤处",
            180000.0,
            48000.0,
            "后厨油烟净化系统及冷链设备更新",
            "draft",
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            now - Duration::days(1),
            now - Duration::days(1),
        ),
        (
            "BA20260011",
            "国际交流项目预算调整",
            "国际处",
            350000.0,
            90000.0,
            "海外合作院校学生交换项目差旅费增加",
            "submitted_pending_adjust",
            Some(&adjuster_id),
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            Some(now + Duration::days(10)),
            now - Duration::days(3),
            now - Duration::days(3),
        ),
        (
            "BA20260012",
            "校园绿化维护预算调整",
            "后勤处",
            90000.0,
            18000.0,
            "新增病虫害防治及苗木补植费用",
            "overdue",
            Some(&adjuster_id),
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            Some(now - Duration::days(10)),
            now - Duration::days(50),
            now - Duration::days(45),
        ),
    ];

    for (
        doc_no,
        title,
        department,
        original_budget,
        adjusted_amount,
        reason,
        status,
        adjuster,
        confirmer,
        registrar,
        adj_opinion,
        adj_evidence,
        adj_exception,
        dept_opinion,
        dept_evidence,
        dept_exception,
        reg_opinion,
        reg_evidence,
        reg_exception,
        due_date,
        created_at,
        updated_at,
    ) in docs
    {
        sqlx::query(
            r#"
            INSERT INTO budget_adjustments (
                id, doc_no, title, department, original_budget, adjusted_amount, reason, status,
                adjuster_id, confirmer_id, registrar_id,
                adjust_opinion, adjust_evidence, adjust_exception,
                dept_opinion, dept_evidence, dept_exception,
                register_opinion, register_evidence, register_exception,
                due_date, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            "#,
        )
        .bind(new_uuid())
        .bind(doc_no)
        .bind(title)
        .bind(department)
        .bind(original_budget)
        .bind(adjusted_amount)
        .bind(reason)
        .bind(status)
        .bind(adjuster)
        .bind(confirmer)
        .bind(registrar)
        .bind(adj_opinion)
        .bind(adj_evidence)
        .bind(adj_exception)
        .bind(dept_opinion)
        .bind(dept_evidence)
        .bind(dept_exception)
        .bind(reg_opinion)
        .bind(reg_evidence)
        .bind(reg_exception)
        .bind(due_date.map(|d| d.to_rfc3339()))
        .bind(created_at.to_rfc3339())
        .bind(updated_at.to_rfc3339())
        .execute(pool)
        .await?;
    }

    Ok(())
}
