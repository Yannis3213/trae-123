const { getDb } = require('./db');

const PORT = 8009;
const FRONTEND_URL = 'http://localhost:3009';

const ROLES = {
  ADMIN_MANAGER: '行政经理',
  LOGISTICS_SUP: '后勤主管',
  ADMIN_CLERK: '行政专员',
  APPLICANT: '申请人'
};

const STATUS = {
  PENDING: '待审核',
  APPROVED: '审核通过',
  SYNCED: '已同步'
};

const STATUS_FLOW = {
  [STATUS.PENDING]: [STATUS.APPROVED],
  [STATUS.APPROVED]: [STATUS.SYNCED],
  [STATUS.SYNCED]: []
};

const ROLE_PERMISSIONS = {
  [ROLES.ADMIN_MANAGER]: {
    canReview: true,
    canArchive: true,
    canDeductStock: false,
    canCreate: false,
    statusTransition: { [STATUS.PENDING]: STATUS.APPROVED }
  },
  [ROLES.LOGISTICS_SUP]: {
    canReview: false,
    canArchive: false,
    canDeductStock: true,
    canCreate: true,
    statusTransition: { [STATUS.APPROVED]: STATUS.SYNCED }
  },
  [ROLES.ADMIN_CLERK]: {
    canReview: false,
    canArchive: false,
    canDeductStock: false,
    canCreate: true,
    statusTransition: {}
  },
  [ROLES.APPLICANT]: {
    canReview: false,
    canArchive: false,
    canDeductStock: false,
    canCreate: true,
    statusTransition: {}
  }
};

function authenticate(ctx) {
  const header = ctx.headers['x-user-id'] || ctx.request.headers['x-user-id'];
  if (!header) {
    return { ok: false, status: 401, message: '未提供用户凭证，请先登录' };
  }
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(header);
  if (!user) {
    return { ok: false, status: 401, message: '用户不存在或凭证无效' };
  }
  return { ok: true, user };
}

function getToday() {
  return new Date().toISOString().slice(0, 10);
}

function getDeadlineGroup(deadline) {
  const today = new Date(getToday());
  const d = new Date(deadline);
  const diff = Math.ceil((d - today) / (1000 * 60 * 60 * 24));
  if (diff < 0) return '逾期';
  if (diff <= 2) return '临期';
  return '正常';
}

function getRequestFull(db, id) {
  const req = db.prepare('SELECT * FROM supply_requests WHERE id = ?').get(id);
  if (!req) return null;
  req.items = db.prepare('SELECT * FROM request_items WHERE request_id = ?').all(id);
  req.attachments = db.prepare('SELECT * FROM attachments WHERE request_id = ?').all(id);
  req.records = db.prepare('SELECT * FROM processing_records WHERE request_id = ? ORDER BY created_at ASC').all(id);
  req.notes = db.prepare('SELECT * FROM audit_notes WHERE request_id = ? ORDER BY created_at ASC').all(id);
  req.deadline_group = getDeadlineGroup(req.deadline);
  return req;
}

module.exports = {
  PORT, FRONTEND_URL, ROLES, STATUS, STATUS_FLOW, ROLE_PERMISSIONS,
  authenticate, getToday, getDeadlineGroup, getRequestFull
};
