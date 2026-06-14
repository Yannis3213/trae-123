CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    real_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('客户经理', '运营主管', '支行行长')),
    branch TEXT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS document_inspections (
    id TEXT PRIMARY KEY,
    doc_no TEXT UNIQUE NOT NULL,
    customer_name TEXT NOT NULL,
    customer_no TEXT NOT NULL,
    doc_type TEXT NOT NULL,
    doc_year INTEGER NOT NULL,
    status TEXT NOT NULL CHECK(status IN (
        '待确认',
        '异常',
        '已复查',
        '待补录',
        '待复核'
    )),
    current_handler TEXT,
    created_by TEXT NOT NULL,
    handler_role TEXT NOT NULL,
    exception_reason TEXT,
    next_action TEXT,
    overdue_flag INTEGER DEFAULT 0,
    missing_docs TEXT,
    evidence_ids TEXT,
    remark TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    deadline DATETIME,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users(id),
    FOREIGN KEY (current_handler) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    doc_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_type TEXT,
    evidence_type TEXT,
    uploader_id TEXT NOT NULL,
    uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (doc_id) REFERENCES document_inspections(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    doc_id TEXT,
    operator_id TEXT NOT NULL,
    action TEXT NOT NULL,
    from_status TEXT,
    to_status TEXT,
    remark TEXT,
    exception_reason TEXT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS offline_ledgers (
    id TEXT PRIMARY KEY,
    doc_id TEXT,
    batch_no TEXT NOT NULL,
    source TEXT NOT NULL,
    content TEXT NOT NULL,
    diff_info TEXT,
    operator_id TEXT NOT NULL,
    imported_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS batch_imports (
    id TEXT PRIMARY KEY,
    batch_no TEXT UNIQUE NOT NULL,
    total_count INTEGER NOT NULL DEFAULT 0,
    success_count INTEGER NOT NULL DEFAULT 0,
    fail_count INTEGER NOT NULL DEFAULT 0,
    operator_id TEXT NOT NULL,
    source TEXT,
    detail TEXT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS batch_process_records (
    id TEXT PRIMARY KEY,
    batch_no TEXT UNIQUE NOT NULL,
    action TEXT NOT NULL,
    total_count INTEGER NOT NULL DEFAULT 0,
    success_count INTEGER NOT NULL DEFAULT 0,
    fail_count INTEGER NOT NULL DEFAULT 0,
    operator_id TEXT NOT NULL,
    remark TEXT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS batch_process_items (
    id TEXT PRIMARY KEY,
    batch_id TEXT NOT NULL,
    doc_id TEXT NOT NULL,
    doc_no TEXT NOT NULL,
    action TEXT,
    target_status TEXT,
    target_display_status TEXT,
    version INTEGER,
    evidence_ids TEXT,
    audit_remark TEXT,
    retry_of_item_id TEXT,
    retry_seq INTEGER NOT NULL DEFAULT 0,
    success INTEGER NOT NULL DEFAULT 0,
    reason TEXT,
    retry_count INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (batch_id) REFERENCES batch_process_records(id) ON DELETE CASCADE
);

-- 为已存在的旧表补列（SQLite 列不存在时 ALTER TABLE ADD COLUMN 也安全）
ALTER TABLE batch_process_items ADD COLUMN action TEXT;
ALTER TABLE batch_process_items ADD COLUMN target_status TEXT;
ALTER TABLE batch_process_items ADD COLUMN target_display_status TEXT;
ALTER TABLE batch_process_items ADD COLUMN version INTEGER;
ALTER TABLE batch_process_items ADD COLUMN evidence_ids TEXT;
ALTER TABLE batch_process_items ADD COLUMN audit_remark TEXT;
ALTER TABLE batch_process_items ADD COLUMN retry_of_item_id TEXT;
ALTER TABLE batch_process_items ADD COLUMN retry_seq INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_batch_items_batch ON batch_process_items(batch_id);
CREATE INDEX IF NOT EXISTS idx_batch_items_doc ON batch_process_items(doc_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_offline_ledgers_batch_doc ON offline_ledgers(batch_no, doc_id);

CREATE INDEX IF NOT EXISTS idx_docs_status ON document_inspections(status);
CREATE INDEX IF NOT EXISTS idx_docs_handler ON document_inspections(current_handler);
CREATE INDEX IF NOT EXISTS idx_audit_doc ON audit_logs(doc_id);
CREATE INDEX IF NOT EXISTS idx_attachments_doc ON attachments(doc_id);
