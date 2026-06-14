const { verifyToken } = require('../utils/jwt');
const { ROLE_PERMISSIONS, ROLES, STATUS, STATUS_TRANSITIONS } = require('../utils/constants');
const { getDb } = require('../db');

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
      ctx.body = { error: '权限不足，无法执行此操作' };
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

function validateEvidenceComplete(exceptionOrderId) {
  const db = getDb();
  const evidence = db.prepare(`
    SELECT stage, is_complete FROM evidence_chain 
    WHERE exception_order_id = ?
    ORDER BY stage
  `).all(exceptionOrderId);

  if (evidence.length === 0) return { complete: false, missing: ['异常滞留证据', '责任登记证据', '补救跟踪证据'] };

  const requiredStages = ['detention', 'liability', 'remedy'];
  const missing = [];

  requiredStages.forEach((stage) => {
    const found = evidence.find((e) => e.stage === stage);
    if (!found || !found.is_complete) {
      const stageNames = { detention: '异常滞留证据', liability: '责任登记证据', remedy: '补救跟踪证据' };
      missing.push(stageNames[stage]);
    }
  });

  return { complete: missing.length === 0, missing };
}

module.exports = {
  authMiddleware,
  permissionMiddleware,
  validateStatusTransition,
  validateRoleForAction,
  validateEvidenceComplete
};
