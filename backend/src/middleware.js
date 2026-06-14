const jwt = require('jsonwebtoken');
const { db } = require('./db');
const { ROLE_ALLOWED_ACTIONS, isTransitionAllowed, getNextStatus, STAGES, STATUS_NAMES } = require('./constants');

const JWT_SECRET = 'lab-borrow-secret-key-2026';

function signToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

function authMiddleware(req, res, next) {
  const header = req.headers.authorization || req.headers.Authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ code: 401, message: '未提供认证令牌，请先登录' });
  }
  const token = header.slice(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ code: 401, message: '认证令牌无效或已过期' });
  }
}

function roleMiddleware(allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ code: 401, message: '未登录' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        code: 403,
        message: `越权访问：当前角色[${req.user.role}]无权执行此操作，需要角色[${allowedRoles.join('/')}]`,
      });
    }
    next();
  };
}

function buildValidationError(message) {
  return { code: 422, message };
}

function validateOrderVersion(orderId, clientVersion) {
  const order = db.prepare('SELECT * FROM borrow_orders WHERE id = ?').get(orderId);
  if (!order) {
    return { ok: false, code: 404, message: `借用单[${orderId}]不存在` };
  }
  if (clientVersion !== undefined && clientVersion !== null && clientVersion !== '' && order.version !== clientVersion) {
    return {
      ok: false,
      code: 409,
      error_type: 'version_conflict',
      message: `版本冲突：客户端版本v${clientVersion}，服务端最新版本v${order.version}，请刷新后重试`,
      order: order,
    };
  }
  return { ok: true, order };
}

function validateRoleAction(role, action) {
  const allowed = ROLE_ALLOWED_ACTIONS[role] || [];
  if (!allowed.includes(action)) {
    return {
      ok: false,
      code: 403,
      error_type: 'role_unauthorized',
      message: `角色越权：当前角色[${role}]无权执行动作[${action}]`,
    };
  }
  return { ok: true };
}

function validateStateTransition(fromStatus, action, role) {
  if (!isTransitionAllowed(fromStatus, action, role)) {
    return {
      ok: false,
      code: 409,
      error_type: 'status_conflict',
      message: `状态冲突：当前状态[${STATUS_NAMES[fromStatus] || fromStatus}]下，角色[${role}]无法执行动作[${action}]`,
    };
  }
  const next = getNextStatus(fromStatus, action);
  if (!next) {
    return {
      ok: false,
      code: 422,
      error_type: 'invalid_transition',
      message: `动作[${action}]未找到有效的下一状态`,
    };
  }
  return { ok: true, next };
}

function validateHandler(order, userId, role) {
  if (role === 'reviewer') return { ok: true };
  if (order.current_handler_role && order.current_handler_role !== role) {
    return {
      ok: false,
      code: 403,
      error_type: 'handler_mismatch',
      message: `处理人越权：当前处理角色应为[${order.current_handler_role}]，当前角色[${role}]无权办理`,
    };
  }
  if (order.current_handler_id && order.current_handler_id !== userId) {
    return {
      ok: false,
      code: 403,
      error_type: 'handler_mismatch',
      message: `处理人越权：该单据已分配给其他处理人办理`,
    };
  }
  return { ok: true };
}

function validateEvidence(orderId, action, role) {
  const needMap = {
    submit: 'borrow',
    resubmit: 'borrow',
    verify_pass: 'borrow',
    review_pass: 'borrow',
    submit_usage: 'usage',
    submit_return: 'return',
    archive: 'return',
  };
  const stage = needMap[action];
  if (!stage) return { ok: true };
  const hasAttach = db.prepare(
    'SELECT COUNT(*) as cnt FROM attachments WHERE order_id = ? AND stage = ?'
  ).get(orderId, stage).cnt > 0;
  if (!hasAttach) {
    const stageNames = { borrow: '借用申请材料', usage: '使用登记记录', return: '归还验收凭证' };
    return {
      ok: false,
      code: 422,
      message: `缺少必要证据：动作[${action}]需要上传[${stageNames[stage]}]附件`,
      error_type: 'missing_evidence',
      evidence_stage: stage,
    };
  }
  return { ok: true, stage };
}

