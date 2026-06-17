-- 跨境电商-批量导入后校验补货计划单系统 数据库初始化脚本

PRAGMA foreign_keys = ON;

-- ============================================
-- 1. 用户表
-- ============================================
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('clerk', 'supervisor', 'reviewer')),
    real_name TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 2. 补货计划单主表
-- 状态口径统一: draft -> submitted -> approved -> reviewed -> archived
--               submitted -> returned -> corrected -> submitted (重新提交)
-- ============================================
CREATE TABLE IF NOT EXISTS replenishment_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT UNIQUE NOT NULL,
    batch_no TEXT,
    source TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (
        'draft', 'submitted', 'returned', 'corrected',
        'approved', 'reviewed', 'archived'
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
    returned_at DATETIME,
    corrected_at DATETIME,
    approved_at DATETIME,
    reviewed_at DATETIME,
    archived_at DATETIME,
    FOREIGN KEY (created_by) REFERENCES users(id)
);

-- ============================================
-- 3. 补货明细表
-- ============================================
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

-- ============================================
-- 4. 海外仓补货信息表
-- ============================================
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

-- ============================================
-- 5. 报关资料表
-- ============================================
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

-- ============================================
-- 6. 审计轨迹表
-- ============================================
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

-- ============================================
-- 7. 批量导入记录表
-- ============================================
CREATE TABLE IF NOT EXISTS batch_imports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_no TEXT UNIQUE NOT NULL,
    source TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_size INTEGER DEFAULT 0,
    total_count INTEGER DEFAULT 0,
    success_count INTEGER DEFAULT 0,
    failed_count INTEGER DEFAULT 0,
    duplicate_count INTEGER DEFAULT 0,
    imported_by INTEGER NOT NULL,
    imported_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (imported_by) REFERENCES users(id)
);

-- ============================================
-- 8. 导入错误记录表
-- ============================================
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

-- ============================================
-- 9. 线下台账表
-- ============================================
CREATE TABLE IF NOT EXISTS offline_ledgers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    replenishment_order_id INTEGER NOT NULL,
    batch_no TEXT NOT NULL,
    source TEXT NOT NULL,
    original_data TEXT NOT NULL,
    current_data TEXT,
    diff_data TEXT,
    is_duplicate INTEGER DEFAULT 0,
    duplicate_order_no TEXT,
    diff_amount REAL DEFAULT 0,
    diff_quantity INTEGER DEFAULT 0,
    version INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (replenishment_order_id) REFERENCES replenishment_orders(id) ON DELETE CASCADE
);

-- ============================================
-- 10. 附件表
-- ============================================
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

