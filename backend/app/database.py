import sqlite3
import os
from contextlib import contextmanager
from typing import Optional

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "library.db")


def get_db_path() -> str:
    return DB_PATH


@contextmanager
def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def query_one(sql: str, params: tuple = ()) -> Optional[dict]:
    with get_db() as conn:
        cursor = conn.execute(sql, params)
        row = cursor.fetchone()
        return dict(row) if row else None


def query_all(sql: str, params: tuple = ()) -> list:
    with get_db() as conn:
        cursor = conn.execute(sql, params)
        rows = cursor.fetchall()
        return [dict(row) for row in rows]


def execute(sql: str, params: tuple = ()) -> int:
    with get_db() as conn:
        cursor = conn.execute(sql, params)
        return cursor.lastrowid


def executemany(sql: str, params_list: list) -> int:
    with get_db() as conn:
        cursor = conn.executemany(sql, params_list)
        return cursor.rowcount


def init_db():
    schema_sql = """
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        real_name TEXT NOT NULL,
        role TEXT NOT NULL,
        created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT,
        event_date TEXT NOT NULL,
        location TEXT,
        max_participants INTEGER DEFAULT 0,
        status TEXT DEFAULT 'open',
        created_at TEXT DEFAULT (datetime('now')),
        created_by INTEGER,
        FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS registrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id INTEGER NOT NULL,
        reader_name TEXT NOT NULL,
        reader_card_no TEXT NOT NULL,
        reader_phone TEXT,
        status TEXT DEFAULT 'queued',
        queued_at TEXT DEFAULT (datetime('now')),
        registered_at TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (event_id) REFERENCES events(id)
    );

    CREATE TABLE IF NOT EXISTS checkins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        registration_id INTEGER NOT NULL,
        event_id INTEGER NOT NULL,
        checkin_time TEXT DEFAULT (datetime('now')),
        checkin_method TEXT DEFAULT 'manual',
        operator_id INTEGER,
        FOREIGN KEY (registration_id) REFERENCES registrations(id),
        FOREIGN KEY (event_id) REFERENCES events(id),
        FOREIGN KEY (operator_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS reader_activity_forms (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        form_no TEXT UNIQUE NOT NULL,
        registration_id INTEGER,
        event_id INTEGER,
        reader_name TEXT NOT NULL,
        reader_card_no TEXT NOT NULL,
        reader_phone TEXT,
        activity_title TEXT,
        activity_date TEXT,
        form_status TEXT DEFAULT 'draft',
        source TEXT DEFAULT 'online',
        import_batch_id TEXT,
        has_discrepancy INTEGER DEFAULT 0,
        discrepancy_fields TEXT,
        import_data TEXT,
        online_data TEXT,
        business_priority INTEGER DEFAULT 0,
        deadline TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        created_by INTEGER,
        current_handler INTEGER,
        version INTEGER DEFAULT 1,
        FOREIGN KEY (registration_id) REFERENCES registrations(id),
        FOREIGN KEY (event_id) REFERENCES events(id),
        FOREIGN KEY (created_by) REFERENCES users(id),
        FOREIGN KEY (current_handler) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS attachments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        form_id INTEGER NOT NULL,
        file_name TEXT NOT NULL,
        file_path TEXT,
        file_type TEXT,
        file_size INTEGER,
        uploaded_by INTEGER,
        uploaded_at TEXT DEFAULT (datetime('now')),
        evidence_type TEXT,
        FOREIGN KEY (form_id) REFERENCES reader_activity_forms(id),
        FOREIGN KEY (uploaded_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS processing_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        form_id INTEGER NOT NULL,
        action TEXT NOT NULL,
        from_status TEXT,
        to_status TEXT,
        operator_id INTEGER,
        operator_name TEXT,
        remark TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (form_id) REFERENCES reader_activity_forms(id),
        FOREIGN KEY (operator_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS audit_notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        form_id INTEGER NOT NULL,
        note_type TEXT NOT NULL,
        content TEXT NOT NULL,
        operator_id INTEGER,
        operator_name TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (form_id) REFERENCES reader_activity_forms(id),
        FOREIGN KEY (operator_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS exception_reasons (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        form_id INTEGER NOT NULL,
        reason_type TEXT NOT NULL,
        description TEXT NOT NULL,
        detail TEXT,
        resolved INTEGER DEFAULT 0,
        resolved_at TEXT,
        resolved_by INTEGER,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (form_id) REFERENCES reader_activity_forms(id),
        FOREIGN KEY (resolved_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS import_batches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        batch_id TEXT UNIQUE NOT NULL,
        file_name TEXT,
        total_count INTEGER DEFAULT 0,
        success_count INTEGER DEFAULT 0,
        failed_count INTEGER DEFAULT 0,
        status TEXT DEFAULT 'processing',
        imported_by INTEGER,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (imported_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS import_failures (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        batch_id TEXT NOT NULL,
        row_index INTEGER,
        row_data TEXT,
        error_type TEXT NOT NULL,
        error_message TEXT NOT NULL,
        created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_forms_status ON reader_activity_forms(form_status);
    CREATE INDEX IF NOT EXISTS idx_forms_reader ON reader_activity_forms(reader_card_no);
    CREATE INDEX IF NOT EXISTS idx_forms_batch ON reader_activity_forms(import_batch_id);
    CREATE INDEX IF NOT EXISTS idx_records_form ON processing_records(form_id);
    CREATE INDEX IF NOT EXISTS idx_audit_form ON audit_notes(form_id);
    CREATE INDEX IF NOT EXISTS idx_exception_form ON exception_reasons(form_id);
    CREATE INDEX IF NOT EXISTS idx_attachments_form ON attachments(form_id);
    """
    with get_db() as conn:
        conn.executescript(schema_sql)


if __name__ == "__main__":
    init_db()
    print("Database initialized successfully.")
