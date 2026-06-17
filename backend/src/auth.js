const jwt = require('jsonwebtoken');
const { db } = require('./db');

const JWT_SECRET = 'freight-settlement-secret-key-2025';

function generateToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

function authMiddleware(ctx, next) {
  const token = ctx.headers.authorization?.replace('Bearer ', '');
  if (!token) {
    ctx.status = 401;
    ctx.body = { error: '未登录' };
    return;
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    ctx.state.user = decoded;
    return next();
  } catch (e) {
    ctx.status = 401;
    ctx.body = { error: '登录已过期' };
  }
}

function roleMiddleware(...roles) {
  return async (ctx, next) => {
    if (!ctx.state.user || !roles.includes(ctx.state.user.role)) {
      ctx.status = 403;
      ctx.body = { error: '越权操作', error_type: 'unauthorized' };
      return;
    }
    await next();
  };
}

const ROLE_NAMES = {
  dispatch_supervisor: '调度主管',
  operations_manager: '运营经理',
  customer_service: '客服专员',
  admin: '管理员'
};

const STATUS_NAMES = {
  pending_audit: '待审核',
  audited: '审核通过',
  synced: '已同步',
  archived: '已归档'
};

const LOG_TYPE_NAMES = {
  create: '创建',
  audit: '审核',
  sync: '同步',
  correction: '补正',
  exception: '异常',
  archive: '归档'
};

module.exports = {
  generateToken,
  authMiddleware,
  roleMiddleware,
  ROLE_NAMES,
  STATUS_NAMES,
  LOG_TYPE_NAMES,
  JWT_SECRET
};
