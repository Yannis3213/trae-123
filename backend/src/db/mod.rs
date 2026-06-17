use rusqlite::{params, Connection, Result};
use std::path::Path;
use bcrypt::{hash, DEFAULT_COST};
use uuid::Uuid;

pub fn init_db(db_path: &str) -> Result<Connection> {
    let path = Path::new(db_path);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).unwrap();
    }

    let conn = Connection::open(db_path)?;
    create_tables(&conn)?;
    seed_data(&conn)?;
    Ok(conn)
}

fn create_tables(conn: &Connection) -> Result<()> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS store_regions (
            store_id TEXT PRIMARY KEY,
            store_name TEXT NOT NULL,
            area_id TEXT NOT NULL,
            area_name TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            name TEXT NOT NULL,
            role TEXT NOT NULL,
            store_id TEXT,
            area_id TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS medication_orders (
            id TEXT PRIMARY KEY,
            order_no TEXT UNIQUE NOT NULL,
            member_id TEXT NOT NULL,
            member_name TEXT NOT NULL,
            member_phone TEXT NOT NULL,
            store_id TEXT NOT NULL,
            store_name TEXT NOT NULL,
            area_id TEXT NOT NULL,
            area_name TEXT NOT NULL,
            diagnosis TEXT NOT NULL,
            medications TEXT NOT NULL,
            status TEXT NOT NULL,
            current_stage TEXT NOT NULL,
            created_by TEXT NOT NULL,
            created_by_name TEXT NOT NULL,
            assigned_to TEXT,
            assigned_to_name TEXT,
            responsible_person_id TEXT,
            responsible_person_name TEXT,
            purchase_info TEXT,
            reminder_info TEXT,
            followup_info TEXT,
            due_date TEXT NOT NULL,
            stage_timeout_at TEXT,
            warning_level TEXT NOT NULL DEFAULT 'normal',
            version INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            submitted_at TEXT,
            archived_at TEXT
        );

        CREATE INDEX IF NOT EXISTS idx_orders_status ON medication_orders(status);
        CREATE INDEX IF NOT EXISTS idx_orders_store ON medication_orders(store_id);
        CREATE INDEX IF NOT EXISTS idx_orders_area ON medication_orders(area_id);
        CREATE INDEX IF NOT EXISTS idx_orders_member ON medication_orders(member_name);
        CREATE INDEX IF NOT EXISTS idx_orders_due ON medication_orders(due_date);
        CREATE INDEX IF NOT EXISTS idx_orders_warning ON medication_orders(warning_level);
        CREATE INDEX IF NOT EXISTS idx_orders_responsible ON medication_orders(responsible_person_id);

        CREATE TABLE IF NOT EXISTS audit_remarks (
            id TEXT PRIMARY KEY,
            order_id TEXT NOT NULL,
            action TEXT NOT NULL,
            from_status TEXT,
            to_status TEXT,
            remark TEXT NOT NULL,
            operator_id TEXT NOT NULL,
            operator_name TEXT NOT NULL,
            context_info TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (order_id) REFERENCES medication_orders(id)
        );

        CREATE INDEX IF NOT EXISTS idx_audit_order ON audit_remarks(order_id);
        CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_remarks(action);

        CREATE TABLE IF NOT EXISTS attachments (
            id TEXT PRIMARY KEY,
            order_id TEXT NOT NULL,
            file_name TEXT NOT NULL,
            file_type TEXT NOT NULL,
            file_size INTEGER NOT NULL,
            uploaded_by TEXT NOT NULL,
            uploaded_by_name TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (order_id) REFERENCES medication_orders(id)
        );

        CREATE INDEX IF NOT EXISTS idx_attachments_order ON attachments(order_id);

        CREATE TABLE IF NOT EXISTS processing_records (
            id TEXT PRIMARY KEY,
            order_id TEXT NOT NULL,
            stage TEXT NOT NULL,
            action TEXT NOT NULL,
            operator_id TEXT NOT NULL,
            operator_name TEXT NOT NULL,
            detail TEXT,
            context_info TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (order_id) REFERENCES medication_orders(id)
        );

        CREATE INDEX IF NOT EXISTS idx_processing_order ON processing_records(order_id);

        CREATE TABLE IF NOT EXISTS exception_records (
            id TEXT PRIMARY KEY,
            order_id TEXT NOT NULL,
            exception_type TEXT NOT NULL,
            description TEXT NOT NULL,
            reported_by TEXT NOT NULL,
            reported_by_name TEXT NOT NULL,
            responsible_person_id TEXT,
            responsible_person_name TEXT,
            resolved INTEGER NOT NULL DEFAULT 0,
            resolution TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            resolved_at TEXT,
            FOREIGN KEY (order_id) REFERENCES medication_orders(id)
        );

        CREATE INDEX IF NOT EXISTS idx_exceptions_order ON exception_records(order_id);
        CREATE INDEX IF NOT EXISTS idx_exceptions_type ON exception_records(exception_type);
        "#,
    )?;
    Ok(())
}

