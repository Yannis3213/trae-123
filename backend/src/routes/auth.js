const Router = require('koa-router');
const bcrypt = require('bcryptjs');
const { db } = require('../db');
const { generateToken, authMiddleware } = require('../auth');

const router = new Router({ prefix: '/api/auth' });

router.post('/login', async (ctx) => {
  const { username, password } = ctx.request.body;
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user || !bcrypt.compareSync(password, user.password)) {
    ctx.status = 401;
    ctx.body = { error: '用户名或密码错误' };
    return;
  }
  const token = generateToken(user);
  ctx.body = {
    token,
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
      name: user.name
    }
  };
});

router.get('/me', authMiddleware, async (ctx) => {
  const user = db.prepare('SELECT id, username, role, name FROM users WHERE id = ?').get(ctx.state.user.id);
  ctx.body = user;
});

module.exports = router;
