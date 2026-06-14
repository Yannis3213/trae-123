use rusqlite::{params, Connection, OptionalExtension};
use std::sync::MutexGuard;
use uuid::Uuid;
use chrono::Utc;
use crate::models::*;

pub type DbPool = std::sync::Mutex<Connection>;

pub fn init_db() -> rusqlite::Result<Connection> {
    let conn = Connection::open("media_plan.db")?;

    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS media_plans (
            id TEXT PRIMARY KEY,
            plan_no TEXT NOT NULL UNIQUE,
            client_name TEXT NOT NULL,
            brand_name TEXT NOT NULL,
            campaign_name TEXT NOT NULL,
            media_channels TEXT NOT NULL,
            budget REAL NOT NULL DEFAULT 0,
            plan_date TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'draft',
            version INTEGER NOT NULL DEFAULT 1,
            current_handler TEXT NOT NULL,
            current_handler_role TEXT NOT NULL,
            registrant_id TEXT NOT NULL,
            registrant_name TEXT NOT NULL,
            auditor_id TEXT,
            auditor_name TEXT,
            reviewer_id TEXT,
            reviewer_name TEXT,
            correction_reason TEXT,
            reject_opinion TEXT,
            evidence_required INTEGER NOT NULL DEFAULT 1,
            time_limit TEXT,
            remark TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS attachments (
            id TEXT PRIMARY KEY,
            plan_id TEXT NOT NULL,
            file_name TEXT NOT NULL,
            file_type TEXT NOT NULL,
            file_size INTEGER NOT NULL DEFAULT 0,
            evidence_description TEXT,
            uploaded_by TEXT NOT NULL,
            uploaded_at TEXT NOT NULL,
            FOREIGN KEY (plan_id) REFERENCES media_plans(id)
        );

        CREATE TABLE IF NOT EXISTS processing_records (
            id TEXT PRIMARY KEY,
            plan_id TEXT NOT NULL,
            action TEXT NOT NULL,
            action_display TEXT NOT NULL,
            operator_id TEXT NOT NULL,
            operator_name TEXT NOT NULL,
            operator_role TEXT NOT NULL,
            from_status TEXT NOT NULL,
            to_status TEXT NOT NULL,
            version INTEGER NOT NULL,
            correction_reason TEXT,
            reject_opinion TEXT,
            remark TEXT,
            processed_at TEXT NOT NULL,
            FOREIGN KEY (plan_id) REFERENCES media_plans(id)
        );

        CREATE TABLE IF NOT EXISTS audit_notes (
            id TEXT PRIMARY KEY,
            plan_id TEXT NOT NULL,
            operator_id TEXT NOT NULL,
            operator_name TEXT NOT NULL,
            operator_role TEXT NOT NULL,
            note_type TEXT NOT NULL,
            content TEXT NOT NULL,
            exception_type TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (plan_id) REFERENCES media_plans(id)
        );

        CREATE TABLE IF NOT EXISTS exception_records (
            id TEXT PRIMARY KEY,
            plan_id TEXT,
            batch_id TEXT,
            exception_type TEXT NOT NULL,
            exception_type_display TEXT NOT NULL,
            description TEXT NOT NULL,
            operator_id TEXT NOT NULL,
            operator_name TEXT NOT NULL,
            resolved INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            resolved_at TEXT
        );

        CREATE TABLE IF NOT EXISTS import_batches (
            id TEXT PRIMARY KEY,
            batch_no TEXT NOT NULL UNIQUE,
            source TEXT NOT NULL,
            total_count INTEGER NOT NULL DEFAULT 0,
            success_count INTEGER NOT NULL DEFAULT 0,
            fail_count INTEGER NOT NULL DEFAULT 0,
            import_by TEXT NOT NULL,
            import_by_name TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS import_records (
            id TEXT PRIMARY KEY,
            batch_id TEXT NOT NULL,
            row_no INTEGER NOT NULL,
            plan_no TEXT NOT NULL,
            success INTEGER NOT NULL DEFAULT 0,
            error_message TEXT,
            is_duplicate INTEGER NOT NULL DEFAULT 0,
            is_conflict INTEGER NOT NULL DEFAULT 0,
            plan_id TEXT,
            FOREIGN KEY (batch_id) REFERENCES import_batches(id)
        );

        CREATE INDEX IF NOT EXISTS idx_media_plans_status ON media_plans(status);
        CREATE INDEX IF NOT EXISTS idx_media_plans_handler ON media_plans(current_handler, current_handler_role);
        CREATE INDEX IF NOT EXISTS idx_media_plans_client ON media_plans(client_name);
        CREATE INDEX IF NOT EXISTS idx_processing_records_plan ON processing_records(plan_id);
        CREATE INDEX IF NOT EXISTS idx_audit_notes_plan ON audit_notes(plan_id);
        CREATE INDEX IF NOT EXISTS idx_import_records_batch ON import_records(batch_id);
        "
    )?;

    let count: i64 = conn.query_row("SELECT COUNT(*) FROM media_plans", [], |row| row.get(0))?;
    if count == 0 {
        seed_sample_data(&conn)?;
    }

    Ok(conn)
}

fn seed_sample_data(conn: &Connection) -> rusqlite::Result<()> {
    let now = Utc::now().to_rfc3339();
    let samples = vec![
        ("MP202601001", "宝洁中国", "海飞丝", "春季去屑推广", "抖音+小红书+微博", 500000.0, "2026-03-01"),
        ("MP202601002", "联合利华", "多芬", "女性护理品牌升级", "微信公众号+B站+电梯广告", 800000.0, "2026-03-15"),
        ("MP202601003", "可口可乐", "零度可乐", "夏日无糖推广", "户外大屏+抖音+KOL种草", 1200000.0, "2026-04-01"),
        ("MP202601004", "蒙牛", "特仑苏", "高端奶品春季营销", "央视+地方卫视+机场广告", 2000000.0, "2026-02-20"),
        ("MP202601005", "阿里集团", "天猫618", "年中大促预热", "全平台+头部主播+信息流", 5000000.0, "2026-05-01"),
    ];

    for (plan_no, client, brand, campaign, channels, budget, date) in samples {
        let id = Uuid::new_v4().to_string();
        conn.execute(
            "INSERT INTO media_plans (
                id, plan_no, client_name, brand_name, campaign_name, media_channels,
                budget, plan_date, status, version, current_handler, current_handler_role,
                registrant_id, registrant_name, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)",
            params![
                id, plan_no, client, brand, campaign, channels,
                budget, date, "draft", 1, "reg001", "registrant",
                "reg001", "张三", now, now
            ],
        )?;
    }

    Ok(())
}

