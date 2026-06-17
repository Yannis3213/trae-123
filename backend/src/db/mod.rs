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
            diagnosis TEXT NOT NULL,
            medications TEXT NOT NULL,
            status TEXT NOT NULL,
            current_stage TEXT NOT NULL,
            created_by TEXT NOT NULL,
            created_by_name TEXT NOT NULL,
            assigned_to TEXT,
            assigned_to_name TEXT,
            purchase_info TEXT,
            reminder_info TEXT,
            followup_info TEXT,
            due_date TEXT NOT NULL,
            warning_level TEXT NOT NULL DEFAULT 'normal',
            version INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            submitted_at TEXT,
            archived_at TEXT
        );

        CREATE INDEX IF NOT EXISTS idx_orders_status ON medication_orders(status);
        CREATE INDEX IF NOT EXISTS idx_orders_store ON medication_orders(store_id);
        CREATE INDEX IF NOT EXISTS idx_orders_member ON medication_orders(member_name);
        CREATE INDEX IF NOT EXISTS idx_orders_due ON medication_orders(due_date);
        CREATE INDEX IF NOT EXISTS idx_orders_warning ON medication_orders(warning_level);

        CREATE TABLE IF NOT EXISTS audit_remarks (
            id TEXT PRIMARY KEY,
            order_id TEXT NOT NULL,
            action TEXT NOT NULL,
            from_status TEXT,
            to_status TEXT,
            remark TEXT NOT NULL,
            operator_id TEXT NOT NULL,
            operator_name TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (order_id) REFERENCES medication_orders(id)
        );

        CREATE INDEX IF NOT EXISTS idx_audit_order ON audit_remarks(order_id);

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
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0))?;
    if count > 0 {
        return Ok(());
    }

    let users = vec![
        (
            Uuid::new_v4().to_string(),
            "reg_clerk",
            "会员用药登记员",
            "registration_clerk",
            Some("store_001"),
            None,
        ),
        (
            Uuid::new_v4().to_string(),
            "audit_super",
            "会员用药审核主管",
            "audit_supervisor",
            Some("store_001"),
            None,
        ),
        (
            Uuid::new_v4().to_string(),
            "review_mgr",
            "连锁药房复核负责人",
            "review_manager",
            None,
            Some("area_north"),
        ),
        (
            Uuid::new_v4().to_string(),
            "store_clerk",
            "门店店员小王",
            "store_clerk",
            Some("store_001"),
            None,
        ),
        (
            Uuid::new_v4().to_string(),
            "pharmacist",
            "执业药师李医生",
            "pharmacist",
            Some("store_001"),
            None,
        ),
        (
            Uuid::new_v4().to_string(),
            "area_mgr",
            "区域经理张经理",
            "area_manager",
            None,
            Some("area_north"),
        ),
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
    let clerk_id: String = conn.query_row(
        "SELECT id FROM users WHERE username = 'reg_clerk'",
        [],
        |row| row.get(0),
    )?;
    let clerk_name: String = conn.query_row(
        "SELECT name FROM users WHERE username = 'reg_clerk'",
        [],
        |row| row.get(0),
    )?;

    let today = chrono::Local::now().date_naive();
    let samples = vec![
        (
            "HYD202401001",
            "M001",
            "张三",
            "13800138001",
            "store_001",
            "北方大药房总店",
            "高血压",
            "硝苯地平缓释片 10mg*30片，每日1次",
            "pending_submit",
            "registration",
            today + chrono::Duration::days(5),
        ),
        (
            "HYD202401002",
            "M002",
            "李四",
            "13800138002",
            "store_001",
            "北方大药房总店",
            "糖尿病",
            "二甲双胍 0.5g*60片，每日2次",
            "in_purchase",
            "purchase",
            today + chrono::Duration::days(3),
        ),
        (
            "HYD202401003",
            "M003",
            "王五",
            "13800138003",
            "store_001",
            "北方大药房总店",
            "高血脂",
            "阿托伐他汀钙片 20mg*7片，每日1次",
            "in_reminder",
            "reminder",
            today + chrono::Duration::days(1),
        ),
        (
            "HYD202401004",
            "M004",
            "赵六",
            "13800138004",
            "store_001",
            "北方大药房总店",
            "冠心病",
            "阿司匹林肠溶片 100mg*30片，每日1次",
            "in_followup",
            "followup",
            today - chrono::Duration::days(1),
        ),
        (
            "HYD202401005",
            "M005",
            "钱七",
            "13800138005",
            "store_001",
            "北方大药房总店",
            "慢性胃炎",
            "奥美拉唑肠溶胶囊 20mg*14粒，每日1次",
            "returned",
            "registration",
            today + chrono::Duration::days(7),
        ),
        (
            "HYD202401006",
            "M006",
            "孙八",
            "13800138006",
            "store_001",
            "北方大药房总店",
            "骨质疏松",
            "碳酸钙D3片 600mg*60片，每日1次",
            "reviewing",
            "review",
            today + chrono::Duration::days(2),
        ),
    ];

    for (order_no, member_id, member_name, member_phone, store_id, store_name,
         diagnosis, medications, status, current_stage, due_date) in &samples {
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
                store_id, store_name, diagnosis, medications, status,
                current_stage, created_by, created_by_name, due_date, warning_level)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)"#,
            params![
                id,
                order_no,
                member_id,
                member_name,
                member_phone,
                store_id,
                store_name,
                diagnosis,
                medications,
                status,
                current_stage,
                clerk_id,
                clerk_name,
                due_date_str,
                warning_level,
            ],
        )?;

        let audit_id = Uuid::new_v4().to_string();
        conn.execute(
            r#"INSERT INTO audit_remarks
               (id, order_id, action, from_status, to_status, remark,
                operator_id, operator_name)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"#,
            params![
                audit_id,
                id,
                "创建",
                None::<String>,
                Some(status),
                "系统初始化创建示例单据",
                clerk_id,
                clerk_name,
            ],
        )?;
    }

    Ok(())
}
