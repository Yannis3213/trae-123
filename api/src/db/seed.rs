use chrono::{Duration, Utc};
use rusqlite::{params, Connection};
use uuid::Uuid;

use crate::models::{InspectionStatus, Role};

pub fn seed_demo_data(conn: &Connection) -> anyhow::Result<()> {
    let user_count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0))?;
    if user_count > 0 {
        return Ok(());
    }

    let registrar_id = Uuid::new_v4();
    let supervisor_id = Uuid::new_v4();
    let reviewer_id = Uuid::new_v4();

    conn.execute(
        "INSERT INTO users (id, username, name, role) VALUES (?1, ?2, ?3, ?4)",
        params![
            registrar_id.to_string(),
            "registrar",
            "张登记",
            Role::Registrar.as_str()
        ],
    )?;

    conn.execute(
        "INSERT INTO users (id, username, name, role) VALUES (?1, ?2, ?3, ?4)",
        params![
            supervisor_id.to_string(),
            "supervisor",
            "李审核",
            Role::Supervisor.as_str()
        ],
    )?;

    conn.execute(
        "INSERT INTO users (id, username, name, role) VALUES (?1, ?2, ?3, ?4)",
        params![
            reviewer_id.to_string(),
            "reviewer",
            "王复核",
            Role::Reviewer.as_str()
        ],
    )?;

    seed_inspections(conn, registrar_id, supervisor_id, reviewer_id)?;

    Ok(())
}

fn seed_inspections(
    conn: &Connection,
    registrar_id: Uuid,
    supervisor_id: Uuid,
    reviewer_id: Uuid,
) -> anyhow::Result<()> {
    let registrar_name = "张登记";
    let supervisor_name = "李审核";
    let reviewer_name = "王复核";

    let now = Utc::now();

    let cases = vec![
        (
            "MI-2026-0001",
            "钢筋 HRB400",
            "Φ25mm",
            500,
            "宝钢集团",
            "城东安置房项目",
            InspectionStatus::Draft,
            None,
            Some(now + Duration::days(7)),
            "正常草稿样例",
        ),
        (
            "MI-2026-0002",
            "水泥 P.O 42.5",
            "袋装",
            200,
            "海螺水泥",
            "城东安置房项目",
            InspectionStatus::PendingSupervisor,
            Some(supervisor_id),
            Some(now + Duration::days(3)),
            "待审核正常样例",
        ),
        (
            "MI-2026-0003",
            "砂石骨料",
            "5-25mm 连续级配",
            1000,
            "砂石矿业公司",
            "城西综合体项目",
            InspectionStatus::PendingReview,
            Some(reviewer_id),
            Some(now + Duration::days(1)),
            "待复核正常样例",
        ),
        (
            "MI-2026-0004",
            "防水材料 SBS",
            "3mm 厚",
            5000,
            "东方雨虹",
            "城南科技园项目",
            InspectionStatus::Archived,
            None,
            Some(now - Duration::days(5)),
            "已归档样例",
        ),
        (
            "MI-2026-0005",
            "保温板 EPS",
            "100mm 厚 B1级",
            3000,
            "保温材料厂",
            "城北物流园项目",
            InspectionStatus::ReturnedForCorrection,
            Some(registrar_id),
            Some(now + Duration::days(5)),
            "退回补正样例-缺少出厂合格证",
        ),
        (
            "MI-2026-0006",
            "混凝土预制构件",
            "C30 标准件",
            100,
            "预制构件厂",
            "城东安置房项目",
            InspectionStatus::PendingSupervisor,
            Some(supervisor_id),
            Some(now - Duration::days(2)),
            "逾期样例-超过审核期限",
        ),
        (
            "MI-2026-0007",
            "铝合金门窗",
            "断桥铝 60系列",
            200,
            "门窗制造公司",
            "城西综合体项目",
            InspectionStatus::PendingSupervisor,
            Some(supervisor_id),
            Some(now + Duration::hours(20)),
            "临期样例-即将到期",
        ),
        (
            "MI-2026-0008",
            "电缆 YJV",
            "4x95+1x50",
            5000,
            "远东电缆",
            "城南科技园项目",
            InspectionStatus::PendingReview,
            Some(reviewer_id),
            Some(now - Duration::days(1)),
            "逾期复核样例",
        ),
    ];

    for (i, (no, name, spec, qty, supplier, project, status, handler, deadline, remark)) in
        cases.into_iter().enumerate()
    {
        let id = Uuid::new_v4();
        let version = if status == InspectionStatus::Archived { 3 } else { 1 };

        conn.execute(
            r#"INSERT INTO material_inspections
               (id, inspection_no, material_name, material_spec, quantity, supplier,
                project_name, status, version, current_handler_id, current_handler_name,
                deadline, created_by, created_by_name, remarks)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)"#,
            params![
                id.to_string(),
                no,
                name,
                spec,
                qty,
                supplier,
                project,
                status.as_str(),
                version,
                handler.map(|h| h.to_string()),
                handler.map(|_| {
                    if handler == Some(supervisor_id) {
                        supervisor_name
                    } else if handler == Some(reviewer_id) {
                        reviewer_name
                    } else {
                        registrar_name
                    }
                }),
                deadline.map(|d| d.to_rfc3339()),
                registrar_id.to_string(),
                registrar_name,
                remark
            ],
        )?;

        seed_processing_history(
            conn,
            id,
            &status,
            registrar_id,
            registrar_name,
            supervisor_id,
            supervisor_name,
            reviewer_id,
            reviewer_name,
            i as i64,
        )?;

        if no == "MI-2026-0005" {
            seed_returned_exception(conn, id, supervisor_id, supervisor_name)?;
            seed_returned_audit_notes(conn, id, supervisor_id, supervisor_name)?;
            seed_supervisor_attachments(conn, id, supervisor_id, supervisor_name)?;
            seed_correction_attachments(conn, id, registrar_id, registrar_name)?;
        }
        if no == "MI-2026-0006" || no == "MI-2026-0008" {
            seed_overdue_exception(conn, id, reviewer_id, reviewer_name)?;
        }

        if no != "MI-2026-0001" && no != "MI-2026-0005" {
            seed_attachments(conn, id, registrar_id, registrar_name, &no)?;
        }
    }

    Ok(())
}

