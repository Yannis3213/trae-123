use parking_lot::Mutex;
use rusqlite::{params, Connection};
use std::path::PathBuf;
use std::sync::Arc;

use crate::errors::ApiError;
use crate::models::{
    Attachment, AuditNote, BatchAuditLog, CaseTracking, EvidenceItem, FailedAttempt,
    LitigationMaterial, ProcessingRecord, User,
};

struct RawMaterial {
    id: i64,
    case_no: String,
    title: String,
    plaintiff: String,
    defendant: String,
    brief: String,
    status: String,
    created_by: i64,
    current_handler: Option<i64>,
    version: i32,
    batch_no: Option<String>,
    import_source: Option<String>,
    created_at_str: String,
    updated_at_str: String,
    deadline_str: Option<String>,
    is_overdue_int: i32,
}

impl RawMaterial {
    fn into_material(self, db: &Database) -> LitigationMaterial {
        LitigationMaterial {
            id: self.id,
            case_no: self.case_no,
            title: self.title,
            plaintiff: self.plaintiff,
            defendant: self.defendant,
            brief: self.brief,
            status: self.status,
            created_by: self.created_by,
            created_by_name: db.get_user_real_name(Some(self.created_by)),
            current_handler: self.current_handler,
            current_handler_name: db.get_user_real_name(self.current_handler),
            version: self.version,
            batch_no: self.batch_no,
            import_source: self.import_source,
            created_at: chrono::DateTime::parse_from_rfc3339(&self.created_at_str)
                .map(|dt| dt.with_timezone(&chrono::Utc))
                .unwrap_or(chrono::Utc::now()),
            updated_at: chrono::DateTime::parse_from_rfc3339(&self.updated_at_str)
                .map(|dt| dt.with_timezone(&chrono::Utc))
                .unwrap_or(chrono::Utc::now()),
            deadline: self.deadline_str.and_then(|s| {
                chrono::DateTime::parse_from_rfc3339(&s)
                    .ok()
                    .map(|dt| dt.with_timezone(&chrono::Utc))
            }),
            is_overdue: self.is_overdue_int != 0,
        }
    }
}

#[derive(Clone)]
pub struct Database {
    pub conn: Arc<Mutex<Connection>>,
}

impl Database {
    pub fn new(db_path: &str) -> Result<Self, ApiError> {
        if let Some(parent) = PathBuf::from(db_path).parent() {
            std::fs::create_dir_all(parent).ok();
        }
        let conn = Connection::open(db_path)?;
        Ok(Database {
            conn: Arc::new(Mutex::new(conn)),
        })
    }

