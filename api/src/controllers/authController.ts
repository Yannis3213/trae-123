import { Hono } from 'hono';
import { getDb } from '../database/db.js';
import { generateToken, authMiddleware } from '../middleware/auth.js';
import type { AuthUser } from '../middleware/auth.js';

const auth = new Hono();

auth.post('/login', async (c) => {
  const { username, password } = await c.req.json() as { username: string; password: string };

  if (!username || !password) {
    return c.json({ error: '用户名和密码不能为空' }, 400);
  }

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE username = ? AND password = ?').get(username, password) as any;

  if (!user) {
    return c.json({ error: '用户名或密码错误' }, 401);
  }

  const token = generateToken(user.username, user.role);

  return c.json({
    token,
    role: user.role,
    name: user.name,
  });
});

auth.get('/me', authMiddleware, (c) => {
  const user = c.get('user') as AuthUser;

  const db = getDb();
  const dbUser = db.prepare('SELECT id, username, name, role FROM users WHERE username = ?').get(user.username) as any;

  if (!dbUser) {
    return c.json({ error: '用户不存在' }, 404);
  }

  return c.json(dbUser);
});

export default auth;
