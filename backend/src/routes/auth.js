import { Hono } from 'hono';
import db from '../db/connection.js';

const auth = new Hono();

auth.post('/login', async (c) => {
  const { username, password } = await c.req.json();

  const user = db.prepare('SELECT * FROM users WHERE username = ? AND password = ?').get(username, password);

  if (!user) {
    return c.json({ error: '用户名或密码错误' }, 401);
  }

  return c.json({
    token: String(user.id),
    user: {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      department: user.department
    }
  });
});

auth.get('/me', async (c) => {
  const token = c.req.header('Authorization')?.replace('Bearer ', '');
  
  if (!token) {
    return c.json({ error: '未登录' }, 401);
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(token);

  if (!user) {
    return c.json({ error: '无效的令牌' }, 401);
  }

  return c.json({
    user: {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      department: user.department
    }
  });
});

export default auth;
