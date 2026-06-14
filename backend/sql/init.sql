CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('planner', 'foreman', 'manager')),
    name TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS inspection_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    equipment_code TEXT NOT NULL,
    equipment_name TEXT NOT NULL,
    priority TEXT NOT NULL CHECK(priority IN ('high', 'medium', 'low')),
    status TEXT NOT NULL DEFAULT 'pending_dispatch' CHECK(status IN ('pending_dispatch', 'processing', 'closed', 'returned')),
    deadline DATETIME NOT NULL,
    responsible_person TEXT NOT NULL,
    current_handler TEXT,
    current_version INTEGER NOT NULL DEFAULT 1,
    created_by TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    abnormal_tags TEXT DEFAULT '[]',
    work_type TEXT NOT NULL DEFAULT 'inspection' CHECK(work_type IN ('inspection', 'repair', 'acceptance'))
);

CREATE TABLE IF NOT EXISTS attachments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    uploaded_by TEXT NOT NULL,
    uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES inspection_orders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS processing_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    order_version INTEGER NOT NULL,
    action TEXT NOT NULL CHECK(action IN ('create', 'dispatch', 'process', 'return', 'review', 'close', 'reopen')),
    status_from TEXT,
    status_to TEXT NOT NULL,
    handler_role TEXT NOT NULL,
    handler_username TEXT NOT NULL,
    handler_name TEXT NOT NULL,
    result TEXT,
    return_reason TEXT,
    correction_reason TEXT,
    audit_remark TEXT,
    evidence_required INTEGER DEFAULT 0,
    has_evidence INTEGER DEFAULT 0,
    abnormal_reason TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES inspection_orders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_remarks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    record_id INTEGER NOT NULL,
    remark TEXT NOT NULL,
    created_by TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES inspection_orders(id) ON DELETE CASCADE,
    FOREIGN KEY (record_id) REFERENCES processing_records(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS abnormal_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    record_id INTEGER,
    abnormal_type TEXT NOT NULL,
    description TEXT NOT NULL,
    evidence_data TEXT,
    detected_by TEXT,
    detected_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    resolved INTEGER DEFAULT 0,
    FOREIGN KEY (order_id) REFERENCES inspection_orders(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_orders_status ON inspection_orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_priority ON inspection_orders(priority);
CREATE INDEX IF NOT EXISTS idx_orders_deadline ON inspection_orders(deadline);
CREATE INDEX IF NOT EXISTS idx_orders_handler ON inspection_orders(current_handler);
CREATE INDEX IF NOT EXISTS idx_records_order ON processing_records(order_id);
CREATE INDEX IF NOT EXISTS idx_attachments_order ON attachments(order_id);

INSERT OR IGNORE INTO users (username, password_hash, role, name) VALUES 
('planner', '$2b$12$vYbDaHNK1vaW.KZ0p6o20.LcoiU9jptXYSajuguYgHuu8sqzkeoMy', 'planner', '张三（生产计划员）'),
('foreman', '$2b$12$vYbDaHNK1vaW.KZ0p6o20.LcoiU9jptXYSajuguYgHuu8sqzkeoMy', 'foreman', '李四（车间主任）'),
('manager', '$2b$12$vYbDaHNK1vaW.KZ0p6o20.LcoiU9jptXYSajuguYgHuu8sqzkeoMy', 'manager', '王五（厂务经理）');

INSERT OR IGNORE INTO inspection_orders (order_no, title, description, equipment_code, equipment_name, priority, status, deadline, responsible_person, current_handler, created_by, abnormal_tags, work_type) VALUES 
('INSP-2026-0601', '冲压机床月度点检', '1号冲压机床常规月度点检，包括传动系统、润滑系统、安全防护装置检查', 'EQ-STAMP-001', '1号冲压机床', 'high', 'pending_dispatch', datetime('now', '+3 days'), '李四', 'planner', 'planner', '[]', 'inspection'),
('INSP-2026-0602', '数控车床故障报修', '2号数控车床主轴异响，需要紧急维修处理', 'EQ-CNC-002', '2号数控车床', 'high', 'processing', datetime('now', '+1 days'), '李四', 'foreman', 'planner', '["主轴故障", "紧急"]', 'repair'),
('INSP-2026-0603', '焊接机器人周检', '焊接机器人焊缝检测精度校准', 'EQ-WELD-003', '1号焊接机器人', 'medium', 'closed', datetime('now', '-5 days'), '李四', 'manager', 'planner', '[]', 'inspection'),
('INSP-2026-0604', ' conveyor belt 维修验收', '生产线传送带更换后验收', 'EQ-CONV-004', 'A线传送带', 'low', 'pending_dispatch', datetime('now', '-2 days'), '李四', 'planner', 'planner', '["逾期", "待验收"]', 'acceptance');

INSERT OR IGNORE INTO processing_records (order_id, order_version, action, status_from, status_to, handler_role, handler_username, handler_name, result, return_reason, correction_reason, audit_remark, evidence_required, has_evidence, abnormal_reason) VALUES 
(1, 1, 'create', NULL, 'pending_dispatch', 'planner', 'planner', '张三（生产计划员）', '创建设备点检单', NULL, NULL, '月底集中处理设备点检单批次1', 0, 1, NULL),
(2, 1, 'create', NULL, 'pending_dispatch', 'planner', 'planner', '张三（生产计划员）', '创建故障报修单', NULL, NULL, '紧急报修，需要24小时内处理', 1, 1, NULL),
(2, 2, 'dispatch', 'pending_dispatch', 'processing', 'planner', 'planner', '张三（生产计划员）', '派发给车间主任处理', NULL, '主轴异响需拆解检查', NULL, 1, 1, NULL),
(3, 1, 'create', NULL, 'pending_dispatch', 'planner', 'planner', '张三（生产计划员）', '创建设备点检单', NULL, NULL, '正常周检', 0, 1, NULL),
(3, 2, 'dispatch', 'pending_dispatch', 'processing', 'planner', 'planner', '张三（生产计划员）', '派发给车间主任处理', NULL, '焊缝精度检测', NULL, 0, 1, NULL),
(3, 3, 'process', 'processing', 'processing', 'foreman', 'foreman', '李四（车间主任）', '检测合格，精度在允许范围内', NULL, NULL, NULL, 1, 1, '焊缝均匀，无异常'),
(3, 4, 'review', 'processing', 'closed', 'manager', 'manager', '王五（厂务经理）', '复核通过', NULL, NULL, '同意关闭', 0, 1, NULL),
(4, 1, 'create', NULL, 'pending_dispatch', 'planner', 'planner', '张三（生产计划员）', '创建维修验收单', NULL, NULL, '传送带更换完成待验收', 1, 0, NULL);

INSERT OR IGNORE INTO abnormal_logs (order_id, abnormal_type, description, detected_by, evidence_data) VALUES 
(2, 'equipment_fault', '主轴运行时异响明显，轴承可能磨损', 'planner', '{"audio_evidence": "spindle_noise.wav", "duration": "30s"}'),
(4, 'timeout', '已超过验收截止时间2天，责任人：李四', 'system', '{"overdue_days": 2, "deadline": "2026-06-13"}');
