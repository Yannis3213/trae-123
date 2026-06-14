use rusqlite::{params, Connection, OptionalExtension};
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

pub fn get_media_plan(conn: &Connection, id: &str) -> rusqlite::Result<Option<MediaPlan>> {
    let mut stmt = conn.prepare("SELECT * FROM media_plans WHERE id = ?1")?;
    let result = stmt.query_row(params![id], row_to_media_plan).optional()?;
    Ok(result)
}

pub fn get_media_plan_by_no(conn: &Connection, plan_no: &str) -> rusqlite::Result<Option<MediaPlan>> {
    let mut stmt = conn.prepare("SELECT * FROM media_plans WHERE plan_no = ?1")?;
    let result = stmt.query_row(params![plan_no], row_to_media_plan).optional()?;
    Ok(result)
}

pub fn get_media_plan_ref(conn: &Connection, id: &str) -> rusqlite::Result<Option<MediaPlan>> {
    get_media_plan(conn, id)
}

pub fn get_media_plan_by_no_ref(conn: &Connection, plan_no: &str) -> rusqlite::Result<Option<MediaPlan>> {
    get_media_plan_by_no(conn, plan_no)
}

pub fn row_to_media_plan(row: &rusqlite::Row) -> rusqlite::Result<MediaPlan> {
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

pub fn insert_processing_record(conn: &Connection, record: &ProcessingRecord) -> rusqlite::Result<()> {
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

pub fn insert_audit_note(conn: &Connection, note: &AuditNote) -> rusqlite::Result<()> {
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

pub fn insert_exception_record(conn: &Connection, record: &ExceptionRecord) -> rusqlite::Result<()> {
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

pub fn insert_import_batch(conn: &Connection, batch: &ImportBatch) -> rusqlite::Result<()> {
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

pub fn insert_import_record(conn: &Connection, record: &ImportRecord) -> rusqlite::Result<()> {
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

// ==================== db 查询层（与 handler 接口层明确区分） ====================
// 命名约定：
//   - 查询类：get_* (单个) / list_* (列表) / count_* (统计)
//   - 写入类：insert_* (新增) / update_* (更新)
//   - 行映射私有：row_to_*

pub fn list_media_plans(
    conn: &Connection,
    page: i32,
    page_size: i32,
    status: Option<&str>,
    user_id: Option<&str>,
    role: Option<&str>,
    keyword: Option<&str>,
    client_name: Option<&str>,
) -> rusqlite::Result<(Vec<MediaPlan>, i64)> {
    let mut where_clauses: Vec<String> = Vec::new();
    let mut params: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();

    if let Some(s) = status {
        where_clauses.push("status = ?".to_string());
        params.push(Box::new(s.to_string()));
    }
    if let Some(uid) = user_id {
        where_clauses.push("current_handler = ?".to_string());
        params.push(Box::new(uid.to_string()));
    }
    if let Some(r) = role {
        where_clauses.push("current_handler_role = ?".to_string());
        params.push(Box::new(r.to_string()));
    }
    if let Some(kw) = keyword {
        where_clauses.push("(plan_no LIKE ? OR campaign_name LIKE ? OR brand_name LIKE ?)".to_string());
        let like = format!("%{}%", kw);
        params.push(Box::new(like.clone()));
        params.push(Box::new(like.clone()));
        params.push(Box::new(like));
    }
    if let Some(c) = client_name {
        where_clauses.push("client_name LIKE ?".to_string());
        params.push(Box::new(format!("%{}%", c)));
    }

    let where_sql = if where_clauses.is_empty() {
        String::from("")
    } else {
        format!("WHERE {}", where_clauses.join(" AND "))
    };

    let count_sql = format!("SELECT COUNT(*) FROM media_plans {}", where_sql);
    let count: i64 = {
        let mut stmt = conn.prepare(&count_sql)?;
        let param_refs: Vec<&dyn rusqlite::ToSql> = params.iter().map(|p| p.as_ref()).collect();
        stmt.query_row(param_refs.as_slice(), |row| row.get(0))?
    };

    let offset = (page - 1) * page_size;
    let list_sql = format!(
        "SELECT * FROM media_plans {} ORDER BY created_at DESC LIMIT ? OFFSET ?",
        where_sql
    );
    let mut stmt = conn.prepare(&list_sql)?;
    let mut param_refs: Vec<&dyn rusqlite::ToSql> = params.iter().map(|p| p.as_ref()).collect();
    param_refs.push(&page_size);
    param_refs.push(&offset);

    let plans = stmt
        .query_map(param_refs.as_slice(), row_to_media_plan)?
        .filter_map(|r| r.ok())
        .collect();

    Ok((plans, count))
}

pub fn get_statistics(
    conn: &Connection,
    user_id: Option<&str>,
    role: Option<&str>,
) -> rusqlite::Result<Statistics> {
    let mut where_clauses: Vec<String> = Vec::new();
    let mut params: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();
    if let Some(uid) = user_id {
        where_clauses.push("current_handler = ?".to_string());
        params.push(Box::new(uid.to_string()));
    }
    if let Some(r) = role {
        where_clauses.push("current_handler_role = ?".to_string());
        params.push(Box::new(r.to_string()));
    }
    let where_sql = if where_clauses.is_empty() {
        String::from("")
    } else {
        format!("WHERE {}", where_clauses.join(" AND "))
    };

    let sql = format!(
        "SELECT status, COUNT(*) FROM media_plans {} GROUP BY status",
        where_sql
    );
    let mut stmt = conn.prepare(&sql)?;
    let param_refs: Vec<&dyn rusqlite::ToSql> = params.iter().map(|p| p.as_ref()).collect();
    let mut rows = stmt.query(param_refs.as_slice())?;

    let mut total = 0i64;
    let mut pending = 0i64;
    let mut processing = 0i64;
    let mut completed = 0i64;
    let mut exception = 0i64;
    let mut overdue = 0i64;

    while let Some(row) = rows.next()? {
        let status: String = row.get(0)?;
        let count: i64 = row.get(1)?;
        total += count;
        match status.as_str() {
            "draft" | "pending_correction" => pending += count,
            "under_review" => processing += count,
            "completed" => completed += count,
            "overdue" => { overdue += count; exception += count; }
            "rejected" => exception += count,
            _ => {}
        }
    }

    Ok(Statistics { total, pending, processing, completed, exception, overdue })
}

pub fn list_attachments_by_plan(conn: &Connection, plan_id: &str) -> rusqlite::Result<Vec<Attachment>> {
    let mut stmt = conn.prepare(
        "SELECT * FROM attachments WHERE plan_id = ?1 ORDER BY uploaded_at DESC"
    )?;
    let rows = stmt
        .query_map(params![plan_id], |row| {
            Ok(Attachment {
                id: row.get(0)?,
                plan_id: row.get(1)?,
                file_name: row.get(2)?,
                file_type: row.get(3)?,
                file_size: row.get(4)?,
                evidence_description: row.get(5)?,
                uploaded_by: row.get(6)?,
                uploaded_at: row.get(7)?,
            })
        })?
        .filter_map(|r| r.ok())
        .collect();
    Ok(rows)
}

pub fn list_processing_records_by_plan(conn: &Connection, plan_id: &str) -> rusqlite::Result<Vec<ProcessingRecord>> {
    let mut stmt = conn.prepare(
        "SELECT * FROM processing_records WHERE plan_id = ?1 ORDER BY processed_at DESC"
    )?;
    let rows = stmt
        .query_map(params![plan_id], row_to_processing_record)?
        .filter_map(|r| r.ok())
        .collect();
    Ok(rows)
}

pub fn list_audit_notes_by_plan(conn: &Connection, plan_id: &str) -> rusqlite::Result<Vec<AuditNote>> {
    let mut stmt = conn.prepare(
        "SELECT * FROM audit_notes WHERE plan_id = ?1 ORDER BY created_at DESC"
    )?;
    let rows = stmt
        .query_map(params![plan_id], row_to_audit_note)?
        .filter_map(|r| r.ok())
        .collect();
    Ok(rows)
}

pub fn list_exception_records_by_plan(conn: &Connection, plan_id: &str) -> rusqlite::Result<Vec<ExceptionRecord>> {
    let mut stmt = conn.prepare(
        "SELECT * FROM exception_records WHERE plan_id = ?1 ORDER BY created_at DESC"
    )?;
    let rows = stmt
        .query_map(params![plan_id], row_to_exception_record)?
        .filter_map(|r| r.ok())
        .collect();
    Ok(rows)
}

pub fn get_import_batch(conn: &Connection, batch_id_or_no: &str) -> rusqlite::Result<Option<ImportBatch>> {
    let mut stmt = conn.prepare(
        "SELECT * FROM import_batches WHERE id = ?1 OR batch_no = ?1"
    )?;
    let result = stmt.query_row(params![batch_id_or_no], row_to_import_batch).optional()?;
    Ok(result)
}

pub fn list_import_records_by_batch(conn: &Connection, batch_id: &str) -> rusqlite::Result<Vec<ImportRecord>> {
    let mut stmt = conn.prepare(
        "SELECT * FROM import_records WHERE batch_id = ?1 ORDER BY row_no ASC"
    )?;
    let rows = stmt
        .query_map(params![batch_id], row_to_import_record)?
        .filter_map(|r| r.ok())
        .collect();
    Ok(rows)
}

pub fn list_exception_records_by_batch(conn: &Connection, batch_id: &str) -> rusqlite::Result<Vec<ExceptionRecord>> {
    let mut stmt = conn.prepare(
        "SELECT * FROM exception_records WHERE batch_id = ?1 ORDER BY created_at DESC"
    )?;
    let rows = stmt
        .query_map(params![batch_id], row_to_exception_record)?
        .filter_map(|r| r.ok())
        .collect();
    Ok(rows)
}

pub fn get_attachment_by_id(conn: &Connection, id: &str) -> rusqlite::Result<Option<Attachment>> {
    let mut stmt = conn.prepare("SELECT * FROM attachments WHERE id = ?1")?;
    let result = stmt.query_row(params![id], |row| {
        Ok(Attachment {
            id: row.get(0)?,
            plan_id: row.get(1)?,
            file_name: row.get(2)?,
            file_type: row.get(3)?,
            file_size: row.get(4)?,
            evidence_description: row.get(5)?,
            uploaded_by: row.get(6)?,
            uploaded_at: row.get(7)?,
        })
    }).optional()?;
    Ok(result)
}

// ==================== 写入类（db 层） ====================

pub fn insert_media_plan(conn: &Connection, plan: &MediaPlan) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO media_plans (
            id, plan_no, client_name, brand_name, campaign_name, media_channels,
            budget, plan_date, status, version, current_handler, current_handler_role,
            registrant_id, registrant_name, auditor_id, auditor_name, reviewer_id, reviewer_name,
            correction_reason, reject_opinion, evidence_required, time_limit, remark,
            created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25)",
        params![
            plan.id, plan.plan_no, plan.client_name, plan.brand_name, plan.campaign_name,
            plan.media_channels, plan.budget, plan.plan_date, plan.status, plan.version,
            plan.current_handler, plan.current_handler_role, plan.registrant_id, plan.registrant_name,
            plan.auditor_id, plan.auditor_name, plan.reviewer_id, plan.reviewer_name,
            plan.correction_reason, plan.reject_opinion, plan.evidence_required as i32,
            plan.time_limit, plan.remark, plan.created_at, plan.updated_at
        ],
    )?;
    Ok(())
}

pub fn insert_attachment(conn: &Connection, att: &Attachment) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO attachments (
            id, plan_id, file_name, file_type, file_size,
            evidence_description, uploaded_by, uploaded_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            att.id, att.plan_id, att.file_name, att.file_type, att.file_size,
            att.evidence_description, att.uploaded_by, att.uploaded_at
        ],
    )?;
    Ok(())
}

pub fn update_media_plan_status_and_version(
    conn: &Connection,
    id: &str,
    old_version: i32,
    new_status: &str,
    new_version: i32,
    handler_id: &str,
    handler_role: &str,
    auditor_id: Option<&str>,
    auditor_name: Option<&str>,
    reviewer_id: Option<&str>,
    reviewer_name: Option<&str>,
    correction_reason: Option<&str>,
    reject_opinion: Option<&str>,
    updated_at: &str,
) -> rusqlite::Result<usize> {
    let affected = conn.execute(
        "UPDATE media_plans SET
            status = ?1, version = ?2, current_handler = ?3, current_handler_role = ?4,
            auditor_id = ?5, auditor_name = ?6, reviewer_id = ?7, reviewer_name = ?8,
            correction_reason = ?9, reject_opinion = ?10, updated_at = ?11
        WHERE id = ?12 AND version = ?13",
        params![
            new_status, new_version, handler_id, handler_role,
            auditor_id, auditor_name, reviewer_id, reviewer_name,
            correction_reason, reject_opinion, updated_at,
            id, old_version
        ],
    )?;
    Ok(affected)
}

// ==================== 私有行映射 ====================

fn row_to_processing_record(row: &rusqlite::Row) -> rusqlite::Result<ProcessingRecord> {
    Ok(ProcessingRecord {
        id: row.get(0)?,
        plan_id: row.get(1)?,
        action: row.get(2)?,
        action_display: row.get(3)?,
        operator_id: row.get(4)?,
        operator_name: row.get(5)?,
        operator_role: row.get(6)?,
        from_status: row.get(7)?,
        to_status: row.get(8)?,
        version: row.get(9)?,
        correction_reason: row.get(10)?,
        reject_opinion: row.get(11)?,
        remark: row.get(12)?,
        processed_at: row.get(13)?,
    })
}

fn row_to_audit_note(row: &rusqlite::Row) -> rusqlite::Result<AuditNote> {
    Ok(AuditNote {
        id: row.get(0)?,
        plan_id: row.get(1)?,
        operator_id: row.get(2)?,
        operator_name: row.get(3)?,
        operator_role: row.get(4)?,
        note_type: row.get(5)?,
        content: row.get(6)?,
        exception_type: row.get(7)?,
        created_at: row.get(8)?,
    })
}

fn row_to_exception_record(row: &rusqlite::Row) -> rusqlite::Result<ExceptionRecord> {
    Ok(ExceptionRecord {
        id: row.get(0)?,
        plan_id: row.get(1)?,
        batch_id: row.get(2)?,
        exception_type: row.get(3)?,
        exception_type_display: row.get(4)?,
        description: row.get(5)?,
        operator_id: row.get(6)?,
        operator_name: row.get(7)?,
        resolved: row.get::<_, i32>(8)? != 0,
        created_at: row.get(9)?,
        resolved_at: row.get(10)?,
    })
}

fn row_to_import_batch(row: &rusqlite::Row) -> rusqlite::Result<ImportBatch> {
    Ok(ImportBatch {
        id: row.get(0)?,
        batch_no: row.get(1)?,
        source: row.get(2)?,
        total_count: row.get(3)?,
        success_count: row.get(4)?,
        fail_count: row.get(5)?,
        import_by: row.get(6)?,
        import_by_name: row.get(7)?,
        created_at: row.get(8)?,
    })
}

fn row_to_import_record(row: &rusqlite::Row) -> rusqlite::Result<ImportRecord> {
    Ok(ImportRecord {
        id: row.get(0)?,
        batch_id: row.get(1)?,
        row_no: row.get(2)?,
        plan_no: row.get(3)?,
        success: row.get::<_, i32>(4)? != 0,
        error_message: row.get(5)?,
        is_duplicate: row.get::<_, i32>(6)? != 0,
        is_conflict: row.get::<_, i32>(7)? != 0,
        plan_id: row.get(8)?,
    })
}
