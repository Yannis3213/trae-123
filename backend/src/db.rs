use r2d2::Pool;
use r2d2_sqlite::SqliteConnectionManager;
use rusqlite::{params, Connection};
use std::sync::Arc;
use bcrypt::{hash, DEFAULT_COST};

pub type DbPool = Arc<Pool<SqliteConnectionManager>>;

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
            pickup_evidence_attachments TEXT DEFAULT '[]',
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
    let ts = |offset_hours: i64| (now + chrono::Duration::hours(offset_hours)).to_rfc3339();
    let ts_dt = |offset_hours: i64| now + chrono::Duration::hours(offset_hours);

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
        order_deadline: ts_dt(72),
        ordered_at: Some(ts_dt(0)),
        supplier_name: "阳光眼镜供应商".to_string(),
    }).unwrap();

    let lens2 = serde_json::to_string(&crate::models::LensOrderInfo {
        left_lens_type: "散光定制".to_string(),
        right_lens_type: "散光定制".to_string(),
        left_lens_material: "树脂1.67".to_string(),
        right_lens_material: "树脂1.67".to_string(),
        frame_model: "FR-B2002".to_string(),
        frame_color: "银色".to_string(),
        order_deadline: ts_dt(120),
        ordered_at: Some(ts_dt(-6)),
        supplier_name: "精益光学定制".to_string(),
    }).unwrap();

    let pickup1 = serde_json::to_string(&crate::models::PickupNotification {
        notified_at: Some(ts_dt(-12)),
        notification_method: "电话+短信".to_string(),
        notification_evidence: "通话录音记录编号 CALL-20250602-001，短信回执已送达；取镜签收回执见附件 att_pickup_003（患者本人签名确认）".to_string(),
        picked_up_at: Some(ts_dt(-2)),
        recipient_name: Some("周小华".to_string()),
        recipient_id: Some("110101198505055678".to_string()),
    }).unwrap();

    let exam_atts_1 = serde_json::to_string(&vec![
        crate::models::AttachmentRef {
            id: "att_exam_001".to_string(),
            file_name: "验光单-赵小明.pdf".to_string(),
            file_type: "application/pdf".to_string(),
            uploaded_at: ts_dt(0),
            uploaded_by: "user_opt_001".to_string(),
        },
    ]).unwrap();

    let lens_atts_1 = "[]".to_string();

    let exam_atts_2 = serde_json::to_string(&vec![
        crate::models::AttachmentRef {
            id: "att_exam_002".to_string(),
            file_name: "验光原始记录-孙小红.jpg".to_string(),
            file_type: "image/jpeg".to_string(),
            uploaded_at: ts_dt(-60),
            uploaded_by: "user_opt_002".to_string(),
        },
    ]).unwrap();

    let lens_atts_2 = serde_json::to_string(&vec![
        crate::models::AttachmentRef {
            id: "att_lens_002".to_string(),
            file_name: "散光定制镜片合同.pdf".to_string(),
            file_type: "application/pdf".to_string(),
            uploaded_at: ts_dt(-50),
            uploaded_by: "user_opt_002".to_string(),
        },
    ]).unwrap();

    let exam_atts_3 = serde_json::to_string(&vec![
        crate::models::AttachmentRef {
            id: "att_exam_003".to_string(),
            file_name: "验光单-周小华.pdf".to_string(),
            file_type: "application/pdf".to_string(),
            uploaded_at: ts_dt(-168),
            uploaded_by: "user_opt_001".to_string(),
        },
    ]).unwrap();

    let lens_atts_3 = serde_json::to_string(&vec![
        crate::models::AttachmentRef {
            id: "att_lens_003".to_string(),
            file_name: "镜片订购确认单-周小华.pdf".to_string(),
            file_type: "application/pdf".to_string(),
            uploaded_at: ts_dt(-160),
            uploaded_by: "user_opt_001".to_string(),
        },
    ]).unwrap();

    let exam_atts_5 = serde_json::to_string(&vec![
        crate::models::AttachmentRef {
            id: "att_exam_005_v1".to_string(),
            file_name: "验光单-郑小丽-v1.jpg".to_string(),
            file_type: "image/jpeg".to_string(),
            uploaded_at: ts_dt(-96),
            uploaded_by: "user_opt_001".to_string(),
        },
        crate::models::AttachmentRef {
            id: "att_exam_005_v2".to_string(),
            file_name: "验光原始记录-轴位说明.pdf".to_string(),
            file_type: "application/pdf".to_string(),
            uploaded_at: ts_dt(-12),
            uploaded_by: "user_opt_001".to_string(),
        },
    ]).unwrap();

    let lens_atts_5 = serde_json::to_string(&vec![
        crate::models::AttachmentRef {
            id: "att_lens_005".to_string(),
            file_name: "定制镜片订购单.pdf".to_string(),
            file_type: "application/pdf".to_string(),
            uploaded_at: ts_dt(-90),
            uploaded_by: "user_opt_001".to_string(),
        },
    ]).unwrap();

    let pickup_atts_empty = "[]".to_string();

    let pickup_atts_3 = serde_json::to_string(&vec![
        crate::models::AttachmentRef {
            id: "att_pickup_003".to_string(),
            file_name: "取镜签收回执.jpg".to_string(),
            file_type: "image/jpeg".to_string(),
            uploaded_at: ts_dt(-2),
            uploaded_by: "user_ops_001".to_string(),
        },
    ]).unwrap();

    let pickup_atts_5 = serde_json::to_string(&vec![
        crate::models::AttachmentRef {
            id: "att_pickup_005".to_string(),
            file_name: "取镜签收回执-郑小丽.jpg".to_string(),
            file_type: "image/jpeg".to_string(),
            uploaded_at: ts_dt(-5),
            uploaded_by: "user_ops_001".to_string(),
        },
    ]).unwrap();

    let orders = vec![
        (
            "order_001", "ORD202506010001", "赵小明", "13800138001", Some("110101199001011234"),
            Some(&exam1), exam_atts_1.as_str(), Some(&lens1), lens_atts_1.as_str(), None, pickup_atts_empty.as_str(),
            "pending_correction", "user_opt_001", "张明", 2,
            Some("镜片订购确认单未上传附件，提交时被缺证据拦截；请尽快补充上传"),
        ),
        (
            "order_002", "ORD202506010002", "孙小红", "13900139002", None,
            Some(&exam2), exam_atts_2.as_str(), Some(&lens2), lens_atts_2.as_str(), None, pickup_atts_empty.as_str(),
            "under_review", "user_opt_002", "李芳", 1, None,
        ),
        (
            "order_003", "ORD202506010003", "周小华", "13700137003", Some("110101198505055678"),
            Some(&exam1), exam_atts_3.as_str(), Some(&lens1), lens_atts_3.as_str(), Some(&pickup1), pickup_atts_3.as_str(),
            "doctor_approved", "user_opt_001", "张明", 4, None,
        ),
        (
            "order_004", "ORD202506010004", "吴小军", "13600136004", None,
            None, "[]", None, "[]", None, "[]",
            "pending_correction", "user_opt_002", "李芳", 1,
            Some("缺少验光档案和镜片订购信息，请尽快补全"),
        ),
        (
            "order_005", "ORD202506010005", "郑小丽", "13500135005", Some("110101199212123456"),
            Some(&exam2), exam_atts_5.as_str(), Some(&lens2), lens_atts_5.as_str(), Some(&pickup1), pickup_atts_5.as_str(),
            "completed", "user_opt_001", "张明", 6, None,
        ),
    ];

    for (id, order_no, patient_name, patient_phone, patient_id_card,
         exam_record, exam_atts, lens_order, lens_atts, pickup_notification, pickup_atts,
         status, created_by, created_by_name, version, correction_notes) in orders {

        let pickup = pickup_notification.cloned();
        conn.execute(
            "INSERT INTO glasses_orders (
                id, order_no, patient_name, patient_phone, patient_id_card,
                exam_record, exam_evidence_attachments, lens_order, lens_order_evidence_attachments,
                pickup_notification, pickup_evidence_attachments, status,
                created_by, created_by_name, created_at, updated_by, updated_at, version, correction_notes
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19)",
            params![
                id, order_no, patient_name, patient_phone, patient_id_card,
                exam_record, exam_atts, lens_order, lens_atts,
                pickup, pickup_atts, status, created_by, created_by_name, ts(-72),
                if version > 1 { Some(created_by.to_string()) } else { None as Option<String> },
                if version > 1 { Some(ts(-24)) } else { None as Option<String> },
                version, correction_notes
            ],
        )?;
    }

    let proc_records = vec![
        ("proc_001_create", "order_001", "user_opt_001", "张明", "create", "", "pending_correction", "创建配镜订单：赵小明", ts(-72)),
        ("proc_001_correct", "order_001", "user_opt_001", "张明", "correct", "pending_correction", "pending_correction", "补正：重新测量瞳距，上传验光单", ts(-48)),
        ("proc_002_create", "order_002", "user_opt_002", "李芳", "create", "", "pending_correction", "创建配镜订单：孙小红（散光定制）", ts(-60)),
        ("proc_002_submit", "order_002", "user_opt_002", "李芳", "submit_for_review", "pending_correction", "under_review", "提交复核，验光档案和镜片订购信息已齐全", ts(-48)),
        ("proc_003_create", "order_003", "user_opt_001", "张明", "create", "", "pending_correction", "创建配镜订单：周小华", ts(-168)),
        ("proc_003_submit", "order_003", "user_opt_001", "张明", "submit_for_review", "pending_correction", "under_review", "提交复核", ts(-144)),
        ("proc_003_approve", "order_003", "user_eye_001", "王医生", "approve", "under_review", "doctor_approved", "医生通过：验光数据正常，镜片订购时限符合要求，请主管办结", ts(-120)),
        ("proc_004_create", "order_004", "user_opt_002", "李芳", "create", "", "pending_correction", "创建配镜订单：吴小军（信息不全待补正）", ts(-36)),
        ("proc_005_create", "order_005", "user_opt_001", "张明", "create", "", "pending_correction", "创建配镜订单：郑小丽", ts(-96)),
        ("proc_005_submit", "order_005", "user_opt_001", "张明", "submit_for_review", "pending_correction", "under_review", "提交复核", ts(-84)),
        ("proc_005_sendback", "order_005", "user_eye_002", "陈医生", "send_back_for_correction", "under_review", "pending_correction", "退回补正：散光轴位标注不清晰，请补充验光原始记录", ts(-72)),
        ("proc_005_resubmit1", "order_005", "user_opt_001", "张明", "submit_for_review", "pending_correction", "under_review", "重新提交：已补充验光原始记录", ts(-60)),
        ("proc_005_approve", "order_005", "user_eye_001", "王医生", "approve", "under_review", "doctor_approved", "医生通过：轴位说明清晰，镜片定制时限正常", ts(-48)),
        ("proc_005_complete", "order_005", "user_ops_001", "刘主管", "complete", "doctor_approved", "completed", "办结：患者已取镜，签收回执齐全", ts(-5)),
    ];

    for (id, oid, uid, uname, action, prev, new, notes, t) in proc_records {
        conn.execute(
            "INSERT INTO processing_records (id, order_id, processed_by, processed_by_name, action, previous_status, new_status, notes, processed_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![id, oid, uid, uname, action, prev, new, notes, t],
        )?;
    }

    let attachments = vec![
        ("att_exam_001", "order_001", "验光单-赵小明.pdf", "application/pdf", 204800, ts(-70), "user_opt_001", "exam_evidence"),
        ("att_exam_002", "order_002", "验光原始记录-孙小红.jpg", "image/jpeg", 512000, ts(-60), "user_opt_002", "exam_evidence"),
        ("att_lens_002", "order_002", "散光定制镜片合同.pdf", "application/pdf", 307200, ts(-50), "user_opt_002", "lens_order_evidence"),
        ("att_exam_003", "order_003", "验光单-周小华.pdf", "application/pdf", 198000, ts(-168), "user_opt_001", "exam_evidence"),
        ("att_lens_003", "order_003", "镜片订购确认单-周小华.pdf", "application/pdf", 186000, ts(-160), "user_opt_001", "lens_order_evidence"),
        ("att_pickup_003", "order_003", "取镜签收回执.jpg", "image/jpeg", 420000, ts(-2), "user_ops_001", "pickup_evidence"),
        ("att_exam_005_v1", "order_005", "验光单-郑小丽-v1.jpg", "image/jpeg", 380000, ts(-96), "user_opt_001", "exam_evidence"),
        ("att_exam_005_v2", "order_005", "验光原始记录-轴位说明.pdf", "application/pdf", 256000, ts(-12), "user_opt_001", "exam_evidence"),
        ("att_lens_005", "order_005", "定制镜片订购单.pdf", "application/pdf", 275000, ts(-90), "user_opt_001", "lens_order_evidence"),
        ("att_pickup_005", "order_005", "取镜签收回执-郑小丽.jpg", "image/jpeg", 395000, ts(-5), "user_ops_001", "pickup_evidence"),
    ];

    for (id, oid, fname, ftype, fsize, t, uid, cat) in attachments {
        conn.execute(
            "INSERT INTO attachments (id, order_id, file_name, file_type, file_data, file_size, uploaded_at, uploaded_by, category) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![id, oid, fname, ftype, None as Option<Vec<u8>>, fsize, t, uid, cat],
        )?;
    }

    let exceptions = vec![
        ("exc_001_missing_lens_att", "order_001", "missing_evidence", "缺少镜片订购证据附件，请上传订购确认单等材料", "submit_for_review", "user_opt_001", ts(-30)),
        ("exc_002_permission", "order_002", "permission_denied", "验光师无权执行「通过处理」操作，该操作仅限眼科医生", "approve", "user_opt_001", ts(-40)),
        ("exc_003_version", "order_005", "version_conflict", "版本冲突：期望版本2，当前版本3（验光师已补充了验光原始记录）", "correct_order", "user_opt_002", ts(-66)),
        ("exc_004_status_conflict", "order_002", "status_conflict", "当前订单为复核中状态，主管不能直接办结，需医生通过后方可办结", "complete", "user_ops_001", ts(-36)),
        ("exc_005_missing_exam", "order_004", "missing_evidence", "缺少验光档案记录，无法提交复核", "submit_for_review", "user_opt_002", ts(-30)),
        ("exc_006_missing_pickup", "order_003", "missing_evidence", "取镜通知缺少患者已取镜记录，无法办结", "complete", "user_ops_001", ts(-110)),
        ("exc_007_missing_exam_att", "order_002", "missing_evidence", "缺少验光档案附件证据，请确认验光单等材料已上传", "approve", "user_eye_002", ts(-45)),
        ("exc_008_deadline", "order_002", "deadline_exceeded", "镜片订购已超过截止日期，请先确认供应商是否能按期交货", "approve", "user_eye_001", ts(-10)),
    ];

    for (id, oid, etype, reason, op, oper, t) in exceptions {
        conn.execute(
            "INSERT INTO exception_records (id, order_id, exception_type, reason, operation, operator, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![id, oid, etype, reason, op, oper, t],
        )?;
    }

    let audit_notes = vec![
        ("audit_001", "order_001", "user_eye_001", "王医生", "请确认瞳距是否已重新测量，旧数据 60mm 与新数据 62mm 有差异，建议以最新验光单为准。", ts(-50)),
        ("audit_002", "order_001", "user_opt_001", "张明", "已确认，使用最新一次验光的瞳距 62mm，验光单已重新上传。镜片订购确认单正在补。", ts(-48)),
        ("audit_003", "order_005", "user_eye_002", "陈医生", "散光轴位 45°/135° 需要查看原始验光仪打印记录，目前描述不够清晰。", ts(-70)),
        ("audit_004", "order_005", "user_opt_001", "张明", "已补充验光仪原始记录PDF，轴位数据准确，是定制镜片的特殊要求。", ts(-62)),
        ("audit_005", "order_003", "user_ops_001", "刘主管", "此订单医生已通过，取镜通知证据齐全，患者已取镜，可办结。", ts(-8)),
        ("audit_006", "order_005", "user_ops_001", "刘主管", "流程完整，所有证据齐全，已办结归档。", ts(-5)),
    ];

    for (id, oid, uid, uname, content, t) in audit_notes {
        conn.execute(
            "INSERT INTO audit_notes (id, order_id, author, author_name, content, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![id, oid, uid, uname, content, t],
        )?;
    }

    let notifications = vec![
        ("notif_001", "user_eye_001", Some("order_002"), "新配镜订单待处理", "配镜订单 ORD202506010002 已提交，请眼科医生处理", 0, ts(-48)),
        ("notif_002", "user_eye_002", Some("order_002"), "新配镜订单待处理", "配镜订单 ORD202506010002 已提交，请眼科医生处理", 0, ts(-48)),
        ("notif_003", "user_eye_001", Some("order_005"), "新配镜订单待处理", "配镜订单 ORD202506010005 已重新提交，请眼科医生处理", 0, ts(-60)),
        ("notif_004", "user_eye_002", Some("order_005"), "新配镜订单待处理", "配镜订单 ORD202506010005 已重新提交，请眼科医生处理", 1, ts(-60)),
        ("notif_005", "user_opt_001", Some("order_005"), "配镜订单需补正", "配镜订单 ORD202506010005 已退回，请验光师补正：散光轴位标注不清晰", 1, ts(-72)),
        ("notif_006", "user_ops_001", Some("order_003"), "配镜订单待办结", "配镜订单 ORD202506010003 医生已通过，请运营主管办结", 0, ts(-120)),
        ("notif_007", "user_ops_001", Some("order_005"), "配镜订单待办结", "配镜订单 ORD202506010005 医生已通过，请运营主管办结", 1, ts(-48)),
        ("notif_008", "user_opt_001", Some("order_005"), "配镜订单已办结", "配镜订单 ORD202506010005 已办结归档", 1, ts(-5)),
    ];

    for (id, uid, oid, title, content, read, t) in notifications {
        conn.execute(
            "INSERT INTO notifications (id, user_id, order_id, title, content, is_read, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![id, uid, oid, title, content, read, t],
        )?;
    }

    Ok(())
}
