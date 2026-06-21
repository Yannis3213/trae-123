const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config');

const authMiddleware = async (ctx, next) => {
  const authHeader = ctx.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    ctx.status = 401;
    ctx.body = { code: 401, message: '未提供认证令牌' };
    return;
  }
  const token = authHeader.substring(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    ctx.state.user = decoded;
    await next();
  } catch (err) {
    ctx.status = 401;
    ctx.body = { code: 401, message: '认证令牌无效或已过期' };
  }
};

const roleMiddleware = (allowedRoles) => {
  return async (ctx, next) => {
    const user = ctx.state.user;
    if (!user) {
      ctx.status = 401;
      ctx.body = { code: 401, message: '未登录' };
      return;
    }
    if (!allowedRoles.includes(user.role)) {
      ctx.status = 403;
      ctx.body = { code: 403, message: '权限不足' };
      return;
    }
    await next();
  };
};

module.exports = { authMiddleware, roleMiddleware };
