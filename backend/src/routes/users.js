import { getDb } from '../db.js';
import { ROLE_NAMES } from '../constants.js';

export default async function (fastify) {
  fastify.get('/me', async (request, reply) => {
    const user = request.user;
    return {
      id: user.id,
      name: user.name,
      role: user.role,
      roleName: ROLE_NAMES[user.role] || user.role,
    };
  });

  fastify.get('/users', async (request, reply) => {
    const db = getDb();
    const users = db.prepare('SELECT id, name, role FROM users ORDER BY id').all();
    db.close();
    return users.map(u => ({ ...u, roleName: ROLE_NAMES[u.role] || u.role }));
  });

  fastify.post('/login', async (request, reply) => {
    const { token } = request.body || {};
    if (!token) {
      reply.code(400).send({ error: '缺少 token' });
      return;
    }
    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE token = ?').get(token);
    db.close();
    if (!user) {
      reply.code(401).send({ error: 'token 无效' });
      return;
    }
    return {
      id: user.id,
      name: user.name,
      role: user.role,
      roleName: ROLE_NAMES[user.role] || user.role,
      token: user.token,
    };
  });
}
