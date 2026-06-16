const { getDB } = require('../lib/db');
const { signToken, authHook } = require('../lib/auth');

async function authRoutes(fastify, options) {
  const db = getDB();

  fastify.post('/api/auth/login', async (request, reply) => {
    const { username, password } = request.body || {};

    if (!username || !password) {
      return reply.status(400).send({ error: '请输入用户名和密码' });
    }

    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!user || user.password !== password) {
      return reply.status(401).send({ error: '用户名或密码错误' });
    }

    const token = signToken(user);

    return {
      token,
      user: {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        role: user.role
      }
    };
  });

  fastify.get('/api/auth/me', { preHandler: [authHook] }, async (request, reply) => {
    const user = db.prepare('SELECT id, username, full_name, role FROM users WHERE id = ?').get(request.user.id);
    if (!user) {
      return reply.status(404).send({ error: '用户不存在' });
    }
    return { user };
  });
}

module.exports = authRoutes;
