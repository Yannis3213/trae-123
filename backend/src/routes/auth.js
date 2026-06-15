import { Hono } from 'hono';
import bcrypt from 'bcryptjs';
import { sign } from 'hono/jwt';
import { getDb } from '../db/schema.js';
import { JWT_SECRET, ROLES, DEMO_USERS } from '../config.js';

const app = new Hono();

app.post('/login', async (c) => {
  const { username, password } = await c.req.json();

  if (!username || !password) {
    return c.json({ error: '请输入用户名和密码' }, 400);
  }

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);

  if (!user) {
    return c.json({ error: '用户不存在' }, 401);
  }

  const isValid = await bcrypt.compare(password, user.password);
  if (!isValid) {
    return c.json({ error: '密码错误' }, 401);
  }

  const token = await sign({
    userId: user.id,
    username: user.username,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 8
  }, JWT_SECRET);

  return c.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role
    }
  });
});

app.post('/logout', (c) => {
  return c.json({ message: '已退出登录' });
});

app.get('/me', async (c) => {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ error: '未登录' }, 401);
  }
  const token = authHeader.replace('Bearer ', '');
  try {
    const { decode } = await import('hono/jwt');
    const { payload } = decode(token, JWT_SECRET);
    const db = getDb();
    const user = db.prepare('SELECT id, username, name, role FROM users WHERE id = ?').get(payload.userId);
    if (!user) return c.json({ error: '用户不存在' }, 401);
    return c.json({ user });
  } catch (e) {
    return c.json({ error: 'Token 无效或已过期' }, 401);
  }
});

app.get('/demo-users', (c) => {
  return c.json({
    users: DEMO_USERS.map(u => ({
      username: u.username,
      password: '123456',
      name: u.name,
      role: u.role
    }))
  });
});

export default app;
