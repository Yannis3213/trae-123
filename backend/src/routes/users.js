const Router = require('koa-router');
const db = require('../config/database');
const { authMiddleware } = require('../middleware/auth');

const router = new Router({ prefix: '/api/users' });

router.get('/demo', async (ctx) => {
  const users = db.prepare(`
    SELECT id, username, name, role, created_at FROM users ORDER BY id
  `).all();

  ctx.body = {
    code: 200,
    data: users.map(u => ({
      ...u,
      role_name: {
        customer_service: '企业客服',
        engineering_supervisor: '工程主管',
        park_manager: '园区经理'
      }[u.role]
    }))
  };
});

router.post('/login', async (ctx) => {
  const { username } = ctx.request.body || {};
  if (!username) {
    ctx.status = 400;
    ctx.body = { code: 400, message: '用户名不能为空' };
    return;
  }

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user) {
    ctx.status = 404;
    ctx.body = { code: 404, message: '用户不存在' };
    return;
  }

  ctx.body = {
    code: 200,
    data: {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      role_name: {
        customer_service: '企业客服',
        engineering_supervisor: '工程主管',
        park_manager: '园区经理'
      }[user.role],
      token: `demo-token-${user.id}-${Date.now()}`
    }
  };
});

module.exports = router;
