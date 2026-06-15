const jwt = require('jsonwebtoken');
const config = require('../config');

function authMiddleware(ctx, next) {
  const token = ctx.headers['authorization'] || ctx.headers['Authorization'];
  
  if (!token) {
    ctx.status = 401;
    ctx.body = { code: 401, message: '未提供认证令牌' };
    return;
  }

  try {
    const tokenStr = token.replace('Bearer ', '');
    const decoded = jwt.verify(tokenStr, config.jwt.secret);
    ctx.state.user = decoded;
    return next();
  } catch (err) {
    ctx.status = 401;
    ctx.body = { code: 401, message: '认证令牌无效或已过期' };
    return;
  }
}

function roleMiddleware(...allowedRoles) {
  return async (ctx, next) => {
    const user = ctx.state.user;
    
    if (!user) {
      ctx.status = 401;
      ctx.body = { code: 401, message: '用户未认证' };
      return;
    }

    if (!allowedRoles.includes(user.role)) {
      ctx.status = 403;
      ctx.body = { code: 403, message: '权限不足，无法执行此操作' };
      return;
    }

    return next();
  };
}

module.exports = { authMiddleware, roleMiddleware };
