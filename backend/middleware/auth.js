import jwt from 'jsonwebtoken';
import db from '../database.js';

const JWT_SECRET = 'xiaodai-mortgage-secret-key-2026';

export async function authenticate(request, reply) {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return reply.status(401).send({ error: '未提供认证令牌' });
  }

  const token = authHeader.substring(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await db.queryOne('SELECT id, username, name, role FROM users WHERE id = ?', [decoded.userId]);
    if (!user) {
      return reply.status(401).send({ error: '用户不存在' });
    }
    request.user = user;
  } catch (err) {
    return reply.status(401).send({ error: '无效的认证令牌' });
  }
}

export function requireRoles(...roles) {
  return async function(request, reply) {
    if (!request.user || !roles.includes(request.user.role)) {
      return reply.status(403).send({ error: '权限不足' });
    }
  };
}
