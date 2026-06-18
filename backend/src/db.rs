use rusqlite::{params, Connection};
use chrono::{Utc, DateTime, Duration};
use uuid::Uuid;
use std::path::Path;

pub fn init_db(db_path: &str) -> Result<(), Box<dyn std::error::Error>> {
    let path = Path::new(db_path);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }

    let conn = Connection::open(db_path)?;

    conn.execute(
        "CREATE TABLE IF NOT EXISTS production_tickets (
            id TEXT PRIMARY KEY,
            ticket_no TEXT NOT NULL UNIQUE,
            product_name TEXT NOT NULL,
            product_model TEXT NOT NULL,
            batch_no TEXT NOT NULL,
            quantity INTEGER NOT NULL,
            process_module TEXT NOT NULL,
            status TEXT NOT NULL,
            current_handler TEXT NOT NULL,
            responsible_person TEXT NOT NULL,
            deadline TEXT NOT NULL,
            warning_level TEXT NOT NULL,
            version INTEGER NOT NULL DEFAULT 1,
            audit_remark TEXT,
            correction_required INTEGER NOT NULL DEFAULT 0,
            correction_note TEXT,
            last_correction_type TEXT,
            last_correction_operator TEXT,
            last_correction_version INTEGER,
            last_correction_version_from INTEGER,
            last_correction_audit_id TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )",
        [],
    )?;

    conn.execute(
        "CREATE TABLE IF NOT EXISTS audit_logs (
            id TEXT PRIMARY KEY,
            ticket_id TEXT NOT NULL,
            ticket_no TEXT NOT NULL,
            operator TEXT NOT NULL,
            operator_role TEXT NOT NULL,
            action TEXT NOT NULL,
            from_status TEXT NOT NULL,
            to_status TEXT NOT NULL,
            failure_reason TEXT,
            remark TEXT,
            correction_type TEXT,
            version_from INTEGER,
            version_to INTEGER,
            created_at TEXT NOT NULL,
            FOREIGN KEY (ticket_id) REFERENCES production_tickets(id)
        )",
        [],
    )?;

    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_tickets_status ON production_tickets(status)",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_tickets_module ON production_tickets(process_module)",
        [],
    )?;
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_audit_ticket ON audit_logs(ticket_id)",
        [],
    )?;

    Ok(())
}

