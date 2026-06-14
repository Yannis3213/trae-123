import sqlite3
import os
from contextlib import contextmanager
from typing import Generator

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "food_inspection.db")
DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")


def ensure_data_dir() -> None:
    if not os.path.exists(DATA_DIR):
        os.makedirs(DATA_DIR, exist_ok=True)


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    real_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('receiver', 'engineer', 'director')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS review_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_no TEXT,
    record_no TEXT UNIQUE NOT NULL,
    sample_name TEXT NOT NULL,
    sample_code TEXT NOT NULL,
    source TEXT DEFAULT 'manual',
    applicant TEXT,
    applicant_dept TEXT,
    inspection_type TEXT,
    original_result TEXT,
    review_result TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'exception', 'reviewed')),
    current_handler TEXT,
    deadline TIMESTAMP,
    materials_complete INTEGER DEFAULT 1,
    missing_materials TEXT,
    version INTEGER DEFAULT 1,
    created_by TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    remark TEXT,
    exception_type TEXT CHECK (exception_type IN ('material', 'permission', 'timeline', 'status', NULL)),
    exception_reason TEXT
);

CREATE TABLE IF NOT EXISTS attachments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    record_id INTEGER NOT NULL,
    filename TEXT NOT NULL,
    file_type TEXT,
    file_size INTEGER,
    category TEXT DEFAULT 'material' CHECK (category IN ('material', 'evidence')),
    uploaded_by TEXT,
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (record_id) REFERENCES review_records(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS processing_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    record_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    from_status TEXT,
    to_status TEXT,
    operator TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    result TEXT NOT NULL CHECK (result IN ('success', 'failed')),
    exception_type TEXT,
    exception_reason TEXT,
    evidence_submitted TEXT,
    note TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (record_id) REFERENCES review_records(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    record_id INTEGER NOT NULL,
    note TEXT NOT NULL,
    operator TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (record_id) REFERENCES review_records(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS import_batches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_no TEXT UNIQUE NOT NULL,
    source TEXT NOT NULL,
    total_count INTEGER DEFAULT 0,
    success_count INTEGER DEFAULT 0,
    failed_count INTEGER DEFAULT 0,
    imported_by TEXT NOT NULL,
    imported_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    remark TEXT
);

CREATE TABLE IF NOT EXISTS import_batch_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_id INTEGER NOT NULL,
    record_id INTEGER,
    row_data TEXT,
    status TEXT NOT NULL CHECK (status IN ('success', 'failed', 'duplicate', 'conflict')),
    error_message TEXT,
    record_no TEXT,
    sample_code TEXT,
    row_idx INTEGER DEFAULT 0,
    FOREIGN KEY (batch_id) REFERENCES import_batches(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_batch_items_batch ON import_batch_items(batch_id);
CREATE INDEX IF NOT EXISTS idx_batch_items_record ON import_batch_items(record_no);

CREATE INDEX IF NOT EXISTS idx_review_status ON review_records(status);
CREATE INDEX IF NOT EXISTS idx_review_handler ON review_records(current_handler);
CREATE INDEX IF NOT EXISTS idx_review_batch ON review_records(batch_no);
CREATE INDEX IF NOT EXISTS idx_logs_record ON processing_logs(record_id);
CREATE INDEX IF NOT EXISTS idx_audit_record ON audit_notes(record_id);
"""


def init_db() -> None:
    ensure_data_dir()
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        conn.executescript(SCHEMA_SQL)
        conn.commit()
        _migrate_schema(conn)
        conn.commit()
    finally:
        conn.close()


def _migrate_schema(conn: sqlite3.Connection) -> None:
    def _column_exists(table_name: str, column_name: str) -> bool:
        rows = conn.execute(f"PRAGMA table_info({table_name})").fetchall()
        return any(r["name"] == column_name for r in rows)

    if not _column_exists("import_batch_items", "record_no"):
        conn.execute("ALTER TABLE import_batch_items ADD COLUMN record_no TEXT")
    if not _column_exists("import_batch_items", "sample_code"):
        conn.execute("ALTER TABLE import_batch_items ADD COLUMN sample_code TEXT")
    if not _column_exists("import_batch_items", "row_idx"):
        conn.execute("ALTER TABLE import_batch_items ADD COLUMN row_idx INTEGER DEFAULT 0")

    if not _column_exists("attachments", "category"):
        conn.execute(
            "ALTER TABLE attachments ADD COLUMN category TEXT DEFAULT 'material' CHECK (category IN ('material', 'evidence'))"
        )


@contextmanager
def get_db() -> Generator[sqlite3.Connection, None, None]:
    ensure_data_dir()
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
