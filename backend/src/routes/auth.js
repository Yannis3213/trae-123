import { Hono } from 'hono';
import bcrypt from 'bcryptjs';
import db from '../db/index.js';
import { signToken, authMiddleware } from '../middleware/auth.js';
import { ROLE_MAP } from '../utils/constants.js';

const app = new Hono();

app.post('/login', async (c) => {
  const { username, password } = await c.req.json();
  if (!username || !password) {
    return c.json({ code: 400, message: '用户名和密码不能为空' }, 400);
  }
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user) {
    return c.json({ code: 400, message: '用户名或密码错误' }, 400);
  }
  if (!bcrypt.compareSync(password, user.password)) {
    return c.json({ code: 400, message: '用户名或密码错误' }, 400);
  }
  const token = signToken(user);
  return c.json({
    code: 0,
    data: {
      token,
      user: {
        id: user.id,
        username: user.username,
        realName: user.real_name,
        role: user.role,
        roleName: ROLE_MAP[user.role]
      }
    },
    message: '登录成功'
  });
});

app.get('/me', authMiddleware, (c) => {
  const user = c.get('user');
  return c.json({
    code: 0,
    data: {
      id: user.id,
      username: user.username,
      realName: user.real_name,
      role: user.role,
      roleName: ROLE_MAP[user.role]
    }
  });
});

export default app;
