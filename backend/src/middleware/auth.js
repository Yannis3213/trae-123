import { jwt } from 'hono/jwt';
import { JWT_SECRET, ROLES } from '../config.js';
import { getDb } from '../db/schema.js';

export const authMiddleware = jwt({
  secret: JWT_SECRET
});

export function getCurrentUser(c) {
  const payload = c.get('jwtPayload');
  if (!payload) return null;
  const db = getDb();
  const user = db.prepare('SELECT id, username, name, role FROM users WHERE id = ?').get(payload.userId);
  return user;
}

export function requireRole(...allowedRoles) {
  return async (c, next) => {
    const user = getCurrentUser(c);
    if (!user) {
      return c.json({ error: '未登录或登录已过期' }, 401);
    }
    if (!allowedRoles.includes(user.role)) {
      return c.json({ error: `权限不足，需要角色: ${allowedRoles.join(' / ')}` }, 403);
    }
    c.set('currentUser', user);
    await next();
  };
}

export const specialistOnly = requireRole(ROLES.SPECIALIST);
export const supervisorOnly = requireRole(ROLES.SUPERVISOR);
export const directorOnly = requireRole(ROLES.DIRECTOR);
export const allRoles = requireRole(ROLES.SPECIALIST, ROLES.SUPERVISOR, ROLES.DIRECTOR);
