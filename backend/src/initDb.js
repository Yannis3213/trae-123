import { db, dbReady } from './db.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dayjs from 'dayjs';

await dbReady;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

console.log('正在初始化数据库...');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('nurse', 'doctor', 'director')),
    department TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS batches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_no TEXT UNIQUE NOT NULL,
    source TEXT NOT NULL,
    import_user TEXT NOT NULL,
    import_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    total_count INTEGER DEFAULT 0,
    success_count INTEGER DEFAULT 0,
    fail_count INTEGER DEFAULT 0,
    remark TEXT
  );

  CREATE TABLE IF NOT EXISTS sign_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_no TEXT UNIQUE NOT NULL,
    batch_id INTEGER,
    resident_name TEXT NOT NULL,
    id_card TEXT NOT NULL,
    phone TEXT,
    address TEXT,
    age INTEGER,
    gender TEXT CHECK (gender IN ('男', '女')),
    doctor_id INTEGER,
    doctor_name TEXT,
    sign_type TEXT NOT NULL,
    sign_package TEXT NOT NULL,
    start_date DATE,
    end_date DATE,
    status TEXT NOT NULL CHECK (status IN ('pending_submit', 'returned', 'resubmitted', 'doctor_processing', 'doctor_approved', 'director_reviewing', 'director_approved', 'rejected', 'completed', 'overdue')),
    queue_status TEXT NOT NULL CHECK (queue_status IN ('nurse', 'doctor', 'director', 'done', 'abnormal')),
    current_handler_role TEXT,
    current_handler_id INTEGER,
    submit_time DATETIME,
    doctor_process_time DATETIME,
    director_review_time DATETIME,
    complete_time DATETIME,
    overdue_time DATETIME,
    is_overdue INTEGER DEFAULT 0,
    has_evidence_conflict INTEGER DEFAULT 0,
    conflict_detail TEXT,
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    update_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (batch_id) REFERENCES batches(id)
  );

  CREATE TABLE IF NOT EXISTS evidences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    evidence_type TEXT NOT NULL CHECK (evidence_type IN ('sign', 'service_plan', 'fulfillment')),
    status TEXT NOT NULL CHECK (status IN ('missing', 'uploaded', 'verified', 'rejected', 'conflict')),
    file_name TEXT,
    file_path TEXT,
    uploaded_by INTEGER,
    uploaded_time DATETIME,
    verified_by INTEGER,
    verified_time DATETIME,
    verified_result TEXT,
    remark TEXT,
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    update_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES sign_orders(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS operation_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    operation_type TEXT NOT NULL CHECK (operation_type IN ('create', 'submit', 'return', 'resubmit', 'doctor_process', 'doctor_approve', 'doctor_reject', 'director_review', 'director_approve', 'director_reject', 'evidence_upload', 'evidence_verify', 'correct', 'abnormal', 'complete', 'unauthorized_access')),
    operator_role TEXT NOT NULL,
    operator_id INTEGER,
    operator_name TEXT,
    content TEXT,
    correction_content TEXT,
    reject_reason TEXT,
    abnormal_reason TEXT,
    before_status TEXT,
    after_status TEXT,
    -- 越权审计专用字段
    unauthorized_type TEXT,
    denied_resource TEXT,
    process_stage TEXT,
    target_role TEXT,
    target_handler TEXT,
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES sign_orders(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS offline_ledgers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    batch_id INTEGER,
    batch_no TEXT,
    source TEXT NOT NULL,
    original_content TEXT,
    diff_content TEXT,
    is_duplicate INTEGER DEFAULT 0,
    duplicate_order_no TEXT,
    is_intercepted INTEGER DEFAULT 0,
    intercept_reason TEXT,
    ledger_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    created_by TEXT,
    FOREIGN KEY (order_id) REFERENCES sign_orders(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS exceptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    exception_type TEXT NOT NULL CHECK (exception_type IN ('missing_evidence', 'overdue', 'return_correction', 'status_conflict', 'duplicate', 'data_inconsistency')),
    severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
    description TEXT,
    status TEXT NOT NULL CHECK (status IN ('open', 'processing', 'resolved', 'closed')),
    handler_role TEXT,
    handler_id INTEGER,
    resolution TEXT,
    create_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    resolve_time DATETIME,
    FOREIGN KEY (order_id) REFERENCES sign_orders(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_sign_orders_status ON sign_orders(status);
  CREATE INDEX IF NOT EXISTS idx_sign_orders_queue ON sign_orders(queue_status);
  CREATE INDEX IF NOT EXISTS idx_sign_orders_batch ON sign_orders(batch_id);
  CREATE INDEX IF NOT EXISTS idx_evidences_order ON evidences(order_id);
  CREATE INDEX IF NOT EXISTS idx_evidences_type ON evidences(evidence_type);
  CREATE INDEX IF NOT EXISTS idx_logs_order ON operation_logs(order_id);
  CREATE INDEX IF NOT EXISTS idx_exceptions_order ON exceptions(order_id);
`);

console.log('表结构创建完成，开始插入演示数据...');

const userStmt = db.prepare(`INSERT OR IGNORE INTO users (username, password, name, role, department) VALUES (?, ?, ?, ?, ?)`);
const users = [
  ['nurse01', '123456', '导诊护士-王芳', 'nurse', '导诊台'],
  ['nurse02', '123456', '导诊护士-李静', 'nurse', '导诊台'],
  ['doctor01', '123456', '全科医生-张伟', 'doctor', '全科医学科'],
  ['doctor02', '123456', '全科医生-刘敏', 'doctor', '全科医学科'],
  ['director01', '123456', '医务科主任-陈刚', 'director', '医务科'],
];
users.forEach(u => userStmt.run(...u));
console.log('用户数据插入完成');

const now = dayjs();

const batchStmt = db.prepare(`INSERT OR IGNORE INTO batches (batch_no, source, import_user, import_time, total_count, success_count, fail_count, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
const batches = [
  ['BATCH2026061001', '线下手工录入', 'nurse01', now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss'), 8, 7, 1, '6月上旬门诊签约批次'],
  ['BATCH2026061201', '社区网格导入', 'nurse02', now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss'), 6, 5, 1, '幸福里社区网格批量导入'],
  ['BATCH2026061401', '家庭病床导出', 'nurse01', now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), 4, 4, 0, '家庭病床服务联动签约'],
];
batches.forEach(b => batchStmt.run(...b));
console.log('批次数据插入完成');

const orderStmt = db.prepare(`INSERT OR IGNORE INTO sign_orders (
  order_no, batch_id, resident_name, id_card, phone, address, age, gender,
  doctor_id, doctor_name, sign_type, sign_package, start_date, end_date,
  status, queue_status, current_handler_role, current_handler_id,
  submit_time, doctor_process_time, director_review_time, complete_time,
  overdue_time, is_overdue, has_evidence_conflict, conflict_detail
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

const orders = [
  ['QD20260610001', 1, '赵建国', '310101195503124521', '13800138001', '幸福里小区12号302室', 71, '男', 3, '张伟', '家庭医生签约', '基础包+高血压包', '2026-06-10', '2027-06-09',
   'pending_submit', 'nurse', 'nurse', 1, null, null, null, null, null, 0, 0, null],
  ['QD20260610002', 1, '孙桂兰', '310101196008156732', '13900139002', '幸福里小区5号501室', 66, '女', 3, '张伟', '家庭医生签约', '基础包+糖尿病包', '2026-06-10', '2027-06-09',
   'returned', 'nurse', 'nurse', 1, now.subtract(6, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, null, 0, 0, null],
  ['QD20260610003', 1, '周志强', '310101194811223344', '13700137003', '阳光家园8号102室', 78, '男', 3, '张伟', '家庭医生签约', '高端家庭医生包', '2026-06-10', '2027-06-09',
   'resubmitted', 'doctor', 'doctor', 3, now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, null, 0, 0, null],
  ['QD20260610004', 1, '吴秀英', '310101197205098877', '13600136004', '阳光家园15号203室', 54, '女', 3, '张伟', '家庭医生签约', '基础包+妇科专项', '2026-06-10', '2027-06-09',
   'doctor_approved', 'director', 'director', 5, now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss'), now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, 0, 0, null],
  ['QD20260610005', 1, '郑海涛', '310101198807135566', '13500135005', '春风路168弄6号801室', 38, '男', 4, '刘敏', '家庭医生签约', '中青年健康管理包', '2026-06-10', '2027-06-09',
   'pending_submit', 'nurse', 'nurse', 1, null, null, null, null, null, 0, 1, '签约日期与服务计划起始日不一致'],
  ['QD20260610006', 1, '陈美玲', '310101195203287788', '13400134006', '春风路88弄3号402室', 74, '女', 3, '张伟', '家庭医生签约', '基础包+慢病综合包', '2026-06-10', '2027-06-09',
   'overdue', 'abnormal', null, null, now.subtract(8, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'), 1, 0, null],
  ['QD20260610007', 1, '黄国华', '310101196509179900', '13300133007', '和悦小区22号601室', 61, '男', 4, '刘敏', '家庭医生签约', '基础包', '2026-06-10', '2027-06-09',
   'director_approved', 'done', null, null, now.subtract(6, 'day').format('YYYY-MM-DD HH:mm:ss'), now.subtract(4, 'day').format('YYYY-MM-DD HH:mm:ss'), now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'), now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'), null, 0, 0, null],
  ['QD20260612001', 2, '林德昌', '310101194112051122', '13200132008', '幸福里小区18号101室', 85, '男', 3, '张伟', '家庭医生签约', '居家养老+基础包', '2026-06-12', '2027-06-11',
   'pending_submit', 'nurse', 'nurse', 1, null, null, null, null, null, 0, 0, null],
  ['QD20260612002', 2, '徐慧敏', '310101196806243344', '13100131009', '幸福里小区7号204室', 58, '女', 4, '刘敏', '家庭医生签约', '基础包+中医调理', '2026-06-12', '2027-06-11',
   'resubmitted', 'doctor', 'doctor', 4, now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, null, 0, 0, null],
  ['QD20260612003', 2, '何文斌', '310101197908195566', '13000130010', '阳光家园3号305室', 47, '男', 3, '张伟', '家庭医生签约', '家庭健康包(3人)', '2026-06-12', '2027-06-11',
   'returned', 'nurse', 'nurse', 1, now.subtract(4, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, null, 0, 0, null],
  ['QD20260612004', 2, '马丽华', '310101195602117788', '15900159011', '阳光家园11号503室', 70, '女', 4, '刘敏', '家庭医生签约', '基础包+心脑血管', '2026-06-12', '2027-06-11',
   'doctor_approved', 'director', 'director', 5, now.subtract(4, 'day').format('YYYY-MM-DD HH:mm:ss'), now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, 0, 0, null],
  ['QD20260612005', 2, '高志远', '310101197304158899', '15800158012', '春风路200弄12号701室', 53, '男', 3, '张伟', '家庭医生签约', '高端家庭医生包', '2026-06-12', '2027-06-11',
   'pending_submit', 'nurse', 'nurse', 1, null, null, null, null, null, 0, 0, null],
  ['QD20260614001', 3, '韩秀珍', '310101194509081234', '15700157013', '和悦小区5号103室(家庭病床)', 81, '女', 4, '刘敏', '家庭医生签约+病床', '居家病床+慢病综合包', '2026-06-14', '2027-06-13',
   'pending_submit', 'nurse', 'nurse', 1, null, null, null, null, null, 0, 0, null],
  ['QD20260614002', 3, '曹国栋', '310101195107165678', '15600156014', '和悦小区18号302室(家庭病床)', 75, '男', 3, '张伟', '家庭医生签约+病床', '居家病床+康复包', '2026-06-14', '2027-06-13',
   'director_approved', 'done', null, null, now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), now.subtract(6, 'hour').format('YYYY-MM-DD HH:mm:ss'), now.subtract(6, 'hour').format('YYYY-MM-DD HH:mm:ss'), null, 0, 0, null],
  ['QD20260614003', 3, '谢凤英', '310101194912239012', '15500155015', '和悦小区9号201室(家庭病床)', 77, '女', 4, '刘敏', '家庭医生签约+病床', '居家病床+护理包', '2026-06-14', '2027-06-13',
   'returned', 'nurse', 'nurse', 1, now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, null, 0, 0, null],
  ['QD20260614004', 3, '邓伟民', '310101196303073456', '15400154016', '和悦小区25号404室', 63, '男', 3, '张伟', '家庭医生签约', '基础包+肿瘤康复', '2026-06-14', '2027-06-13',
   'doctor_approved', 'director', 'director', 5, now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, 0, 1, '履约确认签名与签约笔迹不一致'],
];
orders.forEach(o => orderStmt.run(...o));
console.log('签约服务单数据插入完成');

const evidenceStmt = db.prepare(`INSERT OR IGNORE INTO evidences (
  order_id, evidence_type, status, file_name, file_path,
  uploaded_by, uploaded_time, verified_by, verified_time, verified_result, remark
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

const evidences = [
  [1, 'sign', 'uploaded', '签约表_赵建国.pdf', '/uploads/sign/QD20260610001_sign.pdf', 1, now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, '扫描件已上传'],
  [1, 'service_plan', 'uploaded', '服务计划_赵建国.pdf', '/uploads/service_plan/QD20260610001_plan.pdf', 1, now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, ''],
  [1, 'fulfillment', 'missing', null, null, null, null, null, null, null, '待首次履约后上传'],
  [2, 'sign', 'verified', '签约表_孙桂兰.pdf', '/uploads/sign/QD20260610002_sign.pdf', 1, now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss'), 3, now.subtract(6, 'day').format('YYYY-MM-DD HH:mm:ss'), 'reject', '签约日期空白'],
  [2, 'service_plan', 'rejected', '服务计划_孙桂兰.pdf', '/uploads/service_plan/QD20260610002_plan.pdf', 1, now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss'), 3, now.subtract(6, 'day').format('YYYY-MM-DD HH:mm:ss'), 'reject', '服务频次与套餐不匹配'],
  [2, 'fulfillment', 'missing', null, null, null, null, null, null, null, ''],
  [3, 'sign', 'verified', '签约表_周志强.pdf', '/uploads/sign/QD20260610003_sign.pdf', 1, now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss'), 3, now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), 'pass', '补正后通过'],
  [3, 'service_plan', 'verified', '服务计划_周志强.pdf', '/uploads/service_plan/QD20260610003_plan.pdf', 1, now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), 3, now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), 'pass', ''],
  [3, 'fulfillment', 'uploaded', '履约确认_周志强(第1次).pdf', '/uploads/fulfillment/QD20260610003_1.pdf', 3, now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, '首次上门履约'],
  [4, 'sign', 'verified', '签约表_吴秀英.pdf', '/uploads/sign/QD20260610004_sign.pdf', 1, now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss'), 3, now.subtract(4, 'day').format('YYYY-MM-DD HH:mm:ss'), 'pass', ''],
  [4, 'service_plan', 'verified', '服务计划_吴秀英.pdf', '/uploads/service_plan/QD20260610004_plan.pdf', 1, now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss'), 3, now.subtract(4, 'day').format('YYYY-MM-DD HH:mm:ss'), 'pass', ''],
  [4, 'fulfillment', 'verified', '履约确认_吴秀英.pdf', '/uploads/fulfillment/QD20260610004.pdf', 3, now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), 5, now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), 'pass', ''],
  [5, 'sign', 'uploaded', '签约表_郑海涛.pdf', '/uploads/sign/QD20260610005_sign.pdf', 1, now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, '签约日期:2026-06-10'],
  [5, 'service_plan', 'uploaded', '服务计划_郑海涛.pdf', '/uploads/service_plan/QD20260610005_plan.pdf', 1, now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, '计划起始日:2026-06-15(存在冲突)'],
  [5, 'fulfillment', 'missing', null, null, null, null, null, null, null, ''],
  [6, 'sign', 'uploaded', '签约表_陈美玲.pdf', '/uploads/sign/QD20260610006_sign.pdf', 1, now.subtract(9, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, '提交后已超过7个工作日未处理'],
  [6, 'service_plan', 'missing', null, null, null, null, null, null, null, '始终未上传'],
  [6, 'fulfillment', 'missing', null, null, null, null, null, null, null, ''],
  [7, 'sign', 'verified', '签约表_黄国华.pdf', '/uploads/sign/QD20260610007_sign.pdf', 1, now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss'), 3, now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss'), 'pass', ''],
  [7, 'service_plan', 'verified', '服务计划_黄国华.pdf', '/uploads/service_plan/QD20260610007_plan.pdf', 1, now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss'), 3, now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss'), 'pass', ''],
  [7, 'fulfillment', 'verified', '履约确认_黄国华.pdf', '/uploads/fulfillment/QD20260610007.pdf', 3, now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), 5, now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'), 'pass', '全部通过'],
  [8, 'sign', 'uploaded', '签约表_林德昌.pdf', '/uploads/sign/QD20260612001_sign.pdf', 1, now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, ''],
  [8, 'service_plan', 'missing', null, null, null, null, null, null, null, '缺少证据：服务计划未上传'],
  [8, 'fulfillment', 'missing', null, null, null, null, null, null, null, ''],
  [9, 'sign', 'verified', '签约表_徐慧敏.pdf', '/uploads/sign/QD20260612002_sign.pdf', 1, now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss'), 4, now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), 'pass', ''],
  [9, 'service_plan', 'verified', '服务计划_徐慧敏.pdf', '/uploads/service_plan/QD20260612002_plan.pdf', 1, now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), 4, now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'), 'pass', '退回补正后重新上传'],
  [9, 'fulfillment', 'uploaded', '履约确认_徐慧敏.pdf', '/uploads/fulfillment/QD20260612002.pdf', 4, now.subtract(12, 'hour').format('YYYY-MM-DD HH:mm:ss'), null, null, null, ''],
  [10, 'sign', 'rejected', '签约表_何文斌.pdf', '/uploads/sign/QD20260612003_sign.pdf', 1, now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss'), 4, now.subtract(4, 'day').format('YYYY-MM-DD HH:mm:ss'), 'reject', '身份证号与签约人不一致'],
  [10, 'service_plan', 'rejected', '服务计划_何文斌.pdf', '/uploads/service_plan/QD20260612003_plan.pdf', 1, now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss'), 4, now.subtract(4, 'day').format('YYYY-MM-DD HH:mm:ss'), 'reject', '家庭人数与套餐不符'],
  [10, 'fulfillment', 'missing', null, null, null, null, null, null, null, ''],
  [11, 'sign', 'verified', '签约表_马丽华.pdf', '/uploads/sign/QD20260612004_sign.pdf', 1, now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss'), 4, now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), 'pass', ''],
  [11, 'service_plan', 'verified', '服务计划_马丽华.pdf', '/uploads/service_plan/QD20260612004_plan.pdf', 1, now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss'), 4, now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), 'pass', ''],
  [11, 'fulfillment', 'verified', '履约确认_马丽华.pdf', '/uploads/fulfillment/QD20260612004.pdf', 4, now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), 5, now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'), 'pass', ''],
  [12, 'sign', 'uploaded', '签约表_高志远.pdf', '/uploads/sign/QD20260612005_sign.pdf', 1, now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, ''],
  [12, 'service_plan', 'uploaded', '服务计划_高志远.pdf', '/uploads/service_plan/QD20260612005_plan.pdf', 1, now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, ''],
  [12, 'fulfillment', 'missing', null, null, null, null, null, null, null, ''],
  [13, 'sign', 'uploaded', '签约表_韩秀珍.pdf', '/uploads/sign/QD20260614001_sign.pdf', 1, now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, ''],
  [13, 'service_plan', 'uploaded', '服务计划_韩秀珍.pdf', '/uploads/service_plan/QD20260614001_plan.pdf', 1, now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), null, null, null, ''],
  [13, 'fulfillment', 'missing', null, null, null, null, null, null, null, '待居家病床首次巡诊后生成'],
  [14, 'sign', 'verified', '签约表_曹国栋.pdf', '/uploads/sign/QD20260614002_sign.pdf', 1, now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), 3, now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), 'pass', ''],
  [14, 'service_plan', 'verified', '服务计划_曹国栋.pdf', '/uploads/service_plan/QD20260614002_plan.pdf', 1, now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), 3, now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), 'pass', ''],
  [14, 'fulfillment', 'verified', '履约确认_曹国栋.pdf', '/uploads/fulfillment/QD20260614002.pdf', 3, now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'), 5, now.subtract(6, 'hour').format('YYYY-MM-DD HH:mm:ss'), 'pass', ''],
  [15, 'sign', 'rejected', '签约表_谢凤英.pdf', '/uploads/sign/QD20260614003_sign.pdf', 1, now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), 4, now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), 'reject', '家属代签未提供授权书'],
  [15, 'service_plan', 'rejected', '服务计划_谢凤英.pdf', '/uploads/service_plan/QD20260614003_plan.pdf', 1, now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), 4, now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), 'reject', '护理频次与病床等级不符'],
  [15, 'fulfillment', 'missing', null, null, null, null, null, null, null, ''],
  [16, 'sign', 'verified', '签约表_邓伟民.pdf', '/uploads/sign/QD20260614004_sign.pdf', 1, now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), 3, now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), 'pass', ''],
  [16, 'service_plan', 'verified', '服务计划_邓伟民.pdf', '/uploads/service_plan/QD20260614004_plan.pdf', 1, now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), 3, now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), 'pass', ''],
  [16, 'fulfillment', 'conflict', '履约确认_邓伟民.pdf', '/uploads/fulfillment/QD20260614004.pdf', 3, now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'), 3, now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'), 'pending', '签约笔迹与履约确认签名不一致，待比对'],
];
evidences.forEach(e => evidenceStmt.run(...e));
console.log('证据数据插入完成');