-- ============================================
-- 索引
-- ============================================
CREATE INDEX IF NOT EXISTS idx_orders_status ON replenishment_orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_order_no ON replenishment_orders(order_no);
CREATE INDEX IF NOT EXISTS idx_orders_batch_no ON replenishment_orders(batch_no);
CREATE INDEX IF NOT EXISTS idx_orders_created_by ON replenishment_orders(created_by);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON replenishment_orders(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_orders ON audit_trails(replenishment_order_id);
CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_trails(created_at);
CREATE INDEX IF NOT EXISTS idx_items_order_id ON order_items(replenishment_order_id);
CREATE INDEX IF NOT EXISTS idx_items_sku ON order_items(sku);
CREATE INDEX IF NOT EXISTS idx_batch_imports_no ON batch_imports(batch_no);
CREATE INDEX IF NOT EXISTS idx_batch_imports_created_at ON batch_imports(imported_at);
CREATE INDEX IF NOT EXISTS idx_import_errors_batch ON import_errors(batch_import_id);
CREATE INDEX IF NOT EXISTS idx_offline_ledgers_order ON offline_ledgers(replenishment_order_id);
CREATE INDEX IF NOT EXISTS idx_offline_ledgers_batch ON offline_ledgers(batch_no);
CREATE INDEX IF NOT EXISTS idx_attachments_order ON attachments(replenishment_order_id);

-- ============================================
-- 初始化演示账号
-- ============================================
INSERT OR IGNORE INTO users (id, username, password_hash, role, real_name) VALUES
(1, 'clerk', '$2b$12$9xFc/x7CSK7c5ayGf4zCke.mx5U/s0B0wqdz.Ybwe/uTZWN8MECv6', 'clerk', '张登记'),
(2, 'supervisor', '$2b$12$Oq3cqQdq45NUj/KpaSF/oOryvkoM/Oi0lBfRMP9OS9VC/G9c0mAZK', 'supervisor', '李审核'),
(3, 'reviewer', '$2b$12$qNmEk6n4IaFsqZopo0RX2OUGE10T8diZ1JT97svoJzmspk8BJr3py', 'reviewer', '王复核');

-- ============================================
-- 演示数据 - 补货计划单
-- ============================================
INSERT OR IGNORE INTO replenishment_orders 
(id, order_no, batch_no, source, status, total_amount, total_quantity, 
 overseas_warehouse, customs_declaration_no, remarks, created_by, 
 created_at, submitted_at, returned_at, corrected_at, approved_at, reviewed_at, archived_at)
VALUES
(1, 'RP202606010001', 'BATCH20260601001', 'ERP系统导入', 'draft', 1599.50, 50,
 '美国洛杉矶仓', 'CUS20260601001', '首批测试订单', 1,
 '2026-06-01 10:00:00', NULL, NULL, NULL, NULL, NULL, NULL),

(2, 'RP202606020002', 'BATCH20260602001', '线下台账', 'submitted', 2899.00, 120,
 '美国洛杉矶仓', 'CUS20260602002', '夏季促销补货', 1,
 '2026-06-02 14:30:00', '2026-06-02 15:00:00', NULL, NULL, NULL, NULL, NULL),

(3, 'RP202606030003', 'BATCH20260603001', 'ERP系统导入', 'returned', 999.00, 30,
 '美国洛杉矶仓', 'CUS20260603003', '数量待确认', 1,
 '2026-06-03 09:00:00', '2026-06-03 10:00:00', '2026-06-03 14:00:00', NULL, NULL, NULL, NULL),

(4, 'RP202606040004', 'BATCH20260604001', '线下台账', 'corrected', 1299.00, 45,
 '英国伦敦仓', 'CUS20260604004', '欧洲站补货', 1,
 '2026-06-04 11:00:00', '2026-06-04 12:00:00', '2026-06-04 13:00:00', '2026-06-04 15:00:00', NULL, NULL, NULL),

(5, 'RP202606050005', 'BATCH20260605001', 'ERP系统导入', 'approved', 4599.00, 200,
 '美国洛杉矶仓', 'CUS20260605005', '大促备货', 1,
 '2026-06-05 08:00:00', '2026-06-05 09:00:00', NULL, NULL, '2026-06-05 14:00:00', NULL, NULL),

(6, 'RP202606060006', 'BATCH20260606001', '线下台账', 'reviewed', 3299.00, 150,
 '德国法兰克福仓', 'CUS20260606006', '欧洲仓补货', 1,
 '2026-06-06 10:00:00', '2026-06-06 11:00:00', NULL, NULL, '2026-06-06 15:00:00', '2026-06-06 16:00:00', NULL),

(7, 'RP202606070007', 'BATCH20260607001', 'ERP系统导入', 'archived', 2199.00, 80,
 '美国洛杉矶仓', 'CUS20260607007', '常规补货订单', 1,
 '2026-06-07 09:00:00', '2026-06-07 10:00:00', NULL, NULL, '2026-06-07 14:00:00', '2026-06-07 15:00:00', '2026-06-07 16:00:00');

-- ============================================
-- 演示数据 - 补货明细
-- ============================================
INSERT OR IGNORE INTO order_items 
(id, replenishment_order_id, sku, product_name, quantity, unit_price, amount, 
 currency, origin_country, hs_code, weight_per_unit, remarks)
VALUES
-- 订单1: draft
(1, 1, 'SKU-A001', '蓝牙耳机 Pro', 30, 29.99, 899.70, 'USD', '中国', '85183000', 0.15, '黑色款'),
(2, 1, 'SKU-A002', '蓝牙耳机 Lite', 20, 34.99, 699.80, 'USD', '中国', '85183000', 0.12, '白色款'),

-- 订单2: submitted
(3, 2, 'SKU-B001', '智能手表 S1', 50, 19.99, 999.50, 'USD', '中国', '91021100', 0.08, '黑色'),
(4, 2, 'SKU-B002', '智能手表 S2', 40, 29.99, 1199.60, 'USD', '中国', '91021100', 0.10, '银色'),
(5, 2, 'SKU-B003', '智能手表带', 30, 23.33, 699.90, 'USD', '中国', '91029100', 0.02, '硅胶材质'),

-- 订单3: returned
(6, 3, 'SKU-C001', '手机壳', 30, 9.99, 299.70, 'USD', '中国', '39269090', 0.05, '透明款'),
(7, 3, 'SKU-C002', '手机支架', 0, 23.31, 699.30, 'USD', '中国', '83024100', 0.20, '折叠款'),

-- 订单4: corrected
(8, 4, 'SKU-D001', '无线充电器', 25, 19.99, 499.75, 'USD', '中国', '85044099', 0.10, '15W快充'),
(9, 4, 'SKU-D002', '数据线', 20, 39.96, 799.25, 'USD', '中国', '85444210', 0.03, 'Type-C 1米'),

-- 订单5: approved
(10, 5, 'SKU-E001', '蓝牙音箱 Mini', 80, 24.99, 1999.20, 'USD', '中国', '85182100', 0.25, '便携款'),
(11, 5, 'SKU-E002', '蓝牙音箱 Pro', 60, 39.99, 2399.40, 'USD', '中国', '85182200', 0.50, '桌面款'),
(12, 5, 'SKU-E003', '音箱支架', 60, 3.33, 200.40, 'USD', '中国', '83024900', 0.15, '金属款'),

-- 订单6: reviewed
(13, 6, 'SKU-F001', '键盘 机械', 50, 49.99, 2499.50, 'USD', '中国', '84716060', 0.80, '青轴'),
(14, 6, 'SKU-F002', '鼠标 无线', 100, 7.99, 799.00, 'USD', '中国', '84716070', 0.10, '人体工学'),

-- 订单7: archived
(15, 7, 'SKU-G001', 'USB-C 扩展坞', 30, 39.99, 1199.70, 'USD', '中国', '85444290', 0.20, '7合1'),
(16, 7, 'SKU-G002', 'HDMI 转接线', 50, 19.99, 999.50, 'USD', '中国', '85444210', 0.08, '2米');

-- ============================================
-- 演示数据 - 海外仓信息
-- ============================================
INSERT OR IGNORE INTO overseas_warehouse_info 
(id, replenishment_order_id, warehouse_code, warehouse_name, 
 expected_delivery_date, logistics_provider, shipping_method, insurance_amount, status)
VALUES
(1, 2, 'WH-LAX-01', '洛杉矶仓', '2026-06-15', 'DHL', '空运', 100.00, 'shipping'),
(2, 3, 'WH-LAX-01', '洛杉矶仓', '2026-06-20', 'UPS', '空运', 50.00, 'pending'),
(3, 5, 'WH-LAX-01', '洛杉矶仓', '2026-06-18', 'DHL', '空运', 200.00, 'delivered'),
(4, 6, 'WH-FRA-01', '法兰克福仓', '2026-06-25', 'DHL', '空运', 150.00, 'shipping'),
(5, 7, 'WH-LAX-01', '洛杉矶仓', '2026-06-10', 'DHL', '空运', 100.00, 'delivered');

-- ============================================
-- 演示数据 - 报关资料
-- ============================================
INSERT OR IGNORE INTO customs_documents 
(id, replenishment_order_id, declaration_no, customs_broker, 
 declaration_type, tax_amount, duty_amount, vat_amount, status, documents)
VALUES
(1, 2, 'DECL20260602002', '环球报关行', '一般贸易', 150.00, 80.00, 70.00, 'submitted', '商业发票、装箱单、合同'),
(2, 5, 'DECL20260605005', '环球报关行', '一般贸易', 280.00, 150.00, 130.00, 'cleared', '商业发票、装箱单、合同、原产地证'),
(3, 6, 'DECL20260606006', '欧华报关行', '一般贸易', 200.00, 100.00, 100.00, 'cleared', '商业发票、装箱单、合同'),
(4, 7, 'DECL20260607007', '环球报关行', '一般贸易', 120.00, 60.00, 60.00, 'cleared', '商业发票、装箱单、合同');

-- ============================================
-- 演示数据 - 审计轨迹
-- ============================================
INSERT OR IGNORE INTO audit_trails 
(id, replenishment_order_id, operation_type, old_status, new_status, 
 operator_id, operator_name, evidence, exception_reason, remarks)
VALUES
-- 订单1: draft
(1, 1, 'create', NULL, 'draft', 1, '张登记', NULL, NULL, '创建补货计划单'),
(2, 1, 'batch_import', NULL, 'draft', 1, '张登记', NULL, NULL, '批量导入创建'),

-- 订单2: submitted
(3, 2, 'create', NULL, 'draft', 1, '张登记', NULL, NULL, '创建补货计划单'),
(4, 2, 'submit', 'draft', 'submitted', 1, '张登记', 'ERP系统数据', NULL, '提交审核'),

-- 订单3: returned
(5, 3, 'create', NULL, 'draft', 1, '张登记', NULL, NULL, '创建补货计划单'),
(6, 3, 'submit', 'draft', 'submitted', 1, '张登记', '线下台账', NULL, '提交审核'),
(7, 3, 'return', 'submitted', 'returned', 2, '李审核', NULL, '数量字段存在异常，SKU-C002数量为0', '请确认数量后重新提交'),

-- 订单4: corrected
(8, 4, 'create', NULL, 'draft', 1, '张登记', NULL, NULL, '创建补货计划单'),
(9, 4, 'submit', 'draft', 'submitted', 1, '张登记', '线下台账', NULL, '提交审核'),
(10, 4, 'return', 'submitted', 'returned', 2, '李审核', NULL, '价格计算有误', '请核对单价'),
(11, 4, 'correct', 'returned', 'corrected', 1, '张登记', '已修正价格', NULL, '价格已修正，等待重审'),

-- 订单5: approved
(12, 5, 'create', NULL, 'draft', 1, '张登记', NULL, NULL, '创建补货计划单'),
(13, 5, 'submit', 'draft', 'submitted', 1, '张登记', 'ERP系统数据', NULL, '提交审核'),
(14, 5, 'approve', 'submitted', 'approved', 2, '李审核', '核对无误', NULL, '审核通过'),

-- 订单6: reviewed
(15, 6, 'create', NULL, 'draft', 1, '张登记', NULL, NULL, '创建补货计划单'),
(16, 6, 'submit', 'draft', 'submitted', 1, '张登记', '线下台账', NULL, '提交审核'),
(17, 6, 'approve', 'submitted', 'approved', 2, '李审核', '数据一致', NULL, '审核通过'),
(18, 6, 'review', 'approved', 'reviewed', 3, '王复核', '复核无误', NULL, '复核通过'),

-- 订单7: archived
(19, 7, 'create', NULL, 'draft', 1, '张登记', NULL, NULL, '创建补货计划单'),
(20, 7, 'submit', 'draft', 'submitted', 1, '张登记', 'ERP系统数据', NULL, '提交审核'),
(21, 7, 'approve', 'submitted', 'approved', 2, '李审核', '信息正确', NULL, '审核通过'),
(22, 7, 'review', 'approved', 'reviewed', 3, '王复核', '复核一致', NULL, '复核通过'),
(23, 7, 'archive', 'reviewed', 'archived', 3, '王复核', NULL, NULL, '流程完成，已归档');

-- ============================================
-- 演示数据 - 批量导入记录
-- ============================================
INSERT OR IGNORE INTO batch_imports 
(id, batch_no, source, file_name, total_count, success_count, failed_count, duplicate_count, imported_by)
VALUES
(1, 'BATCH20260601001', 'ERP系统导入', 'replenishment_20260601.csv', 3, 2, 1, 0, 1),
(2, 'BATCH20260602001', '线下台账', 'replenishment_20260602.xlsx', 5, 4, 1, 0, 1),
(3, 'BATCH20260605001', 'ERP系统导入', 'replenishment_20260605.csv', 4, 3, 0, 1, 1);

-- ============================================
-- 演示数据 - 导入错误
-- ============================================
INSERT OR IGNORE INTO import_errors 
(id, batch_import_id, row_number, order_no, error_code, error_message, field_name, field_value)
VALUES
(1, 1, 3, 'RP20260601003', '4002', '必填字段[单价]缺失', '单价', ''),
(2, 2, 4, 'RP20260602004', '4002', '数量必须大于0', '数量', '0'),
(3, 3, 2, 'RP20260605002', '4003', '补货计划单号已存在，已自动拦截', '补货计划单号', 'RP202606050005');

-- ============================================
-- 演示数据 - 线下台账
-- ============================================
INSERT OR IGNORE INTO offline_ledgers 
(id, replenishment_order_id, batch_no, source, original_data, current_data, diff_data, is_duplicate, duplicate_order_no, diff_amount, diff_quantity, version)
VALUES
(1, 1, 'BATCH20260601001', 'ERP系统导入', 
 '{"order_no":"RP202606010001","source":"ERP系统导入","overseas_warehouse":"美国洛杉矶仓","items":[{"sku":"SKU-A001","quantity":30,"unit_price":29.99},{"sku":"SKU-A002","quantity":20,"unit_price":34.99}]}',
 NULL, NULL, 0, NULL, 0, 0, 1),
(2, 4, 'BATCH20260604001', '线下台账', 
 '{"order_no":"RP202606040004","source":"线下台账","overseas_warehouse":"英国伦敦仓","items":[{"sku":"SKU-D001","quantity":20,"unit_price":19.99},{"sku":"SKU-D002","quantity":15,"unit_price":39.96}]}',
 '{"order_no":"RP202606040004","source":"线下台账","overseas_warehouse":"英国伦敦仓","items":[{"sku":"SKU-D001","quantity":25,"unit_price":19.99},{"sku":"SKU-D002","quantity":20,"unit_price":39.96}]}',
 '{"items":[{"sku":"SKU-D001","old_qty":20,"new_qty":25,"diff_qty":5},{"sku":"SKU-D002","old_qty":15,"new_qty":20,"diff_qty":5}]}',
 0, NULL, 299.80, 10, 2),
(3, 5, 'BATCH20260605001', 'ERP系统导入', 
 '{"order_no":"RP202606050005","source":"ERP系统导入","overseas_warehouse":"美国洛杉矶仓","items":[{"sku":"SKU-E001","quantity":80,"unit_price":24.99},{"sku":"SKU-E002","quantity":60,"unit_price":39.99}]}',
 NULL, NULL, 0, NULL, 0, 0, 1),
(4, 7, 'BATCH20260607001', 'ERP系统导入', 
 '{"order_no":"RP202606070007","source":"ERP系统导入","overseas_warehouse":"美国洛杉矶仓","items":[{"sku":"SKU-G001","quantity":30,"unit_price":39.99},{"sku":"SKU-G002","quantity":50,"unit_price":19.99}]}',
 NULL, NULL, 0, NULL, 0, 0, 1),
(5, 3, 'BATCH20260603001', 'ERP系统导入', 
 '{"order_no":"RP202606030003","source":"ERP系统导入","overseas_warehouse":"美国洛杉矶仓","items":[{"sku":"SKU-C001","quantity":30,"unit_price":9.99},{"sku":"SKU-C002","quantity":30,"unit_price":23.31}]}',
 NULL, NULL, 0, NULL, 0, 0, 1),
(6, 6, 'BATCH20260606001', '线下台账', 
 '{"order_no":"RP202606060006","source":"线下台账","overseas_warehouse":"德国法兰克福仓","items":[{"sku":"SKU-F001","quantity":50,"unit_price":49.99},{"sku":"SKU-F002","quantity":100,"unit_price":7.99}]}',
 NULL, NULL, 0, NULL, 0, 0, 1),
(7, 5, 'BATCH20260605001', 'ERP系统导入', 
 '{"order_no":"RP20260605002","source":"ERP系统导入","overseas_warehouse":"美国洛杉矶仓","items":[{"sku":"SKU-E003","quantity":60,"unit_price":3.33}]}',
 NULL, NULL, 1, 'RP202606050005', 0, 0, 1),
(8, 2, 'BATCH20260602001', '线下台账', 
 '{"order_no":"RP202606020002","source":"线下台账","overseas_warehouse":"美国洛杉矶仓","items":[{"sku":"SKU-B001","quantity":50,"unit_price":19.99},{"sku":"SKU-B002","quantity":40,"unit_price":29.99},{"sku":"SKU-B003","quantity":30,"unit_price":23.33}]}',
 NULL, NULL, 0, NULL, 0, 0, 1);
