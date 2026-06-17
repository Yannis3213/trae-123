use sqlx::SqlitePool;
use sqlx::sqlite::SqlitePoolOptions;

pub async fn init_db(database_url: &str) -> Result<SqlitePool, sqlx::Error> {
    let pool = SqlitePoolOptions::new()
        .max_connections(10)
        .connect(database_url)
        .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            role TEXT NOT NULL,
            name TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        "#,
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS import_batches (
            id TEXT PRIMARY KEY,
            batch_no TEXT UNIQUE NOT NULL,
            total_count INTEGER NOT NULL DEFAULT 0,
            success_count INTEGER NOT NULL DEFAULT 0,
            fail_count INTEGER NOT NULL DEFAULT 0,
            imported_by TEXT NOT NULL,
            imported_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            status TEXT NOT NULL DEFAULT 'completed',
            FOREIGN KEY (imported_by) REFERENCES users(id)
        );
        "#,
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS visa_applications (
            id TEXT PRIMARY KEY,
            visa_no TEXT UNIQUE NOT NULL,
            project_name TEXT NOT NULL,
            visa_type TEXT NOT NULL,
            description TEXT,
            amount REAL,
            status TEXT NOT NULL DEFAULT 'pending_verification',
            batch_id TEXT,
            created_by TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            site_verify_by TEXT,
            site_verify_at DATETIME,
            site_verify_result TEXT,
            site_verify_remark TEXT,
            cost_review_by TEXT,
            cost_review_at DATETIME,
            cost_review_result TEXT,
            cost_review_remark TEXT,
            current_handler TEXT,
            current_stage TEXT NOT NULL DEFAULT 'engineering_visa',
            fail_reason TEXT,
            evidence_count INTEGER DEFAULT 0,
            correction_count INTEGER DEFAULT 0,
            last_correction_at DATETIME,
            batch_audit_id TEXT,
            FOREIGN KEY (batch_id) REFERENCES import_batches(id),
            FOREIGN KEY (created_by) REFERENCES users(id)
        );
        "#,
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS visa_evidences (
            id TEXT PRIMARY KEY,
            visa_id TEXT NOT NULL,
            file_name TEXT NOT NULL,
            file_type TEXT,
            file_size INTEGER,
            uploaded_by TEXT NOT NULL,
            uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            description TEXT,
            FOREIGN KEY (visa_id) REFERENCES visa_applications(id)
        );
        "#,
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS visa_process_logs (
            id TEXT PRIMARY KEY,
            visa_id TEXT NOT NULL,
            action TEXT NOT NULL,
            actor TEXT NOT NULL,
            actor_role TEXT NOT NULL,
            from_status TEXT,
            to_status TEXT,
            remark TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (visa_id) REFERENCES visa_applications(id),
            FOREIGN KEY (actor) REFERENCES users(id)
        );
        "#,
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS import_failures (
            id TEXT PRIMARY KEY,
            batch_id TEXT NOT NULL,
            row_index INTEGER NOT NULL,
            raw_data TEXT,
            fail_reason TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (batch_id) REFERENCES import_batches(id)
        );
        "#,
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS visa_corrections (
            id TEXT PRIMARY KEY,
            visa_id TEXT NOT NULL,
            correction_no TEXT NOT NULL,
            field_name TEXT NOT NULL,
            old_value TEXT,
            new_value TEXT,
            reason TEXT NOT NULL,
            requested_by TEXT NOT NULL,
            requested_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            handled_by TEXT,
            handled_at DATETIME,
            status TEXT NOT NULL DEFAULT 'pending',
            remark TEXT,
            FOREIGN KEY (visa_id) REFERENCES visa_applications(id),
            FOREIGN KEY (requested_by) REFERENCES users(id),
            FOREIGN KEY (handled_by) REFERENCES users(id)
        );
        "#,
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS batch_audits (
            id TEXT PRIMARY KEY,
            audit_no TEXT UNIQUE NOT NULL,
            action TEXT NOT NULL,
            target_stage TEXT NOT NULL,
            total_count INTEGER NOT NULL DEFAULT 0,
            success_count INTEGER NOT NULL DEFAULT 0,
            fail_count INTEGER NOT NULL DEFAULT 0,
            operator TEXT NOT NULL,
            operator_role TEXT NOT NULL,
            operated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            remark TEXT,
            FOREIGN KEY (operator) REFERENCES users(id)
        );
        "#,
    )
    .execute(&pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS batch_audit_items (
            id TEXT PRIMARY KEY,
            audit_id TEXT NOT NULL,
            visa_id TEXT NOT NULL,
            visa_no TEXT NOT NULL,
            result TEXT NOT NULL,
            fail_reason TEXT,
            FOREIGN KEY (audit_id) REFERENCES batch_audits(id),
            FOREIGN KEY (visa_id) REFERENCES visa_applications(id)
        );
        "#,
    )
    .execute(&pool)
    .await?;

    Ok(pool)
}

