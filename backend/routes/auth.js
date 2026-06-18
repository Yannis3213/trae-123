module.exports = async function (fastify, opts) {
  const db = fastify.db;

  fastify.post('/login', async (request, reply) => {
    const { username, password } = request.body || {};

    if (!username || !password) {
      return reply.code(400).send({ success: false, message: '请提供用户名和密码' });
    }

    const user = db.prepare('SELECT * FROM users WHERE username = ? AND password = ?').get(username, password);

    if (!user) {
      return reply.code(401).send({ success: false, message: '用户名或密码错误' });
    }

    return {
      success: true,
      token: user.id,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        name: user.name,
        region: user.region,
      },
    };
  });

  fastify.get('/me', async (request, reply) => {
    const token = request.query.token;

    if (!token) {
      return reply.code(401).send({ success: false, message: '未提供token' });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(token);

    if (!user) {
      return reply.code(401).send({ success: false, message: '用户不存在' });
    }

    return {
      id: user.id,
      username: user.username,
      role: user.role,
      name: user.name,
      region: user.region,
    };
  });
};
