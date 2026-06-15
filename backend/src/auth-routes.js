const Router = require('koa-router');
const { getDb } = require('./db');
const { authenticate, ROLES, PORT } = require('./common');
const { v4: uuid } = require('uuid');

const router = new Router({ prefix: '/api/auth' });

router.post('/login', async (ctx) => {
  const { username, password } = ctx.request.body || {};
  if (!username || !password) {
    ctx.status = 400;
    ctx.body = { success: false, message: '用户名和密码不能为空' };
    return;
  }
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE username = ? AND password = ?').get(username, password);
  if (!user) {
    ctx.status = 401;
    ctx.body = { success: false, message: '用户名或密码错误' };
    return;
  }
  const safeUser = {
    id: user.id,
    username: user.username,
    role: user.role,
    display_name: user.display_name,
    department: user.department
  };
  ctx.body = { success: true, data: safeUser, message: '登录成功' };
});

router.post('/login-role', async (ctx) => {
  const { role } = ctx.request.body || {};
  const db = getDb();
  const roleMap = {
    '行政经理': 'admin_manager',
    '后勤主管': 'logistics_supervisor',
    '行政专员': 'admin_clerk',
    '申请人': 'zhangsan'
  };
  const username = roleMap[role];
  if (!username) {
    ctx.status = 400;
    ctx.body = { success: false, message: '无效角色' };
    return;
  }
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  const safeUser = {
    id: user.id,
    username: user.username,
    role: user.role,
    display_name: user.display_name,
    department: user.department
  };
  ctx.body = { success: true, data: safeUser, message: '角色切换成功' };
});

router.get('/me', async (ctx) => {
  const auth = authenticate(ctx);
  if (!auth.ok) { ctx.status = auth.status; ctx.body = { success: false, message: auth.message }; return; }
  const { user } = auth;
  ctx.body = {
    success: true,
    data: {
      id: user.id,
      username: user.username,
      role: user.role,
      display_name: user.display_name,
      department: user.department
    }
  };
});

module.exports = router;
