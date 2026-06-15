const db = require('../database/db');

const STATUS_FLOW = {
  draft: {
    allowedActions: ['submit'],
    nextStatuses: ['pending_dispatch'],
    allowedRoles: ['registrar'],
    requiredFields: [],
    requireHandlerCheck: false
  },
  pending_dispatch: {
    allowedActions: ['dispatch', 'return_to_draft'],
    nextStatuses: ['processing', 'draft'],
    allowedRoles: ['supervisor', 'manager'],
    requiredFields: [],
    requireHandlerCheck: true
  },
  processing: {
    allowedActions: ['submit_review', 'return_supplement', 'return_to_draft'],
    nextStatuses: ['pending_review', 'supplement_needed', 'draft'],
    allowedRoles: ['supervisor'],
    requiredFields: [],
    requireHandlerCheck: true
  },
  supplement_needed: {
    allowedActions: ['resubmit', 'return_to_draft'],
    nextStatuses: ['pending_dispatch', 'draft'],
    allowedRoles: ['registrar'],
    requiredFields: [],
    requireHandlerCheck: true
  },
  pending_review: {
    allowedActions: ['approve', 'reject', 'return_supplement'],
    nextStatuses: ['completed', 'returned', 'supplement_needed'],
    allowedRoles: ['manager'],
    requiredFields: [],
    requireHandlerCheck: true
  },
  returned: {
    allowedActions: ['resubmit', 'return_to_draft'],
    nextStatuses: ['pending_review', 'draft'],
    allowedRoles: ['supervisor'],
    requiredFields: [],
    requireHandlerCheck: true
  },
  completed: {
    allowedActions: ['close', 'reopen'],
    nextStatuses: ['closed', 'pending_review'],
    allowedRoles: ['manager'],
    requiredFields: [],
    requireHandlerCheck: false
  },
  closed: {
    allowedActions: ['reopen'],
    nextStatuses: ['completed'],
    allowedRoles: ['manager'],
    requiredFields: [],
    requireHandlerCheck: false
  }
};

