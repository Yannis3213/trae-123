const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const dataDir = path.join(__dirname, '..', 'data');
const dbPath = path.join(dataDir, 'k12.db');

if (fs.existsSync(dbPath)) {
  fs.unlinkSync(dbPath);
  console.log('[INIT] 已删除旧数据库文件');
}

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
  console.log('[INIT] 已创建 data 目录:', dataDir);
}

const db = new Database(dbPath);
console.log('[INIT] SQLite 数据库连接成功:', dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const createTables = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  role TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT,
  createdAt TEXT
);

CREATE TABLE IF NOT EXISTS makeup_applications (
  id INTEGER PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  studentName TEXT NOT NULL,
  grade TEXT NOT NULL,
  courseType TEXT NOT NULL,
  originalDate TEXT NOT NULL,
  makeUpDate TEXT NOT NULL,
  startTime TEXT NOT NULL,
  endTime TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_submit',
  priority TEXT NOT NULL DEFAULT 'medium',
  deadline TEXT,
  assigneeId INTEGER,
  creatorId INTEGER,
  verifierId INTEGER,
  version INTEGER DEFAULT 1,
  materialComplete INTEGER DEFAULT 0,
  attachmentRequired INTEGER DEFAULT 0,
  hasAttachment INTEGER DEFAULT 0,
  leaveProof TEXT,
  makeUpProof TEXT,
  hoursUsed REAL DEFAULT 0,
  parentConfirm INTEGER DEFAULT 0,
  createdAt TEXT,
  updatedAt TEXT,
  deletedAt TEXT
);

CREATE TABLE IF NOT EXISTS attachments (
  id INTEGER PRIMARY KEY,
  applicationId INTEGER NOT NULL,
  fileName TEXT NOT NULL,
  fileType TEXT NOT NULL,
  fileSize INTEGER NOT NULL,
  uploadedBy INTEGER NOT NULL,
  uploadedAt TEXT NOT NULL,
  remark TEXT
);

CREATE TABLE IF NOT EXISTS process_records (
  id INTEGER PRIMARY KEY,
  applicationId INTEGER NOT NULL,
  operatorId INTEGER NOT NULL,
  action TEXT NOT NULL,
  fromStatus TEXT,
  toStatus TEXT,
  remark TEXT,
  evidence TEXT,
  extraData TEXT,
  createdAt TEXT
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY,
  applicationId INTEGER,
  operatorId INTEGER NOT NULL,
  action TEXT NOT NULL,
  detail TEXT,
  ip TEXT,
  createdAt TEXT
);

CREATE TABLE IF NOT EXISTS exception_records (
  id INTEGER PRIMARY KEY,
  applicationId INTEGER NOT NULL,
  operatorId INTEGER NOT NULL,
  category TEXT NOT NULL,
  reason TEXT NOT NULL,
  resolved INTEGER DEFAULT 0,
  resolvedAt TEXT,
  createdAt TEXT
);

CREATE TABLE IF NOT EXISTS statistics (
  id INTEGER PRIMARY KEY,
  date TEXT UNIQUE NOT NULL,
  total INTEGER DEFAULT 0,
  completed INTEGER DEFAULT 0,
  pending INTEGER DEFAULT 0,
  rejected INTEGER DEFAULT 0,
  overdue INTEGER DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_application_status ON makeup_applications(status);
CREATE INDEX IF NOT EXISTS idx_application_priority ON makeup_applications(priority);
CREATE INDEX IF NOT EXISTS idx_application_assignee ON makeup_applications(assigneeId);
CREATE INDEX IF NOT EXISTS idx_application_creator ON makeup_applications(creatorId);
CREATE INDEX IF NOT EXISTS idx_application_deadline ON makeup_applications(deadline);
CREATE INDEX IF NOT EXISTS idx_process_application ON process_records(applicationId);
CREATE INDEX IF NOT EXISTS idx_audit_application ON audit_logs(applicationId);
CREATE INDEX IF NOT EXISTS idx_exception_application ON exception_records(applicationId);
CREATE INDEX IF NOT EXISTS idx_exception_resolved ON exception_records(resolved);
CREATE INDEX IF NOT EXISTS idx_statistic_date ON statistics(date);
`;

db.exec(createTables);
console.log('[INIT] 数据表创建完成');

const now = new Date('2026-06-14T10:00:00');
const fmtDate = (d) => d.toISOString().slice(0, 10);
const fmtDateTime = (d) => d.toISOString().replace('T', ' ').slice(0, 19);
const addDays = (d, n) => {
  const nd = new Date(d);
  nd.setDate(nd.getDate() + n);
  return nd;
};
const addMinutes = (d, n) => {
  const nd = new Date(d);
  nd.setMinutes(nd.getMinutes() + n);
  return nd;
};

let currentTime = new Date(now);
const nextTime = (minutes = 5) => {
  currentTime = addMinutes(currentTime, minutes);
  return fmtDateTime(currentTime);
};

console.log('[INIT] 开始插入用户数据...');
const insertUser = db.prepare(`
  INSERT INTO users (id, username, password, role, name, phone, createdAt)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);
