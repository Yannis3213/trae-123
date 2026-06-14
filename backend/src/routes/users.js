import db from '../db.js';
import { roleLabel } from '../validators.js';

export default async function userRoutes(fastify) {
  fastify.get('/users', async (request, reply) => {
    const users = db.prepare('SELECT id, username, name, role FROM users').all();
    return {
      code: 0,
      data: users.map(u => ({
        ...u,
        role_label: roleLabel(u.role)
      }))
    };
  });

  fastify.get('/users/:id', async (request, reply) => {
    const user = db.prepare('SELECT id, username, name, role FROM users WHERE id = ?').get(request.params.id);
    if (!user) {
      reply.code(404);
      return { code: 1, message: '用户不存在' };
    }
    return {
      code: 0,
      data: {
        ...user,
        role_label: roleLabel(user.role)
      }
    };
  });

  fastify.post('/users/switch-role', async (request, reply) => {
    const { userId } = request.body;
    const user = db.prepare('SELECT id, username, name, role FROM users WHERE id = ?').get(userId);
    if (!user) {
      reply.code(404);
      return { code: 1, message: '用户不存在' };
    }
    return {
      code: 0,
      message: '角色切换成功',
      data: {
        ...user,
        role_label: roleLabel(user.role)
      }
    };
  });
}
