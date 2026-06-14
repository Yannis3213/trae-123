-- 线路巡检系统数据库 Schema
-- SQLite 3.x

PRAGMA foreign_keys = ON;

-- 用户表
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    real_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('registrar', 'supervisor', 'reviewer')),
    department TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 线路巡检单主表
CREATE TABLE IF NOT EXISTS inspection_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT UNIQUE NOT NULL,
    line_name TEXT NOT NULL,
    inspection_date DATE NOT NULL,
    inspector TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN (
        'draft',           -- 草稿
        'pending_review',  -- 待审核（登记员提交后
        'reviewing',       -- 审核中（主管办理中
        'pending_confirm', -- 待确认（运营中心确认
        'confirmed',       -- 已确认
        'rejected',        -- 已退回
        'rectifying',      -- 整改中
        'closed'           -- 已归档
    )),
    current_handler TEXT NOT NULL,
    due_date DATE NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    created_by TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    inspection_material_count INTEGER DEFAULT 0,
    exception_count INTEGER DEFAULT 0,
    rectification_evidence_count INTEGER DEFAULT 0,
    exception_deadline DATE,
    rectification_deadline DATE
);

-- 线路巡检记录表
CREATE TABLE IF NOT EXISTS inspection_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES inspection_orders(id) ON DELETE CASCADE,
    record_type TEXT NOT NULL CHECK(record_type IN ('inspection', 'exception', 'rectification')),
    content TEXT NOT NULL,
    location TEXT,
    abnormal_type TEXT,
    abnormal_level TEXT CHECK(abnormal_level IN ('minor', 'major', 'critical')),
    reported_at TIMESTAMP,
    rectification_result TEXT,
    rectified_at TIMESTAMP,
    version INTEGER NOT NULL DEFAULT 1,
    created_by TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 异常原因表
CREATE TABLE IF NOT EXISTS exception_causes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    record_id INTEGER NOT NULL REFERENCES inspection_records(id) ON DELETE CASCADE,
    cause_type TEXT NOT NULL,
    description TEXT NOT NULL,
    created_by TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 整改跟踪表
CREATE TABLE IF NOT EXISTS rectification_trackings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES inspection_orders(id) ON DELETE CASCADE,
    record_id INTEGER NOT NULL REFERENCES inspection_records(id) ON DELETE CASCADE,
    tracking_step TEXT NOT NULL,
    action_description TEXT NOT NULL,
    operator TEXT NOT NULL,
    operate_at TIMESTAMP NOT NULL,
    evidence_required INTEGER DEFAULT 0,
    evidence_provided INTEGER DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'completed', 'rejected')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 附件表
CREATE TABLE IF NOT EXISTS attachments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER REFERENCES inspection_orders(id) ON DELETE CASCADE,
    record_id INTEGER REFERENCES inspection_records(id) ON DELETE CASCADE,
    tracking_id INTEGER REFERENCES rectification_trackings(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    evidence_type TEXT,
    uploaded_by TEXT NOT NULL,
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 处理记录表
CREATE TABLE IF NOT EXISTS processing_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES inspection_orders(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    from_status TEXT,
    to_status TEXT,
    operator TEXT NOT NULL,
    operate_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    remark TEXT,
    version INTEGER NOT NULL
);

-- 审计备注表
CREATE TABLE IF NOT EXISTS audit_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES inspection_orders(id) ON DELETE CASCADE,
    note_type TEXT NOT NULL,
    content TEXT NOT NULL,
    noted_by TEXT NOT NULL,
    noted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_orders_status ON inspection_orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_handler ON inspection_orders(current_handler);
CREATE INDEX IF NOT EXISTS idx_orders_due ON inspection_orders(due_date);
CREATE INDEX IF NOT EXISTS idx_records_order ON inspection_records(order_id);
CREATE INDEX IF NOT EXISTS idx_attachments_order ON attachments(order_id);
CREATE INDEX IF NOT EXISTS idx_processing_order ON processing_records(order_id);
CREATE INDEX IF NOT EXISTS idx_audit_order ON audit_notes(order_id);