const users = [
  [1, 'admin', 'admin123', 'teacher_affairs', '王教务', '13800000001', fmtDateTime(addDays(now, -30))],
  [2, 'teacher_zhang', 'teacher123', 'class_teacher', '张班主任', '13800000002', fmtDateTime(addDays(now, -28))],
  [3, 'teacher_li', 'teacher123', 'class_teacher', '李班主任', '13800000003', fmtDateTime(addDays(now, -27))],
  [4, 'teacher_wang', 'teacher123', 'class_teacher', '王班主任', '13800000004', fmtDateTime(addDays(now, -26))],
  [5, 'principal', 'principal123', 'principal', '赵校长', '13800000005', fmtDateTime(addDays(now, -25))],
];
const insertUsersTx = db.transaction((list) => {
  for (const u of list) insertUser.run(...u);
});
insertUsersTx(users);
console.log('[INIT] 已插入 5 条用户数据');

console.log('[INIT] 开始插入补课申请数据...');
const insertApp = db.prepare(`
  INSERT INTO makeup_applications (
    id, code, studentName, grade, courseType, originalDate, makeUpDate,
    startTime, endTime, reason, status, priority, deadline,
    assigneeId, creatorId, verifierId, version, materialComplete,
    attachmentRequired, hasAttachment, leaveProof, makeUpProof, hoursUsed, parentConfirm,
    createdAt, updatedAt
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const apps = [
  [1, 'BK202606010001', '张三', '一年级', '语文', fmtDate(addDays(now, -20)), fmtDate(addDays(now, -15)), '08:30', '10:00', '因感冒发烧请假一周，需补语文第一单元课程', 'archived', 'high', fmtDate(addDays(now, -10)), 2, 1, 5, 1, 1, 1, 1, '请假证明-张三.pdf', '补课凭证-张三.jpg', 2, 1, fmtDateTime(addDays(now, -20)), fmtDateTime(addDays(now, -8))],
  [2, 'BK202606010002', '李四', '二年级', '数学', fmtDate(addDays(now, -12)), fmtDate(addDays(now, -5)), '14:00', '15:30', '参加区数学竞赛缺课，需补应用题专题', 'verified', 'medium', fmtDate(addDays(now, -2)), 3, 1, 5, 1, 1, 1, 1, '参赛证明-李四.pdf', '补课记录-李四.docx', 2, 1, fmtDateTime(addDays(now, -12)), fmtDateTime(addDays(now, -3))],
  [3, 'BK202606010003', '王五', '三年级', '英语', fmtDate(addDays(now, -8)), fmtDate(addDays(now, -1)), '09:00', '10:30', '家中有事请假，需补英语单词和句型练习', 'accepted', 'medium', fmtDate(addDays(now, 2)), 4, 1, null, 1, 1, 1, 1, '请假条-王五.pdf', null, 2, 0, fmtDateTime(addDays(now, -8)), fmtDateTime(addDays(now, -1))],
  [4, 'BK202606010004', '赵六', '四年级', '物理', fmtDate(addDays(now, -5)), fmtDate(addDays(now, 5)), '10:00', '11:30', '运动会受伤请假，需补物理力学基础', 'pending_submit', 'high', fmtDate(addDays(now, 8)), 2, 1, null, 1, 0, 1, 0, null, null, 0, 0, fmtDateTime(addDays(now, -5)), fmtDateTime(addDays(now, -5))],
  [5, 'BK202606010005', '钱七', '五年级', '化学', fmtDate(addDays(now, -10)), fmtDate(addDays(now, -3)), '15:00', '16:30', '发烧请假需补化学实验课', 'returned', 'low', fmtDate(addDays(now, -5)), 3, 1, 5, 2, 0, 1, 0, null, null, 0, 0, fmtDateTime(addDays(now, -10)), fmtDateTime(addDays(now, -6))],
  [6, 'BK202606010006', '孙八', '六年级', '语文', fmtDate(addDays(now, -6)), fmtDate(addDays(now, 3)), '08:30', '10:00', '外婆去世请假一周，需补语文文言文', 'accepted', 'high', fmtDate(addDays(now, 4)), 4, 1, null, 2, 0, 0, 0, null, null, 2, 0, fmtDateTime(addDays(now, -6)), fmtDateTime(addDays(now, 2))],
  [7, 'BK202606010007', '周九', '一年级', '数学', fmtDate(addDays(now, -15)), fmtDate(addDays(now, 1)), '09:00', '10:30', '随父母外出旅游请假，需补数学加减法', 'pending_accept', 'medium', fmtDate(addDays(now, -4)), 2, 1, null, 1, 1, 0, 1, '旅游请假说明.pdf', null, 2, 0, fmtDateTime(addDays(now, -15)), fmtDateTime(addDays(now, -12))],
  [8, 'BK202606010008', '吴十', '二年级', '英语', fmtDate(addDays(now, -18)), fmtDate(addDays(now, -2)), '14:00', '15:30', '生病住院请假，需补英语阅读', 'accepted', 'high', fmtDate(addDays(now, -6)), 2, 1, null, 1, 1, 0, 1, '住院证明.pdf', null, 2, 0, fmtDateTime(addDays(now, -18)), fmtDateTime(addDays(now, -14))],
  [9, 'BK202606010009', '郑十一', '三年级', '数学', fmtDate(addDays(now, -7)), fmtDate(addDays(now, 4)), '10:00', '11:30', '参加文艺汇演请假，需补数学几何', 'pending_accept', 'low', fmtDate(addDays(now, 1)), 3, 1, null, 1, 1, 0, 1, '汇演请假条.pdf', null, 2, 0, fmtDateTime(addDays(now, -7)), fmtDateTime(addDays(now, -5))],
  [10, 'BK202606010010', '王十二', '四年级', '英语', fmtDate(addDays(now, -13)), fmtDate(addDays(now, -4)), '08:30', '10:00', '发烧请假，需补英语语法', 'returned', 'medium', fmtDate(addDays(now, -3)), 4, 1, 5, 3, 1, 1, 1, '发烧证明.pdf', '补课初版记录.docx', 2, 1, fmtDateTime(addDays(now, -13)), fmtDateTime(addDays(now, -2))],
  [11, 'BK202606010011', '冯十三', '五年级', '物理', fmtDate(addDays(now, -9)), fmtDate(addDays(now, 2)), '15:00', '16:30', '家中有事请假，需补物理电路', 'pending_accept', 'high', fmtDate(addDays(now, 6)), 3, 1, null, 2, 1, 1, 1, '事假说明.pdf', null, 0, 0, fmtDateTime(addDays(now, -9)), fmtDateTime(addDays(now, -4))],
  [12, 'BK202606010012', '陈十四', '六年级', '化学', fmtDate(addDays(now, -11)), fmtDate(addDays(now, -1)), '09:00', '10:30', '参加科技比赛请假，需补化学方程式', 'rejected', 'low', fmtDate(addDays(now, -1)), 4, 1, 5, 2, 1, 0, 0, '参赛证明.pdf', null, 0, 0, fmtDateTime(addDays(now, -11)), fmtDateTime(addDays(now, -7))],
];

const insertAppsTx = db.transaction((list) => {
  for (const a of list) insertApp.run(...a);
});
insertAppsTx(apps);
console.log('[INIT] 已插入 12 条补课申请数据');

console.log('[INIT] 开始插入附件数据...');
const insertAtt = db.prepare(`
  INSERT INTO attachments (id, applicationId, fileName, fileType, fileSize, uploadedBy, uploadedAt, remark)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);
