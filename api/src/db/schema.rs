use rusqlite::{params, Connection};
use std::path::Path;

pub fn init_db(db_path: &str) -> anyhow::Result<Connection> {
    let path = Path::new(db_path);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }

    let conn = Connection::open(db_path)?;
    create_tables(&conn)?;
    Ok(conn)
}

pub fn create_tables(conn: &Connection) -> anyhow::Result<()> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            role TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS material_inspections (
            id TEXT PRIMARY KEY,
            inspection_no TEXT UNIQUE NOT NULL,
            material_name TEXT NOT NULL,
            material_spec TEXT NOT NULL,
            quantity INTEGER NOT NULL DEFAULT 0,
            supplier TEXT NOT NULL,
            project_name TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'draft',
            version INTEGER NOT NULL DEFAULT 1,
            current_handler_id TEXT,
            current_handler_name TEXT,
            deadline TEXT,
            created_by TEXT NOT NULL,
            created_by_name TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            remarks TEXT
        );

        CREATE TABLE IF NOT EXISTS attachments (
            id TEXT PRIMARY KEY,
            inspection_id TEXT NOT NULL,
            file_name TEXT NOT NULL,
            file_type TEXT NOT NULL,
            file_size INTEGER NOT NULL DEFAULT 0,
            uploaded_by TEXT NOT NULL,
            uploaded_by_name TEXT NOT NULL,
            uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
            evidence_type TEXT,
            FOREIGN KEY (inspection_id) REFERENCES material_inspections(id)
        );

        CREATE TABLE IF NOT EXISTS processing_records (
            id TEXT PRIMARY KEY,
            inspection_id TEXT NOT NULL,
            action TEXT NOT NULL,
            from_status TEXT NOT NULL,
            to_status TEXT NOT NULL,
            handler_id TEXT NOT NULL,
            handler_name TEXT NOT NULL,
            handler_role TEXT NOT NULL,
            opinion TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            step_order INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (inspection_id) REFERENCES material_inspections(id)
        );

        CREATE TABLE IF NOT EXISTS audit_notes (
            id TEXT PRIMARY KEY,
            inspection_id TEXT NOT NULL,
            note_type TEXT NOT NULL,
            content TEXT NOT NULL,
            operator_id TEXT NOT NULL,
            operator_name TEXT NOT NULL,
            operator_role TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            related_record_id TEXT,
            FOREIGN KEY (inspection_id) REFERENCES material_inspections(id)
        );

        CREATE TABLE IF NOT EXISTS exception_reasons (
            id TEXT PRIMARY KEY,
            inspection_id TEXT NOT NULL,
            exception_type TEXT NOT NULL,
            description TEXT NOT NULL,
            related_field TEXT,
            reported_by TEXT NOT NULL,
            reported_by_name TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            resolved INTEGER NOT NULL DEFAULT 0,
            resolved_at TEXT,
            FOREIGN KEY (inspection_id) REFERENCES material_inspections(id)
        );

        CREATE INDEX IF NOT EXISTS idx_inspections_status ON material_inspections(status);
        CREATE INDEX IF NOT EXISTS idx_inspections_handler ON material_inspections(current_handler_id);
        CREATE INDEX IF NOT EXISTS idx_inspections_deadline ON material_inspections(deadline);
        CREATE INDEX IF NOT EXISTS idx_records_inspection ON processing_records(inspection_id);
        CREATE INDEX IF NOT EXISTS idx_audit_inspection ON audit_notes(inspection_id);
        CREATE INDEX IF NOT EXISTS idx_attachments_inspection ON attachments(inspection_id);
        CREATE INDEX IF NOT EXISTS idx_exceptions_inspection ON exception_reasons(inspection_id);
        "#,
    )?;
    Ok(())
}