pub fn seed_data(db_path: &str) -> Result<(), Box<dyn std::error::Error>> {
    let conn = Connection::open(db_path)?;

    let count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM production_tickets",
        [],
        |row| row.get(0),
    )?;

    if count > 0 {
        return Ok(());
    }

    let now = Utc::now();

    let demo_tickets = vec![
        (
            "SC-202606-001",
            "贴片电阻",
            "0805-10KΩ",
            "B20260618001",
            50000,
            "production_order",
            "pending_correction",
            "material_clerk",
            "张伟",
            now + Duration::days(2),
            "urgent",
            "BOM清单中缺少电容型号规格",
            true,
            None::<String>,
            None::<String>,
            None::<i32>,
            None::<i32>,
        ),
        (
            "SC-202606-002",
            "集成电路",
            "STM32F103C8T6",
            "B20260618002",
            2000,
            "process_inspection",
            "pending_correction",
            "material_clerk",
            "李娜",
            now + Duration::days(1),
            "critical",
            "首件检验报告缺失，需补录焊接温度曲线",
            true,
            None::<String>,
            None::<String>,
            None::<i32>,
            None::<i32>,
        ),
        (
            "SC-202606-003",
            "电解电容",
            "100μF/25V",
            "B20260618003",
            10000,
            "finished_warehousing",
            "under_review",
            "quality_engineer",
            "王强",
            now + Duration::days(3),
            "attention",
            "品质工程师复核补录：耐压测试数据已补齐，需补充老化试验记录",
            false,
            Some("review_supplement".to_string()),
            Some("王强".to_string()),
            Some(2),
            Some(1),
        ),
        (
            "SC-202606-004",
            "二极管",
            "1N4007",
            "B20260618004",
            30000,
            "production_order",
            "under_review",
            "quality_engineer",
            "赵敏",
            now + Duration::days(5),
            "normal",
            "",
            false,
            None::<String>,
            None::<String>,
            None::<i32>,
            None::<i32>,
        ),
        (
            "SC-202606-005",
            "三极管",
            "S9013",
            "B20260618005",
            15000,
            "process_inspection",
            "completed",
            "production_manager",
            "孙磊",
            now - Duration::days(1),
            "normal",
            "已完成全部检验，合格入库",
            false,
            None::<String>,
            None::<String>,
            None::<i32>,
            None::<i32>,
        ),
        (
            "SC-202606-006",
            "电感",
            "10μH 0805",
            "B20260618006",
            8000,
            "finished_warehousing",
            "pending_correction",
            "material_clerk",
            "周婷",
            now + Duration::hours(12),
            "critical",
            "入库数量与送检单不符，待核实",
            true,
            None::<String>,
            None::<String>,
            None::<i32>,
            None::<i32>,
        ),
        (
            "SC-202606-007",
            "PCB板",
            "FR-4 双层板",
            "B20260618007",
            5000,
            "production_order",
            "under_review",
            "quality_engineer",
            "吴峰",
            now + Duration::days(4),
            "attention",
            "品质工程师复核补录：阻抗测试报告已补录，待确认铜厚测量数据",
            false,
            Some("review_supplement".to_string()),
            Some("吴峰".to_string()),
            Some(2),
            Some(1),
        ),
        (
            "SC-202606-008",
            "连接器",
            "2.54mm排针",
            "B20260618008",
            20000,
            "process_inspection",
            "completed",
            "production_manager",
            "郑华",
            now - Duration::days(2),
            "normal",
            "抽检合格，批量放行",
            false,
            None::<String>,
            None::<String>,
            None::<i32>,
            None::<i32>,
        ),
    ];

    for (
        ticket_no,
        product_name,
        product_model,
        batch_no,
        quantity,
        process_module,
        status,
        current_handler,
        responsible_person,
        deadline,
        warning_level,
        correction_note,
        correction_required,
        last_correction_type,
        last_correction_operator,
        last_correction_version,
        last_correction_version_from,
    ) in demo_tickets
    {
        let id = Uuid::new_v4();
        let version: i32 = if last_correction_version.is_some() {
            last_correction_version.unwrap()
        } else {
            1
        };
        let c_note = if correction_note.is_empty() { None } else { Some(correction_note) };
        conn.execute(
            "INSERT INTO production_tickets (
                id, ticket_no, product_name, product_model, batch_no,
                quantity, process_module, status, current_handler, responsible_person,
                deadline, warning_level, version, audit_remark, correction_required,
                correction_note, last_correction_type, last_correction_operator,
                last_correction_version, last_correction_version_from,
                last_correction_audit_id, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23)",
            params![
                id.to_string(),
                ticket_no,
                product_name,
                product_model,
                batch_no,
                quantity,
                process_module,
                status,
                current_handler,
                responsible_person,
                deadline.to_rfc3339(),
                warning_level,
                version,
                None::<String>,
                if correction_required { 1 } else { 0 },
                c_note,
                last_correction_type,
                last_correction_operator,
                last_correction_version,
                last_correction_version_from,
                None::<String>,
                now.to_rfc3339(),
                now.to_rfc3339(),
            ],
        )?;

        let log_id = Uuid::new_v4();
        conn.execute(
            "INSERT INTO audit_logs (
                id, ticket_id, ticket_no, operator, operator_role,
                action, from_status, to_status, failure_reason, remark,
                correction_type, version_from, version_to, created_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
            params![
                log_id.to_string(),
                id.to_string(),
                ticket_no,
                responsible_person,
                current_handler,
                "创建工单",
                "pending_correction",
                status,
                None::<String>,
                Some("系统初始化创建"),
                None::<String>,
                None::<i32>,
                Some(1),
                now.to_rfc3339(),
            ],
        )?;

        if last_correction_type.is_some() {
            let supplement_log_id = Uuid::new_v4();
            let c_type = last_correction_type.as_deref().unwrap();
            let c_operator = last_correction_operator.as_deref().unwrap();
            let c_version = last_correction_version.unwrap();
            let c_from = last_correction_version_from.unwrap_or(1);
            conn.execute(
                "INSERT INTO audit_logs (
                    id, ticket_id, ticket_no, operator, operator_role,
                    action, from_status, to_status, failure_reason, remark,
                    correction_type, version_from, version_to, created_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
                params![
                    supplement_log_id.to_string(),
                    id.to_string(),
                    ticket_no,
                    c_operator,
                    current_handler,
                    "补录信息",
                    "under_review",
                    "under_review",
                    None::<String>,
                    c_note,
                    c_type,
                    Some(c_from),
                    Some(c_version),
                    now.to_rfc3339(),
                ],
            )?;

            conn.execute(
                "UPDATE production_tickets SET last_correction_audit_id = ?1 WHERE id = ?2",
                params![supplement_log_id.to_string(), id.to_string()],
            )?;
        }
    }

    Ok(())
}

pub fn get_db_connection(db_path: &str) -> Result<Connection, rusqlite::Error> {
    Connection::open(db_path)
}