pub async fn seed_initial_data(pool: &SqlitePool) -> Result<(), sqlx::Error> {
    let user_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users")
        .fetch_one(pool)
        .await?;

    if user_count > 0 {
        return Ok(());
    }

    let users = vec![
        ("u1", "ziliao", "123456", "data_officer", "张资料员"),
        ("u2", "shigong", "123456", "construction_manager", "李施工负责人"),
        ("u3", "xiangmu", "123456", "project_manager", "王项目经理"),
    ];

    for (id, username, password, role, name) in users {
        sqlx::query(
            "INSERT INTO users (id, username, password, role, name) VALUES (?, ?, ?, ?, ?)",
        )
        .bind(id)
        .bind(username)
        .bind(password)
        .bind(role)
        .bind(name)
        .execute(pool)
        .await?;
    }

    let visa_samples = vec![
        ("v001", "签证2024001", "XX小区三期工程", "工程量签证", "3#楼基础土方超挖工程量，实际开挖深度超出设计0.5米", 125000.00, "pending_verification", "u1", "engineering_visa", 2, 0, None),
        ("v002", "签证2024002", "XX小区三期工程", "工期签证", "因甲方原因导致停工7天，人员机械窝工损失", 85000.00, "verification_failed", "u1", "engineering_visa", 1, 2, Some("工程量核算依据不足，需补充勘察报告")),
        ("v003", "签证2024003", "XX小区三期工程", "设计变更签证", "外立面设计变更增加工程量，包含保温层加厚", 230000.00, "pending_verification", "u1", "engineering_visa", 0, 0, None),
        ("v004", "签证2024004", "XX科技园项目", "工程量签证", "室外管网工程增加工程量，新增阀门井5座", 67800.00, "pending_verification", "u1", "site_verification", 1, 0, None),
        ("v005", "签证2024005", "XX科技园项目", "材料价差签证", "钢材价格上涨调整，涉及HRB400钢筋120吨", 156000.00, "verification_completed", "u1", "cost_review", 0, 0, None),
        ("v006", "签证2024006", "XX综合体项目", "工程量签证", "地下车库增加一层结构，含桩基础和主体结构", 450000.00, "verification_completed", "u1", "cost_review", 0, 0, None),
        ("v007", "签证2024007", "XX综合体项目", "工期签证", "雨季施工增加排水措施费，工期延误3天", 42000.00, "pending_verification", "u1", "site_verification", 1, 0, None),
        ("v008", "签证2024008", "XX科技园项目", "设计变更签证", "室内精装修设计变更，大堂吊顶方案调整，增加轻钢龙骨基层", 98000.00, "pending_verification", "u1", "site_verification", 0, 0, None),
        ("v009", "签证2024009", "XX小区三期工程", "材料价差签证", "商品混凝土C30价格上涨，涉及800立方米", 64000.00, "verification_failed", "u1", "engineering_visa", 0, 1, Some("材料调差超出合同约定±5%范围，需重新核对")),
    ];

    for (id, visa_no, project_name, visa_type, description, amount, status, created_by, current_stage, evidence_count, correction_count, fail_reason) in visa_samples {
        sqlx::query(
            r#"INSERT INTO visa_applications 
               (id, visa_no, project_name, visa_type, description, amount, status, created_by, current_stage, evidence_count, correction_count, fail_reason)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"#
        )
        .bind(id)
        .bind(visa_no)
        .bind(project_name)
        .bind(visa_type)
        .bind(description)
        .bind(amount)
        .bind(status)
        .bind(created_by)
        .bind(current_stage)
        .bind(evidence_count)
        .bind(correction_count)
        .bind(fail_reason)
        .execute(pool)
        .await?;
    }

    let corrections = vec![
        ("c001", "v002", "CORR-2024-001", "amount", "75000", "85000", "施工单位申报金额与核算金额不符，需调整为85000并说明依据", "u2", Some("u1"), "completed", Some("已按85000元重新提交，补充了计价依据")),
        ("c002", "v009", "CORR-2024-002", "description", "材料调差", "商品混凝土C30价格上涨，涉及800立方米，超合同范围部分按实结算", "描述不清晰，需详细说明调差范围及计算依据", "u3", None, "pending", None),
        ("c003", "v002", "CORR-2024-003", "evidence_count", "1", "2", "证据材料不足，需补充至少2份现场照片和测量记录", "u2", None, "pending", None),
        ("c004", "v008", "CORR-2024-004", "description", "吊顶方案调整", "室内精装修设计变更，大堂吊顶方案调整，增加轻钢龙骨基层", "原设计描述不明确，需细化吊顶节点及材料规格说明", "u2", Some("u1"), "completed", Some("已补充吊顶节点图3张，明确轻钢龙骨C50规格及间距")),
    ];

    for (id, visa_id, correction_no, field_name, old_value, new_value, reason, requested_by, handled_by, status, remark) in corrections {
        sqlx::query(
            r#"INSERT INTO visa_corrections 
               (id, visa_id, correction_no, field_name, old_value, new_value, reason, requested_by, handled_by, status, remark)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"#
        )
        .bind(id)
        .bind(visa_id)
        .bind(correction_no)
        .bind(field_name)
        .bind(old_value)
        .bind(new_value)
        .bind(reason)
        .bind(requested_by)
        .bind(handled_by)
        .bind(status)
        .bind(remark)
        .execute(pool)
        .await?;
    }

    let audits = vec![
        ("a001", "AUDIT-2024001", "batch_site_verify", "site_verification", 5, 4, 1, "u2", "construction_manager", "首次批量现场核验，科技园项目5单"),
        ("a002", "AUDIT-2024002", "batch_cost_review", "cost_review", 3, 3, 0, "u3", "project_manager", "科技园项目造价复核批量通过"),
    ];

    for (id, audit_no, action, target_stage, total_count, success_count, fail_count, operator, operator_role, remark) in audits {
        sqlx::query(
            r#"INSERT INTO batch_audits 
               (id, audit_no, action, target_stage, total_count, success_count, fail_count, operator, operator_role, remark)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"#
        )
        .bind(id)
        .bind(audit_no)
        .bind(action)
        .bind(target_stage)
        .bind(total_count)
        .bind(success_count)
        .bind(fail_count)
        .bind(operator)
        .bind(operator_role)
        .bind(remark)
        .execute(pool)
        .await?;
    }

    let audit_items = vec![
        ("ai001", "a001", "v004", "签证2024004", "success", None),
        ("ai002", "a001", "v007", "签证2024007", "success", None),
        ("ai003", "a001", "v008", "签证2024008", "success", None),
        ("ai004", "a001", "v002", "签证2024002", "failed", Some("证据不足，退回补正")),
        ("ai005", "a001", "v003", "签证2024003", "success", None),
        ("ai006", "a002", "v005", "签证2024005", "success", None),
        ("ai007", "a002", "v006", "签证2024006", "success", None),
        ("ai008", "a002", "v001", "签证2024001", "success", None),
    ];

    for (id, audit_id, visa_id, visa_no, result, fail_reason) in audit_items {
        sqlx::query(
            r#"INSERT INTO batch_audit_items 
               (id, audit_id, visa_id, visa_no, result, fail_reason)
               VALUES (?, ?, ?, ?, ?, ?)"#
        )
        .bind(id)
        .bind(audit_id)
        .bind(visa_id)
        .bind(visa_no)
        .bind(result)
        .bind(fail_reason)
        .execute(pool)
        .await?;
    }

    let evidences = vec![
        ("e001", "v001", "现场照片-基础开挖.jpg", "image/jpeg", Some(2456789), "u1", "3#楼基础开挖现场照片"),
        ("e002", "v001", "测量记录.pdf", "application/pdf", Some(156789), "u1", "第三方测量记录报告"),
        ("e003", "v002", "停工通知函.pdf", "application/pdf", Some(345678), "u1", "甲方签发的停工通知"),
        ("e004", "v004", "管网变更图.dwg", "application/octet-stream", Some(876543), "u1", "室外管网变更设计图"),
        ("e005", "v007", "排水措施方案.pdf", "application/pdf", Some(234567), "u1", "雨季排水专项施工方案"),
    ];

    for (id, visa_id, file_name, file_type, file_size, uploaded_by, description) in evidences {
        sqlx::query(
            r#"INSERT INTO visa_evidences 
               (id, visa_id, file_name, file_type, file_size, uploaded_by, description)
               VALUES (?, ?, ?, ?, ?, ?, ?)"#
        )
        .bind(id)
        .bind(visa_id)
        .bind(file_name)
        .bind(file_type)
        .bind(file_size)
        .bind(uploaded_by)
        .bind(description)
        .execute(pool)
        .await?;
    }

    let logs = vec![
        ("l001", "v002", "site_verify", "u2", "construction_manager", "pending_verification", "verification_failed", "【第1次核验】金额不符，创建补正单CORR-2024-001"),
        ("l002", "v002", "correction_completed_to_site_verification", "u1", "data_officer", "verification_failed", "pending_verification", "补正单CORR-2024-001处理结果: completed, 备注: 已按85000元重新提交，补充了计价依据; 字段同步: 金额: 75000 → 85000; 阶段: engineering_visa -> site_verification, 状态: verification_failed -> pending_verification"),
        ("l008", "v002", "site_verify", "u2", "construction_manager", "pending_verification", "verification_failed", "【第2次核验】证据材料不足，创建补正单CORR-2024-003，需补充2份现场照片和测量记录"),
        ("l003", "v009", "cost_review", "u3", "project_manager", "pending_verification", "verification_failed", "造价复核失败，材料调差超出合同±5%范围，创建补正单CORR-2024-002"),
        ("l004", "v005", "site_verify", "u2", "construction_manager", "pending_verification", "pending_verification", "现场核验通过，进入造价复核阶段"),
        ("l005", "v005", "cost_review", "u3", "project_manager", "pending_verification", "verification_completed", "造价复核通过，金额156000元准确，全流程完成"),
        ("l006", "v006", "site_verify", "u2", "construction_manager", "pending_verification", "pending_verification", "结构工程现场核验通过，进入造价复核阶段"),
        ("l007", "v006", "cost_review", "u3", "project_manager", "pending_verification", "verification_completed", "按合同计价450000元，造价复核通过"),
        ("l009", "v008", "correction_completed_to_site_verification", "u1", "data_officer", "verification_failed", "pending_verification", "补正单CORR-2024-004处理结果: completed, 备注: 已补充吊顶节点图3张，明确轻钢龙骨C50规格及间距; 字段同步: 描述: '吊顶方案调整' → '室内精装修设计变更，大堂吊顶方案调整，增加轻钢龙骨基层'; 阶段: engineering_visa -> site_verification, 状态: verification_failed -> pending_verification"),
    ];

    for (id, visa_id, action, actor, actor_role, from_status, to_status, remark) in logs {
        sqlx::query(
            r#"INSERT INTO visa_process_logs 
               (id, visa_id, action, actor, actor_role, from_status, to_status, remark)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)"#
        )
        .bind(id)
        .bind(visa_id)
        .bind(action)
        .bind(actor)
        .bind(actor_role)
        .bind(from_status)
        .bind(to_status)
        .bind(remark)
        .execute(pool)
        .await?;
    }

    Ok(())
}
