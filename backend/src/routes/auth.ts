import { Hono } from 'hono';
import { getDb } from '../db.js';
import { createToken } from '../middleware/auth.js';
import { ApiResponse, UserRole } from '../types.js';

const auth = new Hono();

auth.post('/login', async (c) => {
  const body = await c.req.json();
  const { username, password } = body;

  if (!username || !password) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '请输入用户名和密码',
      currentRole: '',
    }, 400);
  }

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any;

  if (!user || user.password_hash !== password) {
    return c.json<ApiResponse<null>>({
      success: false,
      data: null,
      message: '用户名或密码错误',
      currentRole: '',
    }, 401);
  }

  const token = createToken({
    userId: user.id,
    username: user.username,
    role: user.role as UserRole,
    displayName: user.display_name,
  });

  return c.json<ApiResponse<any>>({
    success: true,
    data: {
      token,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        displayName: user.display_name,
      },
    },
    message: '登录成功',
    currentRole: user.role,
  });
});

auth.get('/me', async (c) => {
  const authCtx = c.get('auth');
  return c.json<ApiResponse<any>>({
    success: true,
    data: {
      id: authCtx.userId,
      username: authCtx.username,
      role: authCtx.role,
      displayName: authCtx.displayName,
    },
    message: '',
    currentRole: authCtx.role,
  });
});

export default auth;
