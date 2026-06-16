import { Context, Next } from 'hono';

export interface AuthUser {
  username: string;
  role: string;
  timestamp: number;
}

export function generateToken(username: string, role: string): string {
  const timestamp = Date.now();
  const payload = `${username}:${role}:${timestamp}`;
  return Buffer.from(payload).toString('base64');
}

export function parseToken(token: string): AuthUser | null {
  try {
    const decoded = Buffer.from(token, 'base64').toString('utf-8');
    const parts = decoded.split(':');
    if (parts.length !== 3) return null;
    const [username, role, timestampStr] = parts;
    const timestamp = parseInt(timestampStr, 10);
    if (!username || !role || isNaN(timestamp)) return null;
    return { username, role, timestamp };
  } catch {
    return null;
  }
}

export async function authMiddleware(c: Context, next: Next) {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ error: '未提供认证令牌' }, 401);
  }

  const token = authHeader.slice(7);
  const user = parseToken(token);

  if (!user) {
    return c.json({ error: '无效的认证令牌' }, 401);
  }

  c.set('user', user);
  await next();
}
