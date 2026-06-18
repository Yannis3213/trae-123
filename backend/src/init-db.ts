import { getDb } from './db.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('clerk', 'supervisor', 'manager')),
    display_name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS rectification_orders (
    id TEXT PRIMARY KEY,
    order_no TEXT NOT NULL UNIQUE,
    project_name TEXT NOT NULL,
    hazard_description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'inspecting', 'completed', 'failed', 'archived')),
    due_date TEXT NOT NULL,
    assignee_id TEXT NOT NULL,
    evidence TEXT DEFAULT '[]',
    correction_note TEXT DEFAULT '',
    exception_reason TEXT DEFAULT '',
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (assignee_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS operation_logs (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    operator_id TEXT NOT NULL,
    operator_name TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    action TEXT NOT NULL,
    from_status TEXT NOT NULL,
    to_status TEXT NOT NULL,
    detail TEXT DEFAULT '',
    exception_reason TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (order_id) REFERENCES rectification_orders(id),
    FOREIGN KEY (operator_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS audit_trails (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    action TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    actor_name TEXT NOT NULL,
    from_status TEXT NOT NULL,
    to_status TEXT NOT NULL,
    remark TEXT DEFAULT '',
    exception_reason TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (order_id) REFERENCES rectification_orders(id)
);

CREATE INDEX IF NOT EXISTS idx_orders_status ON rectification_orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_assignee ON rectification_orders(assignee_id);
CREATE INDEX IF NOT EXISTS idx_orders_due_date ON rectification_orders(due_date);
CREATE INDEX IF NOT EXISTS idx_logs_order_id ON operation_logs(order_id);
CREATE INDEX IF NOT EXISTS idx_trails_order_id ON audit_trails(order_id);
`;

const SEED_USERS = `
INSERT OR IGNORE INTO users (id, username, password_hash, role, display_name) VALUES
    ('u1', 'clerk1', 'clerk123', 'clerk', '张登记'),
    ('u2', 'supervisor1', 'super123', 'supervisor', '李审核'),
    ('u3', 'manager1', 'manager123', 'manager', '王复核');
`;

const SEED_ORDERS = `
INSERT OR IGNORE INTO rectification_orders (id, order_no, project_name, hazard_description, status, due_date, assignee_id, evidence, correction_note, exception_reason, version) VALUES
    ('o1', 'AQZG-2026-001', '城东商业综合体', '脚手架连墙件缺失', 'pending', '2026-06-25', 'u1', '[]', '', '', 1),
    ('o2', 'AQZG-2026-002', '城东商业综合体', '临边防护栏杆松动', 'inspecting', '2026-06-22', 'u1', '["photo1.jpg"]', '已加固处理', '', 2),
    ('o3', 'AQZG-2026-003', '城南住宅项目', '塔吊限位器失灵', 'completed', '2026-06-20', 'u1', '["photo2.jpg","photo3.jpg"]', '已更换限位器', '', 3),
    ('o4', 'AQZG-2026-004', '城南住宅项目', '配电箱未接地', 'failed', '2026-06-18', 'u1', '[]', '', '证据不足，需补充照片', 1),
    ('o5', 'AQZG-2026-005', '城东商业综合体', '深基坑监测点位移超限', 'pending', '2026-06-21', 'u1', '[]', '', '', 1),
    ('o6', 'AQZG-2026-006', '城南住宅项目', '施工电梯门联锁损坏', 'inspecting', '2026-06-23', 'u1', '["elevator1.jpg"]', '已更换联锁装置', '', 2),
    ('o7', 'AQZG-2026-007', '城东商业综合体', '高处作业人员未系安全带', 'pending', '2026-06-19', 'u1', '[]', '', '', 1),
    ('o8', 'AQZG-2026-008', '城南住宅项目', '电缆线随意拖地', 'completed', '2026-06-24', 'u1', '["cable1.jpg","cable2.jpg"]', '已架空敷设', '', 2);
`;

const SEED_LOGS = `
INSERT OR IGNORE INTO operation_logs (id, order_id, operator_id, operator_name, operator_role, action, from_status, to_status, detail, exception_reason, created_at) VALUES
    ('l1', 'o2', 'u1', '张登记', 'clerk', '补正', 'pending', 'pending', '上传证据并填写整改内容', '', '2026-06-18 09:30:00'),
    ('l2', 'o2', 'u2', '李审核', 'supervisor', '办理', 'pending', 'inspecting', '审核通过，推进到核验中', '', '2026-06-19 10:15:00'),
    ('l3', 'o3', 'u1', '张登记', 'clerk', '补正', 'pending', 'pending', '上传限位器更换照片', '', '2026-06-15 14:00:00'),
    ('l4', 'o3', 'u2', '李审核', 'supervisor', '办理', 'pending', 'inspecting', '提交核验', '', '2026-06-16 11:00:00'),
    ('l5', 'o3', 'u2', '李审核', 'supervisor', '复查销项', 'inspecting', 'completed', '复查通过', '', '2026-06-18 16:30:00'),
    ('l6', 'o4', 'u2', '李审核', 'supervisor', '办理驳回', 'pending', 'failed', '证据不足', '证据不足，需补充照片', '2026-06-17 09:00:00');
`;

const SEED_AUDIT = `
INSERT OR IGNORE INTO audit_trails (id, order_id, action, actor_role, actor_name, from_status, to_status, remark, exception_reason, created_at) VALUES
    ('a1', 'o2', '补正', 'clerk', '张登记', 'pending', 'pending', '登记员上传证据并填写整改内容', '', '2026-06-18 09:30:00'),
    ('a2', 'o2', '办理', 'supervisor', '李审核', 'pending', 'inspecting', '审核主管审核通过推进到核验中', '', '2026-06-19 10:15:00'),
    ('a3', 'o3', '补正', 'clerk', '张登记', 'pending', 'pending', '登记员上传限位器更换照片', '', '2026-06-15 14:00:00'),
    ('a4', 'o3', '办理', 'supervisor', '李审核', 'pending', 'inspecting', '审核主管提交核验', '', '2026-06-16 11:00:00'),
    ('a5', 'o3', '复查销项', 'supervisor', '李审核', 'inspecting', 'completed', '复查通过', '', '2026-06-18 16:30:00'),
    ('a6', 'o4', '驳回', 'supervisor', '李审核', 'pending', 'failed', '证据不足，需补充照片', '证据不足，需补充照片', '2026-06-17 09:00:00');
`;

export function initDatabase(): void {
  const db = getDb();
  db.exec(SCHEMA);

  const auditCols = db.prepare("PRAGMA table_info(audit_trails)").all() as { name: string }[];
  if (!auditCols.some(c => c.name === 'exception_reason')) {
    db.exec("ALTER TABLE audit_trails ADD COLUMN exception_reason TEXT DEFAULT ''");
    console.log('迁移完成：audit_trails 新增 exception_reason 列');
  }

  db.exec(SEED_USERS);
  db.exec(SEED_ORDERS);
  db.exec(SEED_LOGS);
  db.exec(SEED_AUDIT);

  console.log('数据库初始化完成');
}

if (process.argv[1]?.endsWith('init-db.ts') || process.argv[1]?.endsWith('init-db.js')) {
  initDatabase();
}