const attachments = [
  [1, 1, '请假证明-张三.pdf', 'application/pdf', 245000, 1, fmtDateTime(addDays(now, -20)), '医院出具的病假证明单'],
  [2, 1, '补课凭证-张三.jpg', 'image/jpeg', 890000, 2, fmtDateTime(addDays(now, -15)), '补课完成后家长签字确认'],
  [3, 1, '家长签字确认-张三.png', 'image/png', 456000, 1, fmtDateTime(addDays(now, -10)), '家长签字的补课确认书'],
  [4, 2, '参赛证明-李四.pdf', 'application/pdf', 512000, 1, fmtDateTime(addDays(now, -12)), '区数学竞赛参赛通知书'],
  [5, 2, '补课记录-李四.docx', 'application/docx', 128000, 3, fmtDateTime(addDays(now, -5)), '补课期间的课堂记录和作业'],
  [6, 3, '请假条-王五.pdf', 'application/pdf', 198000, 1, fmtDateTime(addDays(now, -8)), '家长手写请假条扫描件'],
  [7, 4, '家长签字确认模板-赵六.pdf', 'application/pdf', 312000, 1, fmtDateTime(addDays(now, -3)), '待补：家长未签字，缺少此附件'],
  [8, 5, '发烧诊断证明-钱七.pdf', 'application/pdf', 480000, 3, fmtDateTime(addDays(now, -4)), '核验退回时发现缺少，需要补充原件'],
  [9, 5, '补课说明-钱七.docx', 'application/docx', 86000, 3, fmtDateTime(addDays(now, -4)), '补课记录草稿，未完成家长确认'],
  [10, 6, '请假条-孙八.pdf', 'application/pdf', 188000, 1, fmtDateTime(addDays(now, -6)), '家长手写请假条扫描'],
  [11, 6, '文言文补课讲义-孙八.docx', 'application/docx', 320000, 4, fmtDateTime(addDays(now, -1)), '正在核验，待家长确认签字'],
  [12, 7, '旅游请假说明-周九.pdf', 'application/pdf', 218000, 1, fmtDateTime(addDays(now, -15)), '请假已验证，等待接单处理'],
];
const insertAttsTx = db.transaction((list) => {
  for (const a of list) insertAtt.run(...a);
});
insertAttsTx(attachments);
console.log('[INIT] 已插入 6 条附件数据');

