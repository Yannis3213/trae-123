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
  const today = getToday();
  req.is_overdue = new Date(req.deadline) < new Date(today) && req.status !== STATUS.SYNCED;
  req.review_status = calcReviewStatus(req);
  req.stock_status = calcStockStatus(req);
  return req;
}

function calcReviewStatus(req) {
  if (req.status === STATUS.SYNCED || req.approver_name) return '已核验';
  if (req.has_exception && (req.exception_type === 'MATERIAL_MISSING' || req.exception_type === 'APPROVE_TIMEOUT' || req.exception_type === 'REJECTED_CORRECTION')) return '异常';
  if (req.status === STATUS.PENDING) return '待核验';
  return '待核验';
}

function calcStockStatus(req) {
  if (req.status === STATUS.SYNCED || req.stock_operator_name) return '已核验';
  if (req.has_exception && (req.exception_type === 'STOCK_EVIDENCE_MISSING' || req.exception_type === 'STOCK_INSUFFICIENT' || req.exception_type === 'STOCK_ITEM_INVALID')) return '异常';
  if (req.status === STATUS.PENDING) return '未开始';
  if (req.status === STATUS.APPROVED) return '待核验';
  return '未开始';
}

function enrichRequestList(db, rows, today) {
  const ids = rows.map(r => r.id);
  if (!ids.length) return rows;
  const placeholders = ids.map(() => '?').join(',');

  const itemsMap = new Map();
  const itemRows = db.prepare(`SELECT * FROM request_items WHERE request_id IN (${placeholders}) ORDER BY id ASC`).all(...ids);
  for (const it of itemRows) {
    if (!itemsMap.has(it.request_id)) itemsMap.set(it.request_id, []);
    itemsMap.get(it.request_id).push(it);
  }

  const recordCountMap = new Map();
  const recRows = db.prepare(`SELECT request_id, COUNT(*) AS c FROM processing_records WHERE request_id IN (${placeholders}) GROUP BY request_id`).all(...ids);
  for (const r of recRows) recordCountMap.set(r.request_id, r.c);

  const noteCountMap = new Map();
  const noteRows = db.prepare(`SELECT request_id, COUNT(*) AS c FROM audit_notes WHERE request_id IN (${placeholders}) GROUP BY request_id`).all(...ids);
  for (const r of noteRows) noteCountMap.set(r.request_id, r.c);

  const attachMap = new Map();
  const attRows = db.prepare(`SELECT request_id, COUNT(*) AS c FROM attachments WHERE request_id IN (${placeholders}) GROUP BY request_id`).all(...ids);
  for (const r of attRows) attachMap.set(r.request_id, r.c);

  return rows.map(r => {
    const items = itemsMap.get(r.id) || [];
    const item_summary = items.slice(0, 3).map(i => `${i.supply_name}×${i.quantity}`).join('、');
    const item_more = items.length > 3 ? items.length - 3 : 0;
    return {
      ...r,
      items,
      item_summary,
      item_more,
      item_count: items.length,
      records_count: recordCountMap.get(r.id) || 0,
      notes_count: noteCountMap.get(r.id) || 0,
      attachments_count: attachMap.get(r.id) || 0,
      review_status: calcReviewStatus(r),
      stock_status: calcStockStatus(r),
      deadline_group: getDeadlineGroup(r.deadline),
      is_overdue: new Date(r.deadline) < new Date(today) && r.status !== STATUS.SYNCED,
    };
  });
}

module.exports = {
  PORT, FRONTEND_URL, ROLES, STATUS, STATUS_FLOW, ROLE_PERMISSIONS,
  authenticate, getToday, getDeadlineGroup, getRequestFull,
  calcReviewStatus, calcStockStatus, enrichRequestList
};
