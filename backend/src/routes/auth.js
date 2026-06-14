const Router = require('@koa/router');
const bcrypt = require('bcryptjs');
const { getDb } = require('../db');
const { signToken } = require('../utils/jwt');
const { ROLE_NAMES } = require('../utils/constants');
const { authMiddleware } = require('../middleware/auth');

const router = new Router({ prefix: '/api/auth' });

router.post('/login', async (ctx) => {
  const { username, password } = ctx.request.body;

  if (!username || !password) {
    ctx.status = 400;
    ctx.body = { error: '用户名和密码不能为空' };
    return;
  }

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);

  if (!user) {
    ctx.status = 401;
    ctx.body = { error: '用户名或密码错误' };
    return;
  }

  const isValid = bcrypt.compareSync(password, user.password);
  if (!isValid) {
    ctx.status = 401;
    ctx.body = { error: '用户名或密码错误' };
    return;
  }

  const token = signToken({
    id: user.id,
    username: user.username,
    real_name: user.real_name,
    role: user.role
  });

  ctx.body = {
    token,
    user: {
      id: user.id,
      username: user.username,
      real_name: user.real_name,
      role: user.role,
      role_name: ROLE_NAMES[user.role],
      department: user.department,
      phone: user.phone
    }
  };
});

router.get('/me', authMiddleware, async (ctx) => {
  const { user } = ctx.state;
  ctx.body = {
    user: {
      id: user.id,
      username: user.username,
      real_name: user.real_name,
      role: user.role,
      role_name: ROLE_NAMES[user.role]
    }
  };
});

module.exports = router;