console.log('[INIT] 开始插入过程记录和审计日志...');
const insertProc = db.prepare(`
  INSERT INTO process_records (id, applicationId, operatorId, action, fromStatus, toStatus, remark, evidence, extraData, createdAt)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const insertAudit = db.prepare(`
  INSERT INTO audit_logs (id, applicationId, operatorId, action, detail, ip, createdAt)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);

let procId = 1;
let auditId = 1;

const addProcess = (applicationId, operatorId, action, fromStatus, toStatus, remark, evidence, extraData) => {
  const createdAt = nextTime(3);
  insertProc.run(procId, applicationId, operatorId, action, fromStatus, toStatus, remark, evidence, extraData ? JSON.stringify(extraData) : null, createdAt);
  insertAudit.run(auditId, applicationId, operatorId, action, remark || `执行操作: ${action}`, `192.168.1.${10 + operatorId}`, createdAt);
  procId++;
  auditId++;
};

const opNames = { 1: '王教务', 2: '张班主任', 3: '李班主任', 4: '王班主任', 5: '赵校长' };

addProcess(1, 1, 'CREATE', null, 'pending_submit', '创建补课申请 BK202606010001，学生张三，一年级语文', null, null);
addProcess(1, 1, 'SUBMIT', 'pending_submit', 'pending_accept', '材料审核通过，提交至班主任张老师确认', null, null);
addProcess(1, 2, 'ACCEPT', 'pending_accept', 'accepted', '张班主任已接受任务，安排补课时间，课时核销2节', null, { hoursUsed: 2 });
addProcess(1, 2, 'COMPLETE', 'accepted', 'verified', '补课完成，家长签字确认，材料齐全提交校长复核', '已上传补课凭证和家长签字', { hoursUsed: 2 });
addProcess(1, 5, 'VERIFY', 'verified', 'archived', '赵校长复核通过，申请完成归档', null, null);

