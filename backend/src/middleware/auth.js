const { verifyToken } = require('../utils/jwt');
const { ROLE_PERMISSIONS, ROLES, STATUS, STATUS_TRANSITIONS, ROLE_NAMES, STATUS_NAMES, ACTIONS } = require('../utils/constants');
const { getDb } = require('../db');
const dayjs = require('dayjs');

function authMiddleware(ctx, next) {
  const authHeader = ctx.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    ctx.status = 401;
    ctx.body = { error: '未提供认证令牌' };
    return;
  }

  const token = authHeader.substring(7);
  const decoded = verifyToken(token);
  if (!decoded) {
    ctx.status = 401;
    ctx.body = { error: '认证令牌无效或已过期' };
    return;
  }

  ctx.state.user = decoded;
  return next();
}

function permissionMiddleware(requiredPermission) {
  return async (ctx, next) => {
    const { user } = ctx.state;
    if (!user) {
      ctx.status = 401;
      ctx.body = { error: '用户未认证' };
      return;
    }

    const permissions = ROLE_PERMISSIONS[user.role] || [];
    if (!permissions.includes(requiredPermission)) {
      ctx.status = 403;
      ctx.body = {
        error: '权限不足，无法执行此操作',
        details: `角色 [${ROLE_NAMES[user.role]}] 不具备 [${requiredPermission}] 权限`
      };
      return;
    }

    return next();
  };
}

function validateStatusTransition(fromStatus, toStatus) {
  const allowedTransitions = STATUS_TRANSITIONS[fromStatus] || [];
  return allowedTransitions.includes(toStatus);
}

function validateRoleForAction(role, action, currentStatus) {
  const roleActionRules = {
    [ROLES.EXCEPTION_REGISTRAR]: {
      create: true,
      supplement: [STATUS.RETURNED, STATUS.PENDING_DISPATCH]
    },
    [ROLES.AUDIT_SUPERVISOR]: {
      dispatch: [STATUS.PENDING_DISPATCH],
      process: [STATUS.PROCESSING],
      return: [STATUS.PENDING_DISPATCH, STATUS.PROCESSING]
    },
    [ROLES.REVIEW_MANAGER]: {
      review: [STATUS.PROCESSING],
      close: [STATUS.PROCESSING]
    }
  };

  const roleRules = roleActionRules[role];
  if (!roleRules || !roleRules[action]) return false;

  if (roleRules[action] === true) return true;
  return roleRules[action].includes(currentStatus);
}

function validateCurrentHandler(order, user) {
  if (!order.current_handler) return { valid: true };
  if (order.current_handler === user.real_name) return { valid: true };
  return {
    valid: false,
    error: `当前处理人为 [${order.current_handler}]，您无权操作此单据，请联系处理人或由其转交`
  };
}

function validateVersion(orderVersion, submittedVersion) {
  if (submittedVersion === undefined || submittedVersion === null) {
    return {
      valid: false,
      error: '缺少版本号，请刷新页面后重试'
    };
  }
  if (orderVersion !== submittedVersion) {
    return {
      valid: false,
      error: `版本冲突：当前版本 ${orderVersion}，您提交的版本 ${submittedVersion}，请刷新页面获取最新数据`
    };
  }
  return { valid: true };
}

function validateOverdue(order, action) {
  const now = dayjs();
  const dueDate = dayjs(order.due_date);
  
  if (now.isAfter(dueDate) && order.status !== STATUS.CLOSED) {
    const batchActions = ['dispatch', 'process', 'review', 'close'];
    if (batchActions.includes(action)) {
      return {
        valid: false,
        error: `单据已逾期（到期日：${dueDate.format('YYYY-MM-DD HH:mm')}），逾期单据需单独处理，不支持批量推进`
      };
    }
  }
  return { valid: true };
}

function validateEvidenceComplete(exceptionOrderId, action) {
  const db = getDb();
  const evidence = db.prepare(`
    SELECT stage, is_complete FROM evidence_chain 
    WHERE exception_order_id = ?
    ORDER BY stage
  `).all(exceptionOrderId);

  if (action !== 'close' && action !== 'review' && action !== 'process') {
    return { complete: true, missing: [] };
  }

  if (evidence.length === 0) {
    return { complete: false, missing: ['异常滞留证据', '责任登记证据', '补救跟踪证据'] };
  }

  const requiredStages = ['detention', 'liability', 'remedy'];
  const missing = [];

  requiredStages.forEach((stage) => {
    const found = evidence.find((e) => e.stage === stage);
    if (!found || !found.is_complete) {
      const stageNames = { detention: '异常滞留证据', liability: '责任登记证据', remedy: '补救跟踪证据' };
      missing.push(stageNames[stage]);
    }
  });

  if (action === 'close' || action === 'review') {
    return { complete: missing.length === 0, missing };
  }

  if (action === 'process' && missing.includes('异常滞留证据')) {
    return { complete: false, missing: ['异常滞留证据（办理前必须提供入口证据）'] };
  }

  return { complete: missing.length === 0, missing };
}

function validateAll(db, order, action, toStatus, version, user, isBatch = false) {
  const errors = [];

  if (order.status === STATUS.CLOSED) {
    errors.push('已关闭的异常单无法再进行操作');
    return errors;
  }

  const versionCheck = validateVersion(order.version, version);
  if (!versionCheck.valid) {
    errors.push(versionCheck.error);
    return errors;
  }

  if (!validateRoleForAction(user.role, action, order.status)) {
    errors.push(`角色 [${ROLE_NAMES[user.role]}] 无法在 [${STATUS_NAMES[order.status]}] 状态下执行此操作`);
    return errors;
  }

  const handlerCheck = validateCurrentHandler(order, user);
  const handlerExemptActions = [ACTIONS.REVIEW, ACTIONS.CLOSE];
  if (!handlerCheck.valid && order.status !== STATUS.PENDING_DISPATCH && !handlerExemptActions.includes(action)) {
    errors.push(handlerCheck.error);
    return errors;
  }

  if (toStatus && toStatus !== order.status) {
    if (!validateStatusTransition(order.status, toStatus)) {
      errors.push(`无法从 [${STATUS_NAMES[order.status]}] 转换到 [${STATUS_NAMES[toStatus]}]`);
      return errors;
    }
  }

  if (isBatch) {
    const overdueCheck = validateOverdue(order, action);
    if (!overdueCheck.valid) {
      errors.push(overdueCheck.error);
      return errors;
    }
  }

  const evidenceCheck = validateEvidenceComplete(order.id, action);
  if (!evidenceCheck.complete) {
    errors.push(`证据链不完整，缺少: ${evidenceCheck.missing.join('、')}`);
    return errors;
  }

  if (action === 'return') {
    errors.push('退回操作已在外部验证，这里通过');
    errors.pop();
  }

  return errors;
}

module.exports = {
  authMiddleware,
  permissionMiddleware,
  validateStatusTransition,
  validateRoleForAction,
  validateCurrentHandler,
  validateVersion,
  validateOverdue,
  validateEvidenceComplete,
  validateAll
};
