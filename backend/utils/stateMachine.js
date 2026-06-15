const db = require('../database/db');

const STATUS_FLOW = {
  draft: {
    allowedActions: ['submit'],
    nextStatuses: ['pending_dispatch'],
    allowedRoles: ['registrar']
  },
  pending_dispatch: {
    allowedActions: ['dispatch', 'return_to_draft'],
    nextStatuses: ['processing', 'draft'],
    allowedRoles: ['supervisor', 'manager']
  },
  processing: {
    allowedActions: ['submit_review', 'return_supplement', 'return_to_draft'],
    nextStatuses: ['pending_review', 'supplement_needed', 'draft'],
    allowedRoles: ['supervisor']
  },
  supplement_needed: {
    allowedActions: ['resubmit', 'return_to_draft'],
    nextStatuses: ['pending_dispatch', 'draft'],
    allowedRoles: ['registrar']
  },
  pending_review: {
    allowedActions: ['approve', 'reject', 'return_supplement'],
    nextStatuses: ['completed', 'returned', 'supplement_needed'],
    allowedRoles: ['manager']
  },
  returned: {
    allowedActions: ['resubmit', 'return_to_draft'],
    nextStatuses: ['pending_review', 'draft'],
    allowedRoles: ['supervisor']
  },
  completed: {
    allowedActions: ['close', 'reopen'],
    nextStatuses: ['closed', 'pending_review'],
    allowedRoles: ['manager']
  },
  closed: {
    allowedActions: ['reopen'],
    nextStatuses: ['completed'],
    allowedRoles: ['manager']
  }
};

function canTransition(fromStatus, action, userRole) {
  const flow = STATUS_FLOW[fromStatus];
  if (!flow) return false;
  return flow.allowedActions.includes(action) && flow.allowedRoles.includes(userRole);
}

function getNextStatus(fromStatus, action) {
  const flow = STATUS_FLOW[fromStatus];
  if (!flow) return null;
  
  const actionIndex = flow.allowedActions.indexOf(action);
  if (actionIndex === -1) return null;
  
  return flow.nextStatuses[actionIndex];
}

function validateStateTransition(orderId, action, userId, userRole, userName) {
  const order = db.prepare('SELECT * FROM equipment_orders WHERE id = ?').get(orderId);
  if (!order) {
    return { valid: false, message: '单据不存在' };
  }

  if (!canTransition(order.status, action, userRole)) {
    return { 
      valid: false, 
      message: `当前状态「${order.status}」不允许执行操作「${action}」，或角色「${userRole}」无权限` 
    };
  }

  const nextStatus = getNextStatus(order.status, action);
  if (!nextStatus) {
    return { valid: false, message: '无效的状态转换' };
  }

  return {
    valid: true,
    order,
    nextStatus,
    currentVersion: order.version
  };
}

function getStatusName(status) {
  const statusMap = {
    draft: '草稿',
    pending_dispatch: '待派发',
    processing: '处理中',
    supplement_needed: '需补正',
    pending_review: '待复核',
    returned: '已退回',
    completed: '已完成',
    closed: '已关闭'
  };
  return statusMap[status] || status;
}

function getPriorityName(priority) {
  const priorityMap = {
    urgent: '紧急',
    high: '高',
    normal: '普通',
    low: '低'
  };
  return priorityMap[priority] || priority;
}

function getRoleName(role) {
  const roleMap = {
    registrar: '器材借用登记员',
    supervisor: '器材借用审核主管',
    manager: '体育场馆复核负责人'
  };
  return roleMap[role] || role;
}

module.exports = {
  STATUS_FLOW,
  canTransition,
  getNextStatus,
  validateStateTransition,
  getStatusName,
  getPriorityName,
  getRoleName
};