fn seed_processing_history(
    conn: &Connection,
    inspection_id: Uuid,
    current_status: &InspectionStatus,
    registrar_id: Uuid,
    registrar_name: &str,
    supervisor_id: Uuid,
    supervisor_name: &str,
    reviewer_id: Uuid,
    reviewer_name: &str,
    base_order: i64,
) -> anyhow::Result<()> {
    let mut step = 0;

    let record_id_1 = Uuid::new_v4();
    conn.execute(
        r#"INSERT INTO processing_records
           (id, inspection_id, action, from_status, to_status,
            handler_id, handler_name, handler_role, opinion, step_order)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)"#,
        params![
            record_id_1.to_string(),
            inspection_id.to_string(),
            "创建报验单",
            InspectionStatus::Draft.as_str(),
            InspectionStatus::Draft.as_str(),
            registrar_id.to_string(),
            registrar_name,
            Role::Registrar.as_str(),
            Some("材料报验单初始创建".to_string()),
            step
        ],
    )?;
    step += 1;

    add_audit_note(
        conn,
        inspection_id,
        "status_change",
        "报验单创建，状态为草稿",
        registrar_id,
        registrar_name,
        Role::Registrar,
        Some(record_id_1),
    )?;

    if *current_status == InspectionStatus::Draft {
        return Ok(());
    }

    let record_id_2 = Uuid::new_v4();
    conn.execute(
        r#"INSERT INTO processing_records
           (id, inspection_id, action, from_status, to_status,
            handler_id, handler_name, handler_role, opinion, step_order)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)"#,
        params![
            record_id_2.to_string(),
            inspection_id.to_string(),
            "提交审核",
            InspectionStatus::Draft.as_str(),
            InspectionStatus::PendingSupervisor.as_str(),
            registrar_id.to_string(),
            registrar_name,
            Role::Registrar.as_str(),
            Some("提交材料报验单，请审核".to_string()),
            step
        ],
    )?;
    step += 1;

    add_audit_note(
        conn,
        inspection_id,
        "status_change",
        "提交审核，状态变更为待审核",
        registrar_id,
        registrar_name,
        Role::Registrar,
        Some(record_id_2),
    )?;

    if *current_status == InspectionStatus::PendingSupervisor
        || *current_status == InspectionStatus::Overdue
    {
        return Ok(());
    }

    if *current_status == InspectionStatus::ReturnedForCorrection {
        let record_id_3 = Uuid::new_v4();
        conn.execute(
            r#"INSERT INTO processing_records
               (id, inspection_id, action, from_status, to_status,
                handler_id, handler_name, handler_role, opinion, step_order)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)"#,
            params![
                record_id_3.to_string(),
                inspection_id.to_string(),
                "退回补正",
                InspectionStatus::PendingSupervisor.as_str(),
                InspectionStatus::ReturnedForCorrection.as_str(),
                supervisor_id.to_string(),
                supervisor_name,
                Role::Supervisor.as_str(),
                Some("缺少出厂合格证，请补充材料后重新提交".to_string()),
                step
            ],
        )?;

        add_audit_note(
            conn,
            inspection_id,
            "status_change",
            "审核退回，状态变更为退回补正",
            supervisor_id,
            supervisor_name,
            Role::Supervisor,
            Some(record_id_3),
        )?;
        return Ok(());
    }

    let record_id_3 = Uuid::new_v4();
    conn.execute(
        r#"INSERT INTO processing_records
           (id, inspection_id, action, from_status, to_status,
            handler_id, handler_name, handler_role, opinion, step_order)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)"#,
        params![
            record_id_3.to_string(),
            inspection_id.to_string(),
            "审核通过",
            InspectionStatus::PendingSupervisor.as_str(),
            InspectionStatus::PendingReview.as_str(),
            supervisor_id.to_string(),
            supervisor_name,
            Role::Supervisor.as_str(),
            Some("材料审核通过，提交复核".to_string()),
            step
        ],
    )?;
    step += 1;

    add_audit_note(
        conn,
        inspection_id,
        "status_change",
        "审核通过，状态变更为待复核",
        supervisor_id,
        supervisor_name,
        Role::Supervisor,
        Some(record_id_3),
    )?;

    if *current_status == InspectionStatus::PendingReview {
        return Ok(());
    }

    if *current_status == InspectionStatus::Archived {
        let record_id_4 = Uuid::new_v4();
        conn.execute(
            r#"INSERT INTO processing_records
               (id, inspection_id, action, from_status, to_status,
                handler_id, handler_name, handler_role, opinion, step_order)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)"#,
            params![
                record_id_4.to_string(),
                inspection_id.to_string(),
                "复核归档",
                InspectionStatus::PendingReview.as_str(),
                InspectionStatus::Archived.as_str(),
                reviewer_id.to_string(),
                reviewer_name,
                Role::Reviewer.as_str(),
                Some("材料报验单复核通过，已归档".to_string()),
                step
            ],
        )?;

        add_audit_note(
            conn,
            inspection_id,
            "status_change",
            "复核通过，状态变更为已归档",
            reviewer_id,
            reviewer_name,
            Role::Reviewer,
            Some(record_id_4),
        )?;
    }

    Ok(())
}

