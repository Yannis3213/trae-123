use r2d2::Pool;
use r2d2_sqlite::SqliteConnectionManager;
use rusqlite::{params, Connection};
use std::sync::Arc;
use bcrypt::{hash, DEFAULT_COST};

pub type DbPool = Arc<Pool<SqliteConnectionManager>>;

#[rocket_sync_db_pools::database("clinic_db")]
pub struct DbConn;

pub fn init_pool() -> DbPool {
    let manager = SqliteConnectionManager::file("clinic_orders.db");
    let pool = Pool::new(manager).expect("Failed to create connection pool");
    Arc::new(pool)
}

pub fn init_db() -> Result<(), Box<dyn std::error::Error>> {
    let conn = Connection::open("clinic_orders.db")?;
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "foreign_keys", "ON")?;

    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            real_name TEXT NOT NULL,
            role TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS glasses_orders (
            id TEXT PRIMARY KEY,
            order_no TEXT UNIQUE NOT NULL,
            patient_name TEXT NOT NULL,
            patient_phone TEXT NOT NULL,
            patient_id_card TEXT,
            exam_record TEXT,
            exam_evidence_attachments TEXT DEFAULT '[]',
            lens_order TEXT,
            lens_order_evidence_attachments TEXT DEFAULT '[]',
            pickup_notification TEXT,
            status TEXT NOT NULL,
            created_by TEXT NOT NULL,
            created_by_name TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_by TEXT,
            updated_at TEXT,
            version INTEGER NOT NULL DEFAULT 1,
            correction_notes TEXT,
            UNIQUE(patient_id_card, status)
        );

        CREATE INDEX IF NOT EXISTS idx_orders_status ON glasses_orders(status);
        CREATE INDEX IF NOT EXISTS idx_orders_created_by ON glasses_orders(created_by);
        CREATE INDEX IF NOT EXISTS idx_orders_patient_name ON glasses_orders(patient_name);
        CREATE INDEX IF NOT EXISTS idx_orders_patient_phone ON glasses_orders(patient_phone);
        CREATE INDEX IF NOT EXISTS idx_orders_patient_id_card ON glasses_orders(patient_id_card);
        CREATE INDEX IF NOT EXISTS idx_orders_order_no ON glasses_orders(order_no);

        CREATE TABLE IF NOT EXISTS attachments (
            id TEXT PRIMARY KEY,
            order_id TEXT NOT NULL,
            file_name TEXT NOT NULL,
            file_type TEXT NOT NULL,
            file_data BLOB,
            file_size INTEGER DEFAULT 0,
            uploaded_at TEXT NOT NULL,
            uploaded_by TEXT NOT NULL,
            category TEXT NOT NULL,
            FOREIGN KEY (order_id) REFERENCES glasses_orders(id)
        );

        CREATE INDEX IF NOT EXISTS idx_attachments_order_id ON attachments(order_id);

        CREATE TABLE IF NOT EXISTS processing_records (
            id TEXT PRIMARY KEY,
            order_id TEXT NOT NULL,
            processed_by TEXT NOT NULL,
            processed_by_name TEXT NOT NULL,
            action TEXT NOT NULL,
            previous_status TEXT NOT NULL,
            new_status TEXT NOT NULL,
            notes TEXT,
            processed_at TEXT NOT NULL,
            FOREIGN KEY (order_id) REFERENCES glasses_orders(id)
        );

        CREATE INDEX IF NOT EXISTS idx_proc_records_order_id ON processing_records(order_id);
        CREATE INDEX IF NOT EXISTS idx_proc_records_processed_by ON processing_records(processed_by);

        CREATE TABLE IF NOT EXISTS audit_notes (
            id TEXT PRIMARY KEY,
            order_id TEXT NOT NULL,
            author TEXT NOT NULL,
            author_name TEXT NOT NULL,
            content TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (order_id) REFERENCES glasses_orders(id)
        );

        CREATE INDEX IF NOT EXISTS idx_audit_notes_order_id ON audit_notes(order_id);

        CREATE TABLE IF NOT EXISTS exception_records (
            id TEXT PRIMARY KEY,
            order_id TEXT NOT NULL,
            exception_type TEXT NOT NULL,
            reason TEXT NOT NULL,
            operation TEXT NOT NULL,
            operator TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (order_id) REFERENCES glasses_orders(id)
        );

        CREATE INDEX IF NOT EXISTS idx_exceptions_order_id ON exception_records(order_id);
        CREATE INDEX IF NOT EXISTS idx_exceptions_type ON exception_records(exception_type);

        CREATE TABLE IF NOT EXISTS notifications (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            order_id TEXT,
            title TEXT NOT NULL,
            content TEXT NOT NULL,
            is_read INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
        "#
    )?;

    seed_demo_users(&conn)?;
    seed_demo_orders(&conn)?;

    Ok(())
}

