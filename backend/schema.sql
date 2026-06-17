CREATE TABLE IF NOT EXISTS batches (
    id TEXT PRIMARY KEY,
    batch_no TEXT NOT NULL UNIQUE,
    import_source TEXT NOT NULL,
    import_time DATETIME NOT NULL,
    operator TEXT NOT NULL,
    total_count INTEGER NOT NULL DEFAULT 0,
    success_count INTEGER NOT NULL DEFAULT 0,
    fail_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'processing',
    remark TEXT
);

CREATE TABLE IF NOT EXISTS process_change_orders (
    id TEXT PRIMARY KEY,
    order_no TEXT NOT NULL UNIQUE,
    batch_id TEXT,
    status TEXT NOT NULL DEFAULT 'pending_review',
    import_source TEXT NOT NULL,
    product_name TEXT NOT NULL,
    product_code TEXT NOT NULL,
    change_type TEXT NOT NULL,
    change_reason TEXT,
    applicant TEXT NOT NULL,
    apply_time DATETIME NOT NULL,
    due_time DATETIME,
    is_overdue INTEGER NOT NULL DEFAULT 0,
    has_missing_materials INTEGER NOT NULL DEFAULT 0,
    has_status_conflict INTEGER NOT NULL DEFAULT 0,
    has_returned_correction INTEGER NOT NULL DEFAULT 0,
    current_handler TEXT,
    previous_handler TEXT,
    previous_opinion TEXT,
    process_change_content TEXT,
    process_change_evidence TEXT,
    process_change_status TEXT DEFAULT 'pending',
    trial_verification_content TEXT,
    trial_verification_evidence TEXT,
    trial_verification_status TEXT DEFAULT 'pending',
    registration_content TEXT,
    registration_evidence TEXT,
    registration_status TEXT DEFAULT 'pending',
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    FOREIGN KEY (batch_id) REFERENCES batches(id)
);

CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_type TEXT,
    file_size INTEGER,
    upload_time DATETIME NOT NULL,
    uploader TEXT NOT NULL,
    stage TEXT NOT NULL,
    FOREIGN KEY (order_id) REFERENCES process_change_orders(id)
);

CREATE TABLE IF NOT EXISTS audit_trails (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    action TEXT NOT NULL,
    operator TEXT NOT NULL,
    operate_time DATETIME NOT NULL,
    from_status TEXT,
    to_status TEXT,
    remark TEXT,
    stage TEXT,
    FOREIGN KEY (order_id) REFERENCES process_change_orders(id)
);

CREATE TABLE IF NOT EXISTS field_differences (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    field_name TEXT NOT NULL,
    online_value TEXT,
    import_value TEXT,
    detected_time DATETIME NOT NULL,
    FOREIGN KEY (order_id) REFERENCES process_change_orders(id)
);

CREATE TABLE IF NOT EXISTS failure_reasons (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    batch_id TEXT,
    reason TEXT NOT NULL,
    detail TEXT,
    stage TEXT NOT NULL,
    created_at DATETIME NOT NULL,
    FOREIGN KEY (order_id) REFERENCES process_change_orders(id),
    FOREIGN KEY (batch_id) REFERENCES batches(id)
);

CREATE TABLE IF NOT EXISTS correction_records (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    stage TEXT NOT NULL,
    correction_content TEXT NOT NULL,
    corrector TEXT NOT NULL,
    correct_time DATETIME NOT NULL,
    remark TEXT,
    FOREIGN KEY (order_id) REFERENCES process_change_orders(id)
);

CREATE INDEX IF NOT EXISTS idx_orders_status ON process_change_orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_batch ON process_change_orders(batch_id);
CREATE INDEX IF NOT EXISTS idx_orders_overdue ON process_change_orders(is_overdue);
CREATE INDEX IF NOT EXISTS idx_audit_order ON audit_trails(order_id);
CREATE INDEX IF NOT EXISTS idx_attach_order ON attachments(order_id);
CREATE INDEX IF NOT EXISTS idx_diff_order ON field_differences(order_id);
