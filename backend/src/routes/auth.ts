import { Hono } from 'hono';
import { db } from '../db/index.js';
import bcrypt from 'bcryptjs';
import { generateToken } from '../utils/auth.js';
import { authMiddleware } from '../middleware/auth.js';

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

  const userInfo = {
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    city: user.city,
  };

  return c.json({
    success: true,
    message: '登录成功',
    token,
    user: userInfo,
    data: {
      token,
      user: userInfo,
    },
  });
});

authRouter.get('/me', authMiddleware(), (c) => {
  const user = (c as any).get('user');
  if (!user) {
    return c.json({ success: false, message: '未登录' }, 401);
  }
  const userInfo = {
    id: user.userId,
    username: user.username,
    name: user.name,
    role: user.role,
    city: user.city,
  };
  return c.json({
    success: true,
    message: '获取成功',
    user: userInfo,
    data: userInfo,
  });
});