addProcess(2, 1, 'CREATE', null, 'pending_submit', '创建补课申请 BK202606010002，学生李四，二年级数学', null, null);
addProcess(2, 1, 'SUBMIT', 'pending_submit', 'pending_accept', '参赛证明已上传，材料齐全，分配给李班主任', null, null);
addProcess(2, 3, 'ACCEPT', 'pending_accept', 'accepted', '李班主任确认接受，已安排补课，课时核销2节', null, { hoursUsed: 2 });
addProcess(2, 3, 'COMPLETE', 'accepted', 'verified', '补课完成，补课记录已上传，提交校长复核', '补课记录、作业完成情况已存档', { hoursUsed: 2 });

addProcess(3, 1, 'CREATE', null, 'pending_submit', '创建补课申请 BK202606010003，学生王五，三年级英语', null, null);
addProcess(3, 1, 'SUBMIT', 'pending_submit', 'pending_accept', '请假条已上传，分配给王班主任处理', null, null);
addProcess(3, 4, 'ACCEPT', 'pending_accept', 'accepted', '王班主任接受任务，正在核验补课完成情况，课时核销2节', null, { hoursUsed: 2 });

addProcess(4, 1, 'CREATE', null, 'pending_submit', '创建补课申请 BK202606010004，学生赵六，四年级物理', null, null);
addProcess(4, 1, 'CHECK_MATERIAL', 'pending_submit', 'pending_submit', '系统检测：需要家长签字附件，当前缺少该材料，请补充后提交', null, null);

addProcess(5, 1, 'CREATE', null, 'pending_submit', '创建补课申请 BK202606010005，学生钱七，五年级化学', null, null);
addProcess(5, 1, 'SUBMIT', 'pending_submit', 'pending_accept', '提交至李班主任核验', null, null);
addProcess(5, 3, 'RETURN', 'pending_accept', 'returned', '李班主任核验退回：缺少请假证明材料，请补充医院证明', '材料不齐全', null);

addProcess(6, 1, 'CREATE', null, 'pending_submit', '创建补课申请 BK202606010006，学生孙八，六年级语文', null, null);
addProcess(6, 1, 'SUBMIT', 'pending_submit', 'pending_accept', '提交至王班主任处理', null, null);
addProcess(6, 4, 'ACCEPT', 'pending_accept', 'accepted', '王班主任接受任务，核验中发现缺少课时核销记录和家长确认书，需补充', null, { hoursUsed: 2 });

addProcess(7, 1, 'CREATE', null, 'pending_submit', '创建补课申请 BK202606010007，学生周九，一年级数学', null, null);
addProcess(7, 1, 'SUBMIT', 'pending_submit', 'pending_accept', '提交至张班主任，注意截止日期为6月10日，已逾期', null, null);

addProcess(8, 1, 'CREATE', null, 'pending_submit', '创建补课申请 BK202606010008，学生吴十，二年级英语', null, null);
addProcess(8, 1, 'SUBMIT', 'pending_submit', 'pending_accept', '提交至张班主任处理', null, null);
addProcess(8, 2, 'ACCEPT', 'pending_accept', 'accepted', '张班主任接受任务，截止日期6月8日，已逾期未完成核验', null, { hoursUsed: 2 });

addProcess(9, 1, 'CREATE', null, 'pending_submit', '创建补课申请 BK202606010009，学生郑十一，三年级数学', null, null);
addProcess(9, 1, 'SUBMIT', 'pending_submit', 'pending_accept', '提交至李班主任，截止日期6月15日，即将临期', null, null);

