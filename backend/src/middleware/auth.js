import jwt from 'jsonwebtoken';
import db from '../db/index.js';

export const JWT_SECRET = 'decoration-approval-secret-2026';

export function signToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role, realName: user.real_name },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function authMiddleware(c, next) {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ code: 401, message: '未登录或登录已过期' }, 401);
  }
  try {
    const token = authHeader.slice(7);
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = db.prepare('SELECT id, username, real_name, role FROM users WHERE id = ?').get(decoded.id);
    if (!user) {
      return c.json({ code: 401, message: '用户不存在' }, 401);
    }
    c.set('user', user);
    return next();
  } catch (e) {
    return c.json({ code: 401, message: '登录已过期，请重新登录' }, 401);
  }
}

export function requireRole(...roles) {
  return async (c, next) => {
    const user = c.get('user');
    if (!user || !roles.includes(user.role)) {
      return c.json({ code: 403, message: '无权限执行该操作' }, 403);
    }
    return next();
  };
}

export function getCurrentUser(c) {
  return c.get('user');
}