pub fn get_media_plan(conn: &MutexGuard<Connection>, id: &str) -> rusqlite::Result<Option<MediaPlan>> {
    get_media_plan_ref(&**conn, id)
}

pub fn get_media_plan_ref(conn: &Connection, id: &str) -> rusqlite::Result<Option<MediaPlan>> {
    let mut stmt = conn.prepare("SELECT * FROM media_plans WHERE id = ?1")?;
    let result = stmt.query_row(params![id], row_to_media_plan).optional()?;
    Ok(result)
}

pub fn get_media_plan_by_no(conn: &MutexGuard<Connection>, plan_no: &str) -> rusqlite::Result<Option<MediaPlan>> {
    get_media_plan_by_no_ref(&**conn, plan_no)
}

pub fn get_media_plan_by_no_ref(conn: &Connection, plan_no: &str) -> rusqlite::Result<Option<MediaPlan>> {
    let mut stmt = conn.prepare("SELECT * FROM media_plans WHERE plan_no = ?1")?;
    let result = stmt.query_row(params![plan_no], row_to_media_plan).optional()?;
    Ok(result)
}

fn row_to_media_plan(row: &rusqlite::Row) -> rusqlite::Result<MediaPlan> {
    Ok(MediaPlan {
        id: row.get(0)?,
        plan_no: row.get(1)?,
        client_name: row.get(2)?,
        brand_name: row.get(3)?,
        campaign_name: row.get(4)?,
        media_channels: row.get(5)?,
        budget: row.get(6)?,
        plan_date: row.get(7)?,
        status: row.get(8)?,
        version: row.get(9)?,
        current_handler: row.get(10)?,
        current_handler_role: row.get(11)?,
        registrant_id: row.get(12)?,
        registrant_name: row.get(13)?,
        auditor_id: row.get(14)?,
        auditor_name: row.get(15)?,
        reviewer_id: row.get(16)?,
        reviewer_name: row.get(17)?,
        correction_reason: row.get(18)?,
        reject_opinion: row.get(19)?,
        evidence_required: row.get::<_, i32>(20)? != 0,
        time_limit: row.get(21)?,
        remark: row.get(22)?,
        created_at: row.get(23)?,
        updated_at: row.get(24)?,
    })
}

pub fn insert_processing_record(conn: &MutexGuard<Connection>, record: &ProcessingRecord) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO processing_records (
            id, plan_id, action, action_display, operator_id, operator_name, operator_role,
            from_status, to_status, version, correction_reason, reject_opinion, remark, processed_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
        params![
            record.id, record.plan_id, record.action, record.action_display,
            record.operator_id, record.operator_name, record.operator_role,
            record.from_status, record.to_status, record.version,
            record.correction_reason, record.reject_opinion, record.remark, record.processed_at
        ],
    )?;
    Ok(())
}

pub fn insert_audit_note(conn: &MutexGuard<Connection>, note: &AuditNote) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO audit_notes (
            id, plan_id, operator_id, operator_name, operator_role, note_type, content, exception_type, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            note.id, note.plan_id, note.operator_id, note.operator_name, note.operator_role,
            note.note_type, note.content, note.exception_type, note.created_at
        ],
    )?;
    Ok(())
}

pub fn insert_exception_record(conn: &MutexGuard<Connection>, record: &ExceptionRecord) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO exception_records (
            id, plan_id, batch_id, exception_type, exception_type_display, description,
            operator_id, operator_name, resolved, created_at, resolved_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        params![
            record.id, record.plan_id, record.batch_id, record.exception_type, record.exception_type_display,
            record.description, record.operator_id, record.operator_name,
            record.resolved as i32, record.created_at, record.resolved_at
        ],
    )?;
    Ok(())
}

pub fn insert_import_batch(conn: &MutexGuard<Connection>, batch: &ImportBatch) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO import_batches (
            id, batch_no, source, total_count, success_count, fail_count,
            import_by, import_by_name, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            batch.id, batch.batch_no, batch.source, batch.total_count, batch.success_count, batch.fail_count,
            batch.import_by, batch.import_by_name, batch.created_at
        ],
    )?;
    Ok(())
}

pub fn insert_import_record(conn: &MutexGuard<Connection>, record: &ImportRecord) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO import_records (
            id, batch_id, row_no, plan_no, success, error_message, is_duplicate, is_conflict, plan_id
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            record.id, record.batch_id, record.row_no, record.plan_no,
            record.success as i32, record.error_message,
            record.is_duplicate as i32, record.is_conflict as i32, record.plan_id
        ],
    )?;
    Ok(())
}