fn seed_demo_users(conn: &Connection) -> Result<(), Box<dyn std::error::Error>> {
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0))?;
    if count > 0 {
        return Ok(());
    }

    let users = vec![
        (
            "user_opt_001",
            "optometrist1",
            hash("opt123456", DEFAULT_COST).unwrap(),
            "张明",
            "optometrist",
        ),
        (
            "user_opt_002",
            "optometrist2",
            hash("opt123456", DEFAULT_COST).unwrap(),
            "李芳",
            "optometrist",
        ),
        (
            "user_eye_001",
            "doctor1",
            hash("doc123456", DEFAULT_COST).unwrap(),
            "王医生",
            "ophthalmologist",
        ),
        (
            "user_eye_002",
            "doctor2",
            hash("doc123456", DEFAULT_COST).unwrap(),
            "陈医生",
            "ophthalmologist",
        ),
        (
            "user_ops_001",
            "manager1",
            hash("mgr123456", DEFAULT_COST).unwrap(),
            "刘主管",
            "operations_manager",
        ),
    ];

    let now = chrono::Utc::now().to_rfc3339();
    for (id, username, password_hash, real_name, role) in users {
        conn.execute(
            "INSERT INTO users (id, username, password_hash, real_name, role, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![id, username, password_hash, real_name, role, now],
        )?;
    }

    Ok(())
}

fn seed_demo_orders(conn: &Connection) -> Result<(), Box<dyn std::error::Error>> {
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM glasses_orders", [], |row| row.get(0))?;
    if count > 0 {
        return Ok(());
    }

    let now = chrono::Utc::now();

    let exam1 = serde_json::to_string(&crate::models::EyeExamRecord {
        left_sphere: -2.5, left_cylinder: -0.5, left_axis: 90,
        right_sphere: -3.0, right_cylinder: -0.75, right_axis: 180,
        pd: 62.0, notes: "常规验光，无特殊情况".to_string(),
    }).unwrap();

    let exam2 = serde_json::to_string(&crate::models::EyeExamRecord {
        left_sphere: -4.0, left_cylinder: -1.0, left_axis: 45,
        right_sphere: -4.5, right_cylinder: -1.25, right_axis: 135,
        pd: 64.0, notes: "散光较大，需定制镜片".to_string(),
    }).unwrap();

    let lens1 = serde_json::to_string(&crate::models::LensOrderInfo {
        left_lens_type: "单光".to_string(),
        right_lens_type: "单光".to_string(),
        left_lens_material: "树脂1.56".to_string(),
        right_lens_material: "树脂1.56".to_string(),
        frame_model: "FR-A1001".to_string(),
        frame_color: "黑色".to_string(),
        order_deadline: now + chrono::Duration::days(3),
        ordered_at: Some(now),
        supplier_name: "阳光眼镜供应商".to_string(),
    }).unwrap();

    let orders = vec![
        (
            "order_001", "ORD202506010001", "赵小明", "13800138001", Some("110101199001011234"),
            Some(&exam1), "[]", Some(&lens1), "[]", None,
            "pending_correction", "user_opt_001", "张明",
        ),
        (
            "order_002", "ORD202506010002", "孙小红", "13900139002", None,
            Some(&exam2), "[]", None, "[]", None,
            "under_review", "user_opt_002", "李芳",
        ),
        (
            "order_003", "ORD202506010003", "周小华", "13700137003", Some("110101198505055678"),
            Some(&exam1), "[]", Some(&lens1), "[]", None,
            "completed", "user_opt_001", "张明",
        ),
        (
            "order_004", "ORD202506010004", "吴小军", "13600136004", None,
            None, "[]", None, "[]", None,
            "pending_correction", "user_opt_002", "李芳",
        ),
        (
            "order_005", "ORD202506010005", "郑小丽", "13500135005", Some("110101199212123456"),
            Some(&exam2), "[]", Some(&lens1), "[]", None,
            "under_review", "user_opt_001", "张明",
        ),
    ];

    for (id, order_no, patient_name, patient_phone, patient_id_card,
         exam_record, exam_atts, lens_order, lens_atts, pickup_notification,
         status, created_by, created_by_name) in orders {

        let pickup = pickup_notification.map(|p: &str| p.to_string());
        conn.execute(
            "INSERT INTO glasses_orders (
                id, order_no, patient_name, patient_phone, patient_id_card,
                exam_record, exam_evidence_attachments, lens_order, lens_order_evidence_attachments,
                pickup_notification, status, created_by, created_by_name, created_at, version
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, 1)",
            params![
                id, order_no, patient_name, patient_phone, patient_id_card,
                exam_record, exam_atts, lens_order, lens_atts,
                pickup, status, created_by, created_by_name, now.to_rfc3339()
            ],
        )?;

        let rec_id = format!("proc_{}", id);
        conn.execute(
            "INSERT INTO processing_records (
                id, order_id, processed_by, processed_by_name, action,
                previous_status, new_status, notes, processed_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                rec_id, id, created_by, created_by_name, "create",
                "", status, "创建配镜订单", now.to_rfc3339()
            ],
        )?;
    }

    Ok(())
}
