const Router = require('koa-router');

const router = new Router();

router.post('/login', async (ctx) => {
  const { username, password } = ctx.request.body;

  const user = await ctx.state.db.queryOne(
    'SELECT * FROM users WHERE username = ? AND password = ?',
    [username, password]
  );

  if (!user) {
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
      role: user.role,
      campus: user.campus
    },
    message: '登录成功'
  };
});

router.post('/logout', async (ctx) => {
  ctx.body = { success: true, message: '退出成功' };
});

module.exports = router;
