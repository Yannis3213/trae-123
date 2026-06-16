-- 跨境电商-批量导入后校验补货计划单系统 数据库初始化脚本

PRAGMA foreign_keys = ON;

-- 用户表
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('clerk', 'supervisor', 'reviewer')),
    real_name TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 补货计划单主表
CREATE TABLE IF NOT EXISTS replenishment_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT UNIQUE NOT NULL,
    batch_no TEXT,
    source TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (
        'draft', 'submitted', 'rejected', 'corrected',
        'approved', 'reviewed', 'archived', 'returned'
    )),
    total_amount REAL DEFAULT 0,
    total_quantity INTEGER DEFAULT 0,
    overseas_warehouse TEXT NOT NULL,
    customs_declaration_no TEXT,
    remarks TEXT,
    created_by INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    submitted_at DATETIME,
    approved_at DATETIME,
    reviewed_at DATETIME,
    archived_at DATETIME,
    FOREIGN KEY (created_by) REFERENCES users(id)
);

-- 补货明细表
CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    replenishment_order_id INTEGER NOT NULL,
    sku TEXT NOT NULL,
    product_name TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    amount REAL NOT NULL,
    currency TEXT DEFAULT 'USD',
    origin_country TEXT,
    hs_code TEXT,
    weight_per_unit REAL,
    volume_per_unit REAL,
    remarks TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (replenishment_order_id) REFERENCES replenishment_orders(id) ON DELETE CASCADE
);

-- 海外仓补货信息表
CREATE TABLE IF NOT EXISTS overseas_warehouse_info (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    replenishment_order_id INTEGER UNIQUE NOT NULL,
    warehouse_code TEXT NOT NULL,
    warehouse_name TEXT NOT NULL,
    expected_delivery_date DATE,
    actual_delivery_date DATE,
    logistics_provider TEXT,
    tracking_no TEXT,
    shipping_method TEXT,
    insurance_amount REAL DEFAULT 0,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'shipping', 'delivered', 'exception')),
    exception_reason TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (replenishment_order_id) REFERENCES replenishment_orders(id) ON DELETE CASCADE
);

-- 报关资料表
CREATE TABLE IF NOT EXISTS customs_documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    replenishment_order_id INTEGER UNIQUE NOT NULL,
    declaration_no TEXT,
    declaration_date DATE,
    customs_broker TEXT,
    declaration_type TEXT,
    tax_amount REAL DEFAULT 0,
    duty_amount REAL DEFAULT 0,
    vat_amount REAL DEFAULT 0,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'submitted', 'cleared', 'rejected')),
    documents TEXT,
    rejection_reason TEXT,
    cleared_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (replenishment_order_id) REFERENCES replenishment_orders(id) ON DELETE CASCADE
);

-- 审计轨迹表
CREATE TABLE IF NOT EXISTS audit_trails (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    replenishment_order_id INTEGER NOT NULL,
    operation_type TEXT NOT NULL,
    old_status TEXT,
    new_status TEXT NOT NULL,
    operator_id INTEGER NOT NULL,
    operator_name TEXT NOT NULL,
    evidence TEXT,
    exception_reason TEXT,
    remarks TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (replenishment_order_id) REFERENCES replenishment_orders(id) ON DELETE CASCADE,
    FOREIGN KEY (operator_id) REFERENCES users(id)
);

-- 批量导入记录表
CREATE TABLE IF NOT EXISTS batch_imports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_no TEXT UNIQUE NOT NULL,
    source TEXT NOT NULL,
    file_name TEXT NOT NULL,
    total_count INTEGER DEFAULT 0,
    success_count INTEGER DEFAULT 0,
    failed_count INTEGER DEFAULT 0,
    duplicate_count INTEGER DEFAULT 0,
    imported_by INTEGER NOT NULL,
    imported_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (imported_by) REFERENCES users(id)
);

-- 导入错误记录表
CREATE TABLE IF NOT EXISTS import_errors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_import_id INTEGER NOT NULL,
    row_number INTEGER NOT NULL,
    order_no TEXT,
    error_code TEXT NOT NULL,
    error_message TEXT NOT NULL,
    field_name TEXT,
    field_value TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (batch_import_id) REFERENCES batch_imports(id) ON DELETE CASCADE
);

-- 线下台账表
CREATE TABLE IF NOT EXISTS offline_ledgers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    replenishment_order_id INTEGER NOT NULL,
    batch_no TEXT NOT NULL,
    source TEXT NOT NULL,
    original_data TEXT NOT NULL,
    diff_data TEXT,
    is_duplicate INTEGER DEFAULT 0,
    duplicate_order_no TEXT,
    diff_amount REAL DEFAULT 0,
    diff_quantity INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (replenishment_order_id) REFERENCES replenishment_orders(id) ON DELETE CASCADE
);

-- 附件表
CREATE TABLE IF NOT EXISTS attachments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    replenishment_order_id INTEGER NOT NULL,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    file_type TEXT NOT NULL,
    uploaded_by INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (replenishment_order_id) REFERENCES replenishment_orders(id) ON DELETE CASCADE,
    FOREIGN KEY (uploaded_by) REFERENCES users(id)
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_orders_status ON replenishment_orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_order_no ON replenishment_orders(order_no);
CREATE INDEX IF NOT EXISTS idx_orders_batch_no ON replenishment_orders(batch_no);
CREATE INDEX IF NOT EXISTS idx_orders_created_by ON replenishment_orders(created_by);
CREATE INDEX IF NOT EXISTS idx_audit_orders ON audit_trails(replenishment_order_id);
CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_trails(created_at);
CREATE INDEX IF NOT EXISTS idx_items_order_id ON order_items(replenishment_order_id);
CREATE INDEX IF NOT EXISTS idx_items_sku ON order_items(sku);
CREATE INDEX IF NOT EXISTS idx_batch_imports_no ON batch_imports(batch_no);
CREATE INDEX IF NOT EXISTS idx_import_errors_batch ON import_errors(batch_import_id);

-- 初始化演示账号
-- 密码使用 bcrypt 哈希，这里使用示例值
INSERT OR IGNORE INTO users (username, password_hash, role, real_name) VALUES
('clerk', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewYGyJfHkWVL/5qK', 'clerk', '张登记'),
('supervisor', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewYGyJfHkWVL/5qK', 'supervisor', '李审核'),
('reviewer', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewYGyJfHkWVL/5qK', 'reviewer', '王复核');