const logStmt = db.prepare(`INSERT OR IGNORE INTO operation_logs (
  order_id, operation_type, operator_role, operator_id, operator_name,
  content, correction_content, reject_reason, abnormal_reason,
  before_status, after_status, create_time
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

const logs = [
  [1, 'create', 'nurse', 1, '导诊护士-王芳', '录入签约服务单', null, null, null, null, 'pending_submit', now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [2, 'create', 'nurse', 1, '导诊护士-王芳', '录入签约服务单', null, null, null, null, 'pending_submit', now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [2, 'submit', 'nurse', 1, '导诊护士-王芳', '导诊护士提交', null, null, null, 'pending_submit', 'doctor_processing', now.subtract(6, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [2, 'doctor_reject', 'doctor', 3, '全科医生-张伟', '全科医生退回', null, '签约日期空白；服务频次与套餐不匹配', null, 'doctor_processing', 'returned', now.subtract(6, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [2, 'correct', 'nurse', 1, '导诊护士-王芳', '护士补正操作', '补签签约日期；调整服务频次为每月4次', null, null, 'returned', 'returned', now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [3, 'create', 'nurse', 1, '导诊护士-王芳', '录入签约服务单', null, null, null, null, 'pending_submit', now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [3, 'submit', 'nurse', 1, '导诊护士-王芳', '导诊护士提交', null, null, null, 'pending_submit', 'doctor_processing', now.subtract(6, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [3, 'doctor_reject', 'doctor', 3, '全科医生-张伟', '全科医生退回', null, '签约人未签字；服务计划医生栏空白', null, 'doctor_processing', 'returned', now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [3, 'correct', 'nurse', 1, '导诊护士-王芳', '护士补正', '联系居民补签签字；医生补充签名', null, null, 'returned', 'returned', now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [3, 'resubmit', 'nurse', 1, '导诊护士-王芳', '重新提交', null, null, null, 'returned', 'resubmitted', now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [4, 'create', 'nurse', 1, '导诊护士-王芳', '录入签约服务单', null, null, null, null, 'pending_submit', now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [4, 'submit', 'nurse', 1, '导诊护士-王芳', '导诊护士提交', null, null, null, 'pending_submit', 'doctor_processing', now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [4, 'doctor_approve', 'doctor', 3, '全科医生-张伟', '全科医生审核通过', null, null, null, 'doctor_processing', 'doctor_approved', now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [5, 'create', 'nurse', 1, '导诊护士-王芳', '录入签约服务单(状态冲突)', null, null, null, null, 'pending_submit', now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [5, 'abnormal', 'nurse', 1, '导诊护士-王芳', '数据校验发现状态冲突', null, null, '签约日期(6/10)与服务计划起始日(6/15)不一致', 'pending_submit', 'pending_submit', now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [6, 'create', 'nurse', 1, '导诊护士-王芳', '录入签约服务单', null, null, null, null, 'pending_submit', now.subtract(9, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [6, 'submit', 'nurse', 1, '导诊护士-王芳', '导诊护士提交', null, null, null, 'pending_submit', 'doctor_processing', now.subtract(8, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [6, 'abnormal', 'system', null, '系统', '逾期标记', null, null, '超过7个工作日全科医生未处理，系统自动标记逾期', 'doctor_processing', 'overdue', now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [7, 'create', 'nurse', 1, '导诊护士-王芳', '录入签约服务单', null, null, null, null, 'pending_submit', now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [7, 'submit', 'nurse', 1, '导诊护士-王芳', '导诊护士提交', null, null, null, 'pending_submit', 'doctor_processing', now.subtract(6, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [7, 'doctor_approve', 'doctor', 3, '全科医生-张伟', '全科医生审核通过', null, null, null, 'doctor_processing', 'doctor_approved', now.subtract(4, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [7, 'director_review', 'director', 5, '医务科主任-陈刚', '医务科主任复核', null, null, null, 'doctor_approved', 'director_reviewing', now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [7, 'director_approve', 'director', 5, '医务科主任-陈刚', '医务科主任通过', null, null, null, 'director_reviewing', 'director_approved', now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [7, 'complete', 'system', null, '系统', '流程完成自动标记', null, null, null, 'director_approved', 'completed', now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [8, 'create', 'nurse', 1, '导诊护士-王芳', '社区网格导入创建', null, null, null, null, 'pending_submit', now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [9, 'create', 'nurse', 1, '导诊护士-王芳', '社区网格导入创建', null, null, null, null, 'pending_submit', now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [9, 'submit', 'nurse', 1, '导诊护士-王芳', '初次提交', null, null, null, 'pending_submit', 'doctor_processing', now.subtract(4, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [9, 'doctor_reject', 'doctor', 4, '全科医生-刘敏', '初次退回', null, '中医调理方案未附专家辨证意见', null, 'doctor_processing', 'returned', now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [9, 'correct', 'nurse', 1, '导诊护士-王芳', '补正上传中医辨证附件', '补充上传中医辨证意见书扫描件', null, null, 'returned', 'returned', now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [9, 'resubmit', 'nurse', 1, '导诊护士-王芳', '重新提交', null, null, null, 'returned', 'resubmitted', now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [10, 'create', 'nurse', 1, '导诊护士-王芳', '社区网格导入创建', null, null, null, null, 'pending_submit', now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [10, 'submit', 'nurse', 1, '导诊护士-王芳', '导诊护士提交', null, null, null, 'pending_submit', 'doctor_processing', now.subtract(4, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [10, 'doctor_reject', 'doctor', 4, '全科医生-刘敏', '全科医生退回', null, '身份证号与签约人不一致；家庭健康包(3人)但家属信息未填写', null, 'doctor_processing', 'returned', now.subtract(4, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [11, 'create', 'nurse', 1, '导诊护士-王芳', '社区网格导入创建', null, null, null, null, 'pending_submit', now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [11, 'submit', 'nurse', 1, '导诊护士-王芳', '导诊护士提交', null, null, null, 'pending_submit', 'doctor_processing', now.subtract(4, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [11, 'doctor_approve', 'doctor', 4, '全科医生-刘敏', '全科医生审核通过', null, null, null, 'doctor_processing', 'doctor_approved', now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [12, 'create', 'nurse', 1, '导诊护士-王芳', '社区网格导入创建', null, null, null, null, 'pending_submit', now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [13, 'create', 'nurse', 1, '导诊护士-王芳', '家庭病床导入创建', null, null, null, null, 'pending_submit', now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [14, 'create', 'nurse', 1, '导诊护士-王芳', '家庭病床导入创建', null, null, null, null, 'pending_submit', now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [14, 'submit', 'nurse', 1, '导诊护士-王芳', '导诊护士提交', null, null, null, 'pending_submit', 'doctor_processing', now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [14, 'doctor_approve', 'doctor', 3, '全科医生-张伟', '全科医生审核通过', null, null, null, 'doctor_processing', 'doctor_approved', now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [14, 'director_review', 'director', 5, '医务科主任-陈刚', '医务科主任复核', null, null, null, 'doctor_approved', 'director_reviewing', now.subtract(6, 'hour').format('YYYY-MM-DD HH:mm:ss')],
  [14, 'director_approve', 'director', 5, '医务科主任-陈刚', '医务科主任通过', null, null, null, 'director_reviewing', 'director_approved', now.subtract(6, 'hour').format('YYYY-MM-DD HH:mm:ss')],
  [14, 'complete', 'system', null, '系统', '流程完成自动标记', null, null, null, 'director_approved', 'completed', now.subtract(6, 'hour').format('YYYY-MM-DD HH:mm:ss')],
  [15, 'create', 'nurse', 1, '导诊护士-王芳', '家庭病床导入创建', null, null, null, null, 'pending_submit', now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [15, 'submit', 'nurse', 1, '导诊护士-王芳', '导诊护士提交', null, null, null, 'pending_submit', 'doctor_processing', now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [15, 'doctor_reject', 'doctor', 4, '全科医生-刘敏', '全科医生退回', null, '家属代签未提供授权书；护理频次与病床等级(一级护理应为每日1次)不符', null, 'doctor_processing', 'returned', now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [16, 'create', 'nurse', 1, '导诊护士-王芳', '家庭病床导入创建', null, null, null, null, 'pending_submit', now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [16, 'submit', 'nurse', 1, '导诊护士-王芳', '导诊护士提交', null, null, null, 'pending_submit', 'doctor_processing', now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [16, 'doctor_approve', 'doctor', 3, '全科医生-张伟', '全科医生审核通过(标记证据冲突)', null, null, null, 'doctor_processing', 'doctor_approved', now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [16, 'abnormal', 'doctor', 3, '全科医生-张伟', '履约笔迹比对异常', null, null, '签约签名"邓伟民"与履约确认签名笔迹不一致，疑似代签', 'doctor_approved', 'doctor_approved', now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss')],
];
logs.forEach(l => logStmt.run(...l));
console.log('操作日志数据插入完成');

// 插入三类典型越权场景的审计日志（演示数据）
const auditStmt = db.prepare(`INSERT OR IGNORE INTO operation_logs (
  order_id, operation_type, operator_role, operator_id, operator_name,
  content, abnormal_reason, before_status, after_status,
  unauthorized_type, denied_resource, process_stage, target_role, target_handler, create_time
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

const auditLogs = [
  [3, 'unauthorized_access', 'nurse', 1, '导诊护士-王芳',
    '越权访问被拒绝：尝试查看已流转至医生队列的签约服务单详情', '该订单不在您的处理队列中（重新提交状态已流转至医生队列）',
    null, null,
    'queue_mismatch', '/api/orders/3', '详情查看环节', 'doctor', '全科医生-张伟', now.subtract(1, 'day').add(1, 'hour').format('YYYY-MM-DD HH:mm:ss')],

  [3, 'unauthorized_access', 'nurse', 1, '导诊护士-王芳',
    '越权访问被拒绝：尝试更新医生已签收的服务计划证据', '该订单不在您的处理队列中（重新提交状态已流转至医生队列）',
    null, null,
    'queue_mismatch', '/api/evidences/9', '证据更新环节', 'doctor', '全科医生-张伟', now.subtract(1, 'day').add(2, 'hour').format('YYYY-MM-DD HH:mm:ss')],

  [3, 'unauthorized_access', 'nurse', 1, '导诊护士-王芳',
    '越权访问被拒绝：尝试重新提交已流转至医生队列的签约服务单', '该订单不在您的处理队列中（重新提交状态已流转至医生队列）',
    null, null,
    'queue_mismatch', '/api/orders/3/submit', '提交环节', 'doctor', '全科医生-张伟', now.subtract(1, 'day').add(2, 'hour').add(5, 'minute').format('YYYY-MM-DD HH:mm:ss')],

  [7, 'unauthorized_access', 'doctor', 3, '全科医生-张伟',
    '越权访问被拒绝：尝试查看非本人负责的签约服务单详情', '该订单不属于您的负责范围（责任医生为刘敏）',
    null, null,
    'doctor_mismatch', '/api/orders/7', '详情查看环节', 'doctor', '全科医生-刘敏', now.subtract(1, 'day').add(5, 'hour').format('YYYY-MM-DD HH:mm:ss')],

  [7, 'unauthorized_access', 'doctor', 3, '全科医生-张伟',
    '越权访问被拒绝：尝试审批非本人负责的签约服务单', '该订单不属于您的负责范围（责任医生为刘敏）',
    null, null,
    'doctor_mismatch', '/api/orders/7/doctor-process', '医生办理环节', 'doctor', '全科医生-刘敏', now.subtract(1, 'day').add(5, 'hour').add(8, 'minute').format('YYYY-MM-DD HH:mm:ss')],

  [11, 'unauthorized_access', 'doctor', 3, '全科医生-张伟',
    '越权访问被拒绝：尝试处理刘敏的患者马丽华异常记录', '该订单不属于您的负责范围（责任医生为刘敏）',
    null, null,
    'doctor_mismatch', '/api/exceptions/.../resolve', '异常处理环节', 'doctor', '全科医生-刘敏', now.subtract(1, 'day').add(5, 'hour').add(15, 'minute').format('YYYY-MM-DD HH:mm:ss')],

  [4, 'unauthorized_access', 'nurse', 2, '导诊护士-李静',
    '越权访问被拒绝：尝试批量提交已进入医生审核的订单', '该订单不在您的处理队列中',
    null, null,
    'queue_mismatch', '/api/orders/batch submit', '批量操作环节', 'doctor', '全科医生-张伟', now.subtract(12, 'hour').format('YYYY-MM-DD HH:mm:ss')],

  [14, 'unauthorized_access', 'doctor', 4, '全科医生-刘敏',
    '越权访问被拒绝：尝试对已复核完成的曹国栋订单进行二次审批', '该订单不在您的处理队列中（已完成）',
    null, null,
    'queue_mismatch', '/api/orders/14/doctor-process', '医生办理环节', 'director', '医务科主任-陈刚', now.subtract(8, 'hour').format('YYYY-MM-DD HH:mm:ss')],
];
auditLogs.forEach(l => auditStmt.run(...l));
console.log('越权审计场景数据插入完成');

const ledgerStmt = db.prepare(`INSERT OR IGNORE INTO offline_ledgers (
  order_id, batch_id, batch_no, source, original_content, diff_content,
  is_duplicate, duplicate_order_no, is_intercepted, intercept_reason, created_by
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

const ledgers = [
  [1, 1, 'BATCH2026061001', '线下手工录入', '赵建国|310101195503124521|家庭医生签约|基础包+高血压包', null, 0, null, 0, null, 'nurse01'],
  [2, 1, 'BATCH2026061001', '线下手工录入', '孙桂兰|310101196008156732|家庭医生签约|基础包+糖尿病包', '原签约日期未填→补填2026-06-10；原服务频次每月2次→修正为每月4次(糖尿病管理标准)', 0, null, 0, null, 'nurse01'],
  [3, 1, 'BATCH2026061001', '线下手工录入', '周志强|310101194811223344|家庭医生签约|高端家庭医生包', '原签约表居民签字栏空白→补签；服务计划医生签名空白→补签张伟', 0, null, 0, null, 'nurse01'],
  [4, 1, 'BATCH2026061001', '线下手工录入', '吴秀英|310101197205098877|家庭医生签约|基础包+妇科专项', null, 0, null, 0, null, 'nurse01'],
  [5, 1, 'BATCH2026061001', '线下手工录入', '郑海涛|310101198807135566|家庭医生签约|中青年健康管理包', '签约日期2026-06-10 vs 服务计划起始日2026-06-15 存在5天差异', 0, null, 0, null, 'nurse01'],
  [6, 1, 'BATCH2026061001', '线下手工录入', '陈美玲|310101195203287788|家庭医生签约|基础包+慢病综合包', '服务计划缺失未上传', 0, null, 0, null, 'nurse01'],
  [7, 1, 'BATCH2026061001', '线下手工录入', '黄国华|310101196509179900|家庭医生签约|基础包', null, 0, null, 0, null, 'nurse01'],
  [8, 2, 'BATCH2026061201', '社区网格导入', '林德昌|310101194112051122|家庭医生签约|居家养老+基础包', '缺少服务计划（网格员反馈老人家中未找到纸质服务计划）', 0, null, 0, null, 'nurse02'],
  [9, 2, 'BATCH2026061201', '社区网格导入', '徐慧敏|310101196806243344|家庭医生签约|基础包+中医调理', '原服务计划未附中医辨证→补充上传辨证意见书扫描件', 0, null, 0, null, 'nurse02'],
  [10, 2, 'BATCH2026061201', '社区网格导入', '何文斌|310101197908195566|家庭医生签约|家庭健康包(3人)', '原录入身份证号310101197908195599→经核实修正为310101197908195566；家属信息缺失待补', 0, null, 0, null, 'nurse02'],
  [11, 2, 'BATCH2026061201', '社区网格导入', '马丽华|310101195602117788|家庭医生签约|基础包+心脑血管', null, 0, null, 0, null, 'nurse02'],
  [12, 2, 'BATCH2026061201', '社区网格导入', '高志远|310101197304158899|家庭医生签约|高端家庭医生包', null, 1, 'QD20260515007', 0, '系统检测到该身份证号已于2026年5月签约同套餐，本次为重复提交但允许更新', 'nurse02'],
  [13, 3, 'BATCH2026061401', '家庭病床导出', '韩秀珍|310101194509081234|家庭医生签约+病床|居家病床+慢病综合包', null, 0, null, 0, null, 'nurse01'],
  [14, 3, 'BATCH2026061401', '家庭病床导出', '曹国栋|310101195107165678|家庭医生签约+病床|居家病床+康复包', null, 0, null, 0, null, 'nurse01'],
  [15, 3, 'BATCH2026061401', '家庭病床导出', '谢凤英|310101194912239012|家庭医生签约+病床|居家病床+护理包', '签约表为其子代签，未附授权委托书；护理等级一级但频次配置为每周3次→需修正为每日1次', 0, null, 0, null, 'nurse01'],
  [16, 3, 'BATCH2026061401', '家庭病床导出', '邓伟民|310101196303073456|家庭医生签约|基础包+肿瘤康复', '履约确认签名与签约时留存笔迹比对差异度达47%', 0, null, 0, null, 'nurse01'],
];
ledgers.forEach(l => ledgerStmt.run(...l));
console.log('线下台账数据插入完成');

const exStmt = db.prepare(`INSERT OR IGNORE INTO exceptions (
  order_id, exception_type, severity, description, status,
  handler_role, handler_id, resolution, create_time, resolve_time
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

const exceptions = [
  [2, 'return_correction', 'medium', '全科医生退回：签约日期空白；服务频次与套餐不匹配。护士补正中。', 'processing', 'nurse', 1, '待补签签约日期，调整服务频次', now.subtract(6, 'day').format('YYYY-MM-DD HH:mm:ss'), null],
  [3, 'return_correction', 'medium', '初次退回：签约人未签字、服务计划医生栏空白。已补正后重新提交。', 'resolved', 'nurse', 1, '联系居民补签，医生补充签名，重新提交通过', now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss'), now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [5, 'status_conflict', 'high', '签约日期(2026-06-10)与服务计划起始日(2026-06-15)不一致，存在5天空档期风险', 'open', 'nurse', 1, null, now.subtract(7, 'day').format('YYYY-MM-DD HH:mm:ss'), null],
  [6, 'overdue', 'high', '提交后超过7个工作日全科医生未处理，系统自动标记逾期', 'open', 'doctor', 3, null, now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'), null],
  [6, 'missing_evidence', 'medium', '服务计划证据始终未上传', 'open', 'nurse', 1, null, now.subtract(8, 'day').format('YYYY-MM-DD HH:mm:ss'), null],
  [8, 'missing_evidence', 'medium', '社区网格导入数据，服务计划缺失（网格员反馈老人家中未找到）', 'open', 'nurse', 1, null, now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss'), null],
  [9, 'return_correction', 'medium', '初次退回：中医调理方案未附专家辨证意见。已补正上传并重新提交。', 'processing', 'doctor', 4, null, now.subtract(3, 'day').format('YYYY-MM-DD HH:mm:ss'), null],
  [10, 'return_correction', 'high', '退回：身份证号与签约人不一致；家庭健康包家属信息缺失。', 'processing', 'nurse', 1, '核实并修正身份证号，联系居民补充家属信息', now.subtract(4, 'day').format('YYYY-MM-DD HH:mm:ss'), null],
  [12, 'duplicate', 'low', '系统检测到该居民2026-05-15已签约同套餐(QD20260515007)，本次为重复提交', 'resolved', 'nurse', 2, '确认是续签更新，合并记录保留本次', now.subtract(5, 'day').format('YYYY-MM-DD HH:mm:ss'), now.subtract(4, 'day').format('YYYY-MM-DD HH:mm:ss')],
  [15, 'return_correction', 'high', '退回：家属代签未提供授权书；护理频次与病床等级不符。', 'open', 'nurse', 1, null, now.subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'), null],
  [16, 'status_conflict', 'high', '履约确认签名与签约笔迹不一致，疑似代签，需居民现场核验', 'processing', 'director', 5, null, now.subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'), null],
];
exceptions.forEach(e => exStmt.run(...e));
console.log('异常记录数据插入完成');

console.log('\n✅ 数据库初始化完成！演示数据已全部插入。');
console.log(`   - 用户: ${db.prepare('SELECT COUNT(*) FROM users').get()['COUNT(*)']} 个`);
console.log(`   - 批次: ${db.prepare('SELECT COUNT(*) FROM batches').get()['COUNT(*)']} 个`);
console.log(`   - 签约服务单: ${db.prepare('SELECT COUNT(*) FROM sign_orders').get()['COUNT(*)']} 条`);
console.log(`   - 证据: ${db.prepare('SELECT COUNT(*) FROM evidences').get()['COUNT(*)']} 条`);
const totalLogs = db.prepare('SELECT COUNT(*) FROM operation_logs').get()['COUNT(*)'];
const auditCount = db.prepare("SELECT COUNT(*) FROM operation_logs WHERE operation_type = 'unauthorized_access'").get()['COUNT(*)'];
console.log(`   - 操作日志: ${totalLogs} 条（含越权审计: ${auditCount} 条）`);
console.log(`   - 线下台账: ${db.prepare('SELECT COUNT(*) FROM offline_ledgers').get()['COUNT(*)']} 条`);
console.log(`   - 异常记录: ${db.prepare('SELECT COUNT(*) FROM exceptions').get()['COUNT(*)']} 条`);
