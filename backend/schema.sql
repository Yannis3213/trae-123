CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('clerk', 'supervisor', 'manager')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS room_tasks (
    id TEXT PRIMARY KEY,
    room_number TEXT NOT NULL,
    task_type TEXT NOT NULL DEFAULT 'cleaning',
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'pending_review',
    current_handler_role TEXT NOT NULL DEFAULT 'clerk',
    created_by TEXT NOT NULL,
    created_by_name TEXT NOT NULL,
    assigned_to TEXT,
    assigned_to_name TEXT,
    deadline TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    has_cleaning_evidence INTEGER NOT NULL DEFAULT 0,
    has_quality_evidence INTEGER NOT NULL DEFAULT 0,
    has_status_evidence INTEGER NOT NULL DEFAULT 0,
    is_overdue INTEGER NOT NULL DEFAULT 0,
    is_near_due INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TEXT,
    FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('cleaning', 'quality', 'status')),
    file_name TEXT NOT NULL,
    file_url TEXT,
    description TEXT,
    uploaded_by TEXT NOT NULL,
    uploaded_by_name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (task_id) REFERENCES room_tasks(id)
);

CREATE TABLE IF NOT EXISTS task_records (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    action TEXT NOT NULL,
    from_status TEXT,
    to_status TEXT,
    operator_id TEXT NOT NULL,
    operator_name TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    remark TEXT,
    version_after INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (task_id) REFERENCES room_tasks(id)
);

CREATE TABLE IF NOT EXISTS audit_notes (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    content TEXT NOT NULL,
    author_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    author_role TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (task_id) REFERENCES room_tasks(id)
);

CREATE TABLE IF NOT EXISTS exception_reasons (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('missing_evidence', 'overdue', 'status_conflict', 'returned', 'other')),
    reason TEXT NOT NULL,
    operator_id TEXT NOT NULL,
    operator_name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (task_id) REFERENCES room_tasks(id)
);

CREATE INDEX IF NOT EXISTS idx_room_tasks_status ON room_tasks(status);
CREATE INDEX IF NOT EXISTS idx_room_tasks_deadline ON room_tasks(deadline);
CREATE INDEX IF NOT EXISTS idx_room_tasks_role ON room_tasks(current_handler_role);
CREATE INDEX IF NOT EXISTS idx_attachments_task ON attachments(task_id);
CREATE INDEX IF NOT EXISTS idx_task_records_task ON task_records(task_id);
CREATE INDEX IF NOT EXISTS idx_audit_notes_task ON audit_notes(task_id);
CREATE INDEX IF NOT EXISTS idx_exception_reasons_task ON exception_reasons(task_id);
