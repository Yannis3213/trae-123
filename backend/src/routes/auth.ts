import { Hono } from 'hono';
import db from '../db.js';
import { hashPassword, comparePassword, generateToken, ROLE_NAMES } from '../constants.js';
import { authMiddleware, AuthContext, writeAuditLog, getIpAddress } from '../middleware.js';

const app = new Hono();

app.post('/login', async (c) => {
  const { username, password } = await c.req.json();
  if (!username || !password) {
    return c.json({ code: 400, message: '用户名和密码不能为空' }, 400);
  }

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any;
  if (!user) {
    return c.json({ code: 401, message: '用户名或密码错误' }, 401);
  }

  if (!comparePassword(password, user.password)) {
    return c.json({ code: 401, message: '用户名或密码错误' }, 401);
  }

  const token = generateToken({
    userId: user.id,
    username: user.username,
    role: user.role,
    name: user.name
  });

  writeAuditLog(
    null,
    { userId: user.id, name: user.name, role: user.role },
    '用户登录',
    '认证',
    `IP: ${getIpAddress(c as AuthContext)}`,
    undefined,
    undefined,
    getIpAddress(c as AuthContext)
  );

  return c.json({
    code: 0,
    message: '登录成功',
    data: {
      token,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        roleName: ROLE_NAMES[user.role as keyof typeof ROLE_NAMES],
        department: user.department,
        phone: user.phone
      }
    }
  });
});

app.get('/me', authMiddleware, async (c: AuthContext) => {
  const user = c.user!;
  return c.json({
    code: 0,
    data: {
      id: user.userId,
      username: user.username,
      name: user.name,
      role: user.role,
      roleName: ROLE_NAMES[user.role]
    }
  });
});

app.post('/logout', authMiddleware, async (c: AuthContext) => {
  writeAuditLog(
    null,
    c.user!,
    '用户退出',
    '认证',
    '',
    undefined,
    undefined,
    getIpAddress(c)
  );
  return c.json({ code: 0, message: '退出成功' });
});

export default app;
