import { createMiddleware } from 'hono/factory';
import db from '../db/connection.js';

export const authMiddleware = createMiddleware(async (c, next) => {
  const token = c.req.header('Authorization')?.replace('Bearer ', '');
  
  if (!token) {
    return c.json({ error: '未提供认证令牌' }, 401);
  }

  try {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(token);
    
    if (!user) {
      return c.json({ error: '无效的认证令牌' }, 401);
    }

    c.set('user', {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      department: user.department
    });

    await next();
  } catch (error) {
    return c.json({ error: '认证失败' }, 401);
  }
});

export const roleMiddleware = (...roles) => {
  return createMiddleware(async (c, next) => {
    const user = c.get('user');
    
    if (!user || !roles.includes(user.role)) {
      return c.json({ error: '权限不足' }, 403);
    }

    await next();
  });
};
