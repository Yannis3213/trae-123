import { Hono } from 'hono';
import { ensureDb, dbPrepare, saveDb } from './_db-helper.js';

export const authRoutes = new Hono();

authRoutes.post('/login', async (c) => {
  const { db } = await ensureDb();
  const { username, password } = await c.req.json();
  if (!username || !password) {
    return c.json({ code: 400, message: '用户名和密码不能为空' }, 400);
  }
  const s = dbPrepare(db, 'SELECT id, username, role, name FROM users WHERE username = ? AND password = ?');
  const user = s.get(username, password);
  s.free();
  if (!user) {
    return c.json({ code: 401, message: '用户名或密码错误' }, 401);
  }
  return c.json({ code: 0, message: '登录成功', data: user });
});

authRoutes.get('/users', async (c) => {
  const { db } = await ensureDb();
  const s = dbPrepare(db, 'SELECT id, username, role, name, created_at FROM users ORDER BY id');
  const users = s.all();
  s.free();
  return c.json({ code: 0, data: users });
});

authRoutes.get('/role/:role/handlers', async (c) => {
  const { db } = await ensureDb();
  const role = c.req.param('role');
  const roleMap = {
    customer_service: 'customer_service',
    maintenance_supervisor: 'maintenance_supervisor',
    project_manager: 'project_manager'
  };
  const dbRole = roleMap[role] || role;
  const s = dbPrepare(db, 'SELECT username, name, role FROM users WHERE role = ?');
  const handlers = s.all(dbRole);
  s.free();
  return c.json({ code: 0, data: handlers });
});