fn add_audit_note(
    conn: &Connection,
    inspection_id: Uuid,
    note_type: &str,
    content: &str,
    operator_id: Uuid,
    operator_name: &str,
    operator_role: Role,
    related_record_id: Option<Uuid>,
) -> anyhow::Result<()> {
    let id = Uuid::new_v4();
    let now = Utc::now();
    conn.execute(
        r#"INSERT INTO audit_notes
           (id, inspection_id, note_type, content,
            operator_id, operator_name, operator_role, related_record_id, created_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"#,
        params![
            id.to_string(),
            inspection_id.to_string(),
            note_type,
            content,
            operator_id.to_string(),
            operator_name,
            operator_role.as_str(),
            related_record_id.map(|r| r.to_string()),
            now.to_rfc3339()
        ],
    )?;
    Ok(())
}

fn seed_returned_exception(
    conn: &Connection,
    inspection_id: Uuid,
    reporter_id: Uuid,
    reporter_name: &str,
) -> anyhow::Result<()> {
    let id = Uuid::new_v4();
    conn.execute(
        r#"INSERT INTO exception_reasons
           (id, inspection_id, exception_type, description, related_field,
            reported_by, reported_by_name)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)"#,
        params![
            id.to_string(),
            inspection_id.to_string(),
            "missing_evidence",
            "缺少出厂质量合格证明文件，无法确认材料质量符合要求",
            Some("certificate"),
            reporter_id.to_string(),
            reporter_name
        ],
    )?;
    Ok(())
}

