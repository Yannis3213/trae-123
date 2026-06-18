import { Context, Next } from 'hono';
import { UserRole } from '../types.js';

interface AuthContext {
  userId: string;
  username: string;
  role: UserRole;
  displayName: string;
}

declare module 'hono' {
  interface ContextVariableMap {
    auth: AuthContext;
  }
}

const TOKEN_MAP: Record<string, AuthContext> = {};

export function createToken(user: AuthContext): string {
  const token = `token_${user.userId}_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  TOKEN_MAP[token] = user;
  return token;
}

export function validateToken(token: string): AuthContext | null {
  return TOKEN_MAP[token] || null;
}

export function authMiddleware(allowedRoles?: UserRole[]) {
  return async (c: Context, next: Next) => {
    const authHeader = c.req.header('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ success: false, data: null, message: '未提供认证令牌', currentRole: '' }, 401);
    }

    const token = authHeader.slice(7);
    const auth = validateToken(token);
    if (!auth) {
      return c.json({ success: false, data: null, message: '认证令牌无效或已过期', currentRole: '' }, 401);
    }

    if (allowedRoles && !allowedRoles.includes(auth.role)) {
      return c.json({
        success: false,
        data: null,
        message: `权限不足：当前角色【${auth.role}】无权执行此操作`,
        currentRole: auth.role,
      }, 403);
    }

    c.set('auth', auth);
    await next();
  };
}
