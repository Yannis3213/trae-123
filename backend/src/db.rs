use anyhow::Context;
use chrono::Utc;
use rusqlite::{params, Connection};
use std::path::PathBuf;
use uuid::Uuid;

use crate::models::*;

#[derive(Clone)]
pub struct Database {
    path: PathBuf,
}

impl Database {
    pub fn new(path: &str) -> anyhow::Result<Self> {
        let path = PathBuf::from(path);
        let mut conn = Connection::open(&path).context("Failed to open database")?;

        Self::init_schema_internal(&mut conn)?;
        Self::seed_demo_data_internal(&mut conn)?;

        Ok(Database {
            path,
        })
    }

    pub fn new_blocking(path: &str) -> anyhow::Result<Self> {
        Self::new(path)
    }

    fn init_schema_internal(conn: &mut Connection) -> anyhow::Result<()> {
        conn.execute_batch(
            r#"
            PRAGMA foreign_keys = ON;

            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                username TEXT UNIQUE NOT NULL,
                display_name TEXT NOT NULL,
                role TEXT NOT NULL,
                station TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS visit_records (
                id TEXT PRIMARY KEY,
                batch_id TEXT,
                source TEXT NOT NULL,
                visit_date TEXT NOT NULL,
                visitor_name TEXT NOT NULL,
                visitor_id_card TEXT NOT NULL,
                visited_person TEXT NOT NULL,
                visited_address TEXT NOT NULL,
                visit_purpose TEXT NOT NULL,
                visit_content TEXT NOT NULL,
                status TEXT NOT NULL,
                risk_level TEXT NOT NULL,
                verification_status TEXT NOT NULL,
                current_handler_id TEXT,
                current_handler_name TEXT,
                dispatcher_id TEXT,
                officer_id TEXT,
                chief_id TEXT,
                version INTEGER NOT NULL DEFAULT 1,
                is_overdue INTEGER NOT NULL DEFAULT 0,
                has_missing_materials INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_visit_status ON visit_records(status);
            CREATE INDEX IF NOT EXISTS idx_visit_risk ON visit_records(risk_level);
            CREATE INDEX IF NOT EXISTS idx_visit_handler ON visit_records(current_handler_id);
            CREATE INDEX IF NOT EXISTS idx_visit_batch ON visit_records(batch_id);
            CREATE INDEX IF NOT EXISTS idx_visit_source ON visit_records(source);
            CREATE INDEX IF NOT EXISTS idx_visit_created ON visit_records(created_at);
            CREATE INDEX IF NOT EXISTS idx_visit_dispatcher ON visit_records(dispatcher_id);
            CREATE INDEX IF NOT EXISTS idx_visit_officer ON visit_records(officer_id);

            CREATE TABLE IF NOT EXISTS attachments (
                id TEXT PRIMARY KEY,
                visit_record_id TEXT NOT NULL,
                file_name TEXT NOT NULL,
                file_type TEXT NOT NULL,
                file_size INTEGER NOT NULL,
                evidence_type TEXT NOT NULL,
                uploaded_by TEXT NOT NULL,
                uploaded_at TEXT NOT NULL,
                FOREIGN KEY (visit_record_id) REFERENCES visit_records(id)
            );

            CREATE INDEX IF NOT EXISTS idx_attach_visit ON attachments(visit_record_id);

            CREATE TABLE IF NOT EXISTS processing_records (
                id TEXT PRIMARY KEY,
                visit_record_id TEXT NOT NULL,
                handler_id TEXT NOT NULL,
                handler_name TEXT NOT NULL,
                handler_role TEXT NOT NULL,
                action TEXT NOT NULL,
                from_status TEXT NOT NULL,
                to_status TEXT NOT NULL,
                comment TEXT,
                sequence INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (visit_record_id) REFERENCES visit_records(id)
            );

            CREATE INDEX IF NOT EXISTS idx_processing_visit ON processing_records(visit_record_id);
            CREATE INDEX IF NOT EXISTS idx_processing_seq ON processing_records(visit_record_id, sequence);

            CREATE TABLE IF NOT EXISTS audit_notes (
                id TEXT PRIMARY KEY,
                visit_record_id TEXT NOT NULL,
                operator_id TEXT NOT NULL,
                operator_name TEXT NOT NULL,
                note TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (visit_record_id) REFERENCES visit_records(id)
            );

            CREATE INDEX IF NOT EXISTS idx_audit_visit ON audit_notes(visit_record_id);

            CREATE TABLE IF NOT EXISTS exception_reasons (
                id TEXT PRIMARY KEY,
                visit_record_id TEXT NOT NULL,
                reporter_id TEXT NOT NULL,
                reporter_name TEXT NOT NULL,
                exception_type TEXT NOT NULL,
                reason TEXT NOT NULL,
                resolved INTEGER NOT NULL DEFAULT 0,
                resolved_by TEXT,
                resolved_at TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (visit_record_id) REFERENCES visit_records(id)
            );

            CREATE INDEX IF NOT EXISTS idx_exception_visit ON exception_reasons(visit_record_id);

            CREATE TABLE IF NOT EXISTS import_batches (
                batch_id TEXT PRIMARY KEY,
                source TEXT NOT NULL,
                imported_by TEXT NOT NULL,
                imported_by_name TEXT NOT NULL,
                total_items INTEGER NOT NULL,
                success_count INTEGER NOT NULL,
                failed_count INTEGER NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS import_batch_items (
                id TEXT PRIMARY KEY,
                batch_id TEXT NOT NULL,
                visit_record_id TEXT,
                item_index INTEGER NOT NULL,
                success INTEGER NOT NULL,
                error_type TEXT,
                error_message TEXT,
                source_hash TEXT,
                FOREIGN KEY (batch_id) REFERENCES import_batches(batch_id)
            );

            CREATE INDEX IF NOT EXISTS idx_batch_items_batch ON import_batch_items(batch_id);
            "#,
        )?;
        Ok(())
    }

    fn seed_demo_data_internal(conn: &mut Connection) -> anyhow::Result<()> {
        let count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0))?;
        if count > 0 {
            return Ok(());
        }

        let demo_users = vec![
            (
                Uuid::parse_str("00000000-0000-0000-0000-000000000001").unwrap(),
                "dispatcher001",
                "接警员小王",
                Role::Dispatcher,
                "东城派出所",
                "123456",
            ),
            (
                Uuid::parse_str("00000000-0000-0000-0000-000000000002").unwrap(),
                "officer001",
                "民警老李",
                Role::PoliceOfficer,
                "东城派出所",
                "123456",
            ),
            (
                Uuid::parse_str("00000000-0000-0000-0000-000000000003").unwrap(),
                "chief001",
                "张所长",
                Role::StationChief,
                "东城派出所",
                "123456",
            ),
        ];

        for (id, username, display_name, role, station, password) in demo_users {
            conn.execute(
                "INSERT INTO users (id, username, display_name, role, station, password_hash, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![
                    id.to_string(),
                    username,
                    display_name,
                    role.as_str(),
                    station,
                    password,
                    Utc::now().to_rfc3339(),
                ],
            )?;
        }

