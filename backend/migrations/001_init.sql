CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('consultant', 'leader', 'admin')),
    display_name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS service_tickets (
    id TEXT PRIMARY KEY,
    ticket_no TEXT UNIQUE NOT NULL,
    customer_name TEXT NOT NULL,
    customer_contact TEXT NOT NULL,
    service_type TEXT NOT NULL,
    priority TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    description TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('registered', 'processing', 'verified', 'returned', 'archived', 'conflict')),
    evidence TEXT,
    exception_reason TEXT,
    assigned_to TEXT REFERENCES users(id),
    created_by TEXT REFERENCES users(id),
    reviewed_by TEXT REFERENCES users(id),
    registered_at TEXT NOT NULL DEFAULT (datetime('now')),
    processed_at TEXT,
    verified_at TEXT,
    archived_at TEXT,
    due_at TEXT NOT NULL,
    retry_count INTEGER NOT NULL DEFAULT 0,
    last_retry_at TEXT
);

CREATE TABLE IF NOT EXISTS audit_trails (
    id TEXT PRIMARY KEY,
    ticket_id TEXT NOT NULL REFERENCES service_tickets(id) ON DELETE CASCADE,
    action TEXT NOT NULL CHECK (action IN ('register', 'process', 'verify', 'return', 'archive', 'correct', 'retry', 'import', 'conflict', 'update_status')),
    old_status TEXT,
    new_status TEXT,
    operator_id TEXT REFERENCES users(id),
    operator_name TEXT NOT NULL,
    remark TEXT,
    evidence TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS batch_imports (
    id TEXT PRIMARY KEY,
    batch_no TEXT UNIQUE NOT NULL,
    file_name TEXT NOT NULL,
    total_count INTEGER NOT NULL DEFAULT 0,
    success_count INTEGER NOT NULL DEFAULT 0,
    new_count INTEGER NOT NULL DEFAULT 0,
    overwrite_count INTEGER NOT NULL DEFAULT 0,
    conflict_count INTEGER NOT NULL DEFAULT 0,
    fail_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL CHECK (status IN ('pending', 'processing', 'partial', 'completed', 'failed')),
    imported_by TEXT REFERENCES users(id),
    imported_at TEXT NOT NULL DEFAULT (datetime('now')),
    error_log TEXT
);

CREATE TABLE IF NOT EXISTS batch_import_items (
    id TEXT PRIMARY KEY,
    batch_id TEXT NOT NULL REFERENCES batch_imports(id) ON DELETE CASCADE,
    ticket_no TEXT NOT NULL,
    row_index INTEGER NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('new', 'overwrite', 'conflict', 'fail')),
    status TEXT NOT NULL CHECK (status IN ('pending', 'success', 'failed', 'retried')),
    ticket_id TEXT REFERENCES service_tickets(id),
    error_message TEXT,
    retry_count INTEGER NOT NULL DEFAULT 0,
    last_retry_at TEXT,
    raw_data TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_tickets_status ON service_tickets(status);
CREATE INDEX IF NOT EXISTS idx_tickets_assigned ON service_tickets(assigned_to);
CREATE INDEX IF NOT EXISTS idx_tickets_due ON service_tickets(due_at);
CREATE INDEX IF NOT EXISTS idx_audit_ticket ON audit_trails(ticket_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_trails(created_at);
CREATE INDEX IF NOT EXISTS idx_batch_items_batch ON batch_import_items(batch_id);
CREATE INDEX IF NOT EXISTS idx_batch_items_status ON batch_import_items(status);
