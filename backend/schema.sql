-- 用户表
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    real_name TEXT NOT NULL,
    role TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 换表申请表
CREATE TABLE IF NOT EXISTS meter_replacement_applications (
    id TEXT PRIMARY KEY,
    application_no TEXT UNIQUE NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_address TEXT NOT NULL,
    old_meter_no TEXT NOT NULL,
    new_meter_no TEXT,
    meter_type TEXT NOT NULL,
    replacement_reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_accept',
    priority TEXT NOT NULL DEFAULT 'normal',
    deadline TEXT NOT NULL,
    is_overdue INTEGER NOT NULL DEFAULT 0,
    applicant_id TEXT NOT NULL,
    applicant_name TEXT NOT NULL,
    accepted_by TEXT,
    accepted_at TEXT,
    construction_team TEXT,
    construction_start_at TEXT,
    construction_finish_at TEXT,
    inspector TEXT,
    inspected_at TEXT,
    inspection_result TEXT,
    remark TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 操作记录表
CREATE TABLE IF NOT EXISTS operation_logs (
    id TEXT PRIMARY KEY,
    application_id TEXT NOT NULL,
    operator_id TEXT NOT NULL,
    operator_name TEXT NOT NULL,
    operation_type TEXT NOT NULL,
    batch_id TEXT,
    from_status TEXT,
    to_status TEXT,
    remark TEXT,
    exception_type TEXT,
    exception_category TEXT,
    exception_reason TEXT,
    correction_content TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (application_id) REFERENCES meter_replacement_applications(id)
);

-- 创建批次索引
CREATE INDEX IF NOT EXISTS idx_operations_batch ON operation_logs(batch_id);
CREATE INDEX IF NOT EXISTS idx_operations_exception ON operation_logs(exception_type);

-- 通知表
CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    related_application_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_applications_status ON meter_replacement_applications(status);
CREATE INDEX IF NOT EXISTS idx_applications_deadline ON meter_replacement_applications(deadline);
CREATE INDEX IF NOT EXISTS idx_operations_application ON operation_logs(application_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