fn seed_data(conn: &Connection) -> Result<()> {
    let sc: i64 = conn.query_row("SELECT COUNT(*) FROM store_regions", [], |row| row.get(0))?;
    if sc == 0 {
        let regions = vec![
            ("store_001", "北方大药房总店", "area_north", "华北区域"),
            ("store_002", "北方大药房朝阳分店", "area_north", "华北区域"),
            ("store_003", "南方大药房总店", "area_south", "华南区域"),
            ("store_004", "南方大药房福田分店", "area_south", "华南区域"),
        ];
        for (sid, sname, aid, aname) in &regions {
            conn.execute(
                "INSERT INTO store_regions (store_id, store_name, area_id, area_name) VALUES (?1, ?2, ?3, ?4)",
                params![sid, sname, aid, aname],
            )?;
        }
    }

    let count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0))?;
    if count > 0 {
        return Ok(());
    }

    let users = vec![
        (Uuid::new_v4().to_string(), "reg_clerk", "华北总店登记员", "registration_clerk", Some("store_001"), Some("area_north")),
        (Uuid::new_v4().to_string(), "reg_clerk_s2", "朝阳分店登记员", "registration_clerk", Some("store_002"), Some("area_north")),
        (Uuid::new_v4().to_string(), "reg_clerk_s3", "华南总店登记员", "registration_clerk", Some("store_003"), Some("area_south")),
        (Uuid::new_v4().to_string(), "audit_super", "华北审核主管王主管", "audit_supervisor", Some("store_001"), Some("area_north")),
        (Uuid::new_v4().to_string(), "audit_super_s", "华南审核主管李主管", "audit_supervisor", Some("store_003"), Some("area_south")),
        (Uuid::new_v4().to_string(), "review_mgr", "总部复核负责人", "review_manager", None, None),
        (Uuid::new_v4().to_string(), "store_clerk", "华北总店店员小王", "store_clerk", Some("store_001"), Some("area_north")),
        (Uuid::new_v4().to_string(), "store_clerk_s2", "朝阳分店店员小刘", "store_clerk", Some("store_002"), Some("area_north")),
        (Uuid::new_v4().to_string(), "store_clerk_s3", "华南总店店员小陈", "store_clerk", Some("store_003"), Some("area_south")),
        (Uuid::new_v4().to_string(), "pharmacist", "华北执业药师李医生", "pharmacist", Some("store_001"), Some("area_north")),
        (Uuid::new_v4().to_string(), "pharmacist_s", "华南执业药师张医生", "pharmacist", Some("store_003"), Some("area_south")),
        (Uuid::new_v4().to_string(), "area_mgr_n", "华北区域经理张经理", "area_manager", None, Some("area_north")),
        (Uuid::new_v4().to_string(), "area_mgr_s", "华南区域经理刘经理", "area_manager", None, Some("area_south")),
    ];

    let password_hash = hash("123456", DEFAULT_COST).unwrap();

    for (id, username, name, role, store_id, area_id) in &users {
        conn.execute(
            "INSERT INTO users (id, username, password_hash, name, role, store_id, area_id)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                id,
                username,
                &password_hash,
                name,
                role,
                store_id,
                area_id
            ],
        )?;
    }

    seed_sample_orders(conn)?;

    Ok(())
}