addProcess(10, 1, 'CREATE', null, 'pending_submit', '创建补课申请 BK202606010010，学生王十二，四年级英语', null, null);
addProcess(10, 1, 'SUBMIT', 'pending_submit', 'pending_accept', '提交至王班主任', null, null);
addProcess(10, 4, 'ACCEPT', 'pending_accept', 'accepted', '王班主任确认接受，课时核销2节', null, { hoursUsed: 2 });
addProcess(10, 4, 'COMPLETE', 'accepted', 'verified', '补课完成，提交校长复核', null, { hoursUsed: 2 });
addProcess(10, 5, 'RETURN', 'verified', 'returned', '赵校长复核退回：补课记录不完整，家长签字模糊，请重新核验确认', '状态流转异常：复核不通过', null);

addProcess(11, 1, 'CREATE', null, 'pending_submit', '创建补课申请 BK202606010011，学生冯十三，五年级物理', null, null);
addProcess(11, 1, 'SUBMIT', 'pending_submit', 'pending_accept', '提交至李班主任', null, null);
addProcess(11, 2, 'UNAUTHORIZED', 'pending_accept', 'pending_accept', '检测到异常：张班主任非该申请指定责任人，曾尝试越权操作', '越权操作警告', null);
addProcess(11, 1, 'RESUBMIT', 'pending_accept', 'pending_accept', '教务重新提交，确认分配给李班主任，之前存在退回记录', null, null);

addProcess(12, 1, 'CREATE', null, 'pending_submit', '创建补课申请 BK202606010012，学生陈十四，六年级化学', null, null);
addProcess(12, 1, 'SUBMIT', 'pending_submit', 'pending_accept', '提交至王班主任', null, null);
addProcess(12, 4, 'CONFLICT', 'pending_accept', 'rejected', '驳回申请：状态冲突，检测到同一申请被多人同时推进操作，版本不一致', '状态冲突/版本冲突', null);

// === 材料/时限/权限类异常的过程记录留痕 ===
addProcess(4, 1, 'MATERIAL_CHECK', 'pending_submit', 'pending_submit', '材料审核：缺少家长签字附件-赵六，标记材料不完整，请补充后提交', '缺少附件：家长确认书', { missingAttachment: 'parentSign', category: 'material' });
addProcess(5, 3, 'RETURN_WITH_REASON', 'pending_accept', 'returned', '李班主任核验退回：缺少请假证明材料（材料类异常），需补充医院诊断证明原件', '材料：缺少医院诊断证明', { category: 'material', returnedBy: 3 });
addProcess(6, 4, 'MATERIAL_INCOMPLETE', 'accepted', 'accepted', '王班主任核验中发现缺少课时核销和家长确认，需要家长签字确认后再推进', '待确认：家长确认书+课时核销单', { category: 'material', missing: ['parentConfirm', 'leaveProof'] });
addProcess(7, 2, 'OVERDUE_ALERT', 'pending_accept', 'pending_accept', '时限预警：BK202606010007 截止日期6月10日，已逾期4天，张班主任未处理', '时限：已逾期4天', { category: 'time', daysOverdue: 4 });
addProcess(8, 2, 'OVERDUE_ALERT', 'accepted', 'accepted', '时限预警：BK202606010008 截止日期6月8日，已逾期6天，张班主任已接单但未完成核验', '时限：已逾期6天，待核验', { category: 'time', daysOverdue: 6 });
addProcess(9, 3, 'APPROACHING_ALERT', 'pending_accept', 'pending_accept', '临期提醒：BK202606010009 截止日期6月15日，仅剩1天，请尽快处理', '时限：临期1天', { category: 'time', daysRemaining: 1 });
addProcess(11, 2, 'PERMISSION_DENIED', 'pending_accept', 'pending_accept', '权限检测：张班主任尝试操作非本人负责申请（实际为李班主任责任人），越权操作已拦截', '越权：操作人≠责任人', { category: 'permission', expectedOperatorId: 3, actualOperatorId: 2 });
addProcess(12, 4, 'STATUS_CONFLICT', 'pending_accept', 'rejected', '状态冲突驳回：版本不一致，检测到同一申请 BK202606010012 被多人同时推进（version冲突）', '状态冲突：乐观锁 version 不匹配', { category: 'status', version: 2, action: 'rejected' });

console.log(`[INIT] 已插入 ${procId - 1} 条过程记录和 ${auditId - 1} 条审计日志`);

