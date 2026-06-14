import sqlite3
import os
from pathlib import Path

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "visa_system.db")

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('scheduler', 'guide_supervisor', 'ops_manager'))
);

CREATE TABLE IF NOT EXISTS visa_applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    applicant_name TEXT NOT NULL,
    nationality TEXT,
    passport_no TEXT,
    visa_type TEXT,
    destination_country TEXT,
    travel_date TEXT,
    return_date TEXT,
    priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('low', 'normal', 'high', 'urgent')),
    status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN (
        'draft', 'submitted', 'pending_verification', 'verification_failed',
        'verification_passed', 'pending_review', 'review_rejected',
        'review_passed', 'archived', 'returned_for_correction'
    )),
    current_handler_role TEXT,
    current_handler_id INTEGER,
    deadline TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    created_by INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (created_by) REFERENCES users(id),
    FOREIGN KEY (current_handler_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS visa_materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER NOT NULL,
    material_type TEXT NOT NULL,
    material_name TEXT NOT NULL,
    file_path TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'uploaded', 'verified', 'rejected')),
    uploaded_at TEXT,
    verified_at TEXT,
    verified_by INTEGER,
    remark TEXT,
    FOREIGN KEY (application_id) REFERENCES visa_applications(id) ON DELETE CASCADE,
    FOREIGN KEY (verified_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS processing_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    from_status TEXT,
    to_status TEXT,
    operator_id INTEGER NOT NULL,
    operator_role TEXT NOT NULL,
    comment TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (application_id) REFERENCES visa_applications(id) ON DELETE CASCADE,
    FOREIGN KEY (operator_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS audit_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER NOT NULL,
    author_id INTEGER NOT NULL,
    author_role TEXT NOT NULL,
    content TEXT NOT NULL,
    note_type TEXT NOT NULL DEFAULT 'general' CHECK(note_type IN ('general', 'correction', 'exception', 'decision')),
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (application_id) REFERENCES visa_applications(id) ON DELETE CASCADE,
    FOREIGN KEY (author_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS exception_reasons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER NOT NULL,
    category TEXT NOT NULL CHECK(category IN ('material', 'permission', 'deadline', 'status')),
    reason TEXT NOT NULL,
    detail TEXT,
    created_by INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    resolved INTEGER NOT NULL DEFAULT 0,
    resolved_at TEXT,
    resolved_by INTEGER,
    FOREIGN KEY (application_id) REFERENCES visa_applications(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id),
    FOREIGN KEY (resolved_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS submission_tracking (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER NOT NULL,
    submission_channel TEXT,
    submission_date TEXT,
    tracking_no TEXT,
    expected_result_date TEXT,
    actual_result_date TEXT,
    result_status TEXT CHECK(result_status IN ('pending', 'approved', 'rejected', 'additional_info_required')),
    remark TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (application_id) REFERENCES visa_applications(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS correction_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER NOT NULL,
    requested_by INTEGER NOT NULL,
    requested_by_role TEXT NOT NULL,
    reason TEXT NOT NULL,
    required_materials TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'completed', 'overdue')),
    deadline TEXT,
    completed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (application_id) REFERENCES visa_applications(id) ON DELETE CASCADE,
    FOREIGN KEY (requested_by) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_visa_status ON visa_applications(status);
CREATE INDEX IF NOT EXISTS idx_visa_deadline ON visa_applications(deadline);
CREATE INDEX IF NOT EXISTS idx_visa_handler ON visa_applications(current_handler_role);
CREATE INDEX IF NOT EXISTS idx_visa_created_by ON visa_applications(created_by);
CREATE INDEX IF NOT EXISTS idx_materials_app ON visa_materials(application_id);
CREATE INDEX IF NOT EXISTS idx_records_app ON processing_records(application_id);
CREATE INDEX IF NOT EXISTS idx_audit_app ON audit_notes(application_id);
CREATE INDEX IF NOT EXISTS idx_exception_app ON exception_reasons(application_id);
CREATE INDEX IF NOT EXISTS idx_submission_app ON submission_tracking(application_id);
CREATE INDEX IF NOT EXISTS idx_correction_app ON correction_requests(application_id);
"""


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def init_db():
    conn = get_db()
    try:
        conn.executescript(SCHEMA_SQL)
        conn.commit()
    finally:
        conn.close()


def reset_db():
    if os.path.exists(DB_PATH):
        os.remove(DB_PATH)
    init_db()
