const bcrypt = require('bcryptjs');
const { db } = require('../db');

async function authRoutes(fastify) {
  fastify.post('/api/auth/login', async (request, reply) => {
    const { username, password } = request.body || {};
    if (!username || !password) {
      return reply.status(400).send({ error: '用户名和密码不能为空' });
    }
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!user) {
      return reply.status(401).send({ error: '用户名或密码错误' });
    }
    const valid = bcrypt.compareSync(password, user.password_hash);
    if (!valid) {
      return reply.status(401).send({ error: '用户名或密码错误' });
    }
    return {
      token: user.id,
      user: {
        id: user.id,
        username: user.username,
        display_name: user.display_name,
        role: user.role,
        community: user.community,
      },
    };
  });

  fastify.get('/api/auth/me', async (request, reply) => {
    const userId = request.query.userId;
    if (!userId) {
      return reply.status(400).send({ error: 'userId 参数缺失' });
    }
    const user = db.prepare('SELECT id, username, display_name, role, community FROM users WHERE id = ?').get(userId);
    if (!user) {
      return reply.status(404).send({ error: '用户不存在' });
    }
    return user;
  });
}

module.exports = authRoutes;