console.log('[INIT] 开始插入异常记录...');
const insertEx = db.prepare(`
  INSERT INTO exception_records (id, applicationId, operatorId, category, reason, resolved, resolvedAt, createdAt)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);
const exceptions = [
  [1, 4, 1, 'material', '申请BK202606010004缺少家长签字附件，attachmentRequired=1但hasAttachment=0', 0, null, fmtDateTime(addDays(now, -5))],
  [2, 5, 3, 'material', '申请BK202606010005缺少请假证明材料，李班主任核验退回', 1, fmtDateTime(addDays(now, -5)), fmtDateTime(addDays(now, -9))],
  [3, 6, 4, 'material', '申请BK202606010006缺少课时核销记录和家长确认书，核验时发现材料不完整', 0, null, fmtDateTime(addDays(now, -2))],
  [4, 11, 2, 'permission', '申请BK202606010011检测到越权操作：张班主任(非指定责任人)尝试操作分配给李班主任的申请', 1, fmtDateTime(addDays(now, -8)), fmtDateTime(addDays(now, -8))],
  [5, 7, 1, 'permission', '申请BK202606010007异常：教务在未确认责任人情况下直接分配，流程权限合规性存疑', 0, null, fmtDateTime(addDays(now, -12))],
  [6, 7, 2, 'time', '申请BK202606010007逾期未处理：deadline=2026-06-10，已逾期4天，张班主任未接受', 0, null, fmtDateTime(addDays(now, -3))],
  [7, 8, 2, 'time', '申请BK202606010008逾期未处理：deadline=2026-06-08，已逾期6天，张班主任未完成核验', 0, null, fmtDateTime(addDays(now, -2))],
  [8, 12, 4, 'status', '申请BK202606010012状态冲突：检测到版本不一致，多人同时推进，已驳回等待处理', 0, null, fmtDateTime(addDays(now, -7))],
];
const insertExTx = db.transaction((list) => {
  for (const e of list) insertEx.run(...e);
});
insertExTx(exceptions);
console.log('[INIT] 已插入 8 条异常记录');

console.log('[INIT] 开始插入当日统计数据...');
const insertStat = db.prepare(`
  INSERT INTO statistics (id, date, total, completed, pending, rejected, overdue)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);
insertStat.run(1, '2026-06-14', 12, 2, 8, 1, 4);
console.log('[INIT] 已插入 1 条当日统计数据');

console.log('');
console.log('========================================');
console.log('  所有表行数统计:');
const tables = [
  { name: 'users', label: '用户表' },
  { name: 'makeup_applications', label: '补课申请表' },
  { name: 'attachments', label: '附件表' },
  { name: 'process_records', label: '过程记录表' },
  { name: 'audit_logs', label: '审计日志表' },
  { name: 'exception_records', label: '异常记录表' },
  { name: 'statistics', label: '统计表' },
];
for (const t of tables) {
  const count = db.prepare(`SELECT COUNT(*) as cnt FROM ${t.name}`).get().cnt;
  console.log(`  ${t.label} (${t.name}): ${count} 行`);
}
console.log('========================================');
console.log('');
console.log('  用户账号信息:');
console.log('  - 王教务(teacher_affairs): admin / admin123');
console.log('  - 张班主任(class_teacher): teacher_zhang / teacher123');
console.log('  - 李班主任(class_teacher): teacher_li / teacher123');
console.log('  - 王班主任(class_teacher): teacher_wang / teacher123');
console.log('  - 赵校长(principal): principal / principal123');
console.log('');
console.log('  补课申请场景覆盖:');
console.log('  场景一 正常流转: BK0001(已归档) / BK0002(待复核归档) / BK0003(核验中)');
console.log('  场景二 缺材料:   BK0004(待提交缺附件) / BK0005(已退回缺证明) / BK0006(核验缺材料)');
console.log('  场景三 超时:     BK0007(逾期4天) / BK0008(逾期6天) / BK0009(临期1天)');
console.log('  场景四 退回冲突: BK0010(校长退回) / BK0011(重新提交) / BK0012(驳回冲突)');
console.log('');
console.log('  数据库文件:', dbPath);
console.log('  启动命令: cd backend && npm run start:dev');
console.log('========================================');

db.close();
