import { createMiddleware } from 'hono/factory';
import { verifyToken } from '../utils/auth.js';
import type { Role } from '../types.js';

export function authMiddleware() {
  return createMiddleware(async (c, next) => {
    const authHeader = c.req.header('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ success: false, message: '未提供认证令牌' }, 401);
    }

    const token = authHeader.slice(7);
    const payload = verifyToken(token);
    
    if (!payload) {
      return c.json({ success: false, message: '认证令牌无效或已过期' }, 401);
    }

    (c as any).set('user', payload);
    await next();
  });
}

export function roleMiddleware(allowedRoles: Role[]) {
  return createMiddleware(async (c, next) => {
    const user = (c as any).get('user');
    if (!user) {
      return c.json({ success: false, message: '未登录' }, 401);
    }

    if (!allowedRoles.includes(user.role)) {
      return c.json({ success: false, message: '权限不足，无法执行此操作' }, 403);
    }

    await next();
  });
}