fn seed_overdue_exception(
    conn: &Connection,
    inspection_id: Uuid,
    reporter_id: Uuid,
    reporter_name: &str,
) -> anyhow::Result<()> {
    let id = Uuid::new_v4();
    conn.execute(
        r#"INSERT INTO exception_reasons
           (id, inspection_id, exception_type, description, related_field,
            reported_by, reported_by_name)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)"#,
        params![
            id.to_string(),
            inspection_id.to_string(),
            "overdue",
            "材料报验单已超过处理期限，请尽快处理",
            Some("deadline"),
            reporter_id.to_string(),
            reporter_name
        ],
    )?;
    Ok(())
}

fn seed_attachments(
    conn: &Connection,
    inspection_id: Uuid,
    uploader_id: Uuid,
    uploader_name: &str,
    inspection_no: &str,
) -> anyhow::Result<()> {
    let now = Utc::now();

    let attachments = vec![
        (
            format!("{}_出厂合格证.pdf", inspection_no),
            "application/pdf",
            1024000_i64,
            Some("certificate".to_string()),
        ),
        (
            format!("{}_质量检验报告.pdf", inspection_no),
            "application/pdf",
            2048000_i64,
            Some("quality_report".to_string()),
        ),
        (
            format!("{}_进场验收单.xlsx", inspection_no),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            51200_i64,
            Some("inspection_report".to_string()),
        ),
    ];

    for (file_name, file_type, file_size, evidence_type) in attachments {
        let id = Uuid::new_v4();
        conn.execute(
            r#"INSERT INTO attachments
               (id, inspection_id, file_name, file_type, file_size,
                uploaded_by, uploaded_by_name, uploaded_at, evidence_type)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"#,
            params![
                id.to_string(),
                inspection_id.to_string(),
                file_name,
                file_type,
                file_size,
                uploader_id.to_string(),
                uploader_name,
                now.to_rfc3339(),
                evidence_type
            ],
        )?;
    }

    Ok(())
}

fn seed_partial_attachments(
    conn: &Connection,
    inspection_id: Uuid,
    uploader_id: Uuid,
    uploader_name: &str,
) -> anyhow::Result<()> {
    let now = Utc::now();

    let id = Uuid::new_v4();
    conn.execute(
        r#"INSERT INTO attachments
           (id, inspection_id, file_name, file_type, file_size,
            uploaded_by, uploaded_by_name, uploaded_at, evidence_type)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"#,
        params![
            id.to_string(),
            inspection_id.to_string(),
            "MI-2026-0005_送货单.pdf",
            "application/pdf",
            25600_i64,
            uploader_id.to_string(),
            uploader_name,
            now.to_rfc3339(),
            Some("delivery_note".to_string())
        ],
    )?;

    Ok(())
}

