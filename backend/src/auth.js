import { getDb } from './db.js';

export const ROLES = {
  REQUESTER: 'requester',
  ACCOUNTANT: 'accountant',
  MANAGER: 'manager',
};

export const STATUSES = {
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  RETURNED: 'returned',
  RESUBMITTED: 'resubmitted',
  DEPT_CONFIRMED: 'dept_confirmed',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  EFFECTIVE: 'effective',
};

export const STATUS_LABELS = {
  draft: '待提交',
  submitted: '已提交',
  returned: '已退回',
  resubmitted: '重新提交',
  dept_confirmed: '部门已确认',
  approved: '审批通过',
  rejected: '已驳回',
  effective: '已生效',
};

export const ROLE_LABELS = {
  requester: '报销专员',
  accountant: '费用会计',
  manager: '财务经理',
};

export const PRIORITY_LABELS = {
  low: '低',
  normal: '普通',
  high: '高',
  urgent: '紧急',
};

export const EXCEPTION_LABELS = {
  missing_attachment: '缺材料',
  overdue: '已逾期',
  resubmitted_multi: '多次退回',
  version_conflict: '版本冲突',
  permission_denied: '越权操作',
  status_conflict: '状态冲突',
  duplicate_submit: '重复提交',
};

function generateId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export { generateId };

export function getUserFromHeader(c) {
  const userId = c.req.header('X-User-Id');
  if (!userId) {
    return null;
  }
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  return user;
}

export function requireAuth(c) {
  const user = getUserFromHeader(c);
  if (!user) {
    return c.json({ error: '未授权：请通过 X-User-Id 头指定用户' }, 401);
  }
  return user;
}

export function checkDeadline(deadline) {
  if (!deadline) return { overdue: false };
  const now = new Date();
  const dl = new Date(deadline.replace(' ', 'T'));
  return {
    overdue: now > dl,
    remainingMs: dl.getTime() - now.getTime(),
  };
}

export function canView(user, adjustment) {
  if (!user || !adjustment) return false;
  if (user.role === ROLES.ACCOUNTANT || user.role === ROLES.MANAGER) return true;
  if (adjustment.requester_id === user.id) return true;
  if (adjustment.current_handler_id === user.id) return true;
  return false;
}

export function validateStateTransition(adjustment, action, user) {
  const errors = [];
  const { status } = adjustment;

  if (checkDeadline(adjustment.deadline).overdue && action !== 'return') {
    errors.push({ code: 'overdue', message: `单据已逾期，截止时间为 ${adjustment.deadline}` });
  }

  if (action === 'submit') {
    if (status !== STATUSES.DRAFT && status !== STATUSES.RETURNED) {
      errors.push({ code: 'status_conflict', message: `当前状态「${STATUS_LABELS[status]}」不允许提交操作` });
    }
    if (adjustment.requester_id !== user.id) {
      errors.push({ code: 'permission_denied', message: '只有发起人可以提交单据' });
    }
  }

  if (action === 'resubmit') {
    if (status !== STATUSES.RETURNED) {
      errors.push({ code: 'status_conflict', message: `当前状态「${STATUS_LABELS[status]}」不允许重新提交，仅「已退回」状态可重新提交` });
    }
    if (adjustment.requester_id !== user.id) {
      errors.push({ code: 'permission_denied', message: '只有发起人可以重新提交单据' });
    }
  }

  if (action === 'confirm') {
    if (status !== STATUSES.SUBMITTED && status !== STATUSES.RESUBMITTED) {
      errors.push({ code: 'status_conflict', message: `当前状态「${STATUS_LABELS[status]}」不允许确认` });
    }
    if (user.role !== ROLES.ACCOUNTANT) {
      errors.push({ code: 'permission_denied', message: '只有费用会计可以进行部门确认' });
    }
    if (adjustment.current_handler_id !== user.id) {
      errors.push({ code: 'permission_denied', message: `当前处理人不是您，当前处理人为 ${adjustment.current_handler_id || '未指定'}` });
    }
  }

  if (action === 'return') {
    if (![STATUSES.SUBMITTED, STATUSES.RESUBMITTED, STATUSES.DEPT_CONFIRMED].includes(status)) {
      errors.push({ code: 'status_conflict', message: `当前状态「${STATUS_LABELS[status]}」不允许退回` });
    }
    if (user.role === ROLES.REQUESTER) {
      errors.push({ code: 'permission_denied', message: '报销专员无退回权限' });
    }
    if (status === STATUSES.DEPT_CONFIRMED && user.role !== ROLES.MANAGER) {
      errors.push({ code: 'permission_denied', message: '部门已确认的单据仅财务经理可退回' });
    }
  }

  if (action === 'approve') {
    if (status !== STATUSES.DEPT_CONFIRMED) {
      errors.push({ code: 'status_conflict', message: `当前状态「${STATUS_LABELS[status]}」不允许审批，需要先完成部门确认` });
    }
    if (user.role !== ROLES.MANAGER) {
      errors.push({ code: 'permission_denied', message: '只有财务经理可以审批' });
    }
    if (adjustment.current_handler_id !== user.id) {
      errors.push({ code: 'permission_denied', message: `当前处理人不是您，当前处理人为 ${adjustment.current_handler_id || '未指定'}` });
    }
  }

  if (action === 'effect') {
    if (status !== STATUSES.APPROVED) {
      errors.push({ code: 'status_conflict', message: `当前状态「${STATUS_LABELS[status]}」不允许生效，需要先审批通过` });
    }
    if (user.role !== ROLES.MANAGER) {
      errors.push({ code: 'permission_denied', message: '只有财务经理可以确认生效' });
    }
  }

  return errors;
}

export function getNextHandler(currentStatus, nextStatus, users) {
  const accountant = users.find(u => u.role === ROLES.ACCOUNTANT);
  const manager = users.find(u => u.role === ROLES.MANAGER);

  switch (nextStatus) {
    case STATUSES.SUBMITTED:
    case STATUSES.RESUBMITTED:
      return accountant ? accountant.id : null;
    case STATUSES.DEPT_CONFIRMED:
      return manager ? manager.id : null;
    case STATUSES.APPROVED:
      return manager ? manager.id : null;
    case STATUSES.EFFECTIVE:
      return null;
    case STATUSES.RETURNED:
      return null;
    default:
      return null;
  }
}