    pub fn init_schema(&self) -> Result<(), ApiError> {
        let conn = self.conn.lock();
        conn.execute_batch(
            r#"
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE,
                password TEXT NOT NULL,
                role TEXT NOT NULL,
                real_name TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS litigation_materials (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                case_no TEXT NOT NULL UNIQUE,
                title TEXT NOT NULL,
                plaintiff TEXT NOT NULL,
                defendant TEXT NOT NULL,
                brief TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                created_by INTEGER NOT NULL,
                current_handler INTEGER,
                version INTEGER NOT NULL DEFAULT 1,
                batch_no TEXT,
                import_source TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                deadline TEXT,
                is_overdue INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS attachments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                material_id INTEGER NOT NULL,
                type TEXT NOT NULL,
                name TEXT NOT NULL,
                path TEXT NOT NULL,
                uploaded_by INTEGER NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS evidence_list (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                material_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                required INTEGER NOT NULL DEFAULT 0,
                provided INTEGER NOT NULL DEFAULT 0,
                verified INTEGER NOT NULL DEFAULT 0,
                remark TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS case_tracking (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                material_id INTEGER NOT NULL,
                court TEXT NOT NULL,
                filing_date TEXT,
                judge TEXT NOT NULL DEFAULT '',
                progress TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS processing_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                material_id INTEGER NOT NULL,
                operator_id INTEGER NOT NULL,
                operator_name TEXT NOT NULL,
                from_status TEXT NOT NULL,
                to_status TEXT NOT NULL,
                action TEXT NOT NULL,
                remark TEXT NOT NULL DEFAULT '',
                version INTEGER NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS audit_notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                material_id INTEGER NOT NULL,
                operator_id INTEGER NOT NULL,
                operator_name TEXT NOT NULL,
                note TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS exceptions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                material_id INTEGER NOT NULL,
                type TEXT NOT NULL,
                message TEXT NOT NULL,
                resolved INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS batch_imports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                batch_no TEXT NOT NULL UNIQUE,
                source TEXT NOT NULL,
                total_count INTEGER NOT NULL DEFAULT 0,
                success_count INTEGER NOT NULL DEFAULT 0,
                fail_count INTEGER NOT NULL DEFAULT 0,
                imported_by INTEGER NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_materials_status ON litigation_materials(status);
            CREATE INDEX IF NOT EXISTS idx_materials_created_by ON litigation_materials(created_by);
            CREATE INDEX IF NOT EXISTS idx_materials_handler ON litigation_materials(current_handler);
            CREATE INDEX IF NOT EXISTS idx_materials_batch ON litigation_materials(batch_no);

            CREATE TABLE IF NOT EXISTS batch_audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                batch_type TEXT NOT NULL,
                batch_no TEXT,
                operator_id INTEGER NOT NULL,
                operator_name TEXT NOT NULL,
                action TEXT NOT NULL,
                total_count INTEGER NOT NULL DEFAULT 0,
                success_count INTEGER NOT NULL DEFAULT 0,
                fail_count INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS failed_attempts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                batch_no TEXT,
                material_id INTEGER,
                case_no TEXT,
                action TEXT NOT NULL,
                error_code INTEGER NOT NULL,
                error_message TEXT NOT NULL,
                retry_count INTEGER NOT NULL DEFAULT 0,
                resolved INTEGER NOT NULL DEFAULT 0,
                operator_id INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                resolved_at TEXT
            );

            CREATE TABLE IF NOT EXISTS import_diffs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                batch_no TEXT NOT NULL,
                case_no TEXT NOT NULL,
                field_name TEXT NOT NULL,
                online_value TEXT,
                offline_value TEXT NOT NULL,
                diff_type TEXT NOT NULL,
                resolved INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_batch_audit_logs_type ON batch_audit_logs(batch_type);
            CREATE INDEX IF NOT EXISTS idx_batch_audit_logs_operator ON batch_audit_logs(operator_id);
            CREATE INDEX IF NOT EXISTS idx_failed_attempts_material ON failed_attempts(material_id);
            CREATE INDEX IF NOT EXISTS idx_failed_attempts_batch ON failed_attempts(batch_no);
            CREATE INDEX IF NOT EXISTS idx_failed_attempts_resolved ON failed_attempts(resolved);
            CREATE INDEX IF NOT EXISTS idx_import_diffs_batch ON import_diffs(batch_no);
            CREATE INDEX IF NOT EXISTS idx_import_diffs_resolved ON import_diffs(resolved);
            "#,
        )?;
        drop(conn);
        self.init_default_users()?;
        Ok(())
    }

    fn init_default_users(&self) -> Result<(), ApiError> {
        let conn = self.conn.lock();
        let count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0))?;
        drop(conn);
        if count > 0 {
            return Ok(());
        }
        self.create_user("clerk", "123456", "clerk", "诉讼材料登记员")?;
        self.create_user("supervisor", "123456", "supervisor", "诉讼材料审核主管")?;
        self.create_user("reviewer", "123456", "reviewer", "法务服务中心复核负责人")?;
        Ok(())
    }