fn seed_returned_audit_notes(
    conn: &Connection,
    inspection_id: Uuid,
    operator_id: Uuid,
    operator_name: &str,
) -> anyhow::Result<()> {
    let notes = vec![
        (
            "status_change",
            "审核退回，状态变更为退回补正",
            Utc::now() - Duration::hours(4),
        ),
        (
            "exception",
            "缺少出厂质量合格证明文件，无法确认材料质量符合要求",
            Utc::now() - Duration::minutes(230),
        ),
        (
            "attachment",
            "上传补正要求说明文档，明确需要补充的材料清单",
            Utc::now() - Duration::minutes(220),
        ),
        (
            "manual",
            "已电话联系登记员张登记，告知退回原因及补正要求",
            Utc::now() - Duration::minutes(210),
        ),
        (
            "manual",
            "已同步至项目质量跟踪台账，等待补正后重新审核",
            Utc::now() - Duration::hours(3),
        ),
    ];

    for (note_type, content, created_at) in notes {
        let id = Uuid::new_v4();
        conn.execute(
            r#"INSERT INTO audit_notes
               (id, inspection_id, note_type, content,
                operator_id, operator_name, operator_role, created_at)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"#,
            params![
                id.to_string(),
                inspection_id.to_string(),
                note_type,
                content,
                operator_id.to_string(),
                operator_name,
                Role::Supervisor.as_str(),
                created_at.to_rfc3339()
            ],
        )?;
    }
    Ok(())
}

fn seed_supervisor_attachments(
    conn: &Connection,
    inspection_id: Uuid,
    uploader_id: Uuid,
    uploader_name: &str,
) -> anyhow::Result<()> {
    let base_time = Utc::now() - Duration::hours(2);

    let attachments = vec![
        (
            "MI-2026-0005_补正要求说明.pdf",
            "application/pdf",
            128000_i64,
            Some("other".to_string()),
            base_time - Duration::minutes(10),
        ),
        (
            "MI-2026-0005_现场抽样检查记录.xlsx",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            45600_i64,
            Some("other".to_string()),
            base_time - Duration::minutes(5),
        ),
        (
            "MI-2026-0005_质量问题现场照片.zip",
            "application/zip",
            5242880_i64,
            Some("other".to_string()),
            base_time,
        ),
    ];

    for (file_name, file_type, file_size, evidence_type, created_at) in attachments {
        let id = Uuid::new_v4();
        conn.execute(
            r#"INSERT INTO attachments
               (id, inspection_id, file_name, file_type, file_size,
                uploaded_by, uploaded_by_name, uploaded_at, evidence_type)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"#,
            params![
                id.to_string(),
                inspection_id.to_string(),
                file_name,
                file_type,
                file_size,
                uploader_id.to_string(),
                uploader_name,
                created_at.to_rfc3339(),
                evidence_type
            ],
        )?;
    }

    Ok(())
}

fn seed_correction_attachments(
    conn: &Connection,
    inspection_id: Uuid,
    uploader_id: Uuid,
    uploader_name: &str,
) -> anyhow::Result<()> {
    let now = Utc::now() - Duration::minutes(30);

    let attachments = vec![
        (
            "MI-2026-0005_送货单.pdf",
            "application/pdf",
            25600_i64,
            Some("delivery_note".to_string()),
        ),
        (
            "MI-2026-0005_质量检验报告_补正.pdf",
            "application/pdf",
            2048000_i64,
            Some("quality_report".to_string()),
        ),
    ];

    for (file_name, file_type, file_size, evidence_type) in attachments {
        let id = Uuid::new_v4();
        conn.execute(
            r#"INSERT INTO attachments
               (id, inspection_id, file_name, file_type, file_size,
                uploaded_by, uploaded_by_name, uploaded_at, evidence_type)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"#,
            params![
                id.to_string(),
                inspection_id.to_string(),
                file_name,
                file_type,
                file_size,
                uploader_id.to_string(),
                uploader_name,
                now.to_rfc3339(),
                evidence_type
            ],
        )?;
    }

    Ok(())
}
