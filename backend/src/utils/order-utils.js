const dayjs = require('dayjs');
const {
  STATUS,
  STATUS_NAMES,
  ROLES,
  WARNING_DAYS,
  DUE_STATUS,
  EXCEPTION_TYPE_NAMES,
  EXCEPTION_LEVEL_NAMES,
  ROLE_NAMES
} = require('./constants');

function calculateDueStatus(dueDate) {
  const now = dayjs();
  const due = dayjs(dueDate);
  const diffDays = due.diff(now, 'day');

  if (diffDays < 0) {
    return DUE_STATUS.OVERDUE;
  } else if (diffDays <= WARNING_DAYS) {
    return DUE_STATUS.WARNING;
  }
  return DUE_STATUS.NORMAL;
}

function enrichOrder(order) {
  if (!order) return null;

  return {
    ...order,
    status_name: STATUS_NAMES[order.status] || order.status,
    exception_type_name: EXCEPTION_TYPE_NAMES[order.exception_type] || order.exception_type,
    exception_level_name: EXCEPTION_LEVEL_NAMES[order.exception_level] || order.exception_level,
    due_status: calculateDueStatus(order.due_date),
    due_status_name: {
      [DUE_STATUS.NORMAL]: '正常',
      [DUE_STATUS.WARNING]: '临期',
      [DUE_STATUS.OVERDUE]: '逾期'
    }[calculateDueStatus(order.due_date)]
  };
}

function buildOrderQuery(filters, userRole, userId) {
  const conditions = [];
  const params = [];

  if (filters.keyword) {
    conditions.push('(order_no LIKE ? OR transport_order_no LIKE ? OR customer_name LIKE ? OR description LIKE ?)');
    const keyword = `%${filters.keyword}%`;
    params.push(keyword, keyword, keyword, keyword);
  }

  if (filters.status) {
    conditions.push('status = ?');
    params.push(filters.status);
  }

  if (filters.exception_type) {
    conditions.push('exception_type = ?');
    params.push(filters.exception_type);
  }

  if (filters.exception_level) {
    conditions.push('exception_level = ?');
    params.push(filters.exception_level);
  }

  if (filters.due_status) {
    const now = dayjs();
    if (filters.due_status === DUE_STATUS.OVERDUE) {
      conditions.push('due_date < ?');
      params.push(now.format('YYYY-MM-DD HH:mm:ss'));
    } else if (filters.due_status === DUE_STATUS.WARNING) {
      conditions.push('due_date >= ? AND due_date <= ?');
      params.push(
        now.format('YYYY-MM-DD HH:mm:ss'),
        now.add(WARNING_DAYS, 'day').format('YYYY-MM-DD HH:mm:ss')
      );
    } else if (filters.due_status === DUE_STATUS.NORMAL) {
      conditions.push('due_date > ?');
      params.push(now.add(WARNING_DAYS, 'day').format('YYYY-MM-DD HH:mm:ss'));
    }
  }

  if (filters.creator_id) {
    conditions.push('creator_id = ?');
    params.push(filters.creator_id);
  }

  if (filters.current_handler) {
    conditions.push('current_handler = ?');
    params.push(filters.current_handler);
  }

  if (filters.date_from) {
    conditions.push('created_at >= ?');
    params.push(filters.date_from);
  }

  if (filters.date_to) {
    conditions.push('created_at <= ?');
    params.push(filters.date_to);
  }

  const queueRestriction = getQueueRestriction(userRole, userId);
  if (queueRestriction) {
    conditions.push(queueRestriction.condition);
    if (queueRestriction.params) {
      params.push(...queueRestriction.params);
    }
  }

  return { conditions, params };
}

function getQueueRestriction(userRole, userId) {
  switch (userRole) {
    case ROLES.EXCEPTION_REGISTRAR:
      return {
        condition: 'creator_id = ?',
        params: [userId]
      };
    case ROLES.AUDIT_SUPERVISOR:
      return {
        condition: 'status IN (?, ?, ?)',
        params: [STATUS.PENDING_DISPATCH, STATUS.PROCESSING, STATUS.RETURNED]
      };
    case ROLES.REVIEW_MANAGER:
      return {
        condition: 'status = ?',
        params: [STATUS.PROCESSING]
      };
    case ROLES.CUSTOMER_SERVICE:
      return {
        condition: 'status IN (?, ?)',
        params: [STATUS.PROCESSING, STATUS.CLOSED]
      };
    case ROLES.DISPATCH_SUPERVISOR:
      return {
        condition: 'status = ?',
        params: [STATUS.PENDING_DISPATCH]
      };
    case ROLES.OPERATIONS_MANAGER:
      return null;
    default:
      return {
        condition: '1 = 0'
      };
  }
}

module.exports = {
  calculateDueStatus,
  enrichOrder,
  buildOrderQuery,
  getQueueRestriction
};