    pub fn create_user(
        &self,
        username: &str,
        password: &str,
        role: &str,
        real_name: &str,
    ) -> Result<i64, ApiError> {
        let hashed = bcrypt::hash(password, bcrypt::DEFAULT_COST)?;
        let now = chrono::Utc::now();
        let conn = self.conn.lock();
        conn.execute(
            "INSERT INTO users (username, password, role, real_name, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            rusqlite::params![username, hashed, role, real_name, now.to_rfc3339()],
        )?;
        Ok(conn.last_insert_rowid())
    }

    pub fn get_user_by_username(&self, username: &str) -> Result<Option<User>, ApiError> {
        let conn = self.conn.lock();
        let mut stmt = conn.prepare("SELECT id, username, password, role, real_name, created_at FROM users WHERE username = ?1")?;
        let mut rows = stmt.query(rusqlite::params![username])?;
        if let Some(row) = rows.next()? {
            Ok(Some(User {
                id: row.get(0)?,
                username: row.get(1)?,
                password: row.get(2)?,
                role: row.get(3)?,
                real_name: row.get(4)?,
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(5)?)
                    .map(|dt| dt.with_timezone(&chrono::Utc))
                    .unwrap_or(chrono::Utc::now()),
            }))
        } else {
            Ok(None)
        }
    }

    pub fn get_user_by_id(&self, id: i64) -> Result<Option<User>, ApiError> {
        let conn = self.conn.lock();
        let mut stmt = conn.prepare("SELECT id, username, password, role, real_name, created_at FROM users WHERE id = ?1")?;
        let mut rows = stmt.query(rusqlite::params![id])?;
        if let Some(row) = rows.next()? {
            Ok(Some(User {
                id: row.get(0)?,
                username: row.get(1)?,
                password: row.get(2)?,
                role: row.get(3)?,
                real_name: row.get(4)?,
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(5)?)
                    .map(|dt| dt.with_timezone(&chrono::Utc))
                    .unwrap_or(chrono::Utc::now()),
            }))
        } else {
            Ok(None)
        }
    }

    pub fn get_user_real_name(&self, id: Option<i64>) -> Option<String> {
        if let Some(uid) = id {
            if let Ok(Some(u)) = self.get_user_by_id(uid) {
                return Some(u.real_name);
            }
        }
        None
    }

    pub fn get_material_by_id(&self, id: i64) -> Result<Option<LitigationMaterial>, ApiError> {
        let raw: Option<RawMaterial> = {
            let conn = self.conn.lock();
            let mut stmt = conn.prepare(
                "SELECT id, case_no, title, plaintiff, defendant, brief, status, created_by, current_handler, version, batch_no, import_source, created_at, updated_at, deadline, is_overdue FROM litigation_materials WHERE id = ?1"
            )?;
            let mut rows = stmt.query(rusqlite::params![id])?;
            if let Some(row) = rows.next()? {
                Some(RawMaterial {
                    id: row.get(0)?,
                    case_no: row.get(1)?,
                    title: row.get(2)?,
                    plaintiff: row.get(3)?,
                    defendant: row.get(4)?,
                    brief: row.get(5)?,
                    status: row.get(6)?,
                    created_by: row.get(7)?,
                    current_handler: row.get(8)?,
                    version: row.get(9)?,
                    batch_no: row.get(10)?,
                    import_source: row.get(11)?,
                    created_at_str: row.get(12)?,
                    updated_at_str: row.get(13)?,
                    deadline_str: row.get(14)?,
                    is_overdue_int: row.get(15)?,
                })
            } else {
                None
            }
        };
        match raw {
            Some(r) => Ok(Some(r.into_material(self))),
            None => Ok(None),
        }
    }

    pub fn get_material_by_case_no(&self, case_no: &str) -> Result<Option<LitigationMaterial>, ApiError> {
        let raw: Option<RawMaterial> = {
            let conn = self.conn.lock();
            let mut stmt = conn.prepare(
                "SELECT id, case_no, title, plaintiff, defendant, brief, status, created_by, current_handler, version, batch_no, import_source, created_at, updated_at, deadline, is_overdue FROM litigation_materials WHERE case_no = ?1"
            )?;
            let mut rows = stmt.query(rusqlite::params![case_no])?;
            if let Some(row) = rows.next()? {
                Some(RawMaterial {
                    id: row.get(0)?,
                    case_no: row.get(1)?,
                    title: row.get(2)?,
                    plaintiff: row.get(3)?,
                    defendant: row.get(4)?,
                    brief: row.get(5)?,
                    status: row.get(6)?,
                    created_by: row.get(7)?,
                    current_handler: row.get(8)?,
                    version: row.get(9)?,
                    batch_no: row.get(10)?,
                    import_source: row.get(11)?,
                    created_at_str: row.get(12)?,
                    updated_at_str: row.get(13)?,
                    deadline_str: row.get(14)?,
                    is_overdue_int: row.get(15)?,
                })
            } else {
                None
            }
        };
        match raw {
            Some(r) => Ok(Some(r.into_material(self))),
            None => Ok(None),
        }
    }

    pub fn batch_import_exists(&self, batch_no: &str) -> Result<bool, ApiError> {
        let conn = self.conn.lock();
        let count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM batch_imports WHERE batch_no = ?1",
            rusqlite::params![batch_no],
            |row| row.get(0),
        )?;
        Ok(count > 0)
    }

    pub fn list_materials(
        &self,
        status: Option<&str>,
        user_id: i64,
        role: &str,
        batch_no: Option<&str>,
        page: i64,
        page_size: i64,
    ) -> Result<(Vec<LitigationMaterial>, i64), ApiError> {
        let conn = self.conn.lock();
        let mut where_clauses: Vec<String> = Vec::new();
        let mut params: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();

        if let Some(s) = status {
            where_clauses.push("m.status = ?".to_string());
            params.push(Box::new(s.to_string()));
        }
        if let Some(b) = batch_no {
            where_clauses.push("m.batch_no = ?".to_string());
            params.push(Box::new(b.to_string()));
        }

        match role {
            "clerk" => {
                where_clauses.push("m.created_by = ?".to_string());
                params.push(Box::new(user_id));
            }
            "supervisor" => {
                where_clauses.push("(m.current_handler = ? OR m.status = 'pending')".to_string());
                params.push(Box::new(user_id));
            }
            _ => {}
        }

        let where_sql = if where_clauses.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", where_clauses.join(" AND "))
        };

        let count_sql = format!(
            "SELECT COUNT(*) FROM litigation_materials m {}",
            where_sql
        );
        let params_refs: Vec<&dyn rusqlite::ToSql> = params.iter().map(|p| p.as_ref()).collect();
        let total: i64 = conn.query_row(&count_sql, params_refs.as_slice(), |row| row.get(0))?;

        let offset = (page - 1) * page_size;
        let data_sql = format!(
            "SELECT m.id, m.case_no, m.title, m.plaintiff, m.defendant, m.brief, m.status, m.created_by, m.current_handler, m.version, m.batch_no, m.import_source, m.created_at, m.updated_at, m.deadline, m.is_overdue FROM litigation_materials m {} ORDER BY m.created_at DESC LIMIT ? OFFSET ?",
            where_sql
        );

        let mut params_list = params;
        params_list.push(Box::new(page_size));
        params_list.push(Box::new(offset));
        let params_refs2: Vec<&dyn rusqlite::ToSql> = params_list.iter().map(|p| p.as_ref()).collect();

        let mut stmt = conn.prepare(&data_sql)?;
        let mut rows = stmt.query(params_refs2.as_slice())?;
        let mut result = Vec::new();
        while let Some(row) = rows.next()? {
            let created_by: i64 = row.get(7)?;
            let current_handler: Option<i64> = row.get(8)?;
            let created_by_name = self.get_user_real_name(Some(created_by));
            let current_handler_name = self.get_user_real_name(current_handler);
            result.push(LitigationMaterial {
                id: row.get(0)?,
                case_no: row.get(1)?,
                title: row.get(2)?,
                plaintiff: row.get(3)?,
                defendant: row.get(4)?,
                brief: row.get(5)?,
                status: row.get(6)?,
                created_by,
                created_by_name,
                current_handler,
                current_handler_name,
                version: row.get(9)?,
                batch_no: row.get(10)?,
                import_source: row.get(11)?,
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(12)?)
                    .map(|dt| dt.with_timezone(&chrono::Utc)).unwrap_or(chrono::Utc::now()),
                updated_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(13)?)
                    .map(|dt| dt.with_timezone(&chrono::Utc)).unwrap_or(chrono::Utc::now()),
                deadline: row.get::<_, Option<String>>(14)?.and_then(|s| {
                    chrono::DateTime::parse_from_rfc3339(&s).ok().map(|dt| dt.with_timezone(&chrono::Utc))
                }),
                is_overdue: row.get::<_, i32>(15)? != 0,
            });
        }
        Ok((result, total))
    }

    pub fn get_attachments(&self, material_id: i64) -> Result<Vec<Attachment>, ApiError> {
        let conn = self.conn.lock();
        let mut stmt = conn.prepare(
            "SELECT id, material_id, type, name, path, uploaded_by, created_at FROM attachments WHERE material_id = ?1 ORDER BY created_at DESC"
        )?;
        let mut rows = stmt.query(rusqlite::params![material_id])?;
        let mut result = Vec::new();
        while let Some(row) = rows.next()? {
            let uploaded_by: i64 = row.get(5)?;
            result.push(Attachment {
                id: row.get(0)?,
                material_id: row.get(1)?,
                r#type: row.get(2)?,
                name: row.get(3)?,
                path: row.get(4)?,
                uploaded_by,
                uploaded_by_name: self.get_user_real_name(Some(uploaded_by)),
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(6)?)
                    .map(|dt| dt.with_timezone(&chrono::Utc)).unwrap_or(chrono::Utc::now()),
            });
        }
        Ok(result)
    }

    pub fn get_evidence_list(&self, material_id: i64) -> Result<Vec<EvidenceItem>, ApiError> {
        let conn = self.conn.lock();
        let mut stmt = conn.prepare(
            "SELECT id, material_id, name, required, provided, verified, remark, created_at FROM evidence_list WHERE material_id = ?1 ORDER BY id ASC"
        )?;
        let mut rows = stmt.query(rusqlite::params![material_id])?;
        let mut result = Vec::new();
        while let Some(row) = rows.next()? {
            result.push(EvidenceItem {
                id: row.get(0)?,
                material_id: row.get(1)?,
                name: row.get(2)?,
                required: row.get::<_, i32>(3)? != 0,
                provided: row.get::<_, i32>(4)? != 0,
                verified: row.get::<_, i32>(5)? != 0,
                remark: row.get(6)?,
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(7)?)
                    .map(|dt| dt.with_timezone(&chrono::Utc)).unwrap_or(chrono::Utc::now()),
            });
        }
        Ok(result)
    }

    pub fn get_processing_records(&self, material_id: i64) -> Result<Vec<ProcessingRecord>, ApiError> {
        let conn = self.conn.lock();
        let mut stmt = conn.prepare(
            "SELECT id, material_id, operator_id, operator_name, from_status, to_status, action, remark, version, created_at FROM processing_records WHERE material_id = ?1 ORDER BY created_at DESC"
        )?;
        let mut rows = stmt.query(rusqlite::params![material_id])?;
        let mut result = Vec::new();
        while let Some(row) = rows.next()? {
            result.push(ProcessingRecord {
                id: row.get(0)?,
                material_id: row.get(1)?,
                operator_id: row.get(2)?,
                operator_name: row.get(3)?,
                from_status: row.get(4)?,
                to_status: row.get(5)?,
                action: row.get(6)?,
                remark: row.get(7)?,
                version: row.get(8)?,
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(9)?)
                    .map(|dt| dt.with_timezone(&chrono::Utc)).unwrap_or(chrono::Utc::now()),
            });
        }
        Ok(result)
    }

    pub fn get_audit_notes(&self, material_id: i64) -> Result<Vec<AuditNote>, ApiError> {
        let conn = self.conn.lock();
        let mut stmt = conn.prepare(
            "SELECT id, material_id, operator_id, operator_name, note, created_at FROM audit_notes WHERE material_id = ?1 ORDER BY created_at DESC"
        )?;
        let mut rows = stmt.query(rusqlite::params![material_id])?;
        let mut result = Vec::new();
        while let Some(row) = rows.next()? {
            result.push(AuditNote {
                id: row.get(0)?,
                material_id: row.get(1)?,
                operator_id: row.get(2)?,
                operator_name: row.get(3)?,
                note: row.get(4)?,
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(5)?)
                    .map(|dt| dt.with_timezone(&chrono::Utc)).unwrap_or(chrono::Utc::now()),
            });
        }
        Ok(result)
    }

    pub fn get_case_tracking(&self, material_id: i64) -> Result<Vec<CaseTracking>, ApiError> {
        let conn = self.conn.lock();
        let mut stmt = conn.prepare(
            "SELECT id, material_id, court, filing_date, judge, progress, created_at FROM case_tracking WHERE material_id = ?1 ORDER BY created_at DESC"
        )?;
        let mut rows = stmt.query(rusqlite::params![material_id])?;
        let mut result = Vec::new();
        while let Some(row) = rows.next()? {
            result.push(CaseTracking {
                id: row.get(0)?,
                material_id: row.get(1)?,
                court: row.get(2)?,
                filing_date: row.get::<_, Option<String>>(3)?.and_then(|s| {
                    chrono::DateTime::parse_from_rfc3339(&s).ok().map(|dt| dt.with_timezone(&chrono::Utc))
                }),
                judge: row.get(4)?,
                progress: row.get(5)?,
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(6)?)
                    .map(|dt| dt.with_timezone(&chrono::Utc)).unwrap_or(chrono::Utc::now()),
            });
        }
        Ok(result)
    }

    pub fn add_batch_audit_log(
        &self,
        batch_type: &str,
        batch_no: Option<&str>,
        operator_id: i64,
        operator_name: &str,
        action: &str,
        total_count: i32,
        success_count: i32,
        fail_count: i32,
    ) -> Result<i64, ApiError> {
        let now = chrono::Utc::now();
        let conn = self.conn.lock();
        conn.execute(
            "INSERT INTO batch_audit_logs (batch_type, batch_no, operator_id, operator_name, action, total_count, success_count, fail_count, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                batch_type,
                batch_no,
                operator_id,
                operator_name,
                action,
                total_count,
                success_count,
                fail_count,
                now.to_rfc3339(),
            ],
        )?;
        Ok(conn.last_insert_rowid())
    }

    pub fn add_failed_attempt(
        &self,
        batch_no: Option<&str>,
        material_id: Option<i64>,
        case_no: Option<&str>,
        action: &str,
        error_code: i32,
        error_message: &str,
        operator_id: i64,
    ) -> Result<i64, ApiError> {
        let now = chrono::Utc::now();
        let conn = self.conn.lock();
        conn.execute(
            "INSERT INTO failed_attempts (batch_no, material_id, case_no, action, error_code, error_message, retry_count, resolved, operator_id, created_at, resolved_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, 0, ?7, ?8, NULL)",
            params![
                batch_no,
                material_id,
                case_no,
                action,
                error_code,
                error_message,
                operator_id,
                now.to_rfc3339(),
            ],
        )?;
        Ok(conn.last_insert_rowid())
    }

    pub fn add_import_diff(
        &self,
        batch_no: &str,
        case_no: &str,
        field_name: &str,
        online_value: Option<&str>,
        offline_value: &str,
        diff_type: &str,
    ) -> Result<i64, ApiError> {
        let now = chrono::Utc::now();
        let conn = self.conn.lock();
        conn.execute(
            "INSERT INTO import_diffs (batch_no, case_no, field_name, online_value, offline_value, diff_type, resolved, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, ?7)",
            params![
                batch_no,
                case_no,
                field_name,
                online_value,
                offline_value,
                diff_type,
                now.to_rfc3339(),
            ],
        )?;
        Ok(conn.last_insert_rowid())
    }

    pub fn mark_exception_resolved(&self, material_id: i64) -> Result<(), ApiError> {
        let now = chrono::Utc::now();
        let conn = self.conn.lock();
        conn.execute(
            "UPDATE exceptions SET resolved = 1 WHERE material_id = ?1 AND resolved = 0",
            params![material_id],
        )?;
        conn.execute(
            "UPDATE failed_attempts SET resolved = 1, resolved_at = ?1 WHERE material_id = ?2 AND resolved = 0",
            params![now.to_rfc3339(), material_id],
        )?;
        Ok(())
    }

    pub fn add_exception(
        &self,
        material_id: i64,
        r#type: &str,
        message: &str,
    ) -> Result<i64, ApiError> {
        let now = chrono::Utc::now();
        let conn = self.conn.lock();
        conn.execute(
            "INSERT INTO exceptions (material_id, type, message, resolved, created_at) VALUES (?1, ?2, ?3, 0, ?4)",
            params![material_id, r#type, message, now.to_rfc3339()],
        )?;
        Ok(conn.last_insert_rowid())
    }

    pub fn list_batch_audit_logs(
        &self,
        page: i64,
        page_size: i64,
    ) -> Result<(Vec<BatchAuditLog>, i64), ApiError> {
        let conn = self.conn.lock();
        let total: i64 = conn.query_row(
            "SELECT COUNT(*) FROM batch_audit_logs",
            [],
            |row| row.get(0),
        )?;

        let offset = (page - 1) * page_size;
        let mut stmt = conn.prepare(
            "SELECT id, batch_type, batch_no, operator_id, operator_name, action, total_count, success_count, fail_count, created_at FROM batch_audit_logs ORDER BY created_at DESC LIMIT ? OFFSET ?"
        )?;
        let mut rows = stmt.query(params![page_size, offset])?;
        let mut result = Vec::new();
        while let Some(row) = rows.next()? {
            result.push(BatchAuditLog {
                id: row.get(0)?,
                batch_type: row.get(1)?,
                batch_no: row.get(2)?,
                operator_id: row.get(3)?,
                operator_name: row.get(4)?,
                action: row.get(5)?,
                total_count: row.get(6)?,
                success_count: row.get(7)?,
                fail_count: row.get(8)?,
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(9)?)
                    .map(|dt| dt.with_timezone(&chrono::Utc)).unwrap_or(chrono::Utc::now()),
            });
        }
        Ok((result, total))
    }

    pub fn list_failed_attempts(
        &self,
        resolved: Option<bool>,
        page: i64,
        page_size: i64,
    ) -> Result<(Vec<FailedAttempt>, i64), ApiError> {
        let conn = self.conn.lock();
        let (where_sql, params_list): (String, Vec<Box<dyn rusqlite::ToSql>>) = match resolved {
            Some(r) => {
                (
                    "WHERE resolved = ?1".to_string(),
                    vec![Box::new(if r { 1 } else { 0 })],
                )
            }
            None => (String::new(), Vec::new()),
        };

        let count_sql = format!("SELECT COUNT(*) FROM failed_attempts {}", where_sql);
        let params_refs: Vec<&dyn rusqlite::ToSql> = params_list.iter().map(|p| p.as_ref()).collect();
        let total: i64 = conn.query_row(&count_sql, params_refs.as_slice(), |row| row.get(0))?;

        let offset = (page - 1) * page_size;
        let mut data_sql = format!(
            "SELECT id, batch_no, material_id, case_no, action, error_code, error_message, retry_count, resolved, operator_id, created_at, resolved_at FROM failed_attempts {} ORDER BY created_at DESC LIMIT ? OFFSET ?",
            where_sql
        );
        if where_sql.is_empty() {
            data_sql = data_sql.replace("WHERE   ORDER", "ORDER");
        }
        let mut params_list_data = params_list;
        params_list_data.push(Box::new(page_size));
        params_list_data.push(Box::new(offset));
        let params_refs2: Vec<&dyn rusqlite::ToSql> = params_list_data.iter().map(|p| p.as_ref()).collect();

        let mut stmt = conn.prepare(&data_sql)?;
        let mut rows = stmt.query(params_refs2.as_slice())?;
        let mut result = Vec::new();
        while let Some(row) = rows.next()? {
            let resolved_int: i32 = row.get(8)?;
            result.push(FailedAttempt {
                id: row.get(0)?,
                batch_no: row.get(1)?,
                material_id: row.get(2)?,
                case_no: row.get(3)?,
                action: row.get(4)?,
                error_code: row.get(5)?,
                error_message: row.get(6)?,
                retry_count: row.get(7)?,
                resolved: resolved_int != 0,
                operator_id: row.get(9)?,
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(10)?)
                    .map(|dt| dt.with_timezone(&chrono::Utc)).unwrap_or(chrono::Utc::now()),
                resolved_at: row.get::<_, Option<String>>(11)?.and_then(|s| {
                    chrono::DateTime::parse_from_rfc3339(&s).ok().map(|dt| dt.with_timezone(&chrono::Utc))
                }),
            });
        }
        Ok((result, total))
    }

    pub fn get_failed_attempt_by_id(&self, id: i64) -> Result<Option<FailedAttempt>, ApiError> {
        let conn = self.conn.lock();
        let mut stmt = conn.prepare(
            "SELECT id, batch_no, material_id, case_no, action, error_code, error_message, retry_count, resolved, operator_id, created_at, resolved_at FROM failed_attempts WHERE id = ?1"
        )?;
        let mut rows = stmt.query(params![id])?;
        if let Some(row) = rows.next()? {
            let resolved_int: i32 = row.get(8)?;
            Ok(Some(FailedAttempt {
                id: row.get(0)?,
                batch_no: row.get(1)?,
                material_id: row.get(2)?,
                case_no: row.get(3)?,
                action: row.get(4)?,
                error_code: row.get(5)?,
                error_message: row.get(6)?,
                retry_count: row.get(7)?,
                resolved: resolved_int != 0,
                operator_id: row.get(9)?,
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(10)?)
                    .map(|dt| dt.with_timezone(&chrono::Utc)).unwrap_or(chrono::Utc::now()),
                resolved_at: row.get::<_, Option<String>>(11)?.and_then(|s| {
                    chrono::DateTime::parse_from_rfc3339(&s).ok().map(|dt| dt.with_timezone(&chrono::Utc))
                }),
            }))
        } else {
            Ok(None)
        }
    }

    pub fn increment_failed_attempt_retry(&self, id: i64) -> Result<(), ApiError> {
        let conn = self.conn.lock();
        conn.execute(
            "UPDATE failed_attempts SET retry_count = retry_count + 1 WHERE id = ?1",
            params![id],
        )?;
        Ok(())
    }

    pub fn mark_failed_attempt_resolved(&self, id: i64) -> Result<(), ApiError> {
        let now = chrono::Utc::now();
        let conn = self.conn.lock();
        conn.execute(
            "UPDATE failed_attempts SET resolved = 1, resolved_at = ?1 WHERE id = ?2",
            params![now.to_rfc3339(), id],
        )?;
        Ok(())
    }
}
