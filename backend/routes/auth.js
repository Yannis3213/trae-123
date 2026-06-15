const Router = require('koa-router');
const db = require('../database/db');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { authMiddleware } = require('../middleware/auth');
const { getRoleName } = require('../utils/stateMachine');

const router = new Router({ prefix: '/api/auth' });

router.post('/login', async (ctx) => {
  const { username, password } = ctx.request.body;

  if (!username || !password) {
    ctx.status = 400;
    ctx.body = { code: 400, message: '用户名和密码不能为空' };
    return;
  }

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);

  if (!user || user.password !== password) {
    ctx.status = 401;
    ctx.body = { code: 401, message: '用户名或密码错误' };
    return;
  }

  const token = jwt.sign(
    {
      id: user.id,
      username: user.username,
      realName: user.real_name,
      role: user.role,
      department: user.department
    },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn }
  );

  ctx.body = {
    code: 200,
    message: '登录成功',
    data: {
      token,
      user: {
        id: user.id,
        username: user.username,
        realName: user.real_name,
        role: user.role,
        roleName: getRoleName(user.role),
        department: user.department,
        phone: user.phone
      }
    }
  };
});

router.get('/current', authMiddleware, async (ctx) => {
  const user = ctx.state.user;
  
  ctx.body = {
    code: 200,
    data: {
      user: {
        id: user.id,
        username: user.username,
        realName: user.realName,
        role: user.role,
        roleName: getRoleName(user.role),
        department: user.department
      }
    }
  };
});

router.post('/logout', authMiddleware, async (ctx) => {
  ctx.body = {
    code: 200,
    message: '退出成功'
  };
});

module.exports = router;
