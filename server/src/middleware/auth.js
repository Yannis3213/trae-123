import { getDb } from '../db/index.js';

export async function authMiddleware(c, next) {
  const userId = c.req.header('X-User-Id');
  if (!userId) {
    return c.json({ error: '未提供用户认证信息' }, 401);
  }
  const db = getDb();
  const user = db.prepare('SELECT id, username, role, name FROM users WHERE id = ?').get(Number(userId));
  if (!user) {
    return c.json({ error: '用户不存在' }, 401);
  }
  c.set('user', user);
  await next();
}
