import { Context, Next } from 'hono';
import { verifyToken, ROLES, RoleType } from './constants.js';
import db from './db.js';

export interface AuthContext extends Context {
  user?: {
    userId: number;
    username: string;
    role: RoleType;
    name: string;
  };
}

export const authMiddleware = async (c: AuthContext, next: Next) => {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ code: 401, message: '未提供认证令牌' }, 401);
  }

  const token = authHeader.replace('Bearer ', '');
  try {
    const decoded = verifyToken(token) as any;
    const user = db.prepare('SELECT id, username, role, name FROM users WHERE id = ?').get(decoded.userId) as any;
    if (!user) {
      return c.json({ code: 401, message: '用户不存在' }, 401);
    }
    c.user = {
      userId: user.id,
      username: user.username,
      role: user.role as RoleType,
      name: user.name
    };
    await next();
  } catch (e) {
    return c.json({ code: 401, message: '认证令牌无效或已过期' }, 401);
  }
};

export const requireRole = (...roles: RoleType[]) => {
  return async (c: AuthContext, next: Next) => {
    if (!c.user) {
      return c.json({ code: 401, message: '未认证' }, 401);
    }
    if (!roles.includes(c.user.role)) {
      return c.json({ code: 403, message: '权限不足，该操作需要特定角色权限' }, 403);
    }
    await next();
  };
};

export const getIpAddress = (c: AuthContext): string => {
  return c.req.header('x-forwarded-for') || c.req.header('x-real-ip') || '127.0.0.1';
};

export const writeAuditLog = (
  approvalId: number | null,
  user: { userId: number; name: string; role: RoleType },
  action: string,
  module: string,
  remark: string = '',
  oldStatus?: string,
  newStatus?: string,
  ip?: string
) => {
  const stmt = db.prepare(`
    INSERT INTO audit_logs (approval_id, user_id, user_name, user_role, action, module, old_status, new_status, remark, ip_address)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    approvalId,
    user.userId,
    user.name,
    user.role,
    action,
    module,
    oldStatus || null,
    newStatus || null,
    remark,
    ip || '127.0.0.1'
  );
};
