import { Hono } from 'hono';
import { db } from '../db/index.js';
import bcrypt from 'bcryptjs';
import { generateToken } from '../utils/auth.js';

export const authRouter = new Hono();

authRouter.post('/login', async (c) => {
  const { username, password } = await c.req.json();

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any;
  
  if (!user) {
    return c.json({ success: false, message: '用户名或密码错误' }, 401);
  }

  const valid = bcrypt.compareSync(password, user.password_hash);
  if (!valid) {
    return c.json({ success: false, message: '用户名或密码错误' }, 401);
  }

  const token = generateToken({
    userId: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    city: user.city || undefined,
  });

  return c.json({
    success: true,
    token,
    user: {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      city: user.city,
    },
  });
});

authRouter.get('/me', (c) => {
  const user = (c as any).get('user');
  if (!user) {
    return c.json({ success: false, message: '未登录' }, 401);
  }
  return c.json({ success: true, user });
});
