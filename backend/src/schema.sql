-- ============================================================
-- 知识产权代理所-批量导入后校验年费缴纳单系统
-- SQLite Schema
-- ============================================================

PRAGMA foreign_keys = ON;

-- 用户表
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    real_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('registrar', 'supervisor', 'reviewer')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 年费缴纳单表
CREATE TABLE IF NOT EXISTS annual_fee_orders (
    id TEXT PRIMARY KEY,
    order_no TEXT UNIQUE NOT NULL,
    patent_no TEXT NOT NULL,
    patent_name TEXT NOT NULL,
    applicant TEXT NOT NULL,
    fee_year INTEGER NOT NULL,
    fee_amount REAL NOT NULL,
    due_date DATE NOT NULL,
    pay_date DATE,
    pay_amount REAL,
    voucher_no TEXT,
    status TEXT NOT NULL DEFAULT 'pending_signoff' CHECK (status IN ('pending_signoff', 'exception_return', 'signoff_completed')),
    scenario TEXT NOT NULL CHECK (scenario IN ('smooth', 'missing_evidence', 'overdue', 'return_correction', 'status_conflict')),
    evidence_count INTEGER DEFAULT 0,
    created_by TEXT NOT NULL REFERENCES users(id),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    import_batch_id TEXT,
    latest_exception_note TEXT
);

-- 批量导入批次表
CREATE TABLE IF NOT EXISTS import_batches (
    id TEXT PRIMARY KEY,
    batch_no TEXT UNIQUE NOT NULL,
    imported_by TEXT NOT NULL REFERENCES users(id),
    mode TEXT NOT NULL CHECK (mode IN ('add', 'overwrite', 'conflict_check')),
    total_count INTEGER NOT NULL,
    success_count INTEGER DEFAULT 0,
    fail_count INTEGER DEFAULT 0,
    imported_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    retry_of_batch_id TEXT REFERENCES import_batches(id)
);

-- 批量导入明细表
CREATE TABLE IF NOT EXISTS import_batch_items (
    id TEXT PRIMARY KEY,
    batch_id TEXT NOT NULL REFERENCES import_batches(id),
    row_index INTEGER NOT NULL,
    order_no TEXT NOT NULL,
    patent_no TEXT NOT NULL,
    patent_name TEXT NOT NULL,
    result TEXT NOT NULL CHECK (result IN ('success', 'fail', 'conflict')),
    action_taken TEXT CHECK (action_taken IN ('insert', 'update', 'skip', 'conflict')),
    fail_reason TEXT,
    annual_fee_order_id TEXT REFERENCES annual_fee_orders(id),
    is_retry INTEGER DEFAULT 0,
    original_batch_item_id TEXT REFERENCES import_batch_items(id),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 处理轨迹表
CREATE TABLE IF NOT EXISTS processing_traces (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES annual_fee_orders(id),
    operator_id TEXT NOT NULL REFERENCES users(id),
    action TEXT NOT NULL CHECK (action IN ('create', 'import', 'signoff', 'return', 'correct', 'review', 'archive', 'reject')),
    old_status TEXT,
    new_status TEXT,
    opinion TEXT,
    audit_note TEXT,
    handler_name TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 补正记录表
CREATE TABLE IF NOT EXISTS correction_records (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES annual_fee_orders(id),
    trace_id TEXT NOT NULL REFERENCES processing_traces(id),
    correction_reason TEXT NOT NULL,
    correction_deadline DATE NOT NULL,
    corrector_id TEXT REFERENCES users(id),
    corrected_at DATETIME,
    correction_content TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'rejected')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 复核归档表
CREATE TABLE IF NOT EXISTS review_records (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES annual_fee_orders(id),
    trace_id TEXT NOT NULL REFERENCES processing_traces(id),
    reviewer_id TEXT NOT NULL REFERENCES users(id),
    review_opinion TEXT NOT NULL,
    review_result TEXT NOT NULL CHECK (review_result IN ('pass', 'reject', 'archive')),
    archived INTEGER DEFAULT 0,
    archived_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 附件表
CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES annual_fee_orders(id),
    file_name TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    uploader_id TEXT NOT NULL REFERENCES users(id),
    category TEXT NOT NULL CHECK (category IN ('voucher', 'evidence', 'correction', 'review')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 失败原因表
CREATE TABLE IF NOT EXISTS failure_records (
    id TEXT PRIMARY KEY,
    order_id TEXT REFERENCES annual_fee_orders(id),
    batch_item_id TEXT REFERENCES import_batch_items(id),
    failure_type TEXT NOT NULL,
    failure_reason TEXT NOT NULL,
    failure_detail TEXT,
    operator_id TEXT REFERENCES users(id),
    retry_count INTEGER DEFAULT 0,
    last_retry_at DATETIME,
    resolved INTEGER DEFAULT 0,
    resolved_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_orders_status ON annual_fee_orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created_by ON annual_fee_orders(created_by);
CREATE INDEX IF NOT EXISTS idx_orders_scenario ON annual_fee_orders(scenario);
CREATE INDEX IF NOT EXISTS idx_orders_import_batch ON annual_fee_orders(import_batch_id);
CREATE INDEX IF NOT EXISTS idx_traces_order ON processing_traces(order_id);
CREATE INDEX IF NOT EXISTS idx_batch_items_batch ON import_batch_items(batch_id);
CREATE INDEX IF NOT EXISTS idx_corrections_order ON correction_records(order_id);
CREATE INDEX IF NOT EXISTS idx_reviews_order ON review_records(order_id);
CREATE INDEX IF NOT EXISTS idx_attachments_order ON attachments(order_id);
CREATE INDEX IF NOT EXISTS idx_failures_order ON failure_records(order_id);