fn seed_sample_orders(conn: &Connection) -> Result<()> {
    let clerk_north_id: String = conn.query_row(
        "SELECT id FROM users WHERE username = 'reg_clerk'",
        [],
        |row| row.get(0),
    )?;
    let clerk_north_name: String = conn.query_row(
        "SELECT name FROM users WHERE username = 'reg_clerk'",
        [],
        |row| row.get(0),
    )?;
    let clerk_south_id: String = conn.query_row(
        "SELECT id FROM users WHERE username = 'reg_clerk_s3'",
        [],
        |row| row.get(0),
    )?;
    let clerk_south_name: String = conn.query_row(
        "SELECT name FROM users WHERE username = 'reg_clerk_s3'",
        [],
        |row| row.get(0),
    )?;
    let audit_north_id: String = conn.query_row(
        "SELECT id FROM users WHERE username = 'audit_super'",
        [],
        |row| row.get(0),
    )?;
    let audit_north_name: String = conn.query_row(
        "SELECT name FROM users WHERE username = 'audit_super'",
        [],
        |row| row.get(0),
    )?;
    let pharmacist_north_id: String = conn.query_row(
        "SELECT id FROM users WHERE username = 'pharmacist'",
        [],
        |row| row.get(0),
    )?;
    let pharmacist_north_name: String = conn.query_row(
        "SELECT name FROM users WHERE username = 'pharmacist'",
        [],
        |row| row.get(0),
    )?;

    let today = chrono::Local::now().date_naive();
    let now_iso = chrono::Utc::now().to_rfc3339();

    let samples = vec![
        (
            "HYD202401001", "M001", "张三", "13800138001",
            "store_001", "北方大药房总店", "area_north", "华北区域",
            "高血压", "硝苯地平缓释片 10mg*30片",
            "pending_submit", "registration",
            clerk_north_id.clone(), clerk_north_name.clone(),
            None::<String>, None::<String>,
            today + chrono::Duration::days(5),
            None::<String>,
        ),
        (
            "HYD202401002", "M002", "李四", "13800138002",
            "store_001", "北方大药房总店", "area_north", "华北区域",
            "糖尿病", "二甲双胍 0.5g*60片",
            "in_purchase", "purchase",
            clerk_north_id.clone(), clerk_north_name.clone(),
            Some(audit_north_id.clone()), Some(audit_north_name.clone()),
            today + chrono::Duration::days(3),
            Some((chrono::Utc::now() + chrono::Duration::hours(24)).to_rfc3339()),
        ),
        (
            "HYD202401003", "M003", "王五", "13800138003",
            "store_001", "北方大药房总店", "area_north", "华北区域",
            "高血脂", "阿托伐他汀钙片 20mg*7片",
            "in_reminder", "reminder",
            clerk_north_id.clone(), clerk_north_name.clone(),
            Some(pharmacist_north_id.clone()), Some(pharmacist_north_name.clone()),
            today + chrono::Duration::days(1),
            Some((chrono::Utc::now() + chrono::Duration::hours(12)).to_rfc3339()),
        ),
        (
            "HYD202401004", "M004", "赵六", "13800138004",
            "store_002", "北方大药房朝阳分店", "area_north", "华北区域",
            "冠心病", "阿司匹林肠溶片 100mg*30片",
            "in_followup", "followup",
            clerk_north_id.clone(), clerk_north_name.clone(),
            Some(audit_north_id.clone()), Some(audit_north_name.clone()),
            today - chrono::Duration::days(1),
            Some((chrono::Utc::now() - chrono::Duration::hours(2)).to_rfc3339()),
        ),
        (
            "HYD202401005", "M005", "钱七", "13800138005",
            "store_001", "北方大药房总店", "area_north", "华北区域",
            "慢性胃炎", "奥美拉唑肠溶胶囊 20mg*14粒",
            "returned", "registration",
            clerk_north_id.clone(), clerk_north_name.clone(),
            None::<String>, None::<String>,
            today + chrono::Duration::days(7),
            None::<String>,
        ),
        (
            "HYD202401006", "M006", "孙八", "13800138006",
            "store_003", "南方大药房总店", "area_south", "华南区域",
            "骨质疏松", "碳酸钙D3片 600mg*60片",
            "reviewing", "review",
            clerk_south_id.clone(), clerk_south_name.clone(),
            None::<String>, None::<String>,
            today + chrono::Duration::days(2),
            None::<String>,
        ),
        (
            "HYD202401007", "M007", "周九", "13800138007",
            "store_003", "南方大药房总店", "area_south", "华南区域",
            "支气管炎", "阿莫西林胶囊 0.25g*24粒",
            "submitted", "registration",
            clerk_south_id.clone(), clerk_south_name.clone(),
            None::<String>, None::<String>,
            today + chrono::Duration::days(4),
            None::<String>,
        ),
        (
            "HYD202401008", "M008", "吴十", "13800138008",
            "store_004", "南方大药房福田分店", "area_south", "华南区域",
            "湿疹", "氯雷他定片 10mg*6片",
            "purchase_completed", "purchase",
            clerk_south_id.clone(), clerk_south_name.clone(),
            None::<String>, None::<String>,
            today + chrono::Duration::days(6),
            None::<String>,
        ),
        (
            "HYD202401009", "M009", "郑十一", "13800138009",
            "store_001", "北方大药房总店", "area_north", "华北区域",
            "偏头痛", "布洛芬缓释胶囊 0.3g*20粒",
            "archived", "archived",
            clerk_north_id.clone(), clerk_north_name.clone(),
            None::<String>, None::<String>,
            today - chrono::Duration::days(15),
            None::<String>,
        ),
    ];

    for (order_no, member_id, member_name, member_phone, store_id, store_name,
         area_id, area_name, diagnosis, medications, status, current_stage,
         created_by, created_by_name, resp_id, resp_name, due_date, timeout_at) in &samples
    {
        let id = Uuid::new_v4().to_string();
        let due_date_str = due_date.format("%Y-%m-%d").to_string();

        let warning_level = if due_date < &today {
            "overdue"
        } else if due_date <= &(today + chrono::Duration::days(3)) {
            "near_due"
        } else {
            "normal"
        };

        conn.execute(
            r#"INSERT INTO medication_orders
               (id, order_no, member_id, member_name, member_phone,
                store_id, store_name, area_id, area_name,
                diagnosis, medications, status, current_stage,
                created_by, created_by_name,
                responsible_person_id, responsible_person_name,
                due_date, stage_timeout_at, warning_level,
                submitted_at, archived_at)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10,
                       ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22)"#,
            params![
                id,
                order_no,
                member_id,
                member_name,
                member_phone,
                store_id,
                store_name,
                area_id,
                area_name,
                diagnosis,
                medications,
                status,
                current_stage,
                created_by,
                created_by_name,
                resp_id,
                resp_name,
                due_date_str,
                timeout_at,
                warning_level,
                if status == &"submitted" || status.starts_with("in_") || status == &"reviewing" || status == &"purchase_completed" || status == &"reminder_completed" || status == &"followup_completed" {
                    Some(now_iso.clone())
                } else { None },
                if status == &"archived" { Some(now_iso.clone()) } else { None },
            ],
        )?;

        let audit_id = Uuid::new_v4().to_string();
        let ctx = if status == &"in_followup" {
            Some(serde_json::json!({"timeout": true, "responsible": resp_name, "hours_overdue": 2}).to_string())
        } else { None };
        conn.execute(
            r#"INSERT INTO audit_remarks
               (id, order_id, action, from_status, to_status, remark,
                operator_id, operator_name, context_info)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"#,
            params![
                audit_id,
                id,
                "创建",
                None::<String>,
                Some(status),
                "系统初始化创建示例单据",
                created_by,
                created_by_name,
                ctx,
            ],
        )?;

        if status == &"returned" {
            let exc_id = Uuid::new_v4().to_string();
            conn.execute(
                r#"INSERT INTO exception_records
                   (id, order_id, exception_type, description,
                    reported_by, reported_by_name,
                    responsible_person_id, responsible_person_name)
                   VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"#,
                params![
                    exc_id,
                    id,
                    "returned",
                    "退回原因为缺少诊断证明，需要补充病历附件",
                    audit_north_id,
                    audit_north_name,
                    created_by,
                    created_by_name,
                ],
            )?;
            let ret_audit_id = Uuid::new_v4().to_string();
            let ret_ctx = serde_json::json!({
                "return_reason": "缺少诊断证明",
                "returned_by": audit_north_name,
                "original_submit_version": 1,
                "requires_action": "补充病历附件"
            }).to_string();
            conn.execute(
                r#"INSERT INTO audit_remarks
                   (id, order_id, action, from_status, to_status, remark,
                    operator_id, operator_name, context_info)
                   VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"#,
                params![
                    ret_audit_id,
                    id,
                    "退回",
                    Some("submitted"),
                    Some("returned"),
                    "缺少诊断证明，退回补正",
                    audit_north_id,
                    audit_north_name,
                    Some(ret_ctx),
                ],
            )?;
        }

        if status == &"in_followup" {
            let timeout_audit_id = Uuid::new_v4().to_string();
            let to_ctx = serde_json::json!({
                "timeout_stage": "followup",
                "responsible_person": resp_name,
                "timeout_hours": 2,
                "due_at": timeout_at,
                "attribution": "节点超时自动归责到办理人"
            }).to_string();
            conn.execute(
                r#"INSERT INTO audit_remarks
                   (id, order_id, action, from_status, to_status, remark,
                    operator_id, operator_name, context_info)
                   VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"#,
                params![
                    timeout_audit_id,
                    id,
                    "节点超时归责",
                    Some("in_followup"),
                    Some("in_followup"),
                    "回访登记办理超时2小时，已自动归责",
                    audit_north_id,
                    audit_north_name,
                    Some(to_ctx),
                ],
            )?;
        }
    }

    Ok(())
}
