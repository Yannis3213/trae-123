use anyhow::Context;
use chrono::Utc;
use rusqlite::{params, Connection};
use std::sync::Mutex;
use uuid::Uuid;

use crate::models::*;

pub struct Database {
    conn: Mutex<Connection>,
}

impl Database {
    pub fn new(path: &str) -> anyhow::Result<Self> {
        let conn = Connection::open(path).context("Failed to open database")?;
        let db = Database {
            conn: Mutex::new(conn),
        };
        db.init_schema()?;
        db.seed_demo_data()?;
        Ok(db)
    }

    fn init_schema(&self) -> anyhow::Result<()> {
        let conn = self.conn.lock().unwrap();

        conn.execute_batch(
            r#"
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

            CREATE TABLE IF NOT EXISTS audit_notes (
                id TEXT PRIMARY KEY,
                visit_record_id TEXT NOT NULL,
                operator_id TEXT NOT NULL,
                operator_name TEXT NOT NULL,
                note TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (visit_record_id) REFERENCES visit_records(id)
            );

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
            "#,
        )?;

        Ok(())
    }

    fn seed_demo_data(&self) -> anyhow::Result<()> {
        let conn = self.conn.lock().unwrap();

        let count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0))?;
        if count > 0 {
            return Ok(());
        }

        let demo_users = vec![
            (
                "dispatcher001",
                "接警员小王",
                Role::Dispatcher,
                "东城派出所",
                "123456",
            ),
            (
                "officer001",
                "民警老李",
                Role::PoliceOfficer,
                "东城派出所",
                "123456",
            ),
            (
                "chief001",
                "张所长",
                Role::StationChief,
                "东城派出所",
                "123456",
            ),
        ];

        for (username, display_name, role, station, password) in demo_users {
            let id = Uuid::new_v4();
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

    pub fn get_user_by_username(&self, username: &str) -> anyhow::Result<Option<User>> {
        let conn = self.conn.lock().unwrap();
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

    pub fn get_user_by_id(&self, user_id: Uuid) -> anyhow::Result<Option<User>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare("SELECT id, username, display_name, role, station, password_hash, created_at FROM users WHERE id = ?1")?;
        let mut rows = stmt.query(params![user_id.to_string()])?;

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
}
