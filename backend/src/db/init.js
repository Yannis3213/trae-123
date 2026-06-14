import db from './index.js';
import bcrypt from 'bcryptjs';
import dayjs from 'dayjs';

export function initTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      real_name TEXT NOT NULL,
      role TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS decoration_approvals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      approval_no TEXT UNIQUE NOT NULL,
      applicant_name TEXT NOT NULL,
      room_no TEXT NOT NULL,
      phone TEXT NOT NULL,
      decoration_type TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      description TEXT,
      status TEXT NOT NULL DEFAULT 'pending_accept',
      current_handler TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      materials_checked INTEGER DEFAULT 0,
      inspection_confirmed INTEGER DEFAULT 0,
      deadline TEXT,
      warning_level TEXT DEFAULT 'normal',
      created_by TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      approval_id INTEGER NOT NULL,
      file_name TEXT NOT NULL,
      file_type TEXT NOT NULL,
      category TEXT DEFAULT 'material',
      is_evidence INTEGER DEFAULT 0,
      uploaded_by TEXT NOT NULL,
      uploaded_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (approval_id) REFERENCES decoration_approvals(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS processing_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      approval_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      operator TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      from_version INTEGER,
      to_version INTEGER,
      remark TEXT,
      evidence_required INTEGER DEFAULT 0,
      evidence_provided INTEGER DEFAULT 0,
      exception_resolved INTEGER DEFAULT 0,
      version INTEGER NOT NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (approval_id) REFERENCES decoration_approvals(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      approval_id INTEGER NOT NULL,
      note TEXT NOT NULL,
      operator TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (approval_id) REFERENCES decoration_approvals(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS exceptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      approval_id INTEGER NOT NULL,
      exception_type TEXT NOT NULL,
      reason TEXT NOT NULL,
      responsible_person TEXT,
      responsible_role TEXT,
      from_status TEXT,
      to_status TEXT,
      resolved INTEGER DEFAULT 0,
      resolved_by TEXT,
      failure_tip TEXT,
      result TEXT,
      version INTEGER DEFAULT 1,
      from_version INTEGER,
      to_version INTEGER,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      resolved_at TEXT,
      FOREIGN KEY (approval_id) REFERENCES decoration_approvals(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS correction_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      approval_id INTEGER NOT NULL,
      exception_id INTEGER,
      correction_type TEXT NOT NULL,
      correction_content TEXT NOT NULL,
      attachments_json TEXT,
      operator TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      before_status TEXT,
      after_status TEXT,
      version INTEGER DEFAULT 1,
      from_version INTEGER,
      to_version INTEGER,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (approval_id) REFERENCES decoration_approvals(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_approvals_status ON decoration_approvals(status);
    CREATE INDEX IF NOT EXISTS idx_approvals_handler ON decoration_approvals(current_handler);
    CREATE INDEX IF NOT EXISTS idx_approvals_deadline ON decoration_approvals(deadline);
    CREATE INDEX IF NOT EXISTS idx_records_approval ON processing_records(approval_id);
    CREATE INDEX IF NOT EXISTS idx_exceptions_approval ON exceptions(approval_id);
    CREATE INDEX IF NOT EXISTS idx_corrections_approval ON correction_records(approval_id);
    CREATE INDEX IF NOT EXISTS idx_attachments_approval ON attachments(approval_id);
  `);
}

export function seedData() {
  const userCount = db.prepare('SELECT COUNT(*) as cnt FROM users').get().cnt;
  if (userCount > 0) return;

  const users = [
    { username: 'kefu', password: '123456', real_name: '张管家', role: 'registrar' },
    { username: 'weixiu', password: '123456', real_name: '李主管', role: 'auditor' },
    { username: 'xiangmu', password: '123456', real_name: '王经理', role: 'reviewer' }
  ];
  const insertUser = db.prepare(
    'INSERT INTO users (username, password, real_name, role) VALUES (?, ?, ?, ?)'
  );
  for (const u of users) {
    insertUser.run(u.username, bcrypt.hashSync(u.password, 10), u.real_name, u.role);
  }

  const approvals = [
    {
      approval_no: 'ZX20260614001',
      applicant_name: '陈先生',
      room_no: 'A栋1201',
      phone: '13800138001',
      decoration_type: '全屋装修',
      start_date: dayjs().format('YYYY-MM-DD'),
      end_date: dayjs().add(60, 'day').format('YYYY-MM-DD'),
      description: '全屋翻新改造，不改动承重墙，材料齐全已上传',
      status: 'reviewing',
      current_handler: 'xiangmu',
      deadline: dayjs().add(1, 'day').format('YYYY-MM-DD HH:mm:ss'),
      warning_level: 'normal',
      created_by: 'kefu',
      materials_checked: 1,
      inspection_confirmed: 1,
      version: 5
    },
    {
      approval_no: 'ZX20260614002',
      applicant_name: '刘女士',
      room_no: 'B栋0805',
      phone: '13800138002',
      decoration_type: '局部装修',
      start_date: dayjs().format('YYYY-MM-DD'),
      end_date: dayjs().add(30, 'day').format('YYYY-MM-DD'),
      description: '厨房和卫生间翻新',
      status: 'returned',
      current_handler: 'kefu',
      deadline: null,
      warning_level: 'normal',
      created_by: 'kefu',
      materials_checked: 0,
      inspection_confirmed: 0,
      version: 3
    },
    {
      approval_no: 'ZX20260614003',
      applicant_name: '王先生',
      room_no: 'C栋1503',
      phone: '13800138003',
      decoration_type: '精装改造',
      start_date: dayjs().subtract(10, 'day').format('YYYY-MM-DD'),
      end_date: dayjs().add(50, 'day').format('YYYY-MM-DD'),
      description: '精装房局部改造升级，审核节点超时未处理',
      status: 'accepted',
      current_handler: 'weixiu',
      deadline: dayjs().subtract(2, 'day').format('YYYY-MM-DD HH:mm:ss'),
      warning_level: 'overdue',
      created_by: 'kefu',
      materials_checked: 0,
      inspection_confirmed: 0,
      version: 2
    },
    {
      approval_no: 'ZX20260614004',
      applicant_name: '赵女士',
      room_no: 'D栋0302',
      phone: '13800138004',
      decoration_type: '办公室装修',
      start_date: dayjs().subtract(15, 'day').format('YYYY-MM-DD'),
      end_date: dayjs().add(45, 'day').format('YYYY-MM-DD'),
      description: '小型办公室隔间与弱电施工（曾经退回补正，当前存在状态冲突样例）',
      status: 'pending_accept',
      current_handler: 'weixiu',
      deadline: dayjs().add(6, 'hour').format('YYYY-MM-DD HH:mm:ss'),
      warning_level: 'warning',
      created_by: 'kefu',
      materials_checked: 1,
      inspection_confirmed: 0,
      version: 4
    },
    {
      approval_no: 'ZX20260614005',
      applicant_name: '孙先生',
      room_no: 'E栋2206',
      phone: '13800138005',
      decoration_type: '别墅精装修',
      start_date: dayjs().subtract(20, 'day').format('YYYY-MM-DD'),
      end_date: dayjs().add(100, 'day').format('YYYY-MM-DD'),
      description: '别墅全案精装修，已完成全流程验收',
      status: 'passed',
      current_handler: null,
      deadline: null,
      warning_level: 'normal',
      created_by: 'kefu',
      materials_checked: 1,
      inspection_confirmed: 1,
      version: 7
    }
  ];

  const insertApproval = db.prepare(`
    INSERT INTO decoration_approvals
    (approval_no, applicant_name, room_no, phone, decoration_type, start_date, end_date, description,
     status, current_handler, version, materials_checked, inspection_confirmed, deadline, warning_level, created_by)
    VALUES
    (@approval_no, @applicant_name, @room_no, @phone, @decoration_type, @start_date, @end_date, @description,
     @status, @current_handler, @version, @materials_checked, @inspection_confirmed, @deadline, @warning_level, @created_by)
  `);
  for (const a of approvals) insertApproval.run(a);

  const approvalMap = {};
  db.prepare('SELECT id, approval_no FROM decoration_approvals').all().forEach(r => {
    approvalMap[r.approval_no] = r.id;
  });

  const insertAttachment = db.prepare(`
    INSERT INTO attachments (approval_id, file_name, file_type, category, is_evidence, uploaded_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const attachmentsDef = [
    ['ZX20260614001', '装修平面图纸.pdf', 'pdf', 'material', 0, 'kefu'],
    ['ZX20260614001', '施工方案.docx', 'docx', 'material', 0, 'kefu'],
    ['ZX20260614001', '业主身份证.jpg', 'jpg', 'material', 0, 'kefu'],
    ['ZX20260614001', '装修承诺书.pdf', 'pdf', 'material', 0, 'kefu'],
    ['ZX20260614001', '现场巡检照片A.jpg', 'jpg', 'inspection', 1, 'weixiu'],
    ['ZX20260614001', '现场巡检照片B.jpg', 'jpg', 'inspection', 1, 'weixiu'],
    ['ZX20260614002', '业主身份证.jpg', 'jpg', 'material', 0, 'kefu'],
    ['ZX20260614003', '装修平面图纸.pdf', 'pdf', 'material', 0, 'kefu'],
    ['ZX20260614003', '施工方案.docx', 'docx', 'material', 0, 'kefu'],
    ['ZX20260614004', '装修平面图纸.pdf', 'pdf', 'material', 0, 'kefu'],
    ['ZX20260614004', '施工方案-补正版.docx', 'docx', 'material', 0, 'kefu'],
    ['ZX20260614005', '装修平面图纸.pdf', 'pdf', 'material', 0, 'kefu'],
    ['ZX20260614005', '施工方案.docx', 'docx', 'material', 0, 'kefu'],
    ['ZX20260614005', '巡检记录全套.pdf', 'pdf', 'inspection', 1, 'weixiu'],
    ['ZX20260614005', '竣工照片.jpg', 'jpg', 'inspection', 1, 'weixiu'],
  ];
  for (const [no, fn, ft, cat, isEv, by] of attachmentsDef) {
    insertAttachment.run(approvalMap[no], fn, ft, cat, isEv, by);
  }

  const insertRecord = db.prepare(`
    INSERT INTO processing_records
    (approval_id, action, operator, operator_role, from_status, to_status, from_version, to_version,
     remark, evidence_required, evidence_provided, exception_resolved, version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  function addRecord(no, action, op, opRole, fs, ts, fv, tv, remark, er, ep, exr, ver) {
    insertRecord.run(approvalMap[no], action, op, opRole, fs, ts, fv, tv, remark, er, ep, exr, ver);
  }

  addRecord('ZX20260614001', 'create', 'kefu', 'registrar', null, 'pending_accept', null, 1, '张管家创建全屋装修审批单，附件齐全', 0, 0, 0, 1);
  addRecord('ZX20260614001', 'accept', 'weixiu', 'auditor', 'pending_accept', 'accepted', 1, 2, '李主管接单，启动资料审核', 0, 0, 0, 2);
  addRecord('ZX20260614001', 'material_check', 'weixiu', 'auditor', 'accepted', 'material_approved', 2, 3, '资料审核：图纸/方案/身份证/承诺书齐全', 0, 0, 0, 3);
  addRecord('ZX20260614001', 'inspection', 'weixiu', 'auditor', 'material_approved', 'reviewing', 3, 4, '现场巡检：承重墙未动、水电改造合规，已上传证据', 1, 1, 0, 4);
  addRecord('ZX20260614001', 'submit_review', 'weixiu', 'auditor', 'reviewing', 'reviewing', 4, 5, '提交项目经理复核', 0, 0, 0, 5);

  addRecord('ZX20260614002', 'create', 'kefu', 'registrar', null, 'pending_accept', null, 1, '创建局部装修（厨房卫生间）申请，图纸待补', 0, 0, 0, 1);
  addRecord('ZX20260614002', 'accept', 'weixiu', 'auditor', 'pending_accept', 'accepted', 1, 2, '接单审核', 0, 0, 0, 2);
  addRecord('ZX20260614002', 'return', 'weixiu', 'auditor', 'accepted', 'returned', 2, 3, '退回补正：缺少装修平面图纸和施工方案', 0, 0, 0, 3);

  addRecord('ZX20260614003', 'create', 'kefu', 'registrar', null, 'pending_accept', null, 1, '精装改造申请', 0, 0, 0, 1);
  addRecord('ZX20260614003', 'accept', 'weixiu', 'auditor', 'pending_accept', 'accepted', 1, 2, '李主管接单（后超时未处理）', 0, 0, 0, 2);

  addRecord('ZX20260614004', 'create', 'kefu', 'registrar', null, 'pending_accept', null, 1, '办公室装修初次提交', 0, 0, 0, 1);
  addRecord('ZX20260614004', 'accept', 'weixiu', 'auditor', 'pending_accept', 'accepted', 1, 2, '接单审核', 0, 0, 0, 2);
  addRecord('ZX20260614004', 'return', 'weixiu', 'auditor', 'accepted', 'returned', 2, 3, '退回补正：施工方案未盖章', 0, 0, 0, 3);
  addRecord('ZX20260614004', 'resubmit', 'kefu', 'registrar', 'returned', 'pending_accept', 3, 4, '补正后重新提交（已上传施工方案-补正版），当前状态冲突样例', 0, 0, 1, 4);

  addRecord('ZX20260614005', 'create', 'kefu', 'registrar', null, 'pending_accept', null, 1, '别墅精装修全流程样例', 0, 0, 0, 1);
  addRecord('ZX20260614005', 'accept', 'weixiu', 'auditor', 'pending_accept', 'accepted', 1, 2, '接单', 0, 0, 0, 2);
  addRecord('ZX20260614005', 'material_check', 'weixiu', 'auditor', 'accepted', 'material_approved', 2, 3, '资料齐全通过', 0, 0, 0, 3);
  addRecord('ZX20260614005', 'inspection', 'weixiu', 'auditor', 'material_approved', 'inspection_confirmed', 3, 4, '巡检确认', 1, 1, 0, 4);
  addRecord('ZX20260614005', 'submit_review', 'weixiu', 'auditor', 'inspection_confirmed', 'reviewing', 4, 5, '提交复核', 0, 0, 0, 5);
  addRecord('ZX20260614005', 'audit_review', 'xiangmu', 'reviewer', 'reviewing', 'reviewing', 5, 6, '项目经理复核中', 0, 0, 0, 6);
  addRecord('ZX20260614005', 'pass', 'xiangmu', 'reviewer', 'reviewing', 'passed', 6, 7, '复核通过，验收归档', 0, 0, 1, 7);

  const insertException = db.prepare(`
    INSERT INTO exceptions
    (approval_id, exception_type, reason, responsible_person, responsible_role, from_status, to_status,
     resolved, resolved_by, created_at, resolved_at, failure_tip, result, version, from_version, to_version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  function addException(no, typ, reason, resp, respRole, fs, ts, resolved, by, ca, ra, tip, res, ver, fv, tv) {
    insertException.run(approvalMap[no], typ, reason, resp, respRole, fs, ts, resolved, by, ca, ra, tip, res, ver, fv, tv);
  }

  addException(
    'ZX20260614002',
    'material_missing', '缺少装修平面图纸和施工方案，资料不全无法审核',
    'kefu', 'registrar', 'accepted', 'returned',
    0, null,
    dayjs().subtract(2, 'hour').format('YYYY-MM-DD HH:mm:ss'),
    null,
    '需要客服管家张管家补正装修申请材料（平面图纸、施工方案、业主身份证、装修承诺书）后再流转',
    '退回流转：已接单 → 退回补正，等待补正后重新提交',
    3, 2, 3
  );
  addException(
    'ZX20260614003',
    'timeout', '维修主管接单后，资料审核节点超时 2 天未处理',
    'weixiu', 'auditor', 'accepted', 'material_approved',
    0, null,
    dayjs('2026-06-12 10:00:00').format('YYYY-MM-DD HH:mm:ss'),
    null,
    '节点已逾期，当前责任人：李主管（维修主管）',
    '逾期拦截：已接单 → 资料审核通过 被拦截',
    2, 2, 3
  );
  addException(
    'ZX20260614004',
    'returned_correction', '施工方案未加盖装修公司公章，需补正后重新提交',
    'kefu', 'registrar', 'accepted', 'returned',
    1, 'kefu',
    dayjs().subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'),
    dayjs().subtract(12, 'hour').format('YYYY-MM-DD HH:mm:ss'),
    '需要客服管家张管家补正装修申请材料后再流转',
    '退回流转：已接单 → 退回补正，等待补正后重新提交',
    3, 2, 3
  );
  addException(
    'ZX20260614004',
    'status_conflict', '版本冲突：存在客户端旧版本尝试提交，需刷新后重新操作',
    'kefu', 'registrar', 'returned', 'pending_accept',
    1, 'kefu',
    dayjs().subtract(6, 'hour').format('YYYY-MM-DD HH:mm:ss'),
    dayjs().subtract(5, 'hour').format('YYYY-MM-DD HH:mm:ss'),
    '请刷新页面获取最新数据后再操作',
    '版本冲突：退回补正 → 待接单 被乐观锁拦截，原值保留不变',
    3, 3, 4
  );
  addException(
    'ZX20260614003',
    'timeout_warning', '当前节点剩余时间不足，请责任人李主管立即处理',
    'weixiu', 'auditor', 'accepted', 'material_approved',
    0, null,
    dayjs().subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'),
    null,
    '节点已临期，当前责任人：李主管（维修主管）',
    '临期提醒：已接单 → 资料审核通过 剩余时间不足',
    2, 2, 3
  );

  const insertCorrection = db.prepare(`
    INSERT INTO correction_records
    (approval_id, exception_id, correction_type, correction_content, attachments_json,
     operator, operator_role, before_status, after_status, version, from_version, to_version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const excFor004 = db.prepare(
    "SELECT id FROM exceptions WHERE approval_id = ? AND exception_type = 'returned_correction'"
  ).get(approvalMap['ZX20260614004']);
  if (excFor004) {
    insertCorrection.run(
      approvalMap['ZX20260614004'],
      excFor004.id,
      'material_correction',
      '重新上传了《施工方案-补正版.docx》，已补盖装修公司鲜章并由业主签字确认',
      JSON.stringify([{ file_name: '施工方案-补正版.docx', file_type: 'docx' }]),
      'kefu', 'registrar',
      'returned', 'pending_accept',
      4, 3, 4
    );
  }

  const insertAudit = db.prepare('INSERT INTO audit_notes (approval_id, note, operator) VALUES (?, ?, ?)');
  insertAudit.run(approvalMap['ZX20260614001'], '别墅样例对照参考：资料齐全+证据齐全+流程完整，月底正常归档即可', 'xiangmu');
  insertAudit.run(approvalMap['ZX20260614002'], '重点关注：退回补正中，客服管家张管家需在月底前完成图纸补正', 'xiangmu');
  insertAudit.run(approvalMap['ZX20260614003'], '⚠️ 超时预警：李主管需优先处理此单，避免月底考核扣分', 'xiangmu');
  insertAudit.run(approvalMap['ZX20260614004'], '状态冲突样例：客户端版本V3 vs 服务端V4，模拟多窗口同时提交场景', 'xiangmu');
  insertAudit.run(approvalMap['ZX20260614005'], '✅ 已归档：别墅全流程，月底统计可纳入验收通过分组', 'xiangmu');

  console.log('演示数据初始化完成（5张单据 + 15个附件 + 24条处理记录 + 5条审计备注 + 5条异常 + 1条补正记录）');
}

export function initDatabase() {
  initTables();
  seedData();
  console.log('SQLite 数据库初始化完成（含补正记录表）');
}
