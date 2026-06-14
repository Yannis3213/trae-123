use rusqlite::Connection;
use crate::db::get_conn;

pub fn init_schema() -> rusqlite::Result<()> {
    let conn = get_conn();
    let conn = conn.lock().unwrap();

    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            name TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('REGISTER', 'AUDIT', 'REVIEW', 'POND_ADMIN', 'WATER_ENGINEER')),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS seed_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            record_no TEXT UNIQUE NOT NULL,
            pond_no TEXT NOT NULL,
            species TEXT NOT NULL,
            quantity INTEGER NOT NULL,
            unit TEXT NOT NULL DEFAULT '尾',
            seed_date DATE NOT NULL,
            status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT', 'PENDING_AUDIT', 'REJECTED_AUDIT', 'PENDING_REVIEW', 'REJECTED_REVIEW', 'ARCHIVED', 'EXCEPTION')),
            version INTEGER NOT NULL DEFAULT 1,
            created_by INTEGER NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_by INTEGER,
            updated_at TIMESTAMP,
            auditor_id INTEGER,
            auditor_comment TEXT,
            reviewed_by INTEGER,
            review_comment TEXT,
            archived_by INTEGER,
            archived_at TIMESTAMP,
            exception_reason TEXT,
            reception_confirm_status TEXT,
            FOREIGN KEY (created_by) REFERENCES users(id),
            FOREIGN KEY (auditor_id) REFERENCES users(id),
            FOREIGN KEY (reviewed_by) REFERENCES users(id),
            FOREIGN KEY (archived_by) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS attachments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            seed_record_id INTEGER NOT NULL,
            evidence_type TEXT NOT NULL CHECK(evidence_type IN ('SEED_INPUT', 'SURVIVAL_OBSERVATION', 'BATCH_ARCHIVE')),
            file_name TEXT NOT NULL,
            file_path TEXT NOT NULL,
            file_size INTEGER NOT NULL,
            uploaded_by INTEGER NOT NULL,
            uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (seed_record_id) REFERENCES seed_records(id),
            FOREIGN KEY (uploaded_by) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS processing_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            seed_record_id INTEGER NOT NULL,
            action TEXT NOT NULL,
            from_status TEXT,
            to_status TEXT,
            operator_id INTEGER NOT NULL,
            operator_role TEXT NOT NULL,
            comment TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (seed_record_id) REFERENCES seed_records(id),
            FOREIGN KEY (operator_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            user_role TEXT NOT NULL,
            action TEXT NOT NULL,
            resource_type TEXT,
            resource_id INTEGER,
            old_value TEXT,
            new_value TEXT,
            ip_address TEXT,
            user_agent TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS exception_reasons (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            seed_record_id INTEGER NOT NULL,
            reason_type TEXT NOT NULL,
            description TEXT NOT NULL,
            required_action TEXT,
            responsible_role TEXT,
            resolved BOOLEAN DEFAULT 0,
            resolved_by INTEGER,
            resolved_at TIMESTAMP,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (seed_record_id) REFERENCES seed_records(id),
            FOREIGN KEY (resolved_by) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS import_batches (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            batch_no TEXT UNIQUE NOT NULL,
            source TEXT NOT NULL,
            imported_by INTEGER NOT NULL,
            total_count INTEGER NOT NULL DEFAULT 0,
            success_count INTEGER NOT NULL DEFAULT 0,
            failed_count INTEGER NOT NULL DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (imported_by) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS import_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            batch_id INTEGER NOT NULL,
            line_number INTEGER,
            record_no TEXT,
            data TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'SUCCESS', 'FAILED', 'RETRIED')),
            seed_record_id INTEGER,
            error_message TEXT,
            conflict_type TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (batch_id) REFERENCES import_batches(id),
            FOREIGN KEY (seed_record_id) REFERENCES seed_records(id)
        );

        CREATE INDEX IF NOT EXISTS idx_seed_records_status ON seed_records(status);
        CREATE INDEX IF NOT EXISTS idx_seed_records_created_by ON seed_records(created_by);
        CREATE INDEX IF NOT EXISTS idx_seed_records_auditor ON seed_records(auditor_id);
        CREATE INDEX IF NOT EXISTS idx_attachments_record ON attachments(seed_record_id);
        CREATE INDEX IF NOT EXISTS idx_attachments_type ON attachments(evidence_type);
        CREATE INDEX IF NOT EXISTS idx_processing_record ON processing_records(seed_record_id);
        CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id);
        CREATE INDEX IF NOT EXISTS idx_import_batch ON import_records(batch_id);
        ",
    )?;

    Ok(())
}