const OVERDUE_BLOCK_ACTIONS = ['verify_pass', 'review_pass', 'archive', 'submit_return', 'submit_usage'];

function checkOverdueFixed(orderId) {
  const hasAttach = db.prepare(
    'SELECT COUNT(*) as cnt FROM attachments WHERE order_id = ? AND stage = ?'
  ).get(orderId, 'overdue').cnt > 0;
  const hasNote = db.prepare(
    'SELECT COUNT(*) as cnt FROM audit_notes WHERE order_id = ? AND tag = ?'
  ).get(orderId, 'overdue_reminder').cnt > 0;
  return { has_attachment: hasAttach, has_reminder_note: hasNote, fixed: hasAttach && hasNote };
}

function validateOverdue(order, action) {
  if (order.warning_level === 'overdue' && OVERDUE_BLOCK_ACTIONS.includes(action)) {
    const fixed = checkOverdueFixed(order.id);
    if (fixed.fixed) {
      return { ok: true, overdue_fixed: true };
    }
    const missing = [];
    if (!fixed.has_attachment) missing.push('逾期说明附件');
    if (!fixed.has_reminder_note) missing.push('催还记录备注');
    return {
      ok: false,
      code: 422,
      message: `逾期拦截：该单据已逾期（应于${order.expected_return_date}前归还），请先补充以下材料：${missing.join('、')}`,
      error_type: 'overdue_block',
      missing_items: missing,
      overdue_status: fixed,
    };
  }
  return { ok: true };
}

function validateAll(orderId, action, user, clientVersion) {
  const steps = [];
  const v = validateOrderVersion(orderId, clientVersion);
  steps.push({ name: 'version', result: v });
  if (!v.ok) return { ...v, order: v.order || null };

  const order = v.order;
  const vr = validateRoleAction(user.role, action);
  steps.push({ name: 'role', result: vr });
  if (!vr.ok) return { ...vr, order };

  const vs = validateStateTransition(order.status, action, user.role);
  steps.push({ name: 'status', result: vs });
  if (!vs.ok) return { ...vs, order };

  const vh = validateHandler(order, user.id, user.role);
  steps.push({ name: 'handler', result: vh });
  if (!vh.ok) return { ...vh, order };

  const ve = validateEvidence(orderId, action, user.role);
  steps.push({ name: 'evidence', result: ve });
  if (!ve.ok) return { ...ve, order };

  const vo = validateOverdue(order, action);
  steps.push({ name: 'overdue', result: vo });
  if (!vo.ok) return { ...vo, order };

  return { ok: true, order, next: vs.next, evidence_stage: ve.stage || null };
}

function updateWarningLevels() {
  const dayjs = require('dayjs');
  const today = dayjs();
  const orders = db.prepare(
    "SELECT id, expected_return_date, status FROM borrow_orders WHERE status != 'archived'"
  ).all();
  const stmt = db.prepare(
    'UPDATE borrow_orders SET warning_level = ?, is_overdue = ?, updated_at = ? WHERE id = ?'
  );
  for (const o of orders) {
    const exp = dayjs(o.expected_return_date);
    const diff = exp.diff(today, 'day');
    let level = 'normal';
    let overdue = 0;
    if (diff < 0) { level = 'overdue'; overdue = 1; }
    else if (diff <= 3) { level = 'warning'; }
    stmt.run(level, overdue, dayjs().format('YYYY-MM-DD HH:mm:ss'), o.id);
  }
}

module.exports = {
  JWT_SECRET,
  signToken,
  authMiddleware,
  roleMiddleware,
  buildValidationError,
  validateOrderVersion,
  validateRoleAction,
  validateStateTransition,
  validateHandler,
  validateEvidence,
  validateOverdue,
  validateAll,
  updateWarningLevels,
  checkOverdueFixed,
};
