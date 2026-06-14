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
      remark TEXT,
      evidence_required INTEGER DEFAULT 0,
      evidence_provided INTEGER DEFAULT 0,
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
      resolved INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now', 'localtime')),
      resolved_at TEXT,
      FOREIGN KEY (approval_id) REFERENCES decoration_approvals(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_approvals_status ON decoration_approvals(status);
    CREATE INDEX IF NOT EXISTS idx_approvals_handler ON decoration_approvals(current_handler);
    CREATE INDEX IF NOT EXISTS idx_approvals_deadline ON decoration_approvals(deadline);
    CREATE INDEX IF NOT EXISTS idx_records_approval ON processing_records(approval_id);
    CREATE INDEX IF NOT EXISTS idx_exceptions_approval ON exceptions(approval_id);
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
    const hash = bcrypt.hashSync(u.password, 10);
    insertUser.run(u.username, hash, u.real_name, u.role);
  }

  const approvals = [
    {
      approval_no: 'ZX20260601001',
      applicant_name: '陈先生',
      room_no: 'A栋1201',
      phone: '13800138001',
      decoration_type: '全屋装修',
      start_date: dayjs().format('YYYY-MM-DD'),
      end_date: dayjs().add(60, 'day').format('YYYY-MM-DD'),
      description: '全屋翻新改造，不改动承重墙',
      status: 'pending_accept',
      current_handler: 'weixiu',
      deadline: dayjs().add(2, 'day').format('YYYY-MM-DD HH:mm:ss'),
      warning_level: 'normal',
      created_by: 'kefu',
      materials_checked: 1,
      inspection_confirmed: 0
    },
    {
      approval_no: 'ZX20260601002',
      applicant_name: '刘女士',
      room_no: 'B栋0805',
      phone: '13800138002',
      decoration_type: '局部装修',
      start_date: dayjs().format('YYYY-MM-DD'),
      end_date: dayjs().add(30, 'day').format('YYYY-MM-DD'),
      description: '厨房和卫生间翻新',
      status: 'pending_accept',
      current_handler: 'weixiu',
      deadline: dayjs().add(2, 'day').format('YYYY-MM-DD HH:mm:ss'),
      warning_level: 'normal',
      created_by: 'kefu',
      materials_checked: 0,
      inspection_confirmed: 0
    },
    {
      approval_no: 'ZX20260601003',
      applicant_name: '王先生',
      room_no: 'C栋1503',
      phone: '13800138003',
      decoration_type: '精装改造',
      start_date: dayjs().subtract(5, 'day').format('YYYY-MM-DD'),
      end_date: dayjs().add(55, 'day').format('YYYY-MM-DD'),
      description: '精装房局部改造升级',
      status: 'accepted',
      current_handler: 'weixiu',
      deadline: dayjs().subtract(1, 'day').format('YYYY-MM-DD HH:mm:ss'),
      warning_level: 'overdue',
      created_by: 'kefu',
      materials_checked: 1,
      inspection_confirmed: 0
    },
    {
      approval_no: 'ZX20260601004',
      applicant_name: '赵女士',
      room_no: 'D栋0302',
      phone: '13800138004',
      decoration_type: '办公室装修',
      start_date: dayjs().subtract(10, 'day').format('YYYY-MM-DD'),
      end_date: dayjs().add(50, 'day').format('YYYY-MM-DD'),
      description: '小型办公室隔间与弱电施工',
      status: 'accepted',
      current_handler: 'weixiu',
      deadline: dayjs().add(1, 'day').format('YYYY-MM-DD HH:mm:ss'),
      warning_level: 'warning',
      created_by: 'kefu',
      materials_checked: 1,
      inspection_confirmed: 0
    }
  ];

  const insertApproval = db.prepare(`
    INSERT INTO decoration_approvals
    (approval_no, applicant_name, room_no, phone, decoration_type, start_date, end_date, description,
     status, current_handler, version, materials_checked, inspection_confirmed, deadline, warning_level, created_by)
    VALUES
    (@approval_no, @applicant_name, @room_no, @phone, @decoration_type, @start_date, @end_date, @description,
     @status, @current_handler, 1, @materials_checked, @inspection_confirmed, @deadline, @warning_level, @created_by)
  `);

  for (const a of approvals) {
    insertApproval.run(a);
  }

  const insertRecord = db.prepare(`
    INSERT INTO processing_records
    (approval_id, action, operator, operator_role, from_status, to_status, remark, version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const allApprovals = db.prepare('SELECT id, approval_no FROM decoration_approvals').all();
  for (const appr of allApprovals) {
    insertRecord.run(
      appr.id, 'create', 'kefu', 'registrar', null, 'pending_accept',
      '客服管家创建装修审批单', 1
    );
    if (appr.approval_no === 'ZX20260601003' || appr.approval_no === 'ZX20260601004') {
      insertRecord.run(
        appr.id, 'accept', 'weixiu', 'auditor', 'pending_accept', 'accepted',
        '维修主管接单处理', 1
      );
    }
  }

  const insertException = db.prepare(`
    INSERT INTO exceptions (approval_id, exception_type, reason, responsible_person)
    VALUES (?, ?, ?, ?)
  `);
  const appr2 = db.prepare("SELECT id FROM decoration_approvals WHERE approval_no = 'ZX20260601002'").get();
  const appr3 = db.prepare("SELECT id FROM decoration_approvals WHERE approval_no = 'ZX20260601003'").get();
  if (appr2) {
    insertException.run(appr2.id, 'material_missing', '缺少装修平面图纸和施工方案', 'kefu');
  }
  if (appr3) {
    insertException.run(appr3.id, 'timeout', '资料审核时限已逾期1天未完成', 'weixiu');
  }

  console.log('演示数据初始化完成');
}

export function initDatabase() {
  initTables();
  seedData();
  console.log('SQLite 数据库初始化完成');
}