const ACTION_CONFIG = {
  submit: {
    requireOpinion: false,
    requireEvidence: false,
    setSupervisor: true,
    autoSetHandler: '李主管'
  },
  dispatch: {
    requireOpinion: false,
    requireEvidence: false,
    setHandlerToCurrentUser: true
  },
  submit_review: {
    requireOpinion: true,
    requireEvidence: false,
    requireReturnStatus: true,
    setManager: true,
    autoSetHandler: '王经理'
  },
  return_supplement: {
    requireOpinion: true,
    requireEvidence: true,
    setExceptionReason: true
  },
  return_to_draft: {
    requireOpinion: true,
    requireEvidence: false,
    clearHandler: true
  },
  approve: {
    requireOpinion: false,
    requireEvidence: false,
    requireLossConfirmation: true,
    clearHandler: true
  },
  reject: {
    requireOpinion: true,
    requireEvidence: true,
    setExceptionReason: true,
    autoSetHandler: 'supervisor'
  },
  resubmit: {
    requireOpinion: false,
    requireEvidence: false,
    clearException: true
  },
  close: {
    requireOpinion: false,
    requireEvidence: false,
    clearHandler: true
  },
  reopen: {
    requireOpinion: true,
    requireEvidence: false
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

function validateStateTransition(orderId, action, userId, userRole, userName, requestVersion, opinion, evidence, extra) {
  const order = db.prepare('SELECT * FROM equipment_orders WHERE id = ?').get(orderId);
  if (!order) {
    return { valid: false, message: '单据不存在', code: 'NOT_FOUND' };
  }

  if (!canTransition(order.status, action, userRole)) {
    return { 
      valid: false, 
      message: `操作被拒绝：当前状态「${getStatusName(order.status)}」不允许执行「${getActionLabel(action)}」操作，或角色「${getRoleName(userRole)}」无权限`,
      code: 'PERMISSION_DENIED'
    };
  }

  const flow = STATUS_FLOW[order.status];
  if (flow.requireHandlerCheck && order.current_handler && order.current_handler !== userName) {
    if (userRole === 'manager' && order.status === 'pending_review') {
    } else if (userRole === 'supervisor' && order.status === 'pending_dispatch') {
    } else {
      return {
        valid: false,
        message: `操作被拒绝：当前单据处理人为「${order.current_handler}」，需由该处理人操作`,
        code: 'HANDLER_MISMATCH'
      };
    }
  }

  if (requestVersion !== undefined && Number(requestVersion) !== order.version) {
    return {
      valid: false,
      message: `版本冲突：当前版本为 v${order.version}，您提交的版本为 v${requestVersion}，请刷新页面后重试`,
      code: 'VERSION_CONFLICT',
      currentVersion: order.version
    };
  }

  const actionConfig = ACTION_CONFIG[action];
  if (actionConfig) {
    if (actionConfig.requireOpinion && (!opinion || opinion.trim() === '')) {
      return {
        valid: false,
        message: `操作「${getActionLabel(action)}」必须填写处理意见`,
        code: 'OPINION_REQUIRED'
      };
    }

    if (actionConfig.requireEvidence) {
      const hasEvidence = evidence && evidence.length > 0;
      const hasOpinion = opinion && opinion.trim() !== '';
      if (!hasEvidence && !hasOpinion) {
        return {
          valid: false,
          message: `操作「${getActionLabel(action)}」必须上传证据材料或填写处理意见`,
          code: 'EVIDENCE_REQUIRED'
        };
      }
    }

    if (actionConfig.requireReturnStatus) {
      const returnStatus = extra?.return_status || order.return_status;
      const acceptanceResult = extra?.acceptance_result || order.acceptance_result;
      if (!returnStatus || returnStatus === '') {
        return {
          valid: false,
          message: '请填写归还验收信息（归还状态为必填项）',
          code: 'RETURN_STATUS_REQUIRED'
        };
      }
    }

    if (actionConfig.requireLossConfirmation) {
      const hasLoss = extra?.has_loss !== undefined ? extra.has_loss : order.has_loss;
      const lossConfirmation = extra?.loss_confirmation || order.loss_confirmation;
      if (hasLoss && hasLoss > 0) {
        if (!lossConfirmation || lossConfirmation !== 'confirmed') {
          return {
            valid: false,
            message: '存在器材损耗，请先确认损耗信息（选择"已确认"）',
            code: 'LOSS_CONFIRMATION_REQUIRED'
          };
        }
      }
    }
  }

  const nextStatus = getNextStatus(order.status, action);
  if (!nextStatus) {
    return { valid: false, message: '无效的状态转换', code: 'INVALID_TRANSITION' };
  }

  return {
    valid: true,
    order,
    nextStatus,
    currentVersion: order.version,
    actionConfig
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

function getActionLabel(action) {
  const actionMap = {
    submit: '提交审核',
    dispatch: '派发处理',
    submit_review: '提交复核',
    return_supplement: '退回补正',
    return_to_draft: '退回草稿',
    approve: '复核通过',
    reject: '复核驳回',
    resubmit: '重新提交',
    close: '关闭归档',
    reopen: '重新打开'
  };
  return actionMap[action] || action;
}

function getAuditRemark(status) {
  const auditMap = {
    pending_dispatch: '待派发',
    processing: '处理中',
    pending_review: '待复核',
    supplement_needed: '需补正',
    returned: '已退回',
    completed: '已完成',
    closed: '已关闭'
  };
  return auditMap[status] || '';
}

module.exports = {
  STATUS_FLOW,
  ACTION_CONFIG,
  canTransition,
  getNextStatus,
  validateStateTransition,
  getStatusName,
  getPriorityName,
  getRoleName,
  getActionLabel,
  getAuditRemark
};
