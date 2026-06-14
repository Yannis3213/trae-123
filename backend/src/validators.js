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
  ARCHIVED: 'archived'
};

export function validateRole(userId, requiredRole) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) return { valid: false, reason: '用户不存在' };
  if (user.role !== requiredRole) return { valid: false, reason: '权限不足，越权操作' };
  return { valid: true, user };
}

export function validateOrderStatus(order, expectedStatus) {
  if (!order) return { valid: false, reason: '巡检单不存在' };
  if (order.status !== expectedStatus) {
    return { valid: false, reason: `状态冲突：当前状态为「${statusLabel(order.status)}」，预期状态为「${statusLabel(expectedStatus)}」` };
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
  if (order.status !== STATUS.DRAFT && order.hazard_evidence_count === 0) {
  }
  if (order.status === STATUS.PENDING_REVIEW && order.hazard_evidence_count > 0 && order.rectification_evidence_count === 0) {
    missing.push('整改复查证据');
  }
  return {
    complete: missing.length === 0,
    missing,
    message: missing.length > 0 ? `缺少：${missing.join('、')}` : '资料完整'
  };
}

export function statusLabel(status) {
  const map = {
    [STATUS.DRAFT]: '草稿',
    [STATUS.PENDING_REVIEW]: '待复核',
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

export function logException(type, reason, { orderId, batchId, operatorId, operatorName }) {
  const now = dayjs().format('YYYY-MM-DD HH:mm:ss');
  db.prepare(`
    INSERT INTO exception_logs (id, order_id, batch_id, type, reason, operator_id, operator_name, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(uuidv4(), orderId || null, batchId || null, type, reason, operatorId || null, operatorName || null, now);
}

export { ROLES, STATUS };
