import { verify } from 'hono/jwt';
import { JWT_SECRET, ROLES } from '../config.js';
import { getDb } from '../db/schema.js';

export async function authMiddleware(c, next) {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ error: '未登录或登录已过期' }, 401);
  }

  const token = authHeader.replace('Bearer ', '');
  try {
    const payload = await verify(token, JWT_SECRET);
    c.set('jwtPayload', payload);
    await next();
  } catch (e) {
    return c.json({ error: 'Token 无效或已过期' }, 401);
  }
}

export function getCurrentUser(c) {
  const payload = c.get('jwtPayload');
  if (!payload) return null;
  const db = getDb();
  const user = db.prepare('SELECT id, username, name, role FROM users WHERE id = ?').get(payload.userId);
  return user;
}

export function requireRole(...allowedRoles) {
  return async (c, next) => {
    const authHeader = c.req.header('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: '未登录或登录已过期' }, 401);
    }

    const token = authHeader.replace('Bearer ', '');
    let payload;
    try {
      payload = await verify(token, JWT_SECRET);
      c.set('jwtPayload', payload);
    } catch (e) {
      return c.json({ error: 'Token 无效或已过期' }, 401);
    }

    const db = getDb();
    const user = db.prepare('SELECT id, username, name, role FROM users WHERE id = ?').get(payload.userId);
    if (!user) {
      return c.json({ error: '用户不存在' }, 401);
    }

    if (!allowedRoles.includes(user.role)) {
      return c.json({ 
        error: `权限不足，需要角色: ${allowedRoles.join(' / ')}`,
        currentRole: user.role,
        allowedRoles
      }, 403);
    }

    c.set('currentUser', user);
    await next();
  };
}

export const specialistOnly = requireRole(ROLES.SPECIALIST);
export const supervisorOnly = requireRole(ROLES.SUPERVISOR);
export const directorOnly = requireRole(ROLES.DIRECTOR);
export const allRoles = requireRole(ROLES.SPECIALIST, ROLES.SUPERVISOR, ROLES.DIRECTOR);