        Ok(())
    }

    pub async fn with_connection<F, R>(&self, f: F) -> anyhow::Result<R>
    where
        F: FnOnce(&Connection) -> anyhow::Result<R> + Send + 'static,
        R: Send + 'static,
    {
        let path = self.path.clone();
        let result = tokio::task::spawn_blocking(move || {
            let conn = Connection::open(path)?;
            f(&conn)
        })
        .await
        .map_err(|e| anyhow::anyhow!("Task join error: {}", e))??;
        Ok(result)
    }

    pub async fn with_connection_mut<F, R>(&self, f: F) -> anyhow::Result<R>
    where
        F: FnOnce(&mut Connection) -> anyhow::Result<R> + Send + 'static,
        R: Send + 'static,
    {
        let path = self.path.clone();
        let result = tokio::task::spawn_blocking(move || {
            let mut conn = Connection::open(path)?;
            f(&mut conn)
        })
        .await
        .map_err(|e| anyhow::anyhow!("Task join error: {}", e))??;
        Ok(result)
    }

    pub fn get_user_by_username_blocking(&self, username: &str) -> anyhow::Result<Option<User>> {
        let conn = Connection::open(&self.path)?;
        let mut stmt = conn.prepare("SELECT id, username, display_name, role, station, password_hash, created_at FROM users WHERE username = ?1")?;
        let mut rows = stmt.query(params![username])?;

        if let Some(row) = rows.next()? {
            Ok(Some(User {
                id: Uuid::parse_str(&row.get::<_, String>(0)?)?,
                username: row.get(1)?,
                display_name: row.get(2)?,
                role: Role::from_str(&row.get::<_, String>(3)?).unwrap_or(Role::Dispatcher),
                station: row.get(4)?,
                password_hash: row.get(5)?,
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(6)?)?.with_timezone(&Utc),
            }))
        } else {
            Ok(None)
        }
    }

    pub async fn get_user_by_username(&self, username: &str) -> anyhow::Result<Option<User>> {
        let username = username.to_string();
        let path = self.path.clone();
        let result = tokio::task::spawn_blocking(move || -> anyhow::Result<Option<User>> {
            let conn = Connection::open(path)?;
            let mut stmt = conn.prepare("SELECT id, username, display_name, role, station, password_hash, created_at FROM users WHERE username = ?1")?;
            let mut rows = stmt.query(params![username])?;

            if let Some(row) = rows.next()? {
                Ok(Some(User {
                    id: Uuid::parse_str(&row.get::<_, String>(0)?)?,
                    username: row.get(1)?,
                    display_name: row.get(2)?,
                    role: Role::from_str(&row.get::<_, String>(3)?).unwrap_or(Role::Dispatcher),
                    station: row.get(4)?,
                    password_hash: row.get(5)?,
                    created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(6)?)?.with_timezone(&Utc),
                }))
            } else {
                Ok(None)
            }
        })
        .await
        .map_err(|e| anyhow::anyhow!("Task join error: {}", e))??;
        Ok(result)
    }
}
