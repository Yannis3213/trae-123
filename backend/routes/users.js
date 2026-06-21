const Router = require('koa-router');
const { query, queryOne } = require('../db/database');

const router = new Router({ prefix: '/api/users' });

router.post('/login', async (ctx) => {
  const { username, password } = ctx.request.body;

  if (!username || !password) {
    ctx.status = 400;
    ctx.body = { success: false, message: '请输入用户名和密码' };
    return;
  }

  const user = queryOne('SELECT * FROM users WHERE username = ?', [username]);

  if (!user || user.password !== password) {
    ctx.status = 401;
    ctx.body = { success: false, message: '用户名或密码错误' };
    return;
  }

  ctx.body = {
    success: true,
    data: {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role
    },
    message: '登录成功'
  };
});

router.get('/', async (ctx) => {
  const users = query('SELECT id, username, name, role, created_at FROM users ORDER BY id');

  ctx.body = {
    success: true,
    data: users
  };
});

module.exports = router;
