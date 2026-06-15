import { getDb } from '../db.js';

export async function authMiddleware(request, reply) {
  const token = request.headers['x-auth-token'];
  if (!token) {
    reply.code(401).send({ error: '缺少认证令牌' });
    return;
  }
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE token = ?').get(token);
  db.close();
  if (!user) {
    reply.code(401).send({ error: '无效的认证令牌' });
    return;
  }
  request.user = user;
}

export function requireRole(...allowedRoles) {
  return async function (request, reply) {
    if (!request.user) {
      reply.code(401).send({ error: '未认证' });
      return;
    }
    if (!allowedRoles.includes(request.user.role)) {
      reply.code(403).send({ error: '权限不足，当前角色无权执行此操作' });
      return;
    }
  };
}
