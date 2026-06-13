-- 幼儿园-月底集中处理接送记录系统 数据库初始化脚本

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    real_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('registrar', 'auditor_supervisor', 'kindergarten_principal')),
    kindergarten_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS kindergartens (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    address TEXT,
    phone TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS children (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    gender TEXT CHECK (gender IN ('男', '女')),
    birthday TEXT,
    class TEXT NOT NULL,
    kindergarten_id TEXT NOT NULL,
    head_teacher TEXT,
    health_teacher TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (kindergarten_id) REFERENCES kindergartens(id)
);

CREATE TABLE IF NOT EXISTS authorized_persons (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    relationship TEXT NOT NULL,
    phone TEXT NOT NULL,
    id_card TEXT,
    photo_url TEXT,
    child_id TEXT NOT NULL,
    is_primary INTEGER DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (child_id) REFERENCES children(id)
);

CREATE TABLE IF NOT EXISTS pickup_records (
    id TEXT PRIMARY KEY,
    record_no TEXT UNIQUE NOT NULL,
    child_id TEXT NOT NULL,
    kindergarten_id TEXT NOT NULL,
    pickup_date TEXT NOT NULL,
    pickup_type TEXT NOT NULL CHECK (pickup_type IN ('入园', '离园')),
    authorized_person_id TEXT,
    actual_pickup_person TEXT,
    actual_pickup_phone TEXT,
    actual_pickup_relationship TEXT,
    authorization_evidence TEXT,
    pickup_time TEXT,
    confirm_time TEXT,
    status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN (
        'pending_review',
        'review_passed',
        'returned_for_correction',
        'abnormal_leave_trace',
        'synced',
        'archived',
        'overdue'
    )),
    current_handler_role TEXT,
    current_handler_id TEXT,
    deadline TEXT,
    head_teacher_record TEXT,
    health_teacher_record TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (child_id) REFERENCES children(id),
    FOREIGN KEY (kindergarten_id) REFERENCES kindergartens(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_pickup_status ON pickup_records(status);
CREATE INDEX IF NOT EXISTS idx_pickup_date ON pickup_records(pickup_date);
CREATE INDEX IF NOT EXISTS idx_pickup_kindergarten ON pickup_records(kindergarten_id);
CREATE INDEX IF NOT EXISTS idx_pickup_handler ON pickup_records(current_handler_id, status);
CREATE INDEX IF NOT EXISTS idx_pickup_deadline ON pickup_records(deadline);

CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    pickup_record_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_type TEXT,
    file_size INTEGER,
    file_url TEXT NOT NULL,
    uploaded_by TEXT NOT NULL,
    upload_time TEXT NOT NULL DEFAULT (datetime('now')),
    category TEXT CHECK (category IN ('authorization', 'evidence', 'id_card', 'other')),
    FOREIGN KEY (pickup_record_id) REFERENCES pickup_records(id),
    FOREIGN KEY (uploaded_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS processing_records (
    id TEXT PRIMARY KEY,
    pickup_record_id TEXT NOT NULL,
    action TEXT NOT NULL CHECK (action IN (
        'create',
        'submit',
        'review_pass',
        'return_correction',
        'resubmit',
        'confirm_departure',
        'abnormal_trace',
        'sync',
        'archive',
        'overdue_push'
    )),
    from_status TEXT,
    to_status TEXT NOT NULL,
    handler_id TEXT NOT NULL,
    handler_role TEXT NOT NULL,
    handler_name TEXT NOT NULL,
    processing_time TEXT NOT NULL DEFAULT (datetime('now')),
    opinion TEXT NOT NULL,
    evidence_required TEXT,
    evidence_provided TEXT,
    version_before INTEGER,
    version_after INTEGER NOT NULL,
    FOREIGN KEY (pickup_record_id) REFERENCES pickup_records(id),
    FOREIGN KEY (handler_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_processing_record ON processing_records(pickup_record_id);
CREATE INDEX IF NOT EXISTS idx_processing_time ON processing_records(processing_time);

CREATE TABLE IF NOT EXISTS audit_remarks (
    id TEXT PRIMARY KEY,
    pickup_record_id TEXT NOT NULL,
    remark TEXT NOT NULL,
    remark_type TEXT CHECK (remark_type IN ('system', 'manual')),
    created_by TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (pickup_record_id) REFERENCES pickup_records(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS abnormal_reasons (
    id TEXT PRIMARY KEY,
    pickup_record_id TEXT NOT NULL,
    reason_type TEXT NOT NULL CHECK (reason_type IN (
        'unauthorized_person',
        'missing_materials',
        'information_mismatch',
        'time_anomaly',
        'no_departure_confirm',
        'other'
    )),
    description TEXT NOT NULL,
    reported_by TEXT NOT NULL,
    reported_time TEXT NOT NULL DEFAULT (datetime('now')),
    resolved INTEGER DEFAULT 0,
    resolved_by TEXT,
    resolved_time TEXT,
    resolution_note TEXT,
    FOREIGN KEY (pickup_record_id) REFERENCES pickup_records(id),
    FOREIGN KEY (reported_by) REFERENCES users(id),
    FOREIGN KEY (resolved_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS batch_operations (
    id TEXT PRIMARY KEY,
    batch_no TEXT UNIQUE NOT NULL,
    operation_type TEXT NOT NULL,
    total_count INTEGER NOT NULL,
    success_count INTEGER NOT NULL DEFAULT 0,
    fail_count INTEGER NOT NULL DEFAULT 0,
    operator_id TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS batch_results (
    id TEXT PRIMARY KEY,
    batch_operation_id TEXT NOT NULL,
    pickup_record_id TEXT NOT NULL,
    record_no TEXT NOT NULL,
    success INTEGER NOT NULL,
    reason TEXT,
    FOREIGN KEY (batch_operation_id) REFERENCES batch_operations(id),
    FOREIGN KEY (pickup_record_id) REFERENCES pickup_records(id)
);
