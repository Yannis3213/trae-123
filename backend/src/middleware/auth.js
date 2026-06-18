const db = require('../config/database');

const ROLE_PERMISSIONS = {
  customer_service: {
    stages: ['registration', 'verification'],
    actions: ['create', 'submit', 'supplement', 'update', 'complete_supplement', 'upload_attachment'],
    statuses: ['pending_accept', 'supplement_needed', 'accepted']
  },
  engineering_supervisor: {
    stages: ['verification', 'registration'],
    actions: ['accept', 'review', 'inspect', 'supplement', 'update', 'submit', 'upload_attachment'],
    statuses: ['accepted', 'under_review', 'inspecting', 'supplement_needed', 'pending_accept']
  },
  park_manager: {
    stages: ['review', 'verification'],
    actions: ['pass', 'reject', 'archive', 'review', 'update', 'upload_attachment'],
    statuses: ['passed', 'archived', 'rejected', 'accepted']
  }
};

function authMiddleware(ctx, next) {
  let userId = ctx.headers['x-user-id'];
  let username = ctx.headers['x-username'];

  if (!userId || !username) {
    userId = ctx.query.uid;
    username = ctx.query.uname;
  }

  if (!userId || !username) {
    ctx.status = 401;
    ctx.body = { code: 401, message: '未授权访问，请先登录' };
    return;
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ? AND username = ?').get(userId, username);
  if (!user) {
    ctx.status = 401;
    ctx.body = { code: 401, message: '用户不存在' };
    return;
  }

  ctx.state.currentUser = user;
  return next();
}

function roleMiddleware(...allowedRoles) {
  return async (ctx, next) => {
    const { currentUser } = ctx.state;
    if (!currentUser) {
      ctx.status = 401;
      ctx.body = { code: 401, message: '未授权访问' };
      return;
    }

    if (!allowedRoles.includes(currentUser.role)) {
      ctx.status = 403;
      ctx.body = { code: 403, message: `权限不足，${getRoleName(currentUser.role)}无此操作权限` };
      return;
    }

    return next();
  };
}

function stagePermissionMiddleware(ctx, next) {
  const { currentUser } = ctx.state;
  const { id } = ctx.params;

  if (id) {
    const order = db.prepare('SELECT current_stage, status FROM decoration_orders WHERE id = ?').get(id);
    if (order) {
      const permissions = ROLE_PERMISSIONS[currentUser.role];

      let canHandle = permissions.stages.includes(order.current_stage);

      if (!canHandle && order.status === 'supplement_needed') {
        if (currentUser.role === 'customer_service') {
          canHandle = true;
        }
      }

      if (!canHandle && order.status === 'pending_accept' && currentUser.role === 'engineering_supervisor') {
        canHandle = true;
      }

      if (!canHandle && order.status === 'accepted' && currentUser.role === 'park_manager') {
        canHandle = false;
      }

      if (!canHandle) {
        ctx.status = 403;
        ctx.body = {
          code: 403,
          message: `当前岗位(${getRoleName(currentUser.role)})无法处理该环节(${getStageName(order.current_stage)})状态为${getStatusName(order.status)}的施工单`
        };
        return;
      }
    }
  }

  return next();
}

function getRoleName(role) {
  const map = {
    customer_service: '企业客服',
    engineering_supervisor: '工程主管',
    park_manager: '园区经理'
  };
  return map[role] || role;
}

function getStageName(stage) {
  const map = {
    registration: '装修施工单登记',
    verification: '过程核验',
    review: '复核归档'
  };
  return map[stage] || stage;
}

function getStatusName(status) {
  const map = {
    pending_accept: '待接单',
    accepted: '已接单',
    under_review: '审核中',
    supplement_needed: '待补正',
    inspecting: '巡检中',
    passed: '验收通过',
    archived: '已归档',
    rejected: '已驳回'
  };
  return map[status] || status;
}

module.exports = {
  authMiddleware,
  roleMiddleware,
  stagePermissionMiddleware,
  ROLE_PERMISSIONS,
  getRoleName,
  getStageName,
  getStatusName
};
