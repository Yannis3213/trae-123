import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import dayjs from 'dayjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.join(__dirname, '..', 'inspection.db');

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDB() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inspection_orders (
      id TEXT PRIMARY KEY,
      order_no TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      facility_name TEXT NOT NULL,
      facility_location TEXT NOT NULL,
      description TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      priority TEXT NOT NULL DEFAULT 'normal',
      created_by TEXT NOT NULL,
      created_by_name TEXT NOT NULL,
      current_handler TEXT,
      current_handler_name TEXT,
      deadline TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      inspection_evidence_count INTEGER NOT NULL DEFAULT 0,
      hazard_evidence_count INTEGER NOT NULL DEFAULT 0,
      rectification_evidence_count INTEGER NOT NULL DEFAULT 0,
      correction_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      type TEXT NOT NULL,
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      uploaded_by TEXT NOT NULL,
      uploaded_by_name TEXT NOT NULL,
      uploaded_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES inspection_orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS processing_records (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      action TEXT NOT NULL,
      from_status TEXT NOT NULL,
      to_status TEXT NOT NULL,
      operator_id TEXT NOT NULL,
      operator_name TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      handler_id TEXT,
      handler_name TEXT,
      reason TEXT,
      remark TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES inspection_orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_notes (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      content TEXT NOT NULL,
      operator_id TEXT NOT NULL,
      operator_name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES inspection_orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS exception_logs (
      id TEXT PRIMARY KEY,
      order_id TEXT,
      batch_id TEXT,
      type TEXT NOT NULL,
      reason TEXT NOT NULL,
      operator_id TEXT,
      operator_name TEXT,
      timeout_handler_id TEXT,
      timeout_handler_name TEXT,
      created_at TEXT NOT NULL
    );
  `);

  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  if (userCount === 0) {
    seedData();
  }

  return db;
}

function seedData() {
  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');

  const users = [
    { id: 'u1', username: 'ticket1', name: '张票务', role: 'ticket_clerk' },
    { id: 'u2', username: 'dispatch1', name: '李调度', role: 'site_dispatcher' },
    { id: 'u3', username: 'manager1', name: '王经理', role: 'scenic_manager' }
  ];

  const insertUser = db.prepare(`
    INSERT INTO users (id, username, name, role, created_at)
    VALUES (@id, @username, @name, @role, @created_at)
  `);

  for (const user of users) {
    insertUser.run({ ...user, created_at: now });
  }

  const orders = [
    {
      id: 'o1',
      order_no: 'INSP-2026-001',
      title: '过山车月度安全巡检',
      facility_name: '疯狂过山车',
      facility_location: 'A区- thrill园区',
      description: '月度例行安全巡检，检查轨道、制动系统、安全压杆',
      status: 'draft',
      priority: 'high',
      created_by: 'u1',
      created_by_name: '张票务',
      current_handler: 'u1',
      current_handler_name: '张票务',
      deadline: dayjs().add(3, 'day').format('YYYY-MM-DD'),
      inspection_evidence_count: 2,
      hazard_evidence_count: 1,
      rectification_evidence_count: 0,
      correction_count: 0
    },
    {
      id: 'o2',
      order_no: 'INSP-2026-002',
      title: '摩天轮周度巡检',
      facility_name: '幸福摩天轮',
      facility_location: 'B区-浪漫园区',
      description: '周度巡检，检查座舱、传动系统、灯光',
      status: 'pending_confirm',
      priority: 'normal',
      created_by: 'u1',
      created_by_name: '张票务',
      current_handler: 'u3',
      current_handler_name: '王经理',
      deadline: dayjs().add(1, 'day').format('YYYY-MM-DD'),
      inspection_evidence_count: 3,
      hazard_evidence_count: 0,
      rectification_evidence_count: 2,
      correction_count: 0
    },
    {
      id: 'o3',
      order_no: 'INSP-2026-003',
      title: '旋转木马月度巡检',
      facility_name: '旋转木马',
      facility_location: 'C区-亲子园区',
      description: '月度巡检，经理已确认归档',
      status: 'archived',
      priority: 'low',
      created_by: 'u1',
      created_by_name: '张票务',
      current_handler: 'u3',
      current_handler_name: '王经理',
      deadline: dayjs().subtract(2, 'day').format('YYYY-MM-DD'),
      inspection_evidence_count: 4,
      hazard_evidence_count: 1,
      rectification_evidence_count: 3,
      correction_count: 0
    },
    {
      id: 'o4',
      order_no: 'INSP-2026-004',
      title: '碰碰车安全巡检',
      facility_name: '碰碰车场',
      facility_location: 'A区- thrill园区',
      description: '安全巡检，缺整改复查证据，已退回补正',
      status: 'draft',
      priority: 'high',
      created_by: 'u1',
      created_by_name: '张票务',
      current_handler: 'u1',
      current_handler_name: '张票务',
      deadline: dayjs().add(5, 'day').format('YYYY-MM-DD'),
      inspection_evidence_count: 2,
      hazard_evidence_count: 2,
      rectification_evidence_count: 0,
      correction_count: 2
    },
    {
      id: 'o5',
      order_no: 'INSP-2026-005',
      title: '激流勇进巡检',
      facility_name: '激流勇进',
      facility_location: 'A区- thrill园区',
      description: '临期处理中',
      status: 'draft',
      priority: 'normal',
      created_by: 'u1',
      created_by_name: '张票务',
      current_handler: 'u1',
      current_handler_name: '张票务',
      deadline: dayjs().add(2, 'hour').format('YYYY-MM-DD'),
      inspection_evidence_count: 1,
      hazard_evidence_count: 0,
      rectification_evidence_count: 0,
      correction_count: 0
    },
    {
      id: 'o6',
      order_no: 'INSP-2026-006',
      title: '海盗船季度巡检',
      facility_name: '海盗船',
      facility_location: 'A区- thrill园区',
      description: '季度巡检，已逾期，现场调度待复核',
      status: 'pending_review',
      priority: 'high',
      created_by: 'u1',
      created_by_name: '张票务',
      current_handler: 'u2',
      current_handler_name: '李调度',
      deadline: dayjs().subtract(3, 'day').format('YYYY-MM-DD'),
      inspection_evidence_count: 2,
      hazard_evidence_count: 1,
      rectification_evidence_count: 1,
      correction_count: 0
    }
  ];

  const insertOrder = db.prepare(`
    INSERT INTO inspection_orders (
      id, order_no, title, facility_name, facility_location, description,
      status, priority, created_by, created_by_name, current_handler,
      current_handler_name, deadline, version,
      inspection_evidence_count, hazard_evidence_count, rectification_evidence_count,
      correction_count, created_at, updated_at
    ) VALUES (
      @id, @order_no, @title, @facility_name, @facility_location, @description,
      @status, @priority, @created_by, @created_by_name, @current_handler,
      @current_handler_name, @deadline, @version,
      @inspection_evidence_count, @hazard_evidence_count, @rectification_evidence_count,
      @correction_count, @created_at, @updated_at
    )
  `);

  for (const order of orders) {
    insertOrder.run({
      ...order,
      version: 1,
      created_at: now,
      updated_at: now
    });
  }

  const attachments = [
    { id: 'a1', order_id: 'o1', type: 'inspection', name: '轨道检查照片1.jpg', url: '/evidence/o1-inspection-1.jpg' },
    { id: 'a2', order_id: 'o1', type: 'inspection', name: '制动系统检测报告.pdf', url: '/evidence/o1-inspection-2.pdf' },
    { id: 'a3', order_id: 'o1', type: 'hazard', name: '安全压杆磨损照片.jpg', url: '/evidence/o1-hazard-1.jpg' },
    { id: 'a4', order_id: 'o2', type: 'inspection', name: '座舱检查.jpg', url: '/evidence/o2-inspection-1.jpg' },
    { id: 'a5', order_id: 'o2', type: 'inspection', name: '传动系统检测.pdf', url: '/evidence/o2-inspection-2.pdf' },
    { id: 'a6', order_id: 'o2', type: 'inspection', name: '灯光测试.jpg', url: '/evidence/o2-inspection-3.jpg' },
    { id: 'a7', order_id: 'o2', type: 'rectification', name: '整改后照片1.jpg', url: '/evidence/o2-rectification-1.jpg' },
    { id: 'a8', order_id: 'o2', type: 'rectification', name: '复检报告.pdf', url: '/evidence/o2-rectification-2.pdf' },
    { id: 'a9', order_id: 'o3', type: 'inspection', name: '巡检照片1.jpg', url: '/evidence/o3-inspection-1.jpg' },
    { id: 'a10', order_id: 'o3', type: 'inspection', name: '巡检照片2.jpg', url: '/evidence/o3-inspection-2.jpg' },
    { id: 'a11', order_id: 'o3', type: 'inspection', name: '检测报告.pdf', url: '/evidence/o3-inspection-3.pdf' },
    { id: 'a12', order_id: 'o3', type: 'inspection', name: '安全测试记录.xlsx', url: '/evidence/o3-inspection-4.xlsx' },
    { id: 'a13', order_id: 'o3', type: 'hazard', name: '隐患照片.jpg', url: '/evidence/o3-hazard-1.jpg' },
    { id: 'a14', order_id: 'o3', type: 'rectification', name: '整改后1.jpg', url: '/evidence/o3-rectification-1.jpg' },
    { id: 'a15', order_id: 'o3', type: 'rectification', name: '整改后2.jpg', url: '/evidence/o3-rectification-2.jpg' },
    { id: 'a16', order_id: 'o3', type: 'rectification', name: '复查报告.pdf', url: '/evidence/o3-rectification-3.pdf' },
    { id: 'a17', order_id: 'o4', type: 'inspection', name: '车场巡检1.jpg', url: '/evidence/o4-inspection-1.jpg' },
    { id: 'a18', order_id: 'o4', type: 'inspection', name: '车场巡检2.jpg', url: '/evidence/o4-inspection-2.jpg' },
    { id: 'a19', order_id: 'o4', type: 'hazard', name: '保险杠损坏.jpg', url: '/evidence/o4-hazard-1.jpg' },
    { id: 'a20', order_id: 'o4', type: 'hazard', name: '电线裸露.jpg', url: '/evidence/o4-hazard-2.jpg' },
    { id: 'a21', order_id: 'o5', type: 'inspection', name: '水道检查.jpg', url: '/evidence/o5-inspection-1.jpg' },
    { id: 'a22', order_id: 'o6', type: 'inspection', name: '船体检查.jpg', url: '/evidence/o6-inspection-1.jpg' },
    { id: 'a23', order_id: 'o6', type: 'inspection', name: '摆臂检测.pdf', url: '/evidence/o6-inspection-2.pdf' },
    { id: 'a24', order_id: 'o6', type: 'hazard', name: '安全带磨损.jpg', url: '/evidence/o6-hazard-1.jpg' },
    { id: 'a25', order_id: 'o6', type: 'rectification', name: '安全带更换记录.pdf', url: '/evidence/o6-rectification-1.pdf' }
  ];

  const insertAttachment = db.prepare(`
    INSERT INTO attachments (id, order_id, type, name, url, version, uploaded_by, uploaded_by_name, uploaded_at)
    VALUES (@id, @order_id, @type, @name, @url, @version, @uploadedBy, @uploadedByName, @uploadedAt)
  `);

  for (const att of attachments) {
    insertAttachment.run({
      ...att,
      version: 1,
      uploadedBy: 'u1',
      uploadedByName: '张票务',
      uploadedAt: now
    });
  }

  const records = [
    {
      id: 'r1', order_id: 'o2', action: 'create',
      from_status: 'none', to_status: 'draft',
      operator_id: 'u1', operator_name: '张票务', operator_role: 'ticket_clerk',
      handler_id: null, handler_name: null, reason: null,
      remark: '创建摩天轮巡检单'
    },
    {
      id: 'r2', order_id: 'o2', action: 'submit',
      from_status: 'draft', to_status: 'pending_review',
      operator_id: 'u1', operator_name: '张票务', operator_role: 'ticket_clerk',
      handler_id: null, handler_name: null, reason: null,
      remark: '提交待复核'
    },
    {
      id: 'r3', order_id: 'o2', action: 'review_pass',
      from_status: 'pending_review', to_status: 'pending_confirm',
      operator_id: 'u2', operator_name: '李调度', operator_role: 'site_dispatcher',
      handler_id: null, handler_name: null, reason: null,
      remark: '复核通过，待经理确认'
    },
    {
      id: 'r4', order_id: 'o3', action: 'create',
      from_status: 'none', to_status: 'draft',
      operator_id: 'u1', operator_name: '张票务', operator_role: 'ticket_clerk',
      handler_id: null, handler_name: null, reason: null,
      remark: '创建设施巡检单'
    },
    {
      id: 'r5', order_id: 'o3', action: 'submit',
      from_status: 'draft', to_status: 'pending_review',
      operator_id: 'u1', operator_name: '张票务', operator_role: 'ticket_clerk',
      handler_id: null, handler_name: null, reason: null,
      remark: '提交巡检单，申请复核'
    },
    {
      id: 'r6', order_id: 'o3', action: 'review_pass',
      from_status: 'pending_review', to_status: 'pending_confirm',
      operator_id: 'u2', operator_name: '李调度', operator_role: 'site_dispatcher',
      handler_id: null, handler_name: null, reason: null,
      remark: '复核通过'
    },
    {
      id: 'r7', order_id: 'o3', action: 'manager_confirm',
      from_status: 'pending_confirm', to_status: 'archived',
      operator_id: 'u3', operator_name: '王经理', operator_role: 'scenic_manager',
      handler_id: null, handler_name: null, reason: null,
      remark: '经理确认归档'
    },
    {
      id: 'r8', order_id: 'o4', action: 'create',
      from_status: 'none', to_status: 'draft',
      operator_id: 'u1', operator_name: '张票务', operator_role: 'ticket_clerk',
      handler_id: null, handler_name: null, reason: null,
      remark: '创建碰碰车巡检'
    },
    {
      id: 'r9', order_id: 'o4', action: 'submit',
      from_status: 'draft', to_status: 'pending_review',
      operator_id: 'u1', operator_name: '张票务', operator_role: 'ticket_clerk',
      handler_id: null, handler_name: null, reason: null,
      remark: '提交待复核（缺整改证据）'
    },
    {
      id: 'r10', order_id: 'o4', action: 'return',
      from_status: 'pending_review', to_status: 'draft',
      operator_id: 'u2', operator_name: '李调度', operator_role: 'site_dispatcher',
      handler_id: 'u1', handler_name: '张票务', reason: '缺整改复查证据，请补正后重新提交',
      remark: '缺整改复查证据，请补正后重新提交'
    },
    {
      id: 'r11', order_id: 'o4', action: 'correct_save',
      from_status: 'draft', to_status: 'draft',
      operator_id: 'u1', operator_name: '张票务', operator_role: 'ticket_clerk',
      handler_id: null, handler_name: null, reason: null,
      remark: '补正保存：更新描述信息'
    },
    {
      id: 'r12', order_id: 'o6', action: 'create',
      from_status: 'none', to_status: 'draft',
      operator_id: 'u1', operator_name: '张票务', operator_role: 'ticket_clerk',
      handler_id: null, handler_name: null, reason: null,
      remark: '创建海盗船巡检'
    },
    {
      id: 'r13', order_id: 'o6', action: 'submit',
      from_status: 'draft', to_status: 'pending_review',
      operator_id: 'u1', operator_name: '张票务', operator_role: 'ticket_clerk',
      handler_id: null, handler_name: null, reason: null,
      remark: '提交待复核'
    }
  ];

  const insertRecord = db.prepare(`
    INSERT INTO processing_records (
      id, order_id, action, from_status, to_status,
      operator_id, operator_name, operator_role, handler_id, handler_name, reason, remark, created_at
    ) VALUES (
      @id, @order_id, @action, @from_status, @to_status,
      @operator_id, @operator_name, @operator_role, @handler_id, @handler_name, @reason, @remark, @created_at
    )
  `);

  for (const record of records) {
    insertRecord.run({ ...record, created_at: now });
  }

  const auditNotes = [
    { id: 'n1', order_id: 'o3', content: '整改完成情况良好，建议归档', operator_id: 'u2', operator_name: '李调度' },
    { id: 'n2', order_id: 'o4', content: '缺整改复查证据，请补正后重新提交', operator_id: 'u2', operator_name: '李调度' },
    { id: 'n3', order_id: 'o3', content: '确认无误，同意归档', operator_id: 'u3', operator_name: '王经理' }
  ];

  const insertNote = db.prepare(`
    INSERT INTO audit_notes (id, order_id, content, operator_id, operator_name, created_at)
    VALUES (@id, @order_id, @content, @operator_id, @operator_name, @created_at)
  `);

  for (const note of auditNotes) {
    insertNote.run({ ...note, created_at: now });
  }

  const exceptionLogs = [
    {
      id: 'e1', order_id: 'o4', type: 'missing_evidence',
      reason: '存在隐患但缺少整改复查证据',
      operator_id: 'u2', operator_name: '李调度',
      timeout_handler_id: null, timeout_handler_name: null
    },
    {
      id: 'e2', order_id: 'o4', type: 'return_for_correction',
      reason: '退回补正：缺整改复查证据，请补正后重新提交',
      operator_id: 'u2', operator_name: '李调度',
      timeout_handler_id: 'u1', timeout_handler_name: '张票务'
    }
  ];

  const insertException = db.prepare(`
    INSERT INTO exception_logs (id, order_id, batch_id, type, reason, operator_id, operator_name, timeout_handler_id, timeout_handler_name, created_at)
    VALUES (@id, @order_id, @batchId, @type, @reason, @operator_id, @operator_name, @timeout_handler_id, @timeout_handler_name, @created_at)
  `);

  for (const ex of exceptionLogs) {
    insertException.run({ ...ex, batchId: null, created_at: now });
  }
}

export default db;
