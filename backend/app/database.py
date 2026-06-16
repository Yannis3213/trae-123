import sqlite3
import os
from contextlib import contextmanager

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "medical_events.db")


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


@contextmanager
def get_db_context():
    conn = get_db()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)

    with get_db_context() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL,
                department TEXT,
                name TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS medical_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_no TEXT UNIQUE NOT NULL,
                patient_name TEXT NOT NULL,
                patient_id TEXT NOT NULL,
                department TEXT NOT NULL,
                event_type TEXT NOT NULL,
                event_level TEXT NOT NULL,
                event_date DATE NOT NULL,
                description TEXT,
                status TEXT NOT NULL DEFAULT '待分派',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                created_by INTEGER,
                current_handler INTEGER,
                version INTEGER DEFAULT 1,
                is_overdue INTEGER DEFAULT 0,
                is_missing_material INTEGER DEFAULT 0,
                conflict_flag INTEGER DEFAULT 0,
                FOREIGN KEY (created_by) REFERENCES users(id),
                FOREIGN KEY (current_handler) REFERENCES users(id)
            );

            CREATE TABLE IF NOT EXISTS attachments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_id INTEGER NOT NULL,
                file_name TEXT NOT NULL,
                file_path TEXT NOT NULL,
                file_size INTEGER,
                upload_by INTEGER,
                upload_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (event_id) REFERENCES medical_events(id) ON DELETE CASCADE,
                FOREIGN KEY (upload_by) REFERENCES users(id)
            );

            CREATE TABLE IF NOT EXISTS processing_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_id INTEGER NOT NULL,
                action TEXT NOT NULL,
                operator INTEGER,
                operator_role TEXT,
                status_before TEXT,
                status_after TEXT,
                evidence TEXT,
                remark TEXT,
                description TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (event_id) REFERENCES medical_events(id) ON DELETE CASCADE,
                FOREIGN KEY (operator) REFERENCES users(id)
            );

            CREATE TABLE IF NOT EXISTS audit_notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_id INTEGER NOT NULL,
                note_type TEXT NOT NULL,
                content TEXT NOT NULL,
                author INTEGER,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (event_id) REFERENCES medical_events(id) ON DELETE CASCADE,
                FOREIGN KEY (author) REFERENCES users(id)
            );

            CREATE TABLE IF NOT EXISTS exception_reasons (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_id INTEGER NOT NULL,
                exception_type TEXT NOT NULL,
                reason TEXT NOT NULL,
                detail TEXT,
                handled INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                handled_at TIMESTAMP,
                FOREIGN KEY (event_id) REFERENCES medical_events(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS import_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                import_batch_no TEXT UNIQUE NOT NULL,
                file_name TEXT NOT NULL,
                total_count INTEGER DEFAULT 0,
                success_count INTEGER DEFAULT 0,
                fail_count INTEGER DEFAULT 0,
                import_type TEXT NOT NULL DEFAULT '新增',
                status TEXT NOT NULL DEFAULT '处理中',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                retry_count INTEGER DEFAULT 0,
                fail_details TEXT
            );

            CREATE INDEX IF NOT EXISTS idx_events_status ON medical_events(status);
            CREATE INDEX IF NOT EXISTS idx_events_department ON medical_events(department);
            CREATE INDEX IF NOT EXISTS idx_events_created_by ON medical_events(created_by);
            CREATE INDEX IF NOT EXISTS idx_events_handler ON medical_events(current_handler);
            CREATE INDEX IF NOT EXISTS idx_records_event ON processing_records(event_id);
            CREATE INDEX IF NOT EXISTS idx_exceptions_event ON exception_reasons(event_id);
            CREATE INDEX IF NOT EXISTS idx_attachments_event ON attachments(event_id);
            """
        )
