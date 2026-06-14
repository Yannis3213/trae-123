import dayjs from 'dayjs';
import db from './db.js';
import { v4 as uuidv4 } from 'uuid';

const ROLES = {
  TICKET_CLERK: 'ticket_clerk',
  SITE_DISPATCHER: 'site_dispatcher',
  SCENIC_MANAGER: 'scenic_manager'
};

const STATUS = {
  DRAFT: 'draft',
  PENDING_REVIEW: 'pending_review',
  PENDING_CONFIRM: 'pending_confirm',
  ARCHIVED: 'archived'
};

export function validateRole(userId, requiredRole) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) return { valid: false, reason: '用户不存在' };
  if (user.role !== requiredRole) return { valid: false, reason: '权限不足，越权操作' };
  return { valid: true, user };
}

export function validateRoleAny(userId, roles) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) return { valid: false, reason: '用户不存在' };
  if (!roles.includes(user.role)) return { valid: false, reason: '权限不足，越权操作' };
  return { valid: true, user };
}

export function validateOrderStatus(order, expectedStatuses) {
  if (!order) return { valid: false, reason: '巡检单不存在' };
  const expected = Array.isArray(expectedStatuses) ? expectedStatuses : [expectedStatuses];
  if (!expected.includes(order.status)) {
    const expectedLabels = expected.map(s => `「${statusLabel(s)}」`).join('或');
    return { valid: false, reason: `状态冲突：当前状态为「${statusLabel(order.status)}」，预期状态为${expectedLabels}` };
  }
  return { valid: true };
}

export function validateVersion(order, version) {
  if (order.version !== version) {
    return { valid: false, reason: `版本冲突：当前版本为 v${order.version}，提交版本为 v${version}，请刷新后重试` };
  }
  return { valid: true };
}

export function validateHandler(order, userId) {
  if (order.current_handler !== userId) {
    return { valid: false, reason: '越权推进：非当前处理人' };
  }
  return { valid: true };
}

export function validateAttachmentVersion(attachment, version) {
  if (attachment.version !== version) {
    return { valid: false, reason: `附件版本冲突：当前版本为 v${attachment.version}，提交版本为 v${version}，请刷新后重试` };
  }
  return { valid: true };
}

export function checkDeadlineStatus(order) {
  const deadline = dayjs(order.deadline).endOf('day');
  const now = dayjs();
  const diffDays = deadline.diff(now, 'day');
  const diffHours = deadline.diff(now, 'hour');

  if (now.isAfter(deadline)) {
    return { level: 'overdue', label: '已逾期', days: Math.abs(diffDays) };
  }
  if (diffHours <= 24) {
    return { level: 'urgent', label: '临期', hours: diffHours };
  }
  return { level: 'normal', label: '正常', days: diffDays };
}

export function checkEvidenceCompletion(order) {
  const missing = [];
  if (order.inspection_evidence_count === 0) {
    missing.push('设施巡检证据');
  }
  if (order.status !== STATUS.DRAFT && order.hazard_evidence_count > 0 && order.rectification_evidence_count === 0) {
    missing.push('整改复查证据');
  }
  return {
    complete: missing.length === 0,
    missing,
    message: missing.length > 0 ? `缺少：${missing.join('、')}` : '资料完整'
  };
}

export function getTimeoutResponsible(order) {
  const deadlineInfo = checkDeadlineStatus(order);
  if (deadlineInfo.level !== 'overdue') {
    return { responsible: false, handler_id: null, handler_name: null, reason: null };
  }

  let handlerId = order.current_handler;
  let handlerName = order.current_handler_name;
  let reason = `节点超时 ${deadlineInfo.days} 天，责任人：${handlerName}`;

  if (order.status === STATUS.DRAFT) {
    const lastReturn = db.prepare(`
      SELECT * FROM processing_records
      WHERE order_id = ? AND action = 'return'
      ORDER BY created_at DESC LIMIT 1
    `).get(order.id);
    if (lastReturn) {
      reason = `退回补正后超时 ${deadlineInfo.days} 天，补正责任人：${handlerName}`;
    }
  } else if (order.status === STATUS.PENDING_REVIEW) {
    reason = `待复核超时 ${deadlineInfo.days} 天，复核责任人：${handlerName}`;
  } else if (order.status === STATUS.PENDING_CONFIRM) {
    reason = `待确认超时 ${deadlineInfo.days} 天，确认责任人：${handlerName}`;
  }

  return {
    responsible: true,
    handler_id: handlerId,
    handler_name: handlerName,
    reason
  };
}

export function statusLabel(status) {
  const map = {
    [STATUS.DRAFT]: '草稿',
    [STATUS.PENDING_REVIEW]: '待复核',
    [STATUS.PENDING_CONFIRM]: '待确认',
    [STATUS.ARCHIVED]: '已归档'
  };
  return map[status] || status;
}

export function roleLabel(role) {
  const map = {
    [ROLES.TICKET_CLERK]: '票务专员',
    [ROLES.SITE_DISPATCHER]: '现场调度',
    [ROLES.SCENIC_MANAGER]: '景区经理'
  };
  return map[role] || role;
}

export function priorityLabel(priority) {
  const map = {
    high: '高',
    normal: '中',
    low: '低'
  };
  return map[priority] || priority;
}

export function logException(type, reason, { orderId, batchId, operatorId, operatorName, timeoutHandlerId, timeoutHandlerName }) {
  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
  db.prepare(`
    INSERT INTO exception_logs (id, order_id, batch_id, type, reason, operator_id, operator_name, timeout_handler_id, timeout_handler_name, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(uuidv4(), orderId || null, batchId || null, type, reason, operatorId || null, operatorName || null, timeoutHandlerId || null, timeoutHandlerName || null, now);
}

export { ROLES, STATUS };
