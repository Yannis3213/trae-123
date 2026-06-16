-- B2B批发平台-月底集中处理询价单系统 数据库初始化脚本

PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

-- 用户表
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('inquiry_registrar', 'inquiry_supervisor', 'b2b_reviewer')),
    name TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 询价单主表
CREATE TABLE IF NOT EXISTS inquiry_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT UNIQUE NOT NULL,
    supplier_name TEXT NOT NULL,
    product_name TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    total_amount REAL NOT NULL,
    contact_person TEXT,
    contact_phone TEXT,
    remark TEXT,
    status TEXT NOT NULL DEFAULT 'pending_review' CHECK(status IN (
        'pending_review',
        'correction',
        'handling',
        'review',
        'archived',
        'returned'
    )),
    current_role TEXT NOT NULL DEFAULT 'inquiry_registrar' CHECK(current_role IN (
        'inquiry_registrar',
        'inquiry_supervisor',
        'b2b_reviewer'
    )),
    deadline DATETIME NOT NULL,
    created_by INTEGER NOT NULL,
    handled_by INTEGER,
    reviewed_by INTEGER,
    correction_remark TEXT,
    return_reason TEXT,
    evidence_files TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users(id),
    FOREIGN KEY (handled_by) REFERENCES users(id),
    FOREIGN KEY (reviewed_by) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_inquiry_orders_status ON inquiry_orders(status);
CREATE INDEX IF NOT EXISTS idx_inquiry_orders_current_role ON inquiry_orders(current_role);
CREATE INDEX IF NOT EXISTS idx_inquiry_orders_deadline ON inquiry_orders(deadline);

-- 询价单状态历史表
CREATE TABLE IF NOT EXISTS inquiry_status_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    from_status TEXT NOT NULL,
    to_status TEXT NOT NULL,
    operator_id INTEGER NOT NULL,
    operator_role TEXT NOT NULL,
    operator_name TEXT NOT NULL,
    action TEXT NOT NULL,
    remark TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES inquiry_orders(id),
    FOREIGN KEY (operator_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_status_history_order_id ON inquiry_status_history(order_id);

-- 询价单异常表
CREATE TABLE IF NOT EXISTS inquiry_exceptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    exception_type TEXT NOT NULL CHECK(exception_type IN (
        'missing_materials',
        'overdue',
        'returned',
        'concurrent_conflict'
    )),
    description TEXT NOT NULL,
    resolved INTEGER NOT NULL DEFAULT 0,
    resolved_at DATETIME,
    resolver_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES inquiry_orders(id),
    FOREIGN KEY (resolver_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_exceptions_order_id ON inquiry_exceptions(order_id);
CREATE INDEX IF NOT EXISTS idx_exceptions_type ON inquiry_exceptions(exception_type);

-- 审计轨迹表
CREATE TABLE IF NOT EXISTS audit_trails (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    user_role TEXT NOT NULL,
    user_name TEXT NOT NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id INTEGER NOT NULL,
    detail TEXT,
    ip_address TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_trails(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_target ON audit_trails(target_type, target_id);
