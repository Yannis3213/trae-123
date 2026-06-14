import Database from 'better-sqlite3';
import { mkdirSync, unlinkSync, existsSync } from 'fs';
import { dirname } from 'path';
import { v4 as uuidv4 } from 'uuid';

const DB_PATH = 'data/app.db';

if (existsSync(DB_PATH)) {
  unlinkSync(DB_PATH);
}

mkdirSync(dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE "check" (
    id TEXT PRIMARY KEY,
    abnormal_trade_id TEXT NOT NULL,
    abnormal_type TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    customer_code TEXT NOT NULL,
    trade_detail TEXT NOT NULL,
    trade_time TEXT NOT NULL,
    abnormal_amount REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_correction' CHECK(status IN ('pending_correction', 'under_review', 'completed')),
    current_handler_id TEXT NOT NULL,
    current_handler_role TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    deadline TEXT NOT NULL,
    check_conclusion TEXT,
    supplementary_materials TEXT,
    submitted_at TEXT,
    submitted_by TEXT,
    review_opinion TEXT,
    review_passed INTEGER,
    reviewed_at TEXT,
    reviewed_by TEXT,
    confirm_opinion TEXT,
    confirm_passed INTEGER,
    confirmed_at TEXT,
    confirmed_by TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE user (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('advisor', 'compliance', 'manager'))
  );

  CREATE TABLE attachment (
    id TEXT PRIMARY KEY,
    check_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    file_path TEXT NOT NULL,
    category TEXT NOT NULL CHECK(category IN ('abnormal_material', 'registration_evidence', 'review_evidence', 'confirm_evidence')),
    uploaded_by TEXT NOT NULL,
    uploaded_at TEXT NOT NULL,
    FOREIGN KEY (check_id) REFERENCES "check"(id) ON DELETE CASCADE
  );

  CREATE TABLE processing_record (
    id TEXT PRIMARY KEY,
    check_id TEXT NOT NULL,
    action TEXT NOT NULL CHECK(action IN ('create', 'submit', 'review_pass', 'review_reject', 'confirm_pass', 'confirm_reject', 'return', 'abnormal_stop')),
    operator_id TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    remark TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (check_id) REFERENCES "check"(id) ON DELETE CASCADE
  );

  CREATE TABLE abnormal_reason (
    id TEXT PRIMARY KEY,
    check_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    category TEXT NOT NULL CHECK(category IN ('missing_material', 'timeout', 'missing_evidence', 'status_conflict', 'version_conflict', 'wrong_role', 'wrong_handler')),
    created_at TEXT NOT NULL,
    FOREIGN KEY (check_id) REFERENCES "check"(id) ON DELETE CASCADE
  );

  CREATE TABLE ledger_batch (
    id TEXT PRIMARY KEY,
    batch_no TEXT NOT NULL UNIQUE,
    source TEXT NOT NULL,
    imported_at TEXT NOT NULL,
    record_count INTEGER NOT NULL,
    conflict_count INTEGER NOT NULL DEFAULT 0,
    difference_count INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE ledger_mapping (
    id TEXT PRIMARY KEY,
    check_id TEXT NOT NULL,
    batch_id TEXT NOT NULL,
    offline_data TEXT NOT NULL,
    difference_note TEXT,
    FOREIGN KEY (check_id) REFERENCES "check"(id) ON DELETE CASCADE,
    FOREIGN KEY (batch_id) REFERENCES ledger_batch(id) ON DELETE CASCADE
  );

  CREATE INDEX idx_check_status ON "check"(status);
  CREATE INDEX idx_check_handler ON "check"(current_handler_id);
  CREATE INDEX idx_check_abnormal_trade ON "check"(abnormal_trade_id);
  CREATE INDEX idx_attachment_check ON attachment(check_id);
  CREATE INDEX idx_record_check ON processing_record(check_id);
  CREATE INDEX idx_reason_check ON abnormal_reason(check_id);
  CREATE INDEX idx_mapping_batch ON ledger_mapping(batch_id);
`);

const now = new Date().toISOString();

const users = [
  { id: uuidv4(), username: 'advisor1', password: 'demo123', name: '张理财', role: 'advisor' },
  { id: uuidv4(), username: 'advisor2', password: 'demo123', name: '李理财', role: 'advisor' },
  { id: uuidv4(), username: 'compliance1', password: 'demo123', name: '王合规', role: 'compliance' },
  { id: uuidv4(), username: 'manager1', password: 'demo123', name: '赵经理', role: 'manager' },
];

const insertUser = db.prepare(
  'INSERT INTO user (id, username, password, name, role) VALUES (?, ?, ?, ?, ?)',
);
for (const u of users) {
  insertUser.run(u.id, u.username, u.password, u.name, u.role);
}

const [advisor1, advisor2, compliance1, manager1] = users;

const checks = [
  {
    id: 'CHK-001', abnormal_trade_id: 'TRD-001', abnormal_type: '大额异常',
    customer_name: '客户A', customer_code: 'C001',
    trade_detail: '单笔交易金额超过阈值500万', trade_time: '2026-06-01T10:30:00Z',
    abnormal_amount: 5000000, status: 'pending_correction',
    current_handler_id: advisor1.id, current_handler_role: 'advisor',
    version: 1, deadline: '2026-07-15',
  },
  {
    id: 'CHK-002', abnormal_trade_id: 'TRD-002', abnormal_type: '频繁交易',
    customer_name: '客户B', customer_code: 'C002',
    trade_detail: '24小时内交易次数超过20次', trade_time: '2026-06-02T14:20:00Z',
    abnormal_amount: 1200000, status: 'pending_correction',
    current_handler_id: advisor1.id, current_handler_role: 'advisor',
    version: 1, deadline: '2026-07-15',
  },
  {
    id: 'CHK-003', abnormal_trade_id: 'TRD-003', abnormal_type: '对倒交易',
    customer_name: '客户C', customer_code: 'C003',
    trade_detail: '同一客户买卖对倒操作', trade_time: '2026-05-20T09:15:00Z',
    abnormal_amount: 8000000, status: 'under_review',
    current_handler_id: compliance1.id, current_handler_role: 'compliance',
    version: 2, deadline: '2026-06-01',
    submitted_at: '2026-05-28T16:00:00Z', submitted_by: advisor1.id,
  },
  {
    id: 'CHK-004', abnormal_trade_id: 'TRD-004', abnormal_type: '大额异常',
    customer_name: '客户D', customer_code: 'C004',
    trade_detail: '单笔交易金额超过阈值300万（已退回一次）', trade_time: '2026-05-25T11:00:00Z',
    abnormal_amount: 3000000, status: 'pending_correction',
    current_handler_id: advisor1.id, current_handler_role: 'advisor',
    version: 2, deadline: '2026-07-15',
    review_opinion: '材料不充分，需要补充', review_passed: 0,
    reviewed_at: '2026-06-01T10:00:00Z', reviewed_by: compliance1.id,
  },
  {
    id: 'CHK-005', abnormal_trade_id: 'TRD-005', abnormal_type: '洗钱嫌疑',
    customer_name: '客户E', customer_code: 'C005',
    trade_detail: '资金来源可疑，疑似洗钱行为', trade_time: '2026-04-15T08:30:00Z',
    abnormal_amount: 15000000, status: 'completed',
    current_handler_id: manager1.id, current_handler_role: 'manager',
    version: 3, deadline: '2026-05-15',
    check_conclusion: '确认存在洗钱嫌疑，上报监管', supplementary_materials: '完整调查报告',
    submitted_at: '2026-04-20T14:00:00Z', submitted_by: advisor1.id,
    review_opinion: '同意上报', review_passed: 1,
    reviewed_at: '2026-04-25T09:00:00Z', reviewed_by: compliance1.id,
    confirm_opinion: '确认上报监管', confirm_passed: 1,
    confirmed_at: '2026-04-28T11:00:00Z', confirmed_by: manager1.id,
  },
  {
    id: 'CHK-006', abnormal_trade_id: 'TRD-006', abnormal_type: '内幕交易',
    customer_name: '客户F', customer_code: 'C006',
    trade_detail: '重大信息发布前大量买入', trade_time: '2026-06-05T13:45:00Z',
    abnormal_amount: 6000000, status: 'under_review',
    current_handler_id: compliance1.id, current_handler_role: 'compliance',
    version: 2, deadline: '2026-07-15',
    submitted_at: '2026-06-10T15:00:00Z', submitted_by: advisor2.id,
  },
  {
    id: 'CHK-007', abnormal_trade_id: 'TRD-007', abnormal_type: '大额异常',
    customer_name: '客户G', customer_code: 'C007',
    trade_detail: '单笔交易金额超过阈值400万', trade_time: '2026-06-08T16:20:00Z',
    abnormal_amount: 4000000, status: 'pending_correction',
    current_handler_id: advisor2.id, current_handler_role: 'advisor',
    version: 1, deadline: '2026-07-15',
  },
  {
    id: 'CHK-008', abnormal_trade_id: 'TRD-008', abnormal_type: '频繁交易',
    customer_name: '客户H', customer_code: 'C008',
    trade_detail: '24小时内交易次数超过15次', trade_time: '2026-06-09T10:10:00Z',
    abnormal_amount: 900000, status: 'pending_correction',
    current_handler_id: advisor2.id, current_handler_role: 'advisor',
    version: 1, deadline: '2026-07-15',
  },
  {
    id: 'CHK-009', abnormal_trade_id: 'TRD-009', abnormal_type: '对倒交易',
    customer_name: '客户I', customer_code: 'C009',
    trade_detail: '关联账户对倒交易（已退回两次）', trade_time: '2026-05-10T07:45:00Z',
    abnormal_amount: 7200000, status: 'pending_correction',
    current_handler_id: advisor2.id, current_handler_role: 'advisor',
    version: 3, deadline: '2026-07-15',
  },
  {
    id: 'CHK-010', abnormal_trade_id: 'TRD-010', abnormal_type: '大额异常',
    customer_name: '客户J', customer_code: 'C010',
    trade_detail: '累计交易金额超过月度阈值', trade_time: '2026-06-10T09:00:00Z',
    abnormal_amount: 2500000, status: 'pending_correction',
    current_handler_id: advisor2.id, current_handler_role: 'advisor',
    version: 1, deadline: '2026-07-15',
  },
];

const insertCheck = db.prepare(`
  INSERT INTO "check" (id, abnormal_trade_id, abnormal_type, customer_name, customer_code,
    trade_detail, trade_time, abnormal_amount, status, current_handler_id, current_handler_role,
    version, deadline, check_conclusion, supplementary_materials, submitted_at, submitted_by,
    review_opinion, review_passed, reviewed_at, reviewed_by,
    confirm_opinion, confirm_passed, confirmed_at, confirmed_by, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

for (const c of checks) {
  insertCheck.run(
    c.id, c.abnormal_trade_id, c.abnormal_type, c.customer_name, c.customer_code,
    c.trade_detail, c.trade_time, c.abnormal_amount, c.status, c.current_handler_id,
    c.current_handler_role, c.version, c.deadline,
    (c as any).check_conclusion || null,
    (c as any).supplementary_materials || null,
    (c as any).submitted_at || null,
    (c as any).submitted_by || null,
    (c as any).review_opinion || null,
    (c as any).review_passed ?? null,
    (c as any).reviewed_at || null,
    (c as any).reviewed_by || null,
    (c as any).confirm_opinion || null,
    (c as any).confirm_passed ?? null,
    (c as any).confirmed_at || null,
    (c as any).confirmed_by || null,
    now, now,
  );
}

const insertRecord = db.prepare(
  'INSERT INTO processing_record (id, check_id, action, operator_id, operator_role, remark, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
);

insertRecord.run(uuidv4(), 'CHK-001', 'create', advisor1.id, 'advisor', '创建核查单', now);

insertRecord.run(uuidv4(), 'CHK-003', 'create', advisor1.id, 'advisor', '创建核查单', '2026-05-20T10:00:00Z');
insertRecord.run(uuidv4(), 'CHK-003', 'submit', advisor1.id, 'advisor', '理财顾问提交核查单', '2026-05-28T16:00:00Z');

insertRecord.run(uuidv4(), 'CHK-004', 'create', advisor1.id, 'advisor', '创建核查单', '2026-05-25T11:30:00Z');
insertRecord.run(uuidv4(), 'CHK-004', 'submit', advisor1.id, 'advisor', '理财顾问提交核查单', '2026-05-28T14:00:00Z');
insertRecord.run(uuidv4(), 'CHK-004', 'review_reject', compliance1.id, 'compliance', '合规审核驳回，退回理财顾问修改', '2026-06-01T10:00:00Z');

insertRecord.run(uuidv4(), 'CHK-005', 'create', advisor1.id, 'advisor', '创建核查单', '2026-04-15T09:00:00Z');
insertRecord.run(uuidv4(), 'CHK-005', 'submit', advisor1.id, 'advisor', '理财顾问提交核查单', '2026-04-20T14:00:00Z');
insertRecord.run(uuidv4(), 'CHK-005', 'review_pass', compliance1.id, 'compliance', '合规审核通过', '2026-04-25T09:00:00Z');
insertRecord.run(uuidv4(), 'CHK-005', 'confirm_pass', manager1.id, 'manager', '经理确认通过', '2026-04-28T11:00:00Z');

insertRecord.run(uuidv4(), 'CHK-006', 'create', advisor2.id, 'advisor', '创建核查单', '2026-06-05T14:00:00Z');
insertRecord.run(uuidv4(), 'CHK-006', 'submit', advisor2.id, 'advisor', '理财顾问提交核查单', '2026-06-10T15:00:00Z');

for (const chkId of ['CHK-007', 'CHK-008', 'CHK-009', 'CHK-010']) {
  insertRecord.run(uuidv4(), chkId, 'create', advisor2.id, 'advisor', '创建核查单', now);
}

const insertAttachment = db.prepare(
  'INSERT INTO attachment (id, check_id, file_name, file_type, file_size, file_path, category, uploaded_by, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
);

insertAttachment.run(uuidv4(), 'CHK-001', '异常交易报告.pdf', 'application/pdf', 102400, '/uploads/CHK-001/abnormal_report.pdf', 'abnormal_material', advisor1.id, now);
insertAttachment.run(uuidv4(), 'CHK-001', '交易登记表.xlsx', 'application/vnd.ms-excel', 51200, '/uploads/CHK-001/registration.xlsx', 'registration_evidence', advisor1.id, now);

insertAttachment.run(uuidv4(), 'CHK-003', '异常交易报告.pdf', 'application/pdf', 204800, '/uploads/CHK-003/abnormal_report.pdf', 'abnormal_material', advisor1.id, '2026-05-21T10:00:00Z');
insertAttachment.run(uuidv4(), 'CHK-003', '交易登记表.xlsx', 'application/vnd.ms-excel', 81920, '/uploads/CHK-003/registration.xlsx', 'registration_evidence', advisor1.id, '2026-05-21T10:05:00Z');

insertAttachment.run(uuidv4(), 'CHK-005', '异常交易调查报告.pdf', 'application/pdf', 307200, '/uploads/CHK-005/abnormal_report.pdf', 'abnormal_material', advisor1.id, '2026-04-16T09:00:00Z');
insertAttachment.run(uuidv4(), 'CHK-005', '交易登记表.xlsx', 'application/vnd.ms-excel', 102400, '/uploads/CHK-005/registration.xlsx', 'registration_evidence', advisor1.id, '2026-04-16T09:05:00Z');
insertAttachment.run(uuidv4(), 'CHK-005', '合规审查意见.pdf', 'application/pdf', 153600, '/uploads/CHK-005/review_opinion.pdf', 'review_evidence', compliance1.id, '2026-04-25T09:00:00Z');
insertAttachment.run(uuidv4(), 'CHK-005', '确认决定书.pdf', 'application/pdf', 128000, '/uploads/CHK-005/confirm_decision.pdf', 'confirm_evidence', manager1.id, '2026-04-28T11:00:00Z');

insertAttachment.run(uuidv4(), 'CHK-006', '异常交易报告.pdf', 'application/pdf', 180000, '/uploads/CHK-006/abnormal_report.pdf', 'abnormal_material', advisor2.id, '2026-06-06T10:00:00Z');
insertAttachment.run(uuidv4(), 'CHK-006', '交易登记表.xlsx', 'application/vnd.ms-excel', 65000, '/uploads/CHK-006/registration.xlsx', 'registration_evidence', advisor2.id, '2026-06-06T10:05:00Z');

const insertReason = db.prepare(
  'INSERT INTO abnormal_reason (id, check_id, reason, category, created_at) VALUES (?, ?, ?, ?, ?)',
);

insertReason.run(uuidv4(), 'CHK-003', '核查单已超过截止日期2026-06-01，当前仍处于审核中', 'timeout', now);

const batch1Id = uuidv4();
const batch2Id = uuidv4();

const insertBatch = db.prepare(
  'INSERT INTO ledger_batch (id, batch_no, source, imported_at, record_count, conflict_count, difference_count) VALUES (?, ?, ?, ?, ?, ?, ?)',
);

insertBatch.run(batch1Id, 'BATCH-2026-001', '柜台系统导出', '2026-06-01T08:00:00Z', 15, 1, 2);
insertBatch.run(batch2Id, 'BATCH-2026-002', '线上交易系统导出', '2026-06-10T08:00:00Z', 8, 0, 1);

const insertMapping = db.prepare(
  'INSERT INTO ledger_mapping (id, check_id, batch_id, offline_data, difference_note) VALUES (?, ?, ?, ?, ?)',
);

insertMapping.run(uuidv4(), 'CHK-001', batch1Id, '{"trade_id":"TRD-001","amount":5000000,"time":"2026-06-01T10:30:00Z"}', null);
insertMapping.run(uuidv4(), 'CHK-003', batch1Id, '{"trade_id":"TRD-003","amount":8000000,"time":"2026-05-20T09:15:00Z"}', '线下金额与线上不一致');
insertMapping.run(uuidv4(), 'CHK-005', batch1Id, '{"trade_id":"TRD-005","amount":15000000,"time":"2026-04-15T08:30:00Z"}', null);
insertMapping.run(uuidv4(), 'CHK-007', batch2Id, '{"trade_id":"TRD-007","amount":4000000,"time":"2026-06-08T16:20:00Z"}', null);
insertMapping.run(uuidv4(), 'CHK-008', batch2Id, '{"trade_id":"TRD-008","amount":900000,"time":"2026-06-09T10:10:00Z"}', '线上系统缺少部分记录');

db.close();

console.log('✅ Seed data inserted successfully!');
console.log(`   Users: ${users.length}`);
console.log(`   Checks: ${checks.length}`);
console.log('   Database: data/app.db');
